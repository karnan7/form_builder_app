import type {
  ChangePasswordBody,
  LoginBody,
  RegisterBody,
  ResetPasswordBody,
} from "./auth.schema.ts";
import type { SessionContext } from "./auth.types.ts";
import type { PublicUser } from "../../types/user.ts";
import * as authRepository from "./auth.repository.ts";
import { signToken } from "../../utils/jwt.ts";
import { AppError } from "../../utils/AppError.ts";
import { hashToken, randomToken } from "../../utils/tokens.ts";
import { sendPasswordResetEmail } from "../../utils/mailer.ts";
import { env } from "../../config/env.ts";
import { withTransaction, type Executor } from "../../config/db.ts";
import bcrypt from "bcryptjs";
import { randomInt, randomUUID } from "node:crypto";

const AVATAR_COLORS = [
  "#0c8b7c",
  "#4f7cc0",
  "#7e6cc0",
  "#c79235",
  "#c2706a",
  "#2f9e8a",
  "#5e7fb8",
  "#b06ca0",
] as const;

export const pickAvatarColor = () =>
  AVATAR_COLORS[randomInt(AVATAR_COLORS.length)];

const BCRYPT_COST = 12;

// Not a secret — it hashes nothing anyone knows, and is safe to commit.
const DUMMY_HASH =
  "$2b$12$r9VqER932OAYxqEYCeEKh.tlQA0MBscrtNYY/pvdBG.pjlEnQ7YPO";

type AuthResult = {
  user: PublicUser;
  accessToken: string;
  refreshToken: string;
};

// One message for every way a refresh can fail. Which of them actually
// happened — unknown token, expired, revoked, reused — is information only an
// attacker benefits from.
const INVALID_SESSION = "Session expired, please sign in again";

const ACCOUNT_GONE = "Account no longer exists";

const issueSession = async (
  user: PublicUser,
  ctx: SessionContext,
  exec?: Executor,
): Promise<AuthResult> => {
  const refreshToken = randomToken();

  await authRepository.insertSession(
    {
      family: randomUUID(),
      userId: user.id,
      tokenHash: hashToken(refreshToken),
      expiresDays: env.refreshTokenDays,
      ...ctx,
    },
    exec,
  );

  return { user, accessToken: signToken({ sub: user.id }), refreshToken };
};

export async function register(
  { name, email, password }: RegisterBody,
  ctx: SessionContext,
): Promise<AuthResult> {
  // Hashed before the transaction opens. bcrypt at cost 12 takes ~250ms, and
  // holding a connection from a pool of ten for that long, doing no database
  // work, is the kind of thing that looks fine until it is ten users at once.
  const passwordHash = await bcrypt.hash(password, BCRYPT_COST);

  return withTransaction(async (client) => {
    const user = await authRepository.insertUser(
      { name, email, passwordHash, avatarColor: pickAvatarColor() },
      client,
    );
    return issueSession(user, ctx, client);
  });
}

export async function login(
  { email, password }: LoginBody,
  ctx: SessionContext,
): Promise<AuthResult> {
  const record = await authRepository.findAuthRecordByEmail(email);

  // Compared unconditionally, falling back to DUMMY_HASH when the email is
  // unknown, so both failures cost the same ~250ms. Returning early here would
  // answer in ~2ms and turn response time into a test for which emails have
  // accounts. For the same reason the two cases share one vague message.
  const passwordMatches = await bcrypt.compare(
    password,
    record?.passwordHash ?? DUMMY_HASH,
  );

  if (!record || !passwordMatches) {
    throw AppError.unauthorized("Invalid email or password");
  }

  const { passwordHash: _, ...user } = record;

  return issueSession(user, ctx);
}

/**
 * What the rotation transaction decided.
 *
 * A rejection is reported back as a value rather than thrown from inside the
 * transaction, because two of the rejection paths have to *write* — revoking a
 * compromised family — and throwing would roll that write back. The session
 * would be reported as dead to this one caller and remain perfectly usable to
 * everyone else, which is the opposite of what reuse detection is for.
 */
type RotateOutcome =
  | { ok: true; result: AuthResult }
  | { ok: false; reason: typeof INVALID_SESSION | typeof ACCOUNT_GONE };

export async function rotateSession(
  rawToken: string,
  ctx: SessionContext,
): Promise<AuthResult> {
  const tokenHash = hashToken(rawToken);

  const outcome = await withTransaction<RotateOutcome>(async (client) => {
    const session = await authRepository.lockSessionByTokenHash(
      tokenHash,
      env.refreshGraceSeconds,
      client,
    );

    // No row at all: never issued, or swept after expiry. Nothing to revoke.
    if (!session) return { ok: false, reason: INVALID_SESSION };

    if (session.revokedAt) {
      await authRepository.revokeFamily(session.family, client);
      return { ok: false, reason: INVALID_SESSION };
    }

    if (session.isExpired) return { ok: false, reason: INVALID_SESSION };

    // Spent, and not recently enough to be the two-tab race: a live refresh
    // token was copied. Kill the whole chain, including the successor the
    // legitimate client holds — one of the two parties is an attacker and
    // there is no telling which, so neither keeps the session.
    if (session.isReuse) {
      await authRepository.revokeFamily(session.family, client);
      return { ok: false, reason: INVALID_SESSION };
    }

    // Anything still here either was never rotated, or was rotated inside the
    // grace window — two tabs refreshing off one cookie a moment apart. The
    // second gets its own successor, and markSessionRotated below is a no-op
    // for it, which is what stops a stolen token from renewing its own grace
    // period on every attempt.

    const user = await authRepository.findById(session.userId, client);
    if (!user) return { ok: false, reason: ACCOUNT_GONE };

    await authRepository.markSessionRotated(session.id, client);

    const refreshToken = randomToken();

    await authRepository.insertSession(
      {
        // Same family, so reuse detection can still reach every link in the
        // chain this token descends from.
        family: session.family,
        userId: session.userId,
        tokenHash: hashToken(refreshToken),
        expiresDays: env.refreshTokenDays,
        ...ctx,
      },
      client,
    );

    return {
      ok: true,
      result: { user, accessToken: signToken({ sub: user.id }), refreshToken },
    };
  });

  // Thrown out here, once the transaction — and any revocation it performed —
  // has committed.
  if (!outcome.ok) throw AppError.unauthorized(outcome.reason);

  return outcome.result;
}

/**
 * Logout. Deliberately silent about whether the token meant anything.
 *
 * Signing out is not an operation that can fail from the caller's point of
 * view: the client is discarding its state regardless, and a 401 here would
 * only strand it holding a cookie it cannot get rid of.
 */
export async function revokeSession(rawToken: string): Promise<void> {
  await authRepository.revokeFamilyByTokenHash(hashToken(rawToken));
}

/** Sign out everywhere, including the device that asked. */
export async function revokeAllSessions(userId: string): Promise<void> {
  await authRepository.revokeAllForUser(userId);
}

/**
 * Changes a known password, then signs every other device out.
 *
 * Revoking all sessions and issuing a fresh one — rather than sparing the
 * current family — means this route needs nothing but the access token. The
 * caller's own family is identified by the refresh cookie, which it would
 * otherwise have to read just to exempt it, and the end state is the same.
 */
export async function changePassword(
  userId: string,
  { currentPassword, newPassword }: ChangePasswordBody,
  ctx: SessionContext,
): Promise<AuthResult> {
  const record = await authRepository.findCredentialsById(userId);
  if (!record) throw AppError.unauthorized(ACCOUNT_GONE);

  // Checked before bcrypt runs, so the guard costs nothing. The demo account's
  // credentials are printed on the login page, so letting whoever is signed in
  // as it set a new password would lock out every other visitor until somebody
  // edited the database by hand.
  if (env.demoEmail && record.email.toLowerCase() === env.demoEmail) {
    throw AppError.forbidden("The demo account's password cannot be changed");
  }

  // pass the raw password. bcrypt.compare hashes it internally, using the salt stored in currentHash
  const matches = await bcrypt.compare(currentPassword, record.passwordHash);

  // An early return here, unlike in `login`. There is no account to enumerate:
  // whoever is asking already proved they hold a token for this one, so the
  // response time tells them nothing they did not already know.
  if (!matches) {
    throw AppError.unauthorized("Current password is incorrect");
  }

  const passwordHash = await bcrypt.hash(newPassword, BCRYPT_COST);

  return withTransaction(async (client) => {
    const updated = await authRepository.updatePasswordHash(
      userId,
      passwordHash,
      client,
    );

    // The account was deleted between the check above and this write. Say so
    // rather than reporting a password change that went nowhere.
    if (!updated) throw AppError.unauthorized(ACCOUNT_GONE);

    await authRepository.revokeAllForUser(userId, client);

    // A reset link outstanding at this moment was either forgotten about or
    // requested by somebody else. Either way it must not outlive the password
    // it was meant to replace.
    await authRepository.deleteUserResets(userId, client);

    const user = await authRepository.findById(userId, client);
    if (!user) throw AppError.unauthorized(ACCOUNT_GONE);

    return issueSession(user, ctx, client);
  });
}

/**
 * Starts a reset. Returns nothing, and returns it identically whether or not
 * the address belongs to anyone.
 *
 * The controller answers the same way in both cases, which is the only reason
 * an unauthenticated endpoint accepting arbitrary email addresses is safe to
 * expose: otherwise it is a free oracle for "does this person have an
 * account here".
 */
export async function forgotPassword(email: string): Promise<void> {
  const record = await authRepository.findAuthRecordByEmail(email);

  const isDemo =
    !!env.demoEmail && record?.email.toLowerCase() === env.demoEmail;

  if (!record || isDemo) return;

  const token = randomToken();

  await withTransaction(async (client) => {
    // Asking for a second link retires the first, so at most one is live per
    // account and an older email sitting in an inbox stops working.
    await authRepository.deleteUserResets(record.id, client);

    await authRepository.insertPasswordReset(
      {
        tokenHash: hashToken(token),
        userId: record.id,
        expiresMinutes: env.resetTokenMinutes,
      },
      client,
    );
  });

  try {
    await sendPasswordResetEmail({
      to: record.email,
      name: record.name,
      token,
    });
  } catch (error) {
    // Swallowed on purpose. Letting a transport failure bubble would make this
    // endpoint answer 500 for registered addresses and 200 for unregistered
    // ones — rebuilding exactly the oracle the generic response exists to
    // prevent. The row stays behind, so a retry reuses the same flow.
    console.error("[auth] could not send password reset email", error);
  }
}

/**
 * Finishes a reset: consumes the link, sets the password, and ends every
 * session the account had.
 */
export async function resetPassword(
  { token, newPassword }: ResetPasswordBody,
  ctx: SessionContext,
): Promise<AuthResult> {
  const tokenHash = hashToken(token);

  const passwordHash = await bcrypt.hash(newPassword, BCRYPT_COST);

  return withTransaction(async (client) => {
    const reset = await authRepository.lockPasswordReset(tokenHash, client);

    // Unknown, already spent, or past its half hour. One message for all
    // three — a link that was genuinely used reads the same as a guessed one.
    if (!reset || reset.usedAt || reset.isExpired) {
      throw AppError.badRequest("This reset link is invalid or has expired");
    }

    await authRepository.markResetUsed(tokenHash, client);

    const updated = await authRepository.updatePasswordHash(
      reset.userId,
      passwordHash,
      client,
    );
    if (!updated) throw AppError.unauthorized(ACCOUNT_GONE);

    // Every session, with no exception for the current device — unlike
    // changePassword, which starts from a caller who could prove who they
    // were. A reset is the flow for someone who has lost control of the
    // account, so there is nothing here worth trusting.
    await authRepository.revokeAllForUser(reset.userId, client);

    const user = await authRepository.findById(reset.userId, client);
    if (!user) throw AppError.unauthorized(ACCOUNT_GONE);

    return issueSession(user, ctx, client);
  });
}

export async function getProfile(userId: string): Promise<PublicUser> {
  const user = await authRepository.findById(userId);

  // A signed token whose user no longer exists: the credential itself is spent,
  // so this is a 401 telling the client to sign in again, not a 404 implying
  // the request might work later.
  if (!user) throw AppError.unauthorized("Account no longer exists");

  return user;
}

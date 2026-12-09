import { pooled, query, type Executor } from "../../config/db.ts";
import type { SessionContext } from "./auth.types.ts";
import type { PublicUser } from "../../types/user.ts";

/**
 * The client-facing projection of a user row.
 *
 * Aliased to camelCase here so that column naming stays an internal detail of
 * this file, and deliberately without `password_hash`: anything selected
 * through this list is safe to hand straight to a response. The one query that
 * needs the hash spells it out separately.
 */
const PUBLIC_COLUMNS = `id,
            name,
            email,
            avatar_color AS "avatarColor",
            created_at   AS "createdAt"`;

type AuthRecord = PublicUser & {
  passwordHash: string;
};

export const insertUser = async (
  input: {
    name: string;
    email: string;
    passwordHash: string;
    avatarColor: string;
  },
  exec: Executor = pooled,
): Promise<PublicUser> => {
  // No pre-flight "is this email taken?" check: two concurrent registrations
  // would both pass it. The unique index on lower(email) is the real guard, so
  // a duplicate surfaces here as a 23505, which errorHandler.ts maps to a 409.
  const { rows } = await exec.query<PublicUser>(
    `INSERT INTO users (name, email, password_hash, avatar_color)
     VALUES ($1, $2, $3, $4)
     RETURNING ${PUBLIC_COLUMNS}`,
    [input.name, input.email, input.passwordHash, input.avatarColor],
  );

  return rows[0];
};

/**
 * Finds the user to authenticate a sign-in against, or null when the email is
 * not registered. The only query in the module that selects a password hash.
 */
export const findAuthRecordByEmail = async (
  email: string,
): Promise<AuthRecord | null> => {
  // `lower(email)` rather than `email`, even though auth.schema.ts has already
  // lowercased the input: the index is on the expression lower(email), and a
  // plain `email = $1` cannot use it and would sequentially scan users.
  const { rows } = await query<AuthRecord>(
    `SELECT ${PUBLIC_COLUMNS},
            password_hash AS "passwordHash"
       FROM users
      WHERE lower(email) = $1
      LIMIT 1`,
    [email],
  );

  return rows[0] ?? null;
};

/**
 * Takes an optional executor because the password flows read the user back
 * after writing it, while holding a row lock. Going through the pool there
 * would check out a second connection to read data the open transaction has
 * already changed, and see the pre-update row.
 */
export const findById = async (
  id: string,
  exec: Executor = pooled,
): Promise<PublicUser | null> => {
  const { rows } = await exec.query<PublicUser>(
    `SELECT ${PUBLIC_COLUMNS}
       FROM users
      WHERE id = $1
      LIMIT 1`,
    [id],
  );

  return rows[0] ?? null;
};

/* -------------------------------------------------------------------------- */
/*                                  sessions                                  */
/* -------------------------------------------------------------------------- */

const SESSION_COLUMNS = `id,
            family,
            user_id    AS "userId",
            expires_at AS "expiresAt",
            rotated_at AS "rotatedAt",
            revoked_at AS "revokedAt"`;

type SessionRow = {
  id: string;
  family: string;
  userId: string;
  expiresAt: Date;
  rotatedAt: Date | null;
  revokedAt: Date | null;
  isExpired: boolean;
  isReuse: boolean;
};

/**
 * Takes a lifetime in days rather than a computed `expires_at`, so the deadline
 * is set by the same clock that later tests it. A `Date` built in Node would be
 * written from the app server's clock and read back against the database's,
 * which is a difference nobody notices until the two drift.
 */
export const insertSession = async (
  input: {
    family: string;
    userId: string;
    tokenHash: string;
    expiresDays: number;
  } & SessionContext,
  exec: Executor = pooled,
): Promise<string> => {
  const { rows } = await exec.query<{ id: string }>(
    `INSERT INTO sessions (family, user_id, token_hash, expires_at, user_agent, ip)
     VALUES ($1, $2, $3, now() + ($4::int * interval '1 day'), $5, $6)
     RETURNING id`,
    [
      input.family,
      input.userId,
      input.tokenHash,
      input.expiresDays,
      input.userAgent ?? null,
      input.ip ?? null,
    ],
  );

  return rows[0].id;
};

export const lockSessionByTokenHash = async (
  tokenHash: string,
  graceSeconds: number,
  exec: Executor,
): Promise<SessionRow | null> => {
  const { rows } = await exec.query<SessionRow>(
    `SELECT ${SESSION_COLUMNS},
            expires_at <= now() AS "isExpired",
            (rotated_at IS NOT NULL
             AND rotated_at <= now() - ($2::int * interval '1 second')
            ) AS "isReuse"
       FROM sessions
      WHERE token_hash = $1
      LIMIT 1
        FOR UPDATE`,
    [tokenHash, graceSeconds],
  );

  return rows[0] ?? null;
};

/**
 * Stamps a session as spent.
 *
 * `AND rotated_at IS NULL` is doing real work: it makes the call idempotent, so
 * a refresh arriving through the grace window cannot push the window forward.
 * Were the timestamp overwritten each time, a stolen token presented in a loop
 * would stay inside its grace period indefinitely and never trip reuse
 * detection.
 *
 */
export const markSessionRotated = async (
  id: string,
  exec: Executor = pooled,
): Promise<void> => {
  await exec.query(
    `UPDATE sessions
        SET rotated_at = clock_timestamp()
      WHERE id = $1
        AND rotated_at IS NULL`,
    [id],
  );
};

/**
 * Logout: kills the entire rotation chain the given token belongs to, not just
 * that one row.
 *
 * The earlier rows in the family are already rotated and so would trip reuse
 * detection anyway, but revoking the family says what is meant — and it closes
 * the window where a rotated-but-still-in-grace predecessor would otherwise be
 * honoured for a few more seconds after the user asked to be signed out.
 */
export const revokeFamilyByTokenHash = async (
  tokenHash: string,
  exec: Executor = pooled,
): Promise<void> => {
  await exec.query(
    `UPDATE sessions
        SET revoked_at = now()
      WHERE family = (SELECT family FROM sessions WHERE token_hash = $1)
        AND revoked_at IS NULL`,
    [tokenHash],
  );
};

/** Reuse detection: a token outside its grace window came back, so the chain is compromised. */
export const revokeFamily = async (
  family: string,
  exec: Executor = pooled,
): Promise<void> => {
  await exec.query(
    `UPDATE sessions
        SET revoked_at = now()
      WHERE family = $1
        AND revoked_at IS NULL`,
    [family],
  );
};

/** Sign out every device: password change, password reset, and /logout-all. */
export const revokeAllForUser = async (
  userId: string,
  exec: Executor = pooled,
): Promise<void> => {
  await exec.query(
    `UPDATE sessions
        SET revoked_at = now()
      WHERE user_id = $1
        AND revoked_at IS NULL`,
    [userId],
  );
};

/**
 * Drops rows no decision can depend on any more.
 *
 * Expiry is the cutoff rather than revocation, because a revoked row still has
 * to be remembered: deleting it would turn a stolen token from "reuse, revoke
 * the family" into an unremarkable unknown-token 401.
 */
export const deleteExpiredSessions = async (): Promise<number> => {
  const { rowCount } = await query(
    `DELETE FROM sessions
      WHERE expires_at <= now()`,
  );

  return rowCount ?? 0;
};

/* -------------------------------------------------------------------------- */
/*                            passwords and resets                            */
/* -------------------------------------------------------------------------- */

/**
 * What a change-password request needs to check itself against: the hash to
 * compare, plus the email so the demo-account guard can run before any bcrypt
 * work. Both come from one row, so asking for the email costs nothing.
 *
 * Separate from `findAuthRecordByEmail` because the caller here arrived with a
 * token and so knows a user id, not an email — and because this one has no
 * reason to drag the public columns along.
 */
export const findCredentialsById = async (
  userId: string,
): Promise<{ passwordHash: string; email: string } | null> => {
  const { rows } = await query<{ passwordHash: string; email: string }>(
    `SELECT password_hash AS "passwordHash",
            email
       FROM users
      WHERE id = $1
      LIMIT 1`,
    [userId],
  );

  return rows[0] ?? null;
};

/**
 * Returns false when no row matched, which means the account was deleted
 * between the password check and this write. The caller turns that into a 401
 * rather than reporting a successful change that never landed.
 */
export const updatePasswordHash = async (
  userId: string,
  passwordHash: string,
  exec: Executor = pooled,
): Promise<boolean> => {
  const { rowCount } = await exec.query(
    `UPDATE users
        SET password_hash = $2
      WHERE id = $1`,
    [userId, passwordHash],
  );

  return (rowCount ?? 0) > 0;
};

export type PasswordResetRow = {
  userId: string;
  expiresAt: Date;
  usedAt: Date | null;
  isExpired: boolean;
};

/** Lifetime in minutes, computed in SQL — see `insertSession` on why. */
export const insertPasswordReset = async (
  input: { tokenHash: string; userId: string; expiresMinutes: number },
  exec: Executor = pooled,
): Promise<void> => {
  await exec.query(
    `INSERT INTO password_resets (token_hash, user_id, expires_at)
     VALUES ($1, $2, now() + ($3::int * interval '1 minute'))`,
    [input.tokenHash, input.userId, input.expiresMinutes],
  );
};

export const lockPasswordReset = async (
  tokenHash: string,
  exec: Executor,
): Promise<PasswordResetRow | null> => {
  const { rows } = await exec.query<PasswordResetRow>(
    `SELECT user_id    AS "userId",
            expires_at AS "expiresAt",
            used_at    AS "usedAt",
            expires_at <= now() AS "isExpired"
       FROM password_resets
      WHERE token_hash = $1
      LIMIT 1
        FOR UPDATE`,
    [tokenHash],
  );

  return rows[0] ?? null;
};

export const markResetUsed = async (
  tokenHash: string,
  exec: Executor = pooled,
): Promise<void> => {
  await exec.query(
    `UPDATE password_resets
        SET used_at = now()
      WHERE token_hash = $1
        AND used_at IS NULL`,
    [tokenHash],
  );
};

/**
 * Invalidates every reset link a user currently holds.
 *
 * Called when issuing a new one, so that requesting a second email silently
 * retires the first, and again after a successful reset. Deleted rather than
 * marked used: unlike sessions there is no reuse detection to feed, so a spent
 * link has no story left to tell.
 */
export const deleteUserResets = async (
  userId: string,
  exec: Executor = pooled,
): Promise<void> => {
  await exec.query(`DELETE FROM password_resets WHERE user_id = $1`, [userId]);
};

export const deleteExpiredPasswordResets = async (): Promise<number> => {
  const { rowCount } = await query(
    `DELETE FROM password_resets
      WHERE expires_at <= now()`,
  );

  return rowCount ?? 0;
};

import type { LoginBody, RegisterBody } from "./auth.schema.ts";
import type { PublicUser } from "./auth.types.ts";
import * as authRepository from "./auth.repository.ts";
import { signToken } from "../../utils/jwt.ts";
import { AppError } from "../../utils/AppError.ts";
import bcrypt from "bcryptjs";
import { randomInt } from "node:crypto";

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
  token: string;
};

export async function register({
  name,
  email,
  password,
}: RegisterBody): Promise<AuthResult> {
  const passwordHash = await bcrypt.hash(password, BCRYPT_COST);

  const user = await authRepository.insertUser({
    name,
    email,
    passwordHash,
    avatarColor: pickAvatarColor(),
  });

  return { user, token: signToken({ sub: user.id }) };
}

export async function login({
  email,
  password,
}: LoginBody): Promise<AuthResult> {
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

  return { user, token: signToken({ sub: user.id }) };
}

export async function getProfile(userId: string): Promise<PublicUser> {
  const user = await authRepository.findById(userId);

  // A signed token whose user no longer exists: the credential itself is spent,
  // so this is a 401 telling the client to sign in again, not a 404 implying
  // the request might work later.
  if (!user) throw AppError.unauthorized("Account no longer exists");

  return user;
}

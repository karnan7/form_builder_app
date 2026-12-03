import { query } from "../../config/db.ts";
import type { PublicUser } from "./auth.types.ts";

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

export type AuthRecord = PublicUser & {
  passwordHash: string;
};

export const insertUser = async (input: {
  name: string;
  email: string;
  passwordHash: string;
  avatarColor: string;
}): Promise<PublicUser> => {
  // No pre-flight "is this email taken?" check: two concurrent registrations
  // would both pass it. The unique index on lower(email) is the real guard, so
  // a duplicate surfaces here as a 23505, which errorHandler.ts maps to a 409.
  const { rows } = await query<PublicUser>(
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

export const findById = async (id: string): Promise<PublicUser | null> => {
  const { rows } = await query<PublicUser>(
    `SELECT ${PUBLIC_COLUMNS}
       FROM users
      WHERE id = $1
      LIMIT 1`,
    [id],
  );

  return rows[0] ?? null;
};

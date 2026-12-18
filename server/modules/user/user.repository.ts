import { pooled, query, type Executor } from "../../config/db.ts";
import type { UpdateUserInput } from "./user.types.ts";
import type { PublicUser } from "../../types/user.ts";

const PUBLIC_COLUMNS = `id,
            name,
            email,
            avatar_color AS "avatarColor",
            created_at   AS "createdAt"`;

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

/**
 * Maps the update surface onto columns.
 *
 * Interpolating `col` into the statement is safe precisely because the values
 * come from this object and never from the request: the key is looked up here,
 * so a key an attacker invents finds no entry and contributes no SQL.
 */
const SCALAR_COLUMNS: Record<keyof UpdateUserInput, string> = {
  name: "name",
  avatarColor: "avatar_color",
};

/**
 * Returns null when no row matched, which at this point means the account was
 * deleted between the caller being authenticated and this write. The service
 * turns that into a 401 rather than reporting an update that never landed.
 */
export const updateUser = async (
  id: string,
  patch: UpdateUserInput,
  exec: Executor = pooled,
): Promise<PublicUser | null> => {
  const sets: string[] = [];
  const params: unknown[] = [id];

  for (const [key, col] of Object.entries(SCALAR_COLUMNS)) {
    if (key in patch) {
      params.push(patch[key as keyof UpdateUserInput]);
      sets.push(`${col} = $${params.length}`);
    }
  }

  // updateProfileBody rejects an empty patch, so reaching this is a service bug
  // rather than a user one — but an UPDATE with no SET clause is a syntax
  // error, so it cannot be left to fall through.
  if (sets.length === 0) return findById(id, exec);

  const { rows } = await exec.query<PublicUser>(
    `UPDATE users
        SET ${sets.join(", ")}
      WHERE id = $1
      RETURNING ${PUBLIC_COLUMNS}`,
    params,
  );

  return rows[0] ?? null;
};

/**
 * Deletes the account and, by cascade, everything hanging off it: sessions and
 * password_resets reference users(id) ON DELETE CASCADE, forms do too, and
 * responses cascade from forms. So this single statement is the whole erasure —
 * see db/migrations/. Nothing is left behind to sweep.
 *
 * Returns whether a row went, so the service can answer without a preceding
 * SELECT.
 */
export const deleteUser = async (id: string): Promise<boolean> => {
  const { rowCount } = await query(`DELETE FROM users WHERE id = $1`, [id]);

  return rowCount === 1;
};

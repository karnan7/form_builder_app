import { z } from "zod";

const name = z.string().trim().min(1).max(80);

const avatarColor = z
  .string()
  .trim()
  .regex(/^#[0-9a-fA-F]{6}$/, "Must be a hex colour such as #7fd1c7")
  // Stored lowercase so the client's `color === swatch` comparison, which uses
  // lowercase literals, marks the right swatch as selected.
  .transform((value) => value.toLowerCase());

export const updateProfileBody = z
  .object({
    name: name.optional(),
    avatarColor: avatarColor.optional(),
  })
  // Unknown keys are stripped by default, so a body of nothing but junk arrives
  // empty. Without this it reaches the repository and builds an UPDATE with no
  // SET clause, which is a syntax error rather than a 422.
  .refine((body) => Object.keys(body).length > 0, {
    message: "No fields to update",
  });

/**
 * Rejects a malformed id before it reaches Postgres, where a non-uuid compared
 * against a uuid column raises an error instead of matching nothing.
 */
export const idParam = z.object({ id: z.uuid() });

export type UpdateProfileBody = z.infer<typeof updateProfileBody>;
export type IdParam = z.infer<typeof idParam>;

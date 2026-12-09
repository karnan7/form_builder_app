import type { User } from "./auth";

/** Body of `PATCH /users/:id` — send only the fields that changed. */
export type UpdateProfileInput = Partial<Pick<User, "name" | "avatarColor">>;

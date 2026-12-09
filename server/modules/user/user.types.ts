import type { PublicUser } from "../../types/user.ts";

export type UpdateUserInput = Partial<Pick<PublicUser, "name" | "avatarColor">>;

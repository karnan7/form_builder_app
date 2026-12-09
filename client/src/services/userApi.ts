import type { User } from "../types/auth";
import type { UpdateProfileInput } from "../types/user";
import { api } from "../lib/api";

/**
 * The account itself, as opposed to the session: `/auth` owns signing in and
 * out, this owns the record behind it.
 *
 * Both routes take the id in the path, so the server has to confirm it matches
 * the caller — otherwise any signed-in user could edit or delete another.
 */
export const userApi = {
  updateProfile: (id: string, input: UpdateProfileInput) =>
    api.patch<User>(`/users/${id}`, input),
  deleteAccount: (id: string) => api.delete(`/users/${id}`),
};

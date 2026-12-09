export type User = {
  id: string;
  name: string;
  email: string;
  avatarColor: string;
  /** ISO 8601 — a `Date` on the server, serialized to a string over the wire. */
  createdAt: string;
};

/** Body of `PATCH /users/:id` — send only the fields that changed. */
export type UpdateProfileInput = Partial<Pick<User, "name" | "avatarColor">>;

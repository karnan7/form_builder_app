export type User = {
  id: string;
  name: string;
  email: string;
  avatarColor: string;
  /** ISO 8601 — a `Date` on the server, serialized to a string over the wire. */
  createdAt: string;
};

export type AuthResponse = {
  accessToken: string;
  user: User;
};

export type LoginInput = {
  email: string;
  password: string;
};

export type RegisterInput = {
  name: string;
  email: string;
  password: string;
};

export type ChangePasswordInput = {
  currentPassword: string;
  newPassword: string;
};

export type ForgotPasswordInput = {
  email: string;
};

export type ResetPasswordInput = {
  /** From the `?token=` query param on the emailed reset link. */
  token: string;
  newPassword: string;
};

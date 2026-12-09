import { createContext } from "react";
import type {
  ChangePasswordInput,
  ForgotPasswordInput,
  LoginInput,
  RegisterInput,
  ResetPasswordInput,
} from "../../types/auth";
import type { User } from "../../types/user";

export const AUTH_STATUS = {
  Loading: "loading",
  Authenticated: "authenticated",
  Unauthenticated: "unauthenticated",
} as const;

/** "loading" | "authenticated" | "unauthenticated", derived from the object above */
export type AuthStatus = (typeof AUTH_STATUS)[keyof typeof AUTH_STATUS];

export type AuthContextValue = {
  user: User | null;
  isLoading: boolean;
  status: AuthStatus;
  isAuthenticated: boolean;
  login: (input: LoginInput) => Promise<User>;
  register: (input: RegisterInput) => Promise<User>;
  logout: () => Promise<void>;
  logoutAll: () => Promise<void>;
  changePassword: (input: ChangePasswordInput) => Promise<void>;
  forgotPassword: (input: ForgotPasswordInput) => Promise<string>;
  resetPassword: (input: ResetPasswordInput) => Promise<User>;
  refetchUser: () => Promise<User>;
};

export const AuthContext = createContext<AuthContextValue | null>(null);

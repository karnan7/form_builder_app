import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import type {
  AuthResponse,
  ChangePasswordInput,
  ForgotPasswordInput,
  LoginInput,
  RegisterInput,
  ResetPasswordInput,
} from "../../types/auth";
import { AUTH_STATUS, AuthContext, type AuthStatus } from "./auth-context";
import {
  api,
  refreshSession,
  setAccessToken,
  setOnAuthFailure,
} from "../../lib/api";
import type { User } from "../../types/user";

const CHANNEL_NAME = "form-builder-auth";

/** Tells every other open tab to drop its session too. */
function broadcastLogout(): void {
  if (typeof BroadcastChannel === "undefined") return;
  const channel = new BroadcastChannel(CHANNEL_NAME);
  channel.postMessage("logout");
  channel.close();
}

export function AuthProvider({ children }: Readonly<{ children: ReactNode }>) {
  const [user, setUser] = useState<User | null>(null);
  const [status, setStatus] = useState<AuthStatus>(AUTH_STATUS.Loading);

  const applySession = useCallback((data: AuthResponse) => {
    setAccessToken(data.accessToken);
    setUser(data.user);
    setStatus(AUTH_STATUS.Authenticated);
  }, []);

  const clearSession = useCallback(() => {
    setAccessToken(null);
    setUser(null);
    setStatus(AUTH_STATUS.Unauthenticated);
  }, []);

  // 1. On page load, try to restore the session from the refresh cookie.
  //    refreshSession() dedupes, so StrictMode's double-run makes only one request.
  useEffect(() => {
    let cancelled = false;
    refreshSession()
      .then((data) => {
        if (!cancelled) applySession(data);
      })
      .catch(() => {
        if (!cancelled) clearSession();
      });
    return () => {
      cancelled = true;
    };
  }, [applySession, clearSession]);

  // 2. If a refresh fails later (session expired / revoked), log out locally.
  useEffect(() => {
    setOnAuthFailure(clearSession);
    return () => setOnAuthFailure(null);
  }, [clearSession]);

  // 3. Logging out in one tab logs out every open tab.
  useEffect(() => {
    if (typeof BroadcastChannel === "undefined") return;
    const channel = new BroadcastChannel(CHANNEL_NAME);
    channel.onmessage = (event) => {
      if (event.data === "logout") clearSession();
    };
    return () => channel.close();
  }, [clearSession]);

  // Errors are re-thrown so the login/register form can show them.
  const login = useCallback(
    async (input: LoginInput) => {
      const data = await api.post<AuthResponse>("/auth/login", input, {
        skipAuthRefresh: true,
      });
      applySession(data);
      return data.user;
    },
    [applySession],
  );

  const register = useCallback(
    async (input: RegisterInput) => {
      const data = await api.post<AuthResponse>("/auth/register", input, {
        skipAuthRefresh: true,
      });
      applySession(data);
      return data.user;
    },
    [applySession],
  );

  const logout = useCallback(async () => {
    try {
      await api.post("/auth/logout", undefined, { skipAuthRefresh: true });
    } finally {
      // Clear locally even if the server call fails (e.g. offline).
      clearSession();
      broadcastLogout();
    }
  }, [clearSession]);

  // Needs a bearer token: it acts on every session the user has, so the server
  // has to know who is asking. No skipAuthRefresh — if the access token has
  // lapsed, refreshing and retrying is exactly right.
  const logoutAll = useCallback(async () => {
    try {
      await api.post("/auth/logout-all");
    } finally {
      clearSession();
      broadcastLogout();
    }
  }, [clearSession]);

  // The server revoked every session and issued a replacement. Applying it keeps
  // this device signed in; dropping it would leave an access token in memory
  // whose refresh cookie is already dead, so the next refresh would sign out.
  const changePassword = useCallback(
    async (input: ChangePasswordInput) => {
      const data = await api.post<AuthResponse>("/auth/change-password", input);
      applySession(data);
    },
    [applySession],
  );

  // `data` is null here — the message is the entire payload. The server words it
  // identically whether or not the address is registered, so showing it verbatim
  // cannot leak who has an account.
  const forgotPassword = useCallback(async (input: ForgotPasswordInput) => {
    const body = await api.raw<null>({
      method: "POST",
      url: "/auth/forgot-password",
      data: input,
      skipAuthRefresh: true,
    });
    return (
      body.message ?? "If that email is registered, a reset link is on its way"
    );
  }, []);

  // Like changePassword, except the caller was not signed in beforehand, so this
  // signs them in. skipAuthRefresh because a 401 here means a spent reset token,
  // not an expired session worth refreshing.
  const resetPassword = useCallback(
    async (input: ResetPasswordInput) => {
      const data = await api.post<AuthResponse>("/auth/reset-password", input, {
        skipAuthRefresh: true,
      });
      applySession(data);
      return data.user;
    },
    [applySession],
  );

  const refetchUser = useCallback(async () => {
    const fresh = await api.get<User>("/auth/me");
    setUser(fresh);
    return fresh;
  }, []);

  const value = useMemo(
    () => ({
      user,
      isLoading: status === AUTH_STATUS.Loading,
      status,
      isAuthenticated: status === AUTH_STATUS.Authenticated,
      login,
      register,
      logout,
      logoutAll,
      changePassword,
      forgotPassword,
      resetPassword,
      refetchUser,
    }),
    [
      user,
      status,
      login,
      register,
      logout,
      logoutAll,
      changePassword,
      forgotPassword,
      resetPassword,
      refetchUser,
    ],
  );
  return <AuthContext value={value}>{children}</AuthContext>;
}

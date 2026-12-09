import type { Request, Response } from "express";
import type {
  ChangePasswordBody,
  ForgotPasswordBody,
  LoginBody,
  RegisterBody,
  ResetPasswordBody,
} from "./auth.schema.ts";
import type { SessionContext } from "./auth.types.ts";
import { created, noContent, ok } from "../../utils/response.ts";
import * as authService from "./auth.service.ts";
import { getUser } from "../../middleware/auth.ts";
import { AppError } from "../../utils/AppError.ts";
import {
  REFRESH_COOKIE,
  clearRefreshCookie,
  setRefreshCookie,
} from "../../utils/cookies.ts";

/**
 * Who and what is asking, stored on the session row so that revoking a device
 * later can be described to the user as something other than a uuid.
 *
 * `req.ip` is only as trustworthy as the proxy in front of it — see the note in
 * app.ts about `trust proxy`.
 */
const sessionContext = (req: Request): SessionContext => ({
  userAgent: req.get("user-agent"),
  ip: req.ip,
});

const readRefreshCookie = (req: Request): string | undefined =>
  req.cookies?.[REFRESH_COOKIE];

export const getMe = async (req: Request, res: Response) => {
  const { sub } = getUser(req);
  const result = await authService.getProfile(sub);
  return ok(res, result);
};

export const register = async (req: Request, res: Response) => {
  const body = req.validated!.body as RegisterBody;

  const { refreshToken, ...payload } = await authService.register(
    body,
    sessionContext(req),
  );

  setRefreshCookie(res, refreshToken);
  return created(res, payload, { message: "Account created" });
};

export const login = async (req: Request, res: Response) => {
  const body = req.validated!.body as LoginBody;

  const { refreshToken, ...payload } = await authService.login(
    body,
    sessionContext(req),
  );

  setRefreshCookie(res, refreshToken);
  return ok(res, payload, { message: "Signed in" });
};

/**
 * Trades the refresh cookie for a new access token, and rotates the cookie.
 *
 * Mounted without `requireAuth`: the caller's access token is expired by
 * definition — that is why it is here — so the cookie is the only credential
 * this route has to work with.
 */
export const refresh = async (req: Request, res: Response) => {
  const token = readRefreshCookie(req);

  // No cookie at all, which is the ordinary case for a first-time visitor: the
  // client calls this on mount to find out whether a session exists to restore.
  // A 401 is the answer "no", not a problem worth logging.
  if (!token) {
    clearRefreshCookie(res);
    throw AppError.unauthorized("Session expired, please sign in again");
  }

  try {
    const { refreshToken, ...payload } = await authService.rotateSession(
      token,
      sessionContext(req),
    );

    setRefreshCookie(res, refreshToken);
    return ok(res, payload);
  } catch (error) {
    // Any rejection — expired, revoked, or reuse detected — means the cookie is
    // spent. Dropping it stops the client presenting a dead token on every page
    // load for the next seven days. The header is set before the error handler
    // writes the body, so it still ships with the 401.
    clearRefreshCookie(res);
    throw error;
  }
};

/**
 * Logout. Also unauthenticated, for the same reason as `refresh`: by the time
 * someone clicks sign out their access token has usually lapsed, and refusing
 * would strand them holding a cookie they cannot get rid of.
 */
export const logout = async (req: Request, res: Response) => {
  const token = readRefreshCookie(req);

  if (token) await authService.revokeSession(token);

  // Cleared unconditionally. There is no failure mode worth reporting here —
  // the client is discarding its state either way, so the only useful outcome
  // is the one where the cookie goes too.
  clearRefreshCookie(res);
  return noContent(res);
};

export const logoutAll = async (req: Request, res: Response) => {
  const { sub } = getUser(req);

  await authService.revokeAllSessions(sub);
  clearRefreshCookie(res);
  return noContent(res);
};

export const changePassword = async (req: Request, res: Response) => {
  const { sub } = getUser(req);
  const body = req.validated!.body as ChangePasswordBody;

  // Every other device was signed out; this response carries the replacement
  // session so the one that asked stays signed in.
  const { refreshToken, ...payload } = await authService.changePassword(
    sub,
    body,
    sessionContext(req),
  );

  setRefreshCookie(res, refreshToken);
  return ok(res, payload, { message: "Password updated" });
};

export const forgotPassword = async (req: Request, res: Response) => {
  const { email } = req.validated!.body as ForgotPasswordBody;

  // Not awaited on purpose. Registered addresses do a DB write and an email
  // send; unknown ones return after a lookup. Waiting here would make the
  // response time reveal which emails have accounts.
  // TODO(phase-2): Move to a BullMQ queue (retries, survives restarts).
  // Enqueue only { email }; never put the plain token in the queue.
  void authService.forgotPassword(email);

  // Deliberately identical whether or not that address has an account, and
  // deliberately vague about what was sent. The service is silent for unknown
  // addresses and swallows transport failures for the same reason: any
  // difference visible from out here turns this into a free check for whether
  // somebody has signed up.
  return ok(res, null, {
    message: "If that email is registered, a reset link is on its way",
  });
};

export const resetPassword = async (req: Request, res: Response) => {
  const body = req.validated!.body as ResetPasswordBody;

  const { refreshToken, ...payload } = await authService.resetPassword(
    body,
    sessionContext(req),
  );

  setRefreshCookie(res, refreshToken);
  return ok(res, payload, { message: "Password reset" });
};

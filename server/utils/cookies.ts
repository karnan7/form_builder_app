import type { CookieOptions, Response } from "express";
import { env, isProd } from "../config/env.ts";

export const REFRESH_COOKIE = "rt";

/**
 * Scoped to the auth routes rather than "/" so the refresh token rides along
 * with four endpoints instead of every request the API will ever grow. The
 * path must cover both /refresh and /logout, and must match on the way out —
 * a clearCookie with a different path silently leaves the cookie in place.
 */
const COOKIE_PATH = "/api/auth";

const MS_PER_DAY = 24 * 60 * 60 * 1000;

const baseOptions = (): CookieOptions => ({
  // The whole point: JavaScript cannot read this, so an XSS that drains
  // localStorage still cannot steal the long-lived credential.
  httpOnly: true,

  // SameSite=None is invalid without Secure, so a cross-site deployment forces
  // HTTPS whether or not NODE_ENV says production.
  secure: isProd || env.cookieCrossSite,

  // "lax" keeps a meaningful CSRF defence and is enough for a same-site setup
  // — note localhost:5173 → localhost:8000 is same-site, since the port is not
  // part of the comparison. See the COOKIE_CROSS_SITE note in config/env.ts.
  sameSite: env.cookieCrossSite ? "none" : "lax",

  path: COOKIE_PATH,
});

export const setRefreshCookie = (res: Response, token: string) => {
  res.cookie(REFRESH_COOKIE, token, {
    ...baseOptions(),

    // Mirrors the row's expires_at. The browser dropping the cookie is only a
    // convenience; the database remains the authority on whether a refresh
    // token is still live.
    maxAge: env.refreshTokenDays * MS_PER_DAY,
  });
};

/**
 * Sent on logout and on every failed refresh, so a client holding a token we
 * have already revoked stops presenting it on each page load.
 *
 * `maxAge` is omitted on purpose — clearCookie must match the attributes the
 * cookie was set with apart from expiry, and supplying both confuses it.
 */
export const clearRefreshCookie = (res: Response) => {
  res.clearCookie(REFRESH_COOKIE, baseOptions());
};

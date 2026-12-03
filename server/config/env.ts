import dotenv from "dotenv";

type NodeEnv = "development" | "production" | "test";

dotenv.config();

const requiredEnv = ["DATABASE_URL", "JWT_SECRET"];

requiredEnv.forEach((key) => {
  if (!process.env[key]) {
    throw new Error(`Missing environment variable: ${key}`);
  }
});

// Hoisted out of the object literal below so appUrl can fall back to it.
const clientUrls = process.env.CLIENT_URL?.split(",")
  .map((url) => url.trim())
  .filter(Boolean) || ["http://localhost:5173"];

export const env = Object.freeze({
  port: Number(process.env.PORT) || 8000,
  nodeEnv: (process.env.NODE_ENV as NodeEnv) ?? "development",
  clientUrls,
  databaseUrl: process.env.DATABASE_URL || "",
  jwtSecret: process.env.JWT_SECRET || "",

  // Where the client lives, used to build links we put in emails. The first
  // entry of clientUrls is the fallback so a single-origin setup needs no
  // extra variable.
  appUrl: process.env.APP_URL || clientUrls[0],

  // Minutes, not a jwt duration string: this value is also compared against
  // timestamps when deciding whether a rotated refresh token is still inside
  // its grace window, and a string like "15m" cannot be used for arithmetic.
  accessTokenMinutes: Number(process.env.ACCESS_TOKEN_MINUTES) || 15,

  // How long a login survives. Each rotation issues a fresh window, so this is
  // "days of inactivity before you are signed out", not a hard session cap.
  refreshTokenDays: Number(process.env.REFRESH_TOKEN_DAYS) || 7,

  // Seconds during which a already-rotated refresh token is answered with its
  // successor instead of tripping reuse detection. Covers the honest race
  // where two tabs refresh off the same cookie at once.
  refreshGraceSeconds: Number(process.env.REFRESH_GRACE_SECONDS) || 15,

  // Short on purpose: a reset link is a bearer credential sitting in an inbox.
  resetTokenMinutes: Number(process.env.RESET_TOKEN_MINUTES) || 30,

  // True when the client is served from a different registrable domain than
  // this API (say app.vercel.app calling api.onrender.com). Such a cookie is
  // cross-site, so it only works as SameSite=None; Secure — which also means
  // HTTPS, and means SameSite stops carrying any CSRF protection. Hosting both
  // under one parent domain lets this stay false and is the better setup.
  cookieCrossSite: process.env.COOKIE_CROSS_SITE === "true",
  gemini: {
    apiKey: process.env.GEMINI_API_KEY || "",
    model: process.env.GEMINI_MODEL || "gemini-2.0-flash",
  },
});

export const isProd = env.nodeEnv === "production";

export const isDev = env.nodeEnv === "development";

export const isTest = env.nodeEnv === "test";

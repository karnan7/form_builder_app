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

  // appUrl is one URL used to build links you send out, such as a password reset email: ${appUrl}/reset-password?token=...
  appUrl: process.env.APP_URL || clientUrls[0],

  accessTokenMinutes: Number(process.env.ACCESS_TOKEN_MINUTES) || 15,
  refreshTokenDays: Number(process.env.REFRESH_TOKEN_DAYS) || 7,

  // Seconds during which a already-rotated refresh token is answered with its
  // successor instead of tripping reuse detection. Covers the honest race
  // where two tabs refresh off the same cookie at once.
  refreshGraceSeconds: Number(process.env.REFRESH_GRACE_SECONDS) || 15,

  //  This is how long a password reset link works. Anyone who has that link can change the password, and it sits in an email inbox where it could leak. So it expires quickly.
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

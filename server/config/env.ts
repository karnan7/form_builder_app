import dotenv from "dotenv";

type NodeEnv = "development" | "production" | "test";

dotenv.config();

const requiredEnv = ["DATABASE_URL", "JWT_SECRET"];

requiredEnv.forEach((key) => {
  if (!process.env[key]) {
    throw new Error(`Missing environment variable: ${key}`);
  }
});

/**
 * Reads a numeric setting.
 *
 * Not `Number(process.env.X) || fallback`: that treats a deliberate 0 as
 * missing and silently substitutes the default, which for something like
 * REFRESH_GRACE_SECONDS=0 — a real choice, meaning strict reuse detection —
 * means the configuration appears to take effect and does not. Non-numeric
 * input still falls back rather than poisoning everything downstream with NaN.
 */
const numberFromEnv = (key: string, fallback: number): number => {
  const raw = process.env[key];
  if (raw === undefined || raw.trim() === "") return fallback;

  const parsed = Number(raw);
  return Number.isFinite(parsed) ? parsed : fallback;
};

// Hoisted out of the object literal below so appUrl can fall back to it.
const clientUrls = process.env.CLIENT_URL?.split(",")
  .map((url) => url.trim())
  .filter(Boolean) || ["http://localhost:5173"];

export const env = Object.freeze({
  port: numberFromEnv("PORT", 8000),
  nodeEnv: (process.env.NODE_ENV as NodeEnv) ?? "development",
  clientUrls,
  trustProxy: numberFromEnv("TRUST_PROXY", 0),
  databaseUrl: process.env.DATABASE_URL || "",
  jwtSecret: process.env.JWT_SECRET || "",

  // appUrl is one URL used to build links you send out, such as a password reset email: ${appUrl}/reset-password?token=...
  appUrl: process.env.APP_URL || clientUrls[0],

  accessTokenMinutes: numberFromEnv("ACCESS_TOKEN_MINUTES", 15),
  refreshTokenDays: numberFromEnv("REFRESH_TOKEN_DAYS", 7),

  // Seconds during which a already-rotated refresh token is answered with its
  // successor instead of tripping reuse detection. Covers the honest race
  // where two tabs refresh off the same cookie at once.
  refreshGraceSeconds: numberFromEnv("REFRESH_GRACE_SECONDS", 15),
  resetTokenMinutes: numberFromEnv("RESET_TOKEN_MINUTES", 30),
  sweepIntervalMinutes: numberFromEnv("SWEEP_INTERVAL_MINUTES", 60),
  cookieCrossSite: process.env.COOKIE_CROSS_SITE === "true",

  demoEmail: process.env.DEMO_EMAIL?.trim().toLowerCase() || "",

  resend: {
    apiKey: process.env.RESEND_API_KEY || "",
    from: process.env.RESEND_FROM || "FormNest <onboarding@resend.dev>",
  },

  gemini: {
    apiKey: process.env.GEMINI_API_KEY || "",
    model: process.env.GEMINI_MODEL || "gemini-3.8-flash",
  },

  // Kill switch, not an opt-in: unset leaves AI on, so an existing deployment
  // keeps working until someone sets FEATURE_AI=false deliberately.
  features: {
    ai: process.env.FEATURE_AI !== "false",
  },
});

export const isProd = env.nodeEnv === "production";

export const isDev = env.nodeEnv === "development";

export const isTest = env.nodeEnv === "test";

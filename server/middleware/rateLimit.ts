import type { Request } from "express";
import { ipKeyGenerator, rateLimit } from "express-rate-limit";
import { AppError } from "../utils/AppError.ts";
import { isTest } from "../config/env.ts";

export const MINUTE = 60 * 1000;
export const HOUR = 60 * MINUTE;

/**
 * Counted per IP, with IPv6 collapsed to a /56.
 *
 * `ipKeyGenerator` rather than `req.ip` directly: a single IPv6 customer is
 * routinely handed a /64 or larger, so keying on the full address would let one
 * client walk through billions of free buckets. The library refuses a custom
 * keyGenerator that embeds a raw IP for exactly that reason.
 */
const ipKey = (req: Request) => ipKeyGenerator(req.ip ?? "unknown");

/**
 * Counted per IP *and* per email address.
 *
 * Neither half works alone. Keyed only on IP, one office behind a single NAT
 * locks itself out while a botnet with a thousand addresses is untouched; keyed
 * only on email, anyone can lock a known victim out of their own account on
 * demand. Together, an attacker needs fresh addresses for each target and a
 * normal user is unaffected by their neighbours.
 *
 * The email is read raw, before `validate` has run, so it is normalised here —
 * otherwise "Me@x.com" and "me@x.com" would be two separate budgets.
 */
const ipAndEmailKey = (req: Request) => {
  const raw = (req.body as { email?: unknown } | undefined)?.email;
  // Anything but a string (missing, or a smuggled object/array) shares one
  // empty-email bucket rather than being stringified into "[object Object]".
  const email = typeof raw === "string" ? raw.trim().toLowerCase() : "";

  return `${ipKey(req)}:${email}`;
};

/**
 * Counted per account, falling back to IP.
 *
 * The fallback never fires in practice — every route using this mounts
 * `requireAuth` ahead of the limiter — but keying on a literal "anonymous"
 * would put every such caller in one shared bucket if one ever forgot to.
 */
const userKey = (req: Request) => req.user?.sub ?? ipKey(req);

type LimiterOptions = {
  windowMs: number;
  limit: number;
  message: string;
  perEmail?: boolean;
  perUser?: boolean;
};

const keyFor = (options: LimiterOptions) => {
  if (options.perUser) return userKey;
  if (options.perEmail) return ipAndEmailKey;
  return ipKey;
};

const limiter = (options: LimiterOptions) =>
  rateLimit({
    windowMs: options.windowMs,
    limit: options.limit,
    keyGenerator: keyFor(options),

    // Routed through AppError so a 429 arrives in the same envelope as every
    // other error. The library's default response writes its own plain body and
    // would be the one shape the client has to special-case.
    handler: (_req, _res, next) =>
      next(AppError.tooManyRequests(options.message)),

    standardHeaders: "draft-8",
    legacyHeaders: false,

    // Otherwise a test suite that exercises a login path more than a handful of
    // times starts failing on the eleventh case for reasons unrelated to it.
    skip: () => isTest,
  });

/**
 * Wrong-password guessing. Generous enough that a real person fumbling their
 * password a few times never notices.
 *
 * Note the store is in-process: with more than one instance running, each gets
 * its own counters and the effective limit multiplies by the instance count.
 * Moving to a shared Redis store is the fix when that day comes.
 */
/**
 * Public form submission — the only unauthenticated route that writes rows.
 *
 * Looser than the auth limiters because there is nothing to guess here: the
 * cost of abuse is junk in somebody's responses table, not a compromised
 * account. Tight enough that a script cannot fill a form's analytics with
 * thousands of entries in a minute.
 */
export const submitLimiter = limiter({
  windowMs: HOUR,
  limit: 30,
  message: "Too many submissions, please try again later",
});

export const loginLimiter = limiter({
  windowMs: 15 * MINUTE,
  limit: 10,
  perEmail: true,
  message: "Too many sign-in attempts. Try again in a few minutes.",
});

/** Bulk account creation. Per IP only — there is no prior email to key on. */
export const registerLimiter = limiter({
  windowMs: HOUR,
  limit: 5,
  message: "Too many accounts created from here. Try again later.",
});

/**
 * The strictest of the four, because this is the one endpoint where an
 * anonymous caller can make the server send mail to an address of their
 * choosing. Left open it is both a spam relay aimed at other people's inboxes
 * and a fast way to get the sending domain blacklisted.
 */
export const forgotPasswordLimiter = limiter({
  windowMs: HOUR,
  limit: 3,
  perEmail: true,
  message: "Too many reset requests. Try again later.",
});

/**
 * Guarding CPU rather than the token: 32 random bytes are not guessable in any
 * number of tries, but every attempt costs a bcrypt hash at cost 12.
 */
export const resetPasswordLimiter = limiter({
  windowMs: HOUR,
  limit: 10,
  message: "Too many reset attempts. Try again later.",
});

/**
 * Form generation. Per account rather than per IP, because the cost being
 * guarded is a metered provider quota that the account spends, not a shared
 * one — and an office behind one NAT would otherwise share a single budget.
 *
 * Mounted after `requireAuth` so the key is a user id.
 */
export const aiLimiter = limiter({
  windowMs: HOUR,
  limit: 20,
  perUser: true,
  message: "Too many generations. Try again later.",
});

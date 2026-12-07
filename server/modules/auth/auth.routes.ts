import { Router } from "express";
import { validate } from "../../middleware/validate.ts";
import { requireAuth } from "../../middleware/auth.ts";
import {
  forgotPasswordLimiter,
  loginLimiter,
  registerLimiter,
  resetPasswordLimiter,
} from "../../middleware/rateLimit.ts";
import {
  changePasswordBody,
  forgotPasswordBody,
  loginBody,
  registerBody,
  resetPasswordBody,
} from "./auth.schema.ts";
import * as authController from "./auth.controller.ts";

const router = Router();

/* --------------------------------- session -------------------------------- */

router.post(
  "/register",
  registerLimiter,
  validate({ body: registerBody }),
  authController.register,
);

// Limiter ahead of validate on purpose: a malformed body should still cost the
// caller an attempt, or the budget is trivially sidestepped by sending junk.
router.post(
  "/login",
  loginLimiter,
  validate({ body: loginBody }),
  authController.login,
);

/**
 * Both of these are intentionally outside `requireAuth`.
 *
 * The access token is expired by definition when a client reaches /refresh —
 * that is the entire reason it is calling — and usually expired by the time
 * somebody clicks sign out. The refresh cookie is the credential for both, and
 * requiring a bearer token would make them fail precisely when they are needed.
 *
 * No limiter either: every signed-in client calls /refresh roughly every
 * fifteen minutes as a matter of course, so a budget tight enough to matter
 * would start signing real users out. The work behind it is one indexed lookup
 * and two writes, with no password hashing to protect.
 */
router.post("/refresh", authController.refresh);
router.post("/logout", authController.logout);

// This one does need a bearer token: it acts on every session a user has, so it
// has to know which user is asking, and the cookie alone would only identify
// one device.
router.post("/logout-all", requireAuth, authController.logoutAll);

/* -------------------------------- passwords ------------------------------- */

router.post(
  "/change-password",
  requireAuth,
  validate({ body: changePasswordBody }),
  authController.changePassword,
);

router.post(
  "/forgot-password",
  forgotPasswordLimiter,
  validate({ body: forgotPasswordBody }),
  authController.forgotPassword,
);

router.post(
  "/reset-password",
  resetPasswordLimiter,
  validate({ body: resetPasswordBody }),
  authController.resetPassword,
);

/* --------------------------------- profile -------------------------------- */

router.get("/me", requireAuth, authController.getMe);

export default router;

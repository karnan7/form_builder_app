import { Router } from "express";
import { env } from "../../config/env.ts";
import { AppError } from "../../utils/AppError.ts";
import { validate } from "../../middleware/validate.ts";
import { requireAuth } from "../../middleware/auth.ts";
import { aiLimiter, aiSuggestLimiter } from "../../middleware/rateLimit.ts";
import { generateBody, suggestValidationBody } from "./ai.schema.ts";
import * as aiController from "./ai.controller.ts";

const router = Router();

// Above requireAuth on purpose: a disabled feature should cost nothing and
// should not spend anyone's rate-limit budget.
router.use((_req, _res, next) => {
  if (!env.features.ai) {
    return next(AppError.serviceUnavailable("AI features are disabled"));
  }
  next();
});

router.post(
  "/generate-form",
  requireAuth,
  aiLimiter,
  validate({ body: generateBody }),
  aiController.generate,
);

router.post(
  "/suggest-validation",
  requireAuth,
  aiSuggestLimiter,
  validate({ body: suggestValidationBody }),
  aiController.suggestValidation,
);

export default router;

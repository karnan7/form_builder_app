import { Router } from "express";
import { validate } from "../../middleware/validate.ts";
import { requireAuth } from "../../middleware/auth.ts";
import { aiLimiter, aiSuggestLimiter } from "../../middleware/rateLimit.ts";
import { generateBody, suggestValidationBody } from "./ai.schema.ts";
import * as aiController from "./ai.controller.ts";

const router = Router();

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

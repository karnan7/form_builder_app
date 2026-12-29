import { Router } from "express";
import { validate } from "../../middleware/validate.ts";
import { requireAuth } from "../../middleware/auth.ts";
import { aiLimiter } from "../../middleware/rateLimit.ts";
import { generateBody } from "./ai.schema.ts";
import * as aiController from "./ai.controller.ts";

const router = Router();

router.post(
  "/generate-form",
  requireAuth,
  aiLimiter,
  validate({ body: generateBody }),
  aiController.generate,
);

export default router;

import { Router } from "express";
import { validate } from "../../middleware/validate.ts";
import { submitLimiter } from "../../middleware/rateLimit.ts";
import { slugParam } from "../form/form.schema.ts";
import { submitBody } from "../response/response.schema.ts";
import * as formController from "../form/form.controller.ts";
import * as responseController from "../response/response.controller.ts";

/**
 * Everything a respondent reaches, and nothing else. No requireAuth anywhere
 * below — these are the two routes a stranger with a link is meant to use, so
 * the limiter on the write is what stands in for authentication.
 */
const router = Router();

router.get(
  "/forms/:slug",
  validate({ params: slugParam }),
  formController.getPublic,
);

router.post(
  "/forms/:slug/respond",
  submitLimiter,
  validate({ params: slugParam, body: submitBody }),
  responseController.submit,
);

export default router;

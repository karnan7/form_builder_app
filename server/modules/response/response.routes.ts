import { Router } from "express";
import { validate } from "../../middleware/validate.ts";
import { requireAuth } from "../../middleware/auth.ts";
import { responseIdParam } from "./response.schema.ts";
import * as responseController from "./response.controller.ts";

/**
 * Deleting a single response, addressed by its own id.
 *
 * Listing lives on the form router instead, as /forms/:id/responses — a
 * response list only means anything in the context of one form, and that is
 * the shape the client asks for.
 */
const router = Router();

router.delete(
  "/:id",
  requireAuth,
  validate({ params: responseIdParam }),
  responseController.remove,
);

export default router;

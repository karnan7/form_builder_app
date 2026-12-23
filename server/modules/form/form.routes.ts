import { Router } from "express";
import { validate } from "../../middleware/validate.ts";
import { requireAuth } from "../../middleware/auth.ts";
import {
  createBody,
  idParam,
  listQuery,
  publishBody,
  updateBody,
} from "./form.schema.ts";
import * as formController from "./form.controller.ts";
import * as responseController from "../response/response.controller.ts";
import * as analyticsController from "../analytics/analytics.controller.ts";

const router = Router();

// Every route below belongs to the signed-in user, so the guard is mounted
// once here rather than repeated on each one.
router.use(requireAuth);

router.get("/", validate({ query: listQuery }), formController.list);

// Before "/:id", or Express matches this as a form whose id is "stats" and
// idParam rejects it as a malformed uuid.
router.get("/stats", formController.stats);

router.post("/", validate({ body: createBody }), formController.create);

router.get("/:id", validate({ params: idParam }), formController.get);

// PUT is the builder's full save, PATCH the dashboard's single-field edits.
// Same handler: updateBody makes every key optional either way.
router.put(
  "/:id",
  validate({ params: idParam, body: updateBody }),
  formController.update,
);

router.patch(
  "/:id",
  validate({ params: idParam, body: updateBody }),
  formController.update,
);

router.get(
  "/:id/responses",
  validate({ params: idParam }),
  responseController.list,
);

router.get(
  "/:id/analytics",
  validate({ params: idParam }),
  analyticsController.get,
);

router.post(
  "/:id/publish",
  validate({ params: idParam, body: publishBody }),
  formController.publish,
);

router.post(
  "/:id/duplicate",
  validate({ params: idParam }),
  formController.duplicate,
);

router.delete("/:id", validate({ params: idParam }), formController.remove);

export default router;

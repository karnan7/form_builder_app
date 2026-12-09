import { Router } from "express";
import { validate } from "../../middleware/validate.ts";
import { requireAuth } from "../../middleware/auth.ts";
import { idParam, updateProfileBody } from "./user.schema.ts";
import * as userController from "./user.controller.ts";

const router = Router();

router.patch(
  "/:id",
  requireAuth,
  validate({ params: idParam, body: updateProfileBody }),
  userController.updateProfile,
);

router.delete(
  "/:id",
  requireAuth,
  validate({ params: idParam }),
  userController.deleteAccount,
);

export default router;

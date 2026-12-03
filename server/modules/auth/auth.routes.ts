import { Router } from "express";
import { validate } from "../../middleware/validate.ts";
import { requireAuth } from "../../middleware/auth.ts";
import { loginBody, registerBody } from "./auth.schema.ts";
import * as authController from "./auth.controller.ts";

const router = Router();

router.get("/me", requireAuth, authController.getMe);

router.post(
  "/register",
  validate({ body: registerBody }),
  authController.register,
);
router.post("/login", validate({ body: loginBody }), authController.login);

export default router;

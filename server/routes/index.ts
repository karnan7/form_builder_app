import { Router } from "express";
import authRoutes from "../modules/auth/auth.routes.ts";
import userRoutes from "../modules/user/user.routes.ts";
import formRoutes from "../modules/form/form.routes.ts";
import responseRoutes from "../modules/response/response.routes.ts";
import publicRoutes from "../modules/public/public.routes.ts";
import aiRoutes from "../modules/ai/ai.routes.ts";

const routes = Router();

routes.use("/auth", authRoutes);
routes.use("/users", userRoutes);
routes.use("/forms", formRoutes);
routes.use("/responses", responseRoutes);
routes.use("/ai", aiRoutes);

// Unauthenticated by design — a respondent has no account.
routes.use("/public", publicRoutes);
export default routes;

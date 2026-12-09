import { Router } from "express";
import authRoutes from "../modules/auth/auth.routes.ts";
import userRoutes from "../modules/user/user.routes.ts";

const routes = Router();

routes.use("/auth", authRoutes);
routes.use("/users", userRoutes);
export default routes;

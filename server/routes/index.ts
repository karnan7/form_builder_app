import { Router } from "express";
import authRoutes from "../modules/auth/auth.routes.ts";

const routes = Router();

routes.use("/auth", authRoutes);
export default routes;

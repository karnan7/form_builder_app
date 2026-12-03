import type { Request, Response } from "express";
import type { LoginBody, RegisterBody } from "./auth.schema.ts";
import { created, ok } from "../../utils/response.ts";
import * as authService from "./auth.service.ts";
import { getUser } from "../../middleware/auth.ts";

export const getMe = async (req: Request, res: Response) => {
  const { sub } = getUser(req);
  const result = await authService.getProfile(sub);
  return ok(res, result);
};

export const register = async (req: Request, res: Response) => {
  const body = req.validated!.body as RegisterBody;
  const result = await authService.register(body);
  return created(res, result, { message: "Account created" });
};

export const login = async (req: Request, res: Response) => {
  const body = req.validated!.body as LoginBody;
  const result = await authService.login(body);
  return ok(res, result, { message: "Signed in" });
};

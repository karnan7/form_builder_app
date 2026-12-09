import type { Request, Response } from "express";
import type { IdParam, UpdateProfileBody } from "./user.schema.ts";
import * as userService from "./user.service.ts";
import { getUser } from "../../middleware/auth.ts";
import { noContent, ok } from "../../utils/response.ts";
import { clearRefreshCookie } from "../../utils/cookies.ts";

export const updateProfile = async (req: Request, res: Response) => {
  const { sub } = getUser(req);
  const { id } = req.validated!.params as IdParam;
  const body = req.validated!.body as UpdateProfileBody;

  const user = await userService.updateProfile(sub, id, body);

  return ok(res, user, { message: "Profile updated" });
};

export const deleteAccount = async (req: Request, res: Response) => {
  const { sub } = getUser(req);
  const { id } = req.validated!.params as IdParam;

  await userService.deleteAccount(sub, id);

  // The sessions went with the row via cascade, so the cookie in the browser
  // now points at nothing. Clearing it stops the client presenting a dead token
  // on every page load for the next seven days. It carries the explicit
  // /api/auth path it was set with, which is what lets this route clear it.
  clearRefreshCookie(res);

  return noContent(res);
};

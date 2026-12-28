import type { Request, Response } from "express";
import type { IdParam } from "../form/form.schema.ts";
import * as analyticsService from "./analytics.service.ts";
import { getUser } from "../../middleware/auth.ts";
import { ok } from "../../utils/response.ts";

export const get = async (req: Request, res: Response) => {
  const { sub } = getUser(req);
  const { id } = req.validated!.params as IdParam;

  return ok(res, await analyticsService.getAnalytics(id, sub));
};

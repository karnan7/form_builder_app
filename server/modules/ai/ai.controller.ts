import type { Request, Response } from "express";
import type { GenerateBody } from "./ai.schema.ts";
import * as aiService from "./ai.service.ts";
import { ok } from "../../utils/response.ts";

export const generate = async (req: Request, res: Response) => {
  const { prompt } = req.validated!.body as GenerateBody;

  return ok(res, await aiService.generateForm(prompt));
};

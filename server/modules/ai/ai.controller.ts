import type { Request, Response } from "express";
import type { GenerateBody, SuggestValidationBody } from "./ai.schema.ts";
import * as aiService from "./ai.service.ts";
import { ok } from "../../utils/response.ts";

export const generate = async (req: Request, res: Response) => {
  const { prompt } = req.validated!.body as GenerateBody;

  return ok(res, await aiService.generateForm(prompt));
};

export const suggestValidation = async (req: Request, res: Response) => {
  const body = req.validated!.body as SuggestValidationBody;

  return ok(res, await aiService.suggestValidation(body));
};

import type { Request, Response } from "express";
import type { IdParam, SlugParam } from "../form/form.schema.ts";
import type { ResponseIdParam, SubmitBody } from "./response.schema.ts";
import * as responseService from "./response.service.ts";
import { getUser } from "../../middleware/auth.ts";
import { created, noContent, ok } from "../../utils/response.ts";

/** Public. The only unauthenticated route that writes a row. */
export const submit = async (req: Request, res: Response) => {
  const { slug } = req.validated!.params as SlugParam;
  const body = req.validated!.body as SubmitBody;

  const response = await responseService.submitResponse(slug, body, {
    ip: req.ip,
    // Truncated: the column is unbounded text and this is a client-supplied
    // header, so nothing stops a caller sending a megabyte of it.
    userAgent: req.get("user-agent")?.slice(0, 500),
  });

  return created(res, response, { message: "Response recorded" });
};

export const list = async (req: Request, res: Response) => {
  const { sub } = getUser(req);
  const { id } = req.validated!.params as IdParam;

  return ok(res, await responseService.listResponses(id, sub));
};

export const remove = async (req: Request, res: Response) => {
  const { sub } = getUser(req);
  const { id } = req.validated!.params as ResponseIdParam;

  await responseService.deleteResponse(id, sub);

  return noContent(res);
};

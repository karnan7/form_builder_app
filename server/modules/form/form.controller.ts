import type { Request, Response } from "express";
import type {
  CreateBody,
  IdParam,
  ListQuery,
  PublishBody,
  SlugParam,
  UpdateBody,
} from "./form.schema.ts";
import * as formService from "./form.service.ts";
import { getUser } from "../../middleware/auth.ts";
import { created, noContent, ok } from "../../utils/response.ts";

export const list = async (req: Request, res: Response) => {
  const { sub } = getUser(req);
  const { search, filter } = req.validated!.query as ListQuery;

  const forms = await formService.listForms(sub, { search, filter });

  return ok(res, forms);
};

export const stats = async (req: Request, res: Response) => {
  const { sub } = getUser(req);

  return ok(res, await formService.getStats(sub));
};

export const get = async (req: Request, res: Response) => {
  const { sub } = getUser(req);
  const { id } = req.validated!.params as IdParam;

  return ok(res, await formService.getForm(id, sub));
};

/** Public. Keyed by slug, not id, and carries no owner or draft fields. */
export const getPublic = async (req: Request, res: Response) => {
  const { slug } = req.validated!.params as SlugParam;

  return ok(res, await formService.getPublicForm(slug));
};

export const create = async (req: Request, res: Response) => {
  const { sub } = getUser(req);
  const body = req.validated!.body as CreateBody;

  const form = await formService.createForm(sub, body);

  return created(res, form, { message: "Form created" });
};

/**
 * Serves both PUT and PATCH. The builder's autosave sends the whole content
 * and the dashboard sends one field, but the handling is identical — every
 * key in updateBody is optional, so a partial body is already the normal case.
 */
export const update = async (req: Request, res: Response) => {
  const { sub } = getUser(req);
  const { id } = req.validated!.params as IdParam;
  const body = req.validated!.body as UpdateBody;

  const form = await formService.updateForm(id, sub, body);

  return ok(res, form, { message: "Form saved" });
};

export const publish = async (req: Request, res: Response) => {
  const { sub } = getUser(req);
  const { id } = req.validated!.params as IdParam;
  const { publish: shouldPublish } = req.validated!.body as PublishBody;

  const form = await formService.publishForm(id, sub, shouldPublish);

  return ok(res, form, {
    message: shouldPublish ? "Form published" : "Form unpublished",
  });
};

export const duplicate = async (req: Request, res: Response) => {
  const { sub } = getUser(req);
  const { id } = req.validated!.params as IdParam;

  const form = await formService.duplicateForm(id, sub);

  return created(res, form, { message: "Form duplicated" });
};

export const remove = async (req: Request, res: Response) => {
  const { sub } = getUser(req);
  const { id } = req.validated!.params as IdParam;

  await formService.deleteForm(id, sub);

  return noContent(res);
};

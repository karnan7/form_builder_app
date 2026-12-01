import type { Response } from "express";
import type { SuccessBody } from "../types/api.ts";

type Options = {
  message?: string;
  meta?: Record<string, unknown>;
};

// Every helper funnels through here so the envelope is defined in one place
export const send = <T>(
  res: Response,
  statusCode: number,
  data: T,
  options: Options = {},
): Response =>
  res.status(statusCode).json({
    success: true,
    data,
    ...(options.message !== undefined && { message: options.message }),
    ...(options.meta !== undefined && { meta: options.meta }),
  } satisfies SuccessBody<T>);

export const ok = <T>(res: Response, data: T, options?: Options) =>
  send(res, 200, data, options);

export const created = <T>(res: Response, data: T, options?: Options) =>
  send(res, 201, data, options);

export const accepted = <T>(res: Response, data: T, options?: Options) =>
  send(res, 202, data, options);

// 204 carries no body — sending one is a protocol violation
export const noContent = (res: Response): Response =>
  res.status(204).end() as Response;

export type Page = { page: number; limit: number; total: number };

export const paginated = <T>(
  res: Response,
  items: T[],
  page: Page,
  options: Omit<Options, "meta"> = {},
): Response =>
  send(res, 200, items, {
    ...options,
    meta: {
      page: page.page,
      limit: page.limit,
      total: page.total,
      totalPages: page.limit > 0 ? Math.ceil(page.total / page.limit) : 0,
      hasPrev: page.page > 1,
      hasNext: page.page * page.limit < page.total,
    },
  });

import type { ResponseAnswer } from "./response.schema.ts";

/**
 * Everything recorded about a submission that is not an answer.
 *
 * Kept in one jsonb column rather than as columns of its own: none of it is
 * ever filtered or joined on, and a form that later wants to record something
 * else about a submission should not need a migration to do it.
 */
export type ResponseMeta = {
  /** Present only when the form has collectEmail on. */
  email?: string;
  ip?: string;
  userAgent?: string;
};

/** A row, as the database holds it. */
export type ResponseRecord = {
  id: string;
  formId: string;
  answers: ResponseAnswer[];
  completionTime: number;
  meta: ResponseMeta;
  submittedAt: Date;
};

/**
 * A row as the owner sees it: `email` lifted out of meta, and the rest of meta
 * dropped. The client has no field for an IP or a user agent, and handing them
 * over anyway would put them in a browser that never asked for them.
 */
export type ResponseView = {
  id: string;
  formId: string;
  answers: ResponseAnswer[];
  completionTime: number;
  email?: string;
  submittedAt: Date;
};

export type InsertResponseInput = {
  formId: string;
  answers: ResponseAnswer[];
  completionTime: number;
  meta: ResponseMeta;
};

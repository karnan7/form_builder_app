import { z } from "zod";

/**
 * One answer's value. The three shapes mirror the three answer kinds the
 * renderer produces: a string for text and single-choice, a string[] for
 * multi_select, a number for rating.
 */
const answerValue = z.union([
  z.string().max(10_000),
  z.array(z.string().max(1000)).max(100),
  z.number(),
]);

/**
 * `value` is optional because an unanswered optional question still arrives —
 * the renderer sends the form's whole shape, and JSON drops `undefined`.
 * Whether a missing value is allowed is a question of `required`, decided in
 * the service against the form itself rather than here.
 */
export const responseAnswer = z.object({
  questionId: z.string().trim().min(1).max(64),
  value: answerValue.optional(),
});

export const submitBody = z.object({
  answers: z.array(responseAnswer).max(200).default([]),
  // Seconds, capped at a day. Client-reported and therefore advisory: it is
  // used for an average on the analytics page, nothing that matters.
  completionTime: z.number().int().nonnegative().max(86_400).default(0),
  // Only sent when the form has collectEmail on, which the service enforces.
  email: z.email().max(320).optional(),
});

export const responseIdParam = z.object({ id: z.uuid() });

export type ResponseAnswer = z.infer<typeof responseAnswer>;
export type SubmitBody = z.infer<typeof submitBody>;
export type ResponseIdParam = z.infer<typeof responseIdParam>;

import { z } from "zod";
import { questionType } from "../form/form.schema.ts";

/**
 * The types the model is allowed to pick from — a subset of `questionType`.
 *
 * Missing on purpose: the four layout types (decoration the model scatters
 * around), `password` (a password box on a public form is a red flag), and
 * `file` (there is no upload pipeline behind it).
 */
export const aiQuestionType = z.enum([
  "short_text",
  "long_text",
  "email",
  "phone",
  "number",
  "url",
  "address",
  "dropdown",
  "single_select",
  "multi_select",
  "yes_no",
  "date",
  "rating",
]);

/**
 * One question as the model returns it — no ids anywhere, and `options` is a
 * list of plain strings.
 *
 * This is deliberately narrower than `question` in form.schema.ts. Asking a
 * model for ids means eventually getting a duplicate, which the strict schema
 * rejects and which no amount of prompting reliably prevents; minting them in
 * the mapper makes the failure structurally impossible instead.
 */
/**
 * The bounds only — no `pattern`.
 *
 * A model-written regex is compiled and run in the respondent's browser by
 * `patternError`, whose try/catch covers invalid syntax but not catastrophic
 * backtracking, and a subtly wrong one rejects valid answers behind the single
 * message "Please enter a valid value". The author can still write one by hand.
 */
export const aiValidation = z.object({
  minLength: z
    .number()
    .int()
    .nonnegative()
    .max(10_000)
    .nullable()
    .default(null),
  maxLength: z.number().int().positive().max(10_000).nullable().default(null),
  min: z.number().nullable().default(null),
  max: z.number().nullable().default(null),
});

const aiQuestion = z.object({
  type: aiQuestionType,
  label: z.string().trim().min(1).max(300),
  placeholder: z.string().trim().max(200).default(""),
  description: z.string().trim().max(1000).default(""),
  required: z.boolean().default(false),
  options: z.array(z.string().trim().min(1).max(200)).max(20).default([]),
  validation: aiValidation.default({
    minLength: null,
    maxLength: null,
    min: null,
    max: null,
  }),
});

/** The whole model reply, parsed before anything downstream sees it. */
export const aiFormOutput = z.object({
  title: z.string().trim().min(1).max(200),
  description: z.string().trim().max(2000).default(""),
  questions: z.array(aiQuestion).min(1).max(30),
});

export const generateBody = z.object({
  prompt: z.string().trim().min(10).max(500),
});

export const suggestValidationBody = z.object({
  type: questionType,
  label: z.string().trim().min(1).max(300),
  description: z.string().trim().max(1000).default(""),
});

export type AiQuestionType = z.infer<typeof aiQuestionType>;
export type AiQuestion = z.infer<typeof aiQuestion>;
export type AiValidation = z.infer<typeof aiValidation>;
export type AiFormOutput = z.infer<typeof aiFormOutput>;
export type GenerateBody = z.infer<typeof generateBody>;
export type SuggestValidationBody = z.infer<typeof suggestValidationBody>;

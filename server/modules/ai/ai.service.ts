import { randomUUID } from "node:crypto";
import type { Question, QuestionType } from "../form/form.schema.ts";
import {
  aiFormOutput,
  aiQuestionType,
  aiValidation,
  type AiQuestion,
  type AiValidation,
  type SuggestValidationBody,
} from "./ai.schema.ts";
import { generateJson } from "./ai.client.ts";
import { AppError } from "../../utils/AppError.ts";

/** What the client receives: the body of a `POST /forms`, nothing persisted. */
export type GeneratedForm = {
  title: string;
  description: string;
  questions: Question[];
};

/**
 * Mirrors NO_PLACEHOLDER in the builder's FieldSettings, plus the choice types,
 * which have no placeholder in FIELD_DEFS either. A model asked for a
 * placeholder on every question will happily invent one for a star rating.
 */
const NO_PLACEHOLDER = new Set<QuestionType>([
  "yes_no",
  "rating",
  "date",
  "dropdown",
  "single_select",
  "multi_select",
]);

const CHOICE_TYPES = new Set<QuestionType>([
  "dropdown",
  "single_select",
  "multi_select",
]);

const LENGTH_TYPES = new Set<QuestionType>([
  "short_text",
  "long_text",
  "address",
  "phone",
  "password",
]);

const SYSTEM_PROMPT = `You design web forms. Given a description, return one form as JSON.

Rules:
- Write a short, specific title. Never "Untitled form".
- 4 to 10 questions unless the description asks for a particular number. Only ask what the description implies; do not pad.
- Pick the most specific type for each question. Use email for email, phone for phone, rating for satisfaction, date for dates, yes_no for a true boolean. Reach for short_text only when nothing fits.
- dropdown, single_select and multi_select MUST have 2 or more options. No other type may have any.
- Write a placeholder only for free-text and numeric questions, as a realistic example answer rather than an instruction. Leave it empty for every other type.
- Mark a question required only when the form is pointless without it.
- Use description sparingly, only where the question genuinely needs explaining.
- Set a validation bound only where a real limit exists, and null everywhere else. minLength and maxLength count characters and suit short_text, long_text, address and phone; min and max are numeric and suit number. Never set minLength above maxLength.
- Write in the language the description is written in.`;

/**
 * `aiValidation` in Gemini's OPENAPI subset. Nested inside a question for
 * generation and used whole for suggestion, which is why it is named.
 */
const VALIDATION_SCHEMA = {
  type: "OBJECT",
  properties: {
    minLength: { type: "INTEGER", nullable: true },
    maxLength: { type: "INTEGER", nullable: true },
    min: { type: "NUMBER", nullable: true },
    max: { type: "NUMBER", nullable: true },
  },
  required: ["minLength", "maxLength", "min", "max"],
  propertyOrdering: ["minLength", "maxLength", "min", "max"],
};

/**
 * The same shape as `aiFormOutput`, in Gemini's OPENAPI subset.
 *
 * Kept beside the zod schema it mirrors, and changed with it. This constrains
 * what the model can emit; `aiFormOutput.parse` is what verifies it did.
 */
const RESPONSE_SCHEMA = {
  type: "OBJECT",
  properties: {
    title: { type: "STRING" },
    description: { type: "STRING" },
    questions: {
      type: "ARRAY",
      items: {
        type: "OBJECT",
        properties: {
          type: { type: "STRING", enum: [...aiQuestionType.options] },
          label: { type: "STRING" },
          placeholder: { type: "STRING" },
          description: { type: "STRING" },
          required: { type: "BOOLEAN" },
          options: { type: "ARRAY", items: { type: "STRING" } },
          validation: VALIDATION_SCHEMA,
        },
        required: [
          "type",
          "label",
          "placeholder",
          "description",
          "required",
          "options",
          "validation",
        ],
        propertyOrdering: [
          "type",
          "label",
          "placeholder",
          "description",
          "required",
          "options",
          "validation",
        ],
      },
    },
  },
  required: ["title", "description", "questions"],
  propertyOrdering: ["title", "description", "questions"],
};

/**
 * Keeps only the bounds this type actually enforces, so the builder never shows
 * an author a limit that does nothing.
 */
const validationFor = (
  type: QuestionType,
  validation: AiValidation,
): Question["validation"] => {
  const lengthy = LENGTH_TYPES.has(type);
  const minLength = lengthy ? validation.minLength : null;
  const maxLength = lengthy ? validation.maxLength : null;

  return {
    // A reversed pair publishes a field nobody can satisfy, and the respondent
    // is told only "Must be at least N characters" with no way to comply.
    minLength:
      minLength !== null && maxLength !== null && minLength > maxLength
        ? null
        : minLength,
    maxLength,
    // `numberError` is gated to `number` in the client's validate.ts, so a bound
    // on any other type is stored and then silently ignored.
    min: type === "number" ? validation.min : null,
    max: type === "number" ? validation.max : null,
    pattern: "",
  };
};

/**
 * Narrow model output into the strict `Question` shape the rest of the app
 * uses. Ids are minted here, never asked for, which is what makes the
 * uniqueness refine in `questions` unable to fail.
 */
const toQuestions = (items: AiQuestion[]): Question[] =>
  items.map((item) => ({
    id: randomUUID(),
    type: item.type,
    label: item.label,
    placeholder: NO_PLACEHOLDER.has(item.type) ? "" : item.placeholder,
    description: item.description,
    helpText: "",
    required: item.required,
    defaultValue: "",
    // Dropped rather than trusted for non-choice types: the model is told not
    // to send them, and a rating with five options renders nothing useful.
    options: CHOICE_TYPES.has(item.type)
      ? item.options.map((label) => ({ id: randomUUID(), label, value: "" }))
      : [],
    content: "",
    validation: validationFor(item.type, item.validation),
  }));

/**
 * Prompt in, draft out. Persists nothing — the client posts the result to
 * `POST /forms`, so generation stays a read and reuses `createBody`'s rules.
 */
export const generateForm = async (prompt: string): Promise<GeneratedForm> => {
  const result = await generateJson({
    system: SYSTEM_PROMPT,
    prompt,
    schema: RESPONSE_SCHEMA,
  });

  const parsed = aiFormOutput.safeParse(result);

  // 502, not 422: the caller's prompt was valid and the upstream reply was not.
  // The issues are left to the error handler's log rather than sent on — they
  // describe the model's output, which the client can do nothing about.
  if (!parsed.success) {
    throw AppError.badGateway(
      "The AI could not produce a usable form. Try rephrasing your description.",
    );
  }

  return {
    title: parsed.data.title,
    description: parsed.data.description,
    questions: toQuestions(parsed.data.questions),
  };
};

const SUGGEST_SYSTEM_PROMPT = `You advise on validation rules for a single web form question. Return the bounds as JSON.

Rules:
- Set a bound only where a real limit exists. Null is the right answer whenever a limit would be arbitrary, and most questions need fewer bounds than you might reach for.
- minLength and maxLength count characters and suit short_text, long_text, address, phone and password.
- min and max are numeric and suit number.
- Never set minLength above maxLength.
- Judge from the question's wording. "Full name" is a couple of characters to a few dozen; "Tell us more" wants a generous ceiling and no floor; "Age" is bounded by what a human can be.`;

/**
 * Bounds for one question the author already wrote. Suggests, never saves —
 * the client applies the result through the builder's normal edit path.
 */
export const suggestValidation = async ({
  type,
  label,
  description,
}: SuggestValidationBody): Promise<Question["validation"]> => {
  const result = await generateJson({
    system: SUGGEST_SYSTEM_PROMPT,
    prompt: description
      ? `Type: ${type}\nQuestion: ${label}\nDescription: ${description}`
      : `Type: ${type}\nQuestion: ${label}`,
    schema: VALIDATION_SCHEMA,
  });

  const parsed = aiValidation.safeParse(result);

  if (!parsed.success) {
    throw AppError.badGateway(
      "The AI could not suggest validation for this question.",
    );
  }

  // Same gate as generation: a bound this type does not enforce is dropped
  // rather than written into a field where the editor cannot even show it.
  return validationFor(type, parsed.data);
};

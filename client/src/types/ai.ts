import type { FormContent, Question } from "./form";

/**
 * What `POST /ai/generate-form` returns — a draft, not a saved form. Theme and
 * settings are absent on purpose: the model is not asked about presentation.
 */
export type GeneratedForm = Pick<
  FormContent,
  "title" | "description" | "questions"
>;

/** What the server needs to judge one question's bounds. */
export type ValidationSuggestionInput = Pick<
  Question,
  "type" | "label" | "description"
>;

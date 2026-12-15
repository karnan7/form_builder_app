import type { AnswerValue, Answers, Question } from "../types/form";
import { isStatic } from "./fieldTypes";

const EMAIL = /^[^\s@]+@[^\s@.]+(?:\.[^\s@.]+)+$/;
const URL = /^https?:\/\/.+/;

const isEmpty = (value: AnswerValue) =>
  value === undefined || value === "" || (Array.isArray(value) && value.length === 0);

type Rules = Question["validation"];

const formatError = (type: Question["type"], text: string) => {
  if (type === "email" && !EMAIL.test(text)) return "Please enter a valid email address";
  if (type === "url" && !URL.test(text)) return "Please enter a valid URL (https://…)";
  return null;
};

const lengthError = (rules: Rules, text: string) => {
  if (rules.minLength !== null && text.length < rules.minLength)
    return `Must be at least ${rules.minLength} characters`;
  if (rules.maxLength !== null && text.length > rules.maxLength)
    return `Must be at most ${rules.maxLength} characters`;
  return null;
};

const numberError = (rules: Rules, value: AnswerValue) => {
  const num = Number(value);
  if (Number.isNaN(num)) return "Please enter a number";
  if (rules.min !== null && num < rules.min) return `Must be ${rules.min} or more`;
  if (rules.max !== null && num > rules.max) return `Must be ${rules.max} or less`;
  return null;
};

const patternError = (pattern: string, text: string) => {
  try {
    return new RegExp(pattern).test(text) ? null : "Please enter a valid value";
  } catch {
    // A half-typed pattern is the author's problem — it must not block a submission.
    return null;
  }
};

/** The respondent's own email, asked for when `settings.collectEmail` is on. */
export function validateEmail(value: string): string | null {
  if (!value.trim()) return "Email is required";
  return EMAIL.test(value.trim()) ? null : "Please enter a valid email address";
}

/** One answer's first failing rule, or null when it passes. */
export function validateField(field: Question, value: AnswerValue): string | null {
  if (isEmpty(value)) return field.required ? `${field.label} is required` : null;

  const rules = field.validation;
  const text = Array.isArray(value) ? value.join(",") : String(value);

  return (
    formatError(field.type, text) ??
    lengthError(rules, text) ??
    (field.type === "number" ? numberError(rules, value) : null) ??
    (rules.pattern ? patternError(rules.pattern, text) : null)
  );
}

/**
 * Every failing answer, keyed by question id. An empty object means the
 * submission is valid. Layout blocks collect nothing, so they're skipped.
 */
export function validateAnswers(questions: Question[], answers: Answers) {
  const errors: Record<string, string> = {};

  for (const question of questions) {
    if (isStatic(question.type)) continue;
    const error = validateField(question, answers[question.id]);
    if (error) errors[question.id] = error;
  }

  return errors;
}

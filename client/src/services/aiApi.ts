import type { GeneratedForm, ValidationSuggestionInput } from "../types/ai";
import type { Question } from "../types/form";
import { api } from "../lib/api";

/**
 * Generation routinely takes 10-20s, well past the 15s default in `lib/api`,
 * so this one call carries its own ceiling — a little above the server's own
 * 30s cap on the provider, so the server's error wins the race and the user
 * gets a real message instead of a timeout.
 */
const GENERATE_TIMEOUT_MS = 35_000;

export const aiApi = {
  generate: (prompt: string) =>
    api.post<GeneratedForm>(
      "/ai/generate-form",
      { prompt },
      { timeout: GENERATE_TIMEOUT_MS },
    ),
  /** Bounds for one question. Never includes `pattern` — that stays the author's. */
  suggestValidation: (input: ValidationSuggestionInput) =>
    api.post<Question["validation"]>("/ai/suggest-validation", input, {
      timeout: GENERATE_TIMEOUT_MS,
    }),
};

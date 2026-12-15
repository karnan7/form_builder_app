/**
 * Throwaway stand-in for the response endpoints, matching `mocks/forms.ts`.
 * Submissions live in memory, so they survive navigation but not a refresh.
 */

import type { FormResponse, ResponseSubmission } from "../types/form";
import { countResponse, findPublished } from "./forms";

let responses: FormResponse[] = [];

const delay = <T>(value: T, ms = 250): Promise<T> =>
  new Promise((resolve) => setTimeout(() => resolve(value), ms));

export const mockResponseApi = {
  submit: (slug: string, payload: ResponseSubmission): Promise<FormResponse> => {
    const form = findPublished(slug);
    if (!form) return Promise.reject(new Error("Form not available"));

    const stored: FormResponse = {
      ...payload,
      id: `r_${crypto.randomUUID().slice(0, 8)}`,
      formId: form.id,
      submittedAt: new Date().toISOString(),
    };

    responses = [stored, ...responses];
    countResponse(form.id);
    return delay(stored);
  },

  /** Newest first, for the Responses page once it exists. */
  list: (formId: string) =>
    delay(responses.filter((r) => r.formId === formId)),
};

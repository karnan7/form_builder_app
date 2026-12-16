/**
 * Throwaway stand-in for the response endpoints, matching `mocks/forms.ts`.
 * Submissions live in memory, so they survive navigation but not a refresh.
 */

import type { FormResponse, ResponseSubmission } from "../types/form";
import { countResponse, findPublished } from "./forms";

const ago = (minutes: number) =>
  new Date(Date.now() - minutes * 60_000).toISOString();

const NAMES = [
  "Priya Raman",
  "Tom Whitaker",
  "Aisha Noor",
  "Marco Bellini",
  "Sofia Lindqvist",
  "Dan Okafor",
  "Hana Suzuki",
  "Leon Fischer",
  "Grace Mwangi",
  "Oliver Reid",
  "Nadia Haddad",
  "Sam Ellery",
];

const RECOMMEND = ["Definitely", "Definitely", "Maybe", "Definitely", "No"];
const FEATURES = [
  ["Builder", "Templates"],
  ["Builder", "Analytics"],
  ["Builder"],
  ["Analytics", "Integrations"],
  ["Builder", "Analytics", "Templates"],
];
const COMMENTS = [
  "The builder is genuinely pleasant. Exports could be faster.",
  "Would love webhooks into our CRM.",
  "",
  "Analytics are useful but I want to filter by date range.",
  "Templates saved us an afternoon. Thanks!",
  "",
];

/**
 * Twelve submissions against the seeded form, spread over the last few days so
 * the table, the timings and the date grouping all have something real to show.
 */
const SEEDED: FormResponse[] = NAMES.map((name, i) => ({
  id: `r_seed_${i + 1}`,
  formId: "f_01",
  submittedAt: ago(40 + i * 237),
  completionTime: 48 + ((i * 29) % 95),
  email: `${name.split(" ")[0]!.toLowerCase()}@example.com`,
  answers: [
    { questionId: "q_name", value: name },
    { questionId: "q_rating", value: 3 + (i % 3) },
    { questionId: "q_recommend", value: RECOMMEND[i % RECOMMEND.length] },
    { questionId: "q_features", value: FEATURES[i % FEATURES.length] },
    { questionId: "q_comments", value: COMMENTS[i % COMMENTS.length] },
  ],
}));

let responses: FormResponse[] = [...SEEDED];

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

  /** Newest first, for the Responses page. */
  list: (formId: string) => delay(responses.filter((r) => r.formId === formId)),

  remove: (id: string) => {
    responses = responses.filter((r) => r.id !== id);
    return delay(undefined);
  },
};

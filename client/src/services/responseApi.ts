import type { FormResponse, ResponseSubmission } from "../types/form";
import { api } from "../lib/api";
import { mockResponseApi } from "../mocks/responses";

/** Same switch as `formApi`: flip it when the real endpoints land. */
const USE_MOCKS: boolean = true;

export const responseApi = {
  /** Public, unauthenticated: the slug is the only thing the respondent has. */
  submit: (slug: string, payload: ResponseSubmission) =>
    USE_MOCKS
      ? mockResponseApi.submit(slug, payload)
      : api.post<FormResponse>(`/public/forms/${slug}/respond`, payload),
  list: (formId: string) =>
    USE_MOCKS
      ? mockResponseApi.list(formId)
      : api.get<FormResponse[]>(`/forms/${formId}/responses`),
  remove: (id: string) =>
    USE_MOCKS ? mockResponseApi.remove(id) : api.delete(`/responses/${id}`),
};

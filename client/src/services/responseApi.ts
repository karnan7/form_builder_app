import type { FormResponse, ResponseSubmission } from "../types/form";
import { api } from "../lib/api";

export const responseApi = {
  /** Public, unauthenticated: the slug is the only thing the respondent has. */
  submit: (slug: string, payload: ResponseSubmission) =>
    api.post<FormResponse>(`/public/forms/${slug}/respond`, payload),
  list: (formId: string) =>
    api.get<FormResponse[]>(`/forms/${formId}/responses`),
  remove: (id: string) => api.delete(`/responses/${id}`),
};

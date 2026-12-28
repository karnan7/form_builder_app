import type {
  Form,
  FormDetail,
  FormDraft,
  FormContent,
  FormStats,
  FormUpdate,
  ListParams,
  PublicForm,
} from "../types/form";
import { api } from "../lib/api";

export const formApi = {
  list: (params: ListParams = {}) => api.get<Form[]>("/forms", { params }),
  stats: () => api.get<FormStats>("/forms/stats"),
  /** The builder's load: the summary plus questions, theme and settings. */
  get: (id: string) => api.get<FormDetail>(`/forms/${id}`),
  /** Unauthenticated read for `/f/:slug`. Rejects unless the form is live. */
  getPublic: (slug: string) => api.get<PublicForm>(`/public/forms/${slug}`),
  /** Blank forms and templates both land here: the body is the whole draft. */
  create: (draft: FormDraft) => api.post<Form>("/forms", draft),
  /** Autosave. Separate from `update` because it replaces content, not flags. */
  saveDraft: (id: string, payload: FormContent) =>
    api.put<FormDetail>(`/forms/${id}`, payload),
  publish: (id: string, publish: boolean) =>
    api.post<Form>(`/forms/${id}/publish`, { publish }),
  remove: (id: string) => api.delete(`/forms/${id}`),
  duplicate: (id: string) => api.post<Form>(`/forms/${id}/duplicate`),
  update: (id: string, updates: FormUpdate) =>
    api.patch<Form>(`/forms/${id}`, updates),
};

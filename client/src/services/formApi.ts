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
import { mockFormApi } from "../mocks/forms";

/**
 * TEMPORARY: the server has no `/forms` routes yet, so every call here fails
 * with a network error. Flip this to `false` (and delete `mocks/forms.ts`
 * plus the three guards below) once the real endpoints are live.
 */
const USE_MOCKS: boolean = true;

export const formApi = {
  list: (params: ListParams = {}) =>
    USE_MOCKS
      ? mockFormApi.list(params)
      : api.get<Form[]>("/forms", { params }),
  stats: () =>
    USE_MOCKS ? mockFormApi.stats() : api.get<FormStats>("/forms/stats"),
  /** The builder's load: the summary plus questions, theme and settings. */
  get: (id: string) =>
    USE_MOCKS ? mockFormApi.get(id) : api.get<FormDetail>(`/forms/${id}`),
  /** Unauthenticated read for `/f/:slug`. Rejects unless the form is live. */
  getPublic: (slug: string) =>
    USE_MOCKS
      ? mockFormApi.getPublic(slug)
      : api.get<PublicForm>(`/public/forms/${slug}`),
  /** Blank forms and templates both land here: the body is the whole draft. */
  create: (draft: FormDraft) =>
    USE_MOCKS ? mockFormApi.create(draft) : api.post<Form>("/forms", draft),
  /** Autosave. Separate from `update` because it replaces content, not flags. */
  saveDraft: (id: string, payload: FormContent) =>
    USE_MOCKS
      ? mockFormApi.saveDraft(id, payload)
      : api.put<FormDetail>(`/forms/${id}`, payload),
  publish: (id: string, publish: boolean) =>
    USE_MOCKS
      ? mockFormApi.publish(id, publish)
      : api.post<Form>(`/forms/${id}/publish`, { publish }),
  remove: (id: string) =>
    USE_MOCKS ? mockFormApi.remove(id) : api.delete(`/forms/${id}`),
  duplicate: (id: string) =>
    USE_MOCKS
      ? mockFormApi.duplicate(id)
      : api.post<Form>(`/forms/${id}/duplicate`),
  update: (id: string, updates: FormUpdate) =>
    USE_MOCKS
      ? mockFormApi.update(id, updates)
      : api.patch<Form>(`/forms/${id}`, updates),
};

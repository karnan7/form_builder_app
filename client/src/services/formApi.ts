import type {
  Form,
  FormDraft,
  FormStats,
  FormUpdate,
  ListParams,
} from "../types/form";
import { api } from "./api";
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
      : api.get<Form[]>("/forms", { params }).then((r) => r.data),
  stats: () =>
    USE_MOCKS
      ? mockFormApi.stats()
      : api.get<FormStats>("/forms/stats").then((r) => r.data),
  /** Blank forms and templates both land here: the body is the whole draft. */
  create: (draft: FormDraft) =>
    USE_MOCKS
      ? mockFormApi.create(draft)
      : api.post<Form>("/forms", draft).then((r) => r.data),
  remove: (id: string) =>
    USE_MOCKS ? mockFormApi.remove(id) : api.delete(`/forms/${id}`),
  duplicate: (id: string) =>
    USE_MOCKS
      ? mockFormApi.duplicate(id)
      : api.post<Form>(`/forms/${id}/duplicate`).then((r) => r.data),
  update: (id: string, updates: FormUpdate) =>
    USE_MOCKS
      ? mockFormApi.update(id, updates)
      : api.patch<Form>(`/forms/${id}`, updates).then((r) => r.data),
};

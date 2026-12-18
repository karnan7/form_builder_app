import type { FormAnalytics } from "../types/analytics";
import { api } from "../lib/api";
import { mockAnalyticsApi } from "../mocks/analytics";

/** Same switch as `formApi`: flip it when the real endpoint lands. */
const USE_MOCKS: boolean = true;

export const analyticsApi = {
  get: (formId: string) =>
    USE_MOCKS
      ? mockAnalyticsApi.get(formId)
      : api.get<FormAnalytics>(`/forms/${formId}/analytics`),
};

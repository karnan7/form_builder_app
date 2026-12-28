import type { FormAnalytics } from "../types/analytics";
import { api } from "../lib/api";

export const analyticsApi = {
  get: (formId: string) => api.get<FormAnalytics>(`/forms/${formId}/analytics`),
};

import type { QuestionType } from "./form";

export type AnalyticsStats = {
  totalResponses: number;
  views: number;
  /** Responses ÷ views, 0–100. */
  conversionRate: number;
  /** Mean share of answerable questions filled in, 0–100. */
  completionRate: number;
  /** Seconds. */
  avgCompletionTime: number;
  /** Responses that answered every answerable question — the funnel's last step. */
  completed: number;
};

/** One day. Days with no submissions are present with a zero. */
export type TimelinePoint = {
  date: string;
  count: number;
  /** Running total, including responses from before the window. */
  cumulative: number;
};

/** Always seven, Monday first, zeros included. */
export type WeekdayPoint = { day: string; count: number };

export type BreakdownSlice = { label: string; count: number };

type QuestionBase = {
  id: string;
  label: string;
  type: QuestionType;
  /** Responses that answered this one, not the form's total. */
  total: number;
};

/**
 * Keyed by how it is drawn, not by question type: nineteen types collapse into
 * three shapes, so the chart switches on `kind` instead of on every type.
 */
export type QuestionAnalytics = QuestionBase &
  (
    | { kind: "choice"; breakdown: BreakdownSlice[] }
    | { kind: "scale"; average: number; breakdown: BreakdownSlice[] }
    | { kind: "text"; samples: string[] }
  );

/** What `GET /forms/:id/analytics` returns. */
export type FormAnalytics = {
  stats: AnalyticsStats;
  timeline: TimelinePoint[];
  weekday: WeekdayPoint[];
  questions: QuestionAnalytics[];
};

/**
 * Throwaway stand-in for `GET /forms/:id/analytics`, matching `mocks/forms.ts`.
 * It owns no data: everything here is derived from the form and its responses,
 * which is exactly what the real endpoint will do server-side.
 */

import type {
  BreakdownSlice,
  FormAnalytics,
  QuestionAnalytics,
  TimelinePoint,
  WeekdayPoint,
} from "../types/analytics";
import type {
  AnswerValue,
  FormDetail,
  FormResponse,
  Question,
  QuestionType,
} from "../types/form";
import { isStatic } from "../lib/fieldTypes";
import { mockFormApi } from "./forms";
import { mockResponseApi } from "./responses";

const TIMELINE_DAYS = 14;
const SAMPLE_COUNT = 5;
const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

const CHOICE_TYPES = new Set<QuestionType>([
  "dropdown",
  "single_select",
  "multi_select",
  "yes_no",
]);
const SCALE_TYPES = new Set<QuestionType>(["rating", "number"]);

/** Everything a respondent actually typed or picked. */
type AnsweredValue = Exclude<AnswerValue, undefined>;

/** `0` is an answer; an empty string, an empty array and a missing key are not. */
const isAnswered = (value: AnswerValue): value is AnsweredValue =>
  Array.isArray(value) ? value.length > 0 : value !== undefined && value !== "";

const valueFor = (response: FormResponse, questionId: string) =>
  response.answers.find((a) => a.questionId === questionId)?.value;

/** Checkbox answers are many labels, everything else is one. */
const labelsOf = (value: AnsweredValue): string[] =>
  Array.isArray(value) ? value : [String(value)];

/** Local YYYY-MM-DD: `toISOString()` would push evening submissions to tomorrow. */
const dayKey = (date: Date) => date.toLocaleDateString("en-CA");

const percent = (part: number, whole: number) =>
  whole ? Math.min(100, Math.round((part / whole) * 100)) : 0;

/** A fixed window, so the chart has an x-axis even on a form with no traffic. */
function buildTimeline(responses: FormResponse[]): TimelinePoint[] {
  const counts = new Map<string, number>();
  for (const r of responses) {
    const key = dayKey(new Date(r.submittedAt));
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }

  const today = new Date();
  const days = Array.from({ length: TIMELINE_DAYS }, (_, i) => {
    const day = new Date(today);
    day.setDate(day.getDate() - (TIMELINE_DAYS - 1 - i));
    return dayKey(day);
  });

  // The running total starts where the form already stood: anything submitted
  // before the window is off the chart but not out of the count.
  const start = days[0] ?? "";
  let running = responses.filter(
    (r) => dayKey(new Date(r.submittedAt)) < start,
  ).length;

  return days.map((key) => {
    const count = counts.get(key) ?? 0;
    running += count;
    return { date: key, count, cumulative: running };
  });
}

function buildWeekday(responses: FormResponse[]): WeekdayPoint[] {
  const counts = Array.from({ length: 7 }, () => 0);
  for (const r of responses) {
    // `getDay()` is Sunday-first; shift it so the week reads Mon–Sun.
    const index = (new Date(r.submittedAt).getDay() + 6) % 7;
    counts[index] += 1;
  }
  return WEEKDAYS.map((day, i) => ({ day, count: counts[i] ?? 0 }));
}

/** Yes/No carries no options, so its two buckets are implied by the type. */
const choiceLabels = (question: Question) =>
  question.type === "yes_no"
    ? ["Yes", "No"]
    : question.options.map((o) => o.label);

function buildQuestion(
  question: Question,
  responses: FormResponse[],
): QuestionAnalytics {
  const values = responses
    .map((r) => valueFor(r, question.id))
    .filter(isAnswered);
  const base = {
    id: question.id,
    label: question.label,
    type: question.type,
    total: values.length,
  };

  if (CHOICE_TYPES.has(question.type)) {
    // Seeded with every option, so the ones nobody picked still show a zero.
    const counts = new Map(choiceLabels(question).map((l) => [l, 0]));
    for (const value of values) {
      for (const label of labelsOf(value)) {
        counts.set(label, (counts.get(label) ?? 0) + 1);
      }
    }
    const breakdown: BreakdownSlice[] = [...counts].map(([label, count]) => ({
      label,
      count,
    }));
    return { ...base, kind: "choice", breakdown };
  }

  if (SCALE_TYPES.has(question.type)) {
    const numbers = values.map(Number).filter((n) => !Number.isNaN(n));
    const counts = new Map<number, number>();
    for (const n of numbers) counts.set(n, (counts.get(n) ?? 0) + 1);

    const sum = numbers.reduce((total, n) => total + n, 0);
    return {
      ...base,
      kind: "scale",
      average: numbers.length
        ? Math.round((sum / numbers.length) * 10) / 10
        : 0,
      breakdown: [...counts]
        .toSorted((a, b) => a[0] - b[0])
        .map(([value, count]) => ({ label: String(value), count })),
    };
  }

  // Responses arrive newest-first, so the first few are the latest few.
  return {
    ...base,
    kind: "text",
    samples: values.slice(0, SAMPLE_COUNT).map((v) => labelsOf(v).join(", ")),
  };
}

function buildStats(
  form: FormDetail,
  responses: FormResponse[],
  askable: Question[],
) {
  const total = responses.length;
  // Share of the form each person filled in. A form with nothing to answer
  // counts as fully answered, rather than dividing by zero.
  const coverage = responses.map((r) => {
    if (askable.length === 0) return 1;
    const answered = askable.filter((q) => isAnswered(valueFor(r, q.id)));
    return answered.length / askable.length;
  });
  const views = form.views ?? 0;

  return {
    totalResponses: total,
    views,
    conversionRate: percent(total, views),
    completionRate: total
      ? Math.round((coverage.reduce((sum, c) => sum + c, 0) / total) * 100)
      : 0,
    avgCompletionTime: total
      ? Math.round(responses.reduce((sum, r) => sum + r.completionTime, 0) / total)
      : 0,
    completed: coverage.filter((c) => c === 1).length,
  };
}

export const mockAnalyticsApi = {
  get: async (formId: string): Promise<FormAnalytics> => {
    const [form, responses] = await Promise.all([
      mockFormApi.get(formId),
      mockResponseApi.list(formId),
    ]);
    const askable = form.questions.filter((q) => !isStatic(q.type));

    return {
      stats: buildStats(form, responses, askable),
      timeline: buildTimeline(responses),
      weekday: buildWeekday(responses),
      questions: askable.map((q) => buildQuestion(q, responses)),
    };
  },
};

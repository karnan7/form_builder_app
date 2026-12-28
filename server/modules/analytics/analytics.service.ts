import * as formRepository from "../form/form.repository.ts";
import * as responseRepository from "../response/response.repository.ts";
import { AppError } from "../../utils/AppError.ts";
import { isAnswerable, type QuestionType } from "../form/form.schema.ts";
import type { Question } from "../form/form.schema.ts";
import type { ResponseAnswer } from "../response/response.schema.ts";
import type { ResponseRecord } from "../response/response.types.ts";
import type {
  BreakdownSlice,
  FormAnalytics,
  QuestionAnalytics,
  TimelinePoint,
  WeekdayPoint,
} from "./analytics.types.ts";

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

type AnswerValue = ResponseAnswer["value"];

/** `0` is an answer; an empty string, an empty array and a missing key are not. */
const isAnswered = (value: AnswerValue): value is Exclude<AnswerValue, undefined> =>
  Array.isArray(value) ? value.length > 0 : value !== undefined && value !== "";

const valueFor = (response: ResponseRecord, questionId: string) =>
  response.answers.find((a) => a.questionId === questionId)?.value;

/** multi_select answers are many labels, everything else is one. */
const labelsOf = (value: Exclude<AnswerValue, undefined>): string[] =>
  Array.isArray(value) ? value : [String(value)];

/**
 * UTC YYYY-MM-DD.
 *
 * The browser version of this bucketed by the viewer's local day. Server-side
 * there is no viewer to ask, so days are UTC — which means a submission late
 * on the 3rd in Asia/Kolkata lands on the 3rd here too, but one at 02:00 on
 * the 4th appears on the 3rd. Visible only at the edges of the chart.
 */
const dayKey = (date: Date) => date.toISOString().slice(0, 10);

const percent = (part: number, whole: number) =>
  whole ? Math.min(100, Math.round((part / whole) * 100)) : 0;

/** A fixed window, so the chart has an x-axis even on a form with no traffic. */
const buildTimeline = (responses: ResponseRecord[]): TimelinePoint[] => {
  const counts = new Map<string, number>();
  for (const r of responses) {
    const key = dayKey(r.submittedAt);
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }

  const today = new Date();
  const days = Array.from({ length: TIMELINE_DAYS }, (_, i) => {
    const day = new Date(today);
    day.setUTCDate(day.getUTCDate() - (TIMELINE_DAYS - 1 - i));
    return dayKey(day);
  });

  // The running total starts where the form already stood: anything submitted
  // before the window is off the chart but not out of the count.
  const start = days[0] ?? "";
  let running = responses.filter((r) => dayKey(r.submittedAt) < start).length;

  return days.map((date) => {
    const count = counts.get(date) ?? 0;
    running += count;
    return { date, count, cumulative: running };
  });
};

const buildWeekday = (responses: ResponseRecord[]): WeekdayPoint[] => {
  const counts = Array.from({ length: 7 }, () => 0);

  for (const r of responses) {
    // getUTCDay() is Sunday-first; shift it so the week reads Mon–Sun.
    const index = (r.submittedAt.getUTCDay() + 6) % 7;
    counts[index] += 1;
  }

  return WEEKDAYS.map((day, i) => ({ day, count: counts[i] ?? 0 }));
};

/** Yes/No carries no options, so its two buckets are implied by the type. */
const choiceLabels = (question: Question) =>
  question.type === "yes_no"
    ? ["Yes", "No"]
    : question.options.map((o) => o.label);

const buildQuestion = (
  question: Question,
  responses: ResponseRecord[],
): QuestionAnalytics => {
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
};

const buildStats = (
  views: number,
  responses: ResponseRecord[],
  askable: Question[],
) => {
  const total = responses.length;

  // Share of the form each person filled in. A form with nothing to answer
  // counts as fully answered, rather than dividing by zero.
  const coverage = responses.map((r) => {
    if (askable.length === 0) return 1;
    const answered = askable.filter((q) => isAnswered(valueFor(r, q.id)));
    return answered.length / askable.length;
  });

  return {
    totalResponses: total,
    views,
    conversionRate: percent(total, views),
    completionRate: total
      ? Math.round((coverage.reduce((sum, c) => sum + c, 0) / total) * 100)
      : 0,
    avgCompletionTime: total
      ? Math.round(
          responses.reduce((sum, r) => sum + r.completionTime, 0) / total,
        )
      : 0,
    completed: coverage.filter((c) => c === 1).length,
  };
};

/**
 * Every figure the analytics page shows, aggregated in JS over the form's
 * responses rather than in SQL.
 *
 * That is a deliberate MVP trade: the per-question breakdowns need to walk the
 * answers jsonb anyway, and keeping all of it in one place means the numbers
 * are derived identically everywhere. It reads every response row for the
 * form, so it stops being the right shape somewhere in the low tens of
 * thousands — at which point timeline and weekday move into SQL first.
 */
export const getAnalytics = async (
  formId: string,
  owner: string,
): Promise<FormAnalytics> => {
  const [form, responses] = await Promise.all([
    formRepository.findFormById(formId, owner),
    responseRepository.listResponses(formId, owner),
  ]);

  if (!form) throw AppError.notFound("Form not found");

  const askable = form.questions.filter(isAnswerable);

  return {
    stats: buildStats(form.views, responses, askable),
    timeline: buildTimeline(responses),
    weekday: buildWeekday(responses),
    questions: askable.map((q) => buildQuestion(q, responses)),
  };
};

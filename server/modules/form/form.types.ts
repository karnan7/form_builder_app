import type { FormSettings, Question } from "./form.schema.ts";

export type FormStatus = "draft" | "published";

export type FormFilter =
  | "all"
  | "published"
  | "draft"
  | "favorites"
  | "archived";

/**
 * The dashboard projection — one card's worth of a form.
 *
 * Deliberately without `questions` and `settings`. A grid of fifty cards would
 * otherwise drag fifty jsonb arrays across the wire to render a title and a
 * count, and the count is the only part of the array the card actually uses —
 * hence `questionCount`, computed in SQL.
 *
 * Also without `owner`: the only caller is the user who owns it, so the field
 * would tell the client something it already knows.
 */
export type FormListItem = {
  id: string;
  title: string;
  description: string;
  status: FormStatus;
  theme: string;
  slug: string;
  questionCount: number;
  responseCount: number;
  views: number;
  isFavorite: boolean;
  isArchived: boolean;
  publishedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
};

/** The builder projection — everything above, plus the form's actual content. */
export type FormRecord = FormListItem & {
  questions: Question[];
  settings: FormSettings;
};

/**
 * The respondent projection: what the public form page renders, and nothing
 * else. No status, no counters, no owner, no timestamps — a respondent has no
 * use for any of it, and `views` in particular would tell a stranger how much
 * traffic somebody else's form gets.
 */
export type PublicFormView = {
  slug: string;
  title: string;
  description: string;
  theme: string;
  settings: FormSettings;
  questions: Question[];
};

/**
 * Dashboard aggregates. `total`, `published` and `draft` count only
 * non-archived forms — archiving is how a user gets something out of their
 * working set, so counting them would defeat it. `responses` and `views` span
 * everything, archived included: those are lifetime totals, and a form's past
 * traffic does not stop having happened because it was filed away.
 */
export type FormStats = {
  total: number;
  published: number;
  draft: number;
  responses: number;
  views: number;
};

export type ListFilters = {
  search?: string;
  filter: FormFilter;
};

/** What the repository needs to insert a row. Slug is minted by the service. */
export type InsertFormInput = {
  owner: string;
  title: string;
  description: string;
  theme: string;
  slug: string;
  questions: Question[];
  settings: FormSettings;
};

/**
 * The repository's update surface, which is wider than the HTTP one.
 *
 * `status` and `publishedAt` appear here but not in `updateBody`: publishing
 * is a service decision with a precondition attached, and once that decision
 * is made it still has to reach a column. Keeping them out of the request
 * schema and in here is what stops a client setting them directly.
 */
export type UpdateFormInput = Partial<{
  title: string;
  description: string;
  theme: string;
  status: FormStatus;
  questions: Question[];
  settings: FormSettings;
  isFavorite: boolean;
  isArchived: boolean;
  publishedAt: Date | null;
}>;

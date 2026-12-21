export type FormFilter =
  | "all"
  | "published"
  | "draft"
  | "favorites"
  | "archived";

export type Form = {
  id: string;
  title: string;
  description?: string;
  status: "draft" | "published";
  /** Public URL segment: `/f/{slug}`. */
  slug: string;
  isFavorite: boolean;
  isArchived: boolean;
  responseCount?: number;
  views?: number;
  updatedAt: string;
};

export type ListParams = {
  search?: string;
  filter?: FormFilter;
};

export type FormUpdate = Partial<
  Pick<Form, "title" | "description" | "status" | "isFavorite" | "isArchived">
>;

export type FormStats = {
  total: number; // non-archived forms
  published: number; // non-archived, status "published"
  draft: number; // non-archived, status "draft"
  responses: number; // sum across all forms, including archived
  views: number; // sum across all forms, including archived
};

export const EMPTY_STATS: FormStats = {
  total: 0,
  published: 0,
  draft: 0,
  responses: 0,
  views: 0,
};

export type QuestionType =
  | "short_text"
  | "long_text"
  | "email"
  | "phone"
  | "number"
  | "url"
  | "password"
  | "address"
  | "dropdown"
  | "single_select"
  | "multi_select"
  | "yes_no"
  | "date"
  | "rating"
  | "file"
  | "section"
  | "heading"
  | "paragraph"
  | "image";

/** Where a field sits in the builder's palette. */
export type FieldGroupId = "input" | "choice" | "advanced" | "layout";

export type QuestionOption = {
  id: string;
  label: string;
  /** Submitted instead of `label` when set — empty means "use the label". */
  value: string;
};

export type QuestionValidation = {
  minLength: number | null;
  maxLength: number | null;
  min: number | null;
  max: number | null;
  /** Source of a RegExp, not a RegExp: this has to survive JSON. */
  pattern: string;
};

/**
 * One block on the canvas. Every property is present after `createField`, so
 * the builder's inputs never have to deal with `undefined` — an untouched
 * field is an empty string, an empty array, or `null` inside `validation`.
 */
export type Question = {
  id: string;
  type: QuestionType;
  label: string;
  placeholder: string;
  description: string;
  helpText: string;
  required: boolean;
  defaultValue: string;
  /** Choice types only; empty for everything else. */
  options: QuestionOption[];
  /** Copy for the layout types (heading, paragraph) and the image's src. */
  content: string;
  validation: QuestionValidation;
};

/** One answer. Checkbox groups hold many labels, rating holds a number. */
export type AnswerValue = string | string[] | number | undefined;

/** A whole submission, keyed by question id. */
export type Answers = Record<string, AnswerValue>;

export type FormTheme =
  | "modern"
  | "corporate"
  | "minimal"
  | "gradient"
  | "glassmorphism";

/** Form-level options that aren't content: branding and submit behaviour. */
export type FormSettings = {
  /** Overrides the theme's accent. Empty means "use the theme's own". */
  primaryColor: string;
  submitLabel: string;
  successMessage: string;
  collectEmail: boolean;
};

export const DEFAULT_SETTINGS: FormSettings = {
  primaryColor: "",
  submitLabel: "Submit",
  successMessage: "Thanks! Your response has been recorded.",
  collectEmail: false,
};

/**
 * What `GET /forms/:id` returns: the list summary plus everything the builder
 * edits. `Form` stays lean because the list fetches dozens of them at once.
 */
export type FormDetail = Form & {
  theme: FormTheme;
  settings: FormSettings;
  questions: Question[];
};

/**
 * The editable half of a form — no status, slug or counters. It is what the
 * builder owns, what autosave sends, and all the renderer needs.
 */
export type FormContent = Pick<
  FormDetail,
  "title" | "description" | "theme" | "settings" | "questions"
>;

/**
 * What a respondent receives. Content plus the slug — never the status, the
 * owner or the counters.
 */
export type PublicForm = FormContent & Pick<Form, "slug">;

/** One answered question inside a submission. */
export type ResponseAnswer = {
  questionId: string;
  value: AnswerValue;
};

/** The body posted when someone submits a public form. */
export type ResponseSubmission = {
  /** An array, not a map: order is the form's order, and it maps to a table. */
  answers: ResponseAnswer[];
  /** Seconds between opening the form and submitting it. */
  completionTime: number;
  /** Only present when the form has `collectEmail` on. */
  email?: string;
};

/** What `FormView` hands up; the page adds the timing. */
export type FormSubmitPayload = Pick<ResponseSubmission, "answers" | "email">;

/** A stored submission. */
export type FormResponse = ResponseSubmission & {
  id: string;
  formId: string;
  submittedAt: string;
};

/**
 * Creating a form. Same content, except the server fills in `theme` and
 * `settings` when they're omitted — a blank form and most templates say
 * nothing about either.
 */
export type FormDraft = Pick<
  FormContent,
  "title" | "description" | "questions"
> &
  Partial<Pick<FormContent, "theme" | "settings">>;

export type TemplateCategory =
  | "Feedback"
  | "HR"
  | "Events"
  | "Education"
  | "Marketing";

/** "All" is the gallery's reset chip, not a category a template can claim. */
export type TemplateFilter = "All" | TemplateCategory;

export type FormTemplate = {
  id: string;
  name: string;
  category: TemplateCategory;
  gradient: string;
  description: string;
  /** A factory, not a constant: every use needs its own question ids. */
  build: () => FormDraft;
};

export type FormsListProps = {
  forms: Form[];
  loading: boolean;
  error: string | null;
  /** True when the user has typed a search, so an empty list means "no matches". */
  searching: boolean;
  onRetry: () => void;
  onDuplicate: (id: string) => void;
  onDelete: (form: Form) => void;
  onPatch: (id: string, data: FormUpdate) => void;
};

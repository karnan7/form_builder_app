import { z } from "zod";

/* -------------------------------------------------------------------------- */
/*                                  questions                                  */
/* -------------------------------------------------------------------------- */

/**
 * Closed on purpose: the renderer has a `case` per entry, and a type it has
 * never heard of draws nothing. Nineteen widgets over three answer shapes —
 * a string, a string[] for multi_select, a number for rating.
 */
export const questionType = z.enum([
  "short_text",
  "long_text",
  "email",
  "phone",
  "number",
  "url",
  "password",
  "address",
  "dropdown",
  "single_select",
  "multi_select",
  "yes_no",
  "date",
  "rating",
  "file",
  "section",
  "heading",
  "paragraph",
  "image",
]);

/**
 * Decoration, not questions: these render copy or a divider and collect
 * nothing. Publishing counts answerable questions, and analytics divides by
 * them, so both would be wrong if a form of five headings counted as five.
 */
const LAYOUT_TYPES = new Set<z.infer<typeof questionType>>([
  "section",
  "heading",
  "paragraph",
  "image",
]);

export const isAnswerable = (q: { type: z.infer<typeof questionType> }) =>
  !LAYOUT_TYPES.has(q.type);

// `value` is what gets submitted when set; empty means "use the label".
const questionOption = z.object({
  id: z.string().trim().min(1).max(64),
  label: z.string().trim().min(1).max(200),
  value: z.string().trim().max(200).default(""),
});

// Nullable rather than optional: the builder writes an explicit null for
// "unset", and an absent key would be a second way to say the same thing.
const questionValidation = z.object({
  minLength: z.number().int().nonnegative().max(10_000).nullable().default(null),
  maxLength: z.number().int().positive().max(10_000).nullable().default(null),
  min: z.number().nullable().default(null),
  max: z.number().nullable().default(null),
  pattern: z.string().max(300).default(""),
});

/**
 * One flat shape for every type, matching what the builder produces: fields
 * that do not apply hold "", [], or null rather than being absent.
 *
 * Permissive on content — `label` may be empty — because the builder autosaves
 * mid-edit, and a half-typed field still has to be storable.
 */
export const question = z.object({
  id: z.string().trim().min(1).max(64),
  type: questionType,
  label: z.string().trim().max(300).default(""),
  placeholder: z.string().trim().max(200).default(""),
  description: z.string().trim().max(1000).default(""),
  helpText: z.string().trim().max(1000).default(""),
  required: z.boolean().default(false),
  defaultValue: z.string().trim().max(1000).default(""),
  options: z.array(questionOption).max(100).default([]),
  content: z.string().trim().max(5000).default(""),
  validation: questionValidation.default({
    minLength: null,
    maxLength: null,
    min: null,
    max: null,
    pattern: "",
  }),
});

/**
 * Duplicate ids are the failure worth spending a check on. Nothing throws:
 * answers simply attach to the wrong question, and the responses look
 * plausible while being wrong. The cap exists because jsonb imposes none of
 * its own, and every list query that touches the row pays for whatever is in
 * it.
 */
export const questions = z
  .array(question)
  .max(200)
  .refine((list) => new Set(list.map((q) => q.id)).size === list.length, {
    message: "Question ids must be unique",
  });

/* -------------------------------------------------------------------------- */
/*                                  settings                                   */
/* -------------------------------------------------------------------------- */

/**
 * Per-form behaviour, stored in the settings jsonb column.
 *
 * Unknown keys are stripped (zod's default for objects), which matters here:
 * without it, a stale client sending a setting you have since removed would
 * persist it into jsonb indefinitely, where nothing would ever clean it up.
 */
export const settings = z.object({
  // Empty means "use the theme's own accent".
  primaryColor: z.string().trim().max(32).default(""),
  submitLabel: z.string().trim().min(1).max(60).default("Submit"),
  successMessage: z
    .string()
    .trim()
    .max(500)
    .default("Thanks! Your response has been recorded."),
  collectEmail: z.boolean().default(false),
});

/* -------------------------------------------------------------------------- */
/*                                   bodies                                   */
/* -------------------------------------------------------------------------- */

const theme = z.enum([
  "modern",
  "corporate",
  "minimal",
  "gradient",
  "glassmorphism",
]);

/**
 * Creating a form.
 *
 * Note what is absent: `status`, `publishedAt`, `slug`, `owner`, `views`, and
 * `responseCount`. All of those are server-owned. Accepting `status` would let
 * a client POST a form that is already published and never pass through the
 * publish route — taking its "must have at least one question" rule with it.
 *
 * `.default()` rather than `payload.title || "Untitled form"`: a default fires
 * only when the key is absent, so an explicitly empty title is rejected by
 * min(1) instead of being silently renamed.
 */
export const createBody = z.object({
  title: z.string().trim().min(1).max(200).default("Untitled form"),
  description: z.string().trim().max(2000).default(""),
  theme: theme.default("modern"),
  questions: questions.default([]),
  settings: settings.optional(),
});

/**
 * Updating a form — the builder's autosave path as well as the dashboard's
 * rename/favourite/archive actions.
 *
 * `status` is absent for the same reason as above: publishing is its own
 * route because it has a precondition this endpoint has no business checking.
 *
 * `settings` is `.partial()` here but not on create: a create should
 * materialize a complete settings object, while an update sends only what
 * changed and the service merges it over what is stored.
 */
export const updateBody = z
  .object({
    title: z.string().trim().min(1).max(200).optional(),
    description: z.string().trim().max(2000).optional(),
    theme: theme.optional(),
    questions: questions.optional(),
    settings: settings.partial().optional(),
    isFavorite: z.boolean().optional(),
    isArchived: z.boolean().optional(),
  })
  // Unknown keys are already stripped, so a body of nothing but junk arrives
  // here empty. Without this it would reach the repository, build an UPDATE
  // with no SET clause, and have to be special-cased down there instead.
  .refine((body) => Object.keys(body).length > 0, {
    message: "No fields to update",
  });

export const publishBody = z.object({ publish: z.boolean() });

/* -------------------------------------------------------------------------- */
/*                                   params                                   */
/* -------------------------------------------------------------------------- */

export const listQuery = z.object({
  search: z.string().trim().max(100).optional(),
  filter: z
    .enum(["all", "published", "draft", "favorites", "archived"])
    .default("all"),
  // TODO: limit/cursor if the MVP should paginate. The client currently
  // fetches everything and filters in the browser.
});

// Rejects a malformed id before it reaches Postgres, where a non-uuid string
// compared against a uuid column is an error rather than an empty result.
export const idParam = z.object({ id: z.uuid() });

// Public routes address a form by slug, which is minted by the service and is
// the only identifier a respondent ever sees.
export const slugParam = z.object({
  slug: z
    .string()
    .trim()
    .min(1)
    .max(120)
    .regex(/^[a-z0-9-]+$/, "Invalid form link"),
});

export type QuestionType = z.infer<typeof questionType>;
export type Question = z.infer<typeof question>;
export type FormSettings = z.infer<typeof settings>;
export type FormTheme = z.infer<typeof theme>;
export type CreateBody = z.infer<typeof createBody>;
export type UpdateBody = z.infer<typeof updateBody>;
export type PublishBody = z.infer<typeof publishBody>;
export type ListQuery = z.infer<typeof listQuery>;
export type IdParam = z.infer<typeof idParam>;
export type SlugParam = z.infer<typeof slugParam>;

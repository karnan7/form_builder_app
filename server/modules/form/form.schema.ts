import { z } from "zod";

const questionBase = {
  id: z.string().trim().min(1).max(64), // TODO(tune)
  label: z.string().trim().min(1).max(300), // TODO(tune)
  description: z.string().trim().max(1000).optional(), // TODO(tune)
  required: z.boolean().default(false),
};

const choiceOptions = z
  .array(z.string().trim().min(1).max(200)) // TODO(tune)
  .min(1)
  .max(100); // TODO(tune)

const shortText = z.object({
  ...questionBase,
  type: z.literal("short_text"),
  placeholder: z.string().trim().max(100).optional(), // TODO(tune)
  maxLength: z.number().int().positive().max(1000).optional(), // TODO(tune)
});

const longText = z.object({
  ...questionBase,
  type: z.literal("long_text"),
  placeholder: z.string().trim().max(100).optional(), // TODO(tune)
  maxLength: z.number().int().positive().max(10_000).optional(), // TODO(tune)
});

const email = z.object({
  ...questionBase,
  type: z.literal("email"),
  placeholder: z.string().trim().max(100).optional(), // TODO(tune)
});

// min/max are the bounds shown to the respondent, so an inverted pair is a
// question that cannot be satisfied. Both optional, hence the undefined checks.
const numberQuestion = z
  .object({
    ...questionBase,
    type: z.literal("number"),
    min: z.number().optional(),
    max: z.number().optional(),
  })
  .refine((q) => q.min === undefined || q.max === undefined || q.min <= q.max, {
    message: "min must not exceed max",
    path: ["min"],
  });

const dateQuestion = z.object({
  ...questionBase,
  type: z.literal("date"),
  // TODO: decide whether the builder offers a selectable range at all.
});

const multipleChoice = z.object({
  ...questionBase,
  type: z.literal("multiple_choice"),
  options: choiceOptions,
});

const checkboxes = z.object({
  ...questionBase,
  type: z.literal("checkboxes"),
  options: choiceOptions,
});

const dropdown = z.object({
  ...questionBase,
  type: z.literal("dropdown"),
  options: choiceOptions,
});

const rating = z.object({
  ...questionBase,
  type: z.literal("rating"),
  max: z.number().int().min(2).max(10).default(5), // TODO(tune)
});

/**
 * Discriminated on `type` rather than a plain union: zod reads that field
 * first and then validates against only the matching member, so a bad
 * multiple-choice reports "options required" instead of a wall of errors
 * explaining that it is also not a valid rating, date, or number.
 *
 * A `type` not listed here is a question the renderer has no component for,
 * which is exactly why the list is closed.
 */
export const question = z.discriminatedUnion("type", [
  shortText,
  longText,
  email,
  numberQuestion,
  dateQuestion,
  multipleChoice,
  checkboxes,
  dropdown,
  rating,
]);

/**
 * Duplicate ids are the failure worth spending a check on. Nothing throws:
 * answers simply attach to the wrong question, and the responses look
 * plausible while being wrong. The cap exists because jsonb imposes none of
 * its own, and every list query that touches the row pays for whatever is in
 * it.
 */
export const questions = z
  .array(question)
  .max(200) // TODO(tune)
  .refine((list) => new Set(list.map((q) => q.id)).size === list.length, {
    message: "Question ids must be unique",
  });

/* -------------------------------------------------------------------------- */
/*                                  settings                                  */
/* -------------------------------------------------------------------------- */

/**
 * Per-form behaviour, stored in the settings jsonb column.
 *
 * Unknown keys are stripped (zod's default for objects), which matters here:
 * without it, a stale client sending a setting you have since removed would
 * persist it into jsonb indefinitely, where nothing would ever clean it up.
 *
 * TODO: add only what the builder actually renders a control for. Settings
 * nothing reads are settings nobody can trust.
 */
export const settings = z.object({
  collectEmail: z.boolean().default(false),
  allowMultipleResponses: z.boolean().default(true),
  showProgressBar: z.boolean().default(true),
  confirmationMessage: z
    .string()
    .trim()
    .max(500) // TODO(tune)
    .default("Thanks for your response."),
});

/* -------------------------------------------------------------------------- */
/*                                   bodies                                   */
/* -------------------------------------------------------------------------- */

// TODO: replace with z.enum([...]) once the themes actually exist. Left open
// for now so it compiles, but an open string field means the builder can write
// a theme the renderer has never heard of.
const theme = z.string().trim().min(1).max(40);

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
  title: z.string().trim().min(1).max(200).default("Untitled form"), // TODO(tune)
  description: z.string().trim().max(2000).default(""), // TODO(tune)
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
    title: z.string().trim().min(1).max(200).optional(), // TODO(tune)
    description: z.string().trim().max(2000).optional(), // TODO(tune)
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
  search: z.string().trim().max(100).optional(), // TODO(tune)
  filter: z
    .enum(["all", "published", "draft", "favorites", "archived"])
    .default("all"),
  // TODO: limit/cursor if the MVP should paginate. The client currently
  // fetches everything and filters in the browser.
});

// Rejects a malformed id before it reaches Postgres, where a non-uuid string
// compared against a uuid column is an error rather than an empty result.
export const idParam = z.object({ id: z.uuid() });

export type CreateBody = z.infer<typeof createBody>;
export type UpdateBody = z.infer<typeof updateBody>;
export type PublishBody = z.infer<typeof publishBody>;
export type ListQuery = z.infer<typeof listQuery>;
export type IdParam = z.infer<typeof idParam>;
export type Question = z.infer<typeof question>;
export type FormSettings = z.infer<typeof settings>;

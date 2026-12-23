import { randomBytes } from "node:crypto";
import * as formRepository from "./form.repository.ts";
import { AppError } from "../../utils/AppError.ts";
import {
  isAnswerable,
  settings as settingsSchema,
  type CreateBody,
  type UpdateBody,
} from "./form.schema.ts";
import type {
  FormListItem,
  FormRecord,
  FormStats,
  ListFilters,
  PublicFormView,
  UpdateFormInput,
} from "./form.types.ts";

const NOT_FOUND = "Form not found";

const SLUG_SUFFIX_BYTES = 4;
const SLUG_BASE_MAX = 60;
const MAX_SLUG_ATTEMPTS = 5;

/**
 * A title reduced to the URL-safe part of itself. Falls back to "form" because
 * a title of nothing but punctuation or non-Latin script leaves an empty
 * string, and a slug of "-a1b2c3d4" is worse than "form-a1b2c3d4".
 */
const slugify = (title: string): string => {
  const collapsed = title
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .slice(0, SLUG_BASE_MAX);

  // A single dash at each end is all that can be left: the run above collapsed
  // every stretch of punctuation into one, and the slice can only expose one
  // more. Matching `-+` instead would backtrack over a title of pure dashes.
  return collapsed.replace(/^-|-$/g, "") || "form";
};

/**
 * Title plus eight random hex characters.
 *
 * The suffix is what makes it unique — two forms called "Feedback" must not
 * collide — and the retry loop is belt-and-braces over 4 bytes of randomness.
 * It is not the real guarantee: two concurrent creates can both pass the
 * existence check, and the unique index on forms.slug is what actually stops
 * the second. errorHandler.ts already maps that constraint to a readable 409.
 */
const mintSlug = async (title: string): Promise<string> => {
  const base = slugify(title);

  for (let attempt = 0; attempt < MAX_SLUG_ATTEMPTS; attempt++) {
    const candidate = `${base}-${randomBytes(SLUG_SUFFIX_BYTES).toString("hex")}`;
    // Sequential on purpose: each attempt only happens if the last one lost.
    if (!(await formRepository.slugExists(candidate))) return candidate; // NOSONAR
  }

  throw AppError.internal("Could not allocate a unique form link");
};

export const listForms = (
  owner: string,
  filters: ListFilters,
): Promise<FormListItem[]> => formRepository.listForms(owner, filters);

export const getStats = (owner: string): Promise<FormStats> =>
  formRepository.getFormStats(owner);

export const getForm = async (
  id: string,
  owner: string,
): Promise<FormRecord> => {
  const form = await formRepository.findFormById(id, owner);
  if (!form) throw AppError.notFound(NOT_FOUND);

  return form;
};

/**
 * The respondent's view of a form: its content, and nothing about its owner,
 * its status or its counters.
 *
 * The view count is fired and forgotten. Awaiting it would make rendering the
 * form wait on a write nobody is reading, and failing it would deny someone
 * the form over a statistic — but the rejection still has to be caught, or
 * index.ts treats the unhandled rejection as fatal and shuts the server down.
 */
export const getPublicForm = async (slug: string): Promise<PublicFormView> => {
  const form = await formRepository.findPublishedFormBySlug(slug);
  if (!form) throw AppError.notFound(NOT_FOUND);

  void formRepository
    .incrementViews(slug)
    .catch((err: unknown) => console.error("[forms] view count failed:", err));

  return {
    slug: form.slug,
    title: form.title,
    description: form.description,
    theme: form.theme,
    settings: form.settings,
    questions: form.questions,
  };
};

export const createForm = async (
  owner: string,
  body: CreateBody,
): Promise<FormRecord> => {
  const slug = await mintSlug(body.title);

  return formRepository.insertForm({
    owner,
    title: body.title,
    description: body.description,
    theme: body.theme,
    slug,
    questions: body.questions,
    // parse({}) rather than a hand-written literal, so the defaults live in
    // the schema alone and a new setting cannot be forgotten here.
    settings: body.settings ?? settingsSchema.parse({}),
  });
};

/**
 * Patches a form. `settings` merges, everything else replaces.
 *
 * The merge is why this reads before it writes: the client sends only the
 * setting it changed, and the repository writes the jsonb column whole, so
 * without the read a single toggle would erase the other three.
 */
export const updateForm = async (
  id: string,
  owner: string,
  patch: UpdateBody,
): Promise<FormRecord> => {
  const { settings: settingsPatch, ...rest } = patch;
  let next: UpdateFormInput = rest;

  if (settingsPatch) {
    const existing = await formRepository.findFormById(id, owner);
    if (!existing) throw AppError.notFound(NOT_FOUND);

    next = { ...rest, settings: { ...existing.settings, ...settingsPatch } };
  }

  const form = await formRepository.updateForm(id, owner, next);
  if (!form) throw AppError.notFound(NOT_FOUND);

  return form;
};

/**
 * Publishing is its own route because of the precondition below — a form with
 * nothing to answer collects nothing, and a respondent reaching it has wasted
 * the trip. Unpublishing has no precondition and is always allowed.
 */
export const publishForm = async (
  id: string,
  owner: string,
  publish: boolean,
): Promise<FormRecord> => {
  const existing = await formRepository.findFormById(id, owner);
  if (!existing) throw AppError.notFound(NOT_FOUND);

  if (publish && !existing.questions.some(isAnswerable)) {
    throw AppError.badRequest("Add at least one question before publishing");
  }

  const patch: UpdateFormInput = { status: publish ? "published" : "draft" };

  // Stamped once, on the first publish, and left alone afterwards: it answers
  // "when did this go live", which unpublishing and republishing do not change.
  if (publish && !existing.publishedAt) patch.publishedAt = new Date();

  const form = await formRepository.updateForm(id, owner, patch);
  if (!form) throw AppError.notFound(NOT_FOUND);

  return form;
};

/**
 * The read is for the title, not for permission — duplicateForm scopes its
 * SELECT by owner, so a form belonging to someone else copies nothing. It is
 * here because the new slug is derived from the old title.
 */
export const duplicateForm = async (
  id: string,
  owner: string,
): Promise<FormRecord> => {
  const existing = await formRepository.findFormById(id, owner);
  if (!existing) throw AppError.notFound(NOT_FOUND);

  const copy = await formRepository.duplicateForm(
    id,
    owner,
    await mintSlug(`${existing.title} copy`),
  );
  if (!copy) throw AppError.notFound(NOT_FOUND);

  return copy;
};

export const deleteForm = async (id: string, owner: string): Promise<void> => {
  const removed = await formRepository.deleteForm(id, owner);
  if (!removed) throw AppError.notFound(NOT_FOUND);
};

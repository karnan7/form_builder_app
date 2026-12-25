import * as formRepository from "../form/form.repository.ts";
import * as responseRepository from "./response.repository.ts";
import { AppError } from "../../utils/AppError.ts";
import { isAnswerable } from "../form/form.schema.ts";
import type { ResponseAnswer, SubmitBody } from "./response.schema.ts";
import type {
  ResponseMeta,
  ResponseRecord,
  ResponseView,
} from "./response.types.ts";

const FORM_NOT_FOUND = "Form not found";

/** Where the submission came from. Recorded, never trusted. */
export type SubmitContext = {
  ip?: string;
  userAgent?: string;
};

/**
 * Whether a question counts as unanswered.
 *
 * `0` is deliberately not blank: it is a legitimate answer to a number
 * question, and treating it as missing would reject a form somebody filled in
 * correctly.
 */
const isBlank = (value: ResponseAnswer["value"]): boolean =>
  value === undefined ||
  value === "" ||
  (Array.isArray(value) && value.length === 0);

const toView = ({ meta, ...row }: ResponseRecord): ResponseView => ({
  ...row,
  ...(meta.email !== undefined && { email: meta.email }),
});

/**
 * Records a submission against a published form.
 *
 * The form is the authority on what a valid submission is, so it is read
 * first: the client's own validation is a convenience, and a public endpoint
 * cannot assume the client ran at all.
 */
export const submitResponse = async (
  slug: string,
  body: SubmitBody,
  ctx: SubmitContext,
): Promise<ResponseView> => {
  const form = await formRepository.findPublishedFormBySlug(slug);
  if (!form) throw AppError.notFound(FORM_NOT_FOUND);

  // Answers to questions the form no longer has are dropped rather than
  // rejected. The owner can edit a form while somebody is filling it in, and
  // failing their submission over a field that has since been deleted would
  // lose the whole thing to save a value with nowhere to go.
  const known = new Set(form.questions.map((q) => q.id));
  const answers = body.answers.filter((a) => known.has(a.questionId));

  const answered = new Set(
    answers.filter((a) => !isBlank(a.value)).map((a) => a.questionId),
  );

  const missing = form.questions
    .filter((q) => q.required && isAnswerable(q) && !answered.has(q.id))
    .map((q) => q.id);

  if (missing.length > 0) {
    throw AppError.validation("Please answer the required questions", {
      questions: missing,
    });
  }

  if (form.settings.collectEmail && !body.email) {
    throw AppError.validation("Invalid request", {
      "body.email": ["Email is required"],
    });
  }

  const meta: ResponseMeta = {
    // Stored only when the form asked for it. A client that sends an address
    // to a form with collectEmail off is not a reason to keep one.
    ...(form.settings.collectEmail && body.email && { email: body.email }),
    ...(ctx.ip && { ip: ctx.ip }),
    ...(ctx.userAgent && { userAgent: ctx.userAgent }),
  };

  const row = await responseRepository.insertResponse({
    formId: form.id,
    answers,
    completionTime: body.completionTime,
    meta,
  });

  return toView(row);
};

/**
 * A form's submissions, for its owner.
 *
 * An unknown form and a form belonging to someone else both come back empty
 * rather than 404 — the join already scopes by owner, and the page that calls
 * this loads the form itself alongside, which is where a real 404 surfaces.
 */
export const listResponses = async (
  formId: string,
  owner: string,
): Promise<ResponseView[]> => {
  const rows = await responseRepository.listResponses(formId, owner);

  return rows.map(toView);
};

export const deleteResponse = async (
  id: string,
  owner: string,
): Promise<void> => {
  const removed = await responseRepository.deleteResponse(id, owner);
  if (!removed) throw AppError.notFound("Response not found");
};

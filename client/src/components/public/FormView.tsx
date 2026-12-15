import { useState } from "react";
import { CheckCircle2 } from "lucide-react";
import type {
  Answers,
  AnswerValue,
  FormContent,
  FormSubmitPayload,
} from "../../types/form";
import { getTheme, resolveAccent } from "../../lib/themes";
import { isStatic } from "../../lib/fieldTypes";
import { validateAnswers, validateEmail } from "../../lib/validate";
import { shade } from "../../lib/utils";
import { FieldRenderer } from "./FieldRenderer";
import { FormArtPanel } from "./FormArtPanel";

/** The email box has no question id, so it needs a key of its own. */
const EMAIL_KEY = "__email";

export type FormViewProps = {
  /** `FormContent`, not `FormDetail`, so a builder draft works unchanged. */
  form: FormContent;
  /** Preview mode: answers validate as usual, but nothing is submitted. */
  preview?: boolean;
  onSubmit?: (payload: FormSubmitPayload) => Promise<void> | void;
  submitting?: boolean;
  /** Errors the server rejected the submission with, keyed by question id. */
  serverErrors?: Record<string, string>;
};

/**
 * The form as a respondent sees it, on a light surface whatever the dashboard
 * theme is. Public pages get a split layout; the builder's preview renders the
 * form column alone, because the modal owns the width and the scroll.
 */
export function FormView({
  form,
  preview = false,
  onSubmit,
  submitting = false,
  serverErrors = {},
}: Readonly<FormViewProps>) {
  const [answers, setAnswers] = useState<Answers>({});
  const [email, setEmail] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [done, setDone] = useState(false);

  const theme = getTheme(form.theme);
  const accent = resolveAccent(form.theme, form.settings.primaryColor);
  const shownErrors = { ...serverErrors, ...errors };
  const hasQuestions = form.questions.some((q) => !isStatic(q.type));

  const clearError = (key: string) =>
    // Clear as soon as they start fixing it, not on the next submit.
    setErrors(({ [key]: _cleared, ...rest }) => rest);

  const setAnswer = (id: string, value: AnswerValue) => {
    setAnswers((prev) => ({ ...prev, [id]: value }));
    clearError(id);
  };

  const handleSubmit = async (e: React.SubmitEvent<HTMLFormElement>) => {
    e.preventDefault();

    const found = validateAnswers(form.questions, answers);
    if (form.settings.collectEmail) {
      const emailError = validateEmail(email);
      if (emailError) found[EMAIL_KEY] = emailError;
    }

    setErrors(found);
    const firstFailed = Object.keys(found)[0];
    if (firstFailed) {
      document
        .getElementById(`q-${firstFailed}`)
        ?.scrollIntoView({ behavior: "smooth", block: "center" });
      return;
    }

    if (preview) {
      setDone(true);
      return;
    }

    await onSubmit?.({
      // Unanswered optional questions are left out rather than sent as blanks.
      answers: form.questions
        .filter((q) => !isStatic(q.type) && answers[q.id] !== undefined)
        .map((q) => ({ questionId: q.id, value: answers[q.id] })),
      email: form.settings.collectEmail ? email.trim() : undefined,
    });
  };

  if (done) {
    return (
      <div className="flex min-h-80 flex-col items-center justify-center bg-[#fafafa] px-6 py-16 text-center text-slate-900">
        <CheckCircle2 className="h-12 w-12" style={{ color: accent }} />
        <h2 className="mt-4 text-xl font-bold">
          {form.settings.successMessage}
        </h2>
        <button
          type="button"
          onClick={() => {
            setAnswers({});
            setEmail("");
            setErrors({});
            setDone(false);
          }}
          className="mt-5 text-sm font-medium underline opacity-70"
        >
          Reset preview
        </button>
      </div>
    );
  }

  const body = (
    <form
      onSubmit={handleSubmit}
      className="mx-auto w-full max-w-xl px-6 py-12 text-slate-900 sm:px-10"
    >
      <div
        className="mb-8 h-1 w-10 rounded-full"
        style={{ background: accent }}
      />

      <h1 className="text-2xl font-bold tracking-tight">{form.title}</h1>
      {form.description && (
        <p className="mt-2 text-sm leading-relaxed opacity-70">
          {form.description}
        </p>
      )}

      <div className="mt-8 space-y-6">
        {form.settings.collectEmail && (
          <div id={`q-${EMAIL_KEY}`}>
            <label
              htmlFor={EMAIL_KEY}
              className="mb-1.5 block text-sm font-semibold leading-snug"
            >
              Email<span className="ml-0.5 text-red-500">*</span>
            </label>
            <input
              id={EMAIL_KEY}
              type="email"
              value={email}
              placeholder="name@example.com"
              onChange={(e) => {
                setEmail(e.target.value);
                clearError(EMAIL_KEY);
              }}
              className="w-full rounded-lg border border-current/20 bg-transparent px-3.5 py-2.5 text-sm outline-none transition-all duration-200 placeholder:text-current placeholder:opacity-45 focus:border-[var(--accent)]"
              style={{ ["--accent" as string]: accent }}
            />
            {shownErrors[EMAIL_KEY] && (
              <p className="mt-1.5 text-xs font-medium text-red-500">
                {shownErrors[EMAIL_KEY]}
              </p>
            )}
          </div>
        )}

        {form.questions.map((q) => (
          <div key={q.id} id={`q-${q.id}`}>
            <FieldRenderer
              field={q}
              value={answers[q.id]}
              onChange={(value) => setAnswer(q.id, value)}
              error={shownErrors[q.id]}
              accent={accent}
            />
          </div>
        ))}
      </div>

      {hasQuestions && (
        <button
          type="submit"
          disabled={submitting}
          className="mt-9 w-full rounded-xl py-3 text-sm font-semibold text-white transition-all duration-150 hover:brightness-[1.07] disabled:opacity-60"
          style={{
            background: `linear-gradient(145deg, ${accent}, ${shade(accent, -16)})`,
            boxShadow: `0 8px 22px -8px ${accent}80`,
          }}
        >
          {submitting ? "Submitting…" : form.settings.submitLabel}
        </button>
      )}

      {preview && (
        <p className="mt-3 text-center text-xs opacity-50">
          Preview mode — nothing is submitted
        </p>
      )}
    </form>
  );

  if (preview) return <div className="bg-[#fafafa]">{body}</div>;

  return (
    <div className="grid min-h-screen grid-cols-1 lg:grid-cols-[1fr_minmax(0,42%)]">
      <div className="flex min-h-screen flex-col overflow-y-auto bg-[#fafafa]">
        {body}
      </div>
      <FormArtPanel
        accent={accent}
        variant={theme.art}
        className="hidden lg:block"
      />
    </div>
  );
}

import { useState } from "react";
import { CheckCircle2 } from "lucide-react";
import type { Answers, AnswerValue, FormContent } from "../../types/form";
import { resolveAccent } from "../../lib/themes";
import { isStatic } from "../../lib/fieldTypes";
import { validateAnswers } from "../../lib/validate";
import { FieldRenderer } from "./FieldRenderer";

export type FormViewProps = {
  /** `FormContent`, not `FormDetail`, so a builder draft works unchanged. */
  form: FormContent;
  /** Preview mode: answers validate as usual, but nothing is submitted. */
  preview?: boolean;
  onSubmit?: (answers: Answers) => Promise<void> | void;
  submitting?: boolean;
  /** Errors the server rejected the submission with, keyed by question id. */
  serverErrors?: Record<string, string>;
};

/**
 * The form as a respondent sees it. Always a light surface — the theme drives
 * the accent, not the page background.
 */
export function FormView({
  form,
  preview = false,
  onSubmit,
  submitting = false,
  serverErrors = {},
}: Readonly<FormViewProps>) {
  const [answers, setAnswers] = useState<Answers>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [done, setDone] = useState(false);

  const accent = resolveAccent(form.theme, form.settings.primaryColor);
  const shownErrors = { ...serverErrors, ...errors };

  const setAnswer = (id: string, value: AnswerValue) => {
    setAnswers((prev) => ({ ...prev, [id]: value }));
    // Clear as soon as they start fixing it, not on the next submit.
    setErrors(({ [id]: _cleared, ...rest }) => rest);
  };

  const handleSubmit = async (e: React.SubmitEvent<HTMLFormElement>) => {
    e.preventDefault();

    const found = validateAnswers(form.questions, answers);
    setErrors(found);
    if (Object.keys(found).length > 0) return;

    if (preview) {
      setDone(true);
      return;
    }
    await onSubmit?.(answers);
  };

  if (done) {
    return (
      <div className="flex min-h-80 flex-col items-center justify-center bg-[#fafafa] px-6 py-16 text-center text-slate-900">
        <CheckCircle2 className="h-12 w-12" style={{ color: accent }} />
        <h2 className="mt-4 text-xl font-bold">
          {form.settings.successMessage}
        </h2>
        {preview && (
          <button
            type="button"
            onClick={() => {
              setAnswers({});
              setErrors({});
              setDone(false);
            }}
            className="mt-5 text-sm font-medium underline opacity-70"
          >
            Reset preview
          </button>
        )}
      </div>
    );
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="min-h-full bg-[#fafafa] px-6 py-10 text-slate-900"
    >
      <div className="mx-auto max-w-xl">
        <h1 className="text-3xl font-bold tracking-tight">{form.title}</h1>
        {form.description && (
          <p className="mt-2 text-sm opacity-70">{form.description}</p>
        )}

        <div className="mt-8 space-y-6">
          {form.questions.map((q) => (
            <FieldRenderer
              key={q.id}
              field={q}
              value={answers[q.id]}
              onChange={(value) => setAnswer(q.id, value)}
              error={shownErrors[q.id]}
              accent={accent}
            />
          ))}
        </div>

        {form.questions.some((q) => !isStatic(q.type)) && (
          <button
            type="submit"
            disabled={submitting}
            className="mt-8 w-full rounded-lg py-3 text-sm font-semibold text-white transition-all duration-150 hover:brightness-110 disabled:opacity-60"
            style={{ background: accent }}
          >
            {submitting ? "Submitting…" : form.settings.submitLabel}
          </button>
        )}
      </div>
    </form>
  );
}

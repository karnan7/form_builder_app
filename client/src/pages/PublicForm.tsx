import { useEffect, useRef, useState } from "react";
import { useParams } from "react-router";
import { toast } from "sonner";
import { CheckCircle2, FileX2 } from "lucide-react";
import type {
  FormSubmitPayload,
  PublicForm as PublicFormData,
} from "../types/form";
import { formApi } from "../services/formApi";
import { responseApi } from "../services/responseApi";
import { getTheme, resolveAccent } from "../lib/themes";
import { getErrorMessage } from "../lib/errors";
import { PageLoader } from "../components/ui/Feedback";
import { FormView } from "../components/public/FormView";
import { FormArtPanel } from "../components/public/FormArtPanel";

type Status = "loading" | "ready" | "notfound" | "done";

export default function PublicForm() {
  const { slug } = useParams<{ slug: string }>();
  const [form, setForm] = useState<PublicFormData | null>(null);
  const [status, setStatus] = useState<Status>("loading");
  const [submitting, setSubmitting] = useState(false);
  // Set once the form actually loads, so a slow fetch isn't counted as the
  // respondent's time. Reading the clock during render would be impure.
  const openedAt = useRef(0);

  useEffect(() => {
    if (!slug) return;
    let active = true;

    formApi
      .getPublic(slug)
      .then((loaded) => {
        if (!active) return;
        setForm(loaded);
        setStatus("ready");
        openedAt.current = Date.now();
        document.title = `${loaded.title} — FormNest AI`;
      })
      .catch(() => active && setStatus("notfound"));

    return () => {
      active = false;
    };
  }, [slug]);

  const handleSubmit = async (payload: FormSubmitPayload) => {
    if (!slug) return;
    setSubmitting(true);
    try {
      await responseApi.submit(slug, {
        ...payload,
        completionTime: Math.round((Date.now() - openedAt.current) / 1000),
      });
      setStatus("done");
      window.scrollTo({ top: 0 });
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  if (status === "loading")
    return <PageLoader label="Loading form…" fullScreen />;

  // One message for "unpublished" and "wrong link" alike: which of the two it
  // is isn't a stranger's business.
  if (status === "notfound" || !form) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-app px-6 text-center">
        <div className="grid h-16 w-16 place-items-center rounded-2xl bg-surface-2 text-muted">
          <FileX2 className="h-7 w-7" />
        </div>
        <h1 className="text-2xl font-bold text-fg">Form not available</h1>
        <p className="max-w-sm text-muted">
          This form may have been unpublished, or the link is incorrect.
        </p>
      </div>
    );
  }

  if (status === "done") return <SuccessScreen form={form} />;

  return (
    <FormView form={form} onSubmit={handleSubmit} submitting={submitting} />
  );
}

function SuccessScreen({ form }: Readonly<{ form: PublicFormData }>) {
  const theme = getTheme(form.theme);
  const accent = resolveAccent(form.theme, form.settings.primaryColor);

  return (
    <div className="relative flex min-h-screen items-center justify-center overflow-hidden bg-[#fafafa] px-4">
      <FormArtPanel
        accent={accent}
        variant={theme.art}
        cols={8}
        rows={6}
        className="pointer-events-none absolute inset-0 opacity-60"
      />
      <div className="relative w-full max-w-md rounded-2xl bg-white p-9 text-center shadow-[0_30px_60px_-28px_rgba(16,24,40,0.30)] ring-1 ring-slate-900/6">
        <div
          className="mx-auto grid h-16 w-16 place-items-center rounded-full text-white"
          style={{
            background: accent,
            boxShadow: `0 10px 26px -8px ${accent}80`,
          }}
        >
          <CheckCircle2 className="h-9 w-9" />
        </div>
        <h1 className="mt-6 text-2xl font-bold tracking-tight text-slate-900">
          {form.settings.successMessage}
        </h1>
        <p className="mt-8 text-xs text-slate-400">Powered by FormNest AI</p>
      </div>
    </div>
  );
}

import { Star } from "lucide-react";
import { isStatic } from "../../lib/fieldTypes";
import { cn } from "../../lib/utils";
import type { Question, QuestionType } from "../../types/form";

export function TemplatePreview({
  questions,
  gradient,
}: Readonly<{
  questions: Question[];
  /** A template's `from-*`/`to-*` pair, tinting the ground behind the sheet. */
  gradient?: string;
}>) {
  const fields = questions.filter((q) => !isStatic(q.type)).slice(0, 4);

  return (
    <div className="relative h-44 overflow-hidden bg-surface-2">
      {/* The template's own hue, dialled right down: enough to tell eight
          thumbnails apart in the grid, not enough to compete with the sheet. */}
      {gradient && (
        <div
          className={cn(
            "pointer-events-none absolute inset-0 bg-linear-to-br opacity-[0.12] dark:opacity-[0.18]",
            gradient,
          )}
        />
      )}

      {/* Top-anchored mini sheet; overflow softened by the fade below. */}
      {/* `relative` matters: the wash above is positioned, so an in-flow sheet
          would paint underneath it and get tinted along with the ground. */}
      <div className="relative mx-auto mt-6 w-[16rem] max-w-[82%] rounded-xl border border-default bg-surface p-4 shadow-soft">
        {/* Title block */}
        <div className="h-2.5 w-1/2 rounded-full bg-brand-500/80" />
        <div className="mt-1.5 h-1.5 w-2/3 rounded-full bg-slate-200 dark:bg-slate-700" />

        {/* Faux fields */}
        <div className="mt-3.5 space-y-3">
          {fields.map((f) => (
            <div key={f.id}>
              <div className="mb-1 h-1.5 w-1/3 rounded-full bg-slate-200 dark:bg-slate-700" />
              <MiniField type={f.type} />
            </div>
          ))}
        </div>
      </div>

      {/* Fade the clipped bottom so the preview reads as intentional. */}
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-16 bg-linear-to-t from-(--surface-2) to-transparent" />
    </div>
  );
}

function bar(extra = "") {
  return `rounded bg-slate-100 ring-1 ring-slate-200/70 dark:bg-slate-800 dark:ring-slate-700 ${extra}`;
}

const CHOICE_TYPES: Set<QuestionType> = new Set([
  "single_select",
  "multi_select",
  "dropdown",
]);

function MiniField({ type }: Readonly<{ type: QuestionType }>) {
  if (type === "rating") {
    return (
      <div className="flex gap-1">
        {[0, 1, 2, 3, 4].map((n) => (
          <Star
            key={n}
            className="h-3 w-3"
            style={{
              fill: n < 4 ? "var(--color-brand-300)" : "transparent",
              color: n < 4 ? "var(--color-brand-300)" : "#cbd5e1",
            }}
          />
        ))}
      </div>
    );
  }

  if (CHOICE_TYPES.has(type)) {
    return (
      <div className="space-y-1.5">
        {[0, 1, 2].map((n) => (
          <div key={n} className="flex items-center gap-1.5">
            <span
              className={`h-2.5 w-2.5 shrink-0 border border-slate-300 dark:border-slate-600 ${
                type === "multi_select" ? "rounded-[3px]" : "rounded-full"
              }`}
            />
            <span className={bar("h-1.5 w-1/2")} />
          </div>
        ))}
      </div>
    );
  }

  if (type === "long_text") {
    return <div className={bar("h-8 w-full")} />;
  }

  // text, email, phone, number, url, date, file, etc.
  return <div className={bar("h-4 w-full")} />;
}

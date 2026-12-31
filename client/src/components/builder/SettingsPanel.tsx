import { Check, TriangleAlert } from "lucide-react";
import type { FormDetail, FormSettings, FormTheme } from "../../types/form";
import { ACCENT_COLORS, THEME_LIST, resolveAccent } from "../../lib/themes";
import { Input, Textarea, Label } from "../ui/Input";
import { Switch } from "../ui/Switch";
import { cn } from "../../lib/utils";

export type SettingsPanelProps = {
  form: FormDetail;
  onChange: (patch: Partial<FormDetail>) => void;
};

/** Right-rail editor for form-level options: theme, accent and submit copy. */
export function SettingsPanel({ form, onChange }: Readonly<SettingsPanelProps>) {
  const accent = resolveAccent(form.theme, form.settings.primaryColor);
  const hasEmailQuestion = form.questions.some((q) => q.type === "email");

  const setSettings = (patch: Partial<FormSettings>) =>
    onChange({ settings: { ...form.settings, ...patch } });

  const setTheme = (theme: FormTheme) => onChange({ theme });

  return (
    <div className="space-y-6">
      <div>
        <Label>Theme</Label>
        <div className="grid grid-cols-2 gap-2">
          {THEME_LIST.map((theme) => (
            <button
              key={theme.id}
              type="button"
              onClick={() => setTheme(theme.id)}
              className={cn(
                "overflow-hidden rounded-xl border text-left transition-all",
                form.theme === theme.id
                  ? "border-brand-400 ring-2 ring-brand-500/15"
                  : "border-default hover:border-brand-200",
              )}
            >
              <span
                className="block h-12 w-full"
                style={{ background: theme.preview }}
              />
              <span className="flex items-center justify-between px-2 py-1.5 text-xs font-medium text-fg">
                {theme.label}
                {form.theme === theme.id && (
                  <Check className="h-3.5 w-3.5 text-brand-600" />
                )}
              </span>
            </button>
          ))}
        </div>
      </div>

      <div>
        <Label>Accent colour</Label>
        <div className="flex flex-wrap gap-1.5">
          {ACCENT_COLORS.map((color) => (
            <button
              key={color}
              type="button"
              aria-label={`Accent ${color}`}
              onClick={() => setSettings({ primaryColor: color })}
              className={cn(
                "grid h-7 w-7 place-items-center rounded-full ring-offset-2 ring-offset-surface transition-all",
                accent.toLowerCase() === color.toLowerCase() &&
                  "ring-2 ring-brand-400",
              )}
              style={{ background: color }}
            >
              {accent.toLowerCase() === color.toLowerCase() && (
                <Check className="h-3.5 w-3.5 text-white" strokeWidth={3} />
              )}
            </button>
          ))}
        </div>
        {form.settings.primaryColor && (
          <button
            type="button"
            onClick={() => setSettings({ primaryColor: "" })}
            className="mt-2 text-xs font-medium text-brand-600 hover:underline"
          >
            Use the theme's colour
          </button>
        )}
      </div>

      <div>
        <Label>Submit button label</Label>
        <Input
          value={form.settings.submitLabel}
          placeholder="Submit"
          onChange={(e) => setSettings({ submitLabel: e.target.value })}
        />
      </div>

      <div>
        <Label>Success message</Label>
        <Textarea
          value={form.settings.successMessage}
          className="min-h-20"
          onChange={(e) => setSettings({ successMessage: e.target.value })}
        />
      </div>

      <div className="rounded-xl border border-default bg-surface-2 p-3">
        <Switch
          checked={form.settings.collectEmail}
          onChange={(v) => setSettings({ collectEmail: v })}
          label="Require respondent email"
          description="Asked before submitting and attached to every response. Appears in the responses list and the CSV export."
        />

        {/* An Email question and this toggle look the same to an author but are
            not: one is an answer, the other identifies the response. Both on
            means the respondent is asked twice on the same page. */}
        {form.settings.collectEmail && hasEmailQuestion && (
          <p className="mt-3 flex gap-2 rounded-lg bg-amber-500/10 p-2.5 text-xs text-amber-700 dark:text-amber-300">
            <TriangleAlert className="mt-px h-3.5 w-3.5 shrink-0" />
            <span>
              This form already has an Email question, so respondents will be
              asked twice. That question is stored as an answer; this one
              identifies the response.
            </span>
          </p>
        )}
      </div>
    </div>
  );
}

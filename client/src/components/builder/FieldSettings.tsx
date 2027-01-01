import { useState } from "react";
import { toast } from "sonner";
import { Plus, X, GripVertical, Sparkles } from "lucide-react";
import type {
  Question,
  QuestionType,
  QuestionValidation,
} from "../../types/form";
import { Input, Textarea, Label } from "../ui/Input";
import { Switch } from "../ui/Switch";
import { Button } from "../ui/Button";
import { FIELD_DEFS, createOption, hasOptions } from "../../lib/fieldTypes";
import { aiApi } from "../../services/aiApi";
import { getErrorMessage } from "../../lib/errors";
import { FLAGS } from "../../lib/flags";

/** Types whose control has no text affordance, so a placeholder is meaningless. */
const NO_PLACEHOLDER: Set<QuestionType> = new Set([
  "yes_no",
  "rating",
  "file",
  "date",
]);

/** Types measured in characters rather than magnitude. */
const LENGTH_TYPES: Set<QuestionType> = new Set([
  "short_text",
  "long_text",
  "password",
  "address",
  "phone",
]);

export type FieldSettingsProps = {
  field: Question;
  onChange: (field: Question) => void;
};

/** Editor for a single field's properties, shown inline under the field. */
export function FieldSettings({
  field,
  onChange,
}: Readonly<FieldSettingsProps>) {
  const def = FIELD_DEFS[field.type];
  const [suggesting, setSuggesting] = useState(false);

  const set = (patch: Partial<Question>) => onChange({ ...field, ...patch });
  const setValidation = (patch: Partial<QuestionValidation>) =>
    set({ validation: { ...field.validation, ...patch } });

  // Only where the editor renders a bound input. Everywhere else the answer
  // would be all-nulls, or values the author could neither see nor change.
  const suggestible =
    FLAGS.ai && (LENGTH_TYPES.has(field.type) || field.type === "number");

  const suggestValidation = async () => {
    setSuggesting(true);
    try {
      // Merged, not replaced — a hand-written pattern survives, since the
      // server never returns one.
      setValidation(
        await aiApi.suggestValidation({
          type: field.type,
          label: field.label,
          description: field.description,
        }),
      );
      toast.success("Validation suggested");
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setSuggesting(false);
    }
  };

  const updateOption = (id: string, label: string) =>
    set({
      options: field.options.map((o) => (o.id === id ? { ...o, label } : o)),
    });

  const addOption = () =>
    set({
      options: [
        ...field.options,
        createOption(`Option ${field.options.length + 1}`),
      ],
    });

  const removeOption = (id: string) =>
    set({ options: field.options.filter((o) => o.id !== id) });

  // A layout block carries copy and nothing else.
  if (def.static) {
    return (
      <div>
        <Label>{field.type === "image" ? "Image URL" : "Content"}</Label>
        {field.type === "image" ? (
          <Input
            value={field.content}
            placeholder="https://…"
            onChange={(e) => set({ content: e.target.value })}
          />
        ) : (
          <Textarea
            value={field.content}
            onChange={(e) => set({ content: e.target.value })}
          />
        )}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div>
        <Label>Question label</Label>
        <Input
          value={field.label}
          onChange={(e) => set({ label: e.target.value })}
        />
      </div>

      {!NO_PLACEHOLDER.has(field.type) && (
        <div>
          <Label>Placeholder</Label>
          <Input
            value={field.placeholder}
            onChange={(e) => set({ placeholder: e.target.value })}
          />
        </div>
      )}

      <div>
        <Label>Description</Label>
        <Input
          value={field.description}
          placeholder="Optional helper text shown under the label"
          onChange={(e) => set({ description: e.target.value })}
        />
      </div>

      {hasOptions(field.type) && (
        <div>
          <Label>Options</Label>
          <div className="space-y-1.5">
            {field.options.map((o) => (
              <div key={o.id} className="flex items-center gap-1.5">
                <GripVertical className="h-4 w-4 shrink-0 text-muted" />
                <Input
                  value={o.label}
                  onChange={(e) => updateOption(o.id, e.target.value)}
                  className="h-9"
                />
                <Button
                  variant="ghost"
                  size="icon-sm"
                  onClick={() => removeOption(o.id)}
                  aria-label={`Remove ${o.label}`}
                >
                  <X className="h-4 w-4" />
                </Button>
              </div>
            ))}
          </div>
          <Button
            variant="ghost"
            size="sm"
            className="mt-1.5"
            onClick={addOption}
          >
            <Plus className="h-3.5 w-3.5" /> Add option
          </Button>
        </div>
      )}

      <div>
        <Label>Help text</Label>
        <Input
          value={field.helpText}
          placeholder="Shown below the field"
          onChange={(e) => set({ helpText: e.target.value })}
        />
      </div>

      <div className="rounded-xl border border-default bg-surface-2 p-3">
        <Switch
          checked={field.required}
          onChange={(v) => set({ required: v })}
          label="Required"
          description="Respondents must answer this question"
        />
      </div>

      <div className="rounded-xl border border-default p-3">
        <div className="mb-2 flex items-center justify-between gap-3">
          <Label className="mb-0">Validation</Label>
          {suggestible && (
            <Button
              variant="subtle"
              size="sm"
              loading={suggesting}
              onClick={() => void suggestValidation()}
            >
              <Sparkles className="h-3.5 w-3.5" /> AI suggest
            </Button>
          )}
        </div>
        <div className="grid grid-cols-2 gap-2">
          {LENGTH_TYPES.has(field.type) && (
            <>
              <NumberInput
                label="Min length"
                value={field.validation.minLength}
                onChange={(v) => setValidation({ minLength: v })}
              />
              <NumberInput
                label="Max length"
                value={field.validation.maxLength}
                onChange={(v) => setValidation({ maxLength: v })}
              />
            </>
          )}
          {field.type === "number" && (
            <>
              <NumberInput
                label="Min value"
                value={field.validation.min}
                onChange={(v) => setValidation({ min: v })}
              />
              <NumberInput
                label="Max value"
                value={field.validation.max}
                onChange={(v) => setValidation({ max: v })}
              />
            </>
          )}
        </div>
        <div className="mt-2">
          <Label className="text-xs">Regex pattern</Label>
          <Input
            value={field.validation.pattern}
            placeholder="^[A-Za-z]+$"
            className="h-9 font-mono text-xs"
            onChange={(e) => setValidation({ pattern: e.target.value })}
          />
        </div>
      </div>
    </div>
  );
}

type NumberInputProps = {
  label: string;
  value: number | null;
  onChange: (value: number | null) => void;
};

/** Empty means "no rule", which is why this maps "" to null rather than 0. */
function NumberInput({ label, value, onChange }: Readonly<NumberInputProps>) {
  return (
    <div>
      <Label className="text-xs">{label}</Label>
      <Input
        type="number"
        className="h-9"
        value={value ?? ""}
        onChange={(e) =>
          onChange(e.target.value === "" ? null : Number(e.target.value))
        }
      />
    </div>
  );
}

import { cn } from "../../lib/utils";

type SwitchProps = {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label?: string;
  description?: string;
  disabled?: boolean;
  className?: string;
};

/** Labelled on/off toggle. The whole row is the hit target when a label is given. */
export function Switch({
  checked,
  onChange,
  label,
  description,
  disabled = false,
  className,
}: Readonly<SwitchProps>) {
  const toggle = (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label ? undefined : "Toggle"}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={cn(
        // The border stays in both states so the knob's travel is the same 20px
        // either way: 44px wide, minus 2px of border, minus the knob's 20px.
        "relative h-6 w-11 shrink-0 rounded-full border transition-colors duration-200",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/50 focus-visible:ring-offset-1",
        "disabled:opacity-50 disabled:pointer-events-none",
        checked
          ? "border-brand-500 bg-brand-500"
          : "border-default bg-surface-2",
      )}
    >
      <span
        className={cn(
          // `left`/`top` anchor it: without them an absolute box falls back to
          // its static position, which differs between the two states.
          "absolute left-px top-px h-5 w-5 rounded-full bg-white shadow-soft transition-transform duration-200",
          checked ? "translate-x-5" : "translate-x-0",
        )}
      />
    </button>
  );

  if (!label) return <div className={className}>{toggle}</div>;

  return (
    <label
      className={cn(
        "flex cursor-pointer items-center justify-between gap-4",
        disabled && "cursor-not-allowed opacity-60",
        className,
      )}
    >
      <span className="min-w-0">
        <span className="block text-sm font-medium text-fg">{label}</span>
        {description && (
          <span className="mt-0.5 block text-xs text-muted">{description}</span>
        )}
      </span>
      {toggle}
    </label>
  );
}

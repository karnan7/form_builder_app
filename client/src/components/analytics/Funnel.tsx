import { CheckCircle2, Eye, Sparkles } from "lucide-react";

export type FunnelProps = {
  views: number;
  responses: number;
  completed: number;
};

export function Funnel({ views, responses, completed }: Readonly<FunnelProps>) {
  const steps = [
    {
      label: "Views",
      value: views,
      icon: Eye,
      fill: "linear-gradient(90deg, var(--color-accent-blue), color-mix(in oklab, var(--color-accent-blue) 60%, black))",
    },
    {
      label: "Responses",
      value: responses,
      icon: Sparkles,
      fill: "linear-gradient(90deg, var(--color-accent-gold), color-mix(in oklab, var(--color-accent-gold) 60%, black))",
    },
    {
      label: "Completed",
      value: completed,
      icon: CheckCircle2,
      fill: "linear-gradient(90deg, var(--color-brand-400), var(--color-brand-700))",
    },
  ];
  // Bars are scaled against the first step, so the shape is the real drop-off.
  // Views can be zero on a form nobody opened, hence the floor of 1.
  const top = Math.max(views, responses, completed, 1);

  return (
    <div className="flex h-full flex-col justify-start gap-5 mt-1">
      {steps.map((step, i) => {
        const previous = steps[i - 1];
        // Against the step above, not against views: "8 of 12 finished" is the
        // number worth reading, and against views it would round to the same 1%.
        const share = previous?.value
          ? Math.round((step.value / previous.value) * 100)
          : null;

        return (
          <div key={step.label}>
            <div className="flex items-baseline justify-between gap-3 text-sm">
              <span className="flex items-center gap-2 font-medium text-fg">
                <step.icon className="h-4 w-4 text-muted" strokeWidth={1.8} />
                {step.label}
              </span>
              <span className="flex items-baseline gap-2 text-muted">
                <span className="font-semibold text-fg">
                  {step.value.toLocaleString()}
                </span>
                {share !== null && <span className="text-xs">{share}%</span>}
              </span>
            </div>

            <div className="mt-2 h-2.5 overflow-hidden rounded-full bg-surface-2">
              <div
                className="h-full rounded-full"
                style={{
                  width: `${Math.max((step.value / top) * 100, 2)}%`,
                  backgroundImage: step.fill,
                }}
              />
            </div>
          </div>
        );
      })}
    </div>
  );
}

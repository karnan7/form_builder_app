import type { ElementType, ReactNode } from "react";
import { Card } from "../ui/Card";
import { cn } from "../../lib/utils";

export type ChartCardProps = {
  title: string;
  description?: string;
  icon?: ElementType;
  right?: ReactNode;
  children: ReactNode;
  className?: string;
  /** Recharts measures its parent, so every chart body needs a real height. */
  bodyClassName?: string;
};

export function ChartCard({
  title,
  description,
  icon: Icon,
  right,
  children,
  className,
  bodyClassName = "h-64",
}: Readonly<ChartCardProps>) {
  return (
    <Card className={cn("p-4", className)}>
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-2.5">
          {Icon && (
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-brand-50 text-brand-600 dark:bg-brand-900/30 dark:text-brand-300">
              <Icon className="h-4.5 w-4.5" strokeWidth={1.8} />
            </span>
          )}
          <div>
            <h3 className="text-sm font-semibold text-fg">{title}</h3>
            {description && <p className="text-xs text-muted">{description}</p>}
          </div>
        </div>
        {right}
      </div>
      <div className={cn("mt-4", bodyClassName)}>{children}</div>
    </Card>
  );
}

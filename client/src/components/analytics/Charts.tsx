import {
  Area,
  Bar,
  BarChart,
  type BarShapeProps,
  CartesianGrid,
  ComposedChart,
  Line,
  Rectangle,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import type { TimelinePoint, WeekdayPoint } from "../../types/analytics";
import { AXIS, TOOLTIP, TOOLTIP_PLAIN } from "./chartTheme";

/** `new Date("2026-12-17")` is UTC midnight; the suffix keeps it local. */
// It changes "2026-12-17" into "Dec 17".
const shortDate = (key: string) =>
  new Date(`${key}T00:00:00`).toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
  });

/** Lives in the card header, so the plot keeps its full height. */
export function TimelineLegend() {
  return (
    <div className="text-muted flex items-center gap-4 text-xs">
      <span className="flex items-center gap-1.5">
        <span className="bg-brand-500 h-2 w-2 rounded-full" /> Daily
      </span>
      <span className="flex items-center gap-1.5">
        <span className="bg-accent-gold h-2 w-2 rounded-full" /> Cumulative
      </span>
    </div>
  );
}

/**
 * Two series on two scales: a day's submissions are single digits while the
 * running total runs to hundreds, so one axis would flatten the daily shape.
 */
export function ResponseTimeline({
  data,
}: Readonly<{ data: TimelinePoint[] }>) {
  return (
    <ResponsiveContainer width="100%" height="100%">
      <ComposedChart
        data={data}
        margin={{ top: 5, right: 0, bottom: 0, left: -5 }}
      >
        <defs>
          <linearGradient id="timelineFill" x1="0" y1="0" x2="0" y2="1">
            <stop
              offset="0%"
              stopColor="var(--color-brand-500)"
              stopOpacity={0.35}
            />
            <stop
              offset="100%"
              stopColor="var(--color-brand-500)"
              stopOpacity={0}
            />
          </linearGradient>
        </defs>

        <CartesianGrid
          stroke="var(--border)"
          strokeDasharray="3 3"
          vertical={false}
        />
        <XAxis dataKey="date" tickFormatter={shortDate} {...AXIS} />
        <YAxis yAxisId="daily" allowDecimals={false} width={38} {...AXIS} />
        <YAxis
          yAxisId="cumulative"
          orientation="right"
          allowDecimals={false}
          width={44}
          {...AXIS}
        />
        <Tooltip
          {...TOOLTIP}
          labelFormatter={(label) =>
            typeof label === "string" ? shortDate(label) : label
          }
          cursor={{ stroke: "var(--border)" }}
        />

        <Area
          yAxisId="daily"
          type="monotone"
          dataKey="count"
          name="Daily"
          stroke="var(--color-brand-500)"
          strokeWidth={2}
          fill="url(#timelineFill)"
        />
        <Line
          yAxisId="cumulative"
          type="monotone"
          dataKey="cumulative"
          name="Cumulative"
          stroke="var(--color-accent-gold)"
          strokeWidth={2}
          dot={false}
        />
      </ComposedChart>
    </ResponsiveContainer>
  );
}

function WeekdayBar(props: BarShapeProps) {
  const fill = props.payload?.isPeak ? "url(#weekdayPeak)" : "url(#weekdayBar)";
  return <Rectangle {...props} fill={fill} />;
}

export function WeekdayChart({ data }: Readonly<{ data: WeekdayPoint[] }>) {
  // The point of the chart is which day wins, so that bar gets the gold.
  // A tie highlights both, which is the honest answer.
  const peak = Math.max(...data.map((d) => d.count));
  const bars = data.map((d) => ({
    ...d,
    isPeak: peak > 0 && d.count === peak,
  }));

  return (
    <ResponsiveContainer width="100%" height="100%">
      <BarChart data={bars} margin={{ top: 4, right: 4, bottom: 0, left: -18 }}>
        <defs>
          <linearGradient id="weekdayBar" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="var(--color-brand-400)" />
            <stop offset="100%" stopColor="var(--color-brand-700)" />
          </linearGradient>
          <linearGradient id="weekdayPeak" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="var(--color-accent-gold)" />
            <stop
              offset="100%"
              stopColor="var(--color-accent-gold)"
              stopOpacity={0.55}
            />
          </linearGradient>
        </defs>

        <CartesianGrid
          stroke="var(--border)"
          strokeDasharray="3 3"
          vertical={false}
        />
        <XAxis dataKey="day" {...AXIS} />
        <YAxis allowDecimals={false} width={38} {...AXIS} />
        <Tooltip {...TOOLTIP_PLAIN} cursor={{ fill: "var(--surface-2)" }} />

        <Bar
          dataKey="count"
          name="Responses"
          radius={[6, 6, 0, 0]}
          maxBarSize={44}
          shape={WeekdayBar}
        />
      </BarChart>
    </ResponsiveContainer>
  );
}

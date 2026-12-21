import { useId } from "react";
import {
  Bar,
  BarChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Star } from "lucide-react";
import type { BreakdownSlice, QuestionAnalytics } from "../../types/analytics";
import { FIELD_DEFS } from "../../lib/fieldTypes";
import { Card } from "../ui/Card";
import {
  AXIS,
  TOOLTIP_PLAIN,
  seriesFill,
  seriesGradient,
  seriesGradientDefs,
} from "./chartTheme";

// Recharts reads `fill` straight off each data row, replacing <Cell>.
type Sliced = BreakdownSlice & { fill: string };

/** Colour by position, so the chart and its legend always agree. */
const withColors = (breakdown: BreakdownSlice[], uid: string): Sliced[] =>
  breakdown.map((slice, i) => ({ ...slice, fill: seriesFill(uid, i) }));

/** `useId()` returns colons, which SVG `url(#…)` references can't carry. */
const useChartId = () => useId().replaceAll(":", "");

function HorizontalBars({
  breakdown,
}: Readonly<{ breakdown: BreakdownSlice[] }>) {
  const uid = useChartId();
  const slices = withColors(breakdown, uid);
  // Ticks are right-aligned against the axis, so a fixed width shows up as a
  // blank gutter in front of "1"–"5". Size it to the longest label instead.
  const longest = slices.reduce((n, s) => Math.max(n, s.label.length), 0);
  const axisWidth = Math.min(Math.max(longest * 7 + 10, 24), 120);

  return (
    // Rows, not a ratio: ten options need ten rows' worth of height.
    <div style={{ height: Math.max(slices.length * 34 + 28, 120) }}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart
          data={slices}
          layout="vertical"
          margin={{ top: 0, right: 12, bottom: 0, left: 0 }}
        >
          <defs>{seriesGradientDefs(uid)}</defs>

          <XAxis type="number" allowDecimals={false} {...AXIS} />
          <YAxis
            type="category"
            dataKey="label"
            width={axisWidth}
            interval={0}
            {...AXIS}
          />
          <Tooltip {...TOOLTIP_PLAIN} cursor={{ fill: "var(--surface-2)" }} />

          <Bar
            dataKey="count"
            name="Responses"
            radius={[0, 6, 6, 0]}
            maxBarSize={20}
          />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

function Donut({
  breakdown,
  total,
}: Readonly<{ breakdown: BreakdownSlice[]; total: number }>) {
  const uid = useChartId();
  const slices = withColors(breakdown, uid);

  return (
    <div className="flex items-center gap-5">
      <div className="h-40 w-40 shrink-0">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <defs>{seriesGradientDefs(uid)}</defs>

            <Pie
              data={slices.filter((s) => s.count > 0)}
              dataKey="count"
              nameKey="label"
              innerRadius="58%"
              outerRadius="88%"
              paddingAngle={2}
              stroke="none"
            />
            <Tooltip {...TOOLTIP_PLAIN} />
          </PieChart>
        </ResponsiveContainer>
      </div>

      <ul className="min-w-0 flex-1 space-y-2 text-sm">
        {slices.map((slice, i) => (
          <li key={slice.label} className="flex items-center gap-2">
            <span
              className="h-2.5 w-2.5 shrink-0 rounded-full"
              style={{ backgroundImage: seriesGradient(i) }}
            />
            <span className="truncate text-fg">{slice.label}</span>
            <span className="ml-auto shrink-0 text-muted">
              {slice.count} (
              {total ? Math.round((slice.count / total) * 100) : 0}
              %)
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function QuestionChart({
  question,
}: Readonly<{ question: QuestionAnalytics }>) {
  const field = FIELD_DEFS[question.type];
  const Icon = field.icon;

  return (
    <Card className="p-5">
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2.5">
          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-surface-2 text-muted">
            <Icon className="h-4.5 w-4.5" strokeWidth={1.8} />
          </span>
          <div className="min-w-0">
            <h3 className="truncate text-sm font-semibold text-fg">
              {question.label || "Untitled question"}
            </h3>
            <p className="text-xs text-muted">
              {question.total} {question.total === 1 ? "response" : "responses"}{" "}
              · {field.label}
            </p>
          </div>
        </div>

        {question.kind === "scale" && (
          <span className="flex shrink-0 items-center gap-1 rounded-lg bg-amber-50 px-2 py-1 text-xs font-semibold text-amber-600 dark:bg-amber-900/30 dark:text-amber-300">
            <Star className="h-3.5 w-3.5 fill-current" />
            {question.average}
          </span>
        )}
      </div>

      <div className="mt-4">
        {question.total === 0 && (
          <p className="text-sm italic text-muted">No answers yet.</p>
        )}

        {question.total > 0 && question.kind === "text" && (
          <ul className="space-y-2">
            {question.samples.map((sample, i) => (
              <li
                key={`${question.id}-${i}`}
                className="truncate rounded-lg bg-surface-2 px-3 py-2 text-sm text-muted"
              >
                “{sample}”
              </li>
            ))}
          </ul>
        )}

        {/* A donut says "parts of one whole". Checkbox answers overlap, so they
            stay bars — four slices summing to 200% would be a lie. */}
        {question.total > 0 &&
          question.kind !== "text" &&
          (question.kind === "choice" && question.type !== "multi_select" ? (
            <Donut breakdown={question.breakdown} total={question.total} />
          ) : (
            <HorizontalBars breakdown={question.breakdown} />
          ))}
      </div>
    </Card>
  );
}

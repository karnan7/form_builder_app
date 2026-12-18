/**
 * Recharts takes colours as values, not classes, so the theme comes in through
 * the same CSS variables the Tailwind tokens use — light and dark for free.
 */
export const AXIS = {
  tickLine: false,
  axisLine: false,
  tick: { fontSize: 11, fill: "var(--fg-muted)" },
} as const;

export const TOOLTIP = {
  contentStyle: {
    background: "var(--surface)",
    border: "1px solid var(--border)",
    borderRadius: 12,
    fontSize: 12,
    color: "var(--fg)",
  },
  labelStyle: { color: "var(--fg-muted)" },
} as const;

/**
 * Recharts colours each tooltip row by the mark's own fill and falls back to a
 * hard-coded black when that isn't a colour — which a gradient `url(#…)` never
 * is. Charts with gradient marks use this so the rows stay readable in dark mode.
 */
export const TOOLTIP_PLAIN = {
  ...TOOLTIP,
  itemStyle: { color: "var(--fg)" },
} as const;

/** Categorical colours, in the order slices and bars are drawn. */
const SERIES = [
  "var(--color-brand-600)",
  "var(--color-accent-gold)",
  "var(--color-accent-blue)",
  "var(--color-brand-400)",
  "var(--color-brand-800)",
];

/** Each colour ramps light to dark across the mark, rather than sitting flat. */
const from = (color: string) => `color-mix(in oklab, ${color} 68%, white)`;
const to = (color: string) => `color-mix(in oklab, ${color} 72%, black)`;

/** Wraps, so a question with nine options still gets a colour for each. */
export const seriesColor = (index: number) =>
  SERIES[index % SERIES.length] as string;

/** The same ramp as CSS, for legend dots and anything outside an SVG. */
export const seriesGradient = (index: number) => {
  const color = seriesColor(index);
  return `linear-gradient(135deg, ${from(color)}, ${to(color)})`;
};

/**
 * SVG gradient ids are document-global and every chart renders its own `<defs>`,
 * so each caller passes a `useId()` to namespace them.
 */
export const seriesFill = (uid: string, index: number) =>
  `url(#${uid}-series-${index % SERIES.length})`;

/** Returned as plain elements: recharts inspects its own children, so the
 *  caller keeps a literal `<defs>` in the chart rather than a component. */
export const seriesGradientDefs = (uid: string) =>
  SERIES.map((color, i) => (
    <linearGradient
      key={color}
      id={`${uid}-series-${i}`}
      x1="0"
      y1="0"
      x2="1"
      y2="0"
    >
      <stop offset="0%" stopColor={from(color)} />
      <stop offset="100%" stopColor={to(color)} />
    </linearGradient>
  ));

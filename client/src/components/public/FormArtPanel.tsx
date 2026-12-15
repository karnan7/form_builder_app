import type { ReactElement } from "react";
import type { ThemeArt } from "../../lib/themes";
import { hexToRgba, shade } from "../../lib/utils";

/**
 * Decorative tile grid for the public form's right pane: squares, circles,
 * half-discs and quarter-circle leaves, all drawn in a tonal ramp of the
 * form's accent. The theme's `art` variant shifts the shape mix so each theme
 * reads differently without introducing a second colour.
 */

/** Tile size in viewBox units. */
const U = 100;

type Shape = "leaf" | "half" | "circle" | "square" | "ring";

/**
 * Deterministic PRNG, so the pattern is stable across re-renders. `Math.random`
 * would reshuffle the tiles on every keystroke in the form beside it.
 */
function rng(seed: number) {
  let t = seed >>> 0;
  return () => {
    t = (t + 0x6d2b79f5) >>> 0;
    let x = Math.imul(t ^ (t >>> 15), t | 1);
    x ^= x + Math.imul(x ^ (x >>> 7), x | 61);
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
}

function seedFrom(text: string) {
  let seed = 0;
  for (const char of text) seed = (seed * 31 + char.charCodeAt(0)) >>> 0;
  return seed;
}

/** A 90° sector filling one corner of the cell. */
function leafPath(x: number, y: number, pivot: number) {
  switch (pivot) {
    case 0:
      return `M ${x} ${y} L ${x + U} ${y} A ${U} ${U} 0 0 1 ${x} ${y + U} Z`;
    case 1:
      return `M ${x + U} ${y} L ${x + U} ${y + U} A ${U} ${U} 0 0 1 ${x} ${y} Z`;
    case 2:
      return `M ${x + U} ${y + U} L ${x} ${y + U} A ${U} ${U} 0 0 1 ${x + U} ${y} Z`;
    default:
      return `M ${x} ${y + U} L ${x} ${y} A ${U} ${U} 0 0 1 ${x + U} ${y + U} Z`;
  }
}

/** A half-disc sitting on one edge, bulging into the cell. */
function halfPath(x: number, y: number, edge: number) {
  const r = U / 2;
  switch (edge) {
    case 0:
      return `M ${x} ${y + U} A ${r} ${r} 0 0 0 ${x + U} ${y + U} Z`;
    case 1:
      return `M ${x} ${y} A ${r} ${r} 0 0 1 ${x} ${y + U} Z`;
    case 2:
      return `M ${x} ${y} A ${r} ${r} 0 0 1 ${x + U} ${y} Z`;
    default:
      return `M ${x + U} ${y} A ${r} ${r} 0 0 0 ${x + U} ${y + U} Z`;
  }
}

type Variant = { seed: number; weights: Record<Shape, number> };

const VARIANTS: Record<ThemeArt, Variant> = {
  arcs: { seed: 11, weights: { leaf: 3, half: 4, circle: 3, square: 1, ring: 2 } },
  fans: { seed: 23, weights: { leaf: 6, half: 2, circle: 2, square: 1, ring: 1 } },
  grid: { seed: 31, weights: { leaf: 2, half: 2, circle: 2, square: 4, ring: 1 } },
  waves: { seed: 43, weights: { leaf: 3, half: 5, circle: 2, square: 1, ring: 1 } },
  scatter: {
    seed: 67,
    weights: { leaf: 3, half: 2, circle: 4, square: 1, ring: 2 },
  },
};

/** Weights expanded into a flat pool, so one uniform draw honours them. */
function buildPool(weights: Record<Shape, number>) {
  const pool: Shape[] = [];
  for (const [shape, count] of Object.entries(weights)) {
    for (let i = 0; i < count; i += 1) pool.push(shape as Shape);
  }
  return pool;
}

export type FormArtPanelProps = {
  accent?: string;
  variant?: ThemeArt;
  className?: string;
  cols?: number;
  rows?: number;
};

export function FormArtPanel({
  accent = "#0c8b7c",
  variant = "fans",
  className,
  cols = 4,
  rows = 7,
}: Readonly<FormArtPanelProps>) {
  const { seed, weights } = VARIANTS[variant];
  const random = rng(seedFrom(accent) ^ (seed * 2654435761));
  const pool = buildPool(weights);

  // A ramp of the one accent hue keeps it cohesive rather than garish.
  const tones = [
    hexToRgba(accent, 0.85),
    hexToRgba(accent, 0.55),
    hexToRgba(accent, 0.32),
    hexToRgba(shade(accent, -24), 0.7),
  ];

  const tiles: ReactElement[] = [];
  for (let row = 0; row < rows; row += 1) {
    for (let col = 0; col < cols; col += 1) {
      const x = col * U;
      const y = row * U;
      const shape = pool[Math.floor(random() * pool.length)];
      const fill = tones[Math.floor(random() * tones.length)];
      const rotation = Math.floor(random() * 4);
      const key = `${row}-${col}`;

      if (shape === "square") {
        tiles.push(
          <rect key={key} x={x} y={y} width={U} height={U} fill={fill} />,
        );
      } else if (shape === "circle") {
        tiles.push(
          <circle key={key} cx={x + U / 2} cy={y + U / 2} r={U / 2} fill={fill} />,
        );
      } else if (shape === "ring") {
        tiles.push(
          <circle
            key={key}
            cx={x + U / 2}
            cy={y + U / 2}
            r={U / 2 - 9}
            fill="none"
            stroke={fill}
            strokeWidth={18}
          />,
        );
      } else if (shape === "half") {
        tiles.push(<path key={key} d={halfPath(x, y, rotation)} fill={fill} />);
      } else {
        tiles.push(<path key={key} d={leafPath(x, y, rotation)} fill={fill} />);
      }
    }
  }

  return (
    <div className={className} style={{ backgroundColor: hexToRgba(accent, 0.05) }}>
      <svg
        className="h-full w-full"
        viewBox={`0 0 ${cols * U} ${rows * U}`}
        preserveAspectRatio="xMidYMid slice"
        aria-hidden="true"
      >
        {tiles}
      </svg>
    </div>
  );
}

import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function initials(name: string = "") {
  return name
    .split(" ")
    .map((p) => p[0])
    .filter(Boolean)
    .slice(0, 2)
    .join("")
    .toUpperCase();
}

/** Largest unit first, so the first one that fits is the one worth showing. */
const TIME_UNITS = [
  ["year", 31_536_000],
  ["month", 2_592_000],
  ["week", 604_800],
  ["day", 86_400],
  ["hour", 3_600],
  ["minute", 60],
] as const;

/** Human-friendly relative time, e.g. "3 hours ago". */
export function timeAgo(date: string | Date) {
  const seconds = Math.floor((Date.now() - new Date(date).getTime()) / 1000);

  for (const [name, secs] of TIME_UNITS) {
    const value = Math.floor(seconds / secs);
    if (value >= 1) return `${value} ${name}${value > 1 ? "s" : ""} ago`;
  }
  return "just now";
}

/** Format seconds as "1m 30s". */
export function formatDuration(seconds: number = 0) {
  if (!seconds) return "0s";
  const m = Math.floor(seconds / 60);
  const s = Math.round(seconds % 60);
  return m ? `${m}m ${s}s` : `${s}s`;
}

export function formatDate(date: string | Date) {
  return new Date(date).toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

const FALLBACK_RGB = [99, 102, 241] as const;

/**
 * "#0c8b7c" or "#abc" -> its 24-bit integer, or null when it isn't a hex
 * colour. The regex rather than a NaN check on the parse, because
 * `parseInt("0cZZZZ", 16)` stops at the first bad digit and returns 12 —
 * a silently wrong colour instead of a detectable failure.
 */
function hexToInt(hex: string) {
  let h = hex.replace("#", "");
  if (h.length === 3) h = [...h].map((c) => c + c).join("");
  if (!/^[0-9a-f]{6}$/i.test(h)) return null;
  return Number.parseInt(h, 16);
}

const channels = (num: number) =>
  [(num >> 16) & 255, (num >> 8) & 255, num & 255] as const;

/** Convert a #rrggbb (or #rgb) hex to an rgba() string. */
export function hexToRgba(hex: string, alpha: number = 1) {
  const num = hexToInt(hex);
  const [r, g, b] = num === null ? FALLBACK_RGB : channels(num);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

/** Lighten (positive) or darken (negative) a hex color by a percentage. */
export function shade(hex: string, percent: number = -15) {
  const num = hexToInt(hex);
  if (num === null) return hex;

  const amt = Math.round(2.55 * percent);
  const clamp = (v: number) => Math.max(0, Math.min(255, v + amt));
  const [r, g, b] = channels(num).map(clamp);

  return `#${((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1)}`;
}

/** Trigger a browser download for a text blob. */
export function downloadBlob(
  content: string,
  filename: string,
  type: string = "text/plain",
) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;

  // Firefox only fires the download for an anchor that is in the document,
  // and only revokes cleanly once the click has been dispatched.
  document.body.append(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

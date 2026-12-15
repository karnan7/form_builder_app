import type { FormTheme } from "../types/form";

/**
 * Public forms are always a light surface — the theme picks the accent and the
 * style of the decorative panel beside the questions. `settings.primaryColor`
 * overrides `accent` when set.
 */
/** Which generative pattern `FormArtPanel` draws. */
export type ThemeArt = "arcs" | "fans" | "grid" | "waves" | "scatter";

export type ThemeDef = {
  label: string;
  accent: string;
  art: ThemeArt;
  /** CSS gradient for the picker swatch. */
  preview: string;
};

export const FORM_THEMES: Record<FormTheme, ThemeDef> = {
  minimal: {
    label: "Minimal",
    accent: "#334155",
    art: "arcs",
    preview: "linear-gradient(135deg,#f8fafc,#e2e8f0)",
  },
  modern: {
    label: "Modern",
    accent: "#0c8b7c",
    art: "fans",
    preview: "linear-gradient(135deg,#ecfdf8,#cdeee6)",
  },
  corporate: {
    label: "Editorial",
    accent: "#1e3a8a",
    art: "grid",
    preview: "linear-gradient(135deg,#eef2fb,#d4def4)",
  },
  gradient: {
    label: "Vibrant",
    accent: "#7c3aed",
    art: "waves",
    preview: "linear-gradient(135deg,#f3edff,#dcd0fb)",
  },
  glassmorphism: {
    label: "Soft",
    accent: "#0891b2",
    art: "scatter",
    preview: "linear-gradient(135deg,#e8fbff,#c7eef7)",
  },
};

export const THEME_LIST = Object.entries(FORM_THEMES).map(([id, def]) => ({
  id: id as FormTheme,
  ...def,
}));

export function getTheme(id: FormTheme | undefined): ThemeDef {
  return (id && FORM_THEMES[id]) || FORM_THEMES.modern;
}

/** The colour a form actually renders with: an explicit override, else the theme's. */
export function resolveAccent(
  theme: FormTheme | undefined,
  primaryColor: string | undefined,
) {
  return primaryColor || getTheme(theme).accent;
}

/** Curated accent palette for the settings panel's colour picker. */
export const ACCENT_COLORS = [
  "#0c8b7c",
  "#0f766e",
  "#2563eb",
  "#4f46e5",
  "#7c3aed",
  "#db2777",
  "#e11d48",
  "#ea580c",
  "#d97706",
  "#059669",
  "#0891b2",
  "#334155",
];

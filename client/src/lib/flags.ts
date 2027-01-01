/**
 * Build-time feature flags, read from `import.meta.env` and therefore fixed
 * when the bundle is built — not switchable at runtime or per user.
 *
 * Two shapes, and the default is the difference. An opt-in flag reads
 * `=== "true"`, so it stays hidden until someone turns it on. A kill switch
 * reads `!== "false"`, so it ships on and an operator can pull it — used for
 * something already live, where an unset variable must not silently remove it.
 * Declare new variables in `env.d.ts` and document them in `.env.example`.
 */
export const FLAGS = {
  insights: import.meta.env.VITE_FEATURE_INSIGHTS === "true",
  ai: import.meta.env.VITE_FEATURE_AI !== "false",
} as const;

export type FeatureName = keyof typeof FLAGS;

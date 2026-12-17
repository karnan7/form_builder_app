/**
 * Build-time feature flags, read from `import.meta.env` and therefore fixed
 * when the bundle is built — not switchable at runtime or per user.
 *
 * Off is the default: an unset variable means the feature stays hidden, so a
 * production build ships without it unless someone opts in deliberately.
 * Declare new variables in `env.d.ts` and document them in `.env.example`.
 */
export const FLAGS = {
  insights: import.meta.env.VITE_FEATURE_INSIGHTS === "true",
} as const;

export type FeatureName = keyof typeof FLAGS;

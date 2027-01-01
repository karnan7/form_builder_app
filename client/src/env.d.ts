/// <reference types="vite/client" />

/** Merged into Vite's own `ImportMetaEnv`, so flag reads are typed, not `any`. */
interface ImportMetaEnv {
  /** "true" enables Insights; unset or anything else leaves it off. */
  readonly VITE_FEATURE_INSIGHTS?: string;
  /** "false" disables the AI features; unset or anything else leaves them on. */
  readonly VITE_FEATURE_AI?: string;
}

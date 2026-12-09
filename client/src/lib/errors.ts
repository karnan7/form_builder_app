import axios from "axios";
import type { ErrorBody } from "../types/api";

// ---------------------------------------------------------------------------
// Error codes
// ---------------------------------------------------------------------------

/** Codes the backend AppError can send. Keep in sync with the server. */
export const SERVER_ERROR_CODES = [
  "BAD_REQUEST",
  "UNAUTHORIZED",
  "FORBIDDEN",
  "NOT_FOUND",
  "CONFLICT",
  "VALIDATION_FAILED",
  "TOO_MANY_REQUESTS",
  "INTERNAL_ERROR",
  "SERVICE_UNAVAILABLE",
] as const;

/** Codes only the frontend produces (the request never got a proper API response). */
export const CLIENT_ERROR_CODES = [
  "NETWORK_ERROR",
  "TIMEOUT",
  "CANCELED",
  "INVALID_RESPONSE",
  "UNKNOWN_ERROR",
] as const;

export type ServerErrorCode = (typeof SERVER_ERROR_CODES)[number];
export type ClientErrorCode = (typeof CLIENT_ERROR_CODES)[number];
export type ErrorCode = ServerErrorCode | ClientErrorCode;

const KNOWN_CODES = new Set<string>([
  ...SERVER_ERROR_CODES,
  ...CLIENT_ERROR_CODES,
]);

function toErrorCode(code: string): ErrorCode {
  return KNOWN_CODES.has(code) ? (code as ErrorCode) : "UNKNOWN_ERROR";
}

// ---------------------------------------------------------------------------
// The one error type the UI ever sees
// ---------------------------------------------------------------------------

export class ApiClientError extends Error {
  readonly code: ErrorCode;
  readonly status?: number;
  readonly details?: unknown;
  /** Server stack trace, only present in development. */
  readonly serverStack?: string;

  constructor(
    code: ErrorCode,
    message: string,
    options: {
      status?: number;
      details?: unknown;
      serverStack?: string;
      cause?: unknown;
    } = {},
  ) {
    super(message, { cause: options.cause });
    this.name = "ApiClientError";
    this.code = code;
    this.status = options.status;
    this.details = options.details;
    this.serverStack = options.serverStack;
  }

  /** Build from the backend's `{ success: false, error }` body. */
  static fromBody(error: ErrorBody, status?: number, cause?: unknown) {
    return new ApiClientError(toErrorCode(error.code), error.message, {
      status,
      details: error.details,
      serverStack: error.stack,
      cause,
    });
  }

  is(...codes: ErrorCode[]): boolean {
    return codes.includes(this.code);
  }

  /** True for failures where retrying later might work. */
  get isRetryable(): boolean {
    return this.is(
      "NETWORK_ERROR",
      "TIMEOUT",
      "SERVICE_UNAVAILABLE",
      "TOO_MANY_REQUESTS",
    );
  }
}

export function isApiClientError(err: unknown): err is ApiClientError {
  return err instanceof ApiClientError;
}

// ---------------------------------------------------------------------------
// Normalization: anything thrown -> ApiClientError
// ---------------------------------------------------------------------------

function isErrorBody(
  value: unknown,
): value is { success: false; error: ErrorBody } {
  if (typeof value !== "object" || value === null) return false;
  const v = value as {
    success?: unknown;
    error?: { code?: unknown; message?: unknown };
  };
  return (
    v.success === false &&
    typeof v.error === "object" &&
    v.error !== null &&
    typeof v.error.code === "string" &&
    typeof v.error.message === "string"
  );
}

export function normalizeError(err: unknown): ApiClientError {
  if (err instanceof ApiClientError) return err;

  if (
    axios.isCancel(err) ||
    (err instanceof DOMException && err.name === "AbortError")
  ) {
    return new ApiClientError("CANCELED", "Request was canceled", {
      cause: err,
    });
  }

  if (axios.isAxiosError(err)) {
    const status = err.response?.status;
    const body: unknown = err.response?.data;

    // A proper AppError response from the backend
    if (isErrorBody(body)) {
      return ApiClientError.fromBody(body.error, status, err);
    }

    if (err.code === "ECONNABORTED" || err.code === "ETIMEDOUT") {
      return new ApiClientError(
        "TIMEOUT",
        "The request took too long. Please try again.",
        { cause: err },
      );
    }

    // No response at all: offline, DNS failure, CORS block, server down
    if (!err.response) {
      return new ApiClientError("NETWORK_ERROR", "Unable to reach the server.", {
        cause: err,
      });
    }

    // A response that isn't our JSON shape (proxy 502 page, HTML error, etc.)
    return new ApiClientError(
      status && status >= 500 ? "SERVICE_UNAVAILABLE" : "INVALID_RESPONSE",
      "Unexpected response from the server.",
      { status, cause: err },
    );
  }

  return new ApiClientError("UNKNOWN_ERROR", "Something went wrong.", {
    cause: err,
  });
}

// ---------------------------------------------------------------------------
// UI helpers
// ---------------------------------------------------------------------------

const FALLBACK_MESSAGES: Partial<Record<ErrorCode, string>> = {
  NETWORK_ERROR:
    "You appear to be offline. Check your connection and try again.",
  TIMEOUT: "The server is taking too long to respond. Please try again.",
  // No TOO_MANY_REQUESTS entry: 429 is a 4xx, so getErrorMessage returns the
  // server's message, which names the specific limit that was hit.
  SERVICE_UNAVAILABLE:
    "The service is temporarily unavailable. Please try again shortly.",
  INTERNAL_ERROR: "Something went wrong on our side. Please try again.",
  INVALID_RESPONSE: "Something went wrong. Please try again.",
  UNKNOWN_ERROR: "Something went wrong. Please try again.",
};

/**
 * A message that's safe to show users.
 * 4xx messages come from your AppError and are written for users, so they pass through.
 * 5xx and client-side failures get a friendly fallback.
 */
export function getErrorMessage(err: unknown): string {
  const e = normalizeError(err);
  const isClientFault =
    e.status !== undefined && e.status >= 400 && e.status < 500;
  if (isClientFault && e.message) return e.message;
  return FALLBACK_MESSAGES[e.code] ?? e.message ?? "Something went wrong.";
}

/**
 * Turns VALIDATION_FAILED details into `{ field: message }` for forms.
 * Handles the common shapes:
 *   - { email: "Invalid" } or { email: ["Invalid", "Too long"] }
 *   - Zod's flatten(): { fieldErrors: { email: ["Invalid"] } }
 *   - Zod issues array: [{ path: ["email"], message: "Invalid" }]
 */
export function getFieldErrors(err: unknown): Record<string, string> {
  const e = normalizeError(err);
  if (!e.is("VALIDATION_FAILED", "BAD_REQUEST")) return {};

  const details = e.details;
  if (Array.isArray(details)) return fieldErrorsFromIssues(details);
  if (details && typeof details === "object") return fieldErrorsFromMap(details);
  return {};
}

/**
 * The server validates `{ body, params, query }` as one object, so every key it
 * returns is scoped: `"body.email"`, not `"email"`. Form fields are registered
 * under the bare name, so the scope segment has to come off or `setError` would
 * silently match nothing.
 */
const REQUEST_SCOPES = new Set(["body", "params", "query"]);

/** `"body.email"` → `"email"`; the server's no-path marker `"_"` → `"_form"`. */
function stripScope(key: string): string {
  const bare = key.replace(/^(?:body|params|query)\./, "");
  return bare === "" || bare === "_" ? "_form" : bare;
}

/** Zod issue path (["body", "city"]) → "city"; anything unusable → "_form". */
function issuePathToKey(path: unknown): string {
  if (Array.isArray(path)) {
    const parts = REQUEST_SCOPES.has(String(path[0])) ? path.slice(1) : path;
    return parts.length ? parts.join(".") : "_form";
  }
  if (typeof path === "string" || typeof path === "number") {
    return stripScope(String(path));
  }
  return "_form";
}

/** [{ path, message }] → { key: message }, keeping the first message per field. */
function fieldErrorsFromIssues(issues: unknown[]): Record<string, string> {
  const result: Record<string, string> = {};
  for (const issue of issues) {
    if (!issue || typeof issue !== "object" || !("message" in issue)) continue;
    const key = issuePathToKey((issue as { path?: unknown }).path);
    result[key] ??= String((issue as { message: unknown }).message);
  }
  return result;
}

/** { field: "msg" | ["msg", ...] } or Zod flatten()'s { fieldErrors: {...} } → { field: msg }. */
function fieldErrorsFromMap(details: object): Record<string, string> {
  const fieldErrors = (details as { fieldErrors?: unknown }).fieldErrors;
  const source = (
    fieldErrors && typeof fieldErrors === "object" ? fieldErrors : details
  ) as Record<string, unknown>;

  const result: Record<string, string> = {};
  for (const [key, value] of Object.entries(source)) {
    const first = Array.isArray(value) ? value[0] : value;
    if (typeof first === "string") result[stripScope(key)] ??= first;
  }
  return result;
}

/** Log with useful context in development; hook your error tracker in here for production. */
export function reportError(err: unknown, context?: string): void {
  const e = normalizeError(err);
  if (e.is("CANCELED")) return;

  if (import.meta.env.DEV) {
    const tag = context ? `api:${context}` : "api";
    console.error(
      `[${tag}] ${e.code} (${e.status ?? "-"}): ${e.message}`,
      {
        details: e.details,
        serverStack: e.serverStack,
        cause: e.cause,
      },
    );
    return;
  }

  // Only report unexpected failures, not user mistakes like 400/404/409/422.
  if (!e.status || e.status >= 500) {
    // e.g. Sentry.captureException(e, { tags: { code: e.code }, extra: { context } });
  }
}

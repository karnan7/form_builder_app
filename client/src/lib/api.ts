import axios, {
  type AxiosRequestConfig,
  type InternalAxiosRequestConfig,
} from "axios";
import type { AuthResponse } from "../types/auth";
import type { ApiResponse, SuccessBody } from "../types/api";
import { ApiClientError, normalizeError } from "./errors";

// ---------------------------------------------------------------------------
// Per-request options used by the refresh logic below.
// ---------------------------------------------------------------------------
// [Note] - This is module augmentation - This code reopens Axios’s types and adds those two fields:
declare module "axios" {
  interface AxiosRequestConfig {
    /** Don't attempt a token refresh if this request returns 401. */
    skipAuthRefresh?: boolean;
  }
}

/** Internal only: kept out of the public config type. */
type RetryableConfig = InternalAxiosRequestConfig & { _retry?: boolean };

// ---------------------------------------------------------------------------
// Configuration
// ---------------------------------------------------------------------------
const BASE_URL: string =
  import.meta.env.VITE_API_URL ?? "http://localhost:5000/api";
const TIMEOUT_MS = 15_000;

/** A 401 from these means bad credentials or a dead session, never "refresh and retry". */
const NO_REFRESH_PATHS = [
  "/auth/login",
  "/auth/register",
  "/auth/refresh",
  "/auth/logout",
];

function isNoRefreshPath(url?: string): boolean {
  return !!url && NO_REFRESH_PATHS.some((path) => url.includes(path));
}

// ---------------------------------------------------------------------------
// Axios instances
// ---------------------------------------------------------------------------
// No default Content-Type: Axios sets JSON for plain objects and multipart for FormData.
// Forcing application/json makes Axios 1.x serialize FormData to JSON and break uploads.
export const axiosInstance = axios.create({
  baseURL: BASE_URL,
  withCredentials: true, // send the httpOnly refresh-token cookie
  timeout: TIMEOUT_MS,
});

// Bare instance for refresh, so it never passes through the 401 interceptor.
const refreshClient = axios.create({
  baseURL: BASE_URL,
  withCredentials: true,
  timeout: TIMEOUT_MS,
});

// ---------------------------------------------------------------------------
// Access token (memory only, never localStorage)
// ---------------------------------------------------------------------------
let accessToken: string | null = null;

export function getAccessToken(): string | null {
  return accessToken;
}

export function setAccessToken(token: string | null): void {
  accessToken = token;
  if (token) authFailureNotified = false; // new session, allow future notifications
}

// ---------------------------------------------------------------------------
// Session-expired notification (fires once, not once per failed request)
// ---------------------------------------------------------------------------
let onAuthFailure: (() => void) | null = null;
let authFailureNotified = false;

export function setOnAuthFailure(callback: (() => void) | null): void {
  onAuthFailure = callback;
}

function handleAuthFailure(): void {
  accessToken = null;
  if (authFailureNotified) return;
  authFailureNotified = true;
  onAuthFailure?.();
}

// ---------------------------------------------------------------------------
// Refresh: if several requests 401 at once, they all share ONE refresh call
// ---------------------------------------------------------------------------
let refreshPromise: Promise<AuthResponse> | null = null;

export function refreshSession(): Promise<AuthResponse> {
  refreshPromise ??= refreshClient
    .post<ApiResponse<AuthResponse>>("/auth/refresh")
    .then(({ data: body, status }) => {
      if (!body?.success) {
        throw body?.error
          ? ApiClientError.fromBody(body.error, status)
          : new ApiClientError("INVALID_RESPONSE", "Invalid refresh response", {
              status,
            });
      }
      setAccessToken(body.data.accessToken);
      return body.data;
    })
    .catch((err: unknown) => {
      throw normalizeError(err);
    })
    .finally(() => {
      refreshPromise = null;
    });

  return refreshPromise;
}

// ---------------------------------------------------------------------------
// Request interceptor: attach access token to every request
// ---------------------------------------------------------------------------
axiosInstance.interceptors.request.use((config) => {
  if (accessToken) {
    config.headers.Authorization = `Bearer ${accessToken}`;
  }
  return config;
});

// ---------------------------------------------------------------------------
// Response interceptor: refresh on 401, normalize everything else
// ---------------------------------------------------------------------------
function tokenFromHeader(value: unknown): string | null {
  return typeof value === "string" && value.startsWith("Bearer ")
    ? value.slice(7)
    : null;
}

// On 401: refresh once, then replay the original request with the new token.
axiosInstance.interceptors.response.use(
  (response) => response, // keep AxiosResponse so the types stay honest; unwrap in request()

  async (error: unknown) => {
    if (!axios.isAxiosError(error)) throw normalizeError(error);

    const original = error.config as RetryableConfig | undefined;

    const canRefresh =
      error.response?.status === 401 &&
      !!original &&
      !original._retry &&
      !original.skipAuthRefresh &&
      !isNoRefreshPath(original.url);

    if (!canRefresh) throw normalizeError(error);

    original._retry = true; // 🔄 Mark this request as already retried once.

    // Another request already refreshed while this one was in flight: just replay.
    const sentToken = tokenFromHeader(original.headers.Authorization);
    if (accessToken && sentToken !== accessToken) {
      return axiosInstance(original);
    }

    try {
      await refreshSession(); // 🔑 Attempt to refresh the session.
    } catch (refreshError) {
      const err = normalizeError(refreshError);
      // Only end the session if the server rejected the refresh.
      // Network errors and timeouts shouldn't log the user out.
      if (err.status === 401 || err.status === 403) {
        handleAuthFailure();
      }
      throw err;
    }
    // Outside the try: a failure of the replayed request is not a refresh failure.
    return axiosInstance(original);
  },
);

// ---------------------------------------------------------------------------
// Typed request helpers: unwrap SuccessBody<T>
// ---------------------------------------------------------------------------
function isApiResponse(value: unknown): value is ApiResponse<unknown> {
  return (
    typeof value === "object" &&
    value !== null &&
    typeof (value as { success?: unknown }).success === "boolean"
  );
}

async function request<T>(config: AxiosRequestConfig): Promise<SuccessBody<T>> {
  const response = await axiosInstance.request<ApiResponse<T>>(config);
  const { data: body, status } = response;

  if (status === 204) {
    return { success: true, data: undefined as T };
  }

  if (!isApiResponse(body)) {
    throw new ApiClientError(
      "INVALID_RESPONSE",
      "Unexpected response from the server.",
      { status },
    );
  }

  // Guards against a 2xx that still says success: false
  if (!body.success) {
    throw ApiClientError.fromBody(body.error, status);
  }

  return body as SuccessBody<T>;
}

export const api = {
  get: <T>(url: string, config?: AxiosRequestConfig) =>
    request<T>({ ...config, method: "GET", url }).then((b) => b.data),

  post: <T, B = unknown>(url: string, data?: B, config?: AxiosRequestConfig) =>
    request<T>({ ...config, method: "POST", url, data }).then((b) => b.data),

  put: <T, B = unknown>(url: string, data?: B, config?: AxiosRequestConfig) =>
    request<T>({ ...config, method: "PUT", url, data }).then((b) => b.data),

  patch: <T, B = unknown>(url: string, data?: B, config?: AxiosRequestConfig) =>
    request<T>({ ...config, method: "PATCH", url, data }).then((b) => b.data),

  delete: <T = void>(url: string, config?: AxiosRequestConfig) =>
    request<T>({ ...config, method: "DELETE", url }).then((b) => b.data),

  /** Full SuccessBody, for when you need `message` or `meta` (pagination, etc.). */
  raw: request,
};

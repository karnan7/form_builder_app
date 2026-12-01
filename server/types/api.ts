export type SuccessBody<T> = {
  success: true;
  data: T;
  message?: string;
  meta?: Record<string, unknown>;
};

export type ErrorBody = {
  code: string;
  message: string;
  details?: unknown;
  /** Development only — stripped in production by errorHandler. */
  stack?: string;
};

export type ApiError = {
  success: false;
  error: ErrorBody;
};

// `success` is the discriminant: narrowing on it gives you `data` or `error`.
export type ApiResponse<T> = SuccessBody<T> | ApiError;

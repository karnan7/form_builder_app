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
  /** Only present when the server runs in development. */
  stack?: string;
};

export type ApiError = {
  success: false;
  error: ErrorBody;
};

// `success` is the discriminant: narrowing on it gives you `data` or `error`.
export type ApiResponse<T> = SuccessBody<T> | ApiError;

// Shape of `meta` on list endpoints built by the server's `paginated()` helper.
export type PageMeta = {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  hasPrev: boolean;
  hasNext: boolean;
};

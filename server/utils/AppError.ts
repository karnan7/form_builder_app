export class AppError extends Error {
  // Field declarations
  readonly statusCode: number;
  readonly code: string;
  readonly details?: unknown;
  readonly isOperational = true;

  // Constructor parameters
  constructor(
    message: string,
    statusCode: number = 500,
    code: string = "INTERNAL_ERROR",
    details?: unknown,
  ) {
    super(message);

    // The assignment
    this.name = "AppError";
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;

    Error.captureStackTrace(this, AppError);
  }

  static badRequest(message = "Bad Request", details?: unknown) {
    return new AppError(message, 400, "BAD_REQUEST", details);
  }
  static unauthorized(message = "Unauthorized", details?: unknown) {
    return new AppError(message, 401, "UNAUTHORIZED", details);
  }
  static forbidden(message = "Forbidden", details?: unknown) {
    return new AppError(message, 403, "FORBIDDEN", details);
  }
  static notFound(message = "Resource not found", details?: unknown) {
    return new AppError(message, 404, "NOT_FOUND", details);
  }
  static conflict(message = "Conflict", details?: unknown) {
    return new AppError(message, 409, "CONFLICT", details);
  }
  static validation(message = "Validation failed", details?: unknown) {
    return new AppError(message, 422, "VALIDATION_FAILED", details);
  }
  static tooManyRequests(message = "Too many requests", details?: unknown) {
    return new AppError(message, 429, "TOO_MANY_REQUESTS", details);
  }
  static internal(message = "Something went wrong", details?: unknown) {
    return new AppError(message, 500, "INTERNAL_ERROR", details);
  }
  static badGateway(message = "Upstream request failed", details?: unknown) {
    return new AppError(message, 502, "BAD_GATEWAY", details);
  }
  static serviceUnavailable(
    message = "Service temporarily unavailable",
    details?: unknown,
  ) {
    return new AppError(message, 503, "SERVICE_UNAVAILABLE", details);
  }
}

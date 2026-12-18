import type { NextFunction, Request, Response } from "express";
import { isDev } from "../config/env.ts";
import { AppError } from "../utils/AppError.ts";
import type { ApiError } from "../types/api.ts";

type PgError = Error & {
  code: string;
  constraint?: string;
  column?: string;
  detail?: string;
};

type BodyParserError = Error & { type: string };

const hasProp = <K extends string>(
  value: unknown,
  key: K,
): value is Record<K, unknown> =>
  typeof value === "object" && value !== null && key in value;

const isPgError = (err: unknown): err is PgError =>
  err instanceof Error && hasProp(err, "code") && typeof err.code === "string";

const isBodyParserError = (err: unknown): err is BodyParserError =>
  err instanceof Error && hasProp(err, "type") && typeof err.type === "string";

// Friendly messages for constraints defined in db/migrations/
const CONSTRAINT_MESSAGES: Record<string, string> = {
  uniq_users_email: "Email already registered",
  forms_slug_key: "That form link is already taken",
};

const fromPgError = (err: PgError): AppError | null => {
  switch (err.code) {
    case "23505": // unique_violation
      return AppError.conflict(
        (err.constraint && CONSTRAINT_MESSAGES[err.constraint]) ??
          "That value is already taken",
      );

    case "23503": // foreign_key_violation
      return AppError.notFound("Referenced record does not exist");

    case "23502": // not_null_violation
      return AppError.badRequest(
        err.column
          ? `Missing required field: ${err.column}`
          : "Missing required field",
      );

    case "23514": // check_violation
      return AppError.badRequest("Value is not allowed");

    case "22P02": // invalid_text_representation — e.g. a malformed uuid
      return AppError.badRequest("Invalid value format");

    case "22001": // string_data_right_truncation
      return AppError.badRequest("Value is too long");

    case "57014": // query_canceled (statement timeout)
    case "08001": // unable to connect
    case "08006": // connection failure
    case "ECONNREFUSED":
      return AppError.serviceUnavailable("Database unavailable");

    default:
      return null;
  }
};

const normalize = (err: unknown): AppError => {
  if (err instanceof AppError) return err;

  if (isPgError(err)) {
    const mapped = fromPgError(err);
    if (mapped) return mapped;
  }

  if (err instanceof Error) {
    if (err.name === "TokenExpiredError")
      return AppError.unauthorized("Session expired, please sign in again");

    if (err.name === "JsonWebTokenError")
      return AppError.unauthorized("Invalid authentication token");
  }

  if (isBodyParserError(err)) {
    if (err.type === "entity.parse.failed")
      return AppError.badRequest("Request body is not valid JSON");

    if (err.type === "entity.too.large")
      return new AppError(
        "Request body is too large",
        413,
        "PAYLOAD_TOO_LARGE",
      );
  }

  return AppError.internal();
};

// Mounted after all routes: turns an unmatched URL into an AppError
export const notFound = (req: Request, _res: Response, next: NextFunction) => {
  next(AppError.notFound(`Route ${req.method} ${req.originalUrl} not found`));
};

export const errorHandler = (
  err: unknown,
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  // Response already started — Express's default handler must close it out
  if (res.headersSent) return next(err);

  const appError = normalize(err);
  const isBug = !(err instanceof AppError) || appError.statusCode >= 500;

  if (isBug) {
    console.error(`[error] ${req.method} ${req.originalUrl}`, err);
  } else if (isDev) {
    console.warn(
      `[error] ${req.method} ${req.originalUrl} -> ${appError.statusCode} ${appError.code}`,
    );
  }

  res.status(appError.statusCode).json({
    success: false,
    error: {
      code: appError.code,
      message: appError.message,
      ...(appError.details !== undefined && { details: appError.details }),
      ...(isDev && { stack: appError.stack }),
    },
  } satisfies ApiError);
};

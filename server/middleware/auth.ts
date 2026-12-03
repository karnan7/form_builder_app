import type { NextFunction, Request, Response } from "express";
import { AppError } from "../utils/AppError.ts";
import { verifyToken } from "../utils/jwt.ts";
import type { AuthPayload } from "../types/auth.ts";

const BEARER = /^Bearer\s+(\S+)$/i;

export const requireAuth = (
  req: Request,
  _res: Response,
  next: NextFunction,
) => {
  const match = BEARER.exec(req.get("authorization") ?? "");
  if (!match) return next(AppError.unauthorized("Authentication Required!!"));

  try {
    req.user = verifyToken(match[1].trim());
    next();
  } catch (error) {
    // Any verify failure (expired, bad signature, malformed) means the client
    // isn't authenticated, so it becomes a 401. The cause goes in `details`.
    next(AppError.unauthorized("Invalid or expired token", error));
  }
};

/**
 * Reads the caller off a request that has already passed `requireAuth`.
 *
 * `req.user` is optional in the type system because public routes legitimately
 * have none. This narrows it once, here, instead of spreading `req.user!`
 * through every authenticated controller.
 *
 * The throw is a 500, not a 401: reaching it means the route forgot to mount
 * `requireAuth`, which is a wiring bug, not a failed authentication.
 */
export const getUser = (req: Request): AuthPayload => {
  if (!req.user) {
    throw AppError.internal(
      `getUser() called without requireAuth on ${req.method} ${req.originalUrl}`,
    );
  }
  return req.user;
};

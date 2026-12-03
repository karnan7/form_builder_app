import jwt from "jsonwebtoken";
import { env } from "../config/env.ts";
import type { AuthPayload } from "../types/auth.ts";

/**
 * Signs an access token.
 *
 * Minutes, not days: this token is unrevocable by design — `requireAuth`
 * verifies the signature and never queries the database, which is the entire
 * reason it is cheap. A short life is what makes that acceptable, and the
 * refresh token in the sessions table is what carries revocability instead.
 */
export const signToken = (payload: AuthPayload) =>
  jwt.sign(payload, env.jwtSecret, {
    expiresIn: env.accessTokenMinutes * 60,
  });

export const verifyToken = (token: string) =>
  jwt.verify(token, env.jwtSecret) as AuthPayload;

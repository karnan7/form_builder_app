import { createHash, randomBytes, timingSafeEqual } from "node:crypto";

const TOKEN_BYTES = 32;

export const randomToken = () => randomBytes(TOKEN_BYTES).toString("base64url");

export const hashToken = (token: string) =>
  createHash("sha256").update(token).digest("hex");

export const tokenHashesMatch = (a: string, b: string) => {
  const left = Buffer.from(a, "hex");
  const right = Buffer.from(b, "hex");

  // timingSafeEqual throws on a length mismatch, which would itself be a
  // signal; unequal lengths already mean unequal, so answer directly.
  return left.length === right.length && timingSafeEqual(left, right);
};

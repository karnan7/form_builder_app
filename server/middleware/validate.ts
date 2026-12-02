import type { RequestHandler } from "express";
import { z, type ZodType } from "zod";
import { AppError } from "../utils/AppError.ts";

type Schemas = {
  body?: ZodType;
  params?: ZodType;
  query?: ZodType;
};

export const validate = (schemas: Schemas): RequestHandler => {
  const shape = z.object({
    ...(schemas.body && { body: schemas.body }),
    ...(schemas.params && { params: schemas.params }),
    ...(schemas.query && { query: schemas.query }),
  });

  return (req, _res, next) => {
    const result = shape.safeParse({
      ...(schemas.body && { body: req.body }),
      ...(schemas.params && { params: req.params }),
      ...(schemas.query && { query: req.query }),
    });

    if (!result.success) {
      const details = result.error.issues.reduce<Record<string, string[]>>(
        (acc, issue) => {
          const key = issue.path.join(".") || "_";
          acc[key] ??= [];
          acc[key].push(issue.message);
          return acc;
        },
        {},
      );
      return next(AppError.validation("Invalid request", details));
    }
    req.validated = result.data;
    next();
  };
};

/* 
safeParse never throws. It returns either:
{ success: true, data: {...} } with the cleaned data, or
{ success: false, error: ZodError } with a list of problems.

Result.error.issues = [
  { path: ["body", "email"],    message: "Invalid email address" },
  { path: ["body", "password"], message: "Too small: expected string to have >=8 characters" },
  { path: ["body", "password"], message: "Must contain a number" },
]

to

acc = {
  "body.email": ["Invalid email address"],
  "body.password": [
    "Too small: expected string to have >=8 characters",
    "Must contain a number"
  ]
}
*/

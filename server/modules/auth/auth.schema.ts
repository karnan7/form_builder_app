import { z } from "zod";

// The unique index in db/schema.ts is on lower(email), so an email must already
// be normalized by the time it reaches the repository.
// The format check is piped last on purpose: z.email().trim() would test the
// raw, untrimmed string against the email pattern and reject it.
const email = z.string().trim().toLowerCase().pipe(z.email());

// bcrypt hashes only the first 72 bytes and silently truncates the rest, so
// allowing more would be a password the user cannot actually rely on.
const password = z.string().min(8).max(72);

export const registerBody = z.object({
  name: z.string().trim().min(1).max(80),
  email,
  password,
});

// Login deliberately skips the strength rules: re-applying them would reject
// valid existing passwords and advertise the policy to anyone probing this
// endpoint. Authentication decides the outcome, not validation.
export const loginBody = z.object({
  email,
  password: z.string().min(1),
});

export type RegisterBody = z.infer<typeof registerBody>;
export type LoginBody = z.infer<typeof loginBody>;

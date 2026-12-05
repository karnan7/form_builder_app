import { env, isProd } from "../config/env.ts";

/**
 * Outbound email, as a seam rather than an implementation.
 *
 * There is no transport wired up yet, so in development the link is written to
 * the console — enough to click through the whole reset flow — and in
 * production this refuses rather than pretending to have sent something.
 *
 * Swapping in a real provider means replacing the body of `deliver` below and
 * nothing else.
 */

type Email = {
  to: string;
  subject: string;
  text: string;
};

const deliver = async ({ to, subject, text }: Email): Promise<void> => {
  if (isProd) {
    throw new Error(
      "No email transport configured — set one up before enabling password reset in production",
    );
  }

  console.log(
    `\n[mailer] to: ${to}\n[mailer] subject: ${subject}\n${text}\n`,
  );
};

export const sendPasswordResetEmail = async (input: {
  to: string;
  name: string;
  token: string;
}): Promise<void> => {
  // The token travels in the query string, which is why randomToken() is
  // base64url — no escaping needed, and nothing to get mangled by a mail
  // client rewriting the link.
  const link = `${env.appUrl}/reset-password?token=${input.token}`;

  await deliver({
    to: input.to,
    subject: "Reset your FormNest password",
    text: [
      `Hi ${input.name},`,
      ``,
      `Use the link below to choose a new password. It expires in ${env.resetTokenMinutes} minutes and works once.`,
      ``,
      link,
      ``,
      `If you did not ask for this, you can ignore this email — your password has not changed.`,
    ].join("\n"),
  });
};

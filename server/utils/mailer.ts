import { env, isProd } from "../config/env.ts";

const RESEND_ENDPOINT = "https://api.resend.com/emails";
const SEND_TIMEOUT_MS = 10_000;

type Email = {
  to: string;
  subject: string;
  text: string;
};

const deliver = async ({ to, subject, text }: Email): Promise<void> => {
  if (!env.resend.apiKey) {
    if (isProd) {
      throw new Error(
        "No email transport configured — set RESEND_API_KEY before enabling password reset in production",
      );
    }

    console.log(
      `\n[mailer] to: ${to}\n[mailer] subject: ${subject}\n${text}\n`,
    );
    return;
  }

  // Bounded, because this sits in the request path: an unresponsive provider
  // would otherwise hold the connection until the client gives up.
  const response = await fetch(RESEND_ENDPOINT, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${env.resend.apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ from: env.resend.from, to, subject, text }),
    signal: AbortSignal.timeout(SEND_TIMEOUT_MS),
  });

  if (!response.ok) {
    // Read as text: an error body is usually JSON but a gateway failure is not,
    // and a parse error here would hide the status that explains it.
    const body = await response.text().catch(() => "");
    throw new Error(`[mailer] resend returned ${response.status}: ${body}`);
  }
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

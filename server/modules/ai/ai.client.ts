import { env } from "../../config/env.ts";
import { AppError } from "../../utils/AppError.ts";

const API_ROOT = "https://generativelanguage.googleapis.com/v1beta/models";

// Longer than the mailer's 10s: generation routinely takes 10-20 seconds, and
// a timeout here is a failed feature rather than a delayed email.
const GENERATE_TIMEOUT_MS = 30_000;

/** Gemini's OPENAPI subset — not JSON Schema, and not zod. */
type ResponseSchema = Record<string, unknown>;

type GenerateInput = {
  system: string;
  prompt: string;
  schema: ResponseSchema;
};

/**
 * One structured-JSON call. Returns whatever the model sent, already
 * JSON.parse'd but not yet validated — the caller owns the shape.
 *
 * Provider details stop here: the service above only knows "JSON in, JSON out".
 */
export const generateJson = async ({
  system,
  prompt,
  schema,
}: GenerateInput): Promise<unknown> => {
  if (!env.gemini.apiKey) {
    throw AppError.serviceUnavailable(
      "AI form generation is not configured on this server",
    );
  }

  let response: Response;
  try {
    response = await fetch(
      `${API_ROOT}/${env.gemini.model}:generateContent`,
      {
        method: "POST",
        headers: {
          "x-goog-api-key": env.gemini.apiKey,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: system }] },
          contents: [{ role: "user", parts: [{ text: prompt }] }],
          generationConfig: {
            responseMimeType: "application/json",
            responseSchema: schema,
            // Low, not zero: this is a structural task, and the variety worth
            // having is in the wording, not in whether the JSON parses.
            temperature: 0.4,
          },
        }),
        signal: AbortSignal.timeout(GENERATE_TIMEOUT_MS),
      },
    );
  } catch (error) {
    // A timeout or a DNS failure never reached the provider, so there is no
    // status to report — 502 either way, but the cause is worth keeping.
    throw AppError.badGateway("The AI provider did not respond", error);
  }

  if (!response.ok) {
    const body = await response.text().catch(() => "");
    throw AppError.badGateway(
      `AI provider returned ${response.status}`,
      body.slice(0, 500),
    );
  }

  const payload = (await response.json().catch(() => null)) as {
    candidates?: { content?: { parts?: { text?: string }[] } }[];
  } | null;

  const text = payload?.candidates?.[0]?.content?.parts?.[0]?.text;

  // Empty despite a 200: a safety block or a MAX_TOKENS cut-off both land here,
  // and both leave nothing to parse.
  if (!text) {
    throw AppError.badGateway("The AI provider returned an empty response");
  }

  try {
    return JSON.parse(text);
  } catch (error) {
    // responseMimeType makes this close to impossible, but a truncated reply is
    // still syntactically broken JSON rather than a schema violation.
    throw AppError.badGateway("The AI provider returned malformed JSON", error);
  }
};

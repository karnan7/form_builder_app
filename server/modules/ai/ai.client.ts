import { env } from "../../config/env.ts";
import { AppError } from "../../utils/AppError.ts";

const API_ROOT = "https://generativelanguage.googleapis.com/v1beta/models";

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
    response = await fetch(`${API_ROOT}/${env.gemini.model}:generateContent`, {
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
    });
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
    candidates?: {
      finishReason?: string;
      content?: { parts?: { text?: string }[] };
    }[];
  } | null;

  const candidate = payload?.candidates?.[0];
  const text = candidate?.content?.parts?.[0]?.text;

  // Why this is carried into both failures below: it is the only thing that
  // distinguishes a safety block from a cut-off, and the two look identical
  // from here. The error handler logs `details` on any 5xx.
  const finishReason = candidate?.finishReason;

  // A block drops the parts entirely. A cut-off does not land here — it returns
  // the text produced so far, which fails at JSON.parse instead.
  if (!text) {
    throw AppError.badGateway(
      "The AI provider returned an empty response",
      finishReason,
    );
  }

  try {
    return JSON.parse(text);
  } catch {
    // responseMimeType guarantees well-formed JSON only when the model is
    // allowed to finish, so truncation is the likely cause of a parse failure.
    throw AppError.badGateway(
      finishReason === "MAX_TOKENS"
        ? "The AI reply was cut off before it was complete"
        : "The AI provider returned malformed JSON",
      finishReason,
    );
  }
};

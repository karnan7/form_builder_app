import axios from "axios";
import type { ApiError } from "../types/api";

/** Turns any thrown value into a message you can show in a toast. */
export function getErrorMessage(
  error: unknown,
  fallback = "Something went wrong",
): string {
  // Partial<>: a gateway or proxy can fail before our handler runs, so the
  // body is not guaranteed to match the contract.
  if (axios.isAxiosError<Partial<ApiError>>(error)) {
    if (error.code === "ECONNABORTED")
      return "The request timed out. Please try again.";
    if (!error.response)
      return "Can't reach the server. Check your connection.";
    return error.response.data?.error?.message ?? fallback;
  }
  if (error instanceof Error) return error.message;
  if (typeof error === "string") return error;
  return fallback;
}

import * as authRepository from "./auth.repository.ts";
import { env } from "../../config/env.ts";

const MS_PER_MINUTE = 60 * 1000;

/**
 * Deletes rows that no decision can depend on any more.
 *
 * Both tables grow one row per login and per reset request and nothing removes
 * them otherwise. Neither delete can affect a live session: expiry is the
 * cutoff, and a session past `expires_at` is already refused by
 * `rotateSession`. Revoked-but-unexpired rows are deliberately left alone —
 * they are what lets a stolen token read as reuse rather than as an unknown
 * token, so they have to outlive their revocation.
 */
const sweep = async () => {
  const [sessions, resets] = await Promise.all([
    authRepository.deleteExpiredSessions(),
    authRepository.deleteExpiredPasswordResets(),
  ]);

  // Silent when there was nothing to do, which is most passes — an hourly log
  // line saying "0" is noise that trains you to ignore the ones that matter.
  if (sessions > 0 || resets > 0) {
    console.log(
      `[sweeper] removed ${sessions} expired session(s), ${resets} expired reset(s)`,
    );
  }
};

/**
 * Starts the sweep loop and returns a function that stops it.
 *
 * Runs once at startup so a long-lived process is not the only thing that ever
 * cleans up, then on the configured interval.
 */
export const startAuthSweeper = (): (() => void) => {
  const run = () => {
    // Caught here rather than left to float. index.ts treats an unhandled
    // rejection as fatal and shuts the server down, so one failed DELETE — a
    // network blip, a database failover — would otherwise take the whole
    // process with it. A missed sweep costs nothing; the next pass covers it.
    void sweep().catch((error) => {
      console.error("[sweeper] pass failed:", error);
    });
  };

  run();

  const timer = setInterval(run, env.sweepIntervalMinutes * MS_PER_MINUTE);

  // Without this the timer alone keeps the event loop alive, so the process
  // would refuse to exit for up to an hour after the server closes.
  timer.unref();

  return () => clearInterval(timer);
};

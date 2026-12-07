import app from "./app.ts";
import { env } from "./config/env.ts";
import { connectDB, disconnectDB } from "./config/db.ts";
import { startAuthSweeper } from "./modules/auth/auth.jobs.ts";

const SHUTDOWN_TIMEOUT_MS = 10_000;

try {
  await connectDB();
} catch (err) {
  console.error("[server] database connection failed:", err);
  process.exit(1);
}

// After connectDB, so the first pass has a pool to use.
const stopAuthSweeper = startAuthSweeper();

const server = app.listen(env.port, () => {
  console.log(`[server] listening on ${env.port} (${env.nodeEnv})`);
});

server.on("error", (err: NodeJS.ErrnoException) => {
  if (err.code === "EADDRINUSE") {
    console.error(`[server] port ${env.port} is already in use`);
  } else {
    console.error("[server] failed to start:", err);
  }
  process.exit(1);
});

let shuttingDown = false;

const shutdown = async (signal: string) => {
  if (shuttingDown) return;
  shuttingDown = true;

  console.log(`[server] ${signal} received, shutting down`);

  // Escape hatch if a connection refuses to close
  const force = setTimeout(() => {
    console.error("[server] forced exit after timeout");
    process.exit(1);
  }, SHUTDOWN_TIMEOUT_MS);
  force.unref();

  // Before disconnectDB, so a sweep cannot start against a closing pool
  stopAuthSweeper();

  // Stop accepting new requests, let in-flight ones finish
  server.close();
  server.closeIdleConnections();

  try {
    await disconnectDB();
    clearTimeout(force);
    process.exit(0);
  } catch (err) {
    console.error("[server] error during shutdown:", err);
    process.exit(1);
  }
};

process.on("SIGTERM", () => void shutdown("SIGTERM"));
process.on("SIGINT", () => void shutdown("SIGINT"));

process.on("unhandledRejection", (reason) => {
  console.error("[fatal] unhandled rejection:", reason);
  void shutdown("unhandledRejection");
});

// Process state is unknown after this — exit immediately, let the platform restart
process.on("uncaughtException", (err) => {
  console.error("[fatal] uncaught exception:", err);
  process.exit(1);
});

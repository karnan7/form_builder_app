import { createHash } from "node:crypto";
import { readdir, readFile } from "node:fs/promises";
import type { PoolClient } from "pg";
import { disconnectDB, pool } from "../config/db.ts";

if (import.meta.main === undefined) {
  console.error(`Node ${process.version} is too old; need Node 24+`);
  process.exit(1);
}

const MIGRATIONS_DIR = new URL("./migrations/", import.meta.url);

// Any constant works, as long as every deploy of this app picks the same one.
const LOCK_KEY = 9_112_374;

// IF NOT EXISTS belongs here and nowhere else: this is the ledger, not a
// migration, so it has to create itself on a database that has never been
// migrated and stay quiet on one that has.
const LEDGER = `
  CREATE TABLE IF NOT EXISTS schema_migrations (
    filename   text PRIMARY KEY,
    checksum   text NOT NULL,
    applied_at timestamptz NOT NULL DEFAULT now()
  );
`;

type Migration = { filename: string; sql: string; checksum: string };

const checksumOf = (sql: string) =>
  createHash("sha256").update(sql).digest("hex");

/**
 * Sorted by filename, which is chronological because every file is prefixed
 * with a UTC timestamp. Two migrations written in the same second would be the
 * only ambiguous case, and the prefix goes down to the second for that reason.
 */
const readMigrations = async (): Promise<Migration[]> => {
  const entries = await readdir(MIGRATIONS_DIR);
  const filenames = entries
    .filter((name) => name.endsWith(".sql"))
    .sort((a, b) => a.localeCompare(b, "en"));

  return Promise.all(
    filenames.map(async (filename) => {
      const sql = await readFile(new URL(filename, MIGRATIONS_DIR), "utf8");
      return { filename, sql, checksum: checksumOf(sql) };
    }),
  );
};

/**
 * Catches the two ways migration history goes wrong: an applied file edited
 * afterwards, so this database and a fresh one would end up with different
 * schemas; and an applied file deleted, which hides that divergence entirely.
 * Both mean a human has to look, so neither is recoverable here.
 */
const verifyApplied = (
  migrations: Migration[],
  applied: Map<string, string>,
) => {
  const onDisk = new Set(migrations.map((m) => m.filename));

  for (const filename of applied.keys()) {
    if (!onDisk.has(filename)) {
      throw new Error(
        `${filename} is recorded as applied but no longer exists on disk`,
      );
    }
  }

  for (const { filename, checksum } of migrations) {
    const appliedChecksum = applied.get(filename);

    if (appliedChecksum && appliedChecksum !== checksum) {
      throw new Error(
        `${filename} has changed since it was applied — add a new migration instead of editing it`,
      );
    }
  }
};

// One transaction each, so a failure halfway through leaves the earlier
// migrations applied and this one not applied at all. Postgres runs DDL
// transactionally; the exception is CREATE INDEX CONCURRENTLY, which
// needs its own file run outside a transaction if it ever comes up.
const applyMigration = async (
  client: PoolClient,
  { filename, sql, checksum }: Migration,
) => {
  await client.query("BEGIN");

  try {
    await client.query(sql);
    await client.query(
      "insert into schema_migrations (filename, checksum) values ($1, $2)",
      [filename, checksum],
    );
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK").catch(() => {});
    throw new Error(`[migrate] ${filename} failed`, { cause: error });
  }

  console.log(`[migrate] applied ${filename}`);
};

export const runMigrations = async () => {
  const client = await pool.connect();

  try {
    // Session-level, so it is held across every migration below rather than
    // released at the end of the first transaction. Two instances booting at
    // once — a Render redeploy overlapping the old container — would otherwise
    // both read an empty ledger and both try to create the same tables.
    await client.query("select pg_advisory_lock($1)", [LOCK_KEY]);
    await client.query(LEDGER);

    const migrations = await readMigrations();
    const { rows } = await client.query<{
      filename: string;
      checksum: string;
    }>("select filename, checksum from schema_migrations");

    const applied = new Map(rows.map((row) => [row.filename, row.checksum]));
    verifyApplied(migrations, applied);

    const pending = migrations.filter((m) => !applied.has(m.filename));

    if (pending.length === 0) {
      console.log(`[migrate] up to date (${migrations.length} applied)`);
      return;
    }

    for (const migration of pending) {
      // Order matters, and every query shares one connection.
      await applyMigration(client, migration); // NOSONAR
    }

    console.log(`[migrate] ${pending.length} migration(s) applied`);
  } finally {
    // Before release, or the lock rides back into the pool on a reused
    // connection and the next run blocks on itself.
    await client.query("select pg_advisory_unlock($1)", [LOCK_KEY]);
    client.release();
  }
};

/**
 * Read-only counterpart to runMigrations: takes no lock, creates no ledger,
 * and reports drift instead of throwing on it — a status command that fails on
 * the problem it is meant to show you is useless.
 */
export const migrationStatus = async () => {
  const migrations = await readMigrations();

  const { rows: ledger } = await pool.query<{ exists: string | null }>(
    "select to_regclass('public.schema_migrations') as exists",
  );

  if (!ledger[0].exists) {
    console.log("[status] no ledger yet — nothing has been migrated");
    migrations.forEach((m) => console.log(`  pending  ${m.filename}`));
    return;
  }

  const { rows } = await pool.query<{
    filename: string;
    checksum: string;
    applied_at: Date;
  }>("select filename, checksum, applied_at from schema_migrations");

  const applied = new Map(rows.map((row) => [row.filename, row]));

  for (const { filename, checksum } of migrations) {
    const record = applied.get(filename);

    if (!record) {
      console.log(`  pending  ${filename}`);
    } else if (record.checksum !== checksum) {
      console.log(`  CHANGED  ${filename} — edited after it was applied`);
    } else {
      console.log(`  applied  ${filename}  ${record.applied_at.toISOString()}`);
    }
  }

  const onDisk = new Set(migrations.map((m) => m.filename));
  for (const filename of applied.keys()) {
    if (!onDisk.has(filename)) {
      console.log(`  MISSING  ${filename} — applied but not on disk`);
    }
  }
};

if (import.meta.main) {
  const statusOnly = process.argv.includes("--status");

  try {
    statusOnly ? await migrationStatus() : await runMigrations();
  } catch (error) {
    console.error("[migrate] failed:", error);
    process.exitCode = 1;
  } finally {
    await disconnectDB();
  }
}

import pg from "pg";
import { env, isDev } from "./env.ts";

const SLOW_QUERY_MS = 200;

const isLocalDb = /@(localhost|127\.0\.0\.1)/.test(env.databaseUrl);

export const pool = new pg.Pool({
  connectionString: env.databaseUrl,
  ssl: isLocalDb ? false : { rejectUnauthorized: true },
  enableChannelBinding: !isLocalDb,
  max: 10,
  idleTimeoutMillis: 30_000,
  connectionTimeoutMillis: 10_000,
});

pool.on("error", (err) => {
  console.error("[db] unexpected error on idle client:", err);
});

export const query = async <T extends pg.QueryResultRow = pg.QueryResultRow>(
  text: string,
  params?: unknown[],
): Promise<pg.QueryResult<T>> => {
  const startedAt = Date.now();
  const result = await pool.query<T>(text, params);
  const duration = Date.now() - startedAt;

  if (isDev && duration > SLOW_QUERY_MS) {
    console.warn(
      `[db] slow query ${duration}ms: ${text.replace(/\s+/g, " ").trim()}`,
    );
  }

  return result;
};

export type Executor = {
  query<T extends pg.QueryResultRow = pg.QueryResultRow>(
    text: string,
    params?: unknown[],
  ): Promise<pg.QueryResult<T>>;
};

export const pooled: Executor = { query };

export const withTransaction = async <T>(
  fn: (client: pg.PoolClient) => Promise<T>,
): Promise<T> => {
  const client = await pool.connect();

  try {
    await client.query("BEGIN");
    const result = await fn(client);
    await client.query("COMMIT");
    return result;
  } catch (error) {
    await client.query("ROLLBACK").catch(() => {});
    throw error;
  } finally {
    client.release();
  }
};

export const connectDB = async () => {
  const { rows } = await query<{ database: string }>(
    "select current_database() as database",
  );

  console.log(`[db] connected to ${rows[0].database}`);
  return pool;
};

export const disconnectDB = async () => {
  await pool.end();
  console.log("[db] pool closed");
};

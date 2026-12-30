import pg from "pg";

// One pool per process. In `next dev` modules are re-evaluated on hot reload,
// so the pool is parked on globalThis to avoid leaking connections.
const globalForPg = globalThis as unknown as { __pgPool?: pg.Pool };

export function getPool(): pg.Pool {
  if (!globalForPg.__pgPool) {
    const connectionString = process.env.DATABASE_URL;
    if (!connectionString) throw new Error("DATABASE_URL is not set");
    globalForPg.__pgPool = new pg.Pool({ connectionString, max: 10 });
  }
  return globalForPg.__pgPool;
}

/** Run a parameterised query. Values are always bound, never interpolated. */
export async function query<T extends pg.QueryResultRow>(
  text: string,
  values: readonly unknown[] = [],
): Promise<T[]> {
  const result = await getPool().query<T>(text, values as unknown[]);
  return result.rows;
}

export async function closePool(): Promise<void> {
  await globalForPg.__pgPool?.end();
  globalForPg.__pgPool = undefined;
}

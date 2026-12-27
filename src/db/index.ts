import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool, type PoolConfig } from 'pg';
import * as schema from './schema.ts';

declare global {
  var _postgresPool: Pool | undefined;
}

export function isSqlConfigured(): boolean {
  if (process.env['DATABASE_URL']?.trim()) return true;
  return Boolean(
    process.env['SQL_HOST'] &&
      process.env['SQL_USER'] &&
      process.env['SQL_PASSWORD'] &&
      process.env['SQL_DB_NAME']
  );
}

function buildPoolConfig(): PoolConfig {
  const max = Math.min(Math.max(Number(process.env['SQL_POOL_MAX'] || 20), 4), 100);
  const connectionTimeoutMillis = Math.max(Number(process.env['SQL_CONNECT_TIMEOUT_MS'] || 15000), 2000);
  const idleTimeoutMillis = Math.max(Number(process.env['SQL_IDLE_TIMEOUT_MS'] || 30000), 5000);
  const statementTimeout = Math.max(Number(process.env['SQL_STATEMENT_TIMEOUT_MS'] || 30000), 2000);
  const sslMode = (process.env['SQL_SSL'] || '').toLowerCase();
  const ssl =
    sslMode === 'true' || sslMode === 'require' || sslMode === '1'
      ? { rejectUnauthorized: process.env['SQL_SSL_REJECT_UNAUTHORIZED'] !== 'false' }
      : undefined;

  if (process.env['DATABASE_URL']?.trim()) {
    return {
      connectionString: process.env['DATABASE_URL'].trim(),
      max,
      connectionTimeoutMillis,
      idleTimeoutMillis,
      statement_timeout: statementTimeout,
      ssl,
    };
  }

  return {
    host: process.env['SQL_HOST'],
    port: Number(process.env['SQL_PORT'] || 5432),
    user: process.env['SQL_USER'],
    password: process.env['SQL_PASSWORD'],
    database: process.env['SQL_DB_NAME'],
    max,
    connectionTimeoutMillis,
    idleTimeoutMillis,
    statement_timeout: statementTimeout,
    ssl,
  };
}

export const createPool = () => {
  if (!global._postgresPool) {
    global._postgresPool = new Pool(buildPoolConfig());

    global._postgresPool.on('error', (err) => {
      console.error('Unexpected error on idle SQL pool client:', err);
    });
  }
  return global._postgresPool;
};

export const pool = createPool();
export const db = drizzle(pool, { schema });

export function getPoolStats() {
  return {
    totalCount: pool.totalCount,
    idleCount: pool.idleCount,
    waitingCount: pool.waitingCount,
  };
}

export async function pingDatabase(): Promise<{ ok: boolean; latencyMs: number; error?: string }> {
  const start = Date.now();
  try {
    await pool.query('SELECT 1');
    return { ok: true, latencyMs: Date.now() - start };
  } catch (err) {
    return {
      ok: false,
      latencyMs: Date.now() - start,
      error: err instanceof Error ? err.message : 'Database ping failed',
    };
  }
}

export async function closeDbPool(): Promise<void> {
  if (global._postgresPool) {
    const p = global._postgresPool;
    global._postgresPool = undefined;
    await p.end();
  }
}

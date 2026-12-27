import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import * as schema from './schema.ts';

declare global {
  var _postgresPool: Pool | undefined;
}

export type SqlConnectionMode = 'url' | 'discrete' | 'none';

export interface DatabaseHealthStatus {
  configured: boolean;
  connected: boolean;
  mode: SqlConnectionMode;
  latencyMs?: number;
  error?: string;
}

export function getSqlConnectionMode(): SqlConnectionMode {
  if (process.env['DATABASE_URL']?.trim()) {
    return 'url';
  }
  if (
    process.env['SQL_HOST']?.trim() &&
    process.env['SQL_USER']?.trim() &&
    process.env['SQL_PASSWORD'] &&
    process.env['SQL_DB_NAME']?.trim()
  ) {
    return 'discrete';
  }
  return 'none';
}

export function isSqlConfigured(): boolean {
  return getSqlConnectionMode() !== 'none';
}

function resolveSqlSsl(): false | { rejectUnauthorized: boolean } | undefined {
  const raw = (process.env['SQL_SSL'] || '').trim().toLowerCase();
  if (!raw) return undefined;
  if (raw === 'false' || raw === '0' || raw === 'off' || raw === 'disable') {
    return false;
  }
  if (raw === 'require' || raw === 'verify-full' || raw === 'strict') {
    return { rejectUnauthorized: process.env['SQL_SSL_REJECT_UNAUTHORIZED'] !== 'false' };
  }
  if (raw === 'true' || raw === '1' || raw === 'no-verify' || raw === 'prefer') {
    return { rejectUnauthorized: false };
  }
  return undefined;
}

export const createPool = () => {
  if (!global._postgresPool) {
    const mode = getSqlConnectionMode();
    const ssl = resolveSqlSsl();
    const rawPort = Number(process.env['SQL_PORT'] || 5432);
    const port = Number.isFinite(rawPort) && rawPort > 0 ? rawPort : 5432;

    if (mode === 'url') {
      global._postgresPool = new Pool({
        connectionString: process.env['DATABASE_URL']!.trim(),
        ...(ssl !== undefined ? { ssl } : {}),
        max: 10,
        connectionTimeoutMillis: 15000,
      });
    } else {
      global._postgresPool = new Pool({
        host: process.env['SQL_HOST'],
        port,
        user: process.env['SQL_USER'],
        password: process.env['SQL_PASSWORD'],
        database: process.env['SQL_DB_NAME'],
        ...(ssl !== undefined ? { ssl } : {}),
        max: 10,
        connectionTimeoutMillis: 15000,
      });
    }

    global._postgresPool.on('error', (err) => {
      console.error('Unexpected error on idle SQL pool client:', err);
    });
  }
  return global._postgresPool;
};

const pool = createPool();
export const db = drizzle(pool, { schema });

export async function checkDatabaseHealth(timeoutMs = 2500): Promise<DatabaseHealthStatus> {
  const mode = getSqlConnectionMode();
  if (mode === 'none') {
    return {
      configured: false,
      connected: false,
      mode,
      error: 'Database environment variables (SQL_* or DATABASE_URL) are not configured.',
    };
  }

  const started = Date.now();
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    await Promise.race([
      pool.query('SELECT 1'),
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error(`Database ping timed out after ${timeoutMs}ms`)), timeoutMs);
      }),
    ]);
    return {
      configured: true,
      connected: true,
      mode,
      latencyMs: Date.now() - started,
    };
  } catch (err) {
    return {
      configured: true,
      connected: false,
      mode,
      latencyMs: Date.now() - started,
      error: err instanceof Error ? err.message : 'Database connectivity check failed.',
    };
  } finally {
    if (timer) clearTimeout(timer);
  }
}

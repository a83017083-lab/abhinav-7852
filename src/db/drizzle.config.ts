import { defineConfig } from 'drizzle-kit';
import * as dotenv from 'dotenv';

dotenv.config();

const databaseUrl = process.env['DATABASE_URL']?.trim();
const sqlHost = process.env['SQL_HOST']?.trim();
const sqlDbName = process.env['SQL_DB_NAME']?.trim();
const rawPort = Number(process.env['SQL_PORT'] || 5432);
const port = Number.isFinite(rawPort) && rawPort > 0 ? rawPort : 5432;
const user = process.env['SQL_ADMIN_USER']?.trim() || process.env['SQL_USER']?.trim();
const password = process.env['SQL_ADMIN_PASSWORD'] || process.env['SQL_PASSWORD'];

const rawSsl = (process.env['SQL_SSL'] || '').trim().toLowerCase();
const ssl: boolean | 'require' | { rejectUnauthorized: boolean } =
  rawSsl === 'require' || rawSsl === 'verify-full' || rawSsl === 'strict'
    ? 'require'
    : rawSsl === 'true' || rawSsl === '1' || rawSsl === 'no-verify'
      ? { rejectUnauthorized: false }
      : false;

if (!databaseUrl) {
  if (!sqlHost) throw new Error('DATABASE_URL or SQL_HOST must be set in environment variables.');
  if (!sqlDbName) throw new Error('DATABASE_URL or SQL_DB_NAME must be set in environment variables.');
  if (!user) throw new Error('SQL_ADMIN_USER (or SQL_USER) must be set in environment variables.');
  if (!password) throw new Error('SQL_ADMIN_PASSWORD (or SQL_PASSWORD) must be set in environment variables.');
}

export default defineConfig({
  schema: './src/db/schema.ts',
  out: './drizzle',
  dialect: 'postgresql',
  schemaFilter: ['public'],
  dbCredentials: databaseUrl
    ? { url: databaseUrl }
    : {
        host: sqlHost!,
        port,
        user: user!,
        password: password!,
        database: sqlDbName!,
        ssl,
      },
  verbose: true,
});

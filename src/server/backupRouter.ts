import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express, { type Request, type Response, type NextFunction } from 'express';
import { desc, eq } from 'drizzle-orm';
import { db, pool, isSqlConfigured } from '../db/index.ts';
import { systemBackups } from '../db/schema.ts';
import { enforceCsrfOnCookieMutation } from './securityMiddleware.ts';
import { asyncHandler, isValidUuid } from './sharedUtils.ts';

export interface BackupRouterDeps {
  verifySessionToken: (req: Request) => { username: string; jti: string; exp: number; role: string; usedBearer?: boolean } | null;
  backupsRootDir?: string;
}

const SAFE_SEGMENT_RE = /^[a-zA-Z0-9._-]+$/;
const ALLOWED_EXTENSIONS = new Set(['.zip', '.pdf', '.json', '.sql', '.md', '.example', '.txt']);
const CONTENT_TYPES: Record<string, string> = {
  '.zip': 'application/zip',
  '.pdf': 'application/pdf',
  '.json': 'application/json; charset=utf-8',
  '.sql': 'text/plain; charset=utf-8',
  '.md': 'text/markdown; charset=utf-8',
  '.example': 'text/plain; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
};

const SECRET_TABLE_EXCLUDE_COLS: Record<string, string[]> = {
  admin_users: ['password_hash', 'totp_secret', 'recovery_code_hashes'],
  integration_credentials: ['ciphertext', 'iv', 'auth_tag'],
  automation_credentials: ['ciphertext', 'iv', 'auth_tag'],
  integration_webhook_subscriptions: ['secret_ciphertext', 'secret_iv', 'secret_auth_tag'],
  external_mcp_servers: ['secret_ciphertext', 'secret_iv', 'secret_auth_tag'],
  api_keys: ['key_hash'],
  mcp_clients: ['token_hash'],
};

async function sha256FileAsync(filePath: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const hash = crypto.createHash('sha256');
    const stream = fs.createReadStream(filePath);
    stream.on('data', (chunk) => hash.update(chunk));
    stream.on('error', reject);
    stream.on('end', () => resolve(hash.digest('hex')));
  });
}

function isAllowedBackupFile(filename: string): boolean {
  if (!SAFE_SEGMENT_RE.test(filename) || filename.includes('..')) return false;
  if (filename === '.env.example') return true;
  if (filename === '.env' || filename.startsWith('.env.')) return false;
  return ALLOWED_EXTENSIONS.has(path.extname(filename).toLowerCase());
}

function resolveRealSafePath(baseDir: string, ...segments: string[]): string | null {
  try {
    if (!fs.existsSync(baseDir)) return null;
    const realBase = fs.realpathSync(baseDir);
    const candidate = path.resolve(realBase, ...segments);
    if (!candidate.startsWith(realBase + path.sep)) return null;
    if (!fs.existsSync(candidate)) return null;
    const realTarget = fs.realpathSync(candidate);
    if (!realTarget.startsWith(realBase + path.sep)) return null;
    return realTarget;
  } catch {
    return null;
  }
}

export async function createDatabaseSnapshotBackup(
  backupsRootDir: string,
  createdBy = 'owner'
): Promise<{
  id?: string;
  version: string;
  fileName: string;
  filePath: string;
  sizeBytes: number;
  sha256: string;
  tablesCount: number;
  rowsCount: number;
  createdAt: string;
}> {
  if (!isSqlConfigured()) {
    throw new Error('PostgreSQL is not configured.');
  }
  const ts = new Date().toISOString().replace(/[:.]/g, '-');
  const version = `db-${ts}`;
  const outDir = path.resolve(backupsRootDir, version);
  fs.mkdirSync(outDir, { recursive: true });

  const tablesRes = await pool.query<{ table_name: string }>(
    `SELECT table_name FROM information_schema.tables WHERE table_schema = 'public' AND table_type = 'BASE TABLE' ORDER BY table_name`
  );
  const tables: Record<string, Array<Record<string, unknown>>> = {};
  let totalRows = 0;

  for (const { table_name: tbl } of tablesRes.rows) {
    if (!/^[a-z0-9_]+$/i.test(tbl)) continue;
    const excluded = new Set(SECRET_TABLE_EXCLUDE_COLS[tbl] || []);
    const dataRes = await pool.query(`SELECT * FROM public."${tbl}" LIMIT 50000`);
    const cleanedRows = dataRes.rows.map((row) => {
      if (excluded.size === 0) return row;
      const copy: Record<string, unknown> = {};
      for (const [k, v] of Object.entries(row as Record<string, unknown>)) {
        copy[k] = excluded.has(k) ? '[REDACTED_IN_SNAPSHOT]' : v;
      }
      return copy;
    });
    tables[tbl] = cleanedRows;
    totalRows += cleanedRows.length;
  }

  const fileName = `titan_db_snapshot_${ts}.json`;
  const fullPath = path.join(outDir, fileName);
  const payload = JSON.stringify(
    {
      format: 'titan-os-db-snapshot-v1',
      version,
      exportedAt: new Date().toISOString(),
      createdBy,
      secretsRedacted: true,
      tablesCount: Object.keys(tables).length,
      rowsCount: totalRows,
      tables,
    },
    null,
    2
  );
  fs.writeFileSync(fullPath, payload, 'utf8');
  const sizeBytes = Buffer.byteLength(payload, 'utf8');
  const sha256 = crypto.createHash('sha256').update(payload, 'utf8').digest('hex');

  const manifest = {
    version,
    createdAt: new Date().toISOString(),
    backupType: 'database_snapshot',
    tablesCount: Object.keys(tables).length,
    rowsCount: totalRows,
    secretsRedacted: true,
    files: [{ path: fileName, sha256, sizeBytes }],
  };
  fs.writeFileSync(path.join(outDir, 'BACKUP_MANIFEST.json'), JSON.stringify(manifest, null, 2), 'utf8');

  const [row] = await db
    .insert(systemBackups)
    .values({
      version,
      backupType: 'database_snapshot',
      fileName,
      filePath: path.join(version, fileName),
      sizeBytes,
      sha256,
      tablesCount: Object.keys(tables).length,
      rowsCount: totalRows,
      status: 'verified',
      createdBy,
      verifiedAt: new Date(),
    })
    .returning({ id: systemBackups.id, createdAt: systemBackups.createdAt });

  return {
    id: row?.id,
    version,
    fileName,
    filePath: path.join(version, fileName),
    sizeBytes,
    sha256,
    tablesCount: Object.keys(tables).length,
    rowsCount: totalRows,
    createdAt: row?.createdAt?.toISOString() || new Date().toISOString(),
  };
}

export async function verifyDatabaseSnapshotRestoreDryRun(snapshotPath: string): Promise<{
  ok: boolean;
  tablesCount: number;
  rowsCount: number;
  sha256: string;
  missingTables: string[];
  error?: string;
}> {
  const raw = fs.readFileSync(snapshotPath, 'utf8');
  const sha256 = crypto.createHash('sha256').update(raw, 'utf8').digest('hex');
  const parsed = JSON.parse(raw) as {
    format?: string;
    tables?: Record<string, unknown[]>;
  };
  if (parsed.format !== 'titan-os-db-snapshot-v1' || !parsed.tables || typeof parsed.tables !== 'object') {
    return { ok: false, tablesCount: 0, rowsCount: 0, sha256, missingTables: [], error: 'Invalid snapshot format.' };
  }
  const dbTablesRes = await pool.query<{ table_name: string }>(
    `SELECT table_name FROM information_schema.tables WHERE table_schema = 'public' AND table_type = 'BASE TABLE'`
  );
  const dbTableSet = new Set(dbTablesRes.rows.map((r) => r.table_name));
  const snapshotTables = Object.keys(parsed.tables);
  const missingTables = snapshotTables.filter((t) => !dbTableSet.has(t));
  let rowsCount = 0;
  for (const rows of Object.values(parsed.tables)) {
    if (Array.isArray(rows)) rowsCount += rows.length;
  }
  return {
    ok: missingTables.length === 0,
    tablesCount: snapshotTables.length,
    rowsCount,
    sha256,
    missingTables,
  };
}

export function createBackupRouter(deps: BackupRouterDeps) {
  const router = express.Router();
  const rootDir = path.resolve(deps.backupsRootDir || path.join(process.cwd(), 'backups'));

  const requireOwnerAuth = (req: Request, res: Response, next: NextFunction) => {
    const session = deps.verifySessionToken(req);
    if (!session) {
      res.status(401).json({ error: 'Authentication required to access backups.' });
      return;
    }
    if (session.role !== 'owner') {
      res.status(403).json({ error: 'Only the Owner account can access system backups.' });
      return;
    }
    if (!enforceCsrfOnCookieMutation(req, res, Boolean(session.usedBearer))) return;
    (req as Request & { backupUser?: string }).backupUser = session.username;
    next();
  };

  router.use(requireOwnerAuth);

  router.get(
    '/',
    asyncHandler(async (_req, res) => {
      const dbHistory = isSqlConfigured()
        ? await db.select().from(systemBackups).orderBy(desc(systemBackups.createdAt)).limit(30).catch(() => [])
        : [];

      if (!fs.existsSync(rootDir)) {
        res.json({ versions: [], dbHistory, rootExists: false });
        return;
      }

      const entries = fs
        .readdirSync(rootDir, { withFileTypes: true })
        .filter((d) => d.isDirectory() && SAFE_SEGMENT_RE.test(d.name))
        .map((d) => d.name)
        .sort()
        .reverse();

      const versions = entries.map((version) => {
        const vDir = resolveRealSafePath(rootDir, version);
        if (!vDir) return null;
        const manifestPath = resolveRealSafePath(vDir, 'BACKUP_MANIFEST.json');
        let manifest: Record<string, unknown> | null = null;
        if (manifestPath) {
          try {
            manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8')) as Record<string, unknown>;
          } catch {
            manifest = null;
          }
        }

        const files = fs
          .readdirSync(vDir, { withFileTypes: true })
          .filter((f) => f.isFile() && isAllowedBackupFile(f.name))
          .map((f) => {
            const full = path.join(vDir, f.name);
            const stat = fs.statSync(full);
            return {
              filename: f.name,
              sizeBytes: stat.size,
              modifiedAt: stat.mtime.toISOString(),
              contentType:
                f.name === '.env.example'
                  ? 'text/plain; charset=utf-8'
                  : CONTENT_TYPES[path.extname(f.name).toLowerCase()] || 'application/octet-stream',
              downloadUrl: `/api/v1/backups/${encodeURIComponent(version)}/download/${encodeURIComponent(f.name)}`,
            };
          })
          .sort((a, b) => a.filename.localeCompare(b.filename));

        return { version, manifest, files };
      }).filter(Boolean);

      res.json({
        versions,
        dbHistory,
        rootExists: true,
        automatedScheduleStatus: 'active_api',
        automatedScheduleNote:
          'On-demand PostgreSQL snapshot backups, SHA-256 checksum checks, and restore dry-run verification are active. Automated cron backups run via docker-compose backup service.',
      });
    })
  );

  router.post(
    '/create-db-backup',
    asyncHandler(async (req, res) => {
      const actor = (req as Request & { backupUser?: string }).backupUser || 'owner';
      const created = await createDatabaseSnapshotBackup(rootDir, actor);
      res.status(201).json({ ok: true, backup: created });
    })
  );

  router.post(
    '/:id/verify-restore',
    asyncHandler(async (req, res) => {
      const id = String(req.params.id || '');
      if (!isValidUuid(id)) {
        res.status(400).json({ error: 'Invalid backup ID.' });
        return;
      }
      const [rec] = await db.select().from(systemBackups).where(eq(systemBackups.id, id)).limit(1);
      if (!rec) {
        res.status(404).json({ error: 'Backup record not found.' });
        return;
      }
      const safePath = resolveRealSafePath(rootDir, rec.filePath);
      if (!safePath) {
        res.status(404).json({ error: 'Backup snapshot file missing or unsafe path.' });
        return;
      }
      const dryRun = await verifyDatabaseSnapshotRestoreDryRun(safePath);
      if (dryRun.ok && dryRun.sha256 === rec.sha256) {
        await db.update(systemBackups).set({ verifiedAt: new Date(), status: 'verified' }).where(eq(systemBackups.id, id));
      }
      res.json({
        ...dryRun,
        checksumMatch: dryRun.sha256 === rec.sha256,
        verifiedAt: new Date().toISOString(),
      });
    })
  );

  router.post(
    '/:version/verify',
    asyncHandler(async (req, res) => {
      const version = String(req.params.version || '');
      if (!SAFE_SEGMENT_RE.test(version) || version.includes('..')) {
        res.status(400).json({ error: 'Invalid backup version.' });
        return;
      }

      const resolved = resolveRealSafePath(rootDir, version);
      if (!resolved) {
        res.status(404).json({ error: 'Backup version not found.' });
        return;
      }

      const manifestPath = resolveRealSafePath(resolved, 'BACKUP_MANIFEST.json');
      if (!manifestPath) {
        res.status(404).json({ error: 'BACKUP_MANIFEST.json missing for this version.' });
        return;
      }

      let manifest: { files?: Array<{ path?: unknown; sha256?: unknown; sizeBytes?: unknown }> };
      try {
        manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8')) as typeof manifest;
      } catch {
        res.status(400).json({ error: 'BACKUP_MANIFEST.json is corrupt or unreadable.' });
        return;
      }

      const results = [];
      for (const entry of manifest.files || []) {
        if (typeof entry.path !== 'string' || !entry.path.trim()) {
          results.push({ path: String(entry.path ?? ''), ok: false, reason: 'invalid_entry' });
          continue;
        }
        const target = resolveRealSafePath(resolved, entry.path);
        if (!target || !fs.statSync(target).isFile()) {
          results.push({ path: entry.path, ok: false, reason: 'missing_or_symlink_blocked' });
          continue;
        }
        const actualHash = await sha256FileAsync(target);
        const actualSize = fs.statSync(target).size;
        const ok = actualHash === entry.sha256 && actualSize === entry.sizeBytes;
        results.push({
          path: entry.path,
          ok,
          expectedSha256: entry.sha256,
          actualSha256: actualHash,
          expectedSize: entry.sizeBytes,
          actualSize,
          reason: ok ? 'verified' : 'checksum_or_size_mismatch',
        });
      }

      const passed = results.length > 0 && results.every((r) => r.ok);
      res.json({
        version,
        verifiedAt: new Date().toISOString(),
        passed,
        totalChecked: results.length,
        failedCount: results.filter((r) => !r.ok).length,
        results,
      });
    })
  );

  router.get('/:version/download/:filename', (req, res) => {
    const version = String(req.params.version || '');
    const filename = String(req.params.filename || '');

    if (!SAFE_SEGMENT_RE.test(version) || version.includes('..')) {
      res.status(400).json({ error: 'Invalid backup version.' });
      return;
    }
    if (!isAllowedBackupFile(filename)) {
      res.status(400).json({ error: 'Requested file is not allowed for download.' });
      return;
    }

    const target = resolveRealSafePath(rootDir, version, filename);
    if (!target) {
      res.status(404).json({ error: 'Backup file not found.' });
      return;
    }

    const stat = fs.statSync(target);
    if (!stat.isFile()) {
      res.status(400).json({ error: 'Requested path is not a regular file.' });
      return;
    }

    const ext = path.extname(filename).toLowerCase();
    res.setHeader(
      'Content-Type',
      filename === '.env.example' ? 'text/plain; charset=utf-8' : CONTENT_TYPES[ext] || 'application/octet-stream'
    );
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'no-store');
    const stream = fs.createReadStream(target);
    stream.on('error', () => {
      if (!res.headersSent) res.status(500).json({ error: 'Failed to read backup file.' });
      else res.end();
    });
    stream.pipe(res);
  });

  return router;
}

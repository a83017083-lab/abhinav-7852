import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express, { type Request, type Response, type NextFunction } from 'express';

export interface BackupRouterDeps {
  verifySessionToken: (req: Request) => { username: string; jti: string; exp: number; role: string } | null;
  backupsRootDir?: string;
}

const SAFE_SEGMENT_RE = /^[a-zA-Z0-9._-]+$/;

const ALLOWED_EXTENSIONS = new Set([
  '.zip',
  '.pdf',
  '.json',
  '.sql',
  '.md',
  '.example',
  '.txt',
]);

const CONTENT_TYPES: Record<string, string> = {
  '.zip': 'application/zip',
  '.pdf': 'application/pdf',
  '.json': 'application/json; charset=utf-8',
  '.sql': 'text/plain; charset=utf-8',
  '.md': 'text/markdown; charset=utf-8',
  '.example': 'text/plain; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
};

function sha256File(filePath: string): string {
  const hash = crypto.createHash('sha256');
  hash.update(fs.readFileSync(filePath));
  return hash.digest('hex');
}

function isAllowedBackupFile(filename: string): boolean {
  if (!SAFE_SEGMENT_RE.test(filename) || filename.includes('..')) return false;
  if (filename === '.env.example') return true;
  if (filename === '.env' || filename.startsWith('.env.')) return false;
  const ext = path.extname(filename).toLowerCase();
  return ALLOWED_EXTENSIONS.has(ext);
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
    next();
  };

  router.use(requireOwnerAuth);

  // List available backup versions & manifest metadata
  router.get('/', (_req, res) => {
    if (!fs.existsSync(rootDir)) {
      res.json({ versions: [], rootExists: false });
      return;
    }

    const entries = fs
      .readdirSync(rootDir, { withFileTypes: true })
      .filter((d) => d.isDirectory() && SAFE_SEGMENT_RE.test(d.name))
      .map((d) => d.name)
      .sort()
      .reverse();

    const versions = entries.map((version) => {
      const vDir = path.join(rootDir, version);
      const manifestPath = path.join(vDir, 'BACKUP_MANIFEST.json');
      let manifest: Record<string, unknown> | null = null;
      if (fs.existsSync(manifestPath)) {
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

      return {
        version,
        manifest,
        files,
      };
    });

    res.json({
      versions,
      rootExists: true,
      automatedScheduleStatus: 'pending_config',
      automatedScheduleNote:
        'Manual verified downloads and SHA-256 checksum checks are active. Scheduled backups can be configured via server cron.',
    });
  });

  // Verify SHA-256 checksums against BACKUP_MANIFEST.json
  router.post('/:version/verify', (req, res) => {
    const version = String(req.params.version || '');
    if (!SAFE_SEGMENT_RE.test(version) || version.includes('..')) {
      res.status(400).json({ error: 'Invalid backup version.' });
      return;
    }

    const vDir = path.join(rootDir, version);
    const resolved = path.resolve(vDir);
    if (!resolved.startsWith(rootDir + path.sep) || !fs.existsSync(resolved)) {
      res.status(404).json({ error: 'Backup version not found.' });
      return;
    }

    const manifestPath = path.join(resolved, 'BACKUP_MANIFEST.json');
    if (!fs.existsSync(manifestPath)) {
      res.status(404).json({ error: 'BACKUP_MANIFEST.json missing for this version.' });
      return;
    }

    const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8')) as {
      files?: Array<{ path: string; sha256: string; sizeBytes: number }>;
    };
    const results = (manifest.files || []).map((entry) => {
      const target = path.resolve(resolved, entry.path);
      if (!target.startsWith(resolved + path.sep) || !fs.existsSync(target)) {
        return { path: entry.path, ok: false, reason: 'missing' };
      }
      const actualHash = sha256File(target);
      const actualSize = fs.statSync(target).size;
      const ok = actualHash === entry.sha256 && actualSize === entry.sizeBytes;
      return {
        path: entry.path,
        ok,
        expectedSha256: entry.sha256,
        actualSha256: actualHash,
        expectedSize: entry.sizeBytes,
        actualSize,
        reason: ok ? 'verified' : 'checksum_or_size_mismatch',
      };
    });

    const passed = results.length > 0 && results.every((r) => r.ok);
    res.json({
      version,
      verifiedAt: new Date().toISOString(),
      passed,
      totalChecked: results.length,
      failedCount: results.filter((r) => !r.ok).length,
      results,
    });
  });

  // Download a specific backup artifact (owner-authenticated, safe path resolution)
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

    const target = path.resolve(rootDir, version, filename);
    if (!target.startsWith(rootDir + path.sep) || !fs.existsSync(target)) {
      res.status(404).json({ error: 'Backup file not found.' });
      return;
    }

    const ext = path.extname(filename).toLowerCase();
    res.setHeader(
      'Content-Type',
      filename === '.env.example'
        ? 'text/plain; charset=utf-8'
        : CONTENT_TYPES[ext] || 'application/octet-stream'
    );
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'no-store');
    fs.createReadStream(target).pipe(res);
  });

  return router;
}

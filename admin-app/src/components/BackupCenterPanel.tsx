import React, { useEffect, useState } from 'react';
import {
  Archive,
  CheckCircle2,
  Download,
  FileJson,
  FileText,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import { adminApiFetch, getApiBaseUrl } from '../api';
import { formatShortDate } from '../crmTypes';

interface BackupFileItem {
  filename: string;
  sizeBytes: number;
  modifiedAt: string;
  contentType: string;
  downloadUrl: string;
}

interface BackupVersionEntry {
  version: string;
  manifest: {
    version?: string;
    createdAt?: string;
    projectName?: string;
    backupStatus?: string;
    databaseBackupStatus?: string;
    includedModules?: string[];
    knownLimitations?: string[];
    files?: Array<{ path: string; sha256: string; sizeBytes: number }>;
  } | null;
  files: BackupFileItem[];
}

interface BackupsResponse {
  versions: BackupVersionEntry[];
  rootExists: boolean;
  automatedScheduleStatus?: string;
  automatedScheduleNote?: string;
}

interface VerifyResponse {
  version: string;
  verifiedAt: string;
  passed: boolean;
  totalChecked: number;
  failedCount: number;
  results: Array<{ path: string; ok: boolean; reason: string }>;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export const BackupCenterPanel: React.FC = () => {
  const [data, setData] = useState<BackupsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [verifying, setVerifying] = useState<string | null>(null);
  const [verifyResult, setVerifyResult] = useState<Record<string, VerifyResponse>>({});

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await adminApiFetch<BackupsResponse>('/api/v1/backups');
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load backup archive registry.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const handleVerify = async (version: string) => {
    setVerifying(version);
    try {
      const res = await adminApiFetch<VerifyResponse>(`/api/v1/backups/${encodeURIComponent(version)}/verify`, {
        method: 'POST',
      });
      setVerifyResult((prev) => ({ ...prev, [version]: res }));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Verification failed.');
    } finally {
      setVerifying(null);
    }
  };

  const apiBase = getApiBaseUrl();

  return (
    <div className="crm-card p-5 space-y-4">
      <div className="flex flex-wrap justify-between items-center gap-3 border-b border-[var(--border-subtle)] pb-3">
        <div>
          <h3 className="text-sm font-bold text-[var(--ink-primary)] flex items-center gap-2">
            <Archive className="w-4 h-4 text-[var(--accent)]" /> Backup & Disaster Recovery Center
          </h3>
          <p className="text-xs text-[var(--ink-muted)] mt-0.5">
            Download verified source code archives, PDF documentation, SQL schemas, OpenAPI & Postman specs, and checksum manifests (owner-authenticated only).
          </p>
        </div>
        <button type="button" onClick={() => void load()} className="crm-btn-secondary py-1.5 text-xs">
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} /> Refresh
        </button>
      </div>

      {data?.automatedScheduleNote && (
        <div className="rounded-lg border border-amber-300/70 dark:border-amber-700/50 bg-amber-50/70 dark:bg-amber-950/30 px-3.5 py-2.5 text-xs text-amber-800 dark:text-amber-200 flex items-start gap-2">
          <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
          <span>
            <strong>Automated Schedule Status: Pending config.</strong> {data.automatedScheduleNote}
          </span>
        </div>
      )}

      {error && (
        <div className="rounded-lg border border-rose-300 bg-rose-50 dark:bg-rose-950/30 px-3.5 py-2 text-xs text-rose-700 dark:text-rose-300">
          {error}
        </div>
      )}

      {loading && !data ? (
        <p className="text-xs text-[var(--ink-muted)] py-4">Loading backup archives...</p>
      ) : !data || !Array.isArray(data.versions) || data.versions.length === 0 ? (
        <p className="text-xs text-[var(--ink-muted)] py-6 text-center border border-dashed border-[var(--border-subtle)] rounded-lg">
          No versioned backup packages found yet in <code>backups/</code>.
        </p>
      ) : (
        <div className="space-y-4">
          {data.versions.map((entry) => {
            const vr = verifyResult[entry.version];
            return (
              <div key={entry.version} className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] p-4 space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs font-bold px-2 py-0.5 rounded bg-[var(--accent-soft)] text-[var(--accent)]">
                        {entry.version}
                      </span>
                      <span className="text-xs font-semibold text-[var(--ink-primary)]">
                        {entry.manifest?.projectName || 'Abhinav Kumar Admin Panel & CRM Backup'}
                      </span>
                    </div>
                    <p className="text-[11px] text-[var(--ink-muted)] mt-1 font-mono">
                      Created: {entry.manifest?.createdAt ? formatShortDate(entry.manifest.createdAt) : '—'} ·
                      DB Backup: {entry.manifest?.databaseBackupStatus || 'schema_exported_only'}
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={verifying === entry.version}
                    onClick={() => void handleVerify(entry.version)}
                    className="crm-btn-secondary py-1.5 text-xs"
                  >
                    <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
                    {verifying === entry.version ? 'Verifying...' : 'Verify SHA-256'}
                  </button>
                </div>

                {vr && (
                  <div
                    className={`rounded-lg px-3 py-2 text-xs flex items-center gap-2 ${
                      vr.passed
                        ? 'bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-300/70 text-emerald-800 dark:text-emerald-300'
                        : 'bg-rose-50 dark:bg-rose-950/30 border border-rose-300 text-rose-800 dark:text-rose-300'
                    }`}
                  >
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                    <span>
                      {vr.passed
                        ? `All ${vr.totalChecked} backup files verified (SHA-256 checksums match).`
                        : `${vr.failedCount} of ${vr.totalChecked} files failed verification.`}
                    </span>
                  </div>
                )}

                <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                  {entry.files.map((file) => {
                    const Icon = file.filename.endsWith('.zip')
                      ? Archive
                      : file.filename.endsWith('.json')
                        ? FileJson
                        : FileText;
                    return (
                      <a
                        key={file.filename}
                        href={`${apiBase}${file.downloadUrl}`}
                        className="flex items-center justify-between gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 text-xs hover:border-[var(--accent)] transition-colors"
                      >
                        <span className="flex items-center gap-2 min-w-0">
                          <Icon className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" />
                          <span className="truncate font-medium text-[var(--ink-primary)]">{file.filename}</span>
                        </span>
                        <span className="flex items-center gap-2 shrink-0 text-[11px] font-mono text-[var(--ink-muted)]">
                          <span>{formatBytes(file.sizeBytes)}</span>
                          <Download className="w-3.5 h-3.5 text-[var(--accent)]" />
                        </span>
                      </a>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

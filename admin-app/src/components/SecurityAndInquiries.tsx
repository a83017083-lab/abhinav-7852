import React, { useRef, useState } from 'react';
import {
  Check,
  Clock,
  Copy,
  Download,
  Inbox,
  KeyRound,
  RefreshCw,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  Upload,
} from 'lucide-react';
import { adminApiFetch } from '../api';
import type {
  AdminInquiry,
  AdminInquiryStatus,
  AdminSecurityInfo,
  AuditLogEntry,
  SignInLogEntry,
  SiteContent,
} from '../types';

const inputCls =
  'w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 py-2 text-sm text-[var(--ink-primary)] focus:outline-none focus:border-[var(--accent-gold)]';
const labelCls =
  'block font-mono text-[10px] uppercase tracking-[0.16em] text-[var(--ink-muted)] mb-1';
const cardCls =
  'rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 sm:p-5';

// =============================================================================
// INQUIRIES CRM PANEL
// =============================================================================
export const InquiriesCrmPanel: React.FC<{
  token: string;
  inquiries: AdminInquiry[];
  onInquiriesChange: (next: AdminInquiry[], audit?: AuditLogEntry) => void;
}> = ({ token, inquiries, onInquiriesChange }) => {
  const [filter, setFilter] = useState<'all' | AdminInquiryStatus>('all');
  const [busyId, setBusyId] = useState<string | null>(null);

  const visible = inquiries.filter((i) => (filter === 'all' ? true : i.status === filter));

  const updateInquiry = async (id: string, patch: { status?: AdminInquiryStatus; notes?: string }) => {
    setBusyId(id);
    try {
      const data = await adminApiFetch<{ inquiry: AdminInquiry; auditEntry: AuditLogEntry }>(
        `/api/admin/inquiries/${id}`,
        { method: 'PATCH', token, body: patch }
      );
      onInquiriesChange(
        inquiries.map((item) => (item.id === id ? data.inquiry : item)),
        data.auditEntry
      );
    } finally {
      setBusyId(null);
    }
  };

  const deleteInquiry = async (id: string) => {
    setBusyId(id);
    try {
      const data = await adminApiFetch<{ ok: boolean; auditEntry: AuditLogEntry }>(
        `/api/admin/inquiries/${id}`,
        { method: 'DELETE', token }
      );
      onInquiriesChange(
        inquiries.filter((item) => item.id !== id),
        data.auditEntry
      );
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-5">
      <div className={cardCls}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-[var(--accent-gold)]">
              Contact Leads Inbox
            </p>
            <h3 className="font-serif-editorial text-2xl sm:text-3xl text-[var(--ink-primary)]">
              Client <span className="italic text-[var(--accent-gold)]">Inquiries.</span>
            </h3>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {(['all', 'new', 'reviewed', 'replied', 'archived'] as const).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setFilter(st)}
                className={`px-3 py-1 rounded-full font-mono text-[10px] uppercase tracking-[0.14em] border ${
                  filter === st
                    ? 'border-[var(--accent-gold)] bg-[var(--accent-gold-bg)] text-[var(--accent-gold)]'
                    : 'border-[var(--border-subtle)] text-[var(--ink-muted)]'
                }`}
              >
                {st}
              </button>
            ))}
          </div>
        </div>
      </div>

      {visible.length === 0 ? (
        <div className={`${cardCls} py-12 text-center`}>
          <Inbox className="w-8 h-8 text-[var(--ink-muted)] mx-auto mb-2" />
          <p className="text-sm text-[var(--ink-muted)]">No inquiries in this view yet.</p>
        </div>
      ) : (
        <div className="space-y-3">
          {visible.map((inq) => (
            <div key={inq.id} className={cardCls}>
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 mb-3">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h4 className="font-serif-editorial text-xl text-[var(--ink-primary)]">
                      {inq.name}
                    </h4>
                    <span className="font-mono text-[11px] text-[var(--accent-gold)]">
                      {inq.email}
                    </span>
                  </div>
                  <p className="text-xs text-[var(--ink-muted)] mt-0.5">
                    {inq.subject} · {new Date(inq.createdAt).toLocaleString()}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <select
                    disabled={busyId === inq.id}
                    value={inq.status}
                    onChange={(e) =>
                      void updateInquiry(inq.id, { status: e.target.value as AdminInquiryStatus })
                    }
                    className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-2.5 py-1.5 text-xs text-[var(--ink-primary)]"
                  >
                    <option value="new">New</option>
                    <option value="reviewed">Reviewed</option>
                    <option value="replied">Replied</option>
                    <option value="archived">Archived</option>
                  </select>
                  <button
                    type="button"
                    disabled={busyId === inq.id}
                    onClick={() => void deleteInquiry(inq.id)}
                    className="p-2 rounded-xl border border-rose-500/30 text-rose-400 hover:bg-rose-500/10"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              <p className="text-sm text-[var(--ink-primary)] whitespace-pre-wrap rounded-xl bg-[var(--bg-page)] border border-[var(--border-subtle)] p-3.5 mb-3">
                {inq.message}
              </p>

              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  defaultValue={inq.notes}
                  placeholder="Add private CRM notes..."
                  onBlur={(e) => {
                    if (e.target.value !== inq.notes) {
                      void updateInquiry(inq.id, { notes: e.target.value });
                    }
                  }}
                  className={`${inputCls} flex-1 text-xs`}
                />
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

// =============================================================================
// SECURITY, BACKUP/IMPORT, LAST SIGN-INS LOG & FIELD-LEVEL ACTIVITY LOG
// =============================================================================
export const SecurityAndBackupsPanel: React.FC<{
  token: string;
  content: SiteContent;
  security: AdminSecurityInfo;
  auditLogs: AuditLogEntry[];
  signInLogs: SignInLogEntry[];
  onContentReplaced: (nextContent: SiteContent, audit?: AuditLogEntry) => void;
  onSecurityUpdated: (patch: Partial<AdminSecurityInfo>, audit?: AuditLogEntry) => void;
}> = ({
  token,
  content,
  security,
  auditLogs,
  signInLogs,
  onContentReplaced,
  onSecurityUpdated,
}) => {
  const importInputRef = useRef<HTMLInputElement | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Change credentials state
  const [currentPassword, setCurrentPassword] = useState('');
  const [newUsername, setNewUsername] = useState(security.username);
  const [newPassword, setNewPassword] = useState('');
  const [credTotp, setCredTotp] = useState('');

  // Rotate 2FA state
  const [rotatePassword, setRotatePassword] = useState('');
  const [rotationData, setRotationData] = useState<{
    rotationId: string;
    secretFormatted: string;
    qrDataUrl: string;
  } | null>(null);
  const [rotateTotp, setRotateTotp] = useState('');

  // Recovery codes state
  const [regenTotp, setRegenTotp] = useState('');
  const [freshCodes, setFreshCodes] = useState<string[] | null>(null);
  const [copiedCodes, setCopiedCodes] = useState(false);

  const exportBackupJson = () => {
    const payload = {
      exportedAt: new Date().toISOString(),
      schemaVersion: 2,
      content,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `portfolio-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setNotice('Downloaded full JSON backup.');
  };

  const handleImportJson = async (file: File) => {
    setError(null);
    setNotice(null);
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as { content?: Partial<SiteContent> } & Partial<SiteContent>;
      const contentObj = parsed.content ?? parsed;
      const data = await adminApiFetch<{ content: SiteContent; auditEntry: AuditLogEntry }>(
        '/api/admin/content/import',
        { method: 'POST', token, body: { content: contentObj } }
      );
      onContentReplaced(data.content, data.auditEntry);
      setNotice('Restored website content from JSON backup.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to import JSON backup.');
    } finally {
      if (importInputRef.current) importInputRef.current.value = '';
    }
  };

  const handleResetDefaults = async () => {
    setError(null);
    setNotice(null);
    try {
      const data = await adminApiFetch<{ content: SiteContent; auditEntry: AuditLogEntry }>(
        '/api/admin/content/reset',
        { method: 'POST', token }
      );
      onContentReplaced(data.content, data.auditEntry);
      setNotice('Reset all content back to baseline defaults (previous project versions backed up).');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Reset failed.');
    }
  };

  const handleChangeCredentials = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    try {
      const data = await adminApiFetch<{ ok: boolean; username: string; auditEntry: AuditLogEntry }>(
        '/api/admin/security/change-password',
        {
          method: 'POST',
          token,
          body: {
            currentPassword,
            newUsername: newUsername.trim(),
            newPassword: newPassword || undefined,
            totpCode: credTotp.trim(),
          },
        }
      );
      onSecurityUpdated({ username: data.username }, data.auditEntry);
      setCurrentPassword('');
      setNewPassword('');
      setCredTotp('');
      setNotice('Updated admin credentials successfully.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update credentials.');
    }
  };

  const handleRotateInit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      const data = await adminApiFetch<{
        rotationId: string;
        secretFormatted: string;
        qrDataUrl: string;
      }>('/api/admin/security/rotate-2fa/init', {
        method: 'POST',
        token,
        body: { currentPassword: rotatePassword },
      });
      setRotationData(data);
      setRotatePassword('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not start 2FA rotation.');
    }
  };

  const handleRotateConfirm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rotationData) return;
    setError(null);
    try {
      const data = await adminApiFetch<{ ok: boolean; auditEntry: AuditLogEntry }>(
        '/api/admin/security/rotate-2fa/confirm',
        {
          method: 'POST',
          token,
          body: { rotationId: rotationData.rotationId, totpCode: rotateTotp.trim() },
        }
      );
      setRotationData(null);
      setRotateTotp('');
      onSecurityUpdated({}, data.auditEntry);
      setNotice('Rotated Authenticator 2FA secret key.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not confirm 2FA rotation.');
    }
  };

  const handleRegenRecovery = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      const data = await adminApiFetch<{
        recoveryCodes: string[];
        remainingRecoveryCodes: number;
        auditEntry: AuditLogEntry;
      }>('/api/admin/security/regenerate-recovery-codes', {
        method: 'POST',
        token,
        body: { totpCode: regenTotp.trim() },
      });
      setFreshCodes(data.recoveryCodes);
      setRegenTotp('');
      onSecurityUpdated({ remainingRecoveryCodes: data.remainingRecoveryCodes }, data.auditEntry);
      setNotice('Generated 8 fresh one-time recovery codes.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not regenerate recovery codes.');
    }
  };

  return (
    <div className="space-y-6">
      {notice && (
        <div className="rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-4 py-3 text-xs text-emerald-400">
          {notice}
        </div>
      )}
      {error && (
        <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-xs text-rose-400">
          {error}
        </div>
      )}

      {/* Backup Export & Import */}
      <div className={cardCls}>
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-[var(--accent-gold)]">
              Disaster Recovery
            </p>
            <h3 className="font-serif-editorial text-2xl text-[var(--ink-primary)]">
              JSON Backup & <span className="italic text-[var(--accent-gold)]">Restore.</span>
            </h3>
            <p className="text-xs text-[var(--ink-muted)] mt-1">
              Download every project, chapter, skill, and copy setting as a portable JSON file, or restore a previous export.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={exportBackupJson}
              className="inline-flex items-center gap-1.5 rounded-full bg-[var(--accent-gold)] text-[#141418] px-4 py-2 text-xs font-semibold hover:opacity-90"
            >
              <Download className="w-3.5 h-3.5" /> Export JSON
            </button>
            <input
              ref={importInputRef}
              type="file"
              accept="application/json,.json"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) void handleImportJson(file);
              }}
            />
            <button
              type="button"
              onClick={() => importInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-strong)] px-4 py-2 text-xs text-[var(--ink-primary)] hover:border-[var(--accent-gold)]"
            >
              <Upload className="w-3.5 h-3.5" /> Import JSON
            </button>
            <button
              type="button"
              onClick={() => void handleResetDefaults()}
              className="inline-flex items-center gap-1.5 rounded-full border border-rose-500/35 px-3.5 py-2 text-xs text-rose-400 hover:bg-rose-500/10"
            >
              <RotateCcw className="w-3.5 h-3.5" /> Reset Defaults
            </button>
          </div>
        </div>
      </div>

      {/* Last Sign-Ins Log */}
      <div className={cardCls}>
        <div className="flex items-center justify-between gap-2 mb-4">
          <div>
            <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-[var(--accent-gold)]">
              Login Protection & Access Audit
            </p>
            <h3 className="font-serif-editorial text-2xl text-[var(--ink-primary)]">
              Last <span className="italic text-[var(--accent-gold)]">Sign-Ins Log.</span>
            </h3>
          </div>
          <span className="font-mono text-[10px] text-[var(--ink-muted)]">
            Lockout after 5 failed attempts / 15 min
          </span>
        </div>

        {signInLogs.length === 0 ? (
          <p className="text-xs text-[var(--ink-muted)]">No sign-in attempts recorded yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-[var(--border-subtle)] font-mono text-[10px] uppercase tracking-[0.14em] text-[var(--ink-muted)]">
                  <th className="py-2 pr-3">When</th>
                  <th className="py-2 pr-3">User</th>
                  <th className="py-2 pr-3">Outcome</th>
                  <th className="py-2 pr-3">Method</th>
                  <th className="py-2">IP</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {signInLogs.slice(0, 20).map((entry) => (
                  <tr key={entry.id}>
                    <td className="py-2.5 pr-3 font-mono text-[11px] text-[var(--ink-muted)] whitespace-nowrap">
                      {new Date(entry.timestamp).toLocaleString()}
                    </td>
                    <td className="py-2.5 pr-3 font-medium text-[var(--ink-primary)]">
                      {entry.username}
                    </td>
                    <td className="py-2.5 pr-3">
                      <span
                        className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-mono text-[10px] uppercase ${
                          entry.outcome === 'success'
                            ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/35'
                            : entry.outcome === 'locked_out'
                              ? 'bg-amber-500/10 text-amber-300 border border-amber-500/40'
                              : 'bg-rose-500/10 text-rose-400 border border-rose-500/35'
                        }`}
                      >
                        {entry.outcome === 'success' ? (
                          <ShieldCheck className="w-2.5 h-2.5" />
                        ) : (
                          <ShieldAlert className="w-2.5 h-2.5" />
                        )}
                        {entry.outcome.replace('_', ' ')}
                      </span>
                    </td>
                    <td className="py-2.5 pr-3 text-[var(--ink-muted)]">{entry.method}</td>
                    <td className="py-2.5 font-mono text-[11px] text-[var(--ink-muted)]">
                      {entry.ip}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Field-Level Activity Log */}
      <div className={cardCls}>
        <div className="mb-4">
          <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-[var(--accent-gold)]">
            Field-Level Change Tracking
          </p>
          <h3 className="font-serif-editorial text-2xl text-[var(--ink-primary)]">
            Admin <span className="italic text-[var(--accent-gold)]">Activity Log.</span>
          </h3>
        </div>

        {auditLogs.length === 0 ? (
          <p className="text-xs text-[var(--ink-muted)]">No activity recorded yet.</p>
        ) : (
          <div className="space-y-2.5 max-h-96 overflow-y-auto pr-1">
            {auditLogs.slice(0, 40).map((log) => (
              <div
                key={log.id}
                className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3.5 py-2.5 space-y-1.5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-md bg-[var(--accent-gold-bg)] border border-[var(--accent-gold)]/35 px-2 py-0.5 font-mono text-[10px] text-[var(--accent-gold)]">
                      {log.action}
                    </span>
                    <span className="text-xs font-medium text-[var(--ink-primary)]">
                      {log.target}
                    </span>
                    <span className="font-mono text-[10px] text-[var(--ink-muted)]">
                      by {log.actor}
                    </span>
                  </div>
                  <span className="inline-flex items-center gap-1 font-mono text-[10px] text-[var(--ink-muted)]">
                    <Clock className="w-3 h-3" /> {new Date(log.timestamp).toLocaleString()}
                  </span>
                </div>
                <p className="text-xs text-[var(--ink-muted)]">{log.detail}</p>
                {log.changedFields && log.changedFields.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {log.changedFields.map((field) => (
                      <span
                        key={field}
                        className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 py-0.5 font-mono text-[10px] text-[var(--ink-primary)]"
                      >
                        {field}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Password & 2FA Controls */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <form onSubmit={handleChangeCredentials} className={`${cardCls} space-y-3`}>
          <h4 className="font-serif-editorial text-xl text-[var(--ink-primary)] flex items-center gap-2">
            <KeyRound className="w-4 h-4 text-[var(--accent-gold)]" /> Update Username / Password
          </h4>
          <div>
            <label className={labelCls}>Current Password</label>
            <input
              type="password"
              required
              className={inputCls}
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
            />
          </div>
          <div>
            <label className={labelCls}>Username</label>
            <input
              type="text"
              required
              className={inputCls}
              value={newUsername}
              onChange={(e) => setNewUsername(e.target.value)}
            />
          </div>
          <div>
            <label className={labelCls}>New Password (optional, 10+ chars)</label>
            <input
              type="password"
              className={inputCls}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
            />
          </div>
          <div>
            <label className={labelCls}>6-Digit Authenticator Code</label>
            <input
              type="text"
              inputMode="numeric"
              required
              className={inputCls}
              value={credTotp}
              onChange={(e) => setCredTotp(e.target.value)}
            />
          </div>
          <button
            type="submit"
            className="rounded-full bg-[var(--ink-primary)] text-[var(--bg-page)] px-5 py-2 text-xs font-medium hover:opacity-90"
          >
            Save Credentials
          </button>
        </form>

        <div className={`${cardCls} space-y-4`}>
          <h4 className="font-serif-editorial text-xl text-[var(--ink-primary)] flex items-center gap-2">
            <RefreshCw className="w-4 h-4 text-[var(--accent-gold)]" /> Authenticator 2FA & Recovery Codes
          </h4>

          {!rotationData ? (
            <form onSubmit={handleRotateInit} className="space-y-2.5">
              <label className={labelCls}>Rotate 2FA Secret (enter current password)</label>
              <div className="flex gap-2">
                <input
                  type="password"
                  required
                  className={`${inputCls} flex-1`}
                  placeholder="Current password"
                  value={rotatePassword}
                  onChange={(e) => setRotatePassword(e.target.value)}
                />
                <button
                  type="submit"
                  className="rounded-xl border border-[var(--accent-gold)]/50 bg-[var(--accent-gold-bg)] px-4 py-2 text-xs font-medium text-[var(--accent-gold)] shrink-0"
                >
                  Generate QR
                </button>
              </div>
            </form>
          ) : (
            <form onSubmit={handleRotateConfirm} className="space-y-3 rounded-xl bg-[var(--bg-page)] p-3.5 border border-[var(--border-subtle)]">
              <div className="flex items-center gap-3">
                <img src={rotationData.qrDataUrl} alt="New 2FA QR" className="w-24 h-24 rounded-lg bg-white p-1" />
                <div className="text-xs space-y-1">
                  <p className="text-[var(--ink-primary)] font-medium">Scan new QR code</p>
                  <code className="block font-mono text-[10px] text-[var(--accent-gold)] break-all">
                    {rotationData.secretFormatted}
                  </code>
                </div>
              </div>
              <div className="flex gap-2">
                <input
                  type="text"
                  inputMode="numeric"
                  required
                  placeholder="6-digit code"
                  className={`${inputCls} flex-1`}
                  value={rotateTotp}
                  onChange={(e) => setRotateTotp(e.target.value)}
                />
                <button
                  type="submit"
                  className="rounded-xl bg-[var(--accent-gold)] text-[#141418] px-4 py-2 text-xs font-semibold"
                >
                  Confirm
                </button>
              </div>
            </form>
          )}

          <form onSubmit={handleRegenRecovery} className="space-y-2.5 pt-3 border-t border-[var(--border-subtle)]">
            <label className={labelCls}>
              Regenerate Recovery Codes ({security.remainingRecoveryCodes} remaining)
            </label>
            <div className="flex gap-2">
              <input
                type="text"
                inputMode="numeric"
                required
                placeholder="6-digit Authenticator code"
                className={`${inputCls} flex-1`}
                value={regenTotp}
                onChange={(e) => setRegenTotp(e.target.value)}
              />
              <button
                type="submit"
                className="rounded-xl border border-[var(--border-strong)] px-4 py-2 text-xs text-[var(--ink-primary)] hover:border-[var(--accent-gold)] shrink-0"
              >
                Regenerate
              </button>
            </div>
          </form>

          {freshCodes && (
            <div className="rounded-xl border border-[var(--accent-gold)]/45 bg-[var(--accent-gold-bg)] p-3.5 space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-mono text-[10px] uppercase text-[var(--accent-gold)]">
                  Save these 8 codes now
                </span>
                <button
                  type="button"
                  onClick={async () => {
                    await navigator.clipboard.writeText(freshCodes.join('\n'));
                    setCopiedCodes(true);
                    setTimeout(() => setCopiedCodes(false), 1800);
                  }}
                  className="inline-flex items-center gap-1 text-[11px] text-[var(--accent-gold)]"
                >
                  {copiedCodes ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                  {copiedCodes ? 'Copied' : 'Copy all'}
                </button>
              </div>
              <div className="grid grid-cols-2 gap-1.5 font-mono text-xs text-[var(--ink-primary)]">
                {freshCodes.map((c) => (
                  <span key={c} className="rounded bg-[var(--bg-page)] px-2 py-1 text-center">
                    {c}
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

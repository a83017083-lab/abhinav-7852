import React, { useEffect, useState } from 'react';
import { RefreshCw, Search, ShieldCheck } from 'lucide-react';
import { adminApiFetch } from '../api';
import {
  formatShortDate,
  statusColorClass,
  type ActivityLogItem,
  type IntegrationStatusItem,
} from '../crmTypes';
import type { AdminSecurityInfo, AuditLogEntry, SignInLogEntry, SiteContent } from '../types';
import { SecurityAndBackupsPanel } from './SecurityAndInquiries';
import { BackupCenterPanel } from './BackupCenterPanel';

export const SettingsModule: React.FC<{
  token: string;
  content: SiteContent;
  security: AdminSecurityInfo;
  auditLogs: AuditLogEntry[];
  signInLogs: SignInLogEntry[];
  onContentReplaced: (nextContent: SiteContent, audit?: AuditLogEntry) => void;
  onSecurityUpdated: (patch: Partial<AdminSecurityInfo>, audit?: AuditLogEntry) => void;
}> = (props) => {
  const [info, setInfo] = useState<{
    integrations: IntegrationStatusItem[];
    version: string;
    database: string;
    authMode: string;
  } | null>(null);

  useEffect(() => {
    void adminApiFetch<NonNullable<typeof info>>('/api/v1/settings/integrations').then(setInfo);
  }, []);

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold text-[var(--ink-primary)]">Settings & Security</h2>
        <p className="text-sm text-[var(--ink-muted)]">System health, masked integration statuses, JSON backups, password changes, and Authenticator 2FA controls.</p>
      </div>

      {info && (
        <div className="crm-card p-5 space-y-4">
          <div className="flex flex-wrap justify-between items-center gap-2 border-b border-[var(--border-subtle)] pb-3">
            <div>
              <h3 className="text-sm font-bold flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-emerald-600" /> Environment & Integrations
              </h3>
              <p className="text-xs text-[var(--ink-muted)] mt-0.5">
                {info.database} · {info.authMode} · v{info.version}
              </p>
            </div>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {info.integrations.map((item) => (
              <div key={item.key} className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] p-3.5 text-xs space-y-1.5">
                <div className="flex justify-between items-center gap-2">
                  <span className="font-semibold text-[var(--ink-primary)]">{item.label}</span>
                  <span className={`font-mono text-[10px] uppercase font-semibold ${statusColorClass(item.status)}`}>
                    {item.status === 'connected' ? 'Connected' : 'Pending config'}
                  </span>
                </div>
                <p className="text-[11px] text-[var(--ink-muted)]">{item.note}</p>
                <p className="font-mono text-[10px] text-[var(--ink-secondary)]">
                  Env: {item.envVarsRequired.join(', ')}
                </p>
              </div>
            ))}
          </div>
        </div>
      )}

      <BackupCenterPanel />

      <SecurityAndBackupsPanel
        token={props.token}
        content={props.content}
        security={props.security}
        auditLogs={props.auditLogs}
        signInLogs={props.signInLogs}
        onContentReplaced={props.onContentReplaced}
        onSecurityUpdated={props.onSecurityUpdated}
      />
    </div>
  );
};

export const ActivityLogsModule: React.FC = () => {
  const [logs, setLogs] = useState<ActivityLogItem[]>([]);
  const [q, setQ] = useState('');
  const [moduleFilter, setModuleFilter] = useState('all');
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (moduleFilter !== 'all') qs.set('module', moduleFilter);
      if (q.trim()) qs.set('q', q.trim());
      const d = await adminApiFetch<{ logs: ActivityLogItem[] }>(`/api/v1/activity-logs?${qs.toString()}`);
      setLogs(d.logs);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, [moduleFilter]);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap justify-between items-center gap-3">
        <div>
          <h2 className="text-2xl font-bold text-[var(--ink-primary)]">Activity Logs</h2>
          <p className="text-sm text-[var(--ink-muted)]">Searchable audit trail across logins, CMS updates, CRM operations, API keys, and webhooks.</p>
        </div>
        <button type="button" onClick={() => void load()} className="crm-btn-secondary">
          <RefreshCw className="w-3.5 h-3.5" /> Refresh
        </button>
      </div>

      <div className="crm-card p-3.5 flex flex-wrap gap-2.5">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="w-4 h-4 text-[var(--ink-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            className="crm-input pl-9 py-1.5 text-xs"
            placeholder="Search action, actor, detail..."
            value={q}
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && void load()}
          />
        </div>
        <select className="crm-input w-auto py-1.5 text-xs" value={moduleFilter} onChange={(e) => setModuleFilter(e.target.value)}>
          <option value="all">All Modules</option>
          <option value="leads">Leads</option>
          <option value="clients">Clients</option>
          <option value="cms">Portfolio CMS</option>
          <option value="deals">Deals</option>
          <option value="projects">Projects</option>
          <option value="invoices">Invoices</option>
          <option value="proposals">Proposals</option>
          <option value="n8n">n8n Webhooks</option>
          <option value="api">API Keys</option>
        </select>
        <button type="button" onClick={() => void load()} className="crm-btn-primary py-1.5 text-xs">Search</button>
      </div>

      <div className="crm-card overflow-x-auto">
        {loading ? (
          <p className="p-8 text-center text-xs text-[var(--ink-muted)]">Loading logs...</p>
        ) : logs.length === 0 ? (
          <p className="p-10 text-center text-xs text-[var(--ink-muted)]">No matching activity records found.</p>
        ) : (
          <table className="w-full text-left text-xs">
            <thead className="bg-[var(--bg-page)] border-b border-[var(--border-subtle)] text-[var(--ink-muted)]">
              <tr><th className="p-3">Time</th><th className="p-3">Module</th><th className="p-3">Action</th><th className="p-3">Actor</th><th className="p-3">Detail</th></tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)]">
              {logs.map((l) => (
                <tr key={l.id}>
                  <td className="p-3 font-mono text-[11px] text-[var(--ink-muted)] whitespace-nowrap">{formatShortDate(l.createdAt)}</td>
                  <td className="p-3 font-mono text-[10px] uppercase font-semibold text-[var(--accent)]">{l.module}</td>
                  <td className="p-3 font-mono text-[11px]">{l.action}</td>
                  <td className="p-3 text-[var(--ink-secondary)]">{l.actor}</td>
                  <td className="p-3 text-[var(--ink-primary)]">{l.detail}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
};

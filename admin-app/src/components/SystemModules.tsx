import React, { useEffect, useState } from 'react';
import { Bell, RefreshCw, Search, ShieldCheck } from 'lucide-react';
import { adminApiFetch } from '../api';
import {
  formatShortDate,
  statusColorClass,
  type ActivityLogItem,
  type IntegrationStatusItem,
} from '../crmTypes';
import type { AdminSecurityInfo, AuditLogEntry, SignInLogEntry, SiteContent } from '../types';
import { persistServerPreferences, type ThemeConfig } from '../theme';
import { ThemeCenter } from './ThemeCenter';
import { SecurityAndBackupsPanel } from './SecurityAndInquiries';
import { BackupCenterPanel } from './BackupCenterPanel';

export const SettingsModule: React.FC<{
  token: string;
  content: SiteContent;
  security: AdminSecurityInfo;
  auditLogs: AuditLogEntry[];
  signInLogs: SignInLogEntry[];
  themeConfig: ThemeConfig;
  onThemeChange: (next: ThemeConfig) => void;
  onThemeSave: (next: ThemeConfig) => Promise<void>;
  onContentReplaced: (nextContent: SiteContent, audit?: AuditLogEntry) => void;
  onSecurityUpdated: (patch: Partial<AdminSecurityInfo>, audit?: AuditLogEntry) => void;
}> = (props) => {
  const [info, setInfo] = useState<{
    integrations: IntegrationStatusItem[];
    version: string;
    database: string;
    authMode: string;
  } | null>(null);
  const [notifPrefs, setNotifPrefs] = useState<Record<string, boolean>>({
    leads: true,
    deals: true,
    tasks: true,
    invoices: true,
    requests: true,
    security: true,
  });
  const [notifSaved, setNotifSaved] = useState(false);

  useEffect(() => {
    void adminApiFetch<NonNullable<typeof info>>('/api/v1/settings/integrations').then(setInfo);
    void adminApiFetch<{ preferences?: { notificationPrefs?: Record<string, boolean> } }>('/api/v1/preferences')
      .then((res) => {
        if (res.preferences?.notificationPrefs) {
          setNotifPrefs((prev) => ({ ...prev, ...res.preferences!.notificationPrefs }));
        }
      })
      .catch(() => undefined);
  }, []);

  const toggleNotif = async (key: string) => {
    const next = { ...notifPrefs, [key]: !notifPrefs[key] };
    setNotifPrefs(next);
    await persistServerPreferences({ notificationPrefs: next });
    setNotifSaved(true);
    window.setTimeout(() => setNotifSaved(false), 1800);
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold text-[var(--ink-primary)]">Settings, Themes & Security</h2>
        <p className="text-sm text-[var(--ink-muted)]">Customize all 9 CRM themes (including Editorial Cinematic with video), notification alerts, masked integrations, JSON backups, password changes, and recovery codes.</p>
      </div>

      <ThemeCenter
        value={props.themeConfig}
        onChange={props.onThemeChange}
        onSave={props.onThemeSave}
      />

      <div className="crm-card p-5 space-y-3">
        <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-2.5">
          <h3 className="text-sm font-bold text-[var(--ink-primary)] flex items-center gap-1.5">
            <Bell className="w-4 h-4 text-[var(--accent)]" /> Notification Preferences
          </h3>
          {notifSaved && (
            <span className="text-[11px] font-medium text-emerald-600 dark:text-emerald-400">Saved</span>
          )}
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 text-xs">
          {[
            { key: 'leads', label: 'New Leads' },
            { key: 'deals', label: 'Deal Changes' },
            { key: 'tasks', label: 'Task Deadlines' },
            { key: 'invoices', label: 'Payments' },
            { key: 'requests', label: 'Client Requests' },
            { key: 'security', label: 'Security Events' },
          ].map((item) => (
            <label
              key={item.key}
              className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 py-2 flex items-center justify-between gap-2 cursor-pointer"
            >
              <span className="text-[var(--ink-primary)] font-medium truncate">{item.label}</span>
              <input
                type="checkbox"
                checked={notifPrefs[item.key] !== false}
                onChange={() => void toggleNotif(item.key)}
              />
            </label>
          ))}
        </div>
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
          <p className="text-sm text-[var(--ink-muted)]">Searchable audit trail across logins, CMS updates, CRM operations, team accounts, and AI OS actions.</p>
        </div>
        <button type="button" onClick={() => void load()} className="crm-btn-secondary">
          <RefreshCw className="w-3.5 h-3.5" /> Refresh
        </button>
      </div>

      <div className="crm-card p-3.5 flex flex-wrap items-center gap-2.5">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="w-4 h-4 text-[var(--ink-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            className="crm-input crm-input-sm pl-9"
            placeholder="Search action, actor, detail..."
            value={q}
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && void load()}
          />
        </div>
        <select className="crm-input crm-input-sm w-auto min-w-[140px]" value={moduleFilter} onChange={(e) => setModuleFilter(e.target.value)}>
          <option value="all">All Modules</option>
          <option value="leads">Leads</option>
          <option value="clients">Clients</option>
          <option value="cms">Portfolio CMS</option>
          <option value="deals">Deals</option>
          <option value="projects">Projects</option>
          <option value="invoices">Invoices</option>
          <option value="proposals">Proposals</option>
          <option value="campaigns">Campaigns</option>
          <option value="client-requests">Client Requests</option>
          <option value="team">Team</option>
          <option value="ai-os">AI OS</option>
        </select>
        <button type="button" onClick={() => void load()} className="crm-btn-primary crm-btn-sm">Search</button>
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

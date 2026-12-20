import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  Briefcase,
  CalendarClock,
  CheckSquare,
  FileText,
  FolderKanban,
  Globe,
  Mail,
  Plus,
  Receipt,
  RefreshCw,
  UserPlus,
  Users,
  Workflow,
} from 'lucide-react';
import { adminApiFetch } from '../api';
import {
  LEAD_STAGES,
  formatMoney,
  formatShortDate,
  statusColorClass,
  type AdminModuleId,
  type DashboardOverviewData,
} from '../crmTypes';

export const OverviewModule: React.FC<{
  onNavigate: (module: AdminModuleId) => void;
  onRefreshTrigger?: number;
}> = ({ onNavigate, onRefreshTrigger }) => {
  const [data, setData] = useState<DashboardOverviewData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await adminApiFetch<DashboardOverviewData>('/api/v1/dashboard');
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load dashboard data.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, [onRefreshTrigger]);

  if (loading && !data) {
    return (
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {Array.from({ length: 8 }).map((_, i) => (
          <div key={i} className="crm-card p-5 h-24 animate-pulse bg-[var(--bg-surface)]" />
        ))}
      </div>
    );
  }

  if (error) {
    return (
      <div className="crm-card p-6 border-rose-300 text-rose-700 dark:text-rose-400 flex items-center justify-between gap-4">
        <span className="text-sm">{error}</span>
        <button type="button" onClick={() => void load()} className="crm-btn-secondary">
          <RefreshCw className="w-3.5 h-3.5" /> Retry
        </button>
      </div>
    );
  }

  if (!data) return null;
  const s = data.stats;

  const kpis = [
    { label: 'Total Leads', value: s.totalLeads, sub: `${s.newLeads} new · ${s.qualifiedLeads} qualified`, module: 'leads' as AdminModuleId },
    { label: 'Active Clients', value: s.activeClients, sub: `${s.totalClients} total records`, module: 'clients' as AdminModuleId },
    { label: 'Active Projects', value: s.activeProjects, sub: `${s.totalProjects} total tracked`, module: 'projects' as AdminModuleId },
    { label: 'Pipeline Value', value: formatMoney(s.totalPipelineValue, 'INR'), sub: `${s.totalDeals} open/closed deals`, module: 'deals' as AdminModuleId },
    { label: 'Pending Proposals', value: s.pendingProposals, sub: 'Awaiting approval or reply', module: 'proposals' as AdminModuleId },
    { label: 'Pending Invoices', value: s.pendingInvoices, sub: 'Draft / awaiting verification', module: 'invoices' as AdminModuleId },
    { label: 'Upcoming Meetings', value: s.upcomingMeetings, sub: 'Scheduled calls', module: 'tasks' as AdminModuleId },
    { label: 'Pending Tasks', value: s.pendingTasks, sub: 'Open action items', module: 'tasks' as AdminModuleId },
  ];

  const quickActions: Array<{ label: string; icon: React.ReactNode; target: AdminModuleId }> = [
    { label: 'Add Lead', icon: <UserPlus className="w-4 h-4" />, target: 'leads' },
    { label: 'Add Client', icon: <Users className="w-4 h-4" />, target: 'clients' },
    { label: 'Create Project', icon: <FolderKanban className="w-4 h-4" />, target: 'projects' },
    { label: 'Create Task', icon: <CheckSquare className="w-4 h-4" />, target: 'tasks' },
    { label: 'Add Service', icon: <Briefcase className="w-4 h-4" />, target: 'services' },
    { label: 'Create Proposal', icon: <FileText className="w-4 h-4" />, target: 'proposals' },
    { label: 'Create Invoice', icon: <Receipt className="w-4 h-4" />, target: 'invoices' },
    { label: 'Send Email Draft', icon: <Mail className="w-4 h-4" />, target: 'communications' },
    { label: 'Open Portfolio CMS', icon: <Globe className="w-4 h-4" />, target: 'portfolio-cms' },
  ];

  const totalStageLeads = Math.max(1, Object.values(data.pipelineCounts).reduce((a, b) => a + b, 0));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-[var(--accent)] font-semibold">
            Business Operating System
          </p>
          <h2 className="text-2xl font-bold tracking-tight text-[var(--ink-primary)] mt-0.5">
            Overview
          </h2>
          <p className="text-sm text-[var(--ink-muted)] mt-0.5">
            Live database metrics across leads, clients, delivery, billing, and n8n workflows.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button type="button" onClick={() => void load()} className="crm-btn-secondary">
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} /> Refresh
          </button>
          <button type="button" onClick={() => onNavigate('leads')} className="crm-btn-primary">
            <Plus className="w-3.5 h-3.5" /> New Lead
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {kpis.map((kpi) => (
          <button
            key={kpi.label}
            type="button"
            onClick={() => onNavigate(kpi.module)}
            className="crm-card p-4 text-left hover:border-[var(--accent)] transition-colors group"
          >
            <p className="text-xs font-medium text-[var(--ink-muted)]">{kpi.label}</p>
            <p className="text-2xl font-bold text-[var(--ink-primary)] tabular-nums mt-1.5">
              {kpi.value}
            </p>
            <div className="flex items-center justify-between mt-1.5 text-xs text-[var(--ink-muted)]">
              <span>{kpi.sub}</span>
              <ArrowRight className="w-3.5 h-3.5 opacity-0 group-hover:opacity-100 text-[var(--accent)] transition-opacity" />
            </div>
          </button>
        ))}
      </div>

      {/* Quick Actions */}
      <div className="crm-card p-5">
        <h3 className="text-sm font-semibold text-[var(--ink-primary)] mb-3">Quick Actions</h3>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
          {quickActions.map((qa) => (
            <button
              key={qa.label}
              type="button"
              onClick={() => onNavigate(qa.target)}
              className="flex items-center gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 py-2.5 text-xs font-medium text-[var(--ink-primary)] hover:border-[var(--accent)] hover:bg-[var(--accent-soft)] transition-colors"
            >
              <span className="text-[var(--accent)]">{qa.icon}</span>
              <span className="truncate">{qa.label}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Lead Pipeline Funnel + Recent Inquiries */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-5 crm-card p-5">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-sm font-semibold text-[var(--ink-primary)]">Lead Pipeline Stages</h3>
            <button
              type="button"
              onClick={() => onNavigate('leads')}
              className="text-xs font-medium text-[var(--accent)] hover:underline"
            >
              Open Kanban
            </button>
          </div>
          <div className="space-y-3">
            {LEAD_STAGES.map((stage) => {
              const count = data.pipelineCounts[stage.id] ?? 0;
              const pct = s.totalLeads === 0 ? 0 : Math.round((count / totalStageLeads) * 100);
              return (
                <div key={stage.id} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-[var(--ink-secondary)]">{stage.label}</span>
                    <span className="font-mono tabular-nums text-[var(--ink-muted)]">{count}</span>
                  </div>
                  <div className="h-2 rounded-full bg-[var(--bg-surface-2)] overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all"
                      style={{ width: `${pct}%`, backgroundColor: stage.color }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="lg:col-span-7 crm-card p-5">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-sm font-semibold text-[var(--ink-primary)]">Recent Inquiries</h3>
            <button
              type="button"
              onClick={() => onNavigate('leads')}
              className="text-xs font-medium text-[var(--accent)] hover:underline"
            >
              View All
            </button>
          </div>
          {data.recentInquiries.length === 0 ? (
            <div className="py-10 text-center border border-dashed border-[var(--border-subtle)] rounded-lg">
              <p className="text-sm text-[var(--ink-muted)]">No leads recorded yet.</p>
              <p className="text-xs text-[var(--ink-muted)] mt-1">
                New submissions from your public portfolio contact form appear here automatically.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-[var(--border-subtle)] text-[var(--ink-muted)]">
                    <th className="pb-2 font-semibold">Lead</th>
                    <th className="pb-2 font-semibold">Service</th>
                    <th className="pb-2 font-semibold">Stage</th>
                    <th className="pb-2 font-semibold text-right">Date</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-subtle)]">
                  {data.recentInquiries.map((lead) => (
                    <tr key={lead.id} className="hover:bg-[var(--bg-page)]">
                      <td className="py-2.5 pr-3">
                        <p className="font-medium text-[var(--ink-primary)]">{lead.fullName}</p>
                        <p className="text-[11px] text-[var(--ink-muted)]">{lead.email}</p>
                      </td>
                      <td className="py-2.5 pr-3 text-[var(--ink-secondary)]">
                        {lead.requiredService || '—'}
                      </td>
                      <td className={`py-2.5 pr-3 font-medium capitalize ${statusColorClass(lead.status)}`}>
                        {lead.status.replace('_', ' ')}
                      </td>
                      <td className="py-2.5 text-right font-mono tabular-nums text-[var(--ink-muted)]">
                        {formatShortDate(lead.createdAt)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {/* Automation Status + Recent Activity + Comms */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <div className="crm-card p-5">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-semibold text-[var(--ink-primary)] flex items-center gap-1.5">
              <Workflow className="w-4 h-4 text-[var(--accent-purple)]" /> Integration Status
            </h3>
            <button
              type="button"
              onClick={() => onNavigate('n8n')}
              className="text-xs font-medium text-[var(--accent)] hover:underline"
            >
              Configure
            </button>
          </div>
          <div className="divide-y divide-[var(--border-subtle)]">
            {data.integrations.map((item) => (
              <div key={item.key} className="py-2.5 flex items-center justify-between gap-2 text-xs">
                <span className="text-[var(--ink-secondary)] truncate">{item.label}</span>
                <span className={`font-mono font-medium shrink-0 ${statusColorClass(item.status)}`}>
                  {item.status === 'connected' ? 'Connected' : 'Pending config'}
                </span>
              </div>
            ))}
          </div>
        </div>

        <div className="crm-card p-5">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-semibold text-[var(--ink-primary)] flex items-center gap-1.5">
              <CalendarClock className="w-4 h-4 text-[var(--accent)]" /> Recent Activity
            </h3>
            <button
              type="button"
              onClick={() => onNavigate('activity-logs')}
              className="text-xs font-medium text-[var(--accent)] hover:underline"
            >
              Audit Log
            </button>
          </div>
          {data.recentActivities.length === 0 ? (
            <p className="text-xs text-[var(--ink-muted)] py-6 text-center">No activity logged yet.</p>
          ) : (
            <div className="space-y-3">
              {data.recentActivities.slice(0, 6).map((act) => (
                <div key={act.id} className="border-l-2 border-[var(--border-strong)] pl-3 text-xs">
                  <p className="font-medium text-[var(--ink-primary)]">{act.detail || act.action}</p>
                  <p className="text-[11px] font-mono text-[var(--ink-muted)] mt-0.5">
                    {act.actor} · {formatShortDate(act.createdAt)}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="crm-card p-5">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-semibold text-[var(--ink-primary)] flex items-center gap-1.5">
              <Mail className="w-4 h-4 text-[var(--accent)]" /> Latest Communications
            </h3>
            <button
              type="button"
              onClick={() => onNavigate('communications')}
              className="text-xs font-medium text-[var(--accent)] hover:underline"
            >
              Open Center
            </button>
          </div>
          {data.latestCommunications.length === 0 ? (
            <p className="text-xs text-[var(--ink-muted)] py-6 text-center">
              No email or WhatsApp drafts yet.
            </p>
          ) : (
            <div className="divide-y divide-[var(--border-subtle)]">
              {data.latestCommunications.slice(0, 5).map((c) => (
                <div key={c.id} className="py-2.5 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-medium text-[var(--ink-primary)] truncate">
                      {c.subject || c.recipientAddress}
                    </span>
                    <span className={`font-mono text-[10px] shrink-0 ${statusColorClass(c.status)}`}>
                      {c.status.replace('_', ' ')}
                    </span>
                  </div>
                  <p className="text-[11px] text-[var(--ink-muted)] truncate mt-0.5">
                    {c.channel.toUpperCase()} · {c.recipientAddress}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowDownRight,
  ArrowRight,
  ArrowUpRight,
  BarChart3,
  Briefcase,
  CalendarClock,
  CheckSquare,
  Eye,
  EyeOff,
  FileSpreadsheet,
  FileText,
  FolderKanban,
  Globe,
  GripVertical,
  Mail,
  Maximize2,
  Minimize2,
  Minus,
  Plus,
  Receipt,
  RotateCcw,
  Save,
  SlidersHorizontal,
  UserPlus,
  Users,
  Workflow,
} from 'lucide-react';
import { adminApiFetch } from '../api';
import {
  formatMoney,
  formatShortDate,
  statusColorClass,
  type AdminModuleId,
  type DashboardOverviewData,
} from '../crmTypes';
import { persistServerPreferences } from '../theme';
import {
  BarChart,
  ChartCard,
  DonutChart,
  FunnelChart,
  HeatmapChart,
  SparklineChart,
  StackedBarChart,
  TimeSeriesChart,
} from './Charts';
import {
  DateRangeBar,
  useAnimatedNumber,
  type AnalyticsPayload,
  type DatePreset,
  type KpiDelta,
} from './analyticsTypes';

type ViewPreset = 'overview' | 'sales' | 'leads' | 'projects';

type WidgetId =
  | 'kpi-grid'
  | 'quick-actions'
  | 'lead-revenue-charts'
  | 'funnel-sources'
  | 'revenue-monthly'
  | 'recent-inquiries'
  | 'activity-heatmap'
  | 'ops-trio';

interface WidgetPref {
  id: WidgetId;
  label: string;
  visible: boolean;
  size: 'full' | 'half';
}

const DEFAULT_WIDGETS: WidgetPref[] = [
  { id: 'kpi-grid', label: '16 KPI Metrics Grid', visible: true, size: 'full' },
  { id: 'lead-revenue-charts', label: 'Leads & Revenue Trends', visible: true, size: 'full' },
  { id: 'funnel-sources', label: 'Funnel & Source Breakdown', visible: true, size: 'full' },
  { id: 'revenue-monthly', label: 'Monthly Revenue & Deal Stages', visible: true, size: 'full' },
  { id: 'quick-actions', label: 'Quick Actions', visible: true, size: 'full' },
  { id: 'recent-inquiries', label: 'Recent Inquiries Table', visible: true, size: 'half' },
  { id: 'activity-heatmap', label: '91-Day Activity Heatmap', visible: true, size: 'half' },
  { id: 'ops-trio', label: 'Integrations, Activity & Comms', visible: true, size: 'full' },
];

const VIEW_PRESET_WIDGETS: Record<ViewPreset, WidgetId[]> = {
  overview: DEFAULT_WIDGETS.map((w) => w.id),
  sales: ['kpi-grid', 'revenue-monthly', 'lead-revenue-charts', 'funnel-sources', 'recent-inquiries', 'quick-actions'],
  leads: ['kpi-grid', 'funnel-sources', 'lead-revenue-charts', 'recent-inquiries', 'activity-heatmap', 'quick-actions'],
  projects: ['kpi-grid', 'activity-heatmap', 'ops-trio', 'quick-actions', 'lead-revenue-charts'],
};

const LAYOUT_KEY = 'abhinav_crm_dashboard_layout_v2';

interface SavedLayout {
  preset: DatePreset;
  view: ViewPreset;
  widgets: WidgetPref[];
}

function loadLocalLayout(): SavedLayout {
  try {
    const raw = window.localStorage.getItem(LAYOUT_KEY);
    if (!raw) return { preset: '30d', view: 'overview', widgets: DEFAULT_WIDGETS };
    const parsed = JSON.parse(raw) as Partial<SavedLayout>;
    const validMap = new Map(DEFAULT_WIDGETS.map((w) => [w.id, w]));
    const loaded: WidgetPref[] = Array.isArray(parsed.widgets)
      ? parsed.widgets
          .filter((w): w is WidgetPref => Boolean(w && validMap.has(w.id)))
          .map((w) => ({
            id: w.id,
            label: validMap.get(w.id)!.label,
            visible: Boolean(w.visible),
            size: w.size === 'half' ? 'half' : 'full',
          }))
      : [];
    const seen = new Set(loaded.map((w) => w.id));
    for (const def of DEFAULT_WIDGETS) if (!seen.has(def.id)) loaded.push(def);
    return {
      preset: parsed.preset || '30d',
      view: parsed.view || 'overview',
      widgets: loaded,
    };
  } catch {
    return { preset: '30d', view: 'overview', widgets: DEFAULT_WIDGETS };
  }
}

const KpiCard: React.FC<{
  label: string;
  metric: KpiDelta;
  format?: 'number' | 'money' | 'percent';
  color: string;
  onClick: () => void;
}> = ({ label, metric, format = 'number', color, onClick }) => {
  const animated = useAnimatedNumber(metric.current);
  const displayVal =
    format === 'money'
      ? formatMoney(Math.round(animated), 'INR')
      : format === 'percent'
      ? `${animated.toFixed(1)}%`
      : Math.round(animated).toLocaleString('en-IN');

  const TrendIcon = metric.trend === 'up' ? ArrowUpRight : metric.trend === 'down' ? ArrowDownRight : Minus;
  const trendColor =
    metric.trend === 'up'
      ? 'text-emerald-600 dark:text-emerald-400'
      : metric.trend === 'down'
      ? 'text-rose-600 dark:text-rose-400'
      : 'text-[var(--ink-muted)]';

  return (
    <button
      type="button"
      onClick={onClick}
      className="crm-card crm-card-interactive p-3.5 text-left flex flex-col justify-between gap-1.5 group cursor-pointer"
    >
      <div className="flex items-center justify-between gap-1.5">
        <span className="text-[11px] font-medium text-[var(--ink-muted)] truncate">{label}</span>
        <span className={`inline-flex items-center gap-0.5 font-mono text-[10px] font-semibold tabular-nums shrink-0 ${trendColor}`}>
          <TrendIcon className="w-3 h-3" />
          {metric.pctChange > 0 && metric.trend === 'up' ? '+' : ''}
          {metric.pctChange}%
        </span>
      </div>
      <div className="flex items-baseline justify-between gap-2">
        <p className="text-xl font-bold tracking-tight text-[var(--ink-primary)] tabular-nums truncate">
          {displayVal}
        </p>
        <ArrowRight className="w-3.5 h-3.5 opacity-0 group-hover:opacity-100 text-[var(--accent)] transition-opacity shrink-0" />
      </div>
      <SparklineChart data={metric.sparkline} color={color} height={22} />
      <p className="text-[10px] font-mono text-[var(--ink-muted)] tabular-nums truncate">
        Prev:{' '}
        {format === 'money'
          ? formatMoney(metric.previous, 'INR')
          : format === 'percent'
          ? `${metric.previous}%`
          : metric.previous.toLocaleString('en-IN')}
      </p>
    </button>
  );
};

export const OverviewModule: React.FC<{
  onNavigate: (module: AdminModuleId) => void;
  onRefreshTrigger?: number;
}> = ({ onNavigate, onRefreshTrigger }) => {
  const initial = useMemo(() => loadLocalLayout(), []);
  const [preset, setPreset] = useState<DatePreset>(initial.preset);
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [view, setView] = useState<ViewPreset>(initial.view);
  const [widgets, setWidgets] = useState<WidgetPref[]>(initial.widgets);
  const [customizeOpen, setCustomizeOpen] = useState(false);
  const [draggingId, setDraggingId] = useState<WidgetId | null>(null);
  const [layoutSavedToast, setLayoutSavedToast] = useState<string | null>(null);

  const [overview, setOverview] = useState<DashboardOverviewData | null>(null);
  const [analytics, setAnalytics] = useState<AnalyticsPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams({ preset });
      if (preset === 'custom' && from && to) {
        qs.set('from', from);
        qs.set('to', to);
      }
      const [ov, an] = await Promise.all([
        adminApiFetch<DashboardOverviewData>('/api/v1/dashboard'),
        adminApiFetch<AnalyticsPayload>(`/api/v1/analytics?${qs.toString()}`),
      ]);
      setOverview(ov);
      setAnalytics(an);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load dashboard data.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (preset === 'custom' && (!from || !to)) return;
    void load();
  }, [onRefreshTrigger, preset, from, to]);

  const persistLayout = async (nextPreset: DatePreset, nextView: ViewPreset, nextWidgets: WidgetPref[]) => {
    const payload: SavedLayout = { preset: nextPreset, view: nextView, widgets: nextWidgets };
    try {
      window.localStorage.setItem(LAYOUT_KEY, JSON.stringify(payload));
    } catch {
      // ignore
    }
    await persistServerPreferences({ dashboardLayout: payload as unknown as Record<string, unknown> });
    setLayoutSavedToast('Dashboard layout saved.');
    window.setTimeout(() => setLayoutSavedToast(null), 2600);
  };

  const applyViewPreset = (nextView: ViewPreset) => {
    setView(nextView);
    const showSet = new Set(VIEW_PRESET_WIDGETS[nextView]);
    setWidgets((prev) => prev.map((w) => ({ ...w, visible: showSet.has(w.id) })));
  };

  const handleDropWidget = (targetId: WidgetId) => {
    if (!draggingId || draggingId === targetId) return;
    setWidgets((prev) => {
      const next = [...prev];
      const fromIdx = next.findIndex((w) => w.id === draggingId);
      const toIdx = next.findIndex((w) => w.id === targetId);
      if (fromIdx === -1 || toIdx === -1) return prev;
      const [moved] = next.splice(fromIdx, 1);
      next.splice(toIdx, 0, moved);
      return next;
    });
    setDraggingId(null);
  };

  const kpiDefs = useMemo(() => {
    if (!analytics) return [];
    const k = analytics.kpis;
    return [
      { key: 'totalLeads', label: 'Total Leads', metric: k.totalLeads, color: 'var(--chart-1)', target: 'leads' as AdminModuleId },
      { key: 'newLeads', label: 'New Leads', metric: k.newLeads, color: 'var(--chart-3)', target: 'leads' as AdminModuleId },
      { key: 'qualifiedLeads', label: 'Qualified Leads', metric: k.qualifiedLeads, color: 'var(--chart-2)', target: 'leads' as AdminModuleId },
      { key: 'convertedLeads', label: 'Converted Leads', metric: k.convertedLeads, color: 'var(--chart-4)', target: 'leads' as AdminModuleId },
      { key: 'totalClients', label: 'Total Clients', metric: k.totalClients, color: 'var(--chart-1)', target: 'clients' as AdminModuleId },
      { key: 'activeClients', label: 'Active Clients', metric: k.activeClients, color: 'var(--chart-4)', target: 'clients' as AdminModuleId },
      { key: 'totalDeals', label: 'Total Deals', metric: k.totalDeals, color: 'var(--chart-2)', target: 'deals' as AdminModuleId },
      { key: 'wonDeals', label: 'Won Deals', metric: k.wonDeals, color: 'var(--chart-4)', target: 'deals' as AdminModuleId },
      { key: 'lostDeals', label: 'Lost Deals', metric: k.lostDeals, color: 'var(--chart-6)', target: 'deals' as AdminModuleId },
      { key: 'conversionRate', label: 'Conversion Rate', metric: k.conversionRate, format: 'percent' as const, color: 'var(--chart-2)', target: 'analytics' as AdminModuleId },
      { key: 'totalRevenue', label: 'Total Revenue', metric: k.totalRevenue, format: 'money' as const, color: 'var(--chart-4)', target: 'invoices' as AdminModuleId },
      { key: 'pendingPayments', label: 'Pending Payments', metric: k.pendingPayments, format: 'money' as const, color: 'var(--chart-5)', target: 'invoices' as AdminModuleId },
      { key: 'activeProjects', label: 'Active Projects', metric: k.activeProjects, color: 'var(--chart-1)', target: 'projects' as AdminModuleId },
      { key: 'completedProjects', label: 'Completed Projects', metric: k.completedProjects, color: 'var(--chart-4)', target: 'projects' as AdminModuleId },
      { key: 'pendingTasks', label: 'Pending Tasks', metric: k.pendingTasks, color: 'var(--chart-5)', target: 'tasks' as AdminModuleId },
      { key: 'upcomingMeetings', label: 'Upcoming Meetings', metric: k.upcomingMeetings, color: 'var(--chart-3)', target: 'tasks' as AdminModuleId },
    ];
  }, [analytics]);

  const quickActions: Array<{ label: string; icon: React.ReactNode; target: AdminModuleId }> = [
    { label: 'Add Lead', icon: <UserPlus className="w-4 h-4" />, target: 'leads' },
    { label: 'Add Client', icon: <Users className="w-4 h-4" />, target: 'clients' },
    { label: 'Create Project', icon: <FolderKanban className="w-4 h-4" />, target: 'projects' },
    { label: 'Create Task', icon: <CheckSquare className="w-4 h-4" />, target: 'tasks' },
    { label: 'Add Service', icon: <Briefcase className="w-4 h-4" />, target: 'services' },
    { label: 'Create Proposal', icon: <FileText className="w-4 h-4" />, target: 'proposals' },
    { label: 'Create Invoice', icon: <Receipt className="w-4 h-4" />, target: 'invoices' },
    { label: 'Analytics Studio', icon: <BarChart3 className="w-4 h-4" />, target: 'analytics' },
    { label: 'Export Reports', icon: <FileSpreadsheet className="w-4 h-4" />, target: 'reports' },
    { label: 'Portfolio CMS', icon: <Globe className="w-4 h-4" />, target: 'portfolio-cms' },
  ];

  const renderWidget = (w: WidgetPref) => {
    if (!overview || !analytics) return null;
    switch (w.id) {
      case 'kpi-grid':
        return (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
            {kpiDefs.map((def) => (
              <KpiCard
                key={def.key}
                label={def.label}
                metric={def.metric}
                format={def.format}
                color={def.color}
                onClick={() => onNavigate(def.target)}
              />
            ))}
          </div>
        );

      case 'lead-revenue-charts':
        return (
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
            <ChartCard
              title="Leads Over Time"
              subtitle={`${analytics.range.label} · real DB capture`}
              rightSlot={
                <button
                  type="button"
                  onClick={() => onNavigate('analytics')}
                  className="text-[11px] font-medium text-[var(--accent)] hover:underline"
                >
                  Open Studio
                </button>
              }
            >
              <TimeSeriesChart
                variant="area"
                series={[
                  { id: 'leads', label: 'Leads', color: 'var(--chart-1)', data: analytics.charts.leadsOverTime },
                  { id: 'cum', label: 'Cumulative', color: 'var(--chart-2)', data: analytics.charts.leadGrowth },
                ]}
              />
            </ChartCard>

            <ChartCard
              title="Revenue Collected Trend"
              subtitle="Verified paid invoices (INR)"
            >
              <TimeSeriesChart
                variant="area"
                valueFormatter={(v) => formatMoney(v, 'INR')}
                series={[
                  { id: 'rev', label: 'Paid Revenue', color: 'var(--chart-4)', data: analytics.charts.revenueOverTime },
                  { id: 'revCum', label: 'Cumulative', color: 'var(--chart-1)', data: analytics.charts.revenueGrowth },
                ]}
              />
            </ChartCard>
          </div>
        );

      case 'funnel-sources':
        return (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            <ChartCard title="Lead Conversion Funnel" subtitle="End-to-end progression">
              <FunnelChart stages={analytics.charts.funnel} />
            </ChartCard>
            <ChartCard title="Leads by Source" subtitle="Acquisition breakdown">
              <BarChart data={analytics.charts.leadsBySource} emptyMessage="No lead sources recorded yet." />
            </ChartCard>
            <ChartCard title="Lead Status Share" subtitle="Current pipeline mix">
              <DonutChart data={analytics.charts.leadsByStatus} centerLabel="Leads" />
            </ChartCard>
          </div>
        );

      case 'revenue-monthly':
        return (
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
            <ChartCard title="Monthly Revenue (Paid vs Pending)" subtitle="Last 6 months">
              <StackedBarChart
                labels={analytics.charts.revenueByMonth.map((m) => m.label)}
                valueFormatter={(v) => formatMoney(v, 'INR')}
                seriesA={{ label: 'Paid', values: analytics.charts.revenueByMonth.map((m) => m.paid), color: 'var(--chart-4)' }}
                seriesB={{ label: 'Pending', values: analytics.charts.revenueByMonth.map((m) => m.pending), color: 'var(--chart-5)' }}
              />
            </ChartCard>
            <ChartCard title="Deals by Stage (Pipeline Value)" subtitle="Active & closed values">
              <BarChart
                data={analytics.charts.dealsByStage}
                useValue
                valueFormatter={(v) => formatMoney(v, 'INR')}
                emptyMessage="No deals created yet."
              />
            </ChartCard>
          </div>
        );

      case 'quick-actions':
        return (
          <div className="crm-card p-5">
            <h3 className="text-sm font-semibold text-[var(--ink-primary)] mb-3">Quick Actions</h3>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
              {quickActions.map((qa) => (
                <button
                  key={qa.label}
                  type="button"
                  onClick={() => onNavigate(qa.target)}
                  className="flex items-center gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 py-2.5 text-xs font-medium text-[var(--ink-primary)] hover:border-[var(--accent)] hover:bg-[var(--accent-soft)] transition-colors cursor-pointer"
                >
                  <span className="text-[var(--accent)]">{qa.icon}</span>
                  <span className="truncate">{qa.label}</span>
                </button>
              ))}
            </div>
          </div>
        );

      case 'recent-inquiries':
        return (
          <div className="crm-card p-5 h-full">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-sm font-semibold text-[var(--ink-primary)]">Recent Inquiries</h3>
              <button
                type="button"
                onClick={() => onNavigate('leads')}
                className="text-xs font-medium text-[var(--accent)] hover:underline cursor-pointer"
              >
                View All
              </button>
            </div>
            {overview.recentInquiries.length === 0 ? (
              <div className="py-10 text-center border border-dashed border-[var(--border-subtle)] rounded-lg">
                <p className="text-sm text-[var(--ink-muted)]">No leads recorded yet.</p>
                <p className="text-xs text-[var(--ink-muted)] mt-1">
                  Portfolio contact submissions appear here automatically.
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
                    {overview.recentInquiries.map((lead) => (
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
        );

      case 'activity-heatmap':
        return (
          <ChartCard title="Activity Heatmap (91 Days)" subtitle="Daily CRM & automation events" className="h-full">
            <HeatmapChart cells={analytics.charts.heatmap} />
          </ChartCard>
        );

      case 'ops-trio':
        return (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            <div className="crm-card p-5">
              <div className="flex items-center justify-between mb-3">
                <h3 className="text-sm font-semibold text-[var(--ink-primary)] flex items-center gap-1.5">
                  <Workflow className="w-4 h-4 text-[var(--accent-purple)]" /> Integration Status
                </h3>
                <button
                  type="button"
                  onClick={() => onNavigate('n8n')}
                  className="text-xs font-medium text-[var(--accent)] hover:underline cursor-pointer"
                >
                  Configure
                </button>
              </div>
              <div className="divide-y divide-[var(--border-subtle)]">
                {overview.integrations.map((item) => (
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
                  className="text-xs font-medium text-[var(--accent)] hover:underline cursor-pointer"
                >
                  Audit Log
                </button>
              </div>
              {overview.recentActivities.length === 0 ? (
                <p className="text-xs text-[var(--ink-muted)] py-6 text-center">No activity logged yet.</p>
              ) : (
                <div className="divide-y divide-[var(--border-subtle)]">
                  {overview.recentActivities.slice(0, 6).map((act) => (
                    <div key={act.id} className="py-2.5 text-xs">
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
                  className="text-xs font-medium text-[var(--accent)] hover:underline cursor-pointer"
                >
                  Open Center
                </button>
              </div>
              {overview.latestCommunications.length === 0 ? (
                <p className="text-xs text-[var(--ink-muted)] py-6 text-center">
                  No email or WhatsApp drafts yet.
                </p>
              ) : (
                <div className="divide-y divide-[var(--border-subtle)]">
                  {overview.latestCommunications.slice(0, 5).map((c) => (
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
        );
    }
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-[var(--accent)] font-semibold">
            Personal CRM Command Center
          </p>
          <h2 className="text-2xl font-bold tracking-tight text-[var(--ink-primary)] mt-0.5">
            Overview
          </h2>
          <p className="text-sm text-[var(--ink-muted)] mt-0.5">
            Live database metrics across leads, clients, deals, revenue, delivery, and automation.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 no-print">
          <button
            type="button"
            onClick={() => setCustomizeOpen((v) => !v)}
            className="crm-btn-secondary text-xs"
          >
            <SlidersHorizontal className="w-3.5 h-3.5" /> Customize
          </button>
          <button type="button" onClick={() => onNavigate('analytics')} className="crm-btn-secondary text-xs">
            <BarChart3 className="w-3.5 h-3.5" /> Analytics Studio
          </button>
          <button type="button" onClick={() => onNavigate('leads')} className="crm-btn-primary text-xs">
            <Plus className="w-3.5 h-3.5" /> New Lead
          </button>
        </div>
      </div>

      {/* View Presets + Date Range Bar */}
      <div className="flex flex-wrap items-center gap-2 no-print">
        {(['overview', 'sales', 'leads', 'projects'] as ViewPreset[]).map((vp) => (
          <button
            key={vp}
            type="button"
            onClick={() => applyViewPreset(vp)}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium capitalize transition-colors cursor-pointer ${
              view === vp
                ? 'bg-[var(--accent-soft)] text-[var(--accent)] border border-[var(--accent)]/40 font-semibold'
                : 'bg-[var(--bg-surface)] text-[var(--ink-secondary)] border border-[var(--border-subtle)] hover:text-[var(--ink-primary)]'
            }`}
          >
            {vp}
          </button>
        ))}
        {layoutSavedToast && (
          <span className="ml-auto text-xs font-medium text-emerald-600 dark:text-emerald-400">
            {layoutSavedToast}
          </span>
        )}
      </div>

      <DateRangeBar
        preset={preset}
        from={from}
        to={to}
        onPresetChange={setPreset}
        onCustomChange={(f, t) => {
          setFrom(f);
          setTo(t);
        }}
        onRefresh={() => void load()}
        loading={loading}
      />

      {/* Widget Customization Panel */}
      {customizeOpen && (
        <div className="crm-card p-4 space-y-3 crm-modal-enter no-print">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] pb-2.5">
            <div>
              <h3 className="text-sm font-bold text-[var(--ink-primary)]">Customize Dashboard Layout</h3>
              <p className="text-[11px] text-[var(--ink-muted)]">
                Drag widgets directly below to reorder, toggle visibility, or resize half/full width.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setPreset('30d');
                  setView('overview');
                  setWidgets(DEFAULT_WIDGETS);
                }}
                className="crm-btn-secondary py-1 text-xs"
              >
                <RotateCcw className="w-3.5 h-3.5" /> Reset
              </button>
              <button
                type="button"
                onClick={() => void persistLayout(preset, view, widgets)}
                className="crm-btn-primary py-1 text-xs"
              >
                <Save className="w-3.5 h-3.5" /> Save Layout
              </button>
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
            {widgets.map((w) => (
              <div
                key={w.id}
                className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-2.5 py-2 flex items-center justify-between gap-2 text-xs"
              >
                <button
                  type="button"
                  onClick={() =>
                    setWidgets((prev) =>
                      prev.map((x) => (x.id === w.id ? { ...x, visible: !x.visible } : x))
                    )
                  }
                  className="flex items-center gap-1.5 text-left min-w-0 cursor-pointer"
                >
                  {w.visible ? (
                    <Eye className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" />
                  ) : (
                    <EyeOff className="w-3.5 h-3.5 text-[var(--ink-muted)] shrink-0" />
                  )}
                  <span className={`truncate ${w.visible ? 'text-[var(--ink-primary)] font-medium' : 'text-[var(--ink-muted)] line-through'}`}>
                    {w.label}
                  </span>
                </button>
                <button
                  type="button"
                  title="Toggle half/full width"
                  onClick={() =>
                    setWidgets((prev) =>
                      prev.map((x) =>
                        x.id === w.id ? { ...x, size: x.size === 'full' ? 'half' : 'full' } : x
                      )
                    )
                  }
                  className="p-1 text-[var(--ink-muted)] hover:text-[var(--ink-primary)] cursor-pointer shrink-0"
                >
                  {w.size === 'full' ? <Minimize2 className="w-3 h-3" /> : <Maximize2 className="w-3 h-3" />}
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {error && (
        <div className="crm-card p-5 border-rose-400/60 text-rose-700 dark:text-rose-400 flex items-center justify-between gap-4">
          <span className="text-sm">{error}</span>
          <button type="button" onClick={() => void load()} className="crm-btn-secondary">
            Retry
          </button>
        </div>
      )}

      {loading && (!overview || !analytics) ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
          {Array.from({ length: 8 }).map((_, i) => (
            <div key={i} className="crm-card h-28 crm-skeleton" />
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
          {widgets
            .filter((w) => w.visible)
            .map((w) => (
              <div
                key={w.id}
                draggable={customizeOpen}
                onDragStart={() => setDraggingId(w.id)}
                onDragOver={(e) => customizeOpen && e.preventDefault()}
                onDrop={() => handleDropWidget(w.id)}
                className={`${w.size === 'half' ? 'xl:col-span-6' : 'xl:col-span-12'} min-w-0 relative ${
                  customizeOpen ? 'ring-1 ring-dashed ring-[var(--accent)]/40 rounded-xl p-1' : ''
                }`}
              >
                {customizeOpen && (
                  <div className="flex items-center gap-1 text-[10px] font-mono text-[var(--accent)] px-1 pb-1 cursor-grab">
                    <GripVertical className="w-3 h-3" /> Drag to reorder: {w.label}
                  </div>
                )}
                {renderWidget(w)}
              </div>
            ))}
        </div>
      )}
    </div>
  );
};

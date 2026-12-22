import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  ArrowDownRight,
  ArrowRight,
  ArrowUpRight,
  BarChart3,
  Briefcase,
  CalendarClock,
  CheckSquare,
  ChevronLeft,
  ChevronRight,
  FileSpreadsheet,
  FileText,
  Filter,
  FolderKanban,
  Gauge,
  Globe,
  Inbox,
  LayoutGrid,
  Mail,
  Minus,
  Plus,
  Receipt,
  TrendingUp,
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
import { EditorialHero } from './EditorialHero';

type OverviewSection =
  | 'summary'
  | 'kpis'
  | 'charts'
  | 'pipeline'
  | 'inquiries'
  | 'activity'
  | 'integrations';

interface SectionMeta {
  id: OverviewSection;
  label: string;
  description: string;
  icon: React.FC<{ className?: string }>;
  showDateBar: boolean;
}

const OVERVIEW_SECTIONS: SectionMeta[] = [
  {
    id: 'summary',
    label: 'Summary',
    description: 'Top KPIs, quick actions, and page links',
    icon: LayoutGrid,
    showDateBar: true,
  },
  {
    id: 'kpis',
    label: 'All KPIs',
    description: '16 grouped metrics with period deltas',
    icon: Gauge,
    showDateBar: true,
  },
  {
    id: 'charts',
    label: 'Charts & Trends',
    description: 'Leads, revenue & deal stage graphs',
    icon: TrendingUp,
    showDateBar: true,
  },
  {
    id: 'pipeline',
    label: 'Funnel & Sources',
    description: 'Conversion funnel, sources & status mix',
    icon: Filter,
    showDateBar: true,
  },
  {
    id: 'inquiries',
    label: 'Inquiries',
    description: 'Latest portfolio & CRM leads',
    icon: Inbox,
    showDateBar: false,
  },
  {
    id: 'activity',
    label: 'Activity',
    description: '91-day heatmap, audit feed & comms',
    icon: Activity,
    showDateBar: true,
  },
  {
    id: 'integrations',
    label: 'Integrations',
    description: 'Connected services & webhook health',
    icon: Workflow,
    showDateBar: false,
  },
];

const SECTION_STORAGE_KEY = 'abhinav_crm_overview_section_v1';
const PRESET_STORAGE_KEY = 'abhinav_crm_overview_preset_v1';

function loadSavedSection(): OverviewSection {
  try {
    const raw = window.localStorage.getItem(SECTION_STORAGE_KEY) as OverviewSection | null;
    if (raw && OVERVIEW_SECTIONS.some((s) => s.id === raw)) return raw;
  } catch {
    // ignore
  }
  return 'summary';
}

function loadSavedPreset(): DatePreset {
  try {
    const raw = window.localStorage.getItem(PRESET_STORAGE_KEY) as DatePreset | null;
    if (
      raw &&
      ['today', 'yesterday', '7d', '30d', '90d', 'this_month', 'last_month', 'this_year', 'custom'].includes(raw)
    ) {
      return raw;
    }
  } catch {
    // ignore
  }
  return '30d';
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
      : 'text-[var(--ink-secondary)]';

  return (
    <button
      type="button"
      onClick={onClick}
      className="crm-card crm-card-interactive p-4 text-left flex flex-col justify-between gap-2 group cursor-pointer"
    >
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-bold text-[var(--ink-secondary)] truncate">{label}</span>
        <span className={`inline-flex items-center gap-0.5 font-mono text-[11px] font-bold tabular-nums shrink-0 ${trendColor}`}>
          <TrendIcon className="w-3.5 h-3.5" />
          {metric.pctChange > 0 && metric.trend === 'up' ? '+' : ''}
          {metric.pctChange}%
        </span>
      </div>
      <div className="flex items-baseline justify-between gap-2">
        <p className="text-2xl font-extrabold tracking-tight text-[var(--ink-primary)] tabular-nums truncate">
          {displayVal}
        </p>
        <ArrowRight className="w-4 h-4 opacity-0 group-hover:opacity-100 text-[var(--accent)] transition-opacity shrink-0" />
      </div>
      <SparklineChart data={metric.sparkline} color={color} height={24} />
      <p className="text-[11px] font-mono font-semibold text-[var(--ink-muted)] tabular-nums truncate">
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

interface KpiDef {
  key: string;
  label: string;
  metric: KpiDelta;
  format?: 'number' | 'money' | 'percent';
  color: string;
  target: AdminModuleId;
}

export const OverviewModule: React.FC<{
  onNavigate: (module: AdminModuleId) => void;
  onRefreshTrigger?: number;
  isEditorial?: boolean;
  videoBackdrop?: boolean;
}> = ({ onNavigate, onRefreshTrigger, isEditorial = false, videoBackdrop = true }) => {
  const [section, setSection] = useState<OverviewSection>(() => loadSavedSection());
  const [sectionDir, setSectionDir] = useState<'forward' | 'back'>('forward');
  const [preset, setPreset] = useState<DatePreset>(() => loadSavedPreset());
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');

  const [overview, setOverview] = useState<DashboardOverviewData | null>(null);
  const [analytics, setAnalytics] = useState<AnalyticsPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const selectSection = (next: OverviewSection, scrollTop = false) => {
    if (next !== section) {
      const prevIdx = OVERVIEW_SECTIONS.findIndex((s) => s.id === section);
      const nextIdx = OVERVIEW_SECTIONS.findIndex((s) => s.id === next);
      setSectionDir(nextIdx >= 0 && prevIdx >= 0 && nextIdx < prevIdx ? 'back' : 'forward');
    }
    setSection(next);
    try {
      window.localStorage.setItem(SECTION_STORAGE_KEY, next);
    } catch {
      // ignore
    }
    if (scrollTop && typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const handlePresetChange = (next: DatePreset) => {
    setPreset(next);
    try {
      window.localStorage.setItem(PRESET_STORAGE_KEY, next);
    } catch {
      // ignore
    }
  };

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

  const kpiGroups = useMemo((): Array<{ title: string; subtitle: string; items: KpiDef[] }> => {
    if (!analytics) return [];
    const k = analytics.kpis;
    return [
      {
        title: 'Leads',
        subtitle: 'Inbound capture and qualification volume',
        items: [
          { key: 'totalLeads', label: 'Total Leads', metric: k.totalLeads, color: 'var(--chart-1)', target: 'leads' },
          { key: 'newLeads', label: 'New Leads', metric: k.newLeads, color: 'var(--chart-3)', target: 'leads' },
          { key: 'qualifiedLeads', label: 'Qualified Leads', metric: k.qualifiedLeads, color: 'var(--chart-2)', target: 'leads' },
          { key: 'convertedLeads', label: 'Converted Leads', metric: k.convertedLeads, color: 'var(--chart-4)', target: 'leads' },
        ],
      },
      {
        title: 'Clients & Deals',
        subtitle: 'Active accounts and pipeline outcomes',
        items: [
          { key: 'totalClients', label: 'Total Clients', metric: k.totalClients, color: 'var(--chart-1)', target: 'clients' },
          { key: 'activeClients', label: 'Active Clients', metric: k.activeClients, color: 'var(--chart-4)', target: 'clients' },
          { key: 'totalDeals', label: 'Total Deals', metric: k.totalDeals, color: 'var(--chart-2)', target: 'deals' },
          { key: 'wonDeals', label: 'Won Deals', metric: k.wonDeals, color: 'var(--chart-4)', target: 'deals' },
          { key: 'lostDeals', label: 'Lost Deals', metric: k.lostDeals, color: 'var(--chart-6)', target: 'deals' },
          { key: 'conversionRate', label: 'Conversion Rate', metric: k.conversionRate, format: 'percent', color: 'var(--chart-2)', target: 'analytics' },
        ],
      },
      {
        title: 'Revenue & Payments',
        subtitle: 'Verified collections and outstanding dues',
        items: [
          { key: 'totalRevenue', label: 'Total Revenue', metric: k.totalRevenue, format: 'money', color: 'var(--chart-4)', target: 'invoices' },
          { key: 'pendingPayments', label: 'Pending Payments', metric: k.pendingPayments, format: 'money', color: 'var(--chart-5)', target: 'invoices' },
        ],
      },
      {
        title: 'Delivery & Schedule',
        subtitle: 'Project throughput, open tasks, and meetings',
        items: [
          { key: 'activeProjects', label: 'Active Projects', metric: k.activeProjects, color: 'var(--chart-1)', target: 'projects' },
          { key: 'completedProjects', label: 'Completed Projects', metric: k.completedProjects, color: 'var(--chart-4)', target: 'projects' },
          { key: 'pendingTasks', label: 'Pending Tasks', metric: k.pendingTasks, color: 'var(--chart-5)', target: 'tasks' },
          { key: 'upcomingMeetings', label: 'Upcoming Meetings', metric: k.upcomingMeetings, color: 'var(--chart-3)', target: 'tasks' },
        ],
      },
    ];
  }, [analytics]);

  const headlineKpis = useMemo((): KpiDef[] => {
    if (!analytics) return [];
    const k = analytics.kpis;
    return [
      { key: 'totalLeads', label: 'Total Leads', metric: k.totalLeads, color: 'var(--chart-1)', target: 'leads' },
      { key: 'activeClients', label: 'Active Clients', metric: k.activeClients, color: 'var(--chart-4)', target: 'clients' },
      { key: 'totalRevenue', label: 'Total Revenue', metric: k.totalRevenue, format: 'money', color: 'var(--chart-4)', target: 'invoices' },
      { key: 'conversionRate', label: 'Conversion Rate', metric: k.conversionRate, format: 'percent', color: 'var(--chart-2)', target: 'analytics' },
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

  const activeIdx = OVERVIEW_SECTIONS.findIndex((s) => s.id === section);
  const activeMeta = OVERVIEW_SECTIONS[activeIdx] ?? OVERVIEW_SECTIONS[0];
  const prevMeta = activeIdx > 0 ? OVERVIEW_SECTIONS[activeIdx - 1] : null;
  const nextMeta = activeIdx < OVERVIEW_SECTIONS.length - 1 ? OVERVIEW_SECTIONS[activeIdx + 1] : null;

  const getTabCount = (id: OverviewSection): string | null => {
    if (id === 'kpis') return '16';
    if (id === 'inquiries' && overview) return String(overview.recentInquiries.length);
    if (id === 'integrations' && overview) {
      const connected = overview.integrations.filter((i) => i.status === 'connected').length;
      return `${connected}/${overview.integrations.length}`;
    }
    return null;
  };

  const getSectionHighlight = (id: OverviewSection): string => {
    if (!overview || !analytics) return 'View details';
    switch (id) {
      case 'kpis':
        return '16 live metrics across 4 groups';
      case 'charts':
        return `${analytics.range.label} · 4 interactive graphs`;
      case 'pipeline':
        return `${analytics.charts.leadsBySource.length} lead sources tracked`;
      case 'inquiries':
        return `${overview.recentInquiries.length} recent inquiries`;
      case 'activity':
        return `${overview.recentActivities.length} logged events`;
      case 'integrations': {
        const connected = overview.integrations.filter((i) => i.status === 'connected').length;
        return `${connected} of ${overview.integrations.length} connected`;
      }
      default:
        return '';
    }
  };

  const renderSectionContent = () => {
    if (!overview || !analytics) return null;

    const slideClass = sectionDir === 'back' ? 'crm-slide-back' : 'crm-slide-forward';

    switch (section) {
      case 'summary':
        return (
          <div key="summary" className={`space-y-5 ${slideClass}`}>
            {/* 4 Headline KPIs */}
            <div className="crm-stagger grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
              {headlineKpis.map((def) => (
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

            {/* Explore Overview Sections */}
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-base font-bold text-[var(--ink-primary)]">Overview Pages</h3>
                <span className="text-xs font-semibold text-[var(--ink-muted)]">
                  Organized into focused sections
                </span>
              </div>
              <div className="crm-stagger grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                {OVERVIEW_SECTIONS.filter((s) => s.id !== 'summary').map((s) => {
                  const Icon = s.icon;
                  return (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => selectSection(s.id, true)}
                      className="crm-card crm-card-interactive p-4 text-left flex items-start justify-between gap-3 group cursor-pointer"
                    >
                      <div className="flex items-start gap-3 min-w-0">
                        <div
                          className="w-9 h-9 rounded-lg flex items-center justify-center shrink-0 transition-transform duration-200 group-hover:scale-105"
                          style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}
                        >
                          <Icon className="w-[18px] h-[18px]" />
                        </div>
                        <div className="min-w-0">
                          <p className="text-sm font-bold text-[var(--ink-primary)] truncate">{s.label}</p>
                          <p className="text-xs font-medium text-[var(--ink-muted)] mt-0.5 leading-snug">
                            {s.description}
                          </p>
                          <p className="text-xs font-bold text-[var(--accent)] mt-2 tabular-nums">
                            {getSectionHighlight(s.id)}
                          </p>
                        </div>
                      </div>
                      <ArrowRight className="w-4 h-4 text-[var(--ink-muted)] group-hover:text-[var(--accent)] group-hover:translate-x-1 transition-all shrink-0 mt-1" />
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Quick Actions */}
            <div className="crm-card p-5">
              <h3 className="text-base font-bold text-[var(--ink-primary)] mb-3.5">Quick Actions</h3>
              <div className="crm-stagger grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
                {quickActions.map((qa) => (
                  <button
                    key={qa.label}
                    type="button"
                    onClick={() => onNavigate(qa.target)}
                    className="crm-pressable flex items-center gap-2.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3.5 py-2.5 text-sm font-semibold text-[var(--ink-primary)] hover:border-[var(--accent)] hover:bg-[var(--accent-soft)] cursor-pointer"
                  >
                    <span className="text-[var(--accent)] shrink-0">{qa.icon}</span>
                    <span className="truncate">{qa.label}</span>
                  </button>
                ))}
              </div>
            </div>
          </div>
        );

      case 'kpis':
        return (
          <div key="kpis" className={`space-y-6 ${slideClass}`}>
            {kpiGroups.map((group) => (
              <section key={group.title} className="space-y-3">
                <div>
                  <h3 className="text-base font-bold text-[var(--ink-primary)]">{group.title}</h3>
                  <p className="text-xs font-medium text-[var(--ink-muted)] mt-0.5">{group.subtitle}</p>
                </div>
                <div className="crm-stagger grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
                  {group.items.map((def) => (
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
              </section>
            ))}
          </div>
        );

      case 'charts':
        return (
          <div key="charts" className={`space-y-4 ${slideClass}`}>
            <div className="crm-stagger grid grid-cols-1 xl:grid-cols-2 gap-4">
              <ChartCard
                title="Leads Over Time"
                subtitle={`${analytics.range.label} · real DB capture`}
                rightSlot={
                  <button
                    type="button"
                    onClick={() => onNavigate('analytics')}
                    className="text-xs font-bold text-[var(--accent)] hover:underline cursor-pointer"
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

            <div className="crm-stagger grid grid-cols-1 xl:grid-cols-2 gap-4">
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
          </div>
        );

      case 'pipeline':
        return (
          <div key="pipeline" className={`crm-stagger grid grid-cols-1 lg:grid-cols-3 gap-4 ${slideClass}`}>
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

      case 'inquiries':
        return (
          <div key="inquiries" className={`crm-card p-5 ${slideClass}`}>
            <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
              <div>
                <h3 className="text-base font-bold text-[var(--ink-primary)]">Recent Inquiries</h3>
                <p className="text-xs font-medium text-[var(--ink-muted)] mt-0.5">
                  Latest contact submissions and manually captured leads
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('leads')}
                className="crm-btn-secondary crm-btn-sm"
              >
                Open Lead Management
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
            {overview.recentInquiries.length === 0 ? (
              <div className="py-12 text-center border border-dashed border-[var(--border-subtle)] rounded-lg">
                <p className="text-sm font-bold text-[var(--ink-secondary)]">No leads recorded yet.</p>
                <p className="text-xs font-medium text-[var(--ink-muted)] mt-1">
                  Portfolio contact submissions appear here automatically.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b border-[var(--border-subtle)] text-[var(--ink-secondary)] text-xs uppercase tracking-wider">
                      <th className="pb-2.5 font-bold">Lead</th>
                      <th className="pb-2.5 font-bold">Service</th>
                      <th className="pb-2.5 font-bold">Stage</th>
                      <th className="pb-2.5 font-bold text-right">Date</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border-subtle)]">
                    {overview.recentInquiries.map((lead) => (
                      <tr key={lead.id} className="hover:bg-[var(--bg-page)]">
                        <td className="py-3 pr-3">
                          <p className="font-bold text-[var(--ink-primary)]">{lead.fullName}</p>
                          <p className="text-xs font-medium text-[var(--ink-muted)]">{lead.email}</p>
                        </td>
                        <td className="py-3 pr-3 font-medium text-[var(--ink-secondary)]">
                          {lead.requiredService || '—'}
                        </td>
                        <td className={`py-3 pr-3 font-bold capitalize ${statusColorClass(lead.status)}`}>
                          {lead.status.replace('_', ' ')}
                        </td>
                        <td className="py-3 text-right font-mono text-xs font-semibold tabular-nums text-[var(--ink-muted)]">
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

      case 'activity':
        return (
          <div key="activity" className={`space-y-4 ${slideClass}`}>
            <ChartCard title="Activity Heatmap (91 Days)" subtitle="Daily CRM & automation events">
              <HeatmapChart cells={analytics.charts.heatmap} />
            </ChartCard>

            <div className="crm-stagger grid grid-cols-1 lg:grid-cols-2 gap-4">
              <div className="crm-card p-5">
                <div className="flex items-center justify-between mb-3">
                  <h3 className="text-base font-bold text-[var(--ink-primary)] flex items-center gap-2">
                    <CalendarClock className="w-4 h-4 text-[var(--accent)]" /> Recent Activity
                  </h3>
                  <button
                    type="button"
                    onClick={() => onNavigate('activity-logs')}
                    className="text-xs font-bold text-[var(--accent)] hover:underline cursor-pointer"
                  >
                    Audit Log
                  </button>
                </div>
                {overview.recentActivities.length === 0 ? (
                  <p className="text-sm font-medium text-[var(--ink-muted)] py-8 text-center">
                    No activity logged yet.
                  </p>
                ) : (
                  <div className="divide-y divide-[var(--border-subtle)]">
                    {overview.recentActivities.slice(0, 8).map((act) => (
                      <div key={act.id} className="py-2.5 text-sm">
                        <p className="font-semibold text-[var(--ink-primary)]">{act.detail || act.action}</p>
                        <p className="text-xs font-mono font-medium text-[var(--ink-muted)] mt-0.5">
                          {act.actor} · {formatShortDate(act.createdAt)}
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="crm-card p-5">
                <div className="flex items-center justify-between mb-3">
                  <h3 className="text-base font-bold text-[var(--ink-primary)] flex items-center gap-2">
                    <Mail className="w-4 h-4 text-[var(--accent)]" /> Latest Communications
                  </h3>
                  <button
                    type="button"
                    onClick={() => onNavigate('communications')}
                    className="text-xs font-bold text-[var(--accent)] hover:underline cursor-pointer"
                  >
                    Open Center
                  </button>
                </div>
                {overview.latestCommunications.length === 0 ? (
                  <p className="text-sm font-medium text-[var(--ink-muted)] py-8 text-center">
                    No email or WhatsApp drafts yet.
                  </p>
                ) : (
                  <div className="divide-y divide-[var(--border-subtle)]">
                    {overview.latestCommunications.slice(0, 8).map((c) => (
                      <div key={c.id} className="py-2.5 text-sm">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-[var(--ink-primary)] truncate">
                            {c.subject || c.recipientAddress}
                          </span>
                          <span className={`font-mono text-xs font-bold shrink-0 ${statusColorClass(c.status)}`}>
                            {c.status.replace('_', ' ')}
                          </span>
                        </div>
                        <p className="text-xs font-medium text-[var(--ink-muted)] truncate mt-0.5">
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

      case 'integrations':
        return (
          <div key="integrations" className={`crm-card p-5 ${slideClass}`}>
            <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
              <div>
                <h3 className="text-base font-bold text-[var(--ink-primary)] flex items-center gap-2">
                  <Workflow className="w-4 h-4 text-[var(--accent-purple)]" /> Integration Status
                </h3>
                <p className="text-xs font-medium text-[var(--ink-muted)] mt-0.5">
                  Live connection checks for automation, messaging, billing, and storage
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button type="button" onClick={() => onNavigate('n8n')} className="crm-btn-secondary crm-btn-sm">
                  n8n Integrations
                </button>
                <button type="button" onClick={() => onNavigate('settings')} className="crm-btn-primary crm-btn-sm">
                  Settings
                </button>
              </div>
            </div>
            <div className="crm-stagger grid grid-cols-1 md:grid-cols-2 gap-3">
              {overview.integrations.map((item) => (
                <div
                  key={item.key}
                  className="crm-pressable rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-4 py-3.5 flex items-center justify-between gap-3 hover:border-[var(--accent)]"
                >
                  <span className="text-sm font-bold text-[var(--ink-primary)] truncate">{item.label}</span>
                  <span className={`font-mono text-xs font-bold shrink-0 ${statusColorClass(item.status)}`}>
                    {item.status === 'connected' ? 'Connected' : 'Pending config'}
                  </span>
                </div>
              ))}
            </div>
          </div>
        );
    }
  };

  return (
    <div className="space-y-5">
      {isEditorial && section === 'summary' && (
        <EditorialHero
          videoEnabled={videoBackdrop}
          onNavigate={onNavigate}
          stats={
            analytics
              ? {
                  totalLeads: analytics.kpis.totalLeads.current,
                  activeClients: analytics.kpis.activeClients.current,
                  wonDeals: analytics.kpis.wonDeals.current,
                  revenueLabel: formatMoney(analytics.kpis.totalRevenue.current, 'INR'),
                }
              : undefined
          }
        />
      )}

      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="font-mono text-xs uppercase tracking-[0.12em] text-[var(--accent)] font-bold">
            Personal CRM Command Center
          </p>
          <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[var(--ink-primary)] mt-0.5">
            Overview — {activeMeta.label}
          </h2>
          <p className="text-sm font-medium text-[var(--ink-muted)] mt-1">
            {activeMeta.description}.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 no-print">
          <button type="button" onClick={() => onNavigate('analytics')} className="crm-btn-secondary">
            <BarChart3 className="w-4 h-4" /> Analytics Studio
          </button>
          <button type="button" onClick={() => onNavigate('leads')} className="crm-btn-primary">
            <Plus className="w-4 h-4" /> New Lead
          </button>
        </div>
      </div>

      {/* Section-Wise Page Navigation Tabs */}
      <div
        role="tablist"
        aria-label="Overview sections"
        className="flex items-center gap-1.5 overflow-x-auto pb-1 no-print"
      >
        {OVERVIEW_SECTIONS.map((s) => {
          const Icon = s.icon;
          const active = s.id === section;
          const count = getTabCount(s.id);
          return (
            <button
              key={s.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => selectSection(s.id)}
              className={`crm-pressable inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-sm whitespace-nowrap shrink-0 cursor-pointer border ${
                active
                  ? 'bg-[var(--accent)] text-white border-transparent font-bold shadow-sm'
                  : 'bg-[var(--bg-surface)] text-[var(--ink-secondary)] border-[var(--border-subtle)] hover:text-[var(--ink-primary)] hover:border-[var(--border-strong)] font-semibold'
              }`}
            >
              <Icon className="w-4 h-4 shrink-0" />
              <span>{s.label}</span>
              {count && (
                <span
                  className={`font-mono text-[11px] font-bold tabular-nums ${
                    active ? 'text-white/90' : 'text-[var(--ink-muted)]'
                  }`}
                >
                  {count}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {activeMeta.showDateBar && (
        <DateRangeBar
          preset={preset}
          from={from}
          to={to}
          onPresetChange={handlePresetChange}
          onCustomChange={(f, t) => {
            setFrom(f);
            setTo(t);
          }}
          onRefresh={() => void load()}
          loading={loading}
        />
      )}

      {error && (
        <div className="crm-card p-5 border-rose-400/60 text-rose-700 dark:text-rose-400 flex items-center justify-between gap-4">
          <span className="text-sm font-semibold">{error}</span>
          <button type="button" onClick={() => void load()} className="crm-btn-secondary">
            Retry
          </button>
        </div>
      )}

      {loading && (!overview || !analytics) ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
          {Array.from({ length: section === 'kpis' ? 8 : 4 }).map((_, i) => (
            <div key={i} className="crm-card h-32 crm-skeleton" />
          ))}
        </div>
      ) : (
        renderSectionContent()
      )}

      {/* Page-Wise Previous / Next Section Pager */}
      <div className="crm-card px-4 py-3 flex flex-wrap items-center justify-between gap-3 no-print">
        <button
          type="button"
          disabled={!prevMeta}
          onClick={() => prevMeta && selectSection(prevMeta.id, true)}
          className="crm-btn-secondary crm-btn-sm"
        >
          <ChevronLeft className="w-4 h-4" />
          <span>{prevMeta ? prevMeta.label : 'Start'}</span>
        </button>

        <span className="text-xs font-mono font-bold text-[var(--ink-secondary)] tabular-nums">
          Page {activeIdx + 1} of {OVERVIEW_SECTIONS.length} · {activeMeta.label}
        </span>

        <button
          type="button"
          disabled={!nextMeta}
          onClick={() => nextMeta && selectSection(nextMeta.id, true)}
          className="crm-btn-primary crm-btn-sm"
        >
          <span>{nextMeta ? nextMeta.label : 'Done'}</span>
          <ChevronRight className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
};

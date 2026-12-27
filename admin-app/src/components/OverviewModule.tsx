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
  Server,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  TrendingUp,
  UserPlus,
  Users,
} from 'lucide-react';
import { adminApiFetch } from '../api';
import { fetchServerPreferences, persistServerPreferences } from '../theme';
import {
  ROLE_LABELS,
  formatMoney,
  formatShortDate,
  statusColorClass,
  type AdminModuleId,
  type CrmRole,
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
  | 'activity';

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
  role?: CrmRole;
  displayName?: string;
  onAskAi?: (prompt?: string) => void;
}> = ({
  onNavigate,
  onRefreshTrigger,
  isEditorial = false,
  videoBackdrop = true,
  role = 'owner',
  displayName = 'Abhinav Kumar',
  onAskAi,
}) => {
  const [section, setSection] = useState<OverviewSection>(() => loadSavedSection());
  const [sectionDir, setSectionDir] = useState<'forward' | 'back'>('forward');
  const [preset, setPreset] = useState<DatePreset>(() => loadSavedPreset());
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [aiDraftPrompt, setAiDraftPrompt] = useState('');

  const [overview, setOverview] = useState<DashboardOverviewData | null>(null);
  const [analytics, setAnalytics] = useState<AnalyticsPayload | null>(null);
  const [sysHealth, setSysHealth] = useState<{
    ok: boolean;
    uptimeSeconds: number;
    database?: { connected: boolean; latencyMs: number; pool?: { totalCount?: number; idleCount?: number; waitingCount?: number } };
  } | null>(null);
  const [autoMetrics, setAutoMetrics] = useState<{
    workflowsTotal: number;
    workflowsActive: number;
    executionsTotal: number;
    executionsSucceeded: number;
    executionsFailed: number;
    avgDurationMs: number;
    queuePending: number;
    deadLetterCount: number;
    worker?: { running?: boolean; lastTickAt?: string | null };
  } | null>(null);
  const [customizeOpen, setCustomizeOpen] = useState(false);
  const [hiddenWidgets, setHiddenWidgets] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void fetchServerPreferences().then((prefs) => {
      const hidden = prefs.dashboardLayout?.hiddenOverviewWidgets;
      if (Array.isArray(hidden)) {
        setHiddenWidgets(hidden.filter((x): x is string => typeof x === 'string'));
      }
    });
  }, []);

  const toggleWidget = (widgetId: string) => {
    setHiddenWidgets((prev) => {
      const next = prev.includes(widgetId) ? prev.filter((id) => id !== widgetId) : [...prev, widgetId];
      void persistServerPreferences({ dashboardLayout: { hiddenOverviewWidgets: next } });
      return next;
    });
  };

  const isWidgetVisible = (widgetId: string) => !hiddenWidgets.includes(widgetId);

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
      const canViewAnalytics = role !== 'team_member';
      const [ov, an, healthRes, autoRes] = await Promise.all([
        adminApiFetch<DashboardOverviewData>('/api/v1/dashboard'),
        canViewAnalytics
          ? adminApiFetch<AnalyticsPayload>(`/api/v1/analytics?${qs.toString()}`).catch(() => null)
          : Promise.resolve(null),
        adminApiFetch<{
          ok: boolean;
          uptimeSeconds: number;
          database?: { connected: boolean; latencyMs: number; pool?: { totalCount?: number; idleCount?: number; waitingCount?: number } };
        }>('/api/health').catch(() => null),
        role === 'owner'
          ? adminApiFetch<{
              metrics?: {
                workflowsTotal: number;
                workflowsActive: number;
                executionsTotal: number;
                executionsSucceeded: number;
                executionsFailed: number;
                avgDurationMs: number;
                queuePending: number;
                deadLetterCount: number;
                worker?: { running?: boolean; lastTickAt?: string | null };
              };
            }>('/api/v1/automations/overview').catch(() => null)
          : Promise.resolve(null),
      ]);
      setOverview(ov);
      setAnalytics(an);
      setSysHealth(healthRes);
      setAutoMetrics(autoRes?.metrics ?? null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load dashboard data.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (preset === 'custom' && (!from || !to)) return;
    void load();
  }, [onRefreshTrigger, preset, from, to, role]);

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

  const quickActions: Array<{ label: string; icon: React.ReactNode; target: AdminModuleId; roles?: CrmRole[] }> = [
    { label: 'Add Lead', icon: <UserPlus className="w-4 h-4" />, target: 'leads', roles: ['owner', 'account_manager'] },
    { label: 'Add Client', icon: <Users className="w-4 h-4" />, target: 'clients', roles: ['owner', 'account_manager', 'finance'] },
    { label: 'Create Project', icon: <FolderKanban className="w-4 h-4" />, target: 'projects', roles: ['owner', 'account_manager', 'team_member'] },
    { label: 'Create Task', icon: <CheckSquare className="w-4 h-4" />, target: 'tasks', roles: ['owner', 'account_manager', 'team_member'] },
    { label: 'Add Service', icon: <Briefcase className="w-4 h-4" />, target: 'services', roles: ['owner', 'account_manager'] },
    { label: 'Create Proposal', icon: <FileText className="w-4 h-4" />, target: 'proposals', roles: ['owner', 'account_manager', 'finance'] },
    { label: 'Finance & Invoices', icon: <Receipt className="w-4 h-4" />, target: 'invoices', roles: ['owner', 'finance'] },
    { label: 'Analytics Studio', icon: <BarChart3 className="w-4 h-4" />, target: 'analytics', roles: ['owner', 'account_manager', 'finance'] },
    { label: 'Export Reports', icon: <FileSpreadsheet className="w-4 h-4" />, target: 'reports', roles: ['owner', 'account_manager', 'finance'] },
    { label: 'Portfolio CMS', icon: <Globe className="w-4 h-4" />, target: 'portfolio-cms', roles: ['owner'] },
  ];

  const visibleQuickActions = quickActions.filter((qa) => !qa.roles || qa.roles.includes(role));

  const visibleSections = useMemo(() => {
    if (role === 'team_member') {
      return OVERVIEW_SECTIONS.filter((s) => s.id === 'summary' || s.id === 'activity');
    }
    return OVERVIEW_SECTIONS;
  }, [role]);

  const effectiveSection = visibleSections.some((s) => s.id === section) ? section : 'summary';
  const activeIdx = visibleSections.findIndex((s) => s.id === effectiveSection);
  const activeMeta = visibleSections[activeIdx] ?? visibleSections[0];
  const prevMeta = activeIdx > 0 ? visibleSections[activeIdx - 1] : null;
  const nextMeta = activeIdx < visibleSections.length - 1 ? visibleSections[activeIdx + 1] : null;

  const getTabCount = (id: OverviewSection): string | null => {
    if (id === 'kpis') return '16';
    if (id === 'inquiries' && overview) return String(overview.recentInquiries.length);
    return null;
  };

  const getSectionHighlight = (id: OverviewSection): string => {
    if (!overview) return 'View details';
    switch (id) {
      case 'kpis':
        return '16 live metrics across 4 groups';
      case 'charts':
        return analytics ? `${analytics.range.label} · 4 interactive graphs` : 'Revenue & leads trends';
      case 'pipeline':
        return analytics ? `${analytics.charts.leadsBySource.length} lead sources tracked` : 'Conversion funnel';
      case 'inquiries':
        return `${overview.recentInquiries.length} recent inquiries`;
      case 'activity':
        return `${overview.recentActivities.length} logged events`;
      default:
        return '';
    }
  };

  const greetingText = (() => {
    const h = new Date().getHours();
    if (h < 12) return 'Good morning';
    if (h < 17) return 'Good afternoon';
    return 'Good evening';
  })();

  const todayFormatted = new Date().toLocaleDateString('en-IN', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });

  const aiPromptChips: string[] = useMemo(() => {
    if (role === 'finance') {
      return ['Which invoices are overdue?', "Give me this month's revenue summary", 'Show active retainer MRR'];
    }
    if (role === 'team_member') {
      return ['What tasks are assigned to me?', 'Show active projects', 'Any open client requests?'];
    }
    if (role === 'account_manager') {
      return ['Which deals are pending?', 'Show open client requests', 'How many active clients do I have?'];
    }
    return ['How many active clients do I have?', 'Which invoices are overdue?', "Summarize this month's revenue", 'What tasks are assigned to each team member?'];
  }, [role]);

  const renderSectionContent = () => {
    if (!overview) return null;

    const slideClass = sectionDir === 'back' ? 'crm-slide-back' : 'crm-slide-forward';

    switch (effectiveSection) {
      case 'summary':
        return (
          <div key="summary" className={`space-y-5 ${slideClass}`}>
            {/* Greeting Hero + Inline Ask Vectora AI OS Bar */}
            <div className="crm-card p-5 sm:p-6 bg-gradient-to-br from-[var(--bg-surface)] via-[var(--bg-surface)] to-[var(--accent-soft)]/50 border-[var(--border-subtle)] space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="space-y-1">
                  <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-[var(--accent)] font-bold">
                    {ROLE_LABELS[role]} Workspace · {todayFormatted}
                  </p>
                  <h3 className="text-xl sm:text-2xl font-extrabold tracking-tight text-[var(--ink-primary)]">
                    {greetingText}, {displayName}
                  </h3>
                  <p className="text-xs sm:text-sm text-[var(--ink-muted)]">
                    {role === 'finance'
                      ? `${overview.stats.pendingInvoices} pending invoice(s) · ${overview.stats.overdueInvoices ?? 0} overdue · ${formatMoney(overview.stats.retainerMrr ?? 0, 'INR')} retainer MRR.`
                      : role === 'team_member'
                      ? `${overview.stats.activeProjects} active project(s) · ${overview.stats.pendingTasks} pending task(s) · ${overview.stats.openClientRequests ?? 0} open client request(s).`
                      : `${overview.stats.activeClients} active client(s) · ${overview.stats.activeProjects} active project(s) · ${overview.stats.openClientRequests ?? 0} open request(s) · ${overview.stats.activeCampaigns ?? 0} active campaign(s).`}
                  </p>
                </div>
                {(overview.stats.pendingApprovals ?? 0) > 0 && (
                  <button
                    type="button"
                    onClick={() => onNavigate('ai-os')}
                    className="crm-btn-secondary crm-btn-sm border-amber-400/60 bg-amber-50 dark:bg-amber-950/30 text-amber-800 dark:text-amber-300 shrink-0"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    Needs you: {overview.stats.pendingApprovals} approval(s)
                  </button>
                )}
              </div>

              {onAskAi && (
                <div className="space-y-2.5">
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      const q = aiDraftPrompt.trim();
                      onAskAi(q || undefined);
                      setAiDraftPrompt('');
                    }}
                    className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2"
                  >
                    <div className="relative flex-1">
                      <Sparkles className="w-4 h-4 text-[var(--accent)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type="text"
                        value={aiDraftPrompt}
                        onChange={(e) => setAiDraftPrompt(e.target.value)}
                        placeholder="Ask Vectora AI OS about your live CRM data..."
                        className="crm-input pl-9 bg-[var(--bg-surface)]"
                      />
                    </div>
                    <button type="submit" className="crm-btn-primary shrink-0">
                      Ask AI OS <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </form>
                  <div className="flex flex-wrap gap-1.5">
                    {aiPromptChips.map((chip) => (
                      <button
                        key={chip}
                        type="button"
                        onClick={() => onAskAi(chip)}
                        className="text-[11px] font-medium px-2.5 py-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--ink-secondary)] hover:border-[var(--accent)] hover:text-[var(--accent)] cursor-pointer transition-colors"
                      >
                        {chip}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* 4 Headline KPIs (when analytics available) OR Role-scoped live stat strip */}
            {isWidgetVisible('kpis') && (headlineKpis.length > 0 ? (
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
            ) : (
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
                <button type="button" onClick={() => onNavigate('projects')} className="crm-card p-4 text-left hover:border-[var(--accent)] cursor-pointer">
                  <p className="text-xs font-bold text-[var(--ink-secondary)]">Active Projects</p>
                  <p className="text-2xl font-extrabold tabular-nums mt-1">{overview.stats.activeProjects}</p>
                </button>
                <button type="button" onClick={() => onNavigate('projects')} className="crm-card p-4 text-left hover:border-[var(--accent)] cursor-pointer">
                  <p className="text-xs font-bold text-[var(--ink-secondary)]">Completed Projects</p>
                  <p className="text-2xl font-extrabold tabular-nums mt-1">{overview.stats.completedProjects ?? 0}</p>
                </button>
                <button type="button" onClick={() => onNavigate('tasks')} className="crm-card p-4 text-left hover:border-[var(--accent)] cursor-pointer">
                  <p className="text-xs font-bold text-[var(--ink-secondary)]">Pending Tasks</p>
                  <p className="text-2xl font-extrabold tabular-nums mt-1">{overview.stats.pendingTasks}</p>
                </button>
                <button type="button" onClick={() => onNavigate('client-requests')} className="crm-card p-4 text-left hover:border-[var(--accent)] cursor-pointer">
                  <p className="text-xs font-bold text-[var(--ink-secondary)]">Open Requests</p>
                  <p className="text-2xl font-extrabold tabular-nums mt-1">{overview.stats.openClientRequests ?? 0}</p>
                </button>
              </div>
            ))}

            {/* Business Health & Finance / Operations Strip */}
            {isWidgetVisible('business') && (
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3.5">
                {(role === 'owner' || role === 'finance') && (
                  <>
                    <button type="button" onClick={() => onNavigate('invoices')} className="crm-card p-4 text-left hover:border-[var(--accent)] cursor-pointer">
                      <p className="text-[11px] font-mono uppercase text-[var(--ink-muted)]">Monthly Revenue</p>
                      <p className="text-lg font-extrabold tabular-nums text-emerald-700 dark:text-emerald-400 mt-1">
                        {formatMoney(overview.stats.monthlyRevenue ?? 0, 'INR')}
                      </p>
                      <p className="text-[11px] text-[var(--ink-muted)] mt-0.5">
                        Expenses: {formatMoney(overview.stats.monthlyExpenses ?? 0, 'INR')}
                      </p>
                    </button>
                    <button type="button" onClick={() => onNavigate('invoices')} className="crm-card p-4 text-left hover:border-[var(--accent)] cursor-pointer">
                      <p className="text-[11px] font-mono uppercase text-[var(--ink-muted)]">Active Retainer MRR</p>
                      <p className="text-lg font-extrabold tabular-nums text-[var(--accent)] mt-1">
                        {formatMoney(overview.stats.retainerMrr ?? 0, 'INR')}
                      </p>
                      <p className="text-[11px] text-[var(--ink-muted)] mt-0.5">
                        Overdue invoices: {overview.stats.overdueInvoices ?? 0}
                      </p>
                    </button>
                  </>
                )}
                <button type="button" onClick={() => onNavigate('client-requests')} className="crm-card p-4 text-left hover:border-[var(--accent)] cursor-pointer">
                  <p className="text-[11px] font-mono uppercase text-[var(--ink-muted)]">Open Client Requests</p>
                  <p className="text-lg font-extrabold tabular-nums text-[var(--ink-primary)] mt-1">
                    {overview.stats.openClientRequests ?? 0}
                  </p>
                  <p className="text-[11px] text-[var(--ink-muted)] mt-0.5">Completed projects: {overview.stats.completedProjects ?? 0}</p>
                </button>
                <button type="button" onClick={() => onNavigate('campaigns')} className="crm-card p-4 text-left hover:border-[var(--accent)] cursor-pointer">
                  <p className="text-[11px] font-mono uppercase text-[var(--ink-muted)]">Active Campaigns</p>
                  <p className="text-lg font-extrabold tabular-nums text-[var(--ink-primary)] mt-1">
                    {overview.stats.activeCampaigns ?? 0}
                  </p>
                  <p className="text-[11px] text-[var(--ink-muted)] mt-0.5">Team members: {overview.stats.teamMembersCount ?? 0}</p>
                </button>
              </div>
            )}

            {/* Live System Health & Automation Performance Widget */}
            {isWidgetVisible('health') && (sysHealth || autoMetrics) && (
              <div className="crm-card p-5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Server className="w-4 h-4 text-[var(--accent)]" />
                    <h3 className="text-base font-bold text-[var(--ink-primary)]">System Health & Automation Performance</h3>
                  </div>
                  <span className={`inline-flex items-center gap-1.5 font-mono text-[11px] font-bold px-2.5 py-0.5 rounded-full border ${
                    sysHealth?.ok && (sysHealth.database?.connected ?? true)
                      ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400'
                      : 'border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-400'
                  }`}>
                    <ShieldCheck className="w-3.5 h-3.5" />
                    {sysHealth?.ok ? 'PostgreSQL Healthy' : 'Check DB'}
                  </span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                  <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] p-3">
                    <p className="text-[10px] font-mono uppercase text-[var(--ink-muted)]">DB Latency</p>
                    <p className="text-lg font-extrabold tabular-nums text-[var(--ink-primary)] mt-0.5">
                      {sysHealth?.database?.latencyMs ?? 0} ms
                    </p>
                    <p className="text-[10px] text-[var(--ink-muted)]">
                      Pool: {sysHealth?.database?.pool?.totalCount ?? 0} total · {sysHealth?.database?.pool?.idleCount ?? 0} idle
                    </p>
                  </div>
                  <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] p-3">
                    <p className="text-[10px] font-mono uppercase text-[var(--ink-muted)]">Server Uptime</p>
                    <p className="text-lg font-extrabold tabular-nums text-[var(--ink-primary)] mt-0.5">
                      {Math.floor((sysHealth?.uptimeSeconds ?? 0) / 60)}m {(sysHealth?.uptimeSeconds ?? 0) % 60}s
                    </p>
                    <p className="text-[10px] text-[var(--ink-muted)]">
                      Worker: {autoMetrics?.worker?.running ? 'Active' : 'Idle'}
                    </p>
                  </div>
                  {autoMetrics && (
                    <>
                      <button type="button" onClick={() => onNavigate('automation-center')} className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] p-3 text-left hover:border-[var(--accent)] cursor-pointer">
                        <p className="text-[10px] font-mono uppercase text-[var(--ink-muted)]">Workflows</p>
                        <p className="text-lg font-extrabold tabular-nums text-[var(--ink-primary)] mt-0.5">
                          {autoMetrics.workflowsActive}/{autoMetrics.workflowsTotal}
                        </p>
                        <p className="text-[10px] text-[var(--ink-muted)]">
                          Queue: {autoMetrics.queuePending} pending · {autoMetrics.deadLetterCount} DLQ
                        </p>
                      </button>
                      <button type="button" onClick={() => onNavigate('execution-monitor')} className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] p-3 text-left hover:border-[var(--accent)] cursor-pointer">
                        <p className="text-[10px] font-mono uppercase text-[var(--ink-muted)]">Executions</p>
                        <p className="text-lg font-extrabold tabular-nums text-[var(--ink-primary)] mt-0.5">
                          {autoMetrics.executionsSucceeded}/{autoMetrics.executionsTotal}
                        </p>
                        <p className="text-[10px] text-[var(--ink-muted)]">
                          {autoMetrics.executionsFailed} failed · avg {autoMetrics.avgDurationMs} ms
                        </p>
                      </button>
                    </>
                  )}
                </div>
              </div>
            )}

            {/* Needs You + Team Workload Preview */}
            {isWidgetVisible('queue') && (overview.pendingProposals?.length || overview.teamWorkload?.length) ? (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                {overview.pendingProposals && overview.pendingProposals.length > 0 && (
                  <div className="crm-card p-5 space-y-3">
                    <div className="flex items-center justify-between">
                      <h3 className="text-base font-bold text-[var(--ink-primary)]">Needs You — AI Action Queue</h3>
                      <button type="button" onClick={() => onNavigate('ai-os')} className="text-xs font-bold text-[var(--accent)] hover:underline cursor-pointer">
                        Review All
                      </button>
                    </div>
                    <div className="divide-y divide-[var(--border-subtle)]">
                      {overview.pendingProposals.slice(0, 4).map((p) => (
                        <div key={p.id} className="py-2.5 flex items-center justify-between gap-2 text-xs">
                          <div className="min-w-0">
                            <p className="font-bold text-[var(--ink-primary)] truncate">{p.title}</p>
                            <p className="text-[var(--ink-muted)] truncate">{p.summary}</p>
                          </div>
                          <span className="font-mono text-[10px] uppercase font-bold text-amber-700 dark:text-amber-400 shrink-0">
                            Pending
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {role === 'owner' && overview.teamWorkload && overview.teamWorkload.length > 0 && (
                  <div className="crm-card p-5 space-y-3">
                    <div className="flex items-center justify-between">
                      <h3 className="text-base font-bold text-[var(--ink-primary)]">Team Workload Snapshot</h3>
                      <button type="button" onClick={() => onNavigate('team')} className="text-xs font-bold text-[var(--accent)] hover:underline cursor-pointer">
                        Manage Team
                      </button>
                    </div>
                    <div className="divide-y divide-[var(--border-subtle)]">
                      {overview.teamWorkload.slice(0, 5).map((m) => (
                        <div key={m.id} className="py-2.5 flex items-center justify-between gap-2 text-xs">
                          <div className="min-w-0">
                            <p className="font-bold text-[var(--ink-primary)] truncate">{m.fullName}</p>
                            <p className="text-[var(--ink-muted)] truncate">{m.jobTitle || ROLE_LABELS[(m.role as CrmRole)] || m.role}</p>
                          </div>
                          <div className="flex items-center gap-3 font-mono text-[11px] shrink-0">
                            <span className="text-[var(--ink-secondary)]">{m.openTasks} tasks</span>
                            <span className="text-[var(--accent)] font-semibold">{m.activeProjects} proj</span>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            ) : null}

            {/* Explore Overview Sections */}
            {isWidgetVisible('pages') && visibleSections.length > 1 && (
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-base font-bold text-[var(--ink-primary)]">Overview Pages</h3>
                  <span className="text-xs font-semibold text-[var(--ink-muted)]">
                    Organized into focused sections
                  </span>
                </div>
                <div className="crm-stagger grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                  {visibleSections.filter((s) => s.id !== 'summary').map((s) => {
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
            )}

            {/* Quick Actions */}
            {isWidgetVisible('quick') && (
              <div className="crm-card p-5">
                <h3 className="text-base font-bold text-[var(--ink-primary)] mb-3.5">Quick Actions</h3>
                <div className="crm-stagger grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
                  {visibleQuickActions.map((qa) => (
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
            )}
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
        if (!analytics) return null;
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
        if (!analytics) return null;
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
            {analytics && (
              <ChartCard title="Activity Heatmap (91 Days)" subtitle="Daily CRM activity events">
                <HeatmapChart cells={analytics.charts.heatmap} />
              </ChartCard>
            )}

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
          {effectiveSection === 'summary' && (
            <button
              type="button"
              onClick={() => setCustomizeOpen((v) => !v)}
              className="crm-btn-secondary"
            >
              <SlidersHorizontal className="w-4 h-4" /> Customize Widgets
            </button>
          )}
          {role !== 'team_member' && (
            <button type="button" onClick={() => onNavigate('analytics')} className="crm-btn-secondary">
              <BarChart3 className="w-4 h-4" /> Analytics Studio
            </button>
          )}
          {(role === 'owner' || role === 'account_manager') && (
            <button type="button" onClick={() => onNavigate('leads')} className="crm-btn-primary">
              <Plus className="w-4 h-4" /> New Lead
            </button>
          )}
        </div>
      </div>

      {customizeOpen && effectiveSection === 'summary' && (
        <div className="crm-card p-4 flex flex-wrap items-center gap-2 no-print">
          <span className="text-xs font-mono uppercase tracking-wider text-[var(--ink-muted)] mr-1">
            Show Widgets (saved to DB):
          </span>
          {[
            { id: 'kpis', label: 'Headline KPIs' },
            { id: 'business', label: 'Finance & Ops Strip' },
            { id: 'health', label: 'System Health & Worker' },
            { id: 'queue', label: 'AI Queue & Workload' },
            { id: 'pages', label: 'Overview Pages' },
            { id: 'quick', label: 'Quick Actions' },
          ].map((w) => {
            const visible = isWidgetVisible(w.id);
            return (
              <button
                key={w.id}
                type="button"
                onClick={() => toggleWidget(w.id)}
                className={`px-2.5 py-1 rounded-lg text-xs font-semibold border cursor-pointer transition-colors ${
                  visible
                    ? 'bg-[var(--accent)] text-white border-transparent'
                    : 'bg-[var(--bg-page)] text-[var(--ink-secondary)] border-[var(--border-subtle)]'
                }`}
              >
                {visible ? '✓ ' : '+ '}
                {w.label}
              </button>
            );
          })}
        </div>
      )}

      {/* Section-Wise Page Navigation Tabs */}
      <div
        role="tablist"
        aria-label="Overview sections"
        className="flex items-center gap-1.5 overflow-x-auto pb-1 no-print"
      >
        {visibleSections.map((s) => {
          const Icon = s.icon;
          const active = s.id === effectiveSection;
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

      {loading && !overview ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
          {Array.from({ length: effectiveSection === 'kpis' ? 8 : 4 }).map((_, i) => (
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
          Page {activeIdx + 1} of {visibleSections.length} · {activeMeta.label}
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

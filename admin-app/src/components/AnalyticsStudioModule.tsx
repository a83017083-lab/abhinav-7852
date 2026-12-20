import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  ArrowDownRight,
  ArrowUpRight,
  Download,
  Minus,
  Moon,
  Printer,
  Radio,
  Sun,
} from 'lucide-react';
import { adminApiFetch } from '../api';
import { formatMoney, type AdminModuleId } from '../crmTypes';
import {
  BarChart,
  ChartCard,
  DonutChart,
  FunnelChart,
  HeatmapChart,
  ProgressRing,
  SparklineChart,
  StackedBarChart,
  TimeSeriesChart,
  exportRowsToCsv,
} from './Charts';
import {
  DateRangeBar,
  type AnalyticsPayload,
  type DatePreset,
} from './analyticsTypes';

type ChartStyleMode = 'line' | 'area';
type FocusSection = 'all' | 'traffic' | 'sales' | 'delivery' | 'automation';

const CONSOLE_DARK_VARS: React.CSSProperties = {
  ['--bg-page' as string]: '#0E1117',
  ['--bg-surface' as string]: '#141922',
  ['--bg-surface-2' as string]: '#1E2530',
  ['--ink-primary' as string]: '#F0F4F8',
  ['--ink-secondary' as string]: '#C5D0DD',
  ['--ink-muted' as string]: '#8B97A8',
  ['--border-subtle' as string]: '#252E3C',
  ['--border-strong' as string]: '#38465C',
  ['--accent' as string]: '#60A5FA',
  ['--accent-soft' as string]: 'rgba(96, 165, 250, 0.16)',
  ['--chart-1' as string]: '#60A5FA',
  ['--chart-2' as string]: '#34D399',
  ['--chart-3' as string]: '#A78BFA',
  ['--chart-4' as string]: '#FBBF24',
  ['--chart-5' as string]: '#38BDF8',
  ['--chart-6' as string]: '#FB7185',
};

export const AnalyticsStudioModule: React.FC<{
  onNavigate?: (module: AdminModuleId) => void;
  defaultDatePreset?: DatePreset;
}> = ({ onNavigate, defaultDatePreset = '30d' }) => {
  const [preset, setPreset] = useState<DatePreset>(defaultDatePreset);
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [data, setData] = useState<AnalyticsPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [consoleSurface, setConsoleSurface] = useState<'theme' | 'studio-dark'>('theme');
  const [chartMode, setChartMode] = useState<ChartStyleMode>('area');
  const [focus, setFocus] = useState<FocusSection>('all');
  const [autoRefreshSec, setAutoRefreshSec] = useState<0 | 30 | 60>(0);
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);

  const actRef = useRef<SVGSVGElement | null>(null);
  const leadsRef = useRef<SVGSVGElement | null>(null);
  const revRef = useRef<SVGSVGElement | null>(null);
  const clientRef = useRef<SVGSVGElement | null>(null);
  const dealsRef = useRef<SVGSVGElement | null>(null);
  const monthRef = useRef<SVGSVGElement | null>(null);
  const sourceRef = useRef<SVGSVGElement | null>(null);
  const statusRef = useRef<SVGSVGElement | null>(null);
  const stageRef = useRef<SVGSVGElement | null>(null);
  const projRef = useRef<SVGSVGElement | null>(null);

  const fetchAnalytics = async () => {
    setLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams({ preset });
      if (preset === 'custom' && from && to) {
        qs.set('from', from);
        qs.set('to', to);
      }
      const res = await adminApiFetch<AnalyticsPayload>(`/api/v1/analytics?${qs.toString()}`);
      setData(res);
      setLastUpdated(new Date());
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load analytics.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (preset === 'custom' && (!from || !to)) return;
    void fetchAnalytics();
  }, [preset, from, to]);

  useEffect(() => {
    if (autoRefreshSec === 0) return;
    const id = window.setInterval(() => void fetchAnalytics(), autoRefreshSec * 1000);
    return () => window.clearInterval(id);
  }, [autoRefreshSec, preset, from, to]);

  const webhookTotal = data ? data.totals.webhookSuccess + data.totals.webhookFailed : 0;
  const webhookRate = webhookTotal > 0 ? Math.round(((data?.totals.webhookSuccess || 0) / webhookTotal) * 1000) / 10 : 100;
  const totalActivityEvents = useMemo(
    () => (data ? data.charts.activityOverTime.reduce((s, p) => s + p.value, 0) : 0),
    [data]
  );

  const handleExportAll = () => {
    if (!data) return;
    const rows = data.charts.activityOverTime.map((pt, i) => [
      pt.date,
      pt.value,
      data.charts.leadsOverTime[i]?.value ?? 0,
      data.charts.revenueOverTime[i]?.value ?? 0,
      data.charts.clientGrowth[i]?.value ?? 0,
      data.charts.dealsWonOverTime[i]?.value ?? 0,
      data.charts.projectsCompletedOverTime[i]?.value ?? 0,
    ]);
    exportRowsToCsv(
      `crm-analytics-${preset}-${new Date().toISOString().slice(0, 10)}.csv`,
      ['Date', 'Activity Events', 'Leads', 'Revenue (INR)', 'New Clients', 'Deals Won', 'Projects Completed'],
      rows
    );
  };

  const renderTrend = (pct: number, trend: 'up' | 'down' | 'flat') => {
    const color =
      trend === 'up'
        ? 'text-emerald-600 dark:text-emerald-400'
        : trend === 'down'
        ? 'text-rose-600 dark:text-rose-400'
        : 'text-[var(--ink-muted)]';
    const Icon = trend === 'up' ? ArrowUpRight : trend === 'down' ? ArrowDownRight : Minus;
    return (
      <span className={`inline-flex items-center gap-0.5 font-mono text-[11px] font-semibold tabular-nums ${color}`}>
        <Icon className="w-3 h-3" />
        {pct > 0 && trend === 'up' ? '+' : ''}
        {pct}%
      </span>
    );
  };

  const summaryMetrics = data
    ? [
        {
          label: 'Total Activity',
          value: totalActivityEvents.toLocaleString('en-IN'),
          sub: `${data.range.label}`,
          delta: data.kpis.totalLeads,
          spark: data.charts.activityOverTime.map((p) => p.value),
          color: 'var(--chart-1)',
          hideTrend: true,
        },
        {
          label: 'Leads Captured',
          value: String(data.totals.leadsInRange),
          sub: `Prev ${data.kpis.newLeads.previous} new`,
          delta: data.kpis.totalLeads,
          spark: data.kpis.totalLeads.sparkline,
          color: 'var(--chart-2)',
          target: 'leads' as AdminModuleId,
        },
        {
          label: 'Conversion Rate',
          value: `${data.kpis.conversionRate.current}%`,
          sub: `Prev ${data.kpis.conversionRate.previous}%`,
          delta: data.kpis.conversionRate,
          spark: data.kpis.conversionRate.sparkline,
          color: 'var(--chart-3)',
          target: 'deals' as AdminModuleId,
        },
        {
          label: 'Revenue Collected',
          value: formatMoney(data.kpis.totalRevenue.current, 'INR'),
          sub: `Pending ${formatMoney(data.kpis.pendingPayments.current, 'INR')}`,
          delta: data.kpis.totalRevenue,
          spark: data.kpis.totalRevenue.sparkline,
          color: 'var(--chart-4)',
          target: 'invoices' as AdminModuleId,
        },
        {
          label: 'Pipeline Value',
          value: formatMoney(data.totals.totalPipelineValue, 'INR'),
          sub: `${data.kpis.wonDeals.current} won · ${data.kpis.lostDeals.current} lost`,
          delta: data.kpis.totalDeals,
          spark: data.kpis.totalDeals.sparkline,
          color: 'var(--chart-5)',
          target: 'deals' as AdminModuleId,
        },
        {
          label: 'Webhook Success',
          value: webhookTotal > 0 ? `${webhookRate}%` : '—',
          sub: webhookTotal > 0 ? `${data.totals.webhookSuccess} ok · ${data.totals.webhookFailed} fail` : 'No events yet',
          delta: data.kpis.activeProjects,
          spark: data.charts.activityOverTime.slice(-10).map((p) => p.value),
          color: data.totals.webhookFailed > 0 ? 'var(--chart-6)' : 'var(--chart-2)',
          hideTrend: true,
          target: 'n8n' as AdminModuleId,
        },
      ]
    : [];

  return (
    <div
      className={`space-y-5 rounded-2xl transition-colors ${consoleSurface === 'studio-dark' ? 'p-4 sm:p-5 bg-[#0E1117] text-[#F0F4F8] border border-[#252E3C]' : ''}`}
      style={consoleSurface === 'studio-dark' ? CONSOLE_DARK_VARS : undefined}
    >
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-[var(--accent)] font-semibold flex items-center gap-1.5">
            <Activity className="w-3.5 h-3.5" /> Analytics Studio
          </p>
          <h2 className="text-2xl font-bold tracking-tight text-[var(--ink-primary)] mt-0.5">
            CRM & Automation Telemetry
          </h2>
          <p className="text-xs text-[var(--ink-muted)] mt-0.5">
            Real-time metrics, time-series trends, funnels, heatmaps, and reliability diagnostics from your live PostgreSQL database.
            {lastUpdated ? ` · Updated ${lastUpdated.toLocaleTimeString()}` : ''}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 no-print">
          <button
            type="button"
            onClick={() => setConsoleSurface((s) => (s === 'theme' ? 'studio-dark' : 'theme'))}
            className="crm-btn-secondary py-1.5 px-2.5 text-xs"
            title="Switch Analytics Console surface"
          >
            {consoleSurface === 'studio-dark' ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
            {consoleSurface === 'studio-dark' ? 'Use CRM Theme' : 'Console Dark'}
          </button>
          <button
            type="button"
            onClick={handleExportAll}
            disabled={!data}
            className="crm-btn-secondary py-1.5 px-2.5 text-xs"
          >
            <Download className="w-3.5 h-3.5" /> Export CSV
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="crm-btn-secondary py-1.5 px-2.5 text-xs"
          >
            <Printer className="w-3.5 h-3.5" /> Print / PDF
          </button>
        </div>
      </div>

      {/* Global Date Range + Mode Controls */}
      <DateRangeBar
        preset={preset}
        from={from}
        to={to}
        onPresetChange={setPreset}
        onCustomChange={(f, t) => {
          setFrom(f);
          setTo(t);
        }}
        onRefresh={() => void fetchAnalytics()}
        loading={loading}
        rightExtra={
          <div className="flex items-center gap-1.5">
            <div className="flex rounded-md border border-[var(--border-subtle)] overflow-hidden text-[11px]">
              <button
                type="button"
                onClick={() => setChartMode('line')}
                className={`px-2 py-1 cursor-pointer ${chartMode === 'line' ? 'bg-[var(--accent)] text-white font-semibold' : 'text-[var(--ink-muted)] hover:bg-[var(--bg-surface-2)]'}`}
              >
                Line
              </button>
              <button
                type="button"
                onClick={() => setChartMode('area')}
                className={`px-2 py-1 cursor-pointer ${chartMode === 'area' ? 'bg-[var(--accent)] text-white font-semibold' : 'text-[var(--ink-muted)] hover:bg-[var(--bg-surface-2)]'}`}
              >
                Area
              </button>
            </div>
            <button
              type="button"
              onClick={() => setAutoRefreshSec((s) => (s === 0 ? 30 : s === 30 ? 60 : 0))}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md border text-[11px] font-mono cursor-pointer ${
                autoRefreshSec > 0
                  ? 'border-emerald-500/60 text-emerald-600 dark:text-emerald-400 bg-emerald-500/10'
                  : 'border-[var(--border-subtle)] text-[var(--ink-muted)] hover:text-[var(--ink-primary)]'
              }`}
              title="Toggle live auto-refresh"
            >
              <Radio className={`w-3 h-3 ${autoRefreshSec > 0 ? 'animate-pulse' : ''}`} />
              {autoRefreshSec > 0 ? `Live ${autoRefreshSec}s` : 'Manual'}
            </button>
          </div>
        }
      />

      {/* Category Focus Filter Tabs */}
      <div className="flex flex-wrap gap-1.5 no-print">
        {(
          [
            { id: 'all', label: 'All Telemetry' },
            { id: 'traffic', label: 'Activity & Leads' },
            { id: 'sales', label: 'Revenue & Sales' },
            { id: 'delivery', label: 'Projects & Tasks' },
            { id: 'automation', label: 'Automation & Heatmap' },
          ] as Array<{ id: FocusSection; label: string }>
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setFocus(tab.id)}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
              focus === tab.id
                ? 'bg-[var(--accent-soft)] text-[var(--accent)] border border-[var(--accent)]/40 font-semibold'
                : 'bg-[var(--bg-surface)] text-[var(--ink-secondary)] border border-[var(--border-subtle)] hover:text-[var(--ink-primary)]'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {error && (
        <div className="crm-card p-4 border-rose-400/60 text-xs text-rose-600 dark:text-rose-400 flex items-center justify-between gap-2">
          <span>{error}</span>
          <button type="button" onClick={() => void fetchAnalytics()} className="crm-btn-secondary py-1 text-xs">
            Retry
          </button>
        </div>
      )}

      {loading && !data ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="crm-card h-36 crm-skeleton" />
          ))}
        </div>
      ) : data ? (
        <>
          {/* Compact Telemetry Summary Strip */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-3">
            {summaryMetrics.map((m) => (
              <button
                key={m.label}
                type="button"
                onClick={() => m.target && onNavigate?.(m.target)}
                className="crm-card crm-card-interactive p-3.5 text-left flex flex-col justify-between gap-2 cursor-pointer"
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="text-[11px] font-medium text-[var(--ink-muted)] truncate">{m.label}</span>
                  {!m.hideTrend && renderTrend(m.delta.pctChange, m.delta.trend)}
                </div>
                <p className="text-lg font-bold tracking-tight tabular-nums text-[var(--ink-primary)] truncate">
                  {m.value}
                </p>
                <SparklineChart data={m.spark} color={m.color} height={24} />
                <p className="text-[10px] font-mono text-[var(--ink-muted)] truncate">{m.sub}</p>
              </button>
            ))}
          </div>

          {/* Primary Activity + Leads + Revenue Time-Series Grid */}
          {(focus === 'all' || focus === 'traffic') && (
            <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
              <ChartCard
                title="System & CRM Activity Over Time"
                subtitle={`${data.range.label} · Grouped by ${data.range.bucketUnit}`}
                badge="LIVE"
                svgRef={actRef}
                csvHeaders={['Date', 'Events']}
                csvRows={data.charts.activityOverTime.map((p) => [p.date, p.value])}
              >
                <TimeSeriesChart
                  svgRef={actRef}
                  variant={chartMode}
                  series={[{ id: 'act', label: 'Events', color: 'var(--chart-1)', data: data.charts.activityOverTime }]}
                />
              </ChartCard>

              <ChartCard
                title="Leads Generated vs Cumulative Growth"
                subtitle="Daily capture volume overlaid with cumulative trend"
                svgRef={leadsRef}
                csvHeaders={['Date', 'New Leads', 'Cumulative']}
                csvRows={data.charts.leadsOverTime.map((p, i) => [p.date, p.value, data.charts.leadGrowth[i]?.value ?? 0])}
              >
                <TimeSeriesChart
                  svgRef={leadsRef}
                  variant={chartMode}
                  series={[
                    { id: 'leads', label: 'Leads', color: 'var(--chart-1)', data: data.charts.leadsOverTime },
                    { id: 'cum', label: 'Cumulative', color: 'var(--chart-2)', data: data.charts.leadGrowth },
                  ]}
                />
              </ChartCard>
            </div>
          )}

          {(focus === 'all' || focus === 'sales') && (
            <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
              <ChartCard
                title="Revenue Over Time & Growth Curve"
                subtitle="Verified paid invoices only (INR)"
                svgRef={revRef}
                csvHeaders={['Date', 'Revenue (INR)', 'Cumulative (INR)']}
                csvRows={data.charts.revenueOverTime.map((p, i) => [p.date, p.value, data.charts.revenueGrowth[i]?.value ?? 0])}
              >
                <TimeSeriesChart
                  svgRef={revRef}
                  variant={chartMode}
                  valueFormatter={(v) => formatMoney(v, 'INR')}
                  series={[
                    { id: 'rev', label: 'Collected', color: 'var(--chart-4)', data: data.charts.revenueOverTime },
                    { id: 'revCum', label: 'Cumulative', color: 'var(--chart-1)', data: data.charts.revenueGrowth },
                  ]}
                />
              </ChartCard>

              <ChartCard
                title="Monthly Revenue: Paid vs Pending"
                subtitle="Last 6 months comparison"
                svgRef={monthRef}
                csvHeaders={['Month', 'Paid', 'Pending']}
                csvRows={data.charts.revenueByMonth.map((m) => [m.label, m.paid, m.pending])}
              >
                <StackedBarChart
                  svgRef={monthRef}
                  labels={data.charts.revenueByMonth.map((m) => m.label)}
                  valueFormatter={(v) => formatMoney(v, 'INR')}
                  seriesA={{ label: 'Paid', values: data.charts.revenueByMonth.map((m) => m.paid), color: 'var(--chart-4)' }}
                  seriesB={{ label: 'Pending', values: data.charts.revenueByMonth.map((m) => m.pending), color: 'var(--chart-5)' }}
                />
              </ChartCard>
            </div>
          )}

          {/* Client Growth & Deal Conversion Trends */}
          {(focus === 'all' || focus === 'sales' || focus === 'traffic') && (
            <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
              <ChartCard
                title="Client Growth (New & Cumulative)"
                subtitle="Real onboarded clients"
                svgRef={clientRef}
                csvHeaders={['Date', 'New Clients', 'Total']}
                csvRows={data.charts.clientGrowth.map((p, i) => [p.date, p.value, data.charts.cumulativeClientGrowth[i]?.value ?? 0])}
              >
                <TimeSeriesChart
                  svgRef={clientRef}
                  variant={chartMode}
                  series={[
                    { id: 'newC', label: 'New Clients', color: 'var(--chart-3)', data: data.charts.clientGrowth },
                    { id: 'totC', label: 'Cumulative', color: 'var(--chart-1)', data: data.charts.cumulativeClientGrowth },
                  ]}
                />
              </ChartCard>

              <ChartCard
                title="Deals Created vs Won Trend"
                subtitle="Pipeline velocity and closing pace"
                svgRef={dealsRef}
                csvHeaders={['Date', 'Created', 'Won']}
                csvRows={data.charts.dealsCreatedOverTime.map((p, i) => [p.date, p.value, data.charts.dealsWonOverTime[i]?.value ?? 0])}
              >
                <TimeSeriesChart
                  svgRef={dealsRef}
                  variant={chartMode}
                  series={[
                    { id: 'created', label: 'Created', color: 'var(--chart-5)', data: data.charts.dealsCreatedOverTime },
                    { id: 'won', label: 'Won', color: 'var(--chart-2)', data: data.charts.dealsWonOverTime },
                  ]}
                />
              </ChartCard>
            </div>
          )}

          {/* Breakdowns: Funnel, Sources, Status, Deals, Projects */}
          {(focus === 'all' || focus === 'traffic' || focus === 'sales') && (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
              <ChartCard title="Lead Conversion Funnel" subtitle="Stage progression efficiency">
                <FunnelChart stages={data.charts.funnel} />
              </ChartCard>

              <ChartCard
                title="Leads by Source"
                subtitle="Channel acquisition breakdown"
                svgRef={sourceRef}
                csvHeaders={['Source', 'Leads']}
                csvRows={data.charts.leadsBySource.map((d) => [d.label, d.count])}
              >
                <BarChart svgRef={sourceRef} data={data.charts.leadsBySource} emptyMessage="No lead sources recorded yet." />
              </ChartCard>

              <ChartCard
                title="Lead Status Distribution"
                subtitle="Share across pipeline stages"
                svgRef={statusRef}
                csvHeaders={['Stage', 'Count']}
                csvRows={data.charts.leadsByStatus.map((d) => [d.label, d.count])}
              >
                <DonutChart svgRef={statusRef} data={data.charts.leadsByStatus} centerLabel="Leads" />
              </ChartCard>
            </div>
          )}

          {(focus === 'all' || focus === 'sales' || focus === 'delivery') && (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
              <ChartCard
                title="Deals by Stage (Value)"
                subtitle="Pipeline value distribution (INR)"
                svgRef={stageRef}
                csvHeaders={['Stage', 'Deals', 'Value']}
                csvRows={data.charts.dealsByStage.map((d) => [d.label, d.count, d.value])}
              >
                <BarChart
                  svgRef={stageRef}
                  data={data.charts.dealsByStage}
                  useValue
                  valueFormatter={(v) => formatMoney(v, 'INR')}
                  emptyMessage="No deals created yet."
                />
              </ChartCard>

              <ChartCard
                title="Projects by Status"
                subtitle="Delivery workload snapshot"
                svgRef={projRef}
                csvHeaders={['Status', 'Count']}
                csvRows={data.charts.projectsByStatus.map((d) => [d.label, d.count])}
              >
                <DonutChart svgRef={projRef} data={data.charts.projectsByStatus} centerLabel="Projects" />
              </ChartCard>

              <ChartCard title="Tasks & Progress Targets" subtitle="Completion ratios">
                <div className="space-y-4">
                  <div className="grid grid-cols-2 gap-3">
                    <ProgressRing
                      value={data.totals.avgProjectProgress}
                      label="Project Avg"
                      sublabel="Across active & done"
                      color="var(--chart-1)"
                    />
                    <ProgressRing
                      value={data.charts.tasksBreakdown.completed}
                      max={Math.max(
                        1,
                        data.charts.tasksBreakdown.completed +
                          data.charts.tasksBreakdown.inProgress +
                          data.charts.tasksBreakdown.todo
                      )}
                      label="Tasks Done"
                      sublabel={`${data.charts.tasksBreakdown.completed} completed`}
                      color="var(--chart-4)"
                    />
                  </div>
                  <div className="grid grid-cols-3 gap-2 pt-2 border-t border-[var(--border-subtle)] text-center">
                    <div>
                      <p className="text-base font-bold tabular-nums text-[var(--ink-primary)]">{data.charts.tasksBreakdown.todo}</p>
                      <p className="text-[10px] font-mono text-[var(--ink-muted)] uppercase">To Do</p>
                    </div>
                    <div>
                      <p className="text-base font-bold tabular-nums text-[var(--ink-primary)]">{data.charts.tasksBreakdown.inProgress}</p>
                      <p className="text-[10px] font-mono text-[var(--ink-muted)] uppercase">In Prog</p>
                    </div>
                    <div>
                      <p className="text-base font-bold tabular-nums text-[var(--ink-primary)]">{data.charts.tasksBreakdown.completed}</p>
                      <p className="text-[10px] font-mono text-[var(--ink-muted)] uppercase">Done</p>
                    </div>
                  </div>
                </div>
              </ChartCard>
            </div>
          )}

          {/* Client Categories, Revenue by Service & Service Performance */}
          {(focus === 'all' || focus === 'delivery' || focus === 'sales') && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <ChartCard
                title="Client Categories (Industry)"
                subtitle="Breakdown of client industries"
                csvHeaders={['Category', 'Clients']}
                csvRows={data.charts.clientCategories.map((d) => [d.label, d.count])}
              >
                <DonutChart data={data.charts.clientCategories} centerLabel="Clients" />
              </ChartCard>

              <ChartCard
                title="Performance by Service"
                subtitle="Inquiry demand & won deal revenue"
                csvHeaders={['Service', 'Inquiries']}
                csvRows={data.charts.performanceByService.map((d) => [d.label, d.count])}
              >
                {data.charts.performanceByService.length === 0 ? (
                  <p className="text-xs text-[var(--ink-muted)] py-10 text-center">No service demand recorded yet.</p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="border-b border-[var(--border-subtle)] text-[var(--ink-muted)]">
                        <tr>
                          <th className="pb-2 font-semibold">Service</th>
                          <th className="pb-2 font-semibold text-right">Leads</th>
                          <th className="pb-2 font-semibold text-right">Won Revenue</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[var(--border-subtle)]">
                        {data.charts.performanceByService.slice(0, 6).map((svc) => {
                          const rev = data.charts.revenueByService.find(
                            (r) => r.label.toLowerCase() === svc.label.toLowerCase()
                          );
                          return (
                            <tr key={svc.label}>
                              <td className="py-2 font-medium text-[var(--ink-primary)] capitalize">{svc.label}</td>
                              <td className="py-2 text-right font-mono tabular-nums text-[var(--ink-secondary)]">{svc.count}</td>
                              <td className="py-2 text-right font-mono tabular-nums text-[var(--ink-primary)]">
                                {rev ? formatMoney(rev.value, 'INR') : '—'}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </ChartCard>
            </div>
          )}

          {/* Automation Diagnostics & Activity Heatmap */}
          {(focus === 'all' || focus === 'automation') && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
              <ChartCard title="Activity Heatmap (91 Days)" subtitle="Daily CRM & automation events" className="lg:col-span-7">
                <HeatmapChart cells={data.charts.heatmap} />
              </ChartCard>

              <ChartCard title="Calendar Activity (35 Days)" subtitle="Recent 5-week rhythm" className="lg:col-span-5">
                <HeatmapChart cells={data.charts.calendarActivity} compact />
              </ChartCard>

              <ChartCard title="Webhook Reliability & Diagnostics" subtitle="n8n & automation execution health" className="lg:col-span-12">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <ProgressRing
                    value={webhookTotal > 0 ? webhookRate : 0}
                    label="Delivery Rate"
                    sublabel={webhookTotal > 0 ? `${webhookTotal} webhook events` : 'No webhooks executed yet'}
                    color={data.totals.webhookFailed > 0 ? 'var(--chart-5)' : 'var(--chart-4)'}
                  />
                  <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] p-3.5 flex flex-col justify-center">
                    <span className="text-[11px] font-mono uppercase text-[var(--ink-muted)]">Succeeded</span>
                    <span className="text-2xl font-bold tabular-nums text-emerald-600 dark:text-emerald-400 mt-1">
                      {data.totals.webhookSuccess}
                    </span>
                  </div>
                  <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] p-3.5 flex flex-col justify-center">
                    <span className="text-[11px] font-mono uppercase text-[var(--ink-muted)]">Failed / Alerts</span>
                    <span className="text-2xl font-bold tabular-nums text-rose-600 dark:text-rose-400 mt-1">
                      {data.totals.webhookFailed}
                    </span>
                  </div>
                </div>
              </ChartCard>
            </div>
          )}
        </>
      ) : null}
    </div>
  );
};

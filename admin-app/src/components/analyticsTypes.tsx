import React, { useEffect, useState } from 'react';
import { Calendar, RefreshCw } from 'lucide-react';

export type DatePreset =
  | 'today'
  | 'yesterday'
  | '7d'
  | '30d'
  | '90d'
  | 'this_month'
  | 'last_month'
  | 'this_year'
  | 'custom';

export interface KpiDelta {
  current: number;
  previous: number;
  delta: number;
  pctChange: number;
  trend: 'up' | 'down' | 'flat';
  sparkline: number[];
}

export interface TimeSeriesPoint {
  date: string;
  label: string;
  value: number;
}

export interface DistItem {
  label: string;
  key?: string;
  count: number;
  value: number;
}

export interface HeatmapPoint {
  date: string;
  count: number;
  level: 0 | 1 | 2 | 3 | 4;
}

export interface AnalyticsPayload {
  range: {
    preset: DatePreset;
    label: string;
    from: string;
    to: string;
    bucketUnit: 'day' | 'week' | 'month';
    days: number;
  };
  hasAnyData: boolean;
  kpis: {
    totalLeads: KpiDelta;
    newLeads: KpiDelta;
    qualifiedLeads: KpiDelta;
    convertedLeads: KpiDelta;
    totalClients: KpiDelta;
    activeClients: KpiDelta;
    totalDeals: KpiDelta;
    wonDeals: KpiDelta;
    lostDeals: KpiDelta;
    conversionRate: KpiDelta;
    totalRevenue: KpiDelta;
    pendingPayments: KpiDelta;
    activeProjects: KpiDelta;
    completedProjects: KpiDelta;
    pendingTasks: KpiDelta;
    upcomingMeetings: KpiDelta;
  };
  totals: {
    leadsInRange: number;
    clientsInRange: number;
    totalPipelineValue: number;
    avgProjectProgress: number;
    webhookSuccess: number;
    webhookFailed: number;
  };
  charts: {
    leadsOverTime: TimeSeriesPoint[];
    leadGrowth: TimeSeriesPoint[];
    revenueOverTime: TimeSeriesPoint[];
    revenueGrowth: TimeSeriesPoint[];
    clientGrowth: TimeSeriesPoint[];
    cumulativeClientGrowth: TimeSeriesPoint[];
    dealsWonOverTime: TimeSeriesPoint[];
    dealsCreatedOverTime: TimeSeriesPoint[];
    projectsCompletedOverTime: TimeSeriesPoint[];
    activityOverTime: TimeSeriesPoint[];
    leadsBySource: DistItem[];
    leadsByStatus: DistItem[];
    dealsByStage: DistItem[];
    projectsByStatus: DistItem[];
    clientCategories: DistItem[];
    revenueByService: DistItem[];
    performanceByService: DistItem[];
    revenueByMonth: Array<{ key: string; label: string; paid: number; pending: number }>;
    tasksBreakdown: { completed: number; inProgress: number; todo: number; cancelled: number };
    funnel: Array<{ stage: string; count: number }>;
    heatmap: HeatmapPoint[];
    calendarActivity: HeatmapPoint[];
  };
  currency: 'INR';
}

export const DATE_PRESET_OPTIONS: Array<{ id: DatePreset; short: string; label: string }> = [
  { id: 'today', short: 'Today', label: 'Today' },
  { id: 'yesterday', short: 'Yest', label: 'Yesterday' },
  { id: '7d', short: '7D', label: 'Last 7 days' },
  { id: '30d', short: '30D', label: 'Last 30 days' },
  { id: '90d', short: '90D', label: 'Last 90 days' },
  { id: 'this_month', short: 'Month', label: 'This month' },
  { id: 'last_month', short: 'Last Mo', label: 'Last month' },
  { id: 'this_year', short: 'Year', label: 'This year' },
  { id: 'custom', short: 'Custom', label: 'Custom range' },
];

export function useAnimatedNumber(target: number, durationMs = 420): number {
  const [display, setDisplay] = useState(target);
  useEffect(() => {
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced || !Number.isFinite(target)) {
      setDisplay(target);
      return;
    }
    const startVal = display;
    const startTime = performance.now();
    let raf = 0;
    const step = (now: number) => {
      const t = Math.min(1, (now - startTime) / durationMs);
      const eased = 1 - Math.pow(1 - t, 3);
      setDisplay(startVal + (target - startVal) * eased);
      if (t < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [target]);
  return display;
}

export const DateRangeBar: React.FC<{
  preset: DatePreset;
  from: string;
  to: string;
  onPresetChange: (p: DatePreset) => void;
  onCustomChange: (from: string, to: string) => void;
  onRefresh?: () => void;
  loading?: boolean;
  rightExtra?: React.ReactNode;
}> = ({ preset, from, to, onPresetChange, onCustomChange, onRefresh, loading, rightExtra }) => {
  return (
    <div className={`crm-card px-3 py-2 flex items-center justify-between gap-2 no-print ${preset === 'custom' ? 'flex-wrap' : ''}`}>
      <div className="flex items-center gap-1 overflow-x-auto min-w-0 flex-1">
        <Calendar className="w-3.5 h-3.5 text-[var(--ink-muted)] mr-1 hidden sm:inline shrink-0" />
        {DATE_PRESET_OPTIONS.map((opt) => {
          const active = preset === opt.id;
          return (
            <button
              key={opt.id}
              type="button"
              onClick={() => onPresetChange(opt.id)}
              title={opt.label}
              className={`crm-pressable px-3 py-1.5 rounded-md text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer ${
                active
                  ? 'bg-[var(--accent)] text-white'
                  : 'text-[var(--ink-secondary)] hover:bg-[var(--bg-surface-2)] hover:text-[var(--ink-primary)]'
              }`}
            >
              {opt.short}
            </button>
          );
        })}
      </div>

      <div className="flex items-center gap-2 shrink-0">
        {preset === 'custom' && (
          <div className="flex items-center gap-1.5 text-[11px]">
            <input
              type="date"
              value={from}
              onChange={(e) => onCustomChange(e.target.value, to)}
              className="crm-input crm-input-sm w-auto min-w-[132px]"
            />
            <span className="text-[var(--ink-muted)]">to</span>
            <input
              type="date"
              value={to}
              onChange={(e) => onCustomChange(from, e.target.value)}
              className="crm-input crm-input-sm w-auto min-w-[132px]"
            />
          </div>
        )}
        {rightExtra}
        {onRefresh && (
          <button
            type="button"
            onClick={onRefresh}
            className="crm-btn-secondary crm-btn-sm"
            title="Refresh analytics"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span className="hidden sm:inline">Refresh</span>
          </button>
        )}
      </div>
    </div>
  );
};

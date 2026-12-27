import { csvEscapeCell } from './crmHelpers.ts';

export const DATE_PRESETS = [
  'today',
  'yesterday',
  '7d',
  '30d',
  '90d',
  'this_month',
  'last_month',
  'this_year',
  'custom',
] as const;

export type DatePreset = (typeof DATE_PRESETS)[number];

export type BucketUnit = 'day' | 'week' | 'month';

export interface ResolvedDateRange {
  preset: DatePreset;
  label: string;
  start: Date;
  end: Date;
  prevStart: Date;
  prevEnd: Date;
  bucketUnit: BucketUnit;
  days: number;
}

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

export interface HeatmapCell {
  date: string;
  count: number;
  level: 0 | 1 | 2 | 3 | 4;
}

const DAY_MS = 86_400_000;

function startOfUtcDay(d: Date): Date {
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), 0, 0, 0, 0));
}

function endOfUtcDay(d: Date): Date {
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), 23, 59, 59, 999));
}

function parseDateInput(raw?: string | null): Date | null {
  if (!raw || !raw.trim()) return null;
  const parsed = new Date(raw.trim());
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

export function resolveDateRange(
  rawPreset?: string | null,
  rawFrom?: string | null,
  rawTo?: string | null,
  now: Date = new Date()
): ResolvedDateRange {
  const preset: DatePreset = DATE_PRESETS.includes(rawPreset as DatePreset)
    ? (rawPreset as DatePreset)
    : '30d';

  const todayStart = startOfUtcDay(now);
  const todayEnd = endOfUtcDay(now);

  let start: Date;
  let end: Date;
  let label: string;

  switch (preset) {
    case 'today':
      start = todayStart;
      end = todayEnd;
      label = 'Today';
      break;
    case 'yesterday': {
      const y = new Date(todayStart.getTime() - DAY_MS);
      start = y;
      end = endOfUtcDay(y);
      label = 'Yesterday';
      break;
    }
    case '7d':
      start = new Date(todayStart.getTime() - 6 * DAY_MS);
      end = todayEnd;
      label = 'Last 7 days';
      break;
    case '90d':
      start = new Date(todayStart.getTime() - 89 * DAY_MS);
      end = todayEnd;
      label = 'Last 90 days';
      break;
    case 'this_month':
      start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1, 0, 0, 0, 0));
      end = todayEnd;
      label = 'This month';
      break;
    case 'last_month': {
      const firstLast = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, 1, 0, 0, 0, 0));
      const lastLast = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 0, 23, 59, 59, 999));
      start = firstLast;
      end = lastLast;
      label = 'Last month';
      break;
    }
    case 'this_year':
      start = new Date(Date.UTC(now.getUTCFullYear(), 0, 1, 0, 0, 0, 0));
      end = todayEnd;
      label = 'This year';
      break;
    case 'custom': {
      const parsedFrom = parseDateInput(rawFrom);
      const parsedTo = parseDateInput(rawTo);
      if (parsedFrom && parsedTo) {
        const orderedStart = parsedFrom.getTime() <= parsedTo.getTime() ? parsedFrom : parsedTo;
        const orderedEnd = parsedFrom.getTime() <= parsedTo.getTime() ? parsedTo : parsedFrom;
        start = startOfUtcDay(orderedStart);
        end = endOfUtcDay(orderedEnd);
        label = `${start.toISOString().slice(0, 10)} – ${end.toISOString().slice(0, 10)}`;
      } else {
        start = new Date(todayStart.getTime() - 29 * DAY_MS);
        end = todayEnd;
        label = 'Last 30 days';
      }
      break;
    }
    case '30d':
    default:
      start = new Date(todayStart.getTime() - 29 * DAY_MS);
      end = todayEnd;
      label = 'Last 30 days';
      break;
  }

  const spanMs = Math.max(DAY_MS, end.getTime() - start.getTime() + 1);
  const days = Math.max(1, Math.round(spanMs / DAY_MS));
  let prevStart: Date;
  let prevEnd: Date;
  if (preset === 'last_month') {
    prevStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 2, 1, 0, 0, 0, 0));
    prevEnd = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, 0, 23, 59, 59, 999));
  } else {
    prevEnd = new Date(start.getTime() - 1);
    prevStart = new Date(prevEnd.getTime() - spanMs + 1);
  }
  const bucketUnit: BucketUnit = days <= 35 ? 'day' : days <= 120 ? 'week' : 'month';

  return { preset, label, start, end, prevStart, prevEnd, bucketUnit, days };
}

export function isInRange(value: Date | string | null | undefined, start: Date, end: Date): boolean {
  if (!value) return false;
  const ms = value instanceof Date ? value.getTime() : Date.parse(value);
  if (Number.isNaN(ms)) return false;
  return ms >= start.getTime() && ms <= end.getTime();
}

export function computeDelta(current: number, previous: number, sparkline: number[] = []): KpiDelta {
  const safeCurrent = Number.isFinite(current) ? current : 0;
  const safePrev = Number.isFinite(previous) ? previous : 0;
  const delta = Math.round((safeCurrent - safePrev) * 100) / 100;
  let pctChange = 0;
  if (safePrev === 0) {
    pctChange = safeCurrent > 0 ? 100 : 0;
  } else {
    pctChange = Math.round(((safeCurrent - safePrev) / Math.abs(safePrev)) * 1000) / 10;
  }
  const trend: 'up' | 'down' | 'flat' = delta > 0 ? 'up' : delta < 0 ? 'down' : 'flat';
  return { current: safeCurrent, previous: safePrev, delta, pctChange, trend, sparkline };
}

function formatDayKey(d: Date): string {
  return d.toISOString().slice(0, 10);
}

function formatShortLabel(key: string, unit: BucketUnit): string {
  if (unit === 'month') {
    const [y, m] = key.split('-').map(Number);
    const dt = new Date(Date.UTC(y, (m || 1) - 1, 1));
    return dt.toLocaleDateString('en-US', { month: 'short', year: '2-digit', timeZone: 'UTC' });
  }
  const dt = new Date(`${key}T00:00:00Z`);
  if (Number.isNaN(dt.getTime())) return key;
  return dt.toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
}

function bucketKeyForDate(d: Date, unit: BucketUnit): string {
  if (unit === 'month') {
    return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
  }
  if (unit === 'week') {
    const day = d.getUTCDay();
    const diff = day === 0 ? -6 : 1 - day; // Monday start
    const monday = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + diff));
    return formatDayKey(monday);
  }
  return formatDayKey(d);
}

export function generateBuckets(range: ResolvedDateRange): string[] {
  const keys: string[] = [];
  const seen = new Set<string>();
  const cursor = new Date(range.start.getTime());
  const limitMs = range.end.getTime();
  while (cursor.getTime() <= limitMs && keys.length < 400) {
    const key = bucketKeyForDate(cursor, range.bucketUnit);
    if (!seen.has(key)) {
      seen.add(key);
      keys.push(key);
    }
    if (range.bucketUnit === 'month') {
      cursor.setUTCMonth(cursor.getUTCMonth() + 1, 1);
    } else if (range.bucketUnit === 'week') {
      cursor.setUTCDate(cursor.getUTCDate() + 7);
    } else {
      cursor.setUTCDate(cursor.getUTCDate() + 1);
    }
  }
  const endKey = bucketKeyForDate(range.end, range.bucketUnit);
  if (!seen.has(endKey)) keys.push(endKey);
  return keys;
}

export function buildTimeSeries<T>(
  rows: T[],
  getDate: (row: T) => Date | string | null | undefined,
  getValue: (row: T) => number,
  range: ResolvedDateRange
): TimeSeriesPoint[] {
  const keys = generateBuckets(range);
  const map = new Map<string, number>();
  for (const k of keys) map.set(k, 0);

  for (const row of rows) {
    const raw = getDate(row);
    if (!raw) continue;
    const dt = raw instanceof Date ? raw : new Date(raw);
    if (Number.isNaN(dt.getTime())) continue;
    if (dt.getTime() < range.start.getTime() || dt.getTime() > range.end.getTime()) continue;
    const key = bucketKeyForDate(dt, range.bucketUnit);
    if (map.has(key)) {
      map.set(key, (map.get(key) ?? 0) + (Number(getValue(row)) || 0));
    }
  }

  return keys.map((k) => ({
    date: k,
    label: formatShortLabel(k, range.bucketUnit),
    value: Math.round((map.get(k) ?? 0) * 100) / 100,
  }));
}

export function buildCumulativeSeries(series: TimeSeriesPoint[]): TimeSeriesPoint[] {
  let running = 0;
  return series.map((pt) => {
    running = Math.round((running + pt.value) * 100) / 100;
    return { ...pt, value: running };
  });
}

export function buildSparkline(series: TimeSeriesPoint[], maxPoints = 10): number[] {
  if (series.length === 0) return [];
  if (series.length <= maxPoints) return series.map((p) => p.value);
  const out: number[] = [];
  const step = series.length / maxPoints;
  for (let i = 0; i < maxPoints; i++) {
    const from = Math.floor(i * step);
    const to = Math.min(series.length, Math.floor((i + 1) * step));
    let sum = 0;
    for (let j = from; j < Math.max(from + 1, to); j++) sum += series[j]?.value ?? 0;
    out.push(Math.round(sum * 100) / 100);
  }
  return out;
}

export function buildDistribution<T>(
  rows: T[],
  getKey: (row: T) => string | null | undefined,
  getValue?: (row: T) => number
): Array<{ label: string; count: number; value: number }> {
  const buckets = new Map<string, { count: number; value: number }>();
  for (const row of rows) {
    const rawKey = (getKey(row) || 'Unspecified').trim() || 'Unspecified';
    const cur = buckets.get(rawKey) ?? { count: 0, value: 0 };
    cur.count += 1;
    cur.value = Math.round((cur.value + (getValue ? Number(getValue(row)) || 0 : 1)) * 100) / 100;
    buckets.set(rawKey, cur);
  }
  return Array.from(buckets.entries())
    .map(([label, stats]) => ({ label, count: stats.count, value: stats.value }))
    .sort((a, b) => b.value - a.value || b.count - a.count);
}

export function buildActivityHeatmap(
  timestamps: Array<Date | string | null | undefined>,
  endDate: Date = new Date(),
  days = 91
): HeatmapCell[] {
  const clampedDays = Math.max(7, Math.min(365, Math.round(days)));
  const endDay = startOfUtcDay(endDate);
  const startDay = new Date(endDay.getTime() - (clampedDays - 1) * DAY_MS);

  const counts = new Map<string, number>();
  for (let i = 0; i < clampedDays; i++) {
    counts.set(formatDayKey(new Date(startDay.getTime() + i * DAY_MS)), 0);
  }

  for (const ts of timestamps) {
    if (!ts) continue;
    const dt = ts instanceof Date ? ts : new Date(ts);
    if (Number.isNaN(dt.getTime())) continue;
    const key = formatDayKey(dt);
    if (counts.has(key)) counts.set(key, (counts.get(key) ?? 0) + 1);
  }

  let maxCount = 0;
  for (const c of counts.values()) if (c > maxCount) maxCount = c;

  return Array.from(counts.entries()).map(([date, count]) => {
    let level: 0 | 1 | 2 | 3 | 4 = 0;
    if (count > 0 && maxCount > 0) {
      const ratio = count / maxCount;
      level = ratio >= 0.75 ? 4 : ratio >= 0.5 ? 3 : ratio >= 0.25 ? 2 : 1;
    }
    return { date, count, level };
  });
}

export function rowsToCsv(
  columns: Array<{ key: string; label: string }>,
  rows: Array<Record<string, unknown>>
): string {
  const header = columns.map((c) => csvEscapeCell(c.label)).join(',');
  const body = rows.map((row) =>
    columns
      .map((c) => {
        const val = row[c.key];
        if (Array.isArray(val)) return csvEscapeCell(val.join('; '));
        if (val instanceof Date) return csvEscapeCell(val.toISOString());
        return csvEscapeCell(val);
      })
      .join(',')
  );
  return [header, ...body].join('\n');
}

export interface AdminPreferencesPayload {
  theme?: Record<string, unknown>;
  dashboardLayout?: Record<string, unknown>;
  savedFilters?: Record<string, unknown[]>;
  notificationPrefs?: Record<string, unknown>;
  updatedAt?: string;
}

const DANGEROUS_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

function stripUnsafeKeys(value: unknown, depth = 0): unknown {
  if (depth > 8 || value === null || typeof value !== 'object') return value;
  if (Array.isArray(value)) return value.map((item) => stripUnsafeKeys(item, depth + 1));
  const clean: Record<string, unknown> = Object.create(null);
  for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
    if (DANGEROUS_KEYS.has(k)) continue;
    clean[k] = stripUnsafeKeys(v, depth + 1);
  }
  return Object.assign({}, clean);
}

export function sanitizePreferences(raw: unknown): AdminPreferencesPayload {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const obj = raw as Record<string, unknown>;
  const safeJsonSize = (val: unknown) => {
    try {
      return JSON.stringify(val).length <= 60_000;
    } catch {
      return false;
    }
  };
  const out: AdminPreferencesPayload = { updatedAt: new Date().toISOString() };
  if (obj.theme && typeof obj.theme === 'object' && !Array.isArray(obj.theme) && safeJsonSize(obj.theme)) {
    out.theme = stripUnsafeKeys(obj.theme) as Record<string, unknown>;
  }
  if (
    obj.dashboardLayout &&
    typeof obj.dashboardLayout === 'object' &&
    !Array.isArray(obj.dashboardLayout) &&
    safeJsonSize(obj.dashboardLayout)
  ) {
    out.dashboardLayout = stripUnsafeKeys(obj.dashboardLayout) as Record<string, unknown>;
  }
  if (
    obj.savedFilters &&
    typeof obj.savedFilters === 'object' &&
    !Array.isArray(obj.savedFilters) &&
    safeJsonSize(obj.savedFilters)
  ) {
    out.savedFilters = stripUnsafeKeys(obj.savedFilters) as Record<string, unknown[]>;
  }
  if (
    obj.notificationPrefs &&
    typeof obj.notificationPrefs === 'object' &&
    !Array.isArray(obj.notificationPrefs) &&
    safeJsonSize(obj.notificationPrefs)
  ) {
    out.notificationPrefs = stripUnsafeKeys(obj.notificationPrefs) as Record<string, unknown>;
  }
  return out;
}

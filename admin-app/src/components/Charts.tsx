import React, { useMemo, useRef, useState } from 'react';
import { Download, FileSpreadsheet } from 'lucide-react';

export interface SeriesDatum {
  label: string;
  date?: string;
  value: number;
}

export interface MultiSeriesConfig {
  id: string;
  label: string;
  color: string;
  data: SeriesDatum[];
}

export interface CategoryDatum {
  label: string;
  count: number;
  value: number;
  color?: string;
}

export interface HeatmapDatum {
  date: string;
  count: number;
  level: 0 | 1 | 2 | 3 | 4;
}

const DEFAULT_COLORS = [
  'var(--chart-1, #2563EB)',
  'var(--chart-2, #7C3AED)',
  'var(--chart-3, #0EA5E9)',
  'var(--chart-4, #059669)',
  'var(--chart-5, #D97706)',
  'var(--chart-6, #DC2626)',
];

function formatCompact(n: number): string {
  if (!Number.isFinite(n)) return '0';
  const abs = Math.abs(n);
  if (abs >= 10_000_000) return `${(n / 10_000_000).toFixed(1)}Cr`;
  if (abs >= 100_000) return `${(n / 100_000).toFixed(1)}L`;
  if (abs >= 1_000) return `${(n / 1_000).toFixed(abs >= 10_000 ? 0 : 1)}k`;
  return Number.isInteger(n) ? String(n) : n.toFixed(1);
}

export function exportRowsToCsv(filename: string, headers: string[], rows: Array<Array<string | number>>): void {
  const esc = (v: string | number) => {
    let s = String(v ?? '');
    if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
    return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const csv = [headers.map(esc).join(','), ...rows.map((r) => r.map(esc).join(','))].join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

function exportSvgToPng(svgEl: SVGSVGElement | null, filename: string): void {
  if (!svgEl) return;
  const clone = svgEl.cloneNode(true) as SVGSVGElement;
  const rect = svgEl.getBoundingClientRect();
  const w = Math.max(480, Math.round(rect.width * 2));
  const h = Math.max(240, Math.round(rect.height * 2));
  clone.setAttribute('width', String(w));
  clone.setAttribute('height', String(h));

  // Resolve CSS custom properties for clean exported raster
  const cs = getComputedStyle(document.documentElement);
  const serialized = new XMLSerializer()
    .serializeToString(clone)
    .replace(/var\((--[a-zA-Z0-9-]+)(?:,\s*[^)]+)?\)/g, (_, name: string) => cs.getPropertyValue(name).trim() || '#2563EB');

  const blob = new Blob([serialized], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const img = new Image();
  img.onload = () => {
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.fillStyle = cs.getPropertyValue('--bg-surface').trim() || '#FFFFFF';
      ctx.fillRect(0, 0, w, h);
      ctx.drawImage(img, 0, 0, w, h);
      const a = document.createElement('a');
      a.download = filename;
      a.href = canvas.toDataURL('image/png');
      a.click();
    }
    URL.revokeObjectURL(url);
  };
  img.src = url;
}

export const ChartCard: React.FC<{
  title: string;
  subtitle?: string;
  badge?: string;
  rightSlot?: React.ReactNode;
  csvHeaders?: string[];
  csvRows?: Array<Array<string | number>>;
  exportName?: string;
  svgRef?: React.RefObject<SVGSVGElement | null>;
  className?: string;
  children: React.ReactNode;
}> = ({ title, subtitle, badge, rightSlot, csvHeaders, csvRows, exportName, svgRef, className = '', children }) => {
  const safeName = (exportName || title).toLowerCase().replace(/[^a-z0-9]+/g, '-');
  return (
    <div className={`crm-card p-4 sm:p-5 flex flex-col gap-3 min-w-0 ${className}`}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <h3 className="text-sm font-semibold text-[var(--ink-primary)] truncate">{title}</h3>
            {badge && (
              <span className="font-mono text-[10px] uppercase tracking-wider text-[var(--accent)] font-semibold">
                {badge}
              </span>
            )}
          </div>
          {subtitle && <p className="text-[11px] text-[var(--ink-muted)] mt-0.5">{subtitle}</p>}
        </div>
        <div className="flex items-center gap-1.5 shrink-0 no-print">
          {rightSlot}
          {csvHeaders && csvRows && csvRows.length > 0 && (
            <button
              type="button"
              title="Export CSV"
              onClick={() => exportRowsToCsv(`${safeName}.csv`, csvHeaders, csvRows)}
              className="p-1.5 rounded-md border border-[var(--border-subtle)] text-[var(--ink-muted)] hover:text-[var(--ink-primary)] hover:border-[var(--accent)] transition-colors cursor-pointer"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
            </button>
          )}
          {svgRef && (
            <button
              type="button"
              title="Export PNG"
              onClick={() => exportSvgToPng(svgRef.current, `${safeName}.png`)}
              className="p-1.5 rounded-md border border-[var(--border-subtle)] text-[var(--ink-muted)] hover:text-[var(--ink-primary)] hover:border-[var(--accent)] transition-colors cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>
      {children}
    </div>
  );
};

export const EmptyChartState: React.FC<{ message?: string; height?: number }> = ({
  message = 'No recorded data for this range yet.',
  height = 190,
}) => (
  <div
    className="w-full rounded-lg border border-dashed border-[var(--border-subtle)] flex flex-col items-center justify-center text-center px-4"
    style={{ height }}
  >
    <p className="text-xs font-medium text-[var(--ink-muted)]">{message}</p>
    <p className="text-[11px] text-[var(--ink-muted)]/75 mt-1">
      Metrics populate automatically as real CRM records are added.
    </p>
  </div>
);

export const SparklineChart: React.FC<{
  data: number[];
  color?: string;
  height?: number;
}> = ({ data, color = 'var(--accent)', height = 28 }) => {
  const safeData = data.length >= 2 ? data : [0, ...(data.length === 1 ? data : [0])];
  const min = Math.min(...safeData);
  const max = Math.max(...safeData);
  const span = Math.max(1, max - min);
  const w = 100;
  const pts = safeData.map((v, i) => {
    const x = (i / Math.max(1, safeData.length - 1)) * w;
    const y = height - 4 - ((v - min) / span) * (height - 8);
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  });
  const areaPts = `0,${height} ${pts.join(' ')} ${w},${height}`;
  const hasSignal = max > 0;
  return (
    <svg viewBox={`0 0 ${w} ${height}`} className="w-full overflow-visible" style={{ height }} aria-hidden="true">
      <polygon points={areaPts} fill={color} opacity={hasSignal ? 0.14 : 0.05} />
      <polyline
        points={pts.join(' ')}
        fill="none"
        stroke={color}
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
        opacity={hasSignal ? 1 : 0.35}
      />
    </svg>
  );
};

export const TimeSeriesChart: React.FC<{
  series: MultiSeriesConfig[];
  variant?: 'line' | 'area';
  height?: number;
  valueFormatter?: (v: number) => string;
  svgRef?: React.RefObject<SVGSVGElement | null>;
  emptyMessage?: string;
}> = ({ series, variant = 'line', height = 220, valueFormatter = formatCompact, svgRef, emptyMessage }) => {
  const internalRef = useRef<SVGSVGElement | null>(null);
  const ref = svgRef || internalRef;
  const [hidden, setHidden] = useState<Record<string, boolean>>({});
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const visibleSeries = useMemo(() => series.filter((s) => !hidden[s.id]), [series, hidden]);
  const labels = series[0]?.data.map((d) => d.label) ?? [];
  const totalSum = useMemo(
    () => series.reduce((sum, s) => sum + s.data.reduce((a, p) => a + (p.value || 0), 0), 0),
    [series]
  );

  if (labels.length === 0 || totalSum === 0) {
    return <EmptyChartState message={emptyMessage || 'No time-series activity recorded in this period.'} height={height} />;
  }

  const maxVal = Math.max(
    1,
    ...visibleSeries.flatMap((s) => s.data.map((d) => d.value || 0))
  );
  const niceMax = Math.ceil(maxVal * 1.15);

  const vbW = 640;
  const padL = 44;
  const padR = 14;
  const padT = 14;
  const padB = 28;
  const plotW = vbW - padL - padR;
  const plotH = height - padT - padB;

  const getX = (i: number) => padL + (i / Math.max(1, labels.length - 1)) * plotW;
  const getY = (v: number) => padT + plotH - (v / niceMax) * plotH;

  const gridTicks = [0, 0.25, 0.5, 0.75, 1];
  const labelStep = Math.max(1, Math.ceil(labels.length / 7));

  return (
    <div className="space-y-2 min-w-0">
      <div className="relative">
        <svg
          ref={ref}
          viewBox={`0 0 ${vbW} ${height}`}
          className="w-full h-auto block select-none"
          onMouseLeave={() => setHoverIdx(null)}
          onMouseMove={(e) => {
            const rect = e.currentTarget.getBoundingClientRect();
            const relX = ((e.clientX - rect.left) / Math.max(1, rect.width)) * vbW;
            const ratio = (relX - padL) / Math.max(1, plotW);
            const idx = Math.max(0, Math.min(labels.length - 1, Math.round(ratio * (labels.length - 1))));
            setHoverIdx(idx);
          }}
        >
          {/* Horizontal gridlines */}
          {gridTicks.map((t) => {
            const y = padT + plotH * (1 - t);
            return (
              <g key={t}>
                <line x1={padL} x2={vbW - padR} y1={y} y2={y} stroke="var(--border-subtle)" strokeWidth="1" strokeDasharray={t === 0 ? undefined : '3 3'} />
                <text x={padL - 8} y={y + 3.5} textAnchor="end" fontSize="10" fill="var(--ink-muted)" className="font-mono tabular-nums">
                  {formatCompact(niceMax * t)}
                </text>
              </g>
            );
          })}

          {/* X-axis labels */}
          {labels.map((lbl, i) => {
            if (i % labelStep !== 0 && i !== labels.length - 1) return null;
            return (
              <text key={`${lbl}-${i}`} x={getX(i)} y={height - 8} textAnchor="middle" fontSize="10" fill="var(--ink-muted)" className="font-mono">
                {lbl}
              </text>
            );
          })}

          {/* Area fills + lines */}
          {visibleSeries.map((s) => {
            const coords = s.data.map((pt, i) => ({ x: getX(i), y: getY(pt.value || 0) }));
            const poly = coords.map((c) => `${c.x.toFixed(1)},${c.y.toFixed(1)}`).join(' ');
            const area = `${padL},${padT + plotH} ${poly} ${coords[coords.length - 1].x.toFixed(1)},${padT + plotH}`;
            return (
              <g key={s.id}>
                {variant === 'area' && (
                  <polygon points={area} fill={s.color} opacity="0.16" />
                )}
                <polyline
                  points={poly}
                  fill="none"
                  stroke={s.color}
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  className="crm-line-draw"
                />
              </g>
            );
          })}

          {/* Crosshair + dots */}
          {hoverIdx !== null && (
            <g>
              <line x1={getX(hoverIdx)} x2={getX(hoverIdx)} y1={padT} y2={padT + plotH} stroke="var(--border-strong)" strokeWidth="1" strokeDasharray="3 3" />
              {visibleSeries.map((s) => {
                const pt = s.data[hoverIdx];
                if (!pt) return null;
                return (
                  <circle key={s.id} cx={getX(hoverIdx)} cy={getY(pt.value || 0)} r="4" fill={s.color} stroke="var(--bg-surface)" strokeWidth="2" />
                );
              })}
            </g>
          )}
        </svg>

        {hoverIdx !== null && (
          <div
            className="pointer-events-none absolute top-2 z-10 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] shadow-lg px-2.5 py-2 text-[11px] min-w-[130px]"
            style={{
              left: hoverIdx > labels.length * 0.65 ? undefined : `calc(${Math.min(72, (hoverIdx / Math.max(1, labels.length - 1)) * 85)}% + 12px)`,
              right: hoverIdx > labels.length * 0.65 ? '12px' : undefined,
            }}
          >
            <p className="font-mono text-[10px] text-[var(--ink-muted)] mb-1">{labels[hoverIdx]}</p>
            {visibleSeries.map((s) => (
              <div key={s.id} className="flex items-center justify-between gap-3">
                <span className="flex items-center gap-1.5 text-[var(--ink-secondary)]">
                  <span className="w-2 h-2 rounded-full" style={{ backgroundColor: s.color }} />
                  {s.label}
                </span>
                <span className="font-mono font-semibold tabular-nums text-[var(--ink-primary)]">
                  {valueFormatter(s.data[hoverIdx]?.value ?? 0)}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      {series.length > 1 && (
        <div className="flex flex-wrap gap-3 pt-1">
          {series.map((s) => {
            const isOff = Boolean(hidden[s.id]);
            return (
              <button
                key={s.id}
                type="button"
                onClick={() => setHidden((prev) => ({ ...prev, [s.id]: !prev[s.id] }))}
                className={`inline-flex items-center gap-1.5 text-[11px] cursor-pointer transition-opacity ${
                  isOff ? 'opacity-40 line-through' : 'opacity-100'
                }`}
              >
                <span className="w-2.5 h-2.5 rounded-xs" style={{ backgroundColor: s.color }} />
                <span className="text-[var(--ink-secondary)] font-medium">{s.label}</span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};

export const BarChart: React.FC<{
  data: CategoryDatum[];
  color?: string;
  height?: number;
  useValue?: boolean;
  valueFormatter?: (v: number) => string;
  svgRef?: React.RefObject<SVGSVGElement | null>;
  emptyMessage?: string;
}> = ({ data, color = 'var(--chart-1, #2563EB)', height = 210, useValue = false, valueFormatter = formatCompact, svgRef, emptyMessage }) => {
  const internalRef = useRef<SVGSVGElement | null>(null);
  const ref = svgRef || internalRef;
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const items = data.slice(0, 8);
  const total = items.reduce((s, d) => s + (useValue ? d.value : d.count), 0);
  if (items.length === 0 || total === 0) {
    return <EmptyChartState message={emptyMessage || 'No category data available yet.'} height={height} />;
  }

  const maxVal = Math.max(1, ...items.map((d) => (useValue ? d.value : d.count)));
  const vbW = 540;
  const padL = 40;
  const padR = 12;
  const padT = 14;
  const padB = 34;
  const plotW = vbW - padL - padR;
  const plotH = height - padT - padB;
  const slotW = plotW / items.length;
  const barW = Math.min(44, slotW * 0.62);

  return (
    <div className="relative">
      <svg ref={ref} viewBox={`0 0 ${vbW} ${height}`} className="w-full h-auto block select-none" onMouseLeave={() => setHoverIdx(null)}>
        {[0, 0.5, 1].map((t) => {
          const y = padT + plotH * (1 - t);
          return (
            <g key={t}>
              <line x1={padL} x2={vbW - padR} y1={y} y2={y} stroke="var(--border-subtle)" strokeWidth="1" strokeDasharray={t === 0 ? undefined : '3 3'} />
              <text x={padL - 6} y={y + 3.5} textAnchor="end" fontSize="10" fill="var(--ink-muted)" className="font-mono tabular-nums">
                {formatCompact(maxVal * t)}
              </text>
            </g>
          );
        })}

        {items.map((item, i) => {
          const v = useValue ? item.value : item.count;
          const barH = Math.max(v > 0 ? 4 : 0, (v / maxVal) * plotH);
          const x = padL + i * slotW + (slotW - barW) / 2;
          const y = padT + plotH - barH;
          const fill = item.color || (items.length > 1 ? DEFAULT_COLORS[i % DEFAULT_COLORS.length] : color);
          const shortLbl = item.label.length > 10 ? `${item.label.slice(0, 9)}…` : item.label;
          return (
            <g key={`${item.label}-${i}`} onMouseEnter={() => setHoverIdx(i)} className="cursor-pointer">
              <rect x={padL + i * slotW} y={padT} width={slotW} height={plotH} fill="transparent" />
              <rect
                x={x}
                y={y}
                width={barW}
                height={barH}
                rx="4"
                fill={fill}
                opacity={hoverIdx === null || hoverIdx === i ? 0.92 : 0.45}
                style={{ transition: 'opacity 140ms ease' }}
              />
              <text x={x + barW / 2} y={height - 10} textAnchor="middle" fontSize="10" fill="var(--ink-muted)" className="capitalize">
                {shortLbl}
              </text>
            </g>
          );
        })}
      </svg>

      {hoverIdx !== null && items[hoverIdx] && (
        <div className="pointer-events-none absolute top-2 right-2 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] shadow-lg px-2.5 py-1.5 text-[11px]">
          <p className="font-semibold text-[var(--ink-primary)] capitalize">{items[hoverIdx].label}</p>
          <p className="font-mono tabular-nums text-[var(--ink-secondary)]">
            {valueFormatter(useValue ? items[hoverIdx].value : items[hoverIdx].count)}
            {useValue ? ` · ${items[hoverIdx].count} records` : ''}
          </p>
        </div>
      )}
    </div>
  );
};

export const StackedBarChart: React.FC<{
  labels: string[];
  seriesA: { label: string; values: number[]; color: string };
  seriesB: { label: string; values: number[]; color: string };
  height?: number;
  valueFormatter?: (v: number) => string;
  svgRef?: React.RefObject<SVGSVGElement | null>;
}> = ({ labels, seriesA, seriesB, height = 210, valueFormatter = formatCompact, svgRef }) => {
  const internalRef = useRef<SVGSVGElement | null>(null);
  const ref = svgRef || internalRef;
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const maxStack = Math.max(
    0,
    ...labels.map((_, i) => (seriesA.values[i] || 0) + (seriesB.values[i] || 0))
  );
  if (labels.length === 0 || maxStack === 0) {
    return <EmptyChartState message="No monthly comparison data recorded yet." height={height} />;
  }

  const vbW = 540;
  const padL = 44;
  const padR = 12;
  const padT = 14;
  const padB = 28;
  const plotW = vbW - padL - padR;
  const plotH = height - padT - padB;
  const slotW = plotW / labels.length;
  const barW = Math.min(46, slotW * 0.56);

  return (
    <div className="space-y-2 relative">
      <svg ref={ref} viewBox={`0 0 ${vbW} ${height}`} className="w-full h-auto block" onMouseLeave={() => setHoverIdx(null)}>
        {[0, 0.5, 1].map((t) => {
          const y = padT + plotH * (1 - t);
          return (
            <g key={t}>
              <line x1={padL} x2={vbW - padR} y1={y} y2={y} stroke="var(--border-subtle)" strokeDasharray={t === 0 ? undefined : '3 3'} />
              <text x={padL - 6} y={y + 3.5} textAnchor="end" fontSize="10" fill="var(--ink-muted)" className="font-mono tabular-nums">
                {formatCompact(maxStack * t)}
              </text>
            </g>
          );
        })}

        {labels.map((lbl, i) => {
          const a = seriesA.values[i] || 0;
          const b = seriesB.values[i] || 0;
          const hA = (a / maxStack) * plotH;
          const hB = (b / maxStack) * plotH;
          const x = padL + i * slotW + (slotW - barW) / 2;
          return (
            <g key={lbl} onMouseEnter={() => setHoverIdx(i)} className="cursor-pointer">
              <rect x={x} y={padT + plotH - hA} width={barW} height={hA} rx="2" fill={seriesA.color} opacity={hoverIdx === null || hoverIdx === i ? 0.92 : 0.45} />
              <rect x={x} y={padT + plotH - hA - hB} width={barW} height={hB} rx="2" fill={seriesB.color} opacity={hoverIdx === null || hoverIdx === i ? 0.85 : 0.4} />
              <text x={x + barW / 2} y={height - 8} textAnchor="middle" fontSize="10" fill="var(--ink-muted)" className="font-mono">
                {lbl}
              </text>
            </g>
          );
        })}
      </svg>

      {hoverIdx !== null && (
        <div className="pointer-events-none absolute top-2 right-2 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] shadow-lg px-2.5 py-1.5 text-[11px] space-y-0.5">
          <p className="font-mono text-[10px] text-[var(--ink-muted)]">{labels[hoverIdx]}</p>
          <p className="font-mono tabular-nums text-[var(--ink-primary)]">
            {seriesA.label}: {valueFormatter(seriesA.values[hoverIdx] || 0)}
          </p>
          <p className="font-mono tabular-nums text-[var(--ink-secondary)]">
            {seriesB.label}: {valueFormatter(seriesB.values[hoverIdx] || 0)}
          </p>
        </div>
      )}

      <div className="flex items-center gap-4 text-[11px] text-[var(--ink-secondary)]">
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-xs" style={{ backgroundColor: seriesA.color }} /> {seriesA.label}
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-xs" style={{ backgroundColor: seriesB.color }} /> {seriesB.label}
        </span>
      </div>
    </div>
  );
};

export const DonutChart: React.FC<{
  data: CategoryDatum[];
  useValue?: boolean;
  centerLabel?: string;
  svgRef?: React.RefObject<SVGSVGElement | null>;
  emptyMessage?: string;
}> = ({ data, useValue = false, centerLabel = 'Total', svgRef, emptyMessage }) => {
  const internalRef = useRef<SVGSVGElement | null>(null);
  const ref = svgRef || internalRef;
  const [activeIdx, setActiveIdx] = useState<number | null>(null);

  const items = data.filter((d) => (useValue ? d.value : d.count) > 0).slice(0, 6);
  const total = items.reduce((s, d) => s + (useValue ? d.value : d.count), 0);
  if (items.length === 0 || total === 0) {
    return <EmptyChartState message={emptyMessage || 'No distribution records yet.'} height={190} />;
  }

  const r = 64;
  const stroke = 20;
  const c = 2 * Math.PI * r;
  let offset = 0;

  return (
    <div className="flex flex-col sm:flex-row items-center gap-4">
      <svg ref={ref} viewBox="0 0 180 180" className="w-40 h-40 shrink-0">
        <circle cx="90" cy="90" r={r} fill="none" stroke="var(--bg-surface-2)" strokeWidth={stroke} />
        {items.map((item, i) => {
          const val = useValue ? item.value : item.count;
          const segLen = (val / total) * c;
          const dashOffset = -offset;
          offset += segLen;
          const color = item.color || DEFAULT_COLORS[i % DEFAULT_COLORS.length];
          return (
            <circle
              key={`${item.label}-${i}`}
              cx="90"
              cy="90"
              r={r}
              fill="none"
              stroke={color}
              strokeWidth={activeIdx === i ? stroke + 4 : stroke}
              strokeDasharray={`${segLen} ${c}`}
              strokeDashoffset={dashOffset}
              transform="rotate(-90 90 90)"
              opacity={activeIdx === null || activeIdx === i ? 1 : 0.4}
              onMouseEnter={() => setActiveIdx(i)}
              onMouseLeave={() => setActiveIdx(null)}
              className="cursor-pointer transition-all duration-150"
            />
          );
        })}
        <text x="90" y="86" textAnchor="middle" fontSize="20" fontWeight="700" fill="var(--ink-primary)" className="tabular-nums">
          {formatCompact(activeIdx !== null ? (useValue ? items[activeIdx].value : items[activeIdx].count) : total)}
        </text>
        <text x="90" y="104" textAnchor="middle" fontSize="10" fill="var(--ink-muted)" className="capitalize">
          {activeIdx !== null ? items[activeIdx].label.slice(0, 14) : centerLabel}
        </text>
      </svg>

      <div className="flex-1 w-full space-y-2 min-w-0">
        {items.map((item, i) => {
          const val = useValue ? item.value : item.count;
          const pct = Math.round((val / total) * 100);
          const color = item.color || DEFAULT_COLORS[i % DEFAULT_COLORS.length];
          return (
            <div
              key={`${item.label}-${i}`}
              onMouseEnter={() => setActiveIdx(i)}
              onMouseLeave={() => setActiveIdx(null)}
              className="flex items-center justify-between gap-2 text-xs cursor-pointer"
            >
              <span className="flex items-center gap-2 min-w-0">
                <span className="w-2.5 h-2.5 rounded-xs shrink-0" style={{ backgroundColor: color }} />
                <span className="text-[var(--ink-secondary)] capitalize truncate">{item.label}</span>
              </span>
              <span className="font-mono tabular-nums text-[var(--ink-primary)] shrink-0">
                {formatCompact(val)} <span className="text-[var(--ink-muted)]">({pct}%)</span>
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
};

export const FunnelChart: React.FC<{
  stages: Array<{ stage: string; count: number }>;
}> = ({ stages }) => {
  const max = Math.max(0, ...stages.map((s) => s.count));
  if (stages.length === 0 || max === 0) {
    return <EmptyChartState message="No lead funnel progression data yet." height={180} />;
  }
  return (
    <div className="space-y-2.5">
      {stages.map((s, i) => {
        const pct = Math.round((s.count / max) * 100);
        const convFromPrev =
          i === 0 ? 100 : stages[i - 1].count > 0 ? Math.round((s.count / stages[i - 1].count) * 100) : 0;
        const color = DEFAULT_COLORS[i % DEFAULT_COLORS.length];
        return (
          <div key={s.stage} className="space-y-1">
            <div className="flex items-center justify-between text-xs gap-2">
              <span className="font-medium text-[var(--ink-primary)]">{s.stage}</span>
              <span className="font-mono text-[11px] tabular-nums text-[var(--ink-muted)]">
                <strong className="text-[var(--ink-primary)]">{s.count}</strong> · {pct}%
                {i > 0 && ` (${convFromPrev}% step)`}
              </span>
            </div>
            <div className="h-6 rounded-md bg-[var(--bg-surface-2)] overflow-hidden flex items-center">
              <div
                className="h-full rounded-md transition-all duration-300"
                style={{ width: `${Math.max(s.count > 0 ? 3 : 0, pct)}%`, backgroundColor: color, opacity: 0.88 }}
              />
            </div>
          </div>
        );
      })}
    </div>
  );
};

export const HeatmapChart: React.FC<{
  cells: HeatmapDatum[];
  compact?: boolean;
}> = ({ cells, compact = false }) => {
  const [hovered, setHovered] = useState<HeatmapDatum | null>(null);
  if (cells.length === 0) {
    return <EmptyChartState message="No activity recorded yet." height={120} />;
  }
  const colorForLevel = (level: number) => {
    switch (level) {
      case 1:
        return 'color-mix(in srgb, var(--chart-1, #2563EB) 28%, var(--bg-surface-2))';
      case 2:
        return 'color-mix(in srgb, var(--chart-1, #2563EB) 52%, var(--bg-surface-2))';
      case 3:
        return 'color-mix(in srgb, var(--chart-1, #2563EB) 76%, var(--bg-surface-2))';
      case 4:
        return 'var(--chart-1, #2563EB)';
      default:
        return 'var(--bg-surface-2)';
    }
  };
  return (
    <div className="space-y-2.5">
      <div
        className={`grid gap-1 ${compact ? 'grid-cols-7' : 'grid-cols-13 sm:grid-cols-[repeat(13,minmax(0,1fr))]'}`}
        onMouseLeave={() => setHovered(null)}
      >
        {cells.map((cell) => (
          <div
            key={cell.date}
            onMouseEnter={() => setHovered(cell)}
            title={`${cell.date}: ${cell.count} activities`}
            className="aspect-square rounded-[3px] transition-transform hover:scale-110 cursor-pointer border border-transparent hover:border-[var(--ink-primary)]/40"
            style={{ backgroundColor: colorForLevel(cell.level) }}
          />
        ))}
      </div>
      <div className="flex items-center justify-between text-[10px] font-mono text-[var(--ink-muted)]">
        <span>
          {hovered ? `${hovered.date} · ${hovered.count} events` : `${cells.length} days tracked`}
        </span>
        <span className="inline-flex items-center gap-1">
          Less
          {[0, 1, 2, 3, 4].map((lvl) => (
            <span
              key={lvl}
              className="w-2.5 h-2.5 rounded-[2px] inline-block"
              style={{ backgroundColor: colorForLevel(lvl) }}
            />
          ))}
          More
        </span>
      </div>
    </div>
  );
};

export const ProgressRing: React.FC<{
  value: number;
  max?: number;
  label: string;
  sublabel?: string;
  color?: string;
}> = ({ value, max = 100, label, sublabel, color = 'var(--accent)' }) => {
  const pct = max > 0 ? Math.max(0, Math.min(100, Math.round((value / max) * 100))) : 0;
  const r = 34;
  const c = 2 * Math.PI * r;
  const dash = (pct / 100) * c;
  return (
    <div className="flex items-center gap-3.5">
      <svg viewBox="0 0 84 84" className="w-16 h-16 shrink-0">
        <circle cx="42" cy="42" r={r} fill="none" stroke="var(--bg-surface-2)" strokeWidth="7" />
        <circle
          cx="42"
          cy="42"
          r={r}
          fill="none"
          stroke={color}
          strokeWidth="7"
          strokeLinecap="round"
          strokeDasharray={`${dash} ${c}`}
          transform="rotate(-90 42 42)"
          className="transition-all duration-500"
        />
        <text x="42" y="46" textAnchor="middle" fontSize="14" fontWeight="700" fill="var(--ink-primary)" className="tabular-nums">
          {pct}%
        </text>
      </svg>
      <div className="min-w-0">
        <p className="text-xs font-semibold text-[var(--ink-primary)] truncate">{label}</p>
        {sublabel && <p className="text-[11px] text-[var(--ink-muted)] mt-0.5">{sublabel}</p>}
      </div>
    </div>
  );
};

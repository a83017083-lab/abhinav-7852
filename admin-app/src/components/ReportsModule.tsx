import React, { useEffect, useState } from 'react';
import { Download, FileSpreadsheet, Printer } from 'lucide-react';
import { adminApiFetch, getApiBaseUrl } from '../api';
import { formatShortDate } from '../crmTypes';
import { DateRangeBar, type DatePreset } from './analyticsTypes';

type ReportType = 'leads' | 'sales' | 'revenue' | 'clients' | 'projects' | 'tasks' | 'invoices' | 'automation';

const REPORT_TABS: Array<{ id: ReportType; label: string; desc: string }> = [
  { id: 'leads', label: 'Leads', desc: 'Lead pipeline, sources, priorities, and stages' },
  { id: 'sales', label: 'Sales', desc: 'Deals, estimated values, and win probabilities' },
  { id: 'revenue', label: 'Revenue', desc: 'Paid collections, taxes, and pending balances' },
  { id: 'clients', label: 'Clients', desc: 'Client accounts, companies, and industries' },
  { id: 'projects', label: 'Projects', desc: 'Delivery status, budgets, and progress %' },
  { id: 'tasks', label: 'Tasks', desc: 'Action items, completion dates, and priorities' },
  { id: 'invoices', label: 'Invoices', desc: 'Issued invoices, due dates, and payment states' },
  { id: 'automation', label: 'Automation', desc: 'Webhook executions, HTTP codes, and durations' },
];

interface ReportPayload {
  type: ReportType;
  title: string;
  range: { preset: string; label: string; from: string; to: string };
  summary: Array<{ label: string; value: string | number }>;
  columns: Array<{ key: string; label: string }>;
  rows: Array<Record<string, unknown>>;
  generatedAt: string;
}

export const ReportsModule: React.FC = () => {
  const [reportType, setReportType] = useState<ReportType>('leads');
  const [preset, setPreset] = useState<DatePreset>('90d');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [report, setReport] = useState<ReportPayload | null>(null);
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
      const data = await adminApiFetch<ReportPayload>(`/api/v1/reports/${reportType}?${qs.toString()}`);
      setReport(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to generate report.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (preset === 'custom' && (!from || !to)) return;
    void load();
  }, [reportType, preset, from, to]);

  const csvUrl = (() => {
    const qs = new URLSearchParams({ preset, format: 'csv' });
    if (preset === 'custom' && from && to) {
      qs.set('from', from);
      qs.set('to', to);
    }
    return `${getApiBaseUrl()}/api/v1/reports/${reportType}?${qs.toString()}`;
  })();

  const formatCell = (key: string, val: unknown): string => {
    if (val === null || val === undefined || val === '') return '—';
    if (Array.isArray(val)) return val.join(', ');
    if (typeof val === 'string' && /Date|At$/.test(key)) return formatShortDate(val);
    return String(val);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-[var(--accent)] font-semibold">
            Reports & Export Center
          </p>
          <h2 className="text-2xl font-bold tracking-tight text-[var(--ink-primary)] mt-0.5">
            CRM Reports
          </h2>
          <p className="text-sm text-[var(--ink-muted)] mt-0.5">
            Generate live database reports and export formula-safe CSV files or print/save as PDF.
          </p>
        </div>
        <div className="flex items-center gap-2 no-print">
          <a href={csvUrl} download className="crm-btn-secondary text-xs">
            <Download className="w-3.5 h-3.5" /> Export CSV
          </a>
          <button type="button" onClick={() => window.print()} className="crm-btn-primary text-xs">
            <Printer className="w-3.5 h-3.5" /> Print / Save PDF
          </button>
        </div>
      </div>

      {/* Report Type Tabs */}
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2 no-print">
        {REPORT_TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setReportType(t.id)}
            title={t.desc}
            className={`px-3 py-2 rounded-lg border text-xs font-medium transition-colors cursor-pointer ${
              reportType === t.id
                ? 'bg-[var(--accent)] text-white border-[var(--accent)]'
                : 'bg-[var(--bg-surface)] text-[var(--ink-secondary)] border-[var(--border-subtle)] hover:border-[var(--accent)]'
            }`}
          >
            {t.label}
          </button>
        ))}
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

      {error && (
        <div className="crm-card p-4 text-xs text-rose-600 dark:text-rose-400 border-rose-400/60">
          {error}
        </div>
      )}

      {loading && !report ? (
        <div className="crm-card h-56 crm-skeleton" />
      ) : report ? (
        <div className="space-y-4">
          <div className="crm-card p-5 flex flex-wrap items-center justify-between gap-4">
            <div>
              <h3 className="text-base font-bold text-[var(--ink-primary)] flex items-center gap-2">
                <FileSpreadsheet className="w-4 h-4 text-[var(--accent)]" /> {report.title}
              </h3>
              <p className="text-xs text-[var(--ink-muted)] mt-0.5 font-mono">
                Period: {report.range.label} · Generated {formatShortDate(report.generatedAt)}
              </p>
            </div>
            <div className="flex flex-wrap gap-6">
              {report.summary.map((s) => (
                <div key={s.label}>
                  <p className="text-[10px] font-mono uppercase text-[var(--ink-muted)]">{s.label}</p>
                  <p className="text-lg font-bold tabular-nums text-[var(--ink-primary)]">{s.value}</p>
                </div>
              ))}
            </div>
          </div>

          <div className="crm-card overflow-x-auto">
            {report.rows.length === 0 ? (
              <div className="p-10 text-center text-xs text-[var(--ink-muted)]">
                No records found for {report.title} during {report.range.label}.
              </div>
            ) : (
              <table className="w-full text-left text-xs">
                <thead className="bg-[var(--bg-page)] border-b border-[var(--border-subtle)] text-[var(--ink-muted)]">
                  <tr>
                    {report.columns.map((c) => (
                      <th key={c.key} className="p-3 font-semibold whitespace-nowrap">
                        {c.label}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-subtle)]">
                  {report.rows.map((row, idx) => (
                    <tr key={(row.id as string) || idx} className="hover:bg-[var(--bg-page)]">
                      {report.columns.map((c) => (
                        <td key={c.key} className="p-3 text-[var(--ink-primary)] whitespace-nowrap tabular-nums">
                          {formatCell(c.key, row[c.key])}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      ) : null}
    </div>
  );
};

import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  Copy,
  Download,
  Loader2,
  Play,
  Plus,
  Sparkles,
  Trash2,
  Upload,
  Workflow,
  X,
} from 'lucide-react';
import { moduleApiFetch as adminApiFetch } from './moduleApiFetch';
import { formatShortDate } from '../crmTypes';
import { WorkflowCanvasEditor } from './WorkflowCanvasEditor';

interface WorkflowSummary {
  id: string;
  slug: string;
  name: string;
  description: string;
  category: string;
  status: string;
  isTemplate: boolean;
  isAiPowered: boolean;
  triggerEvent: string;
  runCount: number;
  successCount: number;
  failureCount: number;
  lastRunAt: string | null;
  lastRunStatus: string;
}

interface OverviewMetrics {
  workflowsTotal: number;
  workflowsActive: number;
  executionsTotal: number;
  executionsSucceeded: number;
  executionsFailed: number;
  queuePending: number;
  deadLetterCount: number;
}

export function AutomationCenterModule({
  sessionToken,
  isDark,
  onToast,
}: {
  sessionToken: string;
  isDark: boolean;
  onToast: (msg: string, type?: 'success' | 'error') => void;
}) {
  const [loading, setLoading] = useState(true);
  const [metrics, setMetrics] = useState<OverviewMetrics | null>(null);
  const [categories, setCategories] = useState<Array<{ id: string; label: string; description: string }>>([]);
  const [nodePalette, setNodePalette] = useState<Array<{ nodeType: string; category: string; label: string; description: string }>>([]);
  const [workflows, setWorkflows] = useState<WorkflowSummary[]>([]);
  const [activeCat, setActiveCat] = useState('all');
  const [showTemplates, setShowTemplates] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);

  const [createOpen, setCreateOpen] = useState(false);
  const [newName, setNewName] = useState('');
  const [newCategory, setNewCategory] = useState('lead_generation');
  const [newTrigger, setNewTrigger] = useState('lead.created');
  const [importOpen, setImportOpen] = useState(false);
  const [importText, setImportText] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [ov, list] = await Promise.all([
        adminApiFetch<{
          metrics: OverviewMetrics;
          categories: typeof categories;
          nodePalette: typeof nodePalette;
        }>('/api/v1/automations/overview', {}, sessionToken),
        adminApiFetch<{ workflows: WorkflowSummary[] }>(
          `/api/v1/automations/workflows?templates=${showTemplates ? 'true' : 'false'}&category=${encodeURIComponent(activeCat)}`,
          {},
          sessionToken
        ),
      ]);
      setMetrics(ov.metrics);
      setCategories(ov.categories || []);
      setNodePalette(ov.nodePalette || []);
      setWorkflows(list.workflows || []);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to load Automation Center.', 'error');
    } finally {
      setLoading(false);
    }
  }, [sessionToken, activeCat, showTemplates, onToast]);

  useEffect(() => {
    load();
  }, [load]);

  const cardBg = isDark ? 'bg-slate-900 border-slate-800 text-slate-100' : 'bg-white border-slate-200 text-slate-900';
  const mutedText = isDark ? 'text-slate-400' : 'text-slate-500';

  if (editingId) {
    return (
      <WorkflowCanvasEditor
        workflowId={editingId}
        sessionToken={sessionToken}
        isDark={isDark}
        palette={nodePalette}
        onBack={() => { setEditingId(null); load(); }}
        onToast={onToast}
      />
    );
  }

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await adminApiFetch<{ workflow: WorkflowSummary }>(
        '/api/v1/automations/workflows',
        {
          method: 'POST',
          body: JSON.stringify({ name: newName.trim(), category: newCategory, triggerEvent: newTrigger, status: 'draft' }),
        },
        sessionToken
      );
      setCreateOpen(false);
      setNewName('');
      onToast('Created new workflow draft.', 'success');
      setEditingId(res.workflow.id);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to create workflow.', 'error');
    }
  };

  const handleDuplicate = async (id: string) => {
    try {
      const res = await adminApiFetch<{ workflow: WorkflowSummary }>(
        `/api/v1/automations/workflows/${id}/duplicate`,
        { method: 'POST' },
        sessionToken
      );
      onToast(`Created "${res.workflow.name}".`, 'success');
      setShowTemplates(false);
      await load();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Duplicate failed.', 'error');
    }
  };

  const handleExport = async (wf: WorkflowSummary) => {
    try {
      const data = await adminApiFetch<Record<string, unknown>>(
        `/api/v1/automations/workflows/${wf.id}/export`,
        {},
        sessionToken
      );
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${wf.slug}.json`;
      a.click();
      URL.revokeObjectURL(url);
      onToast('Exported workflow JSON without secrets.', 'success');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Export failed.', 'error');
    }
  };

  const handleImport = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const parsed = JSON.parse(importText);
      const res = await adminApiFetch<{ workflow: WorkflowSummary; note: string }>(
        '/api/v1/automations/workflows/import',
        { method: 'POST', body: JSON.stringify(parsed) },
        sessionToken
      );
      setImportOpen(false);
      setImportText('');
      onToast(res.note || 'Workflow imported.', 'success');
      await load();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Invalid JSON payload.', 'error');
    }
  };

  const handleDelete = async (wf: WorkflowSummary) => {
    if (!window.confirm(`Archive workflow "${wf.name}"?`)) return;
    try {
      await adminApiFetch(`/api/v1/automations/workflows/${wf.id}`, { method: 'DELETE' }, sessionToken);
      onToast('Workflow archived.', 'success');
      await load();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Delete failed.', 'error');
    }
  };

  const chartData = [
    { label: 'Succeeded', count: metrics?.executionsSucceeded || 0, color: 'bg-emerald-500' },
    { label: 'Failed', count: metrics?.executionsFailed || 0, color: 'bg-rose-500' },
    { label: 'Queued', count: metrics?.queuePending || 0, color: 'bg-blue-500' },
    { label: 'Dead Letter', count: metrics?.deadLetterCount || 0, color: 'bg-amber-500' },
  ];
  const maxChartCount = Math.max(1, ...chartData.map((d) => d.count));

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="text-xl font-semibold tracking-tight">Automation Center</h2>
          <p className={`text-xs mt-0.5 ${mutedText}`}>
            100% Native CRM Automation Engine & Visual Workflow Builder. Zero external n8n dependency.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setImportOpen(true)}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border ${cardBg}`}
          >
            <Upload className="w-3.5 h-3.5" /> Import JSON
          </button>
          <button
            type="button"
            onClick={() => setCreateOpen(true)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-slate-900 text-white hover:bg-slate-800 dark:bg-blue-600"
          >
            <Plus className="w-3.5 h-3.5" /> New Workflow
          </button>
        </div>
      </div>

      {/* KPIs + Chart */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="lg:col-span-2 grid grid-cols-2 sm:grid-cols-4 gap-3">
          {[
            { label: 'Workflows', value: metrics?.workflowsTotal || 0 },
            { label: 'Active', value: metrics?.workflowsActive || 0 },
            { label: 'Executions', value: metrics?.executionsTotal || 0 },
            { label: 'Failed / DLQ', value: (metrics?.executionsFailed || 0) + (metrics?.deadLetterCount || 0) },
          ].map((k) => (
            <div key={k.label} className={`rounded-xl border p-4 ${cardBg}`}>
              <div className={`text-xs ${mutedText}`}>{k.label}</div>
              <div className="text-2xl font-semibold mt-1 tabular-nums">{k.value}</div>
            </div>
          ))}
        </div>
        <div className={`rounded-xl border p-3 ${cardBg}`}>
          <div className={`text-[11px] font-medium mb-2 flex items-center gap-1 ${mutedText}`}>
            <Activity className="w-3.5 h-3.5" /> Execution Breakdown
          </div>
          <div className="space-y-1.5">
            {chartData.map((d) => (
              <div key={d.label} className="flex items-center gap-2 text-[10px]">
                <span className={`w-16 shrink-0 ${mutedText}`}>{d.label}</span>
                <div className="flex-1 h-2 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                  <div
                    className={`h-full rounded-full ${d.color}`}
                    style={{ width: `${Math.round((d.count / maxChartCount) * 100)}%` }}
                  />
                </div>
                <span className="w-6 text-right font-mono tabular-nums">{d.count}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* 5 Final Categories Filter */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b pb-3 border-slate-200 dark:border-slate-800">
        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => setActiveCat('all')}
            className={`px-3 py-1.5 text-xs font-medium rounded-lg ${activeCat === 'all' ? 'bg-slate-900 text-white dark:bg-blue-600' : mutedText}`}
          >
            All Categories
          </button>
          {categories.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => setActiveCat(cat.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-lg ${activeCat === cat.id ? 'bg-slate-900 text-white dark:bg-blue-600' : mutedText}`}
            >
              {cat.label}
            </button>
          ))}
        </div>
        <label className="flex items-center gap-1.5 text-xs cursor-pointer">
          <input type="checkbox" checked={showTemplates} onChange={(e) => setShowTemplates(e.target.checked)} />
          Show Starter Templates
        </label>
      </div>

      {/* Workflow Cards */}
      {loading ? (
        <div className="py-12 flex justify-center"><Loader2 className="w-5 h-5 animate-spin text-slate-400" /></div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {workflows.map((wf) => (
            <div key={wf.id} className={`rounded-xl border p-4 flex flex-col justify-between gap-3 ${cardBg}`}>
              <div className="space-y-1.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <Workflow className="w-4 h-4 text-blue-600 shrink-0" />
                    <h3 className="text-sm font-semibold truncate">{wf.name}</h3>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    {wf.isAiPowered && (
                      <span className="inline-flex items-center gap-0.5 text-[10px] px-1.5 py-0.5 rounded bg-violet-500/12 text-violet-700 border border-violet-500/20">
                        <Sparkles className="w-2.5 h-2.5" /> AI
                      </span>
                    )}
                    <span className={`text-[10px] px-2 py-0.5 rounded border ${wf.status === 'active' ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700' : 'border-slate-400/30 text-slate-500'}`}>
                      {wf.isTemplate ? 'template' : wf.status}
                    </span>
                  </div>
                </div>
                <p className={`text-xs leading-relaxed ${mutedText}`}>{wf.description}</p>
                <div className={`text-[11px] flex flex-wrap gap-x-3 gap-y-1 pt-1 ${mutedText}`}>
                  <span>Trigger: <code>{wf.triggerEvent}</code></span>
                  <span>Runs: {wf.runCount} ({wf.successCount} ok / {wf.failureCount} err)</span>
                  {wf.lastRunAt && <span>Last: {formatShortDate(wf.lastRunAt)}</span>}
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
                <div className="flex items-center gap-1.5">
                  {!wf.isTemplate && (
                    <button
                      type="button"
                      onClick={async () => {
                        const action = wf.status === 'active' ? 'pause' : 'resume';
                        try {
                          await adminApiFetch(`/api/v1/automations/workflows/${wf.id}/${action}`, { method: 'POST' }, sessionToken);
                          onToast(`Workflow ${action === 'pause' ? 'paused' : 'resumed'}.`, 'success');
                          await load();
                        } catch (err) {
                          onToast(err instanceof Error ? err.message : `Failed to ${action} workflow.`, 'error');
                        }
                      }}
                      className={`px-2 py-1 text-[11px] rounded border ${wf.status === 'active' ? 'border-amber-500/40 text-amber-700' : 'border-emerald-500/40 text-emerald-700'}`}
                    >
                      {wf.status === 'active' ? 'Pause' : 'Resume'}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => handleDuplicate(wf.id)}
                    className={`inline-flex items-center gap-1 px-2 py-1 text-[11px] rounded border ${cardBg}`}
                  >
                    <Copy className="w-3 h-3" /> {wf.isTemplate ? 'Use Template' : 'Duplicate'}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleExport(wf)}
                    className={`inline-flex items-center gap-1 px-2 py-1 text-[11px] rounded border ${cardBg}`}
                  >
                    <Download className="w-3 h-3" /> JSON
                  </button>
                  {!wf.isTemplate && (
                    <button
                      type="button"
                      onClick={() => handleDelete(wf)}
                      className="p-1 text-rose-500 rounded border border-rose-500/20 hover:bg-rose-500/10"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => setEditingId(wf.id)}
                  className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium rounded-lg bg-slate-900 text-white hover:bg-slate-800 dark:bg-blue-600"
                >
                  <Play className="w-3 h-3" /> Open Builder
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Create Modal */}
      {createOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-start sm:items-center justify-center p-4 overflow-y-auto">
          <div className={`w-full max-w-md rounded-2xl border shadow-xl max-h-[88dvh] overflow-y-auto my-auto ${cardBg}`}>
            <div className="flex items-center justify-between p-4 border-b border-slate-200 dark:border-slate-800">
              <h3 className="text-sm font-semibold">New Native Workflow</h3>
              <button type="button" onClick={() => setCreateOpen(false)}><X className="w-4 h-4" /></button>
            </div>
            <form onSubmit={handleCreate} className="p-4 space-y-3 text-xs">
              <div>
                <label className="block font-medium mb-1">Workflow Name</label>
                <input type="text" required value={newName} onChange={(e) => setNewName(e.target.value)} className={`w-full px-3 py-2 rounded-lg border ${cardBg}`} />
              </div>
              <div>
                <label className="block font-medium mb-1">Category</label>
                <select value={newCategory} onChange={(e) => setNewCategory(e.target.value)} className={`w-full px-3 py-2 rounded-lg border ${cardBg}`}>
                  {categories.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
                </select>
              </div>
              <div>
                <label className="block font-medium mb-1">Trigger Event</label>
                <input type="text" value={newTrigger} onChange={(e) => setNewTrigger(e.target.value)} className={`w-full px-3 py-2 rounded-lg border font-mono ${cardBg}`} />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setCreateOpen(false)} className={`px-3 py-1.5 rounded-lg border ${cardBg}`}>Cancel</button>
                <button type="submit" className="px-3 py-1.5 rounded-lg bg-slate-900 text-white font-medium dark:bg-blue-600">Create & Edit</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Import JSON Modal */}
      {importOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-start sm:items-center justify-center p-4 overflow-y-auto">
          <div className={`w-full max-w-lg rounded-2xl border shadow-xl max-h-[88dvh] overflow-y-auto my-auto ${cardBg}`}>
            <div className="flex items-center justify-between p-4 border-b border-slate-200 dark:border-slate-800">
              <h3 className="text-sm font-semibold">Import Workflow JSON (Secret-Free)</h3>
              <button type="button" onClick={() => setImportOpen(false)}><X className="w-4 h-4" /></button>
            </div>
            <form onSubmit={handleImport} className="p-4 space-y-3 text-xs">
              <textarea
                rows={10}
                required
                value={importText}
                onChange={(e) => setImportText(e.target.value)}
                placeholder='{"workflow":{"name":"...","category":"lead_generation"},"nodes":[],"connections":[]}'
                className={`w-full p-2.5 rounded-lg border font-mono ${cardBg}`}
              />
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setImportOpen(false)} className={`px-3 py-1.5 rounded-lg border ${cardBg}`}>Cancel</button>
                <button type="submit" className="px-3 py-1.5 rounded-lg bg-slate-900 text-white font-medium dark:bg-blue-600">Validate & Import</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

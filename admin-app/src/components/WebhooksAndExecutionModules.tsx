import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Loader2,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  Trash2,
  Webhook,
  X,
} from 'lucide-react';
import { getApiBaseUrl } from '../api';
import { moduleApiFetch as adminApiFetch } from './moduleApiFetch';
import { formatShortDate } from '../crmTypes';

interface WebhookRow {
  id: string;
  integrationId: string;
  direction: 'incoming' | 'outgoing';
  name: string;
  endpointUrl: string;
  webhookToken: string;
  httpMethod: string;
  events: string[];
  timeoutMs: number;
  maxRetries: number;
  isActive: boolean;
  hasSecret: boolean;
  lastTriggeredAt: string | null;
  lastStatusCode: number | null;
  lastResponseSummary: string;
}

export function ApiWebhooksModule({
  sessionToken,
  isDark,
  onToast,
}: {
  sessionToken: string;
  isDark: boolean;
  onToast: (msg: string, type?: 'success' | 'error') => void;
}) {
  const [loading, setLoading] = useState(true);
  const [webhooks, setWebhooks] = useState<WebhookRow[]>([]);
  const [createOpen, setCreateOpen] = useState(false);
  const [form, setForm] = useState({
    name: '',
    direction: 'incoming' as 'incoming' | 'outgoing',
    endpointUrl: '',
    httpMethod: 'POST',
    events: 'lead.created',
    signingSecret: '',
  });
  const apiOrigin = getApiBaseUrl() || (typeof window !== 'undefined' ? window.location.origin : '');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await adminApiFetch<{ webhooks: WebhookRow[] }>('/api/v1/webhooks', {}, sessionToken);
      setWebhooks(res.webhooks || []);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to load webhooks.', 'error');
    } finally {
      setLoading(false);
    }
  }, [sessionToken, onToast]);

  useEffect(() => {
    load();
  }, [load]);

  const cardBg = isDark ? 'bg-slate-900 border-slate-800 text-slate-100' : 'bg-white border-slate-200 text-slate-900';
  const mutedText = isDark ? 'text-slate-400' : 'text-slate-500';

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await adminApiFetch(
        '/api/v1/webhooks',
        {
          method: 'POST',
          body: JSON.stringify({
            name: form.name.trim(),
            direction: form.direction,
            endpointUrl: form.direction === 'outgoing' ? form.endpointUrl.trim() : undefined,
            httpMethod: form.direction === 'incoming' ? 'POST' : form.httpMethod,
            events: form.events.split(',').map((s) => s.trim()).filter(Boolean),
            signingSecret: form.signingSecret.trim() || undefined,
          }),
        },
        sessionToken
      );
      setCreateOpen(false);
      setForm({ name: '', direction: 'incoming', endpointUrl: '', httpMethod: 'POST', events: 'lead.created', signingSecret: '' });
      onToast('Webhook created securely.', 'success');
      await load();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to create webhook.', 'error');
    }
  };

  const handleTest = async (id: string) => {
    try {
      const res = await adminApiFetch<{ ok: boolean; statusCode?: number; error?: string }>(
        `/api/v1/webhooks/${id}/test`,
        { method: 'POST' },
        sessionToken
      );
      onToast(res.ok ? `Test succeeded (${res.statusCode || 202}).` : res.error || 'Test failed.', res.ok ? 'success' : 'error');
      await load();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Webhook test failed.', 'error');
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="text-xl font-semibold tracking-tight">API & Webhook Manager</h2>
          <p className={`text-xs mt-0.5 ${mutedText}`}>
            Generic incoming & outgoing webhooks with encrypted HMAC secrets, SSRF protection, retries, and timeouts.
          </p>
        </div>
        <button type="button" onClick={() => setCreateOpen(true)} className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-slate-900 text-white dark:bg-blue-600">
          <Plus className="w-3.5 h-3.5" /> New Webhook
        </button>
      </div>

      {loading ? (
        <div className="py-12 flex justify-center"><Loader2 className="w-5 h-5 animate-spin text-slate-400" /></div>
      ) : webhooks.length === 0 ? (
        <div className={`rounded-xl border p-10 text-center text-xs ${cardBg} ${mutedText}`}>
          No webhooks configured yet. Create an incoming trigger or SSRF-protected outgoing webhook.
        </div>
      ) : (
        <div className={`rounded-xl border overflow-hidden ${cardBg}`}>
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className={isDark ? 'bg-slate-800/60' : 'bg-slate-50'}>
                <tr>
                  <th className="px-4 py-2.5">Name / Endpoint</th>
                  <th className="px-4 py-2.5">Direction</th>
                  <th className="px-4 py-2.5">Events</th>
                  <th className="px-4 py-2.5">Last Result</th>
                  <th className="px-4 py-2.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {webhooks.map((w) => (
                  <tr key={w.id}>
                    <td className="px-4 py-3">
                      <div className="font-semibold flex items-center gap-1.5"><Webhook className="w-3.5 h-3.5 text-blue-600" /> {w.name}</div>
                      <code className={`text-[10px] break-all ${mutedText}`}>
                        {w.direction === 'incoming' ? `${apiOrigin}/api/webhooks/in/${w.webhookToken}` : w.endpointUrl}
                      </code>
                    </td>
                    <td className="px-4 py-3">{w.direction} ({w.httpMethod})</td>
                    <td className="px-4 py-3 font-mono text-[10px]">{(w.events || []).join(', ')}</td>
                    <td className={`px-4 py-3 text-[11px] ${mutedText}`}>
                      {w.lastStatusCode ? `HTTP ${w.lastStatusCode}` : '—'}{w.lastResponseSummary ? ` • ${w.lastResponseSummary}` : ''}
                    </td>
                    <td className="px-4 py-3 text-right space-x-2 whitespace-nowrap">
                      <button type="button" onClick={() => handleTest(w.id)} className={`px-2 py-1 rounded border text-[11px] ${cardBg}`}>
                        <Play className="w-3 h-3 inline mr-1" />Test
                      </button>
                      <button
                        type="button"
                        onClick={async () => { await adminApiFetch(`/api/v1/webhooks/${w.id}`, { method: 'DELETE' }, sessionToken); load(); }}
                        className="p-1 rounded border border-rose-500/30 text-rose-600"
                      >
                        <Trash2 className="w-3 h-3 inline" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {createOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-start sm:items-center justify-center p-4 overflow-y-auto">
          <div className={`w-full max-w-md rounded-2xl border shadow-xl max-h-[88dvh] overflow-y-auto my-auto ${cardBg}`}>
            <div className="flex items-center justify-between p-4 border-b border-slate-200 dark:border-slate-800">
              <h3 className="text-sm font-semibold">Create Webhook</h3>
              <button type="button" onClick={() => setCreateOpen(false)}><X className="w-4 h-4" /></button>
            </div>
            <form onSubmit={handleCreate} className="p-4 space-y-3 text-xs">
              <div><label className="block font-medium mb-1">Name</label><input type="text" required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className={`w-full px-3 py-2 rounded-lg border ${cardBg}`} /></div>
              <div>
                <label className="block font-medium mb-1">Direction</label>
                <select value={form.direction} onChange={(e) => setForm({ ...form, direction: e.target.value as 'incoming' | 'outgoing' })} className={`w-full px-3 py-2 rounded-lg border ${cardBg}`}>
                  <option value="incoming">Incoming (generates signed POST URL)</option>
                  <option value="outgoing">Outgoing (SSRF-protected HTTPS target)</option>
                </select>
              </div>
              {form.direction === 'outgoing' && (
                <>
                  <div><label className="block font-medium mb-1">HTTP Method</label>
                    <select value={form.httpMethod} onChange={(e) => setForm({ ...form, httpMethod: e.target.value })} className={`w-full px-3 py-2 rounded-lg border ${cardBg}`}>
                      <option value="POST">POST</option>
                      <option value="PUT">PUT</option>
                      <option value="PATCH">PATCH</option>
                    </select>
                  </div>
                  <div><label className="block font-medium mb-1">Target URL</label><input type="url" required value={form.endpointUrl} onChange={(e) => setForm({ ...form, endpointUrl: e.target.value })} placeholder="https://example.com/hook" className={`w-full px-3 py-2 rounded-lg border ${cardBg}`} /></div>
                </>
              )}
              <div><label className="block font-medium mb-1">Events (comma-separated)</label><input type="text" value={form.events} onChange={(e) => setForm({ ...form, events: e.target.value })} className={`w-full px-3 py-2 rounded-lg border font-mono ${cardBg}`} /></div>
              <div><label className="block font-medium mb-1">HMAC Signing Secret (optional, encrypted)</label><input type="password" value={form.signingSecret} onChange={(e) => setForm({ ...form, signingSecret: e.target.value })} className={`w-full px-3 py-2 rounded-lg border font-mono ${cardBg}`} /></div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setCreateOpen(false)} className={`px-3 py-1.5 rounded-lg border ${cardBg}`}>Cancel</button>
                <button type="submit" className="px-3 py-1.5 rounded-lg bg-slate-900 text-white font-medium dark:bg-blue-600">Create</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

interface ExecRow {
  id: string;
  workflowName: string;
  triggerSource: string;
  status: string;
  errorMessage: string;
  durationMs: number;
  triggeredBy: string;
  createdAt: string;
}

interface QueueRow {
  id: string;
  status: string;
  attempts: number;
  maxAttempts: number;
  lastError: string;
  createdAt: string;
}

interface StepRow {
  id: string;
  nodeLabel: string;
  nodeType: string;
  status: string;
  durationMs: number;
  outputData: Record<string, unknown>;
  errorMessage: string;
}

export function ExecutionMonitorModule({
  sessionToken,
  isDark,
  onToast,
}: {
  sessionToken: string;
  isDark: boolean;
  onToast: (msg: string, type?: 'success' | 'error') => void;
}) {
  const [loading, setLoading] = useState(true);
  const [executions, setExecutions] = useState<ExecRow[]>([]);
  const [queue, setQueue] = useState<QueueRow[]>([]);
  const [worker, setWorker] = useState<{ running: boolean; workerId: string; jobsProcessed: number; jobsFailed: number } | null>(null);
  const [steps, setSteps] = useState<StepRow[]>([]);
  const [selectedExec, setSelectedExec] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await adminApiFetch<{ executions: ExecRow[]; queue: QueueRow[]; worker: typeof worker }>(
        '/api/v1/executions',
        {},
        sessionToken
      );
      setExecutions(res.executions || []);
      setQueue(res.queue || []);
      setWorker(res.worker);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to load executions.', 'error');
    } finally {
      setLoading(false);
    }
  }, [sessionToken, onToast]);

  useEffect(() => {
    load();
  }, [load]);

  const inspectSteps = async (id: string) => {
    setSelectedExec(id);
    try {
      const res = await adminApiFetch<{ steps: StepRow[] }>(`/api/v1/executions/${id}/steps`, {}, sessionToken);
      setSteps(res.steps || []);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to load execution steps.', 'error');
    }
  };

  const cardBg = isDark ? 'bg-slate-900 border-slate-800 text-slate-100' : 'bg-white border-slate-200 text-slate-900';
  const mutedText = isDark ? 'text-slate-400' : 'text-slate-500';
  const dlq = queue.filter((q) => q.status === 'dead_letter');

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="text-xl font-semibold tracking-tight">Execution Monitor</h2>
          <p className={`text-xs mt-0.5 ${mutedText}`}>
            Durable DB job queue health, worker status, retries, Dead Letter Queue, and redacted node-level execution logs.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={async () => { await adminApiFetch('/api/v1/executions/queue/flush', { method: 'POST' }, sessionToken); load(); }}
            className={`px-3 py-1.5 text-xs font-medium rounded-lg border ${cardBg}`}
          >
            Flush Queue Batch
          </button>
          <button type="button" onClick={load} className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border ${cardBg}`}>
            <RefreshCw className="w-3.5 h-3.5" /> Refresh
          </button>
        </div>
      </div>

      {/* Health Summary */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className={`rounded-xl border p-4 ${cardBg}`}>
          <div className={`text-xs ${mutedText}`}>Worker</div>
          <div className="text-lg font-semibold mt-1 flex items-center gap-1.5">
            <Activity className={`w-4 h-4 ${worker?.running ? 'text-emerald-600' : 'text-amber-500'}`} />
            {worker?.running ? 'Running' : 'Idle'}
          </div>
        </div>
        <div className={`rounded-xl border p-4 ${cardBg}`}>
          <div className={`text-xs ${mutedText}`}>Processed / Failed</div>
          <div className="text-2xl font-semibold mt-1 tabular-nums">{worker?.jobsProcessed || 0} / {worker?.jobsFailed || 0}</div>
        </div>
        <div className={`rounded-xl border p-4 ${cardBg}`}>
          <div className={`text-xs ${mutedText}`}>Pending Queue</div>
          <div className="text-2xl font-semibold mt-1 tabular-nums">{queue.filter((q) => q.status === 'pending').length}</div>
        </div>
        <div className={`rounded-xl border p-4 ${cardBg}`}>
          <div className={`text-xs flex items-center gap-1 ${mutedText}`}><AlertTriangle className="w-3.5 h-3.5 text-rose-500" /> Dead Letter Queue</div>
          <div className="text-2xl font-semibold mt-1 tabular-nums">{dlq.length}</div>
        </div>
      </div>

      {dlq.length > 0 && (
        <div className="rounded-xl border border-rose-500/30 bg-rose-500/5 p-4 space-y-2 text-xs">
          <div className="font-semibold text-rose-700">Dead Letter Jobs ({dlq.length})</div>
          {dlq.map((job) => (
            <div key={job.id} className="flex items-center justify-between gap-2">
              <span className="truncate">{job.lastError || 'Exhausted retries'}</span>
              <button
                type="button"
                onClick={async () => { await adminApiFetch(`/api/v1/executions/queue/${job.id}/retry`, { method: 'POST' }, sessionToken); load(); }}
                className="px-2 py-1 rounded border border-rose-500/40 text-rose-700 shrink-0"
              >
                <RotateCcw className="w-3 h-3 inline mr-1" />Retry
              </button>
            </div>
          ))}
        </div>
      )}

      {loading ? (
        <div className="py-12 flex justify-center"><Loader2 className="w-5 h-5 animate-spin text-slate-400" /></div>
      ) : (
        <div className={`rounded-xl border overflow-hidden ${cardBg}`}>
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className={isDark ? 'bg-slate-800/60' : 'bg-slate-50'}>
                <tr>
                  <th className="px-4 py-2.5">Workflow</th>
                  <th className="px-4 py-2.5">Trigger</th>
                  <th className="px-4 py-2.5">Status</th>
                  <th className="px-4 py-2.5">Duration</th>
                  <th className="px-4 py-2.5">Time</th>
                  <th className="px-4 py-2.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {executions.length === 0 ? (
                  <tr><td colSpan={6} className={`px-4 py-8 text-center ${mutedText}`}>No executions yet. Submit the portfolio contact form or run a workflow test.</td></tr>
                ) : (
                  executions.map((ex) => (
                    <tr key={ex.id}>
                      <td className="px-4 py-3 font-medium">{ex.workflowName || 'Workflow'}</td>
                      <td className="px-4 py-3">{ex.triggerSource}</td>
                      <td className="px-4 py-3">{ex.status}</td>
                      <td className="px-4 py-3 tabular-nums">{ex.durationMs}ms</td>
                      <td className={`px-4 py-3 ${mutedText}`}>{formatShortDate(ex.createdAt)}</td>
                      <td className="px-4 py-3 text-right space-x-2 whitespace-nowrap">
                        <button type="button" onClick={() => inspectSteps(ex.id)} className="text-blue-600 hover:underline">Steps</button>
                        {ex.status === 'running' && (
                          <button
                            type="button"
                            onClick={async () => { await adminApiFetch(`/api/v1/executions/${ex.id}/cancel`, { method: 'POST' }, sessionToken); load(); }}
                            className="text-amber-600 hover:underline"
                          >
                            Cancel
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={async () => { await adminApiFetch(`/api/v1/executions/${ex.id}/retry`, { method: 'POST' }, sessionToken); load(); }}
                          className="text-slate-600 hover:underline"
                        >
                          Retry
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Node Step Inspector Modal */}
      {selectedExec && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-start sm:items-center justify-center p-4 overflow-y-auto">
          <div className={`w-full max-w-2xl rounded-2xl border shadow-xl max-h-[88dvh] overflow-y-auto my-auto ${cardBg}`}>
            <div className="flex items-center justify-between p-4 border-b border-slate-200 dark:border-slate-800">
              <h3 className="text-sm font-semibold">Execution Step Logs (Secrets Redacted)</h3>
              <button type="button" onClick={() => setSelectedExec(null)}><X className="w-4 h-4" /></button>
            </div>
            <div className="p-4 space-y-3">
              {steps.map((s) => (
                <div key={s.id} className="rounded-lg border border-slate-200 dark:border-slate-800 p-3 text-xs space-y-1">
                  <div className="flex items-center justify-between font-medium">
                    <span>{s.nodeLabel} <code className={mutedText}>({s.nodeType})</code></span>
                    <span className={s.status === 'success' ? 'text-emerald-600' : 'text-rose-600'}>{s.status} • {s.durationMs}ms</span>
                  </div>
                  {s.errorMessage && <div className="text-rose-600">{s.errorMessage}</div>}
                  <pre className={`p-2 rounded text-[10px] overflow-x-auto max-h-40 ${isDark ? 'bg-slate-950' : 'bg-slate-100'}`}>
                    {JSON.stringify(s.outputData, null, 2)}
                  </pre>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

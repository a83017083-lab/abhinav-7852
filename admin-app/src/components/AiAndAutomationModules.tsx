import React, { useEffect, useState } from 'react';
import {
  BookOpen,
  Check,
  Code2,
  Copy,
  KeyRound,
  Play,
  Plus,
  RefreshCw,
  Send,
  Sparkles,
  Trash2,
  Workflow,
  X,
} from 'lucide-react';
import { adminApiFetch, getApiBaseUrl } from '../api';
import {
  formatShortDate,
  statusColorClass,
  type ApiKeyRecord,
  type ContentDraftRecord,
  type KnowledgeBaseRecord,
  type WebhookEventRecord,
  type WorkflowRecord,
} from '../crmTypes';
import { LeadPipelineFlowPanel } from './LeadPipelineFlowPanel';

// =============================================================================
// AI ASSISTANT (Provider-agnostic, uses real portfolio & KB context)
// =============================================================================
export const AiAssistantModule: React.FC = () => {
  const [prompt, setPrompt] = useState('');
  const [mode, setMode] = useState('general');
  const [messages, setMessages] = useState<Array<{ role: 'user' | 'assistant' | 'error'; text: string }>>([]);
  const [busy, setBusy] = useState(false);

  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!prompt.trim()) return;
    const text = prompt.trim();
    setMessages((p) => [...p, { role: 'user', text }]);
    setPrompt('');
    setBusy(true);
    try {
      const r = await adminApiFetch<{ reply: string }>('/api/v1/ai/assistant', { method: 'POST', body: { prompt: text, mode } });
      setMessages((p) => [...p, { role: 'assistant', text: r.reply }]);
    } catch (err) {
      setMessages((p) => [...p, { role: 'error', text: err instanceof Error ? err.message : 'AI provider unavailable.' }]);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      <div>
        <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-[var(--accent-purple)] font-semibold">Grounded Context Layer</p>
        <h2 className="text-2xl font-bold text-[var(--ink-primary)]">AI Assistant</h2>
        <p className="text-sm text-[var(--ink-muted)]">Draft follow-up emails, proposal outlines, lead summaries, or LinkedIn posts using your real portfolio & knowledge base.</p>
      </div>

      <div className="crm-card p-5 space-y-4">
        <div className="flex flex-wrap gap-2">
          {['general', 'lead_reply', 'proposal_draft', 'content_idea', 'followup_email'].map((m) => (
            <button key={m} type="button" onClick={() => setMode(m)} className={`px-3 py-1 rounded-lg text-xs font-medium border ${mode === m ? 'border-[var(--accent-purple)] bg-[var(--accent-purple-soft)] text-[var(--accent-purple)]' : 'border-[var(--border-subtle)] text-[var(--ink-muted)]'}`}>
              {m.replace('_', ' ')}
            </button>
          ))}
        </div>

        <div className="min-h-[280px] max-h-[460px] overflow-y-auto space-y-3 border border-[var(--border-subtle)] rounded-xl p-4 bg-[var(--bg-page)]">
          {messages.length === 0 ? (
            <div className="py-12 text-center text-sm text-[var(--ink-muted)] space-y-1">
              <Sparkles className="w-6 h-6 text-[var(--accent-purple)] mx-auto" />
              <p>Ask for a draft reply, proposal outline, or automation scoping brief.</p>
              <p className="text-xs">Requires <code className="font-mono">GEMINI_API_KEY</code> in server secrets. Drafts never send automatically.</p>
            </div>
          ) : (
            messages.map((m, i) => (
              <div
                key={i}
                className={`rounded-xl px-4 py-3 text-sm whitespace-pre-wrap ${
                  m.role === 'user'
                    ? 'bg-[var(--accent)] text-white ml-auto max-w-[85%]'
                    : m.role === 'error'
                      ? 'bg-amber-50 dark:bg-amber-950/40 border border-amber-300 text-amber-800 dark:text-amber-300 max-w-[90%]'
                      : 'bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--ink-primary)] max-w-[90%]'
                }`}
              >
                {m.text}
              </div>
            ))
          )}
        </div>

        <form onSubmit={send} className="flex items-center gap-2">
          <input className="crm-input flex-1" value={prompt} onChange={(e) => setPrompt(e.target.value)} placeholder="e.g. Draft a follow-up email for a founder interested in an n8n WhatsApp lead bot..." />
          <button type="submit" disabled={busy} className="crm-btn-primary shrink-0">
            <Send className="w-3.5 h-3.5" /> {busy ? 'Thinking...' : 'Generate'}
          </button>
        </form>
      </div>
    </div>
  );
};

// =============================================================================
// AUTOMATION CENTER (Blueprints & Onboarding Flow Points)
// =============================================================================
export const AutomationCenterModule: React.FC<{ onOpenN8n: () => void }> = ({ onOpenN8n }) => {
  const [workflows, setWorkflows] = useState<WorkflowRecord[]>([]);
  useEffect(() => {
    void adminApiFetch<{ workflows: WorkflowRecord[] }>('/api/v1/workflows').then((d) => setWorkflows(d.workflows));
  }, []);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap justify-between items-center gap-3">
        <div>
          <h2 className="text-2xl font-bold text-[var(--ink-primary)]">Automation Center</h2>
          <p className="text-sm text-[var(--ink-muted)]">Trigger points connecting CRM events (leads, clients, proposals, invoices, content) to external n8n workflows.</p>
        </div>
        <button type="button" onClick={onOpenN8n} className="crm-btn-primary"><Workflow className="w-3.5 h-3.5" /> Configure Webhooks</button>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {workflows.map((w) => (
          <div key={w.id} className="crm-card p-5 space-y-2.5">
            <div className="flex justify-between items-start gap-2">
              <span className="font-mono text-[10px] font-semibold text-[var(--accent-purple)] uppercase">{w.triggerEvent}</span>
              <span className={`font-mono text-[10px] font-semibold ${statusColorClass(w.connectionStatus)}`}>
                {w.connectionStatus.replace('_', ' ')}
              </span>
            </div>
            <h3 className="text-base font-bold text-[var(--ink-primary)]">{w.name}</h3>
            <p className="text-xs text-[var(--ink-muted)] leading-relaxed">{w.description}</p>
            <p className="text-[11px] font-mono text-[var(--ink-muted)] pt-2 border-t border-[var(--border-subtle)]">
              {w.webhookUrl ? w.webhookUrl : 'Webhook URL pending configuration'}
            </p>
          </div>
        ))}
      </div>
    </div>
  );
};

// =============================================================================
// N8N INTEGRATIONS (Workflow Registry, Test Trigger, Delivery Logs, Retry)
// =============================================================================
export const N8nIntegrationsModule: React.FC = () => {
  const [workflows, setWorkflows] = useState<WorkflowRecord[]>([]);
  const [events, setEvents] = useState<WebhookEventRecord[]>([]);
  const [showModal, setShowModal] = useState(false);
  const [testingId, setTestingId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [form, setForm] = useState({
    name: '',
    category: 'lead_capture',
    triggerEvent: 'lead.created',
    webhookUrl: '',
    httpMethod: 'POST' as WorkflowRecord['httpMethod'],
    authType: 'none' as WorkflowRecord['authType'],
    authSecretEnvName: '',
    timeoutMs: 8000,
    retryCount: 2,
    isEnabled: false,
  });

  const load = async () => {
    const [w, e] = await Promise.all([
      adminApiFetch<{ workflows: WorkflowRecord[] }>('/api/v1/workflows'),
      adminApiFetch<{ events: WebhookEventRecord[] }>('/api/v1/webhook-events'),
    ]);
    setWorkflows(w.workflows);
    setEvents(e.events);
  };
  useEffect(() => { void load(); }, []);

  const testWorkflow = async (w: WorkflowRecord) => {
    setTestingId(w.id);
    setError(null);
    setNotice(null);
    try {
      const r = await adminApiFetch<{ result: { status: string; statusCode: number | null; durationMs: number; errorMessage: string } }>(
        `/api/v1/workflows/${w.id}/test`,
        { method: 'POST', body: {} }
      );
      if (r.result.status === 'success') {
        setNotice(`Test succeeded: HTTP ${r.result.statusCode} in ${r.result.durationMs}ms.`);
      } else {
        setError(`Test failed: ${r.result.errorMessage || `HTTP ${r.result.statusCode}`}`);
      }
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Test failed.');
    } finally {
      setTestingId(null);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap justify-between items-center gap-3">
        <div>
          <h2 className="text-2xl font-bold text-[var(--ink-primary)]">n8n Integrations</h2>
          <p className="text-sm text-[var(--ink-muted)]">Register outbound webhook endpoints, run real connection tests, inspect delivery logs, and retry failures.</p>
        </div>
        <button type="button" onClick={() => setShowModal(true)} className="crm-btn-primary"><Plus className="w-3.5 h-3.5" /> Add Workflow</button>
      </div>

      {notice && <div className="rounded-lg border border-emerald-300 bg-emerald-50 dark:bg-emerald-950/30 px-4 py-2.5 text-xs text-emerald-800 dark:text-emerald-300">{notice}</div>}
      {error && <div className="rounded-lg border border-rose-300 bg-rose-50 dark:bg-rose-950/30 px-4 py-2.5 text-xs text-rose-800 dark:text-rose-300">{error}</div>}

      <LeadPipelineFlowPanel />

      <div className="crm-card overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead className="bg-[var(--bg-page)] border-b border-[var(--border-subtle)] text-[var(--ink-muted)]">
            <tr><th className="p-3">Workflow</th><th className="p-3">Trigger</th><th className="p-3">Method / Endpoint</th><th className="p-3">Status</th><th className="p-3 text-right">Actions</th></tr>
          </thead>
          <tbody className="divide-y divide-[var(--border-subtle)]">
            {workflows.map((w) => (
              <tr key={w.id}>
                <td className="p-3 font-semibold text-[var(--ink-primary)]">{w.name}</td>
                <td className="p-3 font-mono text-[11px]">{w.triggerEvent}</td>
                <td className="p-3 font-mono text-[11px] text-[var(--ink-muted)] max-w-[260px] truncate">
                  {w.httpMethod} · {w.webhookUrl || 'Not configured'}
                </td>
                <td className={`p-3 font-mono text-[10px] uppercase font-semibold ${statusColorClass(w.connectionStatus)}`}>
                  {w.connectionStatus.replace('_', ' ')}
                </td>
                <td className="p-3 text-right space-x-2 whitespace-nowrap">
                  <button
                    type="button"
                    disabled={!w.webhookUrl || testingId === w.id}
                    onClick={() => void testWorkflow(w)}
                    className="inline-flex items-center gap-1 text-[var(--accent)] font-medium disabled:opacity-40 hover:underline"
                  >
                    <Play className="w-3 h-3" /> {testingId === w.id ? 'Testing...' : 'Test'}
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      await adminApiFetch(`/api/v1/workflows/${w.id}`, { method: 'DELETE' });
                      setWorkflows((p) => p.filter((x) => x.id !== w.id));
                    }}
                    className="text-rose-500 hover:underline"
                  >
                    Delete
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Delivery Logs */}
      <div className="crm-card p-5 space-y-3">
        <div className="flex justify-between items-center">
          <h3 className="text-sm font-bold">Webhook Delivery & Error Logs</h3>
          <button type="button" onClick={() => void load()} className="crm-btn-secondary text-xs"><RefreshCw className="w-3 h-3" /> Refresh</button>
        </div>
        {events.length === 0 ? (
          <p className="text-xs text-[var(--ink-muted)] py-6 text-center">No webhook deliveries logged yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[var(--border-subtle)] text-[var(--ink-muted)]">
                <tr><th className="py-2">Event</th><th className="py-2">Dir</th><th className="py-2">Status</th><th className="py-2">Code</th><th className="py-2">Time</th><th className="py-2 text-right">Retry</th></tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {events.map((ev) => (
                  <tr key={ev.id}>
                    <td className="py-2 font-mono text-[11px]">{ev.eventType}</td>
                    <td className="py-2 uppercase text-[10px]">{ev.direction}</td>
                    <td className={`py-2 font-mono text-[10px] uppercase font-semibold ${statusColorClass(ev.status)}`}>{ev.status}</td>
                    <td className="py-2 font-mono">{ev.statusCode ?? '—'}</td>
                    <td className="py-2 font-mono text-[11px] text-[var(--ink-muted)]">{formatShortDate(ev.createdAt)}</td>
                    <td className="py-2 text-right">
                      {ev.direction === 'outbound' && ev.status === 'failed' && (
                        <button
                          type="button"
                          onClick={async () => {
                            await adminApiFetch(`/api/v1/webhook-events/${ev.id}/retry`, { method: 'POST' });
                            await load();
                          }}
                          className="text-[var(--accent)] font-medium hover:underline"
                        >
                          Retry
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {showModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setError(null);
              try {
                const r = await adminApiFetch<{ workflow: WorkflowRecord }>('/api/v1/workflows', { method: 'POST', body: form });
                setWorkflows((p) => [r.workflow, ...p]);
                setShowModal(false);
              } catch (err) {
                setError(err instanceof Error ? err.message : 'Failed to save workflow.');
              }
            }}
            className="crm-card max-w-lg w-full p-6 space-y-3"
          >
            <div className="flex justify-between items-center"><h3 className="text-lg font-bold">Register n8n Workflow</h3><button type="button" onClick={() => setShowModal(false)}><X className="w-5 h-5 text-[var(--ink-muted)]" /></button></div>
            <div className="min-w-0"><label className="crm-label">Name *</label><input required className="crm-input" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 items-end">
              <div className="min-w-0"><label className="crm-label">Trigger Event</label><select className="crm-input" value={form.triggerEvent} onChange={(e) => setForm({ ...form, triggerEvent: e.target.value })}><option value="lead.created">lead.created</option><option value="lead.qualified">lead.qualified</option><option value="client.created">client.created</option><option value="invoice.created">invoice.created</option><option value="content.approved">content.approved</option><option value="manual">manual</option></select></div>
              <div className="min-w-0"><label className="crm-label">HTTP Method</label><select className="crm-input" value={form.httpMethod} onChange={(e) => setForm({ ...form, httpMethod: e.target.value as typeof form.httpMethod })}><option>POST</option><option>PUT</option><option>PATCH</option><option>GET</option><option>DELETE</option></select></div>
            </div>
            <div className="min-w-0"><label className="crm-label">Public Webhook URL (https://...)</label><input className="crm-input font-mono text-xs" placeholder="https://n8n.yourdomain.com/webhook/..." value={form.webhookUrl} onChange={(e) => setForm({ ...form, webhookUrl: e.target.value })} /></div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 items-end">
              <div className="min-w-0"><label className="crm-label">Auth Type</label><select className="crm-input" value={form.authType} onChange={(e) => setForm({ ...form, authType: e.target.value as typeof form.authType })}><option value="none">None</option><option value="bearer_env">Bearer Token (Env)</option><option value="header_env">Secret Header (Env)</option><option value="hmac_env">HMAC SHA-256 (Env)</option></select></div>
              <div className="min-w-0"><label className="crm-label" title="Secret Env Var Name">Secret Env Var Name</label><input className="crm-input font-mono text-xs" placeholder="N8N_WEBHOOK_SECRET" value={form.authSecretEnvName} onChange={(e) => setForm({ ...form, authSecretEnvName: e.target.value })} /></div>
            </div>
            <label className="flex items-center gap-2 text-xs pt-1"><input type="checkbox" checked={form.isEnabled} onChange={(e) => setForm({ ...form, isEnabled: e.target.checked })} /> Enable automatic trigger delivery</label>
            <div className="flex justify-end gap-2 pt-2"><button type="button" onClick={() => setShowModal(false)} className="crm-btn-secondary">Cancel</button><button type="submit" className="crm-btn-primary">Register Workflow</button></div>
          </form>
        </div>
      )}
    </div>
  );
};

// =============================================================================
// API MANAGEMENT (Hashed Keys + Interactive OpenAPI / n8n Docs)
// =============================================================================
export const ApiManagementModule: React.FC = () => {
  const [keys, setKeys] = useState<ApiKeyRecord[]>([]);
  const [newKeyName, setNewKeyName] = useState('');
  const [revealedKey, setRevealedKey] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [openApi, setOpenApi] = useState<{ info?: { title: string; version: string }; paths?: Record<string, Record<string, { summary?: string; tags?: string[] }>> } | null>(null);

  const load = async () => {
    const [k, s] = await Promise.all([
      adminApiFetch<{ apiKeys: ApiKeyRecord[] }>('/api/v1/api-keys'),
      fetch(`${getApiBaseUrl()}/api/v1/openapi.json`).then((r) => r.json()).catch(() => null),
    ]);
    setKeys(k.apiKeys);
    setOpenApi(s);
  };
  useEffect(() => { void load(); }, []);

  const createKey = async (e: React.FormEvent) => {
    e.preventDefault();
    const r = await adminApiFetch<{ apiKey: ApiKeyRecord; rawKey: string }>('/api/v1/api-keys', {
      method: 'POST',
      body: { name: newKeyName.trim(), scopes: ['webhooks:write'] },
    });
    setKeys((p) => [r.apiKey, ...p]);
    setRevealedKey(r.rawKey);
    setNewKeyName('');
  };

  const origin = getApiBaseUrl() || (typeof window !== 'undefined' ? window.location.origin : 'https://your-domain.com');
  const curlExample = `curl -X POST "${origin}/api/v1/webhooks/lead-pipeline" \\
  -H "Content-Type: application/json" \\
  -H "X-API-Key: ak_live_YOUR_KEY" \\
  -H "X-Idempotency-Key: n8n-exec-001" \\
  -d '{"name":"Riya Sharma","email":"riya@example.com","phone":"+91 98765 43210","company":"Acme Ops","service":"n8n Automation","budget":"₹1L","message":"Need an automated lead CRM pipeline this week."}'`;

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-2xl font-bold text-[var(--ink-primary)]">API Management & Documentation</h2>
        <p className="text-sm text-[var(--ink-muted)]">Generate scoped SHA-256 hashed API keys for n8n HTTP Request nodes and inspect live OpenAPI 3.1 endpoints.</p>
      </div>

      {/* Create Key */}
      <div className="crm-card p-5 space-y-4">
        <form onSubmit={createKey} className="flex flex-wrap items-center gap-2">
          <input required className="crm-input flex-1 min-w-[200px]" placeholder="API key label (e.g. n8n Production Lead Flow)" value={newKeyName} onChange={(e) => setNewKeyName(e.target.value)} />
          <button type="submit" className="crm-btn-primary shrink-0"><KeyRound className="w-3.5 h-3.5" /> Generate API Key</button>
        </form>

        {revealedKey && (
          <div className="rounded-xl border border-amber-300 bg-amber-50 dark:bg-amber-950/30 p-4 space-y-2">
            <p className="text-xs font-bold text-amber-800 dark:text-amber-300">Copy this API key now — it will never be shown again.</p>
            <div className="flex items-center gap-2">
              <code className="flex-1 font-mono text-xs bg-[var(--bg-surface)] px-3 py-2 rounded border border-[var(--border-subtle)] break-all">{revealedKey}</code>
              <button
                type="button"
                onClick={async () => {
                  await navigator.clipboard.writeText(revealedKey);
                  setCopied(true);
                  setTimeout(() => setCopied(false), 1800);
                }}
                className="crm-btn-secondary text-xs shrink-0"
              >
                {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />} {copied ? 'Copied' : 'Copy'}
              </button>
            </div>
          </div>
        )}

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[var(--border-subtle)] text-[var(--ink-muted)]">
              <tr><th className="py-2">Name</th><th className="py-2">Prefix</th><th className="py-2">Scopes</th><th className="py-2">Status</th><th className="py-2 text-right">Action</th></tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)]">
              {keys.length === 0 ? <tr><td colSpan={5} className="py-6 text-center text-[var(--ink-muted)]">No API keys created yet.</td></tr> : keys.map((k) => (
                <tr key={k.id}>
                  <td className="py-2.5 font-semibold">{k.name}</td>
                  <td className="py-2.5 font-mono">{k.keyPrefix}••••</td>
                  <td className="py-2.5 font-mono text-[11px]">{k.scopes.join(', ')}</td>
                  <td className={`py-2.5 font-mono text-[10px] uppercase font-semibold ${k.revokedAt ? 'text-rose-600' : 'text-emerald-600'}`}>{k.revokedAt ? 'Revoked' : 'Active'}</td>
                  <td className="py-2.5 text-right">
                    {!k.revokedAt && (
                      <button
                        type="button"
                        onClick={async () => {
                          await adminApiFetch(`/api/v1/api-keys/${k.id}/revoke`, { method: 'POST' });
                          await load();
                        }}
                        className="text-rose-600 hover:underline font-medium"
                      >
                        Revoke
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* n8n cURL Example */}
      <div className="crm-card p-5 space-y-2.5">
        <h3 className="text-sm font-bold flex items-center gap-1.5"><Code2 className="w-4 h-4 text-[var(--accent)]" /> n8n HTTP Request Node Example</h3>
        <pre className="rounded-lg bg-slate-900 text-slate-100 p-4 text-[11px] font-mono overflow-x-auto leading-relaxed">{curlExample}</pre>
      </div>

      {/* OpenAPI Interactive Spec */}
      <div className="crm-card p-5 space-y-3">
        <div className="flex justify-between items-center">
          <h3 className="text-sm font-bold">OpenAPI 3.1 Endpoint Explorer</h3>
          <a href={`${origin}/api/v1/openapi.json`} target="_blank" rel="noreferrer" className="text-xs font-medium text-[var(--accent)] hover:underline">
            Download openapi.json
          </a>
        </div>
        <div className="divide-y divide-[var(--border-subtle)] max-h-[420px] overflow-y-auto">
          {openApi?.paths && Object.entries(openApi.paths).map(([pathKey, methods]) =>
            Object.entries(methods).map(([method, info]) => (
              <div key={`${method}-${pathKey}`} className="py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2.5">
                  <span className="font-mono text-[10px] font-bold uppercase px-2 py-0.5 rounded bg-[var(--accent-soft)] text-[var(--accent)] w-14 text-center">{method}</span>
                  <code className="font-mono text-[var(--ink-primary)]">{pathKey}</code>
                </div>
                <span className="text-[var(--ink-muted)] text-[11px]">{info.summary}</span>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};

// =============================================================================
// CONTENT MANAGEMENT (Blog/Social Drafts — Owner Approval Required)
// =============================================================================
export const ContentManagementModule: React.FC = () => {
  const [drafts, setDrafts] = useState<ContentDraftRecord[]>([]);
  const [form, setForm] = useState({ title: '', channel: 'blog', summary: '', body: '' });

  useEffect(() => {
    void adminApiFetch<{ drafts: ContentDraftRecord[] }>('/api/v1/content-drafts').then((d) => setDrafts(d.drafts));
  }, []);

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-2xl font-bold text-[var(--ink-primary)]">Content Management</h2>
        <p className="text-sm text-[var(--ink-muted)]">Prepare blog articles, LinkedIn posts, and content calendar drafts. Everything stays in draft until you approve it.</p>
      </div>
      <div className="grid lg:grid-cols-12 gap-5">
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            const r = await adminApiFetch<{ draft: ContentDraftRecord }>('/api/v1/content-drafts', { method: 'POST', body: form });
            setDrafts((p) => [r.draft, ...p]);
            setForm({ title: '', channel: 'blog', summary: '', body: '' });
          }}
          className="lg:col-span-5 crm-card p-5 space-y-3 h-fit"
        >
          <h3 className="text-sm font-bold">New Content Draft</h3>
          <div className="min-w-0">
            <label className="crm-label">Headline / Title *</label>
            <input required className="crm-input crm-input-sm" placeholder="Headline / Title" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
          </div>
          <div className="min-w-0">
            <label className="crm-label">Channel</label>
            <select className="crm-input crm-input-sm" value={form.channel} onChange={(e) => setForm({ ...form, channel: e.target.value })}><option value="blog">Blog Article</option><option value="linkedin">LinkedIn Post</option><option value="x">X / Thread</option><option value="youtube">YouTube Script</option><option value="newsletter">Newsletter</option></select>
          </div>
          <div className="min-w-0">
            <label className="crm-label">Short Summary</label>
            <input className="crm-input crm-input-sm" placeholder="One-line takeaway" value={form.summary} onChange={(e) => setForm({ ...form, summary: e.target.value })} />
          </div>
          <div className="min-w-0">
            <label className="crm-label">Draft Content</label>
            <textarea rows={5} className="crm-input crm-input-sm" placeholder="Draft content..." value={form.body} onChange={(e) => setForm({ ...form, body: e.target.value })} />
          </div>
          <button type="submit" className="crm-btn-primary crm-btn-sm w-full">Save Draft</button>
        </form>
        <div className="lg:col-span-7 space-y-3">
          {drafts.length === 0 ? <div className="crm-card p-10 text-center text-xs text-[var(--ink-muted)]">No content drafts yet.</div> : drafts.map((d) => (
            <div key={d.id} className="crm-card p-4 space-y-2 text-xs">
              <div className="flex justify-between items-start gap-2">
                <div>
                  <span className="font-mono text-[10px] uppercase text-[var(--accent)] font-semibold">{d.channel}</span>
                  <h4 className="text-sm font-bold text-[var(--ink-primary)]">{d.title}</h4>
                </div>
                <span className={`font-mono text-[10px] uppercase font-semibold ${statusColorClass(d.status)}`}>{d.status}</span>
              </div>
              <p className="text-[var(--ink-secondary)] whitespace-pre-wrap">{d.body || d.summary}</p>
              <div className="flex gap-3 pt-2 border-t border-[var(--border-subtle)]">
                {d.status !== 'approved' && (
                  <button
                    type="button"
                    onClick={async () => {
                      const r = await adminApiFetch<{ draft: ContentDraftRecord }>(`/api/v1/content-drafts/${d.id}`, { method: 'PATCH', body: { status: 'approved' } });
                      setDrafts((p) => p.map((x) => (x.id === d.id ? r.draft : x)));
                    }}
                    className="text-emerald-600 font-semibold hover:underline"
                  >
                    Approve Draft
                  </button>
                )}
                <button
                  type="button"
                  onClick={async () => {
                    await adminApiFetch(`/api/v1/content-drafts/${d.id}`, { method: 'DELETE' });
                    setDrafts((p) => p.filter((x) => x.id !== d.id));
                  }}
                  className="text-rose-500 hover:underline"
                >
                  Delete
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

// =============================================================================
// KNOWLEDGE BASE (Context for AI Assistant)
// =============================================================================
export const KnowledgeBaseModule: React.FC = () => {
  const [entries, setEntries] = useState<KnowledgeBaseRecord[]>([]);
  const [form, setForm] = useState({ category: 'faq', title: '', content: '' });

  useEffect(() => {
    void adminApiFetch<{ entries: KnowledgeBaseRecord[] }>('/api/v1/knowledge-base').then((d) => setEntries(d.entries));
  }, []);

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-2xl font-bold text-[var(--ink-primary)]">Knowledge Base</h2>
        <p className="text-sm text-[var(--ink-muted)]">Store verified bio, skills, FAQs, services, and business policies used to ground your AI Assistant.</p>
      </div>
      <div className="grid lg:grid-cols-12 gap-5">
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            const r = await adminApiFetch<{ entry: KnowledgeBaseRecord }>('/api/v1/knowledge-base', { method: 'POST', body: form });
            setEntries((p) => [r.entry, ...p]);
            setForm({ category: 'faq', title: '', content: '' });
          }}
          className="lg:col-span-4 crm-card p-5 space-y-3 h-fit"
        >
          <h3 className="text-sm font-bold flex items-center gap-1.5"><BookOpen className="w-4 h-4 text-[var(--accent)]" /> Add Entry</h3>
          <div className="min-w-0">
            <label className="crm-label">Category</label>
            <select className="crm-input crm-input-sm" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}><option value="bio">Bio</option><option value="skills">Skills</option><option value="services">Services</option><option value="projects">Projects</option><option value="faq">FAQ</option><option value="experience">Experience</option><option value="policy">Business Policy</option></select>
          </div>
          <div className="min-w-0">
            <label className="crm-label">Title *</label>
            <input required className="crm-input crm-input-sm" placeholder="e.g. Standard Pricing Policy" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
          </div>
          <div className="min-w-0">
            <label className="crm-label">Content *</label>
            <textarea required rows={5} className="crm-input crm-input-sm" placeholder="Grounded facts, pricing policies, or FAQs..." value={form.content} onChange={(e) => setForm({ ...form, content: e.target.value })} />
          </div>
          <button type="submit" className="crm-btn-primary crm-btn-sm w-full">Add Knowledge</button>
        </form>
        <div className="lg:col-span-8 space-y-3">
          {entries.length === 0 ? <div className="crm-card p-10 text-center text-xs text-[var(--ink-muted)]">No knowledge base entries yet.</div> : entries.map((k) => (
            <div key={k.id} className="crm-card p-4 space-y-1.5 text-xs">
              <div className="flex justify-between">
                <div>
                  <span className="font-mono text-[10px] uppercase text-[var(--accent)] font-semibold">{k.category}</span>
                  <h4 className="font-bold text-[var(--ink-primary)] text-sm">{k.title}</h4>
                </div>
                <button
                  type="button"
                  onClick={async () => {
                    await adminApiFetch(`/api/v1/knowledge-base/${k.id}`, { method: 'DELETE' });
                    setEntries((p) => p.filter((x) => x.id !== k.id));
                  }}
                  className="text-rose-500"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
              <p className="text-[var(--ink-secondary)] whitespace-pre-wrap">{k.content}</p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

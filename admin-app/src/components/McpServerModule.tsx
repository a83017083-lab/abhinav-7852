import React, { useCallback, useEffect, useState } from 'react';
import { Check, Copy, KeyRound, Loader2, Play, RefreshCw, Server, Shield, X } from 'lucide-react';
import { getApiBaseUrl } from '../api';
import { moduleApiFetch as adminApiFetch } from './moduleApiFetch';
import { formatShortDate } from '../crmTypes';

interface McpServerCfg {
  id: string;
  name: string;
  version: string;
  protocolVersion: string;
  endpointPath: string;
  isEnabled: boolean;
  rateLimitPerMinute: number;
  requireApprovalForWrites: boolean;
}

interface McpClientRow {
  id: string;
  name: string;
  description: string;
  tokenPrefix: string;
  status: string;
  allowedTools: string[];
  rateLimitPerMinute: number;
  lastUsedAt: string | null;
}

interface McpToolRow {
  name: string;
  displayName: string;
  category: string;
  integrationId: string | null;
  description: string;
  isWriteAction: boolean;
  requiresApproval: boolean;
  isEnabled: boolean;
  callCount: number;
}

interface McpLogRow {
  id: string;
  clientName: string;
  method: string;
  toolName: string;
  status: string;
  outputSummary: string;
  errorMessage: string;
  durationMs: number;
  createdAt: string;
}

interface ExternalMcpRow {
  id: string;
  name: string;
  endpointUrl: string;
  status: string;
  discoveredTools: Array<{ name: string; description?: string }>;
  lastPingAt: string | null;
  lastError: string;
  isEnabled: boolean;
}

export function McpServerModule({
  sessionToken,
  isDark,
  onToast,
}: {
  sessionToken: string;
  isDark: boolean;
  onToast: (msg: string, type?: 'success' | 'error') => void;
}) {
  const [tab, setTab] = useState<'overview' | 'clients' | 'tools' | 'external' | 'tester' | 'logs'>('overview');
  const [loading, setLoading] = useState(true);
  const [server, setServer] = useState<McpServerCfg | null>(null);
  const [stats, setStats] = useState({ toolsTotal: 0, toolsEnabled: 0, clientsApproved: 0, resourcesCount: 4 });
  const [clients, setClients] = useState<McpClientRow[]>([]);
  const [tools, setTools] = useState<McpToolRow[]>([]);
  const [logs, setLogs] = useState<McpLogRow[]>([]);
  const [extServers, setExtServers] = useState<ExternalMcpRow[]>([]);
  const [extName, setExtName] = useState('');
  const [extUrl, setExtUrl] = useState('');
  const [extToken, setExtToken] = useState('');

  const [newClientName, setNewClientName] = useState('');
  const [mintedToken, setMintedToken] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const [testTool, setTestTool] = useState('get_leads');
  const [testArgs, setTestArgs] = useState('{"limit": 5}');
  const [testOutput, setTestOutput] = useState<string>('');
  const [testing, setTesting] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [s, c, t, l, ext] = await Promise.all([
        adminApiFetch<{ server: McpServerCfg; stats: typeof stats }>('/api/v1/mcp/server', {}, sessionToken),
        adminApiFetch<{ clients: McpClientRow[] }>('/api/v1/mcp/clients', {}, sessionToken),
        adminApiFetch<{ tools: McpToolRow[] }>('/api/v1/mcp/tools', {}, sessionToken),
        adminApiFetch<{ logs: McpLogRow[] }>('/api/v1/mcp/logs', {}, sessionToken),
        adminApiFetch<{ servers: ExternalMcpRow[] }>('/api/v1/mcp/external-servers', {}, sessionToken).catch(() => ({ servers: [] })),
      ]);
      setServer(s.server);
      setStats({ ...s.stats, resourcesCount: s.stats?.resourcesCount ?? 4 });
      setClients(c.clients || []);
      setTools(t.tools || []);
      setLogs(l.logs || []);
      setExtServers(ext.servers || []);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to load MCP Server.', 'error');
    } finally {
      setLoading(false);
    }
  }, [sessionToken, onToast]);

  useEffect(() => {
    load();
  }, [load]);

  const cardBg = isDark ? 'bg-slate-900 border-slate-800 text-slate-100' : 'bg-white border-slate-200 text-slate-900';
  const mutedText = isDark ? 'text-slate-400' : 'text-slate-500';
  const apiOrigin = getApiBaseUrl() || (typeof window !== 'undefined' ? window.location.origin : '');

  const updateServer = async (patch: Partial<McpServerCfg>) => {
    try {
      const res = await adminApiFetch<{ server: McpServerCfg }>('/api/v1/mcp/server', { method: 'PUT', body: JSON.stringify(patch) }, sessionToken);
      setServer(res.server);
      onToast('MCP Server settings updated.', 'success');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Update failed.', 'error');
    }
  };

  const handleMintClient = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await adminApiFetch<{ rawToken: string; note: string }>(
        '/api/v1/mcp/clients',
        { method: 'POST', body: JSON.stringify({ name: newClientName.trim(), autoApprove: false, allowedTools: ['get_leads', 'get_clients', 'get_tasks'] }) },
        sessionToken
      );
      setMintedToken(res.rawToken);
      setNewClientName('');
      onToast('MCP Client token created (approve & copy now).', 'success');
      await load();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to create client.', 'error');
    }
  };

  const handleAddExternalServer = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await adminApiFetch(
        '/api/v1/mcp/external-servers',
        { method: 'POST', body: JSON.stringify({ name: extName.trim(), endpointUrl: extUrl.trim(), authToken: extToken.trim() || undefined }) },
        sessionToken
      );
      setExtName('');
      setExtUrl('');
      setExtToken('');
      onToast('External MCP server added (encrypted at rest).', 'success');
      await load();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to add external MCP server.', 'error');
    }
  };

  const toggleTool = async (t: McpToolRow, field: 'isEnabled' | 'requiresApproval') => {
    try {
      await adminApiFetch(
        `/api/v1/mcp/tools/${encodeURIComponent(t.name)}`,
        { method: 'PATCH', body: JSON.stringify({ [field]: !t[field] }) },
        sessionToken
      );
      setTools((prev) => prev.map((r) => (r.name === t.name ? { ...r, [field]: !r[field] } : r)));
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to update tool.', 'error');
    }
  };

  const handleRunTestTool = async () => {
    setTesting(true);
    try {
      const parsed = JSON.parse(testArgs || '{}');
      const res = await adminApiFetch<unknown>(
        '/api/v1/mcp/test-tool',
        { method: 'POST', body: JSON.stringify({ toolName: testTool, arguments: parsed }) },
        sessionToken
      );
      setTestOutput(JSON.stringify(res, null, 2));
      load();
    } catch (err) {
      setTestOutput(JSON.stringify({ error: err instanceof Error ? err.message : 'Invalid JSON or error' }, null, 2));
    } finally {
      setTesting(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="text-xl font-semibold tracking-tight">MCP Server & External Connections</h2>
          <p className={`text-xs mt-0.5 ${mutedText}`}>
            Streamable HTTP JSON-RPC 2.0 MCP Server (<code>2025-03-26</code>) + External MCP client manager. Fail-closed tool permissions & zero raw SQL exposure.
          </p>
        </div>
        <button type="button" onClick={load} className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border ${cardBg}`}>
          <RefreshCw className="w-3.5 h-3.5" /> Refresh
        </button>
      </div>

      <div className="flex flex-wrap gap-1.5 border-b pb-3 border-slate-200 dark:border-slate-800">
        {[
          { id: 'overview', label: 'Server Config' },
          { id: 'clients', label: `Clients (${clients.length})` },
          { id: 'tools', label: `Tools (${tools.length})` },
          { id: 'external', label: `External MCP (${extServers.length})` },
          { id: 'tester', label: 'Live Tool Tester' },
          { id: 'logs', label: `Logs (${logs.length})` },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id as typeof tab)}
            className={`px-3 py-1.5 text-xs font-medium rounded-lg ${tab === t.id ? 'bg-slate-900 text-white dark:bg-blue-600' : mutedText}`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="py-12 flex justify-center"><Loader2 className="w-5 h-5 animate-spin text-slate-400" /></div>
      ) : tab === 'overview' && server ? (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className={`rounded-xl border p-5 space-y-4 ${cardBg}`}>
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 font-semibold text-sm">
                <Server className="w-4 h-4 text-blue-600" /> {server.name}
              </div>
              <button
                type="button"
                onClick={() => updateServer({ isEnabled: !server.isEnabled })}
                className={`px-2.5 py-1 text-xs rounded border font-medium ${server.isEnabled ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-700' : 'border-rose-500/40 bg-rose-500/10 text-rose-700'}`}
              >
                {server.isEnabled ? 'Enabled' : 'Disabled'}
              </button>
            </div>
            <div className="text-xs space-y-2">
              <div className="flex justify-between gap-2"><span className={mutedText}>Protocol</span><code className="font-mono">{server.protocolVersion}</code></div>
              <div className="flex justify-between gap-2"><span className={mutedText}>RPC Endpoint</span><code className="font-mono break-all text-right">{apiOrigin}{server.endpointPath}</code></div>
              <div className="flex justify-between gap-2"><span className={mutedText}>Alias Endpoint</span><code className="font-mono break-all text-right">{apiOrigin}/mcp</code></div>
              <div className="flex justify-between gap-2"><span className={mutedText}>Auth</span><span>SHA-256 Bearer Token (<code>mcp_live_...</code>)</span></div>
              <div className="flex justify-between gap-2"><span className={mutedText}>Rate Limit</span><span>{server.rateLimitPerMinute} req / min / client</span></div>
              <div className="flex justify-between items-center pt-2 border-t border-slate-200 dark:border-slate-800">
                <span>Require Approval for Write Tools</span>
                <input
                  type="checkbox"
                  checked={server.requireApprovalForWrites}
                  onChange={() => updateServer({ requireApprovalForWrites: !server.requireApprovalForWrites })}
                />
              </div>
            </div>
          </div>

          <div className={`rounded-xl border p-5 space-y-3 ${cardBg}`}>
            <h3 className="text-sm font-semibold flex items-center gap-2"><Shield className="w-4 h-4 text-emerald-600" /> Security & Stats</h3>
            <div className="grid grid-cols-3 gap-3 text-center">
              <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800"><div className="text-xl font-semibold">{stats.toolsEnabled}</div><div className={`text-[10px] ${mutedText}`}>Enabled Tools</div></div>
              <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800"><div className="text-xl font-semibold">{stats.clientsApproved}</div><div className={`text-[10px] ${mutedText}`}>Active Clients</div></div>
              <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800"><div className="text-xl font-semibold">{stats.resourcesCount}</div><div className={`text-[10px] ${mutedText}`}>Safe Resources</div></div>
            </div>
            <p className={`text-xs ${mutedText}`}>
              Exposed resources: <code>crm://schema</code>, <code>crm://services</code>, <code>crm://automations</code>, <code>crm://integrations</code>. Empty client allowlists fail closed (zero tools).
            </p>
          </div>
        </div>
      ) : tab === 'external' ? (
        <div className="space-y-4">
          <form onSubmit={handleAddExternalServer} className={`rounded-xl border p-4 grid grid-cols-1 sm:grid-cols-[1fr_1.4fr_1fr_auto] gap-2 ${cardBg}`}>
            <input required value={extName} onChange={(e) => setExtName(e.target.value)} placeholder="Server name (e.g. GitHub MCP)" className={`px-3 py-2 text-xs rounded-lg border ${cardBg}`} />
            <input required type="url" value={extUrl} onChange={(e) => setExtUrl(e.target.value)} placeholder="https://mcp.example.com/mcp" className={`px-3 py-2 text-xs rounded-lg border font-mono ${cardBg}`} />
            <input type="password" value={extToken} onChange={(e) => setExtToken(e.target.value)} placeholder="Bearer token (optional, encrypted)" className={`px-3 py-2 text-xs rounded-lg border ${cardBg}`} />
            <button type="submit" className="px-4 py-2 text-xs font-medium rounded-lg bg-slate-900 text-white dark:bg-blue-600">Add Server</button>
          </form>
          <div className="space-y-2">
            {extServers.length === 0 ? (
              <div className={`rounded-xl border p-8 text-center text-xs ${cardBg} ${mutedText}`}>No external MCP servers configured yet.</div>
            ) : (
              extServers.map((s) => (
                <div key={s.id} className={`rounded-xl border p-4 flex flex-wrap items-center justify-between gap-3 text-xs ${cardBg}`}>
                  <div className="min-w-0">
                    <div className="font-semibold">{s.name} <span className={`ml-2 text-[10px] px-1.5 py-0.5 rounded border ${s.status === 'connected' ? 'border-emerald-500/40 text-emerald-600' : 'border-slate-400/40 text-slate-500'}`}>{s.status}</span></div>
                    <div className={`font-mono text-[11px] truncate ${mutedText}`}>{s.endpointUrl}</div>
                    {s.lastError && <div className="text-rose-500 text-[11px] mt-0.5">{s.lastError}</div>}
                    <div className={`text-[11px] mt-1 ${mutedText}`}>Discovered tools: {s.discoveredTools?.length || 0} {s.lastPingAt ? `• Checked ${formatShortDate(s.lastPingAt)}` : ''}</div>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={async () => {
                        try {
                          const r = await adminApiFetch<{ ok: boolean; error?: string; tools?: unknown[] }>(`/api/v1/mcp/external-servers/${s.id}/ping`, { method: 'POST' }, sessionToken);
                          onToast(r.ok ? `Connected! Discovered ${r.tools?.length || 0} tool(s).` : (r.error || 'Ping failed'), r.ok ? 'success' : 'error');
                          load();
                        } catch (err) { onToast(err instanceof Error ? err.message : 'Ping failed', 'error'); }
                      }}
                      className={`px-3 py-1.5 rounded-lg border ${cardBg}`}
                    >Ping & Discover</button>
                    <button
                      type="button"
                      onClick={async () => {
                        await adminApiFetch(`/api/v1/mcp/external-servers/${s.id}`, { method: 'DELETE' }, sessionToken);
                        onToast('Removed external MCP server.', 'success');
                        load();
                      }}
                      className="px-2.5 py-1.5 rounded-lg text-rose-600 hover:bg-rose-500/10"
                    >Delete</button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      ) : tab === 'clients' ? (
        <div className="space-y-4">
          <form onSubmit={handleMintClient} className={`rounded-xl border p-4 flex flex-col sm:flex-row gap-2 ${cardBg}`}>
            <input
              type="text"
              required
              value={newClientName}
              onChange={(e) => setNewClientName(e.target.value)}
              placeholder="Client name (e.g. Claude Desktop, Internal Agent)"
              className={`flex-1 px-3 py-2 text-xs rounded-lg border ${cardBg}`}
            />
            <button type="submit" className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-medium rounded-lg bg-slate-900 text-white dark:bg-blue-600">
              <KeyRound className="w-3.5 h-3.5" /> Generate Client Token
            </button>
          </form>

          {mintedToken && (
            <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-4 text-xs space-y-2">
              <div className="font-semibold text-amber-800 dark:text-amber-200">Copy this Bearer Token now — it is hashed and never shown again:</div>
              <div className="flex items-center gap-2">
                <code className="flex-1 p-2 rounded bg-white/80 dark:bg-slate-950 font-mono text-[11px] break-all">{mintedToken}</code>
                <button
                  type="button"
                  onClick={() => { navigator.clipboard.writeText(mintedToken); setCopied(true); setTimeout(() => setCopied(false), 1500); }}
                  className="px-2.5 py-2 rounded border bg-white dark:bg-slate-900"
                >
                  {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                </button>
                <button type="button" onClick={() => setMintedToken(null)}><X className="w-4 h-4" /></button>
              </div>
            </div>
          )}

          <div className={`rounded-xl border overflow-hidden ${cardBg}`}>
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className={isDark ? 'bg-slate-800/60' : 'bg-slate-50'}>
                  <tr>
                    <th className="px-4 py-2.5">Client</th>
                    <th className="px-4 py-2.5">Prefix</th>
                    <th className="px-4 py-2.5">Status</th>
                    <th className="px-4 py-2.5">Last Used</th>
                    <th className="px-4 py-2.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                  {clients.map((c) => (
                    <tr key={c.id}>
                      <td className="px-4 py-3 font-medium">{c.name}</td>
                      <td className="px-4 py-3 font-mono text-[11px]">{c.tokenPrefix}…</td>
                      <td className="px-4 py-3">{c.status}</td>
                      <td className={`px-4 py-3 ${mutedText}`}>{c.lastUsedAt ? formatShortDate(c.lastUsedAt) : 'Never'}</td>
                      <td className="px-4 py-3 text-right space-x-2">
                        {c.status !== 'revoked' ? (
                          <>
                            {c.status === 'pending' && (
                              <button
                                type="button"
                                onClick={async () => { await adminApiFetch(`/api/v1/mcp/clients/${c.id}/approve`, { method: 'POST' }, sessionToken); load(); }}
                                className="text-emerald-600 hover:underline"
                              >
                                Approve
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={async () => { await adminApiFetch(`/api/v1/mcp/clients/${c.id}/revoke`, { method: 'POST' }, sessionToken); load(); }}
                              className="text-rose-600 hover:underline"
                            >
                              Revoke
                            </button>
                          </>
                        ) : (
                          <>
                            <button
                              type="button"
                              onClick={async () => { await adminApiFetch(`/api/v1/mcp/clients/${c.id}/approve`, { method: 'POST' }, sessionToken); load(); }}
                              className="text-emerald-600 hover:underline"
                            >
                              Re-approve
                            </button>
                            <button
                              type="button"
                              onClick={async () => { await adminApiFetch(`/api/v1/mcp/clients/${c.id}`, { method: 'DELETE' }, sessionToken); load(); }}
                              className="text-rose-600 hover:underline"
                            >
                              Delete
                            </button>
                          </>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      ) : tab === 'tools' ? (
        <div className={`rounded-xl border overflow-hidden ${cardBg}`}>
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className={isDark ? 'bg-slate-800/60' : 'bg-slate-50'}>
                <tr>
                  <th className="px-4 py-2.5">Tool</th>
                  <th className="px-4 py-2.5">Category</th>
                  <th className="px-4 py-2.5">Calls</th>
                  <th className="px-4 py-2.5">Enabled</th>
                  <th className="px-4 py-2.5">Require Approval</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {tools.map((t) => (
                  <tr key={t.name}>
                    <td className="px-4 py-2.5">
                      <div className="font-mono font-medium">{t.name}</div>
                      <div className={`text-[11px] ${mutedText}`}>{t.description}</div>
                    </td>
                    <td className="px-4 py-2.5">{t.category}{t.integrationId ? ` (${t.integrationId})` : ''}</td>
                    <td className="px-4 py-2.5 tabular-nums">{t.callCount}</td>
                    <td className="px-4 py-2.5"><input type="checkbox" checked={t.isEnabled} onChange={() => toggleTool(t, 'isEnabled')} /></td>
                    <td className="px-4 py-2.5"><input type="checkbox" checked={t.requiresApproval} onChange={() => toggleTool(t, 'requiresApproval')} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : tab === 'tester' ? (
        <div className={`rounded-xl border p-4 space-y-3 ${cardBg}`}>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
            <div>
              <label className="block font-medium mb-1">Tool Name</label>
              <select value={testTool} onChange={(e) => setTestTool(e.target.value)} className={`w-full px-3 py-2 rounded-lg border ${cardBg}`}>
                {tools.map((t) => <option key={t.name} value={t.name}>{t.name} — {t.displayName}</option>)}
              </select>
            </div>
            <div>
              <label className="block font-medium mb-1">Arguments (JSON)</label>
              <input type="text" value={testArgs} onChange={(e) => setTestArgs(e.target.value)} className={`w-full px-3 py-2 rounded-lg border font-mono ${cardBg}`} />
            </div>
          </div>
          <button
            type="button"
            onClick={handleRunTestTool}
            disabled={testing}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-lg bg-slate-900 text-white dark:bg-blue-600"
          >
            <Play className="w-3.5 h-3.5" /> {testing ? 'Executing...' : 'Execute MCP Tool'}
          </button>
          {testOutput && (
            <pre className={`p-3 rounded-lg text-[11px] overflow-x-auto max-h-80 ${isDark ? 'bg-slate-950' : 'bg-slate-100'}`}>
              {testOutput}
            </pre>
          )}
        </div>
      ) : (
        <div className={`rounded-xl border overflow-hidden ${cardBg}`}>
          <div className="divide-y divide-slate-200 dark:divide-slate-800 max-h-[520px] overflow-y-auto">
            {logs.length === 0 ? (
              <div className={`p-8 text-center text-xs ${mutedText}`}>No MCP requests logged yet.</div>
            ) : (
              logs.map((l) => (
                <div key={l.id} className="px-4 py-3 flex items-start justify-between gap-4 text-xs">
                  <div className="min-w-0">
                    <div className="font-medium font-mono">{l.method}{l.toolName ? ` → ${l.toolName}` : ''}</div>
                    <div className={`truncate ${mutedText}`}>{l.clientName} • {l.errorMessage || l.outputSummary}</div>
                  </div>
                  <div className={`shrink-0 text-right ${mutedText}`}>
                    <div>{l.status} ({l.durationMs}ms)</div>
                    <div>{formatShortDate(l.createdAt)}</div>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}

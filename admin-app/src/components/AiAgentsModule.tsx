import React, { useCallback, useEffect, useState } from 'react';
import { Bot, Loader2, Play, Shield, Sparkles } from 'lucide-react';
import { moduleApiFetch as adminApiFetch } from './moduleApiFetch';
import { formatShortDate } from '../crmTypes';

interface AgentRow {
  id: string;
  slug: string;
  name: string;
  description: string;
  purpose: string;
  model: string;
  systemInstructions: string;
  memoryEnabled: boolean;
  knowledgeSources: string[];
  requireApprovalHighImpact: boolean;
  isEnabled: boolean;
  runCount: number;
  lastRunAt: string | null;
  lastError: string;
  tools: Array<{ toolName: string; isAllowed: boolean; requiresApproval: boolean }>;
}

export function AiAgentsModule({
  sessionToken,
  isDark,
  onToast,
}: {
  sessionToken: string;
  isDark: boolean;
  onToast: (msg: string, type?: 'success' | 'error') => void;
}) {
  const [loading, setLoading] = useState(true);
  const [agents, setAgents] = useState<AgentRow[]>([]);
  const [selected, setSelected] = useState<AgentRow | null>(null);
  const [prompt, setPrompt] = useState('');
  const [reply, setReply] = useState('');
  const [running, setRunning] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await adminApiFetch<{ agents: AgentRow[] }>('/api/v1/ai-agents', {}, sessionToken);
      setAgents(res.agents || []);
      if (!selected && res.agents?.length) setSelected(res.agents[0]);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to load AI Agents.', 'error');
    } finally {
      setLoading(false);
    }
  }, [sessionToken, onToast, selected]);

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sessionToken]);

  const cardBg = isDark ? 'bg-slate-900 border-slate-800 text-slate-100' : 'bg-white border-slate-200 text-slate-900';
  const mutedText = isDark ? 'text-slate-400' : 'text-slate-500';

  const handleSave = async () => {
    if (!selected) return;
    try {
      const res = await adminApiFetch<{ agent: AgentRow }>(
        `/api/v1/ai-agents/${selected.id}`,
        {
          method: 'PATCH',
          body: JSON.stringify({
            name: selected.name,
            model: selected.model,
            systemInstructions: selected.systemInstructions,
            memoryEnabled: selected.memoryEnabled,
            requireApprovalHighImpact: selected.requireApprovalHighImpact,
            isEnabled: selected.isEnabled,
          }),
        },
        sessionToken
      );
      setAgents((prev) => prev.map((a) => (a.id === selected.id ? { ...a, ...res.agent } : a)));
      setSelected((prev) => (prev && prev.id === selected.id ? { ...prev, ...res.agent } : prev));
      onToast('Agent configuration saved.', 'success');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to save agent.', 'error');
    }
  };

  const handleToggleTool = async (toolName: string, field: 'isAllowed' | 'requiresApproval') => {
    if (!selected) return;
    const nextTools = (selected.tools || []).map((t) =>
      t.toolName === toolName ? { ...t, [field]: !t[field] } : t
    );
    try {
      const res = await adminApiFetch<{ tools: AgentRow['tools'] }>(
        `/api/v1/ai-agents/${selected.id}/tools`,
        { method: 'PATCH', body: JSON.stringify({ tools: nextTools }) },
        sessionToken
      );
      const updated = res.tools || nextTools;
      setSelected((prev) => (prev ? { ...prev, tools: updated } : prev));
      setAgents((prev) => prev.map((a) => (a.id === selected.id ? { ...a, tools: updated } : a)));
      onToast(`Updated tool permission for ${toolName}.`, 'success');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to update tool permissions.', 'error');
    }
  };

  const handleRun = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selected || !prompt.trim()) return;
    setRunning(true);
    setReply('');
    try {
      const res = await adminApiFetch<{ reply: string }>(
        `/api/v1/ai-agents/${selected.id}/run`,
        { method: 'POST', body: JSON.stringify({ prompt }) },
        sessionToken
      );
      setReply(res.reply);
      const nowIso = new Date().toISOString();
      setSelected((prev) => (prev && prev.id === selected.id ? { ...prev, runCount: (prev.runCount || 0) + 1, lastRunAt: nowIso } : prev));
      setAgents((prev) => prev.map((a) => (a.id === selected.id ? { ...a, runCount: (a.runCount || 0) + 1, lastRunAt: nowIso } : a)));
      onToast('Agent completed grounded run.', 'success');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Agent run failed.', 'error');
    } finally {
      setRunning(false);
    }
  };

  if (loading) {
    return <div className="py-16 flex justify-center"><Loader2 className="w-5 h-5 animate-spin text-slate-400" /></div>;
  }

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-xl font-semibold tracking-tight">AI Agents</h2>
        <p className={`text-xs mt-0.5 ${mutedText}`}>
          Configure specialized CRM agents powered by multi-provider AI (Gemini, OpenAI, Anthropic), linked to MCP tools with high-impact approval boundaries.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-[300px_1fr] gap-4">
        <div className="space-y-2">
          {agents.map((a) => (
            <button
              key={a.id}
              type="button"
              onClick={() => { setSelected(a); setReply(''); }}
              className={`w-full text-left rounded-xl border p-3.5 transition ${cardBg} ${
                selected?.id === a.id ? 'border-blue-600 ring-1 ring-blue-500/30' : 'hover:opacity-90'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-sm font-semibold">
                  <Bot className="w-4 h-4 text-violet-600" /> {a.name}
                </span>
                <span className={`text-[10px] px-1.5 py-0.5 rounded border ${a.isEnabled ? 'border-emerald-500/30 text-emerald-600' : 'border-slate-400/30 text-slate-500'}`}>
                  {a.isEnabled ? 'Active' : 'Paused'}
                </span>
              </div>
              <p className={`text-[11px] mt-1 line-clamp-2 ${mutedText}`}>{a.description}</p>
              <div className={`text-[10px] mt-2 ${mutedText}`}>Runs: {a.runCount}{a.lastRunAt ? ` • Last ${formatShortDate(a.lastRunAt)}` : ''}</div>
            </button>
          ))}
        </div>

        {selected && (
          <div className={`rounded-xl border p-5 space-y-4 ${cardBg}`}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-base font-semibold flex items-center gap-1.5"><Sparkles className="w-4 h-4 text-violet-600" /> {selected.name}</h3>
                <p className={`text-xs ${mutedText}`}>{selected.purpose}</p>
              </div>
              <button type="button" onClick={handleSave} className="px-3 py-1.5 text-xs font-medium rounded-lg bg-slate-900 text-white dark:bg-blue-600">
                Save Config
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div>
                <label className="block font-medium mb-1">Model</label>
                <select
                  value={selected.model}
                  onChange={(e) => setSelected({ ...selected, model: e.target.value })}
                  className={`w-full px-3 py-2 rounded-lg border ${cardBg}`}
                >
                  <option value="gemini-helium">gemini-helium (Gemini Balanced)</option>
                  <option value="gemini-4-neon">gemini-4-neon (Gemini Reasoning)</option>
                  <option value="gemini-3.5-flash-lite">gemini-3.5-flash-lite (Gemini Fast)</option>
                  <option value="gpt-4o-mini">gpt-4o-mini (OpenAI)</option>
                  <option value="claude-sonnet-4-20250514">claude-sonnet-4 (Anthropic)</option>
                </select>
              </div>
              <div className="flex flex-wrap items-end gap-4 pb-2">
                <label className="flex items-center gap-1.5 cursor-pointer">
                  <input type="checkbox" checked={selected.isEnabled} onChange={() => setSelected({ ...selected, isEnabled: !selected.isEnabled })} /> Enabled
                </label>
                <label className="flex items-center gap-1.5 cursor-pointer">
                  <input type="checkbox" checked={selected.memoryEnabled} onChange={() => setSelected({ ...selected, memoryEnabled: !selected.memoryEnabled })} /> Memory
                </label>
                <label className="flex items-center gap-1.5 cursor-pointer">
                  <input type="checkbox" checked={selected.requireApprovalHighImpact} onChange={() => setSelected({ ...selected, requireApprovalHighImpact: !selected.requireApprovalHighImpact })} />
                  <Shield className="w-3 h-3 text-amber-600" /> Approve Writes
                </label>
              </div>
            </div>

            <div className="text-xs">
              <label className="block font-medium mb-1">System Instructions</label>
              <textarea
                rows={4}
                value={selected.systemInstructions}
                onChange={(e) => setSelected({ ...selected, systemInstructions: e.target.value })}
                className={`w-full p-2.5 rounded-lg border ${cardBg}`}
              />
            </div>

            <div className="text-xs">
              <div className="font-medium mb-1.5">Allowed MCP Tools (click to toggle)</div>
              <div className="flex flex-wrap gap-1.5">
                {(selected.tools || []).map((t) => (
                  <button
                    key={t.toolName}
                    type="button"
                    onClick={() => void handleToggleTool(t.toolName, 'isAllowed')}
                    className={`px-2 py-1 rounded border font-mono text-[10px] transition ${
                      t.isAllowed
                        ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                        : isDark
                          ? 'border-slate-700 text-slate-500 line-through'
                          : 'border-slate-200 text-slate-400 line-through'
                    }`}
                  >
                    {t.toolName}{t.requiresApproval ? ' (approval)' : ''}
                  </button>
                ))}
              </div>
            </div>

            <form onSubmit={handleRun} className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-2 text-xs">
              <label className="block font-semibold">Interactive Test Runner</label>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={prompt}
                  onChange={(e) => setPrompt(e.target.value)}
                  placeholder="Ask this agent to analyze CRM pipeline or draft a follow-up..."
                  className={`flex-1 px-3 py-2 rounded-lg border ${cardBg}`}
                />
                <button
                  type="submit"
                  disabled={running}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-violet-600 text-white font-medium hover:bg-violet-500"
                >
                  <Play className="w-3.5 h-3.5" /> {running ? 'Running...' : 'Run'}
                </button>
              </div>
              {reply && (
                <div className={`p-3 rounded-lg border whitespace-pre-wrap leading-relaxed ${isDark ? 'bg-slate-950 border-slate-800' : 'bg-slate-50 border-slate-200'}`}>
                  {reply}
                </div>
              )}
            </form>
          </div>
        )}
      </div>
    </div>
  );
}

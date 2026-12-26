import React, { useEffect, useRef, useState } from 'react';
import {
  BookOpen,
  Check,
  CheckCircle2,
  MessageSquare,
  Plus,
  RefreshCw,
  Send,
  ShieldCheck,
  Sparkles,
  Trash2,
  XCircle,
} from 'lucide-react';
import { adminApiFetch } from '../api';
import {
  formatShortDate,
  statusColorClass,
  type AdminModuleId,
  type AiActionProposal,
  type AiAuditLog,
  type AiConversation,
  type AiMemoryItem,
  type AiMessage,
  type AiOsConfig,
  type CrmRole,
} from '../crmTypes';

type WorkspaceTab = 'chat' | 'approvals' | 'memory' | 'settings';

export const AiOsWorkspace: React.FC<{
  role: CrmRole;
  contextModule?: AdminModuleId;
  onApprovalsChanged?: () => void;
}> = ({ role, contextModule = 'ai-os', onApprovalsChanged }) => {
  const [tab, setTab] = useState<WorkspaceTab>('chat');
  const [config, setConfig] = useState<AiOsConfig | null>(null);
  const [geminiConfigured, setGeminiConfigured] = useState(false);

  // Chat state
  const [conversations, setConversations] = useState<AiConversation[]>([]);
  const [activeConvId, setActiveConvId] = useState<string | null>(null);
  const [messages, setMessages] = useState<AiMessage[]>([]);
  const [convProposals, setConvProposals] = useState<AiActionProposal[]>([]);
  const [chatInput, setChatInput] = useState('');
  const [chatBusy, setChatBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const endRef = useRef<HTMLDivElement | null>(null);

  // Approvals state
  const [approvals, setApprovals] = useState<AiActionProposal[]>([]);

  // Memory state
  const [memoryItems, setMemoryItems] = useState<AiMemoryItem[]>([]);
  const [memForm, setMemForm] = useState<{
    category: AiMemoryItem['category'];
    title: string;
    content: string;
    scope: AiMemoryItem['scope'];
    isVerifiedFact: boolean;
  }>({
    category: 'business_knowledge',
    title: '',
    content: '',
    scope: role === 'owner' ? 'global' : 'user',
    isVerifiedFact: true,
  });

  // Audit state
  const [auditLogs, setAuditLogs] = useState<AiAuditLog[]>([]);
  const [savingConfig, setSavingConfig] = useState(false);

  const flash = (msg: string) => {
    setNotice(msg);
    window.setTimeout(() => setNotice((c) => (c === msg ? null : c)), 3500);
  };

  const loadAll = async () => {
    try {
      const [cfgRes, convRes, appRes, memRes, audRes] = await Promise.all([
        adminApiFetch<{ config: AiOsConfig; geminiConfigured: boolean }>('/api/v1/ai-os/config'),
        adminApiFetch<{ conversations: AiConversation[] }>('/api/v1/ai-os/conversations'),
        adminApiFetch<{ approvals: AiActionProposal[] }>('/api/v1/ai-os/approvals'),
        adminApiFetch<{ items: AiMemoryItem[] }>('/api/v1/ai-os/memory'),
        adminApiFetch<{ logs: AiAuditLog[] }>('/api/v1/ai-os/audit'),
      ]);
      setConfig(cfgRes.config);
      setGeminiConfigured(cfgRes.geminiConfigured);
      setConversations(convRes.conversations);
      setApprovals(appRes.approvals);
      setMemoryItems(memRes.items);
      setAuditLogs(audRes.logs);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load AI Operating System.');
    }
  };

  useEffect(() => {
    void loadAll();
  }, []);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const openConversation = async (id: string) => {
    setActiveConvId(id);
    setError(null);
    try {
      const res = await adminApiFetch<{
        messages: AiMessage[];
        proposals: AiActionProposal[];
      }>(`/api/v1/ai-os/conversations/${id}/messages`);
      setMessages(res.messages);
      setConvProposals(res.proposals);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load conversation.');
    }
  };

  const startNewChat = () => {
    setActiveConvId(null);
    setMessages([]);
    setConvProposals([]);
    setError(null);
  };

  const sendChat = async (promptText: string) => {
    const clean = promptText.trim();
    if (!clean || chatBusy) return;
    setChatInput('');
    setError(null);
    setMessages((prev) => [
      ...prev,
      {
        id: `local-${Date.now()}`,
        conversationId: activeConvId || '',
        role: 'user',
        content: clean,
        sources: [],
        confidence: 'verified',
        contextModule,
        modelUsed: '',
        createdAt: new Date().toISOString(),
      },
    ]);
    setChatBusy(true);
    try {
      const res = await adminApiFetch<{
        conversationId: string;
        message: AiMessage;
        proposal?: AiActionProposal | null;
        geminiConfigured: boolean;
      }>('/api/v1/ai-os/chat', {
        method: 'POST',
        body: { message: clean, conversationId: activeConvId, contextModule },
      });
      setActiveConvId(res.conversationId);
      setGeminiConfigured(res.geminiConfigured);
      setMessages((prev) => [...prev, res.message]);
      if (res.proposal) {
        setConvProposals((prev) => [res.proposal!, ...prev]);
        setApprovals((prev) => [res.proposal!, ...prev]);
        onApprovalsChanged?.();
      }
      const convRes = await adminApiFetch<{ conversations: AiConversation[] }>('/api/v1/ai-os/conversations');
      setConversations(convRes.conversations);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to send prompt.');
    } finally {
      setChatBusy(false);
    }
  };

  const decideProposal = async (id: string, action: 'approve' | 'reject') => {
    setError(null);
    try {
      const res = await adminApiFetch<{ proposal: AiActionProposal }>(
        `/api/v1/ai-os/approvals/${id}/${action}`,
        { method: 'POST', body: {} }
      );
      setApprovals((prev) => prev.map((p) => (p.id === id ? res.proposal : p)));
      setConvProposals((prev) => prev.map((p) => (p.id === id ? res.proposal : p)));
      flash(`Proposal ${action === 'approve' ? 'approved and executed' : 'rejected'}.`);
      onApprovalsChanged?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : `Could not ${action} proposal.`);
    }
  };

  const deleteConversation = async (id: string) => {
    try {
      await adminApiFetch(`/api/v1/ai-os/conversations/${id}`, { method: 'DELETE' });
      setConversations((prev) => prev.filter((c) => c.id !== id));
      if (activeConvId === id) startNewChat();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete conversation.');
    }
  };

  const pendingApprovalsCount = approvals.filter((a) => a.status === 'pending_approval').length;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-[var(--accent-purple)] font-bold">
            Central AI Operating System · {config?.organisationName || 'VECTORA AI'}
          </p>
          <h2 className="text-2xl font-bold tracking-tight text-[var(--ink-primary)] mt-0.5">
            {config?.assistantName || 'Vectora AI OS'}
          </h2>
          <p className="text-sm text-[var(--ink-muted)] mt-0.5">
            One grounded assistant across your CRM. Queries verified records only; mutations always wait for approval.
          </p>
        </div>
        <button type="button" onClick={() => void loadAll()} className="crm-btn-secondary crm-btn-sm">
          <RefreshCw className="w-3.5 h-3.5" /> Refresh
        </button>
      </div>

      {!geminiConfigured && (
        <div className="rounded-xl border border-amber-300 dark:border-amber-700/60 bg-amber-50 dark:bg-amber-950/35 px-4 py-2.5 text-xs text-amber-800 dark:text-amber-300">
          <strong>Direct CRM SQL fallback mode:</strong> Live answers still query your verified database. Add <code className="font-mono">GEMINI_API_KEY</code> on the server to enable natural-language Gemini reasoning.
        </div>
      )}

      {notice && (
        <div className="rounded-xl border border-emerald-300 dark:border-emerald-700/60 bg-emerald-50 dark:bg-emerald-950/30 px-4 py-2.5 text-xs font-medium text-emerald-800 dark:text-emerald-300">
          {notice}
        </div>
      )}
      {error && (
        <div className="rounded-xl border border-rose-300 dark:border-rose-700/60 bg-rose-50 dark:bg-rose-950/30 px-4 py-2.5 text-xs font-medium text-rose-800 dark:text-rose-300">
          {error}
        </div>
      )}

      {/* 4 Tabs */}
      <div className="flex flex-wrap gap-1.5 border-b border-[var(--border-subtle)] pb-2">
        {(
          [
            { id: 'chat', label: 'Workspace Chat', icon: MessageSquare },
            { id: 'approvals', label: `Needs You (${pendingApprovalsCount})`, icon: CheckCircle2 },
            { id: 'memory', label: 'Memory & Knowledge', icon: BookOpen },
            { id: 'settings', label: 'Identity & Audit', icon: ShieldCheck },
          ] as Array<{ id: WorkspaceTab; label: string; icon: React.ComponentType<{ className?: string }> }>
        ).map((t) => {
          const Icon = t.icon;
          const active = tab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold cursor-pointer ${
                active
                  ? 'bg-[var(--accent)] text-white'
                  : 'bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
              }`}
            >
              <Icon className="w-3.5 h-3.5" /> {t.label}
            </button>
          );
        })}
      </div>

      {/* TAB 1: WORKSPACE CHAT */}
      {tab === 'chat' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className="lg:col-span-3 crm-card p-3 space-y-2 h-fit lg:max-h-[600px] lg:overflow-y-auto">
            <button type="button" onClick={startNewChat} className="crm-btn-primary crm-btn-sm w-full">
              <Plus className="w-3.5 h-3.5" /> New Conversation
            </button>
            <div className="space-y-1 pt-1">
              {conversations.length === 0 ? (
                <p className="text-[11px] text-[var(--ink-muted)] text-center py-4">No past conversations yet.</p>
              ) : (
                conversations.map((c) => (
                  <div
                    key={c.id}
                    className={`rounded-lg px-2.5 py-2 text-xs flex items-start justify-between gap-1.5 cursor-pointer ${
                      activeConvId === c.id
                        ? 'bg-[var(--accent-soft)] text-[var(--accent)] font-semibold'
                        : 'hover:bg-[var(--bg-surface-2)] text-[var(--ink-primary)]'
                    }`}
                  >
                    <button type="button" onClick={() => void openConversation(c.id)} className="text-left min-w-0 flex-1">
                      <p className="truncate">{c.title}</p>
                      <p className="font-mono text-[10px] text-[var(--ink-muted)] mt-0.5">{formatShortDate(c.updatedAt)}</p>
                    </button>
                    <button
                      type="button"
                      onClick={() => void deleteConversation(c.id)}
                      className="text-[var(--ink-muted)] hover:text-rose-500 p-0.5 shrink-0"
                      title="Delete conversation"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>

          <div className="lg:col-span-9 crm-card flex flex-col min-h-[520px] max-h-[680px]">
            <div className="flex-1 overflow-y-auto p-5 space-y-3 bg-[var(--bg-page)] rounded-t-xl">
              {messages.length === 0 ? (
                <div className="py-10 text-center space-y-4">
                  <Sparkles className="w-7 h-7 text-[var(--accent-purple)] mx-auto" />
                  <div>
                    <p className="text-base font-bold text-[var(--ink-primary)]">How can I help with your CRM today?</p>
                    <p className="text-xs text-[var(--ink-muted)] mt-1">
                      Ask about clients, overdue invoices, active projects, deals, team workload, or request an approval-gated action.
                    </p>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-w-xl mx-auto text-left">
                    {[
                      'How many active clients do I have?',
                      'Which invoices are overdue?',
                      'Show my active projects',
                      'What tasks are assigned to each team member?',
                    ].map((prompt) => (
                      <button
                        key={prompt}
                        type="button"
                        onClick={() => void sendChat(prompt)}
                        className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 py-2.5 text-xs font-medium text-[var(--ink-primary)] hover:border-[var(--accent)] cursor-pointer"
                      >
                        {prompt}
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
                messages.map((m) => (
                  <div key={m.id} className="space-y-1.5">
                    <div
                      className={`rounded-2xl px-4 py-3 text-sm whitespace-pre-wrap leading-relaxed ${
                        m.role === 'user'
                          ? 'bg-[var(--accent)] text-white ml-auto max-w-[82%]'
                          : 'bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--ink-primary)] max-w-[92%]'
                      }`}
                    >
                      {m.content}
                    </div>
                    {m.role === 'assistant' && (
                      <div className="flex flex-wrap items-center gap-1.5 px-1">
                        {m.sources?.map((s, idx) => (
                          <span
                            key={`${s.module}-${idx}`}
                            className="font-mono text-[10px] px-2 py-0.5 rounded bg-[var(--bg-surface-2)] text-[var(--ink-muted)]"
                          >
                            {s.label}: {s.count}
                          </span>
                        ))}
                        {m.modelUsed && (
                          <span className="font-mono text-[10px] text-[var(--ink-muted)]">
                            via {m.modelUsed}
                          </span>
                        )}
                      </div>
                    )}
                  </div>
                ))
              )}

              {convProposals.map((p) => (
                <div key={p.id} className="crm-card p-4 space-y-2 border-[var(--accent)]/50 max-w-xl">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="font-mono text-[10px] uppercase font-bold text-[var(--accent)]">
                        Action Proposal · {p.actionType.replace(/_/g, ' ')}
                      </p>
                      <p className="text-sm font-bold text-[var(--ink-primary)]">{p.title}</p>
                    </div>
                    <span className={`font-mono text-[10px] uppercase font-semibold ${statusColorClass(p.status)}`}>
                      {p.status.replace('_', ' ')}
                    </span>
                  </div>
                  <p className="text-xs text-[var(--ink-secondary)]">{p.summary}</p>
                  {p.status === 'pending_approval' && (
                    <div className="flex gap-2 pt-1">
                      <button type="button" onClick={() => void decideProposal(p.id, 'approve')} className="crm-btn-primary crm-btn-sm">
                        <Check className="w-3.5 h-3.5" /> Approve & Execute
                      </button>
                      <button type="button" onClick={() => void decideProposal(p.id, 'reject')} className="crm-btn-secondary crm-btn-sm">
                        <XCircle className="w-3.5 h-3.5" /> Reject
                      </button>
                    </div>
                  )}
                </div>
              ))}

              {chatBusy && (
                <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-2.5 text-xs text-[var(--ink-muted)] max-w-xs">
                  Checking verified CRM records...
                </div>
              )}
              <div ref={endRef} />
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                void sendChat(chatInput);
              }}
              className="p-3.5 border-t border-[var(--border-subtle)] flex items-center gap-2"
            >
              <input
                className="crm-input flex-1"
                value={chatInput}
                onChange={(e) => setChatInput(e.target.value)}
                placeholder="Ask a question about your CRM data or ask to draft a task/request..."
              />
              <button type="submit" disabled={chatBusy || !chatInput.trim()} className="crm-btn-primary shrink-0">
                <Send className="w-4 h-4" /> Send
              </button>
            </form>
          </div>
        </div>
      )}

      {/* TAB 2: APPROVALS & ACTIONS */}
      {tab === 'approvals' && (
        <div className="space-y-3">
          {approvals.length === 0 ? (
            <div className="crm-card p-10 text-center text-sm text-[var(--ink-muted)]">
              No action proposals yet. When you ask AI OS to create a task, lead, invoice draft, or ticket, it appears here for approval.
            </div>
          ) : (
            approvals.map((p) => (
              <div key={p.id} className="crm-card p-5 space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="font-mono text-[10px] uppercase font-bold text-[var(--accent)]">
                      {p.actionType.replace(/_/g, ' ')} · Requested by {p.requestedBy} ({p.requestedRole})
                    </p>
                    <h3 className="text-base font-bold text-[var(--ink-primary)] mt-0.5">{p.title}</h3>
                    <p className="text-xs text-[var(--ink-secondary)] mt-1">{p.summary}</p>
                  </div>
                  <span className={`font-mono text-[11px] uppercase font-bold ${statusColorClass(p.status)}`}>
                    {p.status.replace('_', ' ')}
                  </span>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[var(--border-subtle)] text-[11px] text-[var(--ink-muted)]">
                  <span>Target: {p.affectedEntity || 'CRM'} · {formatShortDate(p.createdAt)}</span>
                  {p.status === 'pending_approval' ? (
                    <div className="flex items-center gap-2">
                      <button type="button" onClick={() => void decideProposal(p.id, 'reject')} className="crm-btn-secondary crm-btn-sm">
                        <XCircle className="w-3.5 h-3.5" /> Reject
                      </button>
                      <button type="button" onClick={() => void decideProposal(p.id, 'approve')} className="crm-btn-primary crm-btn-sm">
                        <Check className="w-3.5 h-3.5" /> Approve & Execute
                      </button>
                    </div>
                  ) : (
                    <span>Decided by {p.decisionBy || '—'} · {formatShortDate(p.decidedAt)}</span>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* TAB 3: MEMORY & KNOWLEDGE */}
      {tab === 'memory' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              try {
                const res = await adminApiFetch<{ item: AiMemoryItem }>('/api/v1/ai-os/memory', {
                  method: 'POST',
                  body: memForm,
                });
                setMemoryItems((prev) => [res.item, ...prev]);
                setMemForm({
                  category: 'business_knowledge',
                  title: '',
                  content: '',
                  scope: role === 'owner' ? 'global' : 'user',
                  isVerifiedFact: true,
                });
                flash('Memory item saved.');
              } catch (err) {
                setError(err instanceof Error ? err.message : 'Failed to save memory item.');
              }
            }}
            className="lg:col-span-4 crm-card p-5 space-y-3 h-fit"
          >
            <h3 className="text-sm font-bold text-[var(--ink-primary)]">Add Verified Memory</h3>
            <div className="min-w-0">
              <label className="crm-label">Category</label>
              <select
                className="crm-input crm-input-sm"
                value={memForm.category}
                onChange={(e) => setMemForm({ ...memForm, category: e.target.value as AiMemoryItem['category'] })}
              >
                <option value="organisation">Organisation Fact</option>
                <option value="business_knowledge">Business Knowledge</option>
                <option value="documentation">Documentation</option>
                <option value="user_preference">User Preference</option>
                <option value="approved_instruction">Approved Instruction</option>
              </select>
            </div>
            {role === 'owner' && (
              <div className="min-w-0">
                <label className="crm-label">Visibility Scope</label>
                <select
                  className="crm-input crm-input-sm"
                  value={memForm.scope}
                  onChange={(e) => setMemForm({ ...memForm, scope: e.target.value as AiMemoryItem['scope'] })}
                >
                  <option value="global">Global (All Roles)</option>
                  <option value="owner_only">Owner Only</option>
                  <option value="user">Personal</option>
                </select>
              </div>
            )}
            <div className="min-w-0">
              <label className="crm-label">Title *</label>
              <input
                required
                className="crm-input crm-input-sm"
                value={memForm.title}
                onChange={(e) => setMemForm({ ...memForm, title: e.target.value })}
                placeholder="e.g. Standard Retainer Policy"
              />
            </div>
            <div className="min-w-0">
              <label className="crm-label">Verified Content *</label>
              <textarea
                required
                rows={4}
                className="crm-input crm-input-sm"
                value={memForm.content}
                onChange={(e) => setMemForm({ ...memForm, content: e.target.value })}
                placeholder="Facts the AI OS is allowed to rely on..."
              />
            </div>
            <label className="flex items-center gap-2 text-xs text-[var(--ink-secondary)]">
              <input
                type="checkbox"
                checked={memForm.isVerifiedFact}
                onChange={(e) => setMemForm({ ...memForm, isVerifiedFact: e.target.checked })}
              />
              Mark as verified fact
            </label>
            <button type="submit" className="crm-btn-primary crm-btn-sm w-full">Save Memory Item</button>
          </form>

          <div className="lg:col-span-8 space-y-3">
            {memoryItems.length === 0 ? (
              <div className="crm-card p-10 text-center text-sm text-[var(--ink-muted)]">No memory items stored yet.</div>
            ) : (
              memoryItems.map((m) => (
                <div key={m.id} className="crm-card p-4 space-y-1.5 text-xs">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="font-mono text-[10px] uppercase font-bold text-[var(--accent)]">
                        {m.category.replace('_', ' ')} · {m.scope.replace('_', ' ')} {m.isVerifiedFact ? '· Verified' : ''}
                      </p>
                      <h4 className="text-sm font-bold text-[var(--ink-primary)] mt-0.5">{m.title}</h4>
                    </div>
                    <button
                      type="button"
                      onClick={async () => {
                        await adminApiFetch(`/api/v1/ai-os/memory/${m.id}`, { method: 'DELETE' });
                        setMemoryItems((prev) => prev.filter((x) => x.id !== m.id));
                      }}
                      className="text-rose-500 hover:text-rose-700 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <p className="text-[var(--ink-secondary)] whitespace-pre-wrap">{m.content}</p>
                  <p className="font-mono text-[10px] text-[var(--ink-muted)]">
                    v{m.version} · Updated by {m.updatedBy} on {formatShortDate(m.updatedAt)}
                  </p>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* TAB 4: IDENTITY, SETTINGS & AUDIT */}
      {tab === 'settings' && (
        <div className="space-y-5">
          {config && (
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (role !== 'owner') return;
                setSavingConfig(true);
                setError(null);
                try {
                  const res = await adminApiFetch<{ config: AiOsConfig }>('/api/v1/ai-os/config', {
                    method: 'PUT',
                    body: config,
                  });
                  setConfig(res.config);
                  flash('AI OS identity and grounding settings saved.');
                } catch (err) {
                  setError(err instanceof Error ? err.message : 'Failed to save config.');
                } finally {
                  setSavingConfig(false);
                }
              }}
              className="crm-card p-5 space-y-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] pb-3">
                <div>
                  <h3 className="text-base font-bold text-[var(--ink-primary)]">Organisation Identity & Grounding</h3>
                  <p className="text-xs text-[var(--ink-muted)]">
                    {role === 'owner'
                      ? 'Owner-only configuration. Leave location blank if you do not want a city/country stated.'
                      : 'Read-only view. Only the Owner can modify AI OS identity settings.'}
                  </p>
                </div>
                {role === 'owner' && (
                  <button type="submit" disabled={savingConfig} className="crm-btn-primary crm-btn-sm">
                    {savingConfig ? 'Saving...' : 'Save Identity'}
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5 items-end">
                <div className="min-w-0">
                  <label className="crm-label">Assistant Name</label>
                  <input disabled={role !== 'owner'} className="crm-input crm-input-sm" value={config.assistantName} onChange={(e) => setConfig({ ...config, assistantName: e.target.value })} />
                </div>
                <div className="min-w-0">
                  <label className="crm-label">Organisation Name</label>
                  <input disabled={role !== 'owner'} className="crm-input crm-input-sm" value={config.organisationName} onChange={(e) => setConfig({ ...config, organisationName: e.target.value })} />
                </div>
                <div className="min-w-0">
                  <label className="crm-label">Application Name</label>
                  <input disabled={role !== 'owner'} className="crm-input crm-input-sm" value={config.applicationName} onChange={(e) => setConfig({ ...config, applicationName: e.target.value })} />
                </div>
                <div className="min-w-0">
                  <label className="crm-label">Owner</label>
                  <input disabled={role !== 'owner'} className="crm-input crm-input-sm" value={config.ownerName} onChange={(e) => setConfig({ ...config, ownerName: e.target.value })} />
                </div>
                <div className="min-w-0">
                  <label className="crm-label">Founder</label>
                  <input disabled={role !== 'owner'} className="crm-input crm-input-sm" value={config.founderName} onChange={(e) => setConfig({ ...config, founderName: e.target.value })} />
                </div>
                <div className="min-w-0">
                  <label className="crm-label">Co-Founder</label>
                  <input disabled={role !== 'owner'} className="crm-input crm-input-sm" value={config.coFounderName} onChange={(e) => setConfig({ ...config, coFounderName: e.target.value })} />
                </div>
                <div className="min-w-0">
                  <label className="crm-label">Location (leave blank if unset)</label>
                  <input disabled={role !== 'owner'} className="crm-input crm-input-sm" placeholder="Not configured" value={config.locationText} onChange={(e) => setConfig({ ...config, locationText: e.target.value })} />
                </div>
                <div className="min-w-0">
                  <label className="crm-label">Default Model</label>
                  <select disabled={role !== 'owner'} className="crm-input crm-input-sm" value={config.defaultModel} onChange={(e) => setConfig({ ...config, defaultModel: e.target.value as AiOsConfig['defaultModel'] })}>
                    <option value="gemini-helium">gemini-helium</option>
                    <option value="gemini-4-neon">gemini-4-neon</option>
                    <option value="gemini-3.5-flash-lite">gemini-3.5-flash-lite</option>
                  </select>
                </div>
                <div className="min-w-0">
                  <label className="crm-label">Response Style</label>
                  <select disabled={role !== 'owner'} className="crm-input crm-input-sm" value={config.responseStyle} onChange={(e) => setConfig({ ...config, responseStyle: e.target.value as AiOsConfig['responseStyle'] })}>
                    <option value="concise">Concise</option>
                    <option value="balanced">Balanced</option>
                    <option value="detailed">Detailed</option>
                  </select>
                </div>
                <div className="sm:col-span-2 lg:col-span-3 min-w-0">
                  <label className="crm-label">Business Focus</label>
                  <input disabled={role !== 'owner'} className="crm-input crm-input-sm" value={config.businessFocus} onChange={(e) => setConfig({ ...config, businessFocus: e.target.value })} />
                </div>
                <div className="sm:col-span-2 lg:col-span-3 min-w-0">
                  <label className="crm-label">System Instructions</label>
                  <textarea disabled={role !== 'owner'} rows={3} className="crm-input crm-input-sm" value={config.systemInstructions} onChange={(e) => setConfig({ ...config, systemInstructions: e.target.value })} />
                </div>
              </div>

              <div className="flex flex-wrap gap-5 pt-2">
                <label className="flex items-center gap-2 text-xs text-[var(--ink-primary)] font-medium">
                  <input type="checkbox" disabled={role !== 'owner'} checked={config.strictGrounding} onChange={(e) => setConfig({ ...config, strictGrounding: e.target.checked })} />
                  Strict Grounding (verified CRM data only)
                </label>
                <label className="flex items-center gap-2 text-xs text-[var(--ink-primary)] font-medium">
                  <input type="checkbox" disabled={role !== 'owner'} checked={config.memoryEnabled} onChange={(e) => setConfig({ ...config, memoryEnabled: e.target.checked })} />
                  Enable scoped memory items
                </label>
              </div>
            </form>
          )}

          <div className="crm-card overflow-x-auto">
            <div className="px-5 py-3.5 border-b border-[var(--border-subtle)] flex items-center justify-between">
              <h3 className="text-sm font-bold text-[var(--ink-primary)]">AI OS Audit Trail</h3>
              <span className="font-mono text-[11px] text-[var(--ink-muted)]">{auditLogs.length} events</span>
            </div>
            {auditLogs.length === 0 ? (
              <p className="p-8 text-center text-xs text-[var(--ink-muted)]">No AI OS activity logged yet.</p>
            ) : (
              <table className="w-full text-left text-xs">
                <thead className="bg-[var(--bg-page)] border-b border-[var(--border-subtle)] text-[var(--ink-muted)]">
                  <tr>
                    <th className="p-3">Time</th>
                    <th className="p-3">Actor</th>
                    <th className="p-3">Action</th>
                    <th className="p-3">Summary</th>
                    <th className="p-3">Engine</th>
                    <th className="p-3">Grounded</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-subtle)]">
                  {auditLogs.map((l) => (
                    <tr key={l.id}>
                      <td className="p-3 font-mono text-[11px] text-[var(--ink-muted)] whitespace-nowrap">{formatShortDate(l.createdAt)}</td>
                      <td className="p-3 font-semibold">{l.actor} <span className="text-[var(--ink-muted)] font-normal">({l.actorRole})</span></td>
                      <td className="p-3 font-mono text-[11px]">{l.action}</td>
                      <td className="p-3 max-w-xs truncate">{l.promptSummary}</td>
                      <td className="p-3 font-mono text-[11px] text-[var(--ink-muted)]">{l.modelUsed || '—'}</td>
                      <td className="p-3 font-mono text-[10px] uppercase font-semibold text-[var(--accent)]">{l.groundedStatus}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

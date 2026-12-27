import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  Maximize2,
  Send,
  ShieldAlert,
  Sparkles,
  X,
  XCircle,
} from 'lucide-react';
import { adminApiFetch } from '../api';
import type {
  AdminModuleId,
  AiActionProposal,
  AiMessage,
  CrmRole,
} from '../crmTypes';

interface GlobalAiDrawerProps {
  open: boolean;
  onClose: () => void;
  contextModule: AdminModuleId;
  role: CrmRole;
  initialPrompt?: string | null;
  onClearInitialPrompt?: () => void;
  onOpenWorkspace: () => void;
  onProposalDecided?: () => void;
}

const CONTEXT_PROMPTS: Record<string, string[]> = {
  overview: ['Give me a live summary of my CRM', 'Which invoices are overdue?', 'What tasks need attention first?'],
  leads: ['Summarize my active leads', 'Draft a follow-up for a new lead', 'Create a task to follow up with hot leads'],
  clients: ['How many active clients do I have?', 'List client accounts needing follow-up'],
  deals: ['Which deals are still pending?', 'Summarize my sales pipeline value'],
  projects: ['Show my active projects', 'Which projects are behind schedule?'],
  tasks: ['What tasks are assigned to each team member?', 'Create a task to review weekly deliverables'],
  invoices: ['Give me a summary of this month revenue', 'Which invoices are overdue?', 'Summarize active retainers'],
  'client-requests': ['Which client requests are open?', 'Create a client request ticket'],
  campaigns: ['Which campaigns have the best ROI?', 'Summarize total campaign spend and leads'],
  team: ['What is the workload across my team?', 'Who has the most open tasks?'],
};

export const GlobalAiDrawer: React.FC<GlobalAiDrawerProps> = ({
  open,
  onClose,
  contextModule,
  role,
  initialPrompt,
  onClearInitialPrompt,
  onOpenWorkspace,
  onProposalDecided,
}) => {
  const [conversationId, setConversationId] = useState<string | null>(null);
  const [messages, setMessages] = useState<AiMessage[]>([]);
  const [proposals, setProposals] = useState<Record<string, AiActionProposal>>({});
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [geminiConfigured, setGeminiConfigured] = useState<boolean | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [decidingId, setDecidingId] = useState<string | null>(null);
  const [assistantName, setAssistantName] = useState('Titan AI OS');
  const endRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    adminApiFetch<{ config?: { assistantName?: string } }>('/api/v1/ai-os/config')
      .then((res) => { if (res.config?.assistantName) setAssistantName(res.config.assistantName); })
      .catch(() => {});
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, open]);

  const sendMessage = async (textToSend: string) => {
    const clean = textToSend.trim();
    if (!clean || busy) return;
    setError(null);
    setInput('');
    const tempId = `temp-${Date.now()}`;
    setMessages((prev) => [
      ...prev,
      {
        id: tempId,
        conversationId: conversationId || '',
        role: 'user',
        content: clean,
        sources: [],
        confidence: 'verified',
        contextModule,
        modelUsed: '',
        createdAt: new Date().toISOString(),
      },
    ]);
    setBusy(true);
    try {
      const res = await adminApiFetch<{
        conversationId: string;
        message: AiMessage;
        proposal?: AiActionProposal | null;
        geminiConfigured: boolean;
      }>('/api/v1/ai-os/chat', {
        method: 'POST',
        body: {
          message: clean,
          conversationId,
          contextModule,
        },
      });
      setConversationId(res.conversationId);
      setGeminiConfigured(res.geminiConfigured);
      setMessages((prev) => [...prev, res.message]);
      if (res.proposal) {
        setProposals((prev) => ({ ...prev, [res.proposal!.id]: res.proposal! }));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to reach AI Operating System.');
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    if (open && initialPrompt && initialPrompt.trim()) {
      const p = initialPrompt.trim();
      onClearInitialPrompt?.();
      void sendMessage(p);
    }
  }, [open, initialPrompt]);

  const handleDecision = async (proposalId: string, action: 'approve' | 'reject') => {
    setDecidingId(proposalId);
    setError(null);
    try {
      const res = await adminApiFetch<{ proposal: AiActionProposal }>(
        `/api/v1/ai-os/approvals/${proposalId}/${action}`,
        { method: 'POST', body: {} }
      );
      setProposals((prev) => ({ ...prev, [proposalId]: res.proposal }));
      onProposalDecided?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : `Failed to ${action} proposal.`);
    } finally {
      setDecidingId(null);
    }
  };

  if (!open) return null;

  const suggestions = CONTEXT_PROMPTS[contextModule] || CONTEXT_PROMPTS.overview;
  const allProposals = Object.values(proposals);
  const latestProposals = [
    ...allProposals.filter((p) => p.status === 'pending_approval'),
    ...allProposals.filter((p) => p.status !== 'pending_approval').slice(-2),
  ];

  return (
    <div className="crm-backdrop-fade fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex justify-end no-print">
      <div className="flex-1" onClick={onClose} />
      <aside
        className="w-full max-w-md bg-[var(--bg-surface)] h-full border-l border-[var(--border-subtle)] shadow-2xl flex flex-col"
        aria-label="Central AI Operating System Drawer"
      >
        <div className="px-4 py-3.5 border-b border-[var(--border-subtle)] flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <div
              className="w-8 h-8 rounded-lg flex items-center justify-center text-white shrink-0"
              style={{ background: 'linear-gradient(135deg, var(--accent), var(--accent-purple))' }}
            >
              <Sparkles className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <p className="text-sm font-bold text-[var(--ink-primary)] truncate">{assistantName}</p>
              <p className="text-[11px] font-mono text-[var(--ink-muted)] truncate">
                Context: {contextModule} · {role.replace('_', ' ')}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            {messages.length > 0 && (
              <button
                type="button"
                onClick={() => { setConversationId(null); setMessages([]); setProposals({}); setError(null); }}
                className="px-2 py-1 rounded-lg text-[11px] font-medium text-[var(--ink-secondary)] hover:bg-[var(--bg-surface-2)] cursor-pointer"
                title="Start new chat"
              >
                New
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenWorkspace();
              }}
              title="Open full AI OS workspace"
              className="p-2 rounded-lg text-[var(--ink-secondary)] hover:bg-[var(--bg-surface-2)] cursor-pointer"
            >
              <Maximize2 className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close AI OS drawer"
              className="p-2 rounded-lg text-[var(--ink-secondary)] hover:bg-[var(--bg-surface-2)] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {geminiConfigured === false && (
          <div className="px-4 py-2 bg-amber-50 dark:bg-amber-950/40 border-b border-amber-200 dark:border-amber-800/60 text-[11px] text-amber-800 dark:text-amber-300 flex items-center gap-2">
            <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
            <span>Direct CRM SQL mode active (GEMINI_API_KEY not configured on server).</span>
          </div>
        )}

        <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-[var(--bg-page)]">
          {messages.length === 0 ? (
            <div className="py-6 space-y-4">
              <div className="text-center space-y-1">
                <p className="text-sm font-bold text-[var(--ink-primary)]">Ask anything about your CRM</p>
                <p className="text-xs text-[var(--ink-muted)]">
                  Answers use verified database records only. Changes always wait for your approval.
                </p>
              </div>
              <div className="space-y-2">
                {suggestions.map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => void sendMessage(s)}
                    className="w-full text-left rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 py-2.5 text-xs font-medium text-[var(--ink-primary)] hover:border-[var(--accent)] transition-colors cursor-pointer"
                  >
                    {s}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            messages.map((m) => (
              <div key={m.id} className="space-y-1.5">
                <div
                  className={`rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed whitespace-pre-wrap ${
                    m.role === 'user'
                      ? 'bg-[var(--accent)] text-white ml-auto max-w-[85%]'
                      : 'bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--ink-primary)] max-w-[95%]'
                  }`}
                >
                  {m.content}
                </div>
                {m.role === 'assistant' && m.sources && m.sources.length > 0 && (
                  <div className="flex flex-wrap gap-1 px-1">
                    {m.sources.map((src, i) => (
                      <span
                        key={`${src.module}-${i}`}
                        className="font-mono text-[10px] px-2 py-0.5 rounded bg-[var(--bg-surface-2)] text-[var(--ink-muted)]"
                      >
                        {src.label}: {src.count}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            ))
          )}

          {latestProposals.map((p) => (
            <div key={p.id} className="crm-card p-3.5 space-y-2 border-[var(--accent)]/40">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="font-mono text-[10px] uppercase font-bold text-[var(--accent)]">
                    Approval Required · {p.actionType.replace(/_/g, ' ')}
                  </p>
                  <p className="text-xs font-bold text-[var(--ink-primary)] mt-0.5">{p.title}</p>
                </div>
                <span className="font-mono text-[10px] uppercase font-semibold text-[var(--ink-muted)]">
                  {p.status.replace('_', ' ')}
                </span>
              </div>
              <p className="text-[11px] text-[var(--ink-secondary)]">{p.summary}</p>
              {p.status === 'pending_approval' && (
                <div className="flex items-center gap-2 pt-1">
                  <button
                    type="button"
                    disabled={decidingId === p.id}
                    onClick={() => void handleDecision(p.id, 'approve')}
                    className="crm-btn-primary crm-btn-sm flex-1"
                  >
                    <Check className="w-3.5 h-3.5" /> Approve
                  </button>
                  <button
                    type="button"
                    disabled={decidingId === p.id}
                    onClick={() => void handleDecision(p.id, 'reject')}
                    className="crm-btn-secondary crm-btn-sm flex-1"
                  >
                    <XCircle className="w-3.5 h-3.5" /> Reject
                  </button>
                </div>
              )}
            </div>
          ))}

          {busy && (
            <div className="rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] px-3.5 py-2.5 text-xs text-[var(--ink-muted)] max-w-[75%]">
              Querying verified CRM records...
            </div>
          )}
          {error && (
            <div className="rounded-xl border border-rose-300 bg-rose-50 dark:bg-rose-950/40 px-3 py-2 text-xs text-rose-700 dark:text-rose-300">
              {error}
            </div>
          )}
          <div ref={endRef} />
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void sendMessage(input);
          }}
          className="p-3 border-t border-[var(--border-subtle)] bg-[var(--bg-surface)] flex items-center gap-2"
        >
          <input
            className="crm-input crm-input-sm flex-1"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Ask AI OS or draft an action..."
          />
          <button type="submit" disabled={busy || !input.trim()} className="crm-btn-primary crm-btn-sm shrink-0">
            <Send className="w-3.5 h-3.5" />
          </button>
        </form>
      </aside>
    </div>
  );
};

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Clock, Search, Trash2, X } from 'lucide-react';
import { adminApiFetch } from '../api';
import { ADMIN_NAV_ITEMS, type AdminModuleId } from '../crmTypes';

interface SearchRow {
  id: string;
  code?: string;
  title: string;
  subtitle?: string;
  phone?: string;
  status?: string;
  value?: string | number;
}

interface SearchResponse {
  leads: SearchRow[];
  clients: SearchRow[];
  companies: SearchRow[];
  contacts: SearchRow[];
  deals: SearchRow[];
  projects: SearchRow[];
  tasks: SearchRow[];
  meetings: SearchRow[];
  invoices: SearchRow[];
  proposals: SearchRow[];
  communications: SearchRow[];
  campaigns: SearchRow[];
  clientRequests: SearchRow[];
  knowledgeBase: SearchRow[];
  services: SearchRow[];
  documents: SearchRow[];
  teamMembers: SearchRow[];
  totals: Record<string, number>;
}

const CATEGORIES: Array<{ key: string; label: string; target: AdminModuleId }> = [
  { key: 'all', label: 'All', target: 'overview' },
  { key: 'leads', label: 'Leads', target: 'leads' },
  { key: 'companies', label: 'Companies', target: 'companies' },
  { key: 'clients', label: 'Clients', target: 'clients' },
  { key: 'contacts', label: 'Contacts', target: 'contacts' },
  { key: 'deals', label: 'Deals', target: 'deals' },
  { key: 'projects', label: 'Projects', target: 'projects' },
  { key: 'tasks', label: 'Tasks', target: 'tasks' },
  { key: 'meetings', label: 'Meetings', target: 'tasks' },
  { key: 'invoices', label: 'Invoices', target: 'invoices' },
  { key: 'proposals', label: 'Proposals', target: 'proposals' },
  { key: 'communications', label: 'Comms', target: 'communications' },
  { key: 'campaigns', label: 'Campaigns', target: 'campaigns' },
  { key: 'clientRequests', label: 'Requests', target: 'client-requests' },
  { key: 'knowledgeBase', label: 'Knowledge', target: 'knowledge-base' },
  { key: 'services', label: 'Services', target: 'services' },
  { key: 'documents', label: 'Docs', target: 'proposals' },
  { key: 'teamMembers', label: 'Team', target: 'team' },
];

const RECENT_KEY = 'abhinav_crm_recent_searches_v1';

function readRecents(): string[] {
  try {
    const raw = window.localStorage.getItem(RECENT_KEY);
    if (!raw) return [];
    const arr = JSON.parse(raw);
    return Array.isArray(arr) ? arr.filter((x) => typeof x === 'string').slice(0, 6) : [];
  } catch {
    return [];
  }
}

function saveRecent(q: string): string[] {
  const clean = q.trim();
  if (clean.length < 2) return readRecents();
  const next = [clean, ...readRecents().filter((x) => x.toLowerCase() !== clean.toLowerCase())].slice(0, 6);
  try {
    window.localStorage.setItem(RECENT_KEY, JSON.stringify(next));
  } catch {
    // ignore
  }
  return next;
}

function HighlightText({ text, query }: { text: string; query: string }) {
  const q = query.trim();
  if (!q || !text) return <>{text}</>;
  const idx = text.toLowerCase().indexOf(q.toLowerCase());
  if (idx === -1) return <>{text}</>;
  return (
    <>
      {text.slice(0, idx)}
      <mark className="bg-[var(--accent-soft)] text-[var(--accent)] rounded-xs px-0.5 font-semibold">
        {text.slice(idx, idx + q.length)}
      </mark>
      {text.slice(idx + q.length)}
    </>
  );
}

export const GlobalSearchModal: React.FC<{
  open: boolean;
  onClose: () => void;
  onNavigate: (module: AdminModuleId) => void;
  allowedModules?: string[];
}> = ({ open, onClose, onNavigate, allowedModules }) => {
  const [query, setQuery] = useState('');
  const [activeCat, setActiveCat] = useState('all');
  const [limit, setLimit] = useState(6);
  const [loading, setLoading] = useState(false);
  const [results, setResults] = useState<SearchResponse | null>(null);
  const [recents, setRecents] = useState<string[]>(() => readRecents());
  const [selectedIndex, setSelectedIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const allowedSet = useMemo(() => {
    if (!allowedModules) return null;
    return new Set(allowedModules);
  }, [allowedModules]);

  const visibleCategories = useMemo(
    () =>
      CATEGORIES.filter((c) => c.key === 'all' || !allowedSet || allowedSet.has(c.target)),
    [allowedSet]
  );

  const visibleNavItems = useMemo(
    () => ADMIN_NAV_ITEMS.filter((n) => !allowedSet || allowedSet.has(n.id)),
    [allowedSet]
  );

  useEffect(() => {
    if (open) {
      setRecents(readRecents());
      setSelectedIndex(0);
      window.setTimeout(() => inputRef.current?.focus(), 40);
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const q = query.trim();
    if (q.length < 2) {
      setResults(null);
      setLoading(false);
      return;
    }
    setLoading(true);
    const timer = window.setTimeout(async () => {
      try {
        const qs = new URLSearchParams({ q, limit: String(limit) });
        if (activeCat !== 'all') qs.set('types', activeCat);
        const res = await adminApiFetch<SearchResponse>(`/api/v1/search?${qs.toString()}`);
        setResults(res);
      } catch {
        setResults(null);
      } finally {
        setLoading(false);
      }
    }, 200);
    return () => window.clearTimeout(timer);
  }, [query, activeCat, limit, open]);

  const moduleMatches = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return visibleNavItems.slice(0, 6);
    return visibleNavItems.filter((n) => n.label.toLowerCase().includes(q) || n.group.toLowerCase().includes(q)).slice(0, 6);
  }, [query, visibleNavItems]);

  const groupedHits = useMemo(
    () =>
      results
        ? visibleCategories.slice(1)
            .filter((cat) => activeCat === 'all' || activeCat === cat.key)
            .map((cat) => ({
              cat,
              rows: (results[cat.key as keyof SearchResponse] as SearchRow[]) || [],
            }))
            .filter((g) => g.rows.length > 0)
        : [],
    [results, visibleCategories, activeCat]
  );

  const flatTargets = useMemo(() => {
    const list: Array<{ target: AdminModuleId; qUsed?: string }> = [];
    if (query.trim().length < 2) {
      for (const m of moduleMatches) list.push({ target: m.id });
    } else {
      if (activeCat === 'all') {
        for (const m of moduleMatches) list.push({ target: m.id, qUsed: query });
      }
      for (const g of groupedHits) {
        for (let i = 0; i < g.rows.length; i++) {
          list.push({ target: g.cat.target, qUsed: query });
        }
      }
    }
    return list;
  }, [query, activeCat, moduleMatches, groupedHits]);

  useEffect(() => {
    setSelectedIndex(0);
  }, [query, activeCat, flatTargets.length]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        setSelectedIndex((idx) => (flatTargets.length ? (idx + 1) % flatTargets.length : 0));
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setSelectedIndex((idx) => (flatTargets.length ? (idx - 1 + flatTargets.length) % flatTargets.length : 0));
      } else if (e.key === 'Enter' && flatTargets[selectedIndex]) {
        e.preventDefault();
        const picked = flatTargets[selectedIndex];
        if (picked.qUsed && picked.qUsed.trim().length >= 2) {
          setRecents(saveRecent(picked.qUsed));
        }
        onNavigate(picked.target);
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose, flatTargets, selectedIndex, onNavigate]);

  if (!open) return null;

  const totalDbHits = groupedHits.reduce((s, g) => s + g.rows.length, 0);

  const pickItem = (target: AdminModuleId, qUsed?: string) => {
    if (qUsed && qUsed.trim().length >= 2) {
      setRecents(saveRecent(qUsed));
    }
    onNavigate(target);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-xs flex items-start justify-center pt-[8vh] px-4 no-print"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl crm-card shadow-2xl overflow-hidden crm-modal-enter"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Search Input */}
        <div className="flex items-center gap-3 px-4 py-3 border-b border-[var(--border-subtle)]">
          <Search className="w-4 h-4 text-[var(--accent)] shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setLimit(6);
            }}
            placeholder="Search leads, companies, clients, contacts, deals, projects, invoices, IDs..."
            className="flex-1 bg-transparent text-sm text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)] focus:outline-none"
          />
          <kbd className="hidden sm:inline-block font-mono text-[10px] px-1.5 py-0.5 rounded border border-[var(--border-subtle)] text-[var(--ink-muted)]">
            ↑↓↵ · ESC
          </kbd>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close search"
            className="p-1 text-[var(--ink-muted)] hover:text-[var(--ink-primary)] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Category Filter Tabs */}
        <div className="px-3 py-2 border-b border-[var(--border-subtle)] flex gap-1 overflow-x-auto bg-[var(--bg-page)]">
          {visibleCategories.map((c) => {
            const count = c.key === 'all' ? totalDbHits : results?.totals?.[c.key] ?? 0;
            const active = activeCat === c.key;
            return (
              <button
                key={c.key}
                type="button"
                onClick={() => {
                  setActiveCat(c.key);
                  setLimit(6);
                }}
                className={`px-2.5 py-1 rounded-md text-[11px] font-medium whitespace-nowrap transition-colors cursor-pointer ${
                  active
                    ? 'bg-[var(--accent)] text-white'
                    : 'text-[var(--ink-secondary)] hover:bg-[var(--bg-surface-2)]'
                }`}
              >
                {c.label}
                {results && count > 0 ? ` (${count})` : ''}
              </button>
            );
          })}
        </div>

        {/* Results Body */}
        <div className="max-h-[58vh] overflow-y-auto p-3 space-y-4">
          {query.trim().length < 2 ? (
            <div className="space-y-4">
              {recents.length > 0 && (
                <div>
                  <div className="flex items-center justify-between px-2 mb-1.5">
                    <span className="text-[10px] font-mono uppercase tracking-wider text-[var(--ink-muted)] flex items-center gap-1">
                      <Clock className="w-3 h-3" /> Recent Searches
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        try {
                          window.localStorage.removeItem(RECENT_KEY);
                        } catch {
                          // ignore
                        }
                        setRecents([]);
                      }}
                      className="text-[10px] text-[var(--ink-muted)] hover:text-rose-500 flex items-center gap-0.5 cursor-pointer"
                    >
                      <Trash2 className="w-2.5 h-2.5" /> Clear
                    </button>
                  </div>
                  <div className="flex flex-wrap gap-1.5 px-2">
                    {recents.map((r) => (
                      <button
                        key={r}
                        type="button"
                        onClick={() => setQuery(r)}
                        className="px-2.5 py-1 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-page)] text-xs text-[var(--ink-secondary)] hover:border-[var(--accent)] cursor-pointer"
                      >
                        {r}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div>
                <p className="px-2 text-[10px] font-mono uppercase tracking-wider text-[var(--ink-muted)] mb-1.5">
                  Quick Navigation
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1">
                  {moduleMatches.map((m, idx) => (
                    <button
                      key={m.id}
                      type="button"
                      onMouseEnter={() => setSelectedIndex(idx)}
                      onClick={() => pickItem(m.id)}
                      className={`px-3 py-2 rounded-lg text-left flex items-center justify-between text-xs cursor-pointer ${
                        selectedIndex === idx ? 'bg-[var(--accent-soft)]' : 'hover:bg-[var(--accent-soft)]'
                      }`}
                    >
                      <span className="font-medium text-[var(--ink-primary)]">{m.label}</span>
                      <span className="font-mono text-[10px] text-[var(--ink-muted)]">{m.group}</span>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          ) : loading ? (
            <div className="py-10 text-center text-xs text-[var(--ink-muted)]">Searching CRM records...</div>
          ) : (
            (() => {
              let runningIdx = 0;
              return (
                <>
                  {moduleMatches.length > 0 && activeCat === 'all' && (
                    <div>
                      <p className="px-2 text-[10px] font-mono uppercase tracking-wider text-[var(--ink-muted)] mb-1">
                        Modules
                      </p>
                      {moduleMatches.map((m) => {
                        const myIdx = runningIdx++;
                        return (
                          <button
                            key={m.id}
                            type="button"
                            onMouseEnter={() => setSelectedIndex(myIdx)}
                            onClick={() => pickItem(m.id, query)}
                            className={`w-full px-3 py-2 rounded-lg text-left flex items-center justify-between text-xs cursor-pointer ${
                              selectedIndex === myIdx ? 'bg-[var(--accent-soft)]' : 'hover:bg-[var(--accent-soft)]'
                            }`}
                          >
                            <span className="font-medium text-[var(--ink-primary)]">
                              <HighlightText text={m.label} query={query} />
                            </span>
                            <span className="font-mono text-[10px] text-[var(--ink-muted)]">{m.group}</span>
                          </button>
                        );
                      })}
                    </div>
                  )}

                  {groupedHits.map(({ cat, rows }) => (
                    <div key={cat.key}>
                      <p className="px-2 text-[10px] font-mono uppercase tracking-wider text-[var(--ink-muted)] mb-1">
                        {cat.label} ({rows.length})
                      </p>
                      <div className="divide-y divide-[var(--border-subtle)] rounded-lg border border-[var(--border-subtle)] overflow-hidden">
                        {rows.map((row) => {
                          const myIdx = runningIdx++;
                          return (
                            <button
                              key={`${cat.key}-${row.id}`}
                              type="button"
                              onMouseEnter={() => setSelectedIndex(myIdx)}
                              onClick={() => pickItem(cat.target, query)}
                              className={`w-full px-3 py-2.5 text-left flex items-center justify-between gap-3 text-xs cursor-pointer ${
                                selectedIndex === myIdx ? 'bg-[var(--accent-soft)]' : 'hover:bg-[var(--accent-soft)]'
                              }`}
                            >
                              <div className="min-w-0">
                                <p className="font-semibold text-[var(--ink-primary)] truncate">
                                  <HighlightText text={row.title || row.code || 'Untitled'} query={query} />
                                </p>
                                <p className="text-[11px] text-[var(--ink-muted)] truncate">
                                  {row.code ? `${row.code} · ` : ''}
                                  <HighlightText text={row.subtitle || row.phone || ''} query={query} />
                                </p>
                              </div>
                              {row.status && (
                                <span className="font-mono text-[10px] uppercase text-[var(--ink-secondary)] shrink-0">
                                  {row.status.replace(/_/g, ' ')}
                                </span>
                              )}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  ))}

                  {groupedHits.length === 0 && moduleMatches.length === 0 && (
                    <div className="py-10 text-center text-xs text-[var(--ink-muted)]">
                      No matching CRM records or modules found for &ldquo;{query}&rdquo;.
                    </div>
                  )}

                  {totalDbHits >= limit && (
                    <div className="text-center pt-1">
                      <button
                        type="button"
                        onClick={() => setLimit((n) => Math.min(25, n + 6))}
                        className="crm-btn-secondary py-1 text-xs"
                      >
                        Load more results
                      </button>
                    </div>
                  )}
                </>
              );
            })()
          )}
        </div>
      </div>
    </div>
  );
};

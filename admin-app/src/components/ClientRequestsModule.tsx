import React, { useEffect, useMemo, useState } from 'react';
import { MessageSquare, Plus, Trash2, X } from 'lucide-react';
import { adminApiFetch } from '../api';
import {
  formatShortDate,
  statusColorClass,
  type ClientRequestRecord,
  type TeamDirectoryItem,
} from '../crmTypes';

export const ClientRequestsModule: React.FC = () => {
  const [requests, setRequests] = useState<ClientRequestRecord[]>([]);
  const [team, setTeam] = useState<TeamDirectoryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState('all');
  const [showModal, setShowModal] = useState(false);
  const [active, setActive] = useState<ClientRequestRecord | null>(null);
  const [commentBody, setCommentBody] = useState('');
  const [error, setError] = useState<string | null>(null);

  const [form, setForm] = useState({
    title: '',
    description: '',
    category: 'Support',
    priority: 'medium' as ClientRequestRecord['priority'],
    assignedToId: '',
    dueDate: '',
  });

  const load = async () => {
    setLoading(true);
    try {
      const [rRes, tRes] = await Promise.all([
        adminApiFetch<{ requests: ClientRequestRecord[] }>('/api/v1/client-requests'),
        adminApiFetch<{ members: TeamDirectoryItem[] }>('/api/v1/team-members/directory').catch(() => ({ members: [] })),
      ]);
      setRequests(rRes.requests);
      setTeam(tRes.members);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load client requests.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const visible = useMemo(
    () => requests.filter((r) => statusFilter === 'all' || r.status === statusFilter),
    [requests, statusFilter]
  );

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const member = team.find((m) => m.id === form.assignedToId);
    try {
      const res = await adminApiFetch<{ request: ClientRequestRecord }>('/api/v1/client-requests', {
        method: 'POST',
        body: {
          title: form.title,
          description: form.description,
          category: form.category,
          priority: form.priority,
          assignedToId: form.assignedToId || null,
          assignedToName: member?.fullName || '',
          dueDate: form.dueDate || null,
        },
      });
      setRequests((prev) => [res.request, ...prev]);
      setShowModal(false);
      setForm({ title: '', description: '', category: 'Support', priority: 'medium', assignedToId: '', dueDate: '' });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create request.');
    }
  };

  const updateStatus = async (id: string, status: ClientRequestRecord['status']) => {
    const res = await adminApiFetch<{ request: ClientRequestRecord }>(`/api/v1/client-requests/${id}`, {
      method: 'PATCH',
      body: { status },
    });
    setRequests((prev) => prev.map((x) => (x.id === id ? res.request : x)));
    if (active?.id === id) setActive(res.request);
  };

  const updateAssignee = async (id: string, assignedToId: string) => {
    const member = team.find((m) => m.id === assignedToId);
    const res = await adminApiFetch<{ request: ClientRequestRecord }>(`/api/v1/client-requests/${id}`, {
      method: 'PATCH',
      body: { assignedToId: assignedToId || null, assignedToName: member?.fullName || '' },
    });
    setRequests((prev) => prev.map((x) => (x.id === id ? res.request : x)));
    if (active?.id === id) setActive(res.request);
  };

  const submitComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!active || !commentBody.trim()) return;
    const res = await adminApiFetch<{ request: ClientRequestRecord }>(`/api/v1/client-requests/${active.id}/comments`, {
      method: 'POST',
      body: { body: commentBody.trim() },
    });
    setRequests((prev) => prev.map((x) => (x.id === active.id ? res.request : x)));
    setActive(res.request);
    setCommentBody('');
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-2xl font-bold text-[var(--ink-primary)]">Client Requests</h2>
          <p className="text-sm text-[var(--ink-muted)]">
            Track support tickets, revision requests, deadlines, team assignments, and internal comment threads.
          </p>
        </div>
        <button type="button" onClick={() => setShowModal(true)} className="crm-btn-primary">
          <Plus className="w-3.5 h-3.5" /> New Request
        </button>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-300 bg-rose-50 dark:bg-rose-950/30 px-4 py-2.5 text-xs font-medium text-rose-800 dark:text-rose-300">
          {error}
        </div>
      )}

      <div className="flex flex-wrap gap-1.5">
        {['all', 'open', 'in_progress', 'waiting_client', 'resolved', 'closed'].map((s) => (
          <button
            key={s}
            type="button"
            onClick={() => setStatusFilter(s)}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium capitalize border cursor-pointer ${
              statusFilter === s
                ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)] font-bold'
                : 'border-[var(--border-subtle)] text-[var(--ink-muted)]'
            }`}
          >
            {s.replace('_', ' ')}
          </button>
        ))}
      </div>

      <div className="crm-card overflow-x-auto">
        {loading ? (
          <p className="p-8 text-center text-sm text-[var(--ink-muted)]">Loading client requests...</p>
        ) : visible.length === 0 ? (
          <p className="p-10 text-center text-sm text-[var(--ink-muted)]">No client requests in this view.</p>
        ) : (
          <table className="w-full text-left text-xs">
            <thead className="bg-[var(--bg-page)] border-b border-[var(--border-subtle)] text-[var(--ink-muted)]">
              <tr>
                <th className="p-3">Ticket</th>
                <th className="p-3">Title</th>
                <th className="p-3">Priority</th>
                <th className="p-3">Assigned To</th>
                <th className="p-3">Status</th>
                <th className="p-3">Due</th>
                <th className="p-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)]">
              {visible.map((r) => (
                <tr key={r.id} className="hover:bg-[var(--bg-page)]">
                  <td className="p-3 font-mono font-bold text-[var(--accent)]">{r.ticketCode}</td>
                  <td className="p-3 font-semibold text-[var(--ink-primary)] cursor-pointer" onClick={() => setActive(r)}>
                    {r.title}
                    <span className="ml-2 text-[10px] font-mono text-[var(--ink-muted)]">
                      ({r.comments?.length || 0} comments)
                    </span>
                  </td>
                  <td className={`p-3 font-mono text-[10px] uppercase font-bold ${statusColorClass(r.priority)}`}>{r.priority}</td>
                  <td className="p-3 text-[var(--ink-secondary)]">{r.assignedToName || 'Unassigned'}</td>
                  <td className="p-3">
                    <select
                      value={r.status}
                      onChange={(e) => void updateStatus(r.id, e.target.value as ClientRequestRecord['status'])}
                      className="crm-input crm-input-sm w-auto"
                    >
                      <option value="open">Open</option>
                      <option value="in_progress">In Progress</option>
                      <option value="waiting_client">Waiting Client</option>
                      <option value="resolved">Resolved</option>
                      <option value="closed">Closed</option>
                    </select>
                  </td>
                  <td className="p-3 font-mono text-[11px] text-[var(--ink-muted)]">{formatShortDate(r.dueDate)}</td>
                  <td className="p-3 text-right space-x-2 whitespace-nowrap">
                    <button type="button" onClick={() => setActive(r)} className="text-[var(--accent)] font-semibold hover:underline cursor-pointer">
                      Open
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        await adminApiFetch(`/api/v1/client-requests/${r.id}`, { method: 'DELETE' });
                        setRequests((prev) => prev.filter((x) => x.id !== r.id));
                        if (active?.id === r.id) setActive(null);
                      }}
                      className="text-rose-500 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5 inline" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {showModal && (
        <div className="crm-backdrop-fade fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-start sm:items-center justify-center p-3 sm:p-4 overflow-y-auto">
          <form onSubmit={submit} className="crm-card crm-modal-enter max-w-lg w-full max-h-[88dvh] overflow-y-auto my-4 sm:my-auto p-5 sm:p-6 space-y-3">
            <div className="flex justify-between items-center">
              <h3 className="text-lg font-bold">New Client Request</h3>
              <button type="button" onClick={() => setShowModal(false)}><X className="w-5 h-5" /></button>
            </div>
            <div className="min-w-0"><label className="crm-label">Title *</label><input required className="crm-input" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} /></div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
              <div className="min-w-0"><label className="crm-label">Category</label><input className="crm-input" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} /></div>
              <div className="min-w-0"><label className="crm-label">Priority</label><select className="crm-input" value={form.priority} onChange={(e) => setForm({ ...form, priority: e.target.value as ClientRequestRecord['priority'] })}><option value="low">Low</option><option value="medium">Medium</option><option value="high">High</option><option value="urgent">Urgent</option></select></div>
              <div className="min-w-0">
                <label className="crm-label">Assign To</label>
                <select className="crm-input" value={form.assignedToId} onChange={(e) => setForm({ ...form, assignedToId: e.target.value })}>
                  <option value="">Unassigned</option>
                  {team.map((m) => <option key={m.id} value={m.id}>{m.fullName} ({m.role.replace('_', ' ')})</option>)}
                </select>
              </div>
              <div className="min-w-0"><label className="crm-label">Due Date</label><input type="date" className="crm-input" value={form.dueDate} onChange={(e) => setForm({ ...form, dueDate: e.target.value })} /></div>
            </div>
            <div className="min-w-0"><label className="crm-label">Description</label><textarea rows={3} className="crm-input" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /></div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setShowModal(false)} className="crm-btn-secondary">Cancel</button>
              <button type="submit" className="crm-btn-primary">Create Ticket</button>
            </div>
          </form>
        </div>
      )}

      {active && (
        <div className="fixed inset-0 z-40 bg-slate-900/35 flex justify-end">
          <div className="w-full max-w-lg bg-[var(--bg-surface)] h-full border-l border-[var(--border-subtle)] p-6 overflow-y-auto space-y-5">
            <div className="flex items-start justify-between border-b border-[var(--border-subtle)] pb-3">
              <div>
                <p className="font-mono text-[11px] font-bold text-[var(--accent)]">{active.ticketCode}</p>
                <h3 className="text-xl font-bold text-[var(--ink-primary)]">{active.title}</h3>
              </div>
              <button type="button" onClick={() => setActive(null)}><X className="w-5 h-5" /></button>
            </div>
            <p className="text-xs text-[var(--ink-secondary)] whitespace-pre-wrap">{active.description || 'No description provided.'}</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="crm-label">Status</label>
                <select className="crm-input crm-input-sm" value={active.status} onChange={(e) => void updateStatus(active.id, e.target.value as ClientRequestRecord['status'])}>
                  <option value="open">Open</option><option value="in_progress">In Progress</option><option value="waiting_client">Waiting Client</option><option value="resolved">Resolved</option><option value="closed">Closed</option>
                </select>
              </div>
              <div>
                <label className="crm-label">Assigned To</label>
                <select className="crm-input crm-input-sm" value={active.assignedToId || ''} onChange={(e) => void updateAssignee(active.id, e.target.value)}>
                  <option value="">Unassigned</option>
                  {team.map((m) => <option key={m.id} value={m.id}>{m.fullName}</option>)}
                </select>
              </div>
            </div>

            <div className="space-y-3 border-t border-[var(--border-subtle)] pt-4">
              <h4 className="crm-label flex items-center gap-1.5"><MessageSquare className="w-3.5 h-3.5" /> Internal Comments ({active.comments?.length || 0})</h4>
              <form onSubmit={submitComment} className="flex gap-2">
                <input className="crm-input crm-input-sm flex-1" value={commentBody} onChange={(e) => setCommentBody(e.target.value)} placeholder="Add an update or note..." />
                <button type="submit" className="crm-btn-primary crm-btn-sm shrink-0">Post</button>
              </form>
              <div className="space-y-2">
                {(active.comments || []).length === 0 ? (
                  <p className="text-xs text-[var(--ink-muted)]">No comments yet.</p>
                ) : (
                  active.comments.map((c) => (
                    <div key={c.id} className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] p-3 text-xs">
                      <p className="text-[var(--ink-primary)]">{c.body}</p>
                      <p className="font-mono text-[10px] text-[var(--ink-muted)] mt-1">{c.author} ({c.role}) · {formatShortDate(c.createdAt)}</p>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

import React, { useCallback, useEffect, useState } from 'react';
import { BellRing, CheckCircle2, Plus, RefreshCw, Trash2 } from 'lucide-react';
import { adminApiFetch } from '../api';
import { formatShortDate } from '../crmTypes';

interface FollowUpRow {
  id: string;
  entityType: string;
  entityId: string | null;
  title: string;
  priority: string;
  dueAt: string;
  status: string;
  notes: string;
  assignedToName: string;
}

export const FollowUpsModule: React.FC<{ onToast: (msg: string, type?: 'success' | 'error') => void }> = ({ onToast }) => {
  const [items, setItems] = useState<FollowUpRow[]>([]);
  const [filter, setFilter] = useState('pending');
  const [loading, setLoading] = useState(true);
  const [form, setForm] = useState({ title: '', entityType: 'lead', priority: 'medium', dueAt: '', notes: '' });

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const qs = filter !== 'all' ? `?filter=${encodeURIComponent(filter)}` : '';
      const res = await adminApiFetch<{ followUps: FollowUpRow[] }>(`/api/v1/follow-ups${qs}`);
      setItems(res.followUps || []);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to load follow-ups', 'error');
    } finally {
      setLoading(false);
    }
  }, [filter, onToast]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await adminApiFetch('/api/v1/follow-ups', {
        method: 'POST',
        body: {
          title: form.title.trim(),
          entityType: form.entityType,
          priority: form.priority,
          dueAt: form.dueAt ? new Date(form.dueAt).toISOString() : new Date(Date.now() + 86_400_000).toISOString(),
          notes: form.notes,
        },
      });
      onToast('Follow-up scheduled.', 'success');
      setForm({ title: '', entityType: 'lead', priority: 'medium', dueAt: '', notes: '' });
      await load();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to schedule follow-up', 'error');
    }
  };

  const markStatus = async (id: string, status: string) => {
    try {
      await adminApiFetch(`/api/v1/follow-ups/${id}`, { method: 'PATCH', body: { status } });
      onToast(`Marked follow-up ${status}.`, 'success');
      await load();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to update follow-up', 'error');
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-[var(--ink-primary)] flex items-center gap-2">
            <BellRing className="w-5 h-5 text-[var(--accent)]" /> Follow-ups & Reminders
          </h2>
          <p className="text-xs text-[var(--ink-muted)]">Track outreach follow-ups across leads, clients, deals, and overdue invoices.</p>
        </div>
        <button type="button" onClick={() => void load()} className="crm-btn-secondary text-xs py-1.5">
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} /> Refresh
        </button>
      </div>

      <form onSubmit={handleCreate} className="crm-card p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 text-xs items-end">
        <input required className="crm-input lg:col-span-2" placeholder="Follow-up subject *" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
        <select className="crm-input" value={form.entityType} onChange={(e) => setForm({ ...form, entityType: e.target.value })}>
          <option value="lead">Lead</option>
          <option value="client">Client</option>
          <option value="company">Company</option>
          <option value="deal">Deal</option>
          <option value="project">Project</option>
          <option value="general">General</option>
        </select>
        <select className="crm-input" value={form.priority} onChange={(e) => setForm({ ...form, priority: e.target.value })}>
          <option value="low">Low</option>
          <option value="medium">Medium</option>
          <option value="high">High</option>
          <option value="urgent">Urgent</option>
        </select>
        <input type="datetime-local" className="crm-input" value={form.dueAt} onChange={(e) => setForm({ ...form, dueAt: e.target.value })} />
        <button type="submit" className="crm-btn-primary text-xs justify-center py-2">
          <Plus className="w-3.5 h-3.5" /> Schedule
        </button>
      </form>

      <div className="flex flex-wrap gap-1.5">
        {['pending', 'overdue', 'today', 'completed', 'all'].map((st) => (
          <button
            key={st}
            type="button"
            onClick={() => setFilter(st)}
            className={`px-3 py-1 rounded-full text-xs border capitalize ${filter === st ? 'bg-[var(--accent)] text-white border-[var(--accent)]' : 'border-[var(--border-subtle)] text-[var(--ink-secondary)]'}`}
          >
            {st}
          </button>
        ))}
      </div>

      <div className="crm-card divide-y divide-[var(--border-subtle)]">
        {loading ? (
          <div className="p-8 text-center text-xs text-[var(--ink-muted)]">Loading follow-ups...</div>
        ) : items.length === 0 ? (
          <div className="p-8 text-center text-xs text-[var(--ink-muted)]">No {filter === 'all' ? '' : filter} follow-ups right now.</div>
        ) : (
          items.map((item) => {
            const overdue = item.status === 'pending' && new Date(item.dueAt).getTime() < Date.now();
            return (
              <div key={item.id} className="p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
                <div className="min-w-0">
                  <div className="font-semibold text-[var(--ink-primary)] flex items-center gap-2">
                    {item.title}
                    {overdue && <span className="px-1.5 py-0.5 rounded bg-rose-500/15 text-rose-600 text-[10px] font-bold">OVERDUE</span>}
                  </div>
                  <div className="text-[11px] text-[var(--ink-muted)] mt-0.5">
                    {(item.priority || 'medium').toUpperCase()} · {item.entityType} · Due {formatShortDate(item.dueAt)} {item.notes ? `· ${item.notes}` : ''}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  {item.status === 'pending' && (
                    <button type="button" onClick={() => void markStatus(item.id, 'completed')} className="crm-btn-secondary py-1 text-[11px]">
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" /> Done
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={async () => {
                      try {
                        await adminApiFetch(`/api/v1/follow-ups/${item.id}`, { method: 'DELETE' });
                        onToast('Deleted follow-up.', 'success');
                        await load();
                      } catch (err) {
                        onToast(err instanceof Error ? err.message : 'Failed to delete follow-up', 'error');
                      }
                    }}
                    className="text-rose-600 hover:underline inline-flex items-center gap-1"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};

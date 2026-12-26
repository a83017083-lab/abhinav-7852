import React, { useEffect, useState } from 'react';
import { Archive, CheckCircle2, Plus, Trash2, X } from 'lucide-react';
import { adminApiFetch } from '../api';
import {
  DEAL_STAGES,
  formatMoney,
  formatShortDate,
  statusColorClass,
  type ClientRecord,
  type ContactRecord,
  type CrmProjectRecord,
  type DealRecord,
  type MilestoneRecord,
  type ServiceRecord,
  type TeamDirectoryItem,
} from '../crmTypes';

// =============================================================================
// CONTACTS DIRECTORY
// =============================================================================
export const ContactsModule: React.FC = () => {
  const [contacts, setContacts] = useState<ContactRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [form, setForm] = useState({ fullName: '', email: '', phone: '', companyName: '', roleTitle: '', linkedinUrl: '', notes: '' });

  const load = async () => {
    setLoading(true);
    try {
      const d = await adminApiFetch<{ contacts: ContactRecord[] }>('/api/v1/contacts');
      setContacts(d.contacts);
    } finally {
      setLoading(false);
    }
  };
  useEffect(() => { void load(); }, []);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await adminApiFetch<{ contact: ContactRecord }>('/api/v1/contacts', { method: 'POST', body: form });
    setContacts((p) => [res.contact, ...p]);
    setForm({ fullName: '', email: '', phone: '', companyName: '', roleTitle: '', linkedinUrl: '', notes: '' });
    setShowModal(false);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-2xl font-bold text-[var(--ink-primary)]">Contacts</h2>
          <p className="text-sm text-[var(--ink-muted)]">Private directory of founders, collaborators, and client stakeholders.</p>
        </div>
        <button type="button" onClick={() => setShowModal(true)} className="crm-btn-primary">
          <Plus className="w-3.5 h-3.5" /> Add Contact
        </button>
      </div>
      <div className="crm-card overflow-hidden">
        {loading ? (
          <p className="p-8 text-center text-sm text-[var(--ink-muted)]">Loading contacts...</p>
        ) : contacts.length === 0 ? (
          <p className="p-10 text-center text-sm text-[var(--ink-muted)]">No contacts added yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[var(--bg-page)] border-b border-[var(--border-subtle)] text-[var(--ink-muted)]">
                <tr>
                  <th className="p-3 font-semibold">Name</th>
                  <th className="p-3 font-semibold">Company / Role</th>
                  <th className="p-3 font-semibold">Email</th>
                  <th className="p-3 font-semibold">Phone</th>
                  <th className="p-3 font-semibold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {contacts.map((c) => (
                  <tr key={c.id} className="hover:bg-[var(--bg-page)]">
                    <td className="p-3 font-semibold text-[var(--ink-primary)]">{c.fullName}</td>
                    <td className="p-3 text-[var(--ink-secondary)]">{c.companyName || '—'} {c.roleTitle ? `· ${c.roleTitle}` : ''}</td>
                    <td className="p-3 text-[var(--ink-secondary)]">{c.email || '—'}</td>
                    <td className="p-3 font-mono text-[var(--ink-muted)]">{c.phone || '—'}</td>
                    <td className="p-3 text-right">
                      <button
                        type="button"
                        onClick={async () => {
                          await adminApiFetch(`/api/v1/contacts/${c.id}`, { method: 'DELETE' });
                          setContacts((p) => p.filter((x) => x.id !== c.id));
                        }}
                        className="text-rose-600 hover:underline"
                      >
                        Delete
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
      {showModal && (
        <div className="crm-backdrop-fade fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-start sm:items-center justify-center p-3 sm:p-4 overflow-y-auto">
          <form onSubmit={submit} className="crm-card crm-modal-enter max-w-lg w-full max-h-[88dvh] overflow-y-auto my-4 sm:my-auto p-5 sm:p-6 space-y-3">
            <div className="flex justify-between items-center">
              <h3 className="text-lg font-bold">New Contact</h3>
              <button type="button" onClick={() => setShowModal(false)}><X className="w-5 h-5" /></button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 items-end">
              <div className="min-w-0"><label className="crm-label">Full Name *</label><input required className="crm-input" value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} /></div>
              <div className="min-w-0"><label className="crm-label">Email</label><input type="email" className="crm-input" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></div>
              <div className="min-w-0"><label className="crm-label">Phone</label><input className="crm-input" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} /></div>
              <div className="min-w-0"><label className="crm-label">Company</label><input className="crm-input" value={form.companyName} onChange={(e) => setForm({ ...form, companyName: e.target.value })} /></div>
              <div className="min-w-0"><label className="crm-label">Role</label><input className="crm-input" value={form.roleTitle} onChange={(e) => setForm({ ...form, roleTitle: e.target.value })} /></div>
              <div className="min-w-0"><label className="crm-label">LinkedIn URL</label><input className="crm-input" value={form.linkedinUrl} onChange={(e) => setForm({ ...form, linkedinUrl: e.target.value })} /></div>
            </div>
            <div className="min-w-0"><label className="crm-label">Notes</label><textarea rows={2} className="crm-input" value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} /></div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setShowModal(false)} className="crm-btn-secondary">Cancel</button>
              <button type="submit" className="crm-btn-primary">Save Contact</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};

// =============================================================================
// CLIENTS MANAGEMENT + FULL DETAIL DRAWER
// =============================================================================
export const ClientsModule: React.FC = () => {
  const [clients, setClients] = useState<ClientRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [form, setForm] = useState({ fullName: '', companyName: '', email: '', phone: '', website: '', industry: '', notes: '' });
  const [detail, setDetail] = useState<{
    client: ClientRecord;
    projects: CrmProjectRecord[];
    proposals: Array<{ id: string; proposalNumber: string; title: string; status: string }>;
    invoices: Array<{ id: string; invoiceNumber: string; total: string; currency: 'INR' | 'USD'; paymentStatus: string }>;
    meetings: Array<{ id: string; title: string; scheduledAt: string; status: string }>;
    tasks: Array<{ id: string; title: string; status: string }>;
  } | null>(null);

  const load = async () => {
    setLoading(true);
    try {
      const d = await adminApiFetch<{ clients: ClientRecord[] }>('/api/v1/clients');
      setClients(d.clients);
    } finally {
      setLoading(false);
    }
  };
  useEffect(() => { void load(); }, []);

  const openClient = async (id: string) => {
    const d = await adminApiFetch<NonNullable<typeof detail>>(`/api/v1/clients/${id}`);
    setDetail(d);
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await adminApiFetch<{ client: ClientRecord }>('/api/v1/clients', { method: 'POST', body: form });
    setClients((p) => [res.client, ...p]);
    setForm({ fullName: '', companyName: '', email: '', phone: '', website: '', industry: '', notes: '' });
    setShowModal(false);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-2xl font-bold text-[var(--ink-primary)]">Clients</h2>
          <p className="text-sm text-[var(--ink-muted)]">Client profiles linked to leads, projects, proposals, invoices, and meetings.</p>
        </div>
        <button type="button" onClick={() => setShowModal(true)} className="crm-btn-primary">
          <Plus className="w-3.5 h-3.5" /> Add Client
        </button>
      </div>

      {loading ? (
        <div className="crm-card p-8 text-center text-sm text-[var(--ink-muted)]">Loading clients...</div>
      ) : clients.length === 0 ? (
        <div className="crm-card p-10 text-center text-sm text-[var(--ink-muted)]">
          No clients yet. Convert a qualified lead in Lead Management or click &ldquo;Add Client&rdquo;.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {clients.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => void openClient(c.id)}
              className="crm-card p-4 text-left hover:border-[var(--accent)] transition-colors space-y-2"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="font-mono text-[10px] text-[var(--accent)] font-semibold">{c.clientCode}</p>
                  <h3 className="text-base font-bold text-[var(--ink-primary)]">{c.fullName}</h3>
                </div>
                <span className={`font-mono text-[10px] uppercase font-semibold ${statusColorClass(c.status)}`}>{c.status}</span>
              </div>
              <p className="text-xs text-[var(--ink-secondary)]">{c.companyName || c.industry || 'Independent'}</p>
              <p className="text-xs text-[var(--ink-muted)]">{c.email}</p>
              <p className="text-[11px] font-mono text-[var(--ink-muted)] pt-2 border-t border-[var(--border-subtle)]">
                Added {formatShortDate(c.createdAt)}
              </p>
            </button>
          ))}
        </div>
      )}

      {showModal && (
        <div className="crm-backdrop-fade fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-start sm:items-center justify-center p-3 sm:p-4 overflow-y-auto">
          <form onSubmit={submit} className="crm-card crm-modal-enter max-w-lg w-full max-h-[88dvh] overflow-y-auto my-4 sm:my-auto p-5 sm:p-6 space-y-3">
            <div className="flex justify-between items-center"><h3 className="text-lg font-bold">New Client</h3><button type="button" onClick={() => setShowModal(false)}><X className="w-5 h-5" /></button></div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 items-end">
              <div className="min-w-0"><label className="crm-label">Full Name *</label><input required className="crm-input" value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} /></div>
              <div className="min-w-0"><label className="crm-label">Email *</label><input required type="email" className="crm-input" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></div>
              <div className="min-w-0"><label className="crm-label">Company</label><input className="crm-input" value={form.companyName} onChange={(e) => setForm({ ...form, companyName: e.target.value })} /></div>
              <div className="min-w-0"><label className="crm-label">Phone</label><input className="crm-input" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} /></div>
              <div className="min-w-0"><label className="crm-label">Website</label><input className="crm-input" value={form.website} onChange={(e) => setForm({ ...form, website: e.target.value })} /></div>
              <div className="min-w-0"><label className="crm-label">Industry</label><input className="crm-input" value={form.industry} onChange={(e) => setForm({ ...form, industry: e.target.value })} /></div>
            </div>
            <div className="min-w-0"><label className="crm-label">Notes</label><textarea rows={2} className="crm-input" value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} /></div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setShowModal(false)} className="crm-btn-secondary">Cancel</button>
              <button type="submit" className="crm-btn-primary">Create Client</button>
            </div>
          </form>
        </div>
      )}

      {detail && (
        <div className="fixed inset-0 z-40 bg-slate-900/35 flex justify-end">
          <div className="w-full max-w-xl bg-[var(--bg-surface)] h-full border-l border-[var(--border-subtle)] p-6 overflow-y-auto space-y-5">
            <div className="flex items-start justify-between border-b border-[var(--border-subtle)] pb-3">
              <div>
                <p className="font-mono text-[11px] text-[var(--accent)] font-semibold">{detail.client.clientCode}</p>
                <h3 className="text-xl font-bold text-[var(--ink-primary)]">{detail.client.fullName}</h3>
                <p className="text-xs text-[var(--ink-muted)]">{detail.client.email} · {detail.client.companyName || 'Direct Client'}</p>
              </div>
              <button type="button" onClick={() => setDetail(null)}><X className="w-5 h-5" /></button>
            </div>
            <div className="grid grid-cols-2 gap-3 text-xs">
              <div className="crm-card p-3"><p className="crm-label">Projects</p><p className="text-lg font-bold tabular-nums">{detail.projects.length}</p></div>
              <div className="crm-card p-3"><p className="crm-label">Invoices</p><p className="text-lg font-bold tabular-nums">{detail.invoices.length}</p></div>
              <div className="crm-card p-3"><p className="crm-label">Proposals</p><p className="text-lg font-bold tabular-nums">{detail.proposals.length}</p></div>
              <div className="crm-card p-3"><p className="crm-label">Meetings</p><p className="text-lg font-bold tabular-nums">{detail.meetings.length}</p></div>
            </div>
            <div>
              <h4 className="crm-label mb-2">Linked Projects</h4>
              {detail.projects.length === 0 ? <p className="text-xs text-[var(--ink-muted)]">No projects linked yet.</p> : detail.projects.map((p) => (
                <div key={p.id} className="crm-card p-3 mb-2 text-xs flex justify-between">
                  <span className="font-semibold">{p.title}</span>
                  <span className={`font-mono ${statusColorClass(p.status)}`}>{p.status.replace('_', ' ')} · {p.progressPercent}%</span>
                </div>
              ))}
            </div>
            <div>
              <h4 className="crm-label mb-2">Invoices</h4>
              {detail.invoices.length === 0 ? <p className="text-xs text-[var(--ink-muted)]">No invoices yet.</p> : detail.invoices.map((i) => (
                <div key={i.id} className="crm-card p-3 mb-2 text-xs flex justify-between">
                  <span className="font-mono font-semibold">{i.invoiceNumber}</span>
                  <span>{formatMoney(i.total, i.currency)} · <strong className={statusColorClass(i.paymentStatus)}>{i.paymentStatus}</strong></span>
                </div>
              ))}
            </div>
            <div>
              <h4 className="crm-label mb-2">Client Notes</h4>
              <p className="text-xs text-[var(--ink-secondary)] whitespace-pre-wrap">{detail.client.notes || 'No notes recorded.'}</p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

// =============================================================================
// DEALS & SALES PIPELINE
// =============================================================================
export const DealsModule: React.FC = () => {
  const [deals, setDeals] = useState<DealRecord[]>([]);
  const [team, setTeam] = useState<TeamDirectoryItem[]>([]);
  const [view, setView] = useState<'kanban' | 'list'>('kanban');
  const [showModal, setShowModal] = useState(false);
  const [form, setForm] = useState({ title: '', serviceType: 'AI Automations', currency: 'INR' as 'INR' | 'USD', estimatedValue: 50000, stage: 'discovery', probability: 40, nextAction: '', assignedToId: '', assignedToName: '' });

  const load = async () => {
    const d = await adminApiFetch<{ deals: DealRecord[] }>('/api/v1/deals');
    setDeals(d.deals);
  };
  useEffect(() => {
    void load();
    void adminApiFetch<{ members: TeamDirectoryItem[] }>('/api/v1/team-members/directory')
      .then((d) => setTeam(d.members || []))
      .catch(() => setTeam([]));
  }, []);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await adminApiFetch<{ deal: DealRecord }>('/api/v1/deals', { method: 'POST', body: form });
    setDeals((p) => [res.deal, ...p]);
    setForm({ title: '', serviceType: 'AI Automations', currency: 'INR', estimatedValue: 50000, stage: 'discovery', probability: 40, nextAction: '', assignedToId: '', assignedToName: '' });
    setShowModal(false);
  };

  const moveStage = async (id: string, stage: string) => {
    const res = await adminApiFetch<{ deal: DealRecord }>(`/api/v1/deals/${id}`, { method: 'PATCH', body: { stage } });
    setDeals((p) => p.map((d) => (d.id === id ? res.deal : d)));
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-2xl font-bold text-[var(--ink-primary)]">Deals & Pipeline</h2>
          <p className="text-sm text-[var(--ink-muted)]">Track estimated deal values, closing probability, and stage progression.</p>
        </div>
        <div className="flex items-center gap-2">
          <button type="button" onClick={() => setView(view === 'kanban' ? 'list' : 'kanban')} className="crm-btn-secondary">
            {view === 'kanban' ? 'List View' : 'Kanban View'}
          </button>
          <button type="button" onClick={() => setShowModal(true)} className="crm-btn-primary"><Plus className="w-3.5 h-3.5" /> New Deal</button>
        </div>
      </div>

      {view === 'kanban' ? (
        <div className="overflow-x-auto pb-3">
          <div className="flex gap-3 min-w-max">
            {DEAL_STAGES.map((st) => {
              const items = deals.filter((d) => d.stage === st.id);
              const total = items.reduce((a, b) => a + Number(b.estimatedValue || 0), 0);
              return (
                <div key={st.id} className="w-[250px] rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-2)]/60 p-3 space-y-2.5">
                  <div className="flex justify-between items-center text-xs">
                    <span className="font-bold text-[var(--ink-primary)]">{st.label}</span>
                    <span className="font-mono text-[var(--ink-muted)]">{formatMoney(total, 'INR')}</span>
                  </div>
                  {items.length === 0 ? (
                    <p className="text-[11px] text-center text-[var(--ink-muted)] py-5 border border-dashed border-[var(--border-subtle)] rounded-lg">No deals</p>
                  ) : (
                    items.map((d) => (
                      <div key={d.id} className="crm-card p-3 space-y-2 text-xs">
                        <p className="font-semibold text-[var(--ink-primary)]">{d.title}</p>
                        <p className="font-mono font-bold text-[var(--accent)] tabular-nums">{formatMoney(d.estimatedValue, d.currency)}</p>
                        <p className="text-[11px] text-[var(--ink-muted)]">{d.serviceType} · {d.probability}% prob</p>
                        {d.assignedToName && <p className="text-[10px] font-mono text-[var(--ink-secondary)]">Owner: {d.assignedToName}</p>}
                        <select value={d.stage} onChange={(e) => void moveStage(d.id, e.target.value)} className="crm-input crm-input-sm">
                          {DEAL_STAGES.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
                        </select>
                      </div>
                    ))
                  )}
                </div>
              );
            })}
          </div>
        </div>
      ) : (
        <div className="crm-card overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[var(--bg-page)] border-b border-[var(--border-subtle)] text-[var(--ink-muted)]">
              <tr><th className="p-3">Deal</th><th className="p-3">Service</th><th className="p-3">Value</th><th className="p-3">Stage</th><th className="p-3">Prob</th></tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)]">
              {deals.map((d) => (
                <tr key={d.id}><td className="p-3 font-semibold">{d.title}</td><td className="p-3">{d.serviceType}</td><td className="p-3 font-mono">{formatMoney(d.estimatedValue, d.currency)}</td><td className="p-3 capitalize">{d.stage}</td><td className="p-3 font-mono">{d.probability}%</td></tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {showModal && (
        <div className="crm-backdrop-fade fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-start sm:items-center justify-center p-3 sm:p-4 overflow-y-auto">
          <form onSubmit={submit} className="crm-card crm-modal-enter max-w-md w-full max-h-[88dvh] overflow-y-auto my-4 sm:my-auto p-5 sm:p-6 space-y-3">
            <div className="flex justify-between items-center"><h3 className="text-lg font-bold">New Deal</h3><button type="button" onClick={() => setShowModal(false)}><X className="w-5 h-5 text-[var(--ink-muted)]" /></button></div>
            <div className="min-w-0"><label className="crm-label">Deal Title *</label><input required className="crm-input" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} /></div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 items-end">
              <div className="min-w-0"><label className="crm-label">Value</label><input type="number" className="crm-input" value={form.estimatedValue} onChange={(e) => setForm({ ...form, estimatedValue: Number(e.target.value) })} /></div>
              <div className="min-w-0"><label className="crm-label">Currency</label><select className="crm-input" value={form.currency} onChange={(e) => setForm({ ...form, currency: e.target.value as 'INR' | 'USD' })}><option value="INR">INR</option><option value="USD">USD</option></select></div>
              <div className="min-w-0"><label className="crm-label">Stage</label><select className="crm-input" value={form.stage} onChange={(e) => setForm({ ...form, stage: e.target.value })}>{DEAL_STAGES.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}</select></div>
              <div className="min-w-0"><label className="crm-label">Probability %</label><input type="number" min={0} max={100} className="crm-input" value={form.probability} onChange={(e) => setForm({ ...form, probability: Number(e.target.value) })} /></div>
            </div>
            <div className="min-w-0">
              <label className="crm-label">Assigned To</label>
              <select
                className="crm-input"
                value={form.assignedToId}
                onChange={(e) => {
                  const member = team.find((m) => m.id === e.target.value);
                  setForm({ ...form, assignedToId: e.target.value, assignedToName: member?.fullName || '' });
                }}
              >
                <option value="">Unassigned</option>
                {team.map((m) => (
                  <option key={m.id} value={m.id}>{m.fullName}</option>
                ))}
              </select>
            </div>
            <div className="min-w-0"><label className="crm-label">Next Action</label><input className="crm-input" value={form.nextAction} onChange={(e) => setForm({ ...form, nextAction: e.target.value })} /></div>
            <div className="flex justify-end gap-2 pt-2"><button type="button" onClick={() => setShowModal(false)} className="crm-btn-secondary">Cancel</button><button type="submit" className="crm-btn-primary">Save Deal</button></div>
          </form>
        </div>
      )}
    </div>
  );
};

// =============================================================================
// PROJECTS & MILESTONES
// =============================================================================
export const ProjectsModule: React.FC = () => {
  const [projects, setProjects] = useState<CrmProjectRecord[]>([]);
  const [team, setTeam] = useState<TeamDirectoryItem[]>([]);
  const [showModal, setShowModal] = useState(false);
  const [active, setActive] = useState<{ project: CrmProjectRecord; milestones: MilestoneRecord[] } | null>(null);
  const [newMilestone, setNewMilestone] = useState('');
  const [form, setForm] = useState({ title: '', category: 'AI Automation', description: '', budget: 0, currency: 'INR' as 'INR' | 'USD', status: 'planning', priority: 'medium', deadline: '', leadOwnerName: '' });

  const load = async () => {
    const d = await adminApiFetch<{ projects: CrmProjectRecord[] }>('/api/v1/projects');
    setProjects(d.projects);
  };
  useEffect(() => {
    void load();
    void adminApiFetch<{ members: TeamDirectoryItem[] }>('/api/v1/team-members/directory')
      .then((d) => setTeam(d.members || []))
      .catch(() => setTeam([]));
  }, []);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await adminApiFetch<{ project: CrmProjectRecord }>('/api/v1/projects', {
      method: 'POST',
      body: { ...form, deadline: form.deadline || null },
    });
    setProjects((p) => [res.project, ...p]);
    setForm({ title: '', category: 'AI Automation', description: '', budget: 0, currency: 'INR', status: 'planning', priority: 'medium', deadline: '', leadOwnerName: '' });
    setShowModal(false);
  };

  const openProject = async (id: string) => {
    const d = await adminApiFetch<{ project: CrmProjectRecord; milestones: MilestoneRecord[] }>(`/api/v1/projects/${id}`);
    setActive(d);
  };

  const updateProject = async (id: string, patch: Partial<CrmProjectRecord>) => {
    const res = await adminApiFetch<{ project: CrmProjectRecord }>(`/api/v1/projects/${id}`, { method: 'PATCH', body: patch });
    setProjects((p) => p.map((x) => (x.id === id ? res.project : x)));
    if (active?.project.id === id) setActive({ ...active, project: res.project });
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-2xl font-bold text-[var(--ink-primary)]">Projects</h2>
          <p className="text-sm text-[var(--ink-muted)]">Manage client delivery, budgets, deadlines, milestones, and progress percentage.</p>
        </div>
        <button type="button" onClick={() => setShowModal(true)} className="crm-btn-primary"><Plus className="w-3.5 h-3.5" /> Create Project</button>
      </div>

      {projects.length === 0 ? (
        <div className="crm-card p-10 text-center text-sm text-[var(--ink-muted)]">No client projects tracked yet.</div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {projects.map((p) => (
            <div key={p.id} className="crm-card p-4 space-y-3 cursor-pointer hover:border-[var(--accent)]" onClick={() => void openProject(p.id)}>
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-[11px] font-mono text-[var(--ink-muted)]">{p.category}</p>
                  <h3 className="text-base font-bold text-[var(--ink-primary)]">{p.title}</h3>
                </div>
                <span className={`font-mono text-[10px] uppercase font-semibold ${statusColorClass(p.status)}`}>{p.status.replace('_', ' ')}</span>
              </div>
              <div className="space-y-1">
                <div className="flex justify-between text-[11px] font-mono">
                  <span className="text-[var(--ink-muted)]">Progress</span>
                  <span className="font-semibold">{p.progressPercent}%</span>
                </div>
                <div className="h-2 rounded-full bg-[var(--bg-surface-2)] overflow-hidden">
                  <div className="h-full rounded-full bg-[var(--accent)]" style={{ width: `${p.progressPercent}%` }} />
                </div>
              </div>
              <div className="flex justify-between text-xs text-[var(--ink-muted)] pt-2 border-t border-[var(--border-subtle)] font-mono">
                <span>{formatMoney(p.budget, p.currency)}</span>
                <span>Due {formatShortDate(p.deadline)}</span>
              </div>
            </div>
          ))}
        </div>
      )}

      {showModal && (
        <div className="crm-backdrop-fade fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-start sm:items-center justify-center p-3 sm:p-4 overflow-y-auto">
          <form onSubmit={submit} className="crm-card crm-modal-enter max-w-lg w-full max-h-[88dvh] overflow-y-auto my-4 sm:my-auto p-5 sm:p-6 space-y-3">
            <div className="flex justify-between items-center"><h3 className="text-lg font-bold">Create Project</h3><button type="button" onClick={() => setShowModal(false)}><X className="w-5 h-5 text-[var(--ink-muted)]" /></button></div>
            <div className="min-w-0"><label className="crm-label">Project Title *</label><input required className="crm-input" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} /></div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 items-end">
              <div className="min-w-0"><label className="crm-label">Category</label><input className="crm-input" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} /></div>
              <div className="min-w-0"><label className="crm-label">Budget</label><input type="number" className="crm-input" value={form.budget} onChange={(e) => setForm({ ...form, budget: Number(e.target.value) })} /></div>
              <div className="min-w-0"><label className="crm-label">Status</label><select className="crm-input" value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })}><option value="planning">Planning</option><option value="in_progress">In Progress</option><option value="review">Review</option><option value="completed">Completed</option><option value="on_hold">On Hold</option><option value="cancelled">Cancelled</option></select></div>
              <div className="min-w-0"><label className="crm-label">Deadline</label><input type="date" className="crm-input" value={form.deadline} onChange={(e) => setForm({ ...form, deadline: e.target.value })} /></div>
            </div>
            <div className="min-w-0">
              <label className="crm-label">Lead Owner</label>
              <select className="crm-input" value={form.leadOwnerName} onChange={(e) => setForm({ ...form, leadOwnerName: e.target.value })}>
                <option value="">Unassigned</option>
                {team.map((m) => (
                  <option key={m.id} value={m.fullName}>{m.fullName}</option>
                ))}
              </select>
            </div>
            <div className="min-w-0"><label className="crm-label">Description</label><textarea rows={3} className="crm-input" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /></div>
            <div className="flex justify-end gap-2 pt-2"><button type="button" onClick={() => setShowModal(false)} className="crm-btn-secondary">Cancel</button><button type="submit" className="crm-btn-primary">Create</button></div>
          </form>
        </div>
      )}

      {active && (
        <div className="fixed inset-0 z-40 bg-slate-900/35 flex justify-end">
          <div className="w-full max-w-xl bg-[var(--bg-surface)] h-full border-l border-[var(--border-subtle)] p-6 overflow-y-auto space-y-5">
            <div className="flex justify-between items-start border-b border-[var(--border-subtle)] pb-3">
              <div>
                <h3 className="text-xl font-bold">{active.project.title}</h3>
                <p className="text-xs text-[var(--ink-muted)]">{active.project.category} · {formatMoney(active.project.budget, active.project.currency)}</p>
              </div>
              <button type="button" onClick={() => setActive(null)}><X className="w-5 h-5" /></button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
              <div className="min-w-0">
                <label className="crm-label">Status</label>
                <select className="crm-input crm-input-sm" value={active.project.status} onChange={(e) => void updateProject(active.project.id, { status: e.target.value })}>
                  <option value="planning">Planning</option><option value="in_progress">In Progress</option><option value="review">Review</option><option value="completed">Completed</option><option value="on_hold">On Hold</option><option value="cancelled">Cancelled</option>
                </select>
              </div>
              <div className="min-w-0">
                <label className="crm-label">Progress: {active.project.progressPercent}%</label>
                <div className="h-[2.125rem] flex items-center px-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)]">
                  <input type="range" min={0} max={100} value={active.project.progressPercent} onChange={(e) => void updateProject(active.project.id, { progressPercent: Number(e.target.value) })} className="w-full" />
                </div>
              </div>
              <div className="sm:col-span-2 min-w-0">
                <label className="crm-label">Lead Owner</label>
                <select className="crm-input crm-input-sm" value={active.project.leadOwnerName || ''} onChange={(e) => void updateProject(active.project.id, { leadOwnerName: e.target.value })}>
                  <option value="">Unassigned</option>
                  {team.map((m) => (
                    <option key={m.id} value={m.fullName}>{m.fullName}</option>
                  ))}
                </select>
              </div>
            </div>
            <div className="space-y-2">
              <h4 className="crm-label">Milestones</h4>
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (!newMilestone.trim()) return;
                  const r = await adminApiFetch<{ milestone: MilestoneRecord }>(`/api/v1/projects/${active.project.id}/milestones`, {
                    method: 'POST',
                    body: { title: newMilestone.trim() },
                  });
                  setActive({ ...active, milestones: [...active.milestones, r.milestone] });
                  setNewMilestone('');
                }}
                className="flex items-center gap-2"
              >
                <input className="crm-input crm-input-sm flex-1" placeholder="Add milestone..." value={newMilestone} onChange={(e) => setNewMilestone(e.target.value)} />
                <button type="submit" className="crm-btn-primary crm-btn-sm shrink-0">Add</button>
              </form>
              {active.milestones.map((m) => (
                <div key={m.id} className="crm-card p-3 flex items-center justify-between text-xs">
                  <span className={m.status === 'completed' ? 'line-through text-[var(--ink-muted)]' : 'font-medium'}>{m.title}</span>
                  <button
                    type="button"
                    onClick={async () => {
                      const next = m.status === 'completed' ? 'pending' : 'completed';
                      const r = await adminApiFetch<{ milestone: MilestoneRecord }>(`/api/v1/milestones/${m.id}`, { method: 'PATCH', body: { status: next } });
                      setActive({ ...active, milestones: active.milestones.map((x) => (x.id === m.id ? r.milestone : x)) });
                    }}
                    className={`inline-flex items-center gap-1 ${m.status === 'completed' ? 'text-emerald-600' : 'text-[var(--ink-muted)]'}`}
                  >
                    <CheckCircle2 className="w-4 h-4" /> {m.status}
                  </button>
                </div>
              ))}
            </div>
            <div className="pt-3 border-t border-[var(--border-subtle)]">
              <button type="button" onClick={() => void updateProject(active.project.id, { archived: !active.project.archived })} className="crm-btn-secondary text-xs">
                <Archive className="w-3.5 h-3.5" /> {active.project.archived ? 'Unarchive Project' : 'Archive Project'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

// =============================================================================
// SERVICES MANAGEMENT (8 seeded categories, publish toggle)
// =============================================================================
export const ServicesModule: React.FC = () => {
  const [services, setServices] = useState<ServiceRecord[]>([]);
  const [showModal, setShowModal] = useState(false);
  const [form, setForm] = useState({ title: '', category: 'AI Automations', tagline: '', priceRange: '', turnaround: '', isPublished: false });

  const load = async () => {
    const d = await adminApiFetch<{ services: ServiceRecord[] }>('/api/v1/services');
    setServices(d.services);
  };
  useEffect(() => { void load(); }, []);

  const togglePublish = async (s: ServiceRecord) => {
    const r = await adminApiFetch<{ service: ServiceRecord }>(`/api/v1/services/${s.id}`, {
      method: 'PATCH',
      body: { isPublished: !s.isPublished },
    });
    setServices((prev) => prev.map((x) => (x.id === s.id ? r.service : x)));
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const r = await adminApiFetch<{ service: ServiceRecord }>('/api/v1/services', { method: 'POST', body: form });
    setServices((prev) => [...prev, r.service]);
    setShowModal(false);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-2xl font-bold text-[var(--ink-primary)]">Services</h2>
          <p className="text-sm text-[var(--ink-muted)]">Manage professional service offerings. Published items are ready to sync to the public portfolio.</p>
        </div>
        <button type="button" onClick={() => setShowModal(true)} className="crm-btn-primary"><Plus className="w-3.5 h-3.5" /> Add Service</button>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
        {services.map((s) => (
          <div key={s.id} className="crm-card p-4 flex flex-col justify-between gap-3">
            <div>
              <div className="flex items-start justify-between gap-2">
                <p className="text-xs font-mono text-[var(--accent)]">{s.category}</p>
                <span className={`font-mono text-[10px] font-semibold ${s.isPublished ? 'text-emerald-600' : 'text-[var(--ink-muted)]'}`}>
                  {s.isPublished ? 'Published' : 'Draft'}
                </span>
              </div>
              <h3 className="text-base font-bold text-[var(--ink-primary)] mt-1">{s.title}</h3>
              <p className="text-xs text-[var(--ink-muted)] mt-1">{s.tagline}</p>
            </div>
            <div className="flex items-center justify-between pt-3 border-t border-[var(--border-subtle)] text-xs">
              <button type="button" onClick={() => void togglePublish(s)} className="text-[var(--accent)] font-semibold hover:underline">
                {s.isPublished ? 'Unpublish' : 'Publish'}
              </button>
              <button
                type="button"
                onClick={async () => {
                  await adminApiFetch(`/api/v1/services/${s.id}`, { method: 'DELETE' });
                  setServices((p) => p.filter((x) => x.id !== s.id));
                }}
                className="text-rose-500 hover:text-rose-700"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        ))}
      </div>

      {showModal && (
        <div className="crm-backdrop-fade fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-start sm:items-center justify-center p-3 sm:p-4 overflow-y-auto">
          <form onSubmit={submit} className="crm-card crm-modal-enter max-w-md w-full max-h-[88dvh] overflow-y-auto my-4 sm:my-auto p-5 sm:p-6 space-y-3">
            <div className="flex justify-between items-center"><h3 className="text-lg font-bold">Add Service</h3><button type="button" onClick={() => setShowModal(false)}><X className="w-5 h-5 text-[var(--ink-muted)]" /></button></div>
            <div className="min-w-0"><label className="crm-label">Title *</label><input required className="crm-input" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} /></div>
            <div className="min-w-0"><label className="crm-label">Category</label><input className="crm-input" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} /></div>
            <div className="min-w-0"><label className="crm-label">Tagline</label><input className="crm-input" value={form.tagline} onChange={(e) => setForm({ ...form, tagline: e.target.value })} /></div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 items-end">
              <div className="min-w-0"><label className="crm-label" title="Pricing (optional)">Pricing (optional)</label><input className="crm-input" placeholder="e.g. From ₹35k" value={form.priceRange} onChange={(e) => setForm({ ...form, priceRange: e.target.value })} /></div>
              <div className="min-w-0"><label className="crm-label">Turnaround</label><input className="crm-input" placeholder="e.g. 2–3 weeks" value={form.turnaround} onChange={(e) => setForm({ ...form, turnaround: e.target.value })} /></div>
            </div>
            <div className="flex justify-end gap-2 pt-2"><button type="button" onClick={() => setShowModal(false)} className="crm-btn-secondary">Cancel</button><button type="submit" className="crm-btn-primary">Save</button></div>
          </form>
        </div>
      )}
    </div>
  );
};

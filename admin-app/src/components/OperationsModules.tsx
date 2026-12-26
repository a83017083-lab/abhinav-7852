import React, { useEffect, useMemo, useState } from 'react';
import { Calendar, CheckCircle2, FileText, Folder, MessageSquare, Plus, Printer, Trash2, X } from 'lucide-react';
import { adminApiFetch } from '../api';
import {
  formatMoney,
  formatShortDate,
  statusColorClass,
  type CommunicationRecord,
  type DocumentRecord,
  type EmailTemplateRecord,
  type ExpenseRecord,
  type InvoiceItemRecord,
  type InvoiceRecord,
  type MeetingRecord,
  type ProposalRecord,
  type RetainerRecord,
  type TaskRecord,
  type TeamDirectoryItem,
} from '../crmTypes';

// =============================================================================
// COMMUNICATION CENTER (Email / WhatsApp drafts, templates, honest status)
// =============================================================================
export const CommunicationsModule: React.FC = () => {
  const [items, setItems] = useState<CommunicationRecord[]>([]);
  const [templates, setTemplates] = useState<EmailTemplateRecord[]>([]);
  const [notice, setNotice] = useState<string | null>(null);
  const [form, setForm] = useState({ channel: 'email' as 'email' | 'whatsapp' | 'note' | 'call', recipientName: '', recipientAddress: '', subject: '', body: '', attemptSend: false });
  const [tplForm, setTplForm] = useState({ name: '', channel: 'email' as 'email' | 'whatsapp', subject: '', body: '' });
  const [showTpl, setShowTpl] = useState(false);

  const load = async () => {
    const d = await adminApiFetch<{ communications: CommunicationRecord[]; templates: EmailTemplateRecord[] }>('/api/v1/communications');
    setItems(d.communications);
    setTemplates(d.templates);
  };
  useEffect(() => { void load(); }, []);

  const submit = async (e: React.FormEvent, attemptSend: boolean) => {
    e.preventDefault();
    const res = await adminApiFetch<{ communication: CommunicationRecord; notice?: string }>('/api/v1/communications', {
      method: 'POST',
      body: { ...form, attemptSend },
    });
    setItems((p) => [res.communication, ...p]);
    setNotice(res.notice || `Saved ${res.communication.channel} record (${res.communication.status}).`);
    setForm({ channel: 'email', recipientName: '', recipientAddress: '', subject: '', body: '', attemptSend: false });
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap justify-between items-center gap-3">
        <div>
          <h2 className="text-2xl font-bold text-[var(--ink-primary)]">Communication Center</h2>
          <p className="text-sm text-[var(--ink-muted)]">Draft emails, prepare WhatsApp messages, and track history. Messages remain drafts unless an external provider is configured.</p>
        </div>
        <button type="button" onClick={() => setShowTpl(!showTpl)} className="crm-btn-secondary">
          <Plus className="w-3.5 h-3.5" /> New Template
        </button>
      </div>

      {notice && <div className="rounded-lg border border-blue-200 bg-[var(--accent-soft)] px-4 py-2.5 text-xs text-[var(--accent)] font-medium">{notice}</div>}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <form onSubmit={(e) => void submit(e, false)} className="lg:col-span-5 crm-card p-5 space-y-3 h-fit">
          <h3 className="text-sm font-bold text-[var(--ink-primary)]">Compose Draft / Log Interaction</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 items-end">
            <div className="min-w-0">
              <label className="crm-label">Channel</label>
              <select className="crm-input" value={form.channel} onChange={(e) => setForm({ ...form, channel: e.target.value as typeof form.channel })}>
                <option value="email">Email (Draft)</option>
                <option value="whatsapp">WhatsApp (Draft)</option>
                <option value="call">Call Log</option>
                <option value="note">Internal Note</option>
              </select>
            </div>
            <div className="min-w-0">
              <label className="crm-label">Recipient Name</label>
              <input className="crm-input" value={form.recipientName} onChange={(e) => setForm({ ...form, recipientName: e.target.value })} />
            </div>
          </div>
          <div>
            <label className="crm-label">Email / Phone *</label>
            <input required className="crm-input" value={form.recipientAddress} onChange={(e) => setForm({ ...form, recipientAddress: e.target.value })} placeholder="client@company.com or +91..." />
          </div>
          <div>
            <label className="crm-label">Subject</label>
            <input className="crm-input" value={form.subject} onChange={(e) => setForm({ ...form, subject: e.target.value })} />
          </div>
          <div>
            <label className="crm-label">Message Body *</label>
            <textarea required rows={5} className="crm-input" value={form.body} onChange={(e) => setForm({ ...form, body: e.target.value })} />
          </div>
          {templates.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {templates.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setForm({ ...form, channel: t.channel, subject: t.subject, body: t.body })}
                  className="text-[11px] px-2 py-1 rounded border border-[var(--border-subtle)] hover:border-[var(--accent)]"
                >
                  Use: {t.name}
                </button>
              ))}
            </div>
          )}
          <div className="flex gap-2 pt-2">
            <button type="submit" className="crm-btn-secondary flex-1">Save Draft</button>
            <button type="button" onClick={(e) => void submit(e, true)} className="crm-btn-primary flex-1">Queue / Send</button>
          </div>
        </form>

        <div className="lg:col-span-7 space-y-4">
          {showTpl && (
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                const r = await adminApiFetch<{ template: EmailTemplateRecord }>('/api/v1/templates', { method: 'POST', body: tplForm });
                setTemplates((p) => [r.template, ...p]);
                setTplForm({ name: '', channel: 'email', subject: '', body: '' });
                setShowTpl(false);
              }}
              className="crm-card p-4 space-y-2.5"
            >
              <h4 className="text-xs font-bold uppercase text-[var(--ink-muted)]">Save Reusable Template</h4>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
                <div className="min-w-0">
                  <label className="crm-label">Template Name *</label>
                  <input required className="crm-input crm-input-sm" placeholder="Template name" value={tplForm.name} onChange={(e) => setTplForm({ ...tplForm, name: e.target.value })} />
                </div>
                <div className="min-w-0">
                  <label className="crm-label">Channel</label>
                  <select className="crm-input crm-input-sm" value={tplForm.channel} onChange={(e) => setTplForm({ ...tplForm, channel: e.target.value as 'email' | 'whatsapp' })}><option value="email">Email</option><option value="whatsapp">WhatsApp</option></select>
                </div>
              </div>
              <div className="min-w-0">
                <label className="crm-label">Subject</label>
                <input className="crm-input crm-input-sm" placeholder="Subject" value={tplForm.subject} onChange={(e) => setTplForm({ ...tplForm, subject: e.target.value })} />
              </div>
              <div className="min-w-0">
                <label className="crm-label">Message Body *</label>
                <textarea required rows={3} className="crm-input crm-input-sm" placeholder="Body..." value={tplForm.body} onChange={(e) => setTplForm({ ...tplForm, body: e.target.value })} />
              </div>
              <button type="submit" className="crm-btn-primary crm-btn-sm">Save Template</button>
            </form>
          )}

          <div className="crm-card p-5 space-y-3">
            <h3 className="text-sm font-bold text-[var(--ink-primary)]">History ({items.length})</h3>
            {items.length === 0 ? (
              <p className="text-xs text-[var(--ink-muted)] py-8 text-center">No communication records yet.</p>
            ) : (
              items.map((c) => (
                <div key={c.id} className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] p-3 text-xs space-y-1">
                  <div className="flex justify-between gap-2">
                    <span className="font-semibold text-[var(--ink-primary)]">{c.subject || c.recipientAddress}</span>
                    <span className={`font-mono text-[10px] uppercase font-semibold ${statusColorClass(c.status)}`}>{c.status.replace('_', ' ')}</span>
                  </div>
                  <p className="text-[11px] text-[var(--ink-muted)]">{c.channel.toUpperCase()} · {c.recipientAddress} · {formatShortDate(c.createdAt)}</p>
                  <p className="text-[var(--ink-secondary)] whitespace-pre-wrap">{c.body}</p>
                  {c.errorMessage && <p className="text-[11px] text-amber-700 dark:text-amber-400">{c.errorMessage}</p>}
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

// =============================================================================
// PROPOSALS & DOCUMENTS (with Print-to-PDF view)
// =============================================================================
export const ProposalsDocumentsModule: React.FC = () => {
  const [proposals, setProposals] = useState<ProposalRecord[]>([]);
  const [docs, setDocs] = useState<DocumentRecord[]>([]);
  const [tab, setTab] = useState<'proposals' | 'documents'>('proposals');
  const [showModal, setShowModal] = useState(false);
  const [previewProposal, setPreviewProposal] = useState<ProposalRecord | null>(null);
  const [form, setForm] = useState({ title: '', currency: 'INR' as 'INR' | 'USD', totalAmount: 0, timeline: '2–3 weeks', scope: '', deliverables: '', terms: '50% advance, 50% on delivery.' });
  const [docForm, setDocForm] = useState({ title: '', folder: 'General', fileUrl: '', notes: '' });

  const load = async () => {
    const [p, d] = await Promise.all([
      adminApiFetch<{ proposals: ProposalRecord[] }>('/api/v1/proposals'),
      adminApiFetch<{ documents: DocumentRecord[] }>('/api/v1/documents'),
    ]);
    setProposals(p.proposals);
    setDocs(d.documents);
  };
  useEffect(() => { void load(); }, []);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap justify-between items-center gap-3 no-print">
        <div>
          <h2 className="text-2xl font-bold text-[var(--ink-primary)]">Proposals & Documents</h2>
          <p className="text-sm text-[var(--ink-muted)]">Prepare client proposals, approve drafts manually, export PDF via print, and organize documents.</p>
        </div>
        <div className="flex gap-2">
          <button type="button" onClick={() => setTab('proposals')} className={tab === 'proposals' ? 'crm-btn-primary' : 'crm-btn-secondary'}>Proposals</button>
          <button type="button" onClick={() => setTab('documents')} className={tab === 'documents' ? 'crm-btn-primary' : 'crm-btn-secondary'}>Documents</button>
          {tab === 'proposals' && <button type="button" onClick={() => setShowModal(true)} className="crm-btn-primary"><Plus className="w-3.5 h-3.5" /> New Proposal</button>}
        </div>
      </div>

      {previewProposal && (
        <div className="crm-card p-8 space-y-5 border-[var(--accent)]">
          <div className="flex justify-between items-start border-b border-[var(--border-subtle)] pb-4">
            <div>
              <p className="font-mono text-xs text-[var(--accent)]">{previewProposal.proposalNumber}</p>
              <h3 className="text-2xl font-bold text-[var(--ink-primary)]">{previewProposal.title}</h3>
              <p className="text-xs text-[var(--ink-muted)]">Prepared by Abhinav Kumar · Timeline: {previewProposal.timeline}</p>
            </div>
            <div className="flex gap-2 no-print">
              <button type="button" onClick={() => window.print()} className="crm-btn-primary text-xs"><Printer className="w-3.5 h-3.5" /> Print / PDF</button>
              <button type="button" onClick={() => setPreviewProposal(null)} className="crm-btn-secondary text-xs">Close</button>
            </div>
          </div>
          <div><h4 className="crm-label">Scope of Work</h4><p className="text-sm whitespace-pre-wrap">{previewProposal.scope}</p></div>
          <div>
            <h4 className="crm-label">Deliverables</h4>
            <ul className="list-disc pl-5 text-sm space-y-1">
              {previewProposal.deliverables.map((d, i) => <li key={i}>{d}</li>)}
            </ul>
          </div>
          <div className="flex justify-between items-center border-t border-[var(--border-subtle)] pt-4">
            <span className="text-xs text-[var(--ink-muted)]">{previewProposal.terms}</span>
            <span className="text-xl font-bold font-mono tabular-nums">{formatMoney(previewProposal.totalAmount, previewProposal.currency)}</span>
          </div>
        </div>
      )}

      {tab === 'proposals' ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 no-print">
          {proposals.length === 0 ? (
            <div className="crm-card p-10 text-center text-sm text-[var(--ink-muted)] md:col-span-2">No proposals created yet.</div>
          ) : (
            proposals.map((p) => (
              <div key={p.id} className="crm-card p-4 space-y-3">
                <div className="flex justify-between items-start">
                  <div>
                    <p className="font-mono text-[10px] text-[var(--accent)] font-semibold">{p.proposalNumber}</p>
                    <h3 className="font-bold text-[var(--ink-primary)]">{p.title}</h3>
                  </div>
                  <span className={`font-mono text-[10px] uppercase font-semibold ${statusColorClass(p.status)}`}>{p.status}</span>
                </div>
                <p className="text-lg font-bold font-mono tabular-nums">{formatMoney(p.totalAmount, p.currency)}</p>
                <div className="flex items-center gap-2 pt-2 border-t border-[var(--border-subtle)] text-xs">
                  <button type="button" onClick={() => setPreviewProposal(p)} className="text-[var(--accent)] font-medium hover:underline inline-flex items-center gap-1"><FileText className="w-3.5 h-3.5" /> View / PDF</button>
                  {p.status !== 'approved' && (
                    <button
                      type="button"
                      onClick={async () => {
                        const r = await adminApiFetch<{ proposal: ProposalRecord }>(`/api/v1/proposals/${p.id}`, { method: 'PATCH', body: { status: 'approved' } });
                        setProposals((prev) => prev.map((x) => (x.id === p.id ? r.proposal : x)));
                      }}
                      className="text-emerald-600 font-medium hover:underline"
                    >
                      Approve
                    </button>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      ) : (
        <div className="grid lg:grid-cols-12 gap-5 no-print">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const r = await adminApiFetch<{ document: DocumentRecord }>('/api/v1/documents', { method: 'POST', body: docForm });
              setDocs((p) => [r.document, ...p]);
              setDocForm({ title: '', folder: 'General', fileUrl: '', notes: '' });
            }}
            className="lg:col-span-4 crm-card p-4 space-y-3 h-fit"
          >
            <h3 className="text-sm font-bold">Add Document Reference</h3>
            <div className="min-w-0">
              <label className="crm-label">Title *</label>
              <input required className="crm-input crm-input-sm" placeholder="e.g. Master Services Agreement" value={docForm.title} onChange={(e) => setDocForm({ ...docForm, title: e.target.value })} />
            </div>
            <div className="min-w-0">
              <label className="crm-label">Folder</label>
              <input className="crm-input crm-input-sm" placeholder="Contracts, Briefs..." value={docForm.folder} onChange={(e) => setDocForm({ ...docForm, folder: e.target.value })} />
            </div>
            <div className="min-w-0">
              <label className="crm-label">Document URL</label>
              <input className="crm-input crm-input-sm" placeholder="External or /api/media URL" value={docForm.fileUrl} onChange={(e) => setDocForm({ ...docForm, fileUrl: e.target.value })} />
            </div>
            <div className="min-w-0">
              <label className="crm-label">Notes</label>
              <textarea rows={2} className="crm-input crm-input-sm" placeholder="Notes" value={docForm.notes} onChange={(e) => setDocForm({ ...docForm, notes: e.target.value })} />
            </div>
            <button type="submit" className="crm-btn-primary crm-btn-sm w-full">Save Document</button>
          </form>
          <div className="lg:col-span-8 crm-card p-4 space-y-2.5">
            {docs.length === 0 ? <p className="text-xs text-[var(--ink-muted)] py-8 text-center">No documents logged yet.</p> : docs.map((d) => (
              <div key={d.id} className="flex items-center justify-between border border-[var(--border-subtle)] rounded-lg p-3 text-xs">
                <div className="flex items-center gap-2.5">
                  <Folder className="w-4 h-4 text-[var(--accent)]" />
                  <div>
                    <p className="font-semibold text-[var(--ink-primary)]">{d.title}</p>
                    <p className="text-[11px] text-[var(--ink-muted)]">{d.folder} · {formatShortDate(d.createdAt)}</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={async () => {
                    await adminApiFetch(`/api/v1/documents/${d.id}`, { method: 'DELETE' });
                    setDocs((p) => p.filter((x) => x.id !== d.id));
                  }}
                  className="text-rose-500"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {showModal && (
        <div className="crm-backdrop-fade fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-start sm:items-center justify-center p-3 sm:p-4 overflow-y-auto no-print">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const r = await adminApiFetch<{ proposal: ProposalRecord }>('/api/v1/proposals', {
                method: 'POST',
                body: { ...form, deliverables: form.deliverables.split('\n').map((s) => s.trim()).filter(Boolean) },
              });
              setProposals((p) => [r.proposal, ...p]);
              setShowModal(false);
            }}
            className="crm-card crm-modal-enter max-w-lg w-full max-h-[88dvh] overflow-y-auto my-4 sm:my-auto p-5 sm:p-6 space-y-3"
          >
            <div className="flex justify-between items-center"><h3 className="text-lg font-bold">New Proposal</h3><button type="button" onClick={() => setShowModal(false)}><X className="w-5 h-5 text-[var(--ink-muted)]" /></button></div>
            <div className="min-w-0"><label className="crm-label">Proposal Title *</label><input required className="crm-input" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} /></div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
              <div className="min-w-0"><label className="crm-label">Amount</label><input type="number" className="crm-input" value={form.totalAmount} onChange={(e) => setForm({ ...form, totalAmount: Number(e.target.value) })} /></div>
              <div className="min-w-0"><label className="crm-label">Currency</label><select className="crm-input" value={form.currency} onChange={(e) => setForm({ ...form, currency: e.target.value as 'INR' | 'USD' })}><option value="INR">INR</option><option value="USD">USD</option></select></div>
              <div className="min-w-0"><label className="crm-label">Timeline</label><input className="crm-input" value={form.timeline} onChange={(e) => setForm({ ...form, timeline: e.target.value })} /></div>
            </div>
            <div className="min-w-0"><label className="crm-label">Scope</label><textarea rows={3} className="crm-input" value={form.scope} onChange={(e) => setForm({ ...form, scope: e.target.value })} /></div>
            <div className="min-w-0"><label className="crm-label">Deliverables (one per line)</label><textarea rows={3} className="crm-input" value={form.deliverables} onChange={(e) => setForm({ ...form, deliverables: e.target.value })} /></div>
            <div className="min-w-0"><label className="crm-label">Terms</label><input className="crm-input" value={form.terms} onChange={(e) => setForm({ ...form, terms: e.target.value })} /></div>
            <div className="flex justify-end gap-2 pt-2"><button type="button" onClick={() => setShowModal(false)} className="crm-btn-secondary">Cancel</button><button type="submit" className="crm-btn-primary">Create Draft</button></div>
          </form>
        </div>
      )}
    </div>
  );
};

// =============================================================================
// FINANCE & INVOICES (Invoices + Retainers + Expenses + Summary Strip)
// =============================================================================
export const InvoicesModule: React.FC = () => {
  const [financeTab, setFinanceTab] = useState<'invoices' | 'retainers' | 'expenses'>('invoices');
  const [invoices, setInvoices] = useState<InvoiceRecord[]>([]);
  const [retainers, setRetainers] = useState<RetainerRecord[]>([]);
  const [expenses, setExpenses] = useState<ExpenseRecord[]>([]);
  const [showModal, setShowModal] = useState(false);
  const [showRetainerModal, setShowRetainerModal] = useState(false);
  const [showExpenseModal, setShowExpenseModal] = useState(false);
  const [printInv, setPrintInv] = useState<InvoiceRecord | null>(null);
  const [currency, setCurrency] = useState<'INR' | 'USD'>('INR');
  const [taxRate, setTaxRate] = useState(18);
  const [dueDate, setDueDate] = useState('');
  const [items, setItems] = useState<InvoiceItemRecord[]>([{ description: '', quantity: 1, unitPrice: 0 }]);

  const [retainerForm, setRetainerForm] = useState({
    title: '',
    monthlyAmount: 0,
    currency: 'INR' as 'INR' | 'USD',
    billingCycle: 'monthly' as RetainerRecord['billingCycle'],
    status: 'active' as RetainerRecord['status'],
    includedHours: 20,
    usedHours: 0,
    renewalDate: '',
    notes: '',
  });

  const [expenseForm, setExpenseForm] = useState({
    title: '',
    category: 'Software',
    vendor: '',
    amount: 0,
    currency: 'INR' as 'INR' | 'USD',
    incurredAt: new Date().toISOString().slice(0, 10),
    status: 'recorded' as ExpenseRecord['status'],
    notes: '',
  });

  const load = async () => {
    const [invRes, retRes, expRes] = await Promise.all([
      adminApiFetch<{ invoices: InvoiceRecord[] }>('/api/v1/invoices'),
      adminApiFetch<{ retainers: RetainerRecord[] }>('/api/v1/retainers').catch(() => ({ retainers: [] })),
      adminApiFetch<{ expenses: ExpenseRecord[] }>('/api/v1/expenses').catch(() => ({ expenses: [] })),
    ]);
    setInvoices(invRes.invoices);
    setRetainers(retRes.retainers);
    setExpenses(expRes.expenses);
  };
  useEffect(() => { void load(); }, []);

  const previewSubtotal = items.reduce((s, it) => s + (Number(it.quantity) || 0) * (Number(it.unitPrice) || 0), 0);
  const previewTax = (previewSubtotal * taxRate) / 100;
  const previewTotal = previewSubtotal + previewTax;

  const isOverdue = (inv: InvoiceRecord) =>
    inv.paymentStatus !== 'paid' && inv.dueDate ? new Date(inv.dueDate).getTime() < Date.now() : false;

  const paidRevenue = invoices
    .filter((i) => i.paymentStatus === 'paid')
    .reduce((s, i) => s + (Number(i.total) || 0), 0);
  const pendingTotal = invoices
    .filter((i) => i.paymentStatus !== 'paid')
    .reduce((s, i) => s + (Number(i.total) || 0), 0);
  const overdueCount = invoices.filter(isOverdue).length;
  const activeRetainerMrr = retainers
    .filter((r) => r.status === 'active' || r.status === 'renewing')
    .reduce((s, r) => s + (Number(r.monthlyAmount) || 0), 0);
  const totalExpenses = expenses.reduce((s, e) => s + (Number(e.amount) || 0), 0);
  const netProfit = paidRevenue - totalExpenses;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const r = await adminApiFetch<{ invoice: InvoiceRecord }>('/api/v1/invoices', {
      method: 'POST',
      body: {
        currency,
        taxRate,
        dueDate: dueDate || null,
        items: items.map((i) => ({ description: i.description, quantity: Number(i.quantity), unitPrice: Number(i.unitPrice) })),
      },
    });
    setInvoices((p) => [r.invoice, ...p]);
    setShowModal(false);
    setItems([{ description: '', quantity: 1, unitPrice: 0 }]);
  };

  const submitRetainer = async (e: React.FormEvent) => {
    e.preventDefault();
    const r = await adminApiFetch<{ retainer: RetainerRecord }>('/api/v1/retainers', {
      method: 'POST',
      body: { ...retainerForm, renewalDate: retainerForm.renewalDate || null },
    });
    setRetainers((p) => [r.retainer, ...p]);
    setRetainerForm({ title: '', monthlyAmount: 0, currency: 'INR', billingCycle: 'monthly', status: 'active', includedHours: 20, usedHours: 0, renewalDate: '', notes: '' });
    setShowRetainerModal(false);
  };

  const submitExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    const r = await adminApiFetch<{ expense: ExpenseRecord }>('/api/v1/expenses', {
      method: 'POST',
      body: expenseForm,
    });
    setExpenses((p) => [r.expense, ...p]);
    setExpenseForm({ title: '', category: 'Software', vendor: '', amount: 0, currency: 'INR', incurredAt: new Date().toISOString().slice(0, 10), status: 'recorded', notes: '' });
    setShowExpenseModal(false);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap justify-between items-center gap-3 no-print">
        <div>
          <h2 className="text-2xl font-bold text-[var(--ink-primary)]">Finance & Invoices</h2>
          <p className="text-sm text-[var(--ink-muted)]">Invoices, recurring retainers, and expenses. Payments never mark paid without explicit owner verification.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {financeTab === 'invoices' && (
            <button type="button" onClick={() => setShowModal(true)} className="crm-btn-primary"><Plus className="w-3.5 h-3.5" /> New Invoice</button>
          )}
          {financeTab === 'retainers' && (
            <button type="button" onClick={() => setShowRetainerModal(true)} className="crm-btn-primary"><Plus className="w-3.5 h-3.5" /> New Retainer</button>
          )}
          {financeTab === 'expenses' && (
            <button type="button" onClick={() => setShowExpenseModal(true)} className="crm-btn-primary"><Plus className="w-3.5 h-3.5" /> Log Expense</button>
          )}
        </div>
      </div>

      {/* Finance Summary Strip */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-3 no-print">
        <div className="crm-card p-3.5">
          <p className="text-[10px] font-mono uppercase text-[var(--ink-muted)]">Paid Revenue</p>
          <p className="text-lg font-extrabold tabular-nums text-emerald-700 dark:text-emerald-400 mt-1">{formatMoney(paidRevenue, 'INR')}</p>
        </div>
        <div className="crm-card p-3.5">
          <p className="text-[10px] font-mono uppercase text-[var(--ink-muted)]">Pending / Overdue</p>
          <p className="text-lg font-extrabold tabular-nums text-amber-700 dark:text-amber-400 mt-1">{formatMoney(pendingTotal, 'INR')}</p>
          {overdueCount > 0 && <p className="text-[10px] font-mono text-rose-600 font-bold">{overdueCount} overdue</p>}
        </div>
        <div className="crm-card p-3.5">
          <p className="text-[10px] font-mono uppercase text-[var(--ink-muted)]">Active Retainer MRR</p>
          <p className="text-lg font-extrabold tabular-nums text-[var(--accent)] mt-1">{formatMoney(activeRetainerMrr, 'INR')}</p>
        </div>
        <div className="crm-card p-3.5">
          <p className="text-[10px] font-mono uppercase text-[var(--ink-muted)]">Expenses</p>
          <p className="text-lg font-extrabold tabular-nums text-[var(--ink-primary)] mt-1">{formatMoney(totalExpenses, 'INR')}</p>
        </div>
        <div className="crm-card p-3.5 col-span-2 md:col-span-1">
          <p className="text-[10px] font-mono uppercase text-[var(--ink-muted)]">Net Profit</p>
          <p className={`text-lg font-extrabold tabular-nums mt-1 ${netProfit >= 0 ? 'text-emerald-700 dark:text-emerald-400' : 'text-rose-600'}`}>{formatMoney(netProfit, 'INR')}</p>
        </div>
      </div>

      {/* Sub-tabs */}
      <div className="flex flex-wrap gap-2 no-print">
        <button type="button" onClick={() => setFinanceTab('invoices')} className={financeTab === 'invoices' ? 'crm-btn-primary crm-btn-sm' : 'crm-btn-secondary crm-btn-sm'}>
          Invoices ({invoices.length}){overdueCount > 0 ? ` · ${overdueCount} overdue` : ''}
        </button>
        <button type="button" onClick={() => setFinanceTab('retainers')} className={financeTab === 'retainers' ? 'crm-btn-primary crm-btn-sm' : 'crm-btn-secondary crm-btn-sm'}>
          Retainers ({retainers.length})
        </button>
        <button type="button" onClick={() => setFinanceTab('expenses')} className={financeTab === 'expenses' ? 'crm-btn-primary crm-btn-sm' : 'crm-btn-secondary crm-btn-sm'}>
          Expenses ({expenses.length})
        </button>
      </div>

      {printInv && (
        <div className="crm-card p-8 space-y-5 border-[var(--accent)]">
          <div className="flex justify-between items-start border-b border-[var(--border-subtle)] pb-4">
            <div>
              <p className="font-mono text-xs text-[var(--accent)]">{printInv.invoiceNumber}</p>
              <h3 className="text-2xl font-bold">Invoice — Abhinav Kumar</h3>
              <p className="text-xs text-[var(--ink-muted)]">Issued {formatShortDate(printInv.issueDate)} · Due {formatShortDate(printInv.dueDate)}</p>
            </div>
            <div className="flex gap-2 no-print">
              <button type="button" onClick={() => window.print()} className="crm-btn-primary text-xs"><Printer className="w-3.5 h-3.5" /> Print / PDF</button>
              <button type="button" onClick={() => setPrintInv(null)} className="crm-btn-secondary text-xs">Close</button>
            </div>
          </div>
          <table className="w-full text-xs">
            <thead><tr className="border-b"><th className="py-2 text-left">Item</th><th className="py-2 text-right">Qty</th><th className="py-2 text-right">Unit Price</th><th className="py-2 text-right">Amount</th></tr></thead>
            <tbody>
              {(printInv.items || []).map((it, idx) => (
                <tr key={idx} className="border-b border-[var(--border-subtle)]">
                  <td className="py-2">{it.description}</td>
                  <td className="py-2 text-right font-mono">{it.quantity}</td>
                  <td className="py-2 text-right font-mono">{formatMoney(it.unitPrice, printInv.currency)}</td>
                  <td className="py-2 text-right font-mono">{formatMoney(it.amount || Number(it.quantity) * Number(it.unitPrice), printInv.currency)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="text-right space-y-1 text-xs font-mono">
            <p>Subtotal: {formatMoney(printInv.subtotal, printInv.currency)}</p>
            <p>Tax ({printInv.taxRate}%): {formatMoney(printInv.taxAmount, printInv.currency)}</p>
            <p className="text-base font-bold">Total: {formatMoney(printInv.total, printInv.currency)}</p>
          </div>
        </div>
      )}

      {financeTab === 'invoices' && (
        <div className="crm-card overflow-x-auto no-print">
          {invoices.length === 0 ? (
            <p className="p-10 text-center text-sm text-[var(--ink-muted)]">No invoices created yet.</p>
          ) : (
            <table className="w-full text-left text-xs">
              <thead className="bg-[var(--bg-page)] border-b border-[var(--border-subtle)] text-[var(--ink-muted)]">
                <tr><th className="p-3">Invoice #</th><th className="p-3">Total</th><th className="p-3">Due</th><th className="p-3">Status</th><th className="p-3 text-right">Actions</th></tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {invoices.map((inv) => {
                  const overdue = isOverdue(inv);
                  return (
                    <tr key={inv.id}>
                      <td className="p-3 font-mono font-semibold">{inv.invoiceNumber}</td>
                      <td className="p-3 font-mono font-bold tabular-nums">{formatMoney(inv.total, inv.currency)}</td>
                      <td className={`p-3 font-mono ${overdue ? 'text-rose-600 font-bold' : 'text-[var(--ink-muted)]'}`}>
                        {formatShortDate(inv.dueDate)}{overdue ? ' · OVERDUE' : ''}
                      </td>
                      <td className={`p-3 font-mono uppercase text-[10px] font-semibold ${overdue ? 'text-rose-600' : statusColorClass(inv.paymentStatus)}`}>
                        {inv.paymentStatus.replace('_', ' ')}
                      </td>
                      <td className="p-3 text-right space-x-2 whitespace-nowrap">
                        <button type="button" onClick={() => setPrintInv(inv)} className="text-[var(--accent)] hover:underline">PDF</button>
                        {inv.paymentStatus !== 'paid' && (
                          <button
                            type="button"
                            onClick={async () => {
                              const r = await adminApiFetch<{ invoice: InvoiceRecord }>(`/api/v1/invoices/${inv.id}`, {
                                method: 'PATCH',
                                body: { paymentStatus: 'paid', verifiedByOwner: true },
                              });
                              setInvoices((prev) => prev.map((x) => (x.id === inv.id ? { ...x, ...r.invoice } : x)));
                            }}
                            className="text-emerald-600 hover:underline font-medium"
                          >
                            Mark Paid (Verified)
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      )}

      {financeTab === 'retainers' && (
        <div className="crm-card overflow-x-auto no-print">
          {retainers.length === 0 ? (
            <p className="p-10 text-center text-sm text-[var(--ink-muted)]">No recurring retainers yet. Click &ldquo;New Retainer&rdquo; to track monthly recurring revenue.</p>
          ) : (
            <table className="w-full text-left text-xs">
              <thead className="bg-[var(--bg-page)] border-b border-[var(--border-subtle)] text-[var(--ink-muted)]">
                <tr><th className="p-3">Retainer</th><th className="p-3">Amount</th><th className="p-3">Cycle</th><th className="p-3">Hours Used</th><th className="p-3">Renewal</th><th className="p-3">Status</th><th className="p-3 text-right">Actions</th></tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {retainers.map((r) => (
                  <tr key={r.id}>
                    <td className="p-3 font-semibold text-[var(--ink-primary)]">{r.title}</td>
                    <td className="p-3 font-mono font-bold tabular-nums">{formatMoney(r.monthlyAmount, r.currency)}</td>
                    <td className="p-3 capitalize">{r.billingCycle}</td>
                    <td className="p-3 font-mono">{r.usedHours}/{r.includedHours}h</td>
                    <td className="p-3 font-mono text-[var(--ink-muted)]">{formatShortDate(r.renewalDate)}</td>
                    <td className={`p-3 font-mono uppercase text-[10px] font-semibold ${statusColorClass(r.status)}`}>{r.status}</td>
                    <td className="p-3 text-right">
                      <button
                        type="button"
                        onClick={async () => {
                          await adminApiFetch(`/api/v1/retainers/${r.id}`, { method: 'DELETE' });
                          setRetainers((p) => p.filter((x) => x.id !== r.id));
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
          )}
        </div>
      )}

      {financeTab === 'expenses' && (
        <div className="crm-card overflow-x-auto no-print">
          {expenses.length === 0 ? (
            <p className="p-10 text-center text-sm text-[var(--ink-muted)]">No expenses logged yet.</p>
          ) : (
            <table className="w-full text-left text-xs">
              <thead className="bg-[var(--bg-page)] border-b border-[var(--border-subtle)] text-[var(--ink-muted)]">
                <tr><th className="p-3">Expense</th><th className="p-3">Category</th><th className="p-3">Vendor</th><th className="p-3">Amount</th><th className="p-3">Date</th><th className="p-3">Status</th><th className="p-3 text-right">Actions</th></tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {expenses.map((ex) => (
                  <tr key={ex.id}>
                    <td className="p-3 font-semibold text-[var(--ink-primary)]">{ex.title}</td>
                    <td className="p-3">{ex.category}</td>
                    <td className="p-3 text-[var(--ink-muted)]">{ex.vendor || '—'}</td>
                    <td className="p-3 font-mono font-bold tabular-nums">{formatMoney(ex.amount, ex.currency)}</td>
                    <td className="p-3 font-mono text-[var(--ink-muted)]">{formatShortDate(ex.incurredAt)}</td>
                    <td className={`p-3 font-mono uppercase text-[10px] font-semibold ${statusColorClass(ex.status)}`}>{ex.status}</td>
                    <td className="p-3 text-right">
                      <button
                        type="button"
                        onClick={async () => {
                          await adminApiFetch(`/api/v1/expenses/${ex.id}`, { method: 'DELETE' });
                          setExpenses((p) => p.filter((x) => x.id !== ex.id));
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
          )}
        </div>
      )}

      {showModal && (
        <div className="crm-backdrop-fade fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-start sm:items-center justify-center p-3 sm:p-4 overflow-y-auto no-print">
          <form onSubmit={submit} className="crm-card crm-modal-enter max-w-xl w-full max-h-[88dvh] overflow-y-auto my-4 sm:my-auto p-5 sm:p-6 space-y-4">
            <div className="flex justify-between items-center"><h3 className="text-lg font-bold">New Invoice</h3><button type="button" onClick={() => setShowModal(false)}><X className="w-5 h-5 text-[var(--ink-muted)]" /></button></div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
              <div className="min-w-0"><label className="crm-label">Currency</label><select className="crm-input" value={currency} onChange={(e) => setCurrency(e.target.value as 'INR' | 'USD')}><option value="INR">INR</option><option value="USD">USD</option></select></div>
              <div className="min-w-0"><label className="crm-label">Tax %</label><input type="number" min={0} max={100} className="crm-input" value={taxRate} onChange={(e) => setTaxRate(Number(e.target.value))} /></div>
              <div className="min-w-0"><label className="crm-label">Due Date</label><input type="date" className="crm-input" value={dueDate} onChange={(e) => setDueDate(e.target.value)} /></div>
            </div>
            <div className="space-y-2">
              <div className="grid grid-cols-12 gap-2 items-center">
                <label className="crm-label col-span-6 mb-0">Description</label>
                <label className="crm-label col-span-2 mb-0">Qty</label>
                <label className="crm-label col-span-3 mb-0">Unit Price</label>
                <span className="col-span-1" />
              </div>
              {items.map((it, i) => (
                <div key={i} className="grid grid-cols-12 gap-2 items-center">
                  <input required placeholder="Description" className="crm-input crm-input-sm col-span-6" value={it.description} onChange={(e) => setItems(items.map((x, j) => (j === i ? { ...x, description: e.target.value } : x)))} />
                  <input type="number" min={0} step="0.01" className="crm-input crm-input-sm col-span-2" value={it.quantity} onChange={(e) => setItems(items.map((x, j) => (j === i ? { ...x, quantity: e.target.value } : x)))} />
                  <input type="number" min={0} step="0.01" className="crm-input crm-input-sm col-span-3" value={it.unitPrice} onChange={(e) => setItems(items.map((x, j) => (j === i ? { ...x, unitPrice: e.target.value } : x)))} />
                  <button
                    type="button"
                    disabled={items.length <= 1}
                    onClick={() => setItems(items.filter((_, j) => j !== i))}
                    title="Remove line item"
                    className="col-span-1 h-[2.125rem] inline-flex items-center justify-center rounded-lg border border-[var(--border-subtle)] text-[var(--ink-muted)] hover:text-rose-500 disabled:opacity-30 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
              <button type="button" onClick={() => setItems([...items, { description: '', quantity: 1, unitPrice: 0 }])} className="text-xs font-medium text-[var(--accent)] hover:underline cursor-pointer">+ Add line item</button>
            </div>
            <div className="text-right font-mono text-xs border-t border-[var(--border-subtle)] pt-3">
              <p>Subtotal: {formatMoney(previewSubtotal, currency)} · Tax: {formatMoney(previewTax, currency)}</p>
              <p className="text-base font-bold mt-1">Total: {formatMoney(previewTotal, currency)}</p>
            </div>
            <div className="flex justify-end gap-2"><button type="button" onClick={() => setShowModal(false)} className="crm-btn-secondary">Cancel</button><button type="submit" className="crm-btn-primary">Create Draft Invoice</button></div>
          </form>
        </div>
      )}

      {showRetainerModal && (
        <div className="crm-backdrop-fade fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-start sm:items-center justify-center p-3 sm:p-4 overflow-y-auto no-print">
          <form onSubmit={submitRetainer} className="crm-card crm-modal-enter max-w-lg w-full max-h-[88dvh] overflow-y-auto my-4 sm:my-auto p-5 sm:p-6 space-y-3">
            <div className="flex justify-between items-center"><h3 className="text-lg font-bold">New Retainer</h3><button type="button" onClick={() => setShowRetainerModal(false)}><X className="w-5 h-5 text-[var(--ink-muted)]" /></button></div>
            <div className="min-w-0"><label className="crm-label">Retainer Title *</label><input required className="crm-input" value={retainerForm.title} onChange={(e) => setRetainerForm({ ...retainerForm, title: e.target.value })} /></div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 items-end">
              <div className="min-w-0"><label className="crm-label">Monthly Amount</label><input type="number" min={0} className="crm-input" value={retainerForm.monthlyAmount} onChange={(e) => setRetainerForm({ ...retainerForm, monthlyAmount: Number(e.target.value) })} /></div>
              <div className="min-w-0"><label className="crm-label">Currency</label><select className="crm-input" value={retainerForm.currency} onChange={(e) => setRetainerForm({ ...retainerForm, currency: e.target.value as 'INR' | 'USD' })}><option value="INR">INR</option><option value="USD">USD</option></select></div>
              <div className="min-w-0"><label className="crm-label">Billing Cycle</label><select className="crm-input" value={retainerForm.billingCycle} onChange={(e) => setRetainerForm({ ...retainerForm, billingCycle: e.target.value as RetainerRecord['billingCycle'] })}><option value="monthly">Monthly</option><option value="quarterly">Quarterly</option><option value="annual">Annual</option></select></div>
              <div className="min-w-0"><label className="crm-label">Renewal Date</label><input type="date" className="crm-input" value={retainerForm.renewalDate} onChange={(e) => setRetainerForm({ ...retainerForm, renewalDate: e.target.value })} /></div>
              <div className="min-w-0"><label className="crm-label">Included Hours</label><input type="number" min={0} className="crm-input" value={retainerForm.includedHours} onChange={(e) => setRetainerForm({ ...retainerForm, includedHours: Number(e.target.value) })} /></div>
              <div className="min-w-0"><label className="crm-label">Status</label><select className="crm-input" value={retainerForm.status} onChange={(e) => setRetainerForm({ ...retainerForm, status: e.target.value as RetainerRecord['status'] })}><option value="active">Active</option><option value="renewing">Renewing</option><option value="paused">Paused</option><option value="cancelled">Cancelled</option></select></div>
            </div>
            <div className="min-w-0"><label className="crm-label">Notes</label><textarea rows={2} className="crm-input" value={retainerForm.notes} onChange={(e) => setRetainerForm({ ...retainerForm, notes: e.target.value })} /></div>
            <div className="flex justify-end gap-2 pt-2"><button type="button" onClick={() => setShowRetainerModal(false)} className="crm-btn-secondary">Cancel</button><button type="submit" className="crm-btn-primary">Save Retainer</button></div>
          </form>
        </div>
      )}

      {showExpenseModal && (
        <div className="crm-backdrop-fade fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-start sm:items-center justify-center p-3 sm:p-4 overflow-y-auto no-print">
          <form onSubmit={submitExpense} className="crm-card crm-modal-enter max-w-lg w-full max-h-[88dvh] overflow-y-auto my-4 sm:my-auto p-5 sm:p-6 space-y-3">
            <div className="flex justify-between items-center"><h3 className="text-lg font-bold">Log Expense</h3><button type="button" onClick={() => setShowExpenseModal(false)}><X className="w-5 h-5 text-[var(--ink-muted)]" /></button></div>
            <div className="min-w-0"><label className="crm-label">Expense Title *</label><input required className="crm-input" value={expenseForm.title} onChange={(e) => setExpenseForm({ ...expenseForm, title: e.target.value })} /></div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 items-end">
              <div className="min-w-0"><label className="crm-label">Category</label><input className="crm-input" value={expenseForm.category} onChange={(e) => setExpenseForm({ ...expenseForm, category: e.target.value })} /></div>
              <div className="min-w-0"><label className="crm-label">Vendor</label><input className="crm-input" value={expenseForm.vendor} onChange={(e) => setExpenseForm({ ...expenseForm, vendor: e.target.value })} /></div>
              <div className="min-w-0"><label className="crm-label">Amount</label><input type="number" min={0} className="crm-input" value={expenseForm.amount} onChange={(e) => setExpenseForm({ ...expenseForm, amount: Number(e.target.value) })} /></div>
              <div className="min-w-0"><label className="crm-label">Date</label><input type="date" className="crm-input" value={expenseForm.incurredAt} onChange={(e) => setExpenseForm({ ...expenseForm, incurredAt: e.target.value })} /></div>
            </div>
            <div className="min-w-0"><label className="crm-label">Notes</label><textarea rows={2} className="crm-input" value={expenseForm.notes} onChange={(e) => setExpenseForm({ ...expenseForm, notes: e.target.value })} /></div>
            <div className="flex justify-end gap-2 pt-2"><button type="button" onClick={() => setShowExpenseModal(false)} className="crm-btn-secondary">Cancel</button><button type="submit" className="crm-btn-primary">Save Expense</button></div>
          </form>
        </div>
      )}
    </div>
  );
};

// =============================================================================
// TASKS, REMINDERS, COMMENTS & DISCOVERY CALLS
// =============================================================================
export const TasksMeetingsModule: React.FC = () => {
  const [tasks, setTasks] = useState<TaskRecord[]>([]);
  const [meetings, setMeetings] = useState<MeetingRecord[]>([]);
  const [team, setTeam] = useState<TeamDirectoryItem[]>([]);
  const [filter, setFilter] = useState<'all' | 'today' | 'upcoming' | 'overdue' | 'completed'>('all');
  const [meetingFilter, setMeetingFilter] = useState<'all' | 'discovery' | 'upcoming'>('all');
  const [taskTitle, setTaskTitle] = useState('');
  const [taskDue, setTaskDue] = useState('');
  const [taskPrio, setTaskPrio] = useState<'low' | 'medium' | 'high' | 'urgent'>('medium');
  const [taskAssigneeId, setTaskAssigneeId] = useState('');
  const [activeTask, setActiveTask] = useState<TaskRecord | null>(null);
  const [commentBody, setCommentBody] = useState('');
  const [meetForm, setMeetForm] = useState({ title: '', scheduledAt: '', durationMinutes: 30, meetingLink: '' });

  const load = async () => {
    const [t, m] = await Promise.all([
      adminApiFetch<{ tasks: TaskRecord[] }>('/api/v1/tasks'),
      adminApiFetch<{ meetings: MeetingRecord[] }>('/api/v1/meetings'),
    ]);
    setTasks(t.tasks);
    setMeetings(m.meetings);
  };
  useEffect(() => {
    void load();
    void adminApiFetch<{ members: TeamDirectoryItem[] }>('/api/v1/team-members/directory')
      .then((d) => setTeam(d.members || []))
      .catch(() => setTeam([]));
  }, []);

  const visibleTasks = useMemo(() => {
    const todayStr = new Date().toISOString().slice(0, 10);
    return tasks.filter((t) => {
      const dueStr = t.dueDate ? t.dueDate.slice(0, 10) : '';
      if (filter === 'completed') return t.status === 'completed';
      if (t.status === 'completed' && filter !== 'all') return false;
      if (filter === 'today') return dueStr === todayStr;
      if (filter === 'overdue') return Boolean(dueStr && dueStr < todayStr);
      if (filter === 'upcoming') return Boolean(dueStr && dueStr > todayStr);
      return true;
    });
  }, [tasks, filter]);

  const visibleMeetings = useMemo(() => {
    const now = Date.now();
    return meetings.filter((m) => {
      if (meetingFilter === 'discovery') return /discovery|intro|call/i.test(m.title);
      if (meetingFilter === 'upcoming') return new Date(m.scheduledAt).getTime() >= now;
      return true;
    });
  }, [meetings, meetingFilter]);

  const addComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeTask || !commentBody.trim()) return;
    const res = await adminApiFetch<{ task: TaskRecord }>(`/api/v1/tasks/${activeTask.id}/comments`, {
      method: 'POST',
      body: { body: commentBody.trim() },
    });
    setTasks((p) => p.map((x) => (x.id === activeTask.id ? res.task : x)));
    setActiveTask(res.task);
    setCommentBody('');
  };

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-2xl font-bold text-[var(--ink-primary)]">Tasks & Meetings</h2>
        <p className="text-sm text-[var(--ink-muted)]">Organize daily action items, team assignments, task comments, and discovery calls.</p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 space-y-4">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const member = team.find((m) => m.id === taskAssigneeId);
              const r = await adminApiFetch<{ task: TaskRecord }>('/api/v1/tasks', {
                method: 'POST',
                body: {
                  title: taskTitle,
                  dueDate: taskDue || null,
                  priority: taskPrio,
                  assignedToId: taskAssigneeId || null,
                  assignedToName: member?.fullName || '',
                },
              });
              setTasks((p) => [r.task, ...p]);
              setTaskTitle('');
              setTaskDue('');
              setTaskAssigneeId('');
            }}
            className="crm-card p-3.5 flex flex-wrap items-center gap-2"
          >
            <input required className="crm-input crm-input-sm flex-1 min-w-[160px]" placeholder="Add task or reminder..." value={taskTitle} onChange={(e) => setTaskTitle(e.target.value)} />
            <input type="date" className="crm-input crm-input-sm w-auto min-w-[134px]" value={taskDue} onChange={(e) => setTaskDue(e.target.value)} />
            <select className="crm-input crm-input-sm w-auto min-w-[100px]" value={taskPrio} onChange={(e) => setTaskPrio(e.target.value as typeof taskPrio)}><option value="low">Low</option><option value="medium">Medium</option><option value="high">High</option><option value="urgent">Urgent</option></select>
            <select className="crm-input crm-input-sm w-auto min-w-[124px]" value={taskAssigneeId} onChange={(e) => setTaskAssigneeId(e.target.value)}>
              <option value="">Unassigned</option>
              {team.map((m) => (
                <option key={m.id} value={m.id}>{m.fullName}</option>
              ))}
            </select>
            <button type="submit" className="crm-btn-primary crm-btn-sm shrink-0">Add</button>
          </form>

          <div className="flex flex-wrap gap-1.5">
            {(['all', 'today', 'upcoming', 'overdue', 'completed'] as const).map((f) => (
              <button key={f} type="button" onClick={() => setFilter(f)} className={`px-3 py-1 rounded-lg text-xs font-medium capitalize border ${filter === f ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]' : 'border-[var(--border-subtle)] text-[var(--ink-muted)]'}`}>
                {f}
              </button>
            ))}
          </div>

          <div className="crm-card divide-y divide-[var(--border-subtle)]">
            {visibleTasks.length === 0 ? <p className="p-8 text-center text-xs text-[var(--ink-muted)]">No tasks in this view.</p> : visibleTasks.map((t) => (
              <div key={t.id} className="p-3.5 flex items-center justify-between gap-3 text-xs">
                <div className="flex items-center gap-2.5 min-w-0">
                  <button
                    type="button"
                    onClick={async () => {
                      const next = t.status === 'completed' ? 'todo' : 'completed';
                      const r = await adminApiFetch<{ task: TaskRecord }>(`/api/v1/tasks/${t.id}`, { method: 'PATCH', body: { status: next } });
                      setTasks((p) => p.map((x) => (x.id === t.id ? r.task : x)));
                    }}
                    className={t.status === 'completed' ? 'text-emerald-600' : 'text-[var(--ink-muted)]'}
                  >
                    <CheckCircle2 className="w-4 h-4" />
                  </button>
                  <div className="min-w-0">
                    <p className={`font-medium truncate ${t.status === 'completed' ? 'line-through text-[var(--ink-muted)]' : 'text-[var(--ink-primary)]'}`}>{t.title}</p>
                    <p className="text-[11px] font-mono text-[var(--ink-muted)]">
                      {formatShortDate(t.dueDate)} · <span className={statusColorClass(t.priority)}>{t.priority}</span>
                      {t.assignedToName ? ` · ${t.assignedToName}` : ''}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => setActiveTask(t)}
                    className="inline-flex items-center gap-1 text-[var(--ink-muted)] hover:text-[var(--accent)]"
                    title="Task Comments"
                  >
                    <MessageSquare className="w-3.5 h-3.5" />
                    <span className="font-mono text-[10px]">{(t.comments || []).length}</span>
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      await adminApiFetch(`/api/v1/tasks/${t.id}`, { method: 'DELETE' });
                      setTasks((p) => p.filter((x) => x.id !== t.id));
                    }}
                    className="text-rose-500"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="lg:col-span-5 space-y-4">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const r = await adminApiFetch<{ meeting: MeetingRecord }>('/api/v1/meetings', { method: 'POST', body: meetForm });
              setMeetings((p) => [r.meeting, ...p]);
              setMeetForm({ title: '', scheduledAt: '', durationMinutes: 30, meetingLink: '' });
            }}
            className="crm-card p-4 space-y-3"
          >
            <h3 className="text-sm font-bold flex items-center gap-1.5"><Calendar className="w-4 h-4 text-[var(--accent)]" /> Schedule Meeting</h3>
            <div className="min-w-0">
              <label className="crm-label">Meeting Title *</label>
              <input required className="crm-input crm-input-sm" placeholder="e.g. Discovery call" value={meetForm.title} onChange={(e) => setMeetForm({ ...meetForm, title: e.target.value })} />
            </div>
            <div className="min-w-0">
              <label className="crm-label">Date & Time *</label>
              <input required type="datetime-local" className="crm-input crm-input-sm" value={meetForm.scheduledAt} onChange={(e) => setMeetForm({ ...meetForm, scheduledAt: e.target.value })} />
            </div>
            <div className="min-w-0">
              <label className="crm-label">Meeting Link (optional)</label>
              <input className="crm-input crm-input-sm" placeholder="Google Meet / Zoom link" value={meetForm.meetingLink} onChange={(e) => setMeetForm({ ...meetForm, meetingLink: e.target.value })} />
            </div>
            <button type="submit" className="crm-btn-primary crm-btn-sm w-full">Schedule</button>
          </form>

          <div className="crm-card p-4 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-bold">Meetings & Discovery Calls</h3>
              <div className="flex gap-1">
                {(['all', 'discovery', 'upcoming'] as const).map((mf) => (
                  <button
                    key={mf}
                    type="button"
                    onClick={() => setMeetingFilter(mf)}
                    className={`px-2 py-0.5 rounded text-[10px] font-semibold capitalize border cursor-pointer ${
                      meetingFilter === mf
                        ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                        : 'border-[var(--border-subtle)] text-[var(--ink-muted)]'
                    }`}
                  >
                    {mf === 'discovery' ? 'Discovery' : mf}
                  </button>
                ))}
              </div>
            </div>
            {visibleMeetings.length === 0 ? <p className="text-xs text-[var(--ink-muted)] py-4 text-center">No matching meetings.</p> : visibleMeetings.map((m) => (
              <div key={m.id} className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] p-3 text-xs">
                <p className="font-semibold text-[var(--ink-primary)]">{m.title}</p>
                <p className="font-mono text-[11px] text-[var(--ink-muted)]">{new Date(m.scheduledAt).toLocaleString()} · {m.durationMinutes}m</p>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Task Comments Drawer */}
      {activeTask && (
        <div className="fixed inset-0 z-40 bg-slate-900/35 flex justify-end">
          <div className="w-full max-w-md bg-[var(--bg-surface)] h-full border-l border-[var(--border-subtle)] p-5 flex flex-col gap-4">
            <div className="flex items-start justify-between border-b border-[var(--border-subtle)] pb-3">
              <div>
                <p className="font-mono text-[10px] uppercase text-[var(--accent)] font-bold">Task Comments</p>
                <h3 className="text-base font-bold text-[var(--ink-primary)]">{activeTask.title}</h3>
                <p className="text-[11px] text-[var(--ink-muted)]">{activeTask.assignedToName ? `Assigned to ${activeTask.assignedToName}` : 'Unassigned'}</p>
              </div>
              <button type="button" onClick={() => setActiveTask(null)}><X className="w-5 h-5" /></button>
            </div>
            <div className="flex-1 overflow-y-auto space-y-2.5">
              {(activeTask.comments || []).length === 0 ? (
                <p className="text-xs text-[var(--ink-muted)] py-8 text-center">No comments on this task yet.</p>
              ) : (
                (activeTask.comments || []).map((c) => (
                  <div key={c.id} className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] p-3 text-xs space-y-1">
                    <div className="flex justify-between text-[10px] font-mono text-[var(--ink-muted)]">
                      <span className="font-bold text-[var(--ink-primary)]">{c.author}</span>
                      <span>{formatShortDate(c.createdAt)}</span>
                    </div>
                    <p className="text-[var(--ink-secondary)] whitespace-pre-wrap">{c.body}</p>
                  </div>
                ))
              )}
            </div>
            <form onSubmit={addComment} className="flex gap-2 border-t border-[var(--border-subtle)] pt-3">
              <input
                required
                className="crm-input crm-input-sm flex-1"
                placeholder="Write a comment..."
                value={commentBody}
                onChange={(e) => setCommentBody(e.target.value)}
              />
              <button type="submit" className="crm-btn-primary crm-btn-sm shrink-0">Post</button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

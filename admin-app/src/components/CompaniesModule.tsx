import React, { useCallback, useEffect, useState } from 'react';
import { Building2, Download, ExternalLink, Plus, RefreshCw, Search, Trash2 } from 'lucide-react';
import { adminApiFetch, getApiBaseUrl } from '../api';
import { formatShortDate } from '../crmTypes';

interface CompanyRow {
  id: string;
  name: string;
  domain: string;
  industry: string;
  size: string;
  email: string;
  phone: string;
  website: string;
  status: string;
  notes: string;
  createdAt: string;
}

export const CompaniesModule: React.FC<{ onToast: (msg: string, type?: 'success' | 'error') => void }> = ({ onToast }) => {
  const [companies, setCompanies] = useState<CompanyRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({ name: '', domain: '', industry: '', size: '1-10', email: '', phone: '', website: '', notes: '' });

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({ page: String(page), limit: '25', ...(q.trim() ? { q: q.trim() } : {}) });
      const res = await adminApiFetch<{ companies: CompanyRow[]; total?: number; totalPages?: number }>(`/api/v1/companies?${qs.toString()}`);
      setCompanies(res.companies || []);
      setTotal(res.total ?? res.companies?.length ?? 0);
      setTotalPages(res.totalPages ?? 1);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to load companies', 'error');
    } finally {
      setLoading(false);
    }
  }, [page, q, onToast]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await adminApiFetch('/api/v1/companies', { method: 'POST', body: form });
      onToast('Company created.', 'success');
      setForm({ name: '', domain: '', industry: '', size: '1-10', email: '', phone: '', website: '', notes: '' });
      setShowForm(false);
      setPage(1);
      await load();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to create company', 'error');
    }
  };

  const handleDelete = async (id: string, name: string) => {
    try {
      await adminApiFetch(`/api/v1/companies/${id}`, { method: 'DELETE' });
      onToast(`Archived ${name}.`, 'success');
      await load();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to archive company', 'error');
    }
  };

  const safeHref = (url: string) => (/^https?:\/\//i.test(url) ? url : '');

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-[var(--ink-primary)] flex items-center gap-2">
            <Building2 className="w-5 h-5 text-[var(--accent)]" /> Companies ({total})
          </h2>
          <p className="text-xs text-[var(--ink-muted)]">Manage organization accounts linked to leads, contacts, clients, and deals.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <a href={`${getApiBaseUrl()}/api/v1/companies/export`} className="crm-btn-secondary text-xs py-1.5">
            <Download className="w-3.5 h-3.5" /> Export CSV
          </a>
          <button type="button" onClick={() => void load()} className="crm-btn-secondary text-xs py-1.5">
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} /> Refresh
          </button>
          <button type="button" onClick={() => setShowForm((v) => !v)} className="crm-btn-primary text-xs py-1.5">
            <Plus className="w-3.5 h-3.5" /> Add Company
          </button>
        </div>
      </div>

      <div className="relative max-w-md">
        <Search className="w-4 h-4 text-[var(--ink-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
        <input
          value={q}
          onChange={(e) => { setQ(e.target.value); setPage(1); }}
          placeholder="Search company name, domain, industry..."
          className="crm-input pl-9 text-xs"
        />
      </div>

      {showForm && (
        <form onSubmit={handleCreate} className="crm-card p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
          <input required placeholder="Company Name *" className="crm-input" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          <input placeholder="Domain (e.g. acme.com)" className="crm-input" value={form.domain} onChange={(e) => setForm({ ...form, domain: e.target.value })} />
          <input placeholder="Industry" className="crm-input" value={form.industry} onChange={(e) => setForm({ ...form, industry: e.target.value })} />
          <select className="crm-input" value={form.size} onChange={(e) => setForm({ ...form, size: e.target.value })}>
            <option value="1-10">1-10 employees</option>
            <option value="11-50">11-50 employees</option>
            <option value="51-200">51-200 employees</option>
            <option value="200+">200+ employees</option>
          </select>
          <input type="email" placeholder="Email" className="crm-input" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
          <input placeholder="Phone" className="crm-input" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
          <input type="url" placeholder="https://website.com" className="crm-input" value={form.website} onChange={(e) => setForm({ ...form, website: e.target.value })} />
          <input placeholder="Notes" className="crm-input" value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
          <div className="sm:col-span-2 lg:col-span-4 flex justify-end gap-2">
            <button type="button" onClick={() => setShowForm(false)} className="crm-btn-secondary text-xs">Cancel</button>
            <button type="submit" className="crm-btn-primary text-xs">Save Company</button>
          </div>
        </form>
      )}

      <div className="crm-card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="bg-[var(--bg-page)] text-[var(--ink-muted)] border-b border-[var(--border-subtle)]">
              <tr>
                <th className="px-4 py-3 font-semibold">Company</th>
                <th className="px-4 py-3 font-semibold">Industry / Size</th>
                <th className="px-4 py-3 font-semibold">Contact</th>
                <th className="px-4 py-3 font-semibold">Added</th>
                <th className="px-4 py-3 text-right font-semibold">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)]">
              {loading ? (
                <tr><td colSpan={5} className="px-4 py-8 text-center text-[var(--ink-muted)]">Loading companies...</td></tr>
              ) : companies.length === 0 ? (
                <tr><td colSpan={5} className="px-4 py-8 text-center text-[var(--ink-muted)]">No companies found yet. Add your first account above.</td></tr>
              ) : (
                companies.map((c) => (
                  <tr key={c.id} className="hover:bg-[var(--bg-page)]/60">
                    <td className="px-4 py-3">
                      <div className="font-semibold text-[var(--ink-primary)]">{c.name}</div>
                      <div className="text-[11px] text-[var(--ink-muted)] flex items-center gap-1.5">
                        {c.domain || '—'}
                        {safeHref(c.website) && (
                          <a href={safeHref(c.website)} target="_blank" rel="noopener noreferrer" className="text-[var(--accent)] inline-flex items-center">
                            <ExternalLink className="w-3 h-3" />
                          </a>
                        )}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-[var(--ink-secondary)]">{c.industry || '—'} · {c.size || '—'}</td>
                    <td className="px-4 py-3 text-[var(--ink-secondary)]">{c.email || '—'}{c.phone ? ` · ${c.phone}` : ''}</td>
                    <td className="px-4 py-3 font-mono text-[11px] text-[var(--ink-muted)]">{formatShortDate(c.createdAt)}</td>
                    <td className="px-4 py-3 text-right">
                      <button type="button" onClick={() => void handleDelete(c.id, c.name)} className="text-rose-600 hover:underline inline-flex items-center gap-1">
                        <Trash2 className="w-3.5 h-3.5" /> Archive
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        {totalPages > 1 && (
          <div className="flex items-center justify-between px-4 py-2.5 border-t border-[var(--border-subtle)] text-xs">
            <span className="text-[var(--ink-muted)]">Page {page} of {totalPages}</span>
            <div className="flex gap-2">
              <button type="button" disabled={page <= 1} onClick={() => setPage((p) => p - 1)} className="crm-btn-secondary py-1 text-xs disabled:opacity-40">Prev</button>
              <button type="button" disabled={page >= totalPages} onClick={() => setPage((p) => p + 1)} className="crm-btn-secondary py-1 text-xs disabled:opacity-40">Next</button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

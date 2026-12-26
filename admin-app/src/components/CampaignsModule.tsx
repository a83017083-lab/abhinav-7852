import React, { useEffect, useState } from 'react';
import { Plus, Trash2, TrendingUp, X } from 'lucide-react';
import { adminApiFetch } from '../api';
import {
  formatMoney,
  statusColorClass,
  type CampaignRecord,
} from '../crmTypes';

export const CampaignsModule: React.FC = () => {
  const [campaigns, setCampaigns] = useState<CampaignRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [form, setForm] = useState({
    name: '',
    channel: 'LinkedIn',
    status: 'active' as CampaignRecord['status'],
    currency: 'INR' as 'INR' | 'USD',
    budget: 0,
    spend: 0,
    leadsGenerated: 0,
    conversions: 0,
    revenueAttributed: 0,
    notes: '',
  });

  const load = async () => {
    setLoading(true);
    try {
      const res = await adminApiFetch<{ campaigns: CampaignRecord[] }>('/api/v1/campaigns');
      setCampaigns(res.campaigns);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load campaigns.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const totals = campaigns.reduce(
    (acc, c) => ({
      spend: acc.spend + (Number(c.spend) || 0),
      leads: acc.leads + (Number(c.leadsGenerated) || 0),
      revenue: acc.revenue + (Number(c.revenueAttributed) || 0),
    }),
    { spend: 0, leads: 0, revenue: 0 }
  );
  const totalRoi = totals.spend > 0 ? Math.round(((totals.revenue - totals.spend) / totals.spend) * 100) : 0;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      const res = await adminApiFetch<{ campaign: CampaignRecord }>('/api/v1/campaigns', {
        method: 'POST',
        body: form,
      });
      setCampaigns((prev) => [res.campaign, ...prev]);
      setShowModal(false);
      setForm({ name: '', channel: 'LinkedIn', status: 'active', currency: 'INR', budget: 0, spend: 0, leadsGenerated: 0, conversions: 0, revenueAttributed: 0, notes: '' });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create campaign.');
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-2xl font-bold text-[var(--ink-primary)]">Campaigns</h2>
          <p className="text-sm text-[var(--ink-muted)]">
            Track marketing and outreach campaigns across channels with budget, spend, leads, conversions, and ROI.
          </p>
        </div>
        <button type="button" onClick={() => setShowModal(true)} className="crm-btn-primary">
          <Plus className="w-3.5 h-3.5" /> New Campaign
        </button>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-300 bg-rose-50 dark:bg-rose-950/30 px-4 py-2.5 text-xs font-medium text-rose-800 dark:text-rose-300">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="crm-card p-4">
          <p className="crm-label">Total Campaigns</p>
          <p className="text-2xl font-extrabold tabular-nums text-[var(--ink-primary)] mt-1">{campaigns.length}</p>
        </div>
        <div className="crm-card p-4">
          <p className="crm-label">Total Spend</p>
          <p className="text-2xl font-extrabold tabular-nums text-[var(--ink-primary)] mt-1">{formatMoney(totals.spend, 'INR')}</p>
        </div>
        <div className="crm-card p-4">
          <p className="crm-label">Leads Generated</p>
          <p className="text-2xl font-extrabold tabular-nums text-[var(--ink-primary)] mt-1">{totals.leads}</p>
        </div>
        <div className="crm-card p-4">
          <p className="crm-label flex items-center gap-1"><TrendingUp className="w-3 h-3" /> Blended ROI</p>
          <p className={`text-2xl font-extrabold tabular-nums mt-1 ${totalRoi >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}`}>
            {totals.spend > 0 ? `${totalRoi}%` : '—'}
          </p>
        </div>
      </div>

      <div className="crm-card overflow-x-auto">
        {loading ? (
          <p className="p-8 text-center text-sm text-[var(--ink-muted)]">Loading campaigns...</p>
        ) : campaigns.length === 0 ? (
          <p className="p-10 text-center text-sm text-[var(--ink-muted)]">No campaigns tracked yet.</p>
        ) : (
          <table className="w-full text-left text-xs">
            <thead className="bg-[var(--bg-page)] border-b border-[var(--border-subtle)] text-[var(--ink-muted)]">
              <tr>
                <th className="p-3">Campaign</th>
                <th className="p-3">Channel</th>
                <th className="p-3">Status</th>
                <th className="p-3 text-right">Budget</th>
                <th className="p-3 text-right">Spend</th>
                <th className="p-3 text-right">Leads</th>
                <th className="p-3 text-right">Revenue</th>
                <th className="p-3 text-right">ROI</th>
                <th className="p-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)]">
              {campaigns.map((c) => {
                const spend = Number(c.spend) || 0;
                const rev = Number(c.revenueAttributed) || 0;
                const roi = spend > 0 ? Math.round(((rev - spend) / spend) * 100) : null;
                return (
                  <tr key={c.id}>
                    <td className="p-3 font-semibold text-[var(--ink-primary)]">{c.name}</td>
                    <td className="p-3 text-[var(--ink-secondary)]">{c.channel}</td>
                    <td className={`p-3 font-mono text-[10px] uppercase font-bold ${statusColorClass(c.status)}`}>{c.status}</td>
                    <td className="p-3 text-right font-mono tabular-nums">{formatMoney(c.budget, c.currency)}</td>
                    <td className="p-3 text-right font-mono tabular-nums">{formatMoney(c.spend, c.currency)}</td>
                    <td className="p-3 text-right font-mono tabular-nums">{c.leadsGenerated}</td>
                    <td className="p-3 text-right font-mono tabular-nums">{formatMoney(c.revenueAttributed, c.currency)}</td>
                    <td className={`p-3 text-right font-mono font-bold tabular-nums ${roi === null ? 'text-[var(--ink-muted)]' : roi >= 0 ? 'text-emerald-600' : 'text-rose-600'}`}>
                      {roi === null ? '—' : `${roi}%`}
                    </td>
                    <td className="p-3 text-right">
                      <button
                        type="button"
                        onClick={async () => {
                          await adminApiFetch(`/api/v1/campaigns/${c.id}`, { method: 'DELETE' });
                          setCampaigns((prev) => prev.filter((x) => x.id !== c.id));
                        }}
                        className="text-rose-500 hover:text-rose-700 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>

      {showModal && (
        <div className="crm-backdrop-fade fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-start sm:items-center justify-center p-3 sm:p-4 overflow-y-auto">
          <form onSubmit={submit} className="crm-card crm-modal-enter max-w-lg w-full max-h-[88dvh] overflow-y-auto my-4 sm:my-auto p-5 sm:p-6 space-y-3">
            <div className="flex justify-between items-center">
              <h3 className="text-lg font-bold">New Campaign</h3>
              <button type="button" onClick={() => setShowModal(false)}><X className="w-5 h-5" /></button>
            </div>
            <div className="min-w-0"><label className="crm-label">Campaign Name *</label><input required className="crm-input" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
              <div className="min-w-0"><label className="crm-label">Channel</label><input className="crm-input" value={form.channel} onChange={(e) => setForm({ ...form, channel: e.target.value })} /></div>
              <div className="min-w-0"><label className="crm-label">Status</label><select className="crm-input" value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value as CampaignRecord['status'] })}><option value="planning">Planning</option><option value="active">Active</option><option value="paused">Paused</option><option value="completed">Completed</option></select></div>
              <div className="min-w-0"><label className="crm-label">Budget</label><input type="number" min={0} className="crm-input" value={form.budget} onChange={(e) => setForm({ ...form, budget: Number(e.target.value) })} /></div>
              <div className="min-w-0"><label className="crm-label">Spend</label><input type="number" min={0} className="crm-input" value={form.spend} onChange={(e) => setForm({ ...form, spend: Number(e.target.value) })} /></div>
              <div className="min-w-0"><label className="crm-label">Leads Generated</label><input type="number" min={0} className="crm-input" value={form.leadsGenerated} onChange={(e) => setForm({ ...form, leadsGenerated: Number(e.target.value) })} /></div>
              <div className="min-w-0"><label className="crm-label">Conversions</label><input type="number" min={0} className="crm-input" value={form.conversions} onChange={(e) => setForm({ ...form, conversions: Number(e.target.value) })} /></div>
              <div className="min-w-0"><label className="crm-label">Attributed Revenue</label><input type="number" min={0} className="crm-input" value={form.revenueAttributed} onChange={(e) => setForm({ ...form, revenueAttributed: Number(e.target.value) })} /></div>
              <div className="min-w-0"><label className="crm-label">Currency</label><select className="crm-input" value={form.currency} onChange={(e) => setForm({ ...form, currency: e.target.value as 'INR' | 'USD' })}><option value="INR">INR</option><option value="USD">USD</option></select></div>
            </div>
            <div className="min-w-0"><label className="crm-label">Notes</label><textarea rows={2} className="crm-input" value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} /></div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setShowModal(false)} className="crm-btn-secondary">Cancel</button>
              <button type="submit" className="crm-btn-primary">Create Campaign</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};

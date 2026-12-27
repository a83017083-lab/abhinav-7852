import React, { useCallback, useEffect, useState } from 'react';
import { Plus, SlidersHorizontal, Trash2 } from 'lucide-react';
import { adminApiFetch } from '../api';

interface CustomFieldDef {
  id: string;
  entityType: string;
  fieldKey: string;
  label: string;
  fieldType: string;
  options: string[];
  required: boolean;
}

export const CustomFieldsModule: React.FC<{ onToast: (msg: string, type?: 'success' | 'error') => void }> = ({ onToast }) => {
  const [fields, setFields] = useState<CustomFieldDef[]>([]);
  const [entityFilter, setEntityFilter] = useState('all');
  const [loading, setLoading] = useState(true);
  const [form, setForm] = useState({ entityType: 'lead', label: '', fieldKey: '', fieldType: 'text', optionsText: '', required: false });

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const qs = entityFilter !== 'all' ? `?entityType=${encodeURIComponent(entityFilter)}` : '';
      const res = await adminApiFetch<{ definitions: CustomFieldDef[] }>(`/api/v1/custom-fields/definitions${qs}`);
      setFields(res.definitions || []);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to load custom fields', 'error');
    } finally {
      setLoading(false);
    }
  }, [entityFilter, onToast]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const key = (form.fieldKey || form.label).toLowerCase().replace(/[^a-z0-9_]+/g, '_').replace(/^_+|_+$/g, '');
      await adminApiFetch('/api/v1/custom-fields/definitions', {
        method: 'POST',
        body: {
          entityType: form.entityType,
          label: form.label.trim(),
          fieldKey: key,
          fieldType: form.fieldType,
          options: form.fieldType === 'select' ? form.optionsText.split(',').map((s) => s.trim()).filter(Boolean) : [],
          required: form.required,
        },
      });
      onToast('Custom field created.', 'success');
      setForm({ entityType: form.entityType, label: '', fieldKey: '', fieldType: 'text', optionsText: '', required: false });
      await load();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to create field', 'error');
    }
  };

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-xl font-bold text-[var(--ink-primary)] flex items-center gap-2">
          <SlidersHorizontal className="w-5 h-5 text-[var(--accent)]" /> Custom Fields Schema
        </h2>
        <p className="text-xs text-[var(--ink-muted)]">Extend Leads, Companies, Contacts, Clients, Deals, Projects, and Tasks with typed fields persisted in PostgreSQL.</p>
      </div>

      <form onSubmit={handleCreate} className="crm-card p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 text-xs items-end">
        <div>
          <label className="block font-medium mb-1">Entity</label>
          <select className="crm-input" value={form.entityType} onChange={(e) => setForm({ ...form, entityType: e.target.value })}>
            {['lead', 'company', 'contact', 'client', 'deal', 'project', 'task'].map((t) => <option key={t} value={t}>{t}</option>)}
          </select>
        </div>
        <div>
          <label className="block font-medium mb-1">Label *</label>
          <input required className="crm-input" placeholder="e.g. Referral Partner" value={form.label} onChange={(e) => setForm({ ...form, label: e.target.value })} />
        </div>
        <div>
          <label className="block font-medium mb-1">Key</label>
          <input className="crm-input font-mono" placeholder="auto_generated" value={form.fieldKey} onChange={(e) => setForm({ ...form, fieldKey: e.target.value })} />
        </div>
        <div>
          <label className="block font-medium mb-1">Type</label>
          <select className="crm-input" value={form.fieldType} onChange={(e) => setForm({ ...form, fieldType: e.target.value })}>
            {['text', 'number', 'date', 'boolean', 'select', 'url', 'email'].map((t) => <option key={t} value={t}>{t}</option>)}
          </select>
        </div>
        <div>
          <label className="block font-medium mb-1">{form.fieldType === 'select' ? 'Options (comma-sep)' : 'Required'}</label>
          {form.fieldType === 'select' ? (
            <input className="crm-input" placeholder="Option A, Option B" value={form.optionsText} onChange={(e) => setForm({ ...form, optionsText: e.target.value })} />
          ) : (
            <label className="flex items-center gap-2 py-2 cursor-pointer">
              <input type="checkbox" checked={form.required} onChange={(e) => setForm({ ...form, required: e.target.checked })} /> Required field
            </label>
          )}
        </div>
        <button type="submit" className="crm-btn-primary text-xs justify-center py-2">
          <Plus className="w-3.5 h-3.5" /> Add Field
        </button>
      </form>

      <div className="flex flex-wrap gap-1.5">
        {['all', 'lead', 'company', 'contact', 'client', 'deal', 'project', 'task'].map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => setEntityFilter(t)}
            className={`px-3 py-1 rounded-full text-xs border ${entityFilter === t ? 'bg-[var(--accent)] text-white border-[var(--accent)]' : 'border-[var(--border-subtle)] text-[var(--ink-secondary)]'}`}
          >
            {t}
          </button>
        ))}
      </div>

      <div className="crm-card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="bg-[var(--bg-page)] border-b border-[var(--border-subtle)] text-[var(--ink-muted)]">
              <tr>
                <th className="px-4 py-2.5">Entity</th>
                <th className="px-4 py-2.5">Label</th>
                <th className="px-4 py-2.5">Key</th>
                <th className="px-4 py-2.5">Type</th>
                <th className="px-4 py-2.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)]">
              {loading ? (
                <tr><td colSpan={5} className="px-4 py-6 text-center text-[var(--ink-muted)]">Loading custom fields...</td></tr>
              ) : fields.length === 0 ? (
                <tr><td colSpan={5} className="px-4 py-6 text-center text-[var(--ink-muted)]">No custom fields defined yet.</td></tr>
              ) : (
                fields.map((f) => (
                  <tr key={f.id}>
                    <td className="px-4 py-2.5 capitalize">{f.entityType}</td>
                    <td className="px-4 py-2.5 font-semibold">{f.label}{f.required ? ' *' : ''}</td>
                    <td className="px-4 py-2.5 font-mono text-[11px]">{f.fieldKey}</td>
                    <td className="px-4 py-2.5">{f.fieldType}{f.options?.length ? ` (${f.options.join(', ')})` : ''}</td>
                    <td className="px-4 py-2.5 text-right">
                      <button
                        type="button"
                        onClick={async () => {
                          try {
                            await adminApiFetch(`/api/v1/custom-fields/definitions/${f.id}`, { method: 'DELETE' });
                            onToast('Deleted custom field.', 'success');
                            await load();
                          } catch (err) {
                            onToast(err instanceof Error ? err.message : 'Failed to delete field', 'error');
                          }
                        }}
                        className="text-rose-600 hover:underline inline-flex items-center gap-1"
                      >
                        <Trash2 className="w-3.5 h-3.5" /> Delete
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

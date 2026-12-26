import React, { useEffect, useState } from 'react';
import { BookOpen, Trash2 } from 'lucide-react';
import { adminApiFetch } from '../api';
import {
  statusColorClass,
  type ContentDraftRecord,
  type KnowledgeBaseRecord,
} from '../crmTypes';

// =============================================================================
// CONTENT MANAGEMENT (Blog/Social Drafts — Owner Approval Required)
// =============================================================================
export const ContentManagementModule: React.FC = () => {
  const [drafts, setDrafts] = useState<ContentDraftRecord[]>([]);
  const [form, setForm] = useState({ title: '', channel: 'blog', summary: '', body: '' });

  useEffect(() => {
    void adminApiFetch<{ drafts: ContentDraftRecord[] }>('/api/v1/content-drafts').then((d) => setDrafts(d.drafts));
  }, []);

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-2xl font-bold text-[var(--ink-primary)]">Content Management</h2>
        <p className="text-sm text-[var(--ink-muted)]">Prepare blog articles, LinkedIn posts, and content calendar drafts. Everything stays in draft until you approve it.</p>
      </div>
      <div className="grid lg:grid-cols-12 gap-5">
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            const r = await adminApiFetch<{ draft: ContentDraftRecord }>('/api/v1/content-drafts', { method: 'POST', body: form });
            setDrafts((p) => [r.draft, ...p]);
            setForm({ title: '', channel: 'blog', summary: '', body: '' });
          }}
          className="lg:col-span-5 crm-card p-5 space-y-3 h-fit"
        >
          <h3 className="text-sm font-bold">New Content Draft</h3>
          <div className="min-w-0">
            <label className="crm-label">Headline / Title *</label>
            <input required className="crm-input crm-input-sm" placeholder="Headline / Title" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
          </div>
          <div className="min-w-0">
            <label className="crm-label">Channel</label>
            <select className="crm-input crm-input-sm" value={form.channel} onChange={(e) => setForm({ ...form, channel: e.target.value })}><option value="blog">Blog Article</option><option value="linkedin">LinkedIn Post</option><option value="x">X / Thread</option><option value="youtube">YouTube Script</option><option value="newsletter">Newsletter</option></select>
          </div>
          <div className="min-w-0">
            <label className="crm-label">Short Summary</label>
            <input className="crm-input crm-input-sm" placeholder="One-line takeaway" value={form.summary} onChange={(e) => setForm({ ...form, summary: e.target.value })} />
          </div>
          <div className="min-w-0">
            <label className="crm-label">Draft Content</label>
            <textarea rows={5} className="crm-input crm-input-sm" placeholder="Draft content..." value={form.body} onChange={(e) => setForm({ ...form, body: e.target.value })} />
          </div>
          <button type="submit" className="crm-btn-primary crm-btn-sm w-full">Save Draft</button>
        </form>
        <div className="lg:col-span-7 space-y-3">
          {drafts.length === 0 ? <div className="crm-card p-10 text-center text-xs text-[var(--ink-muted)]">No content drafts yet.</div> : drafts.map((d) => (
            <div key={d.id} className="crm-card p-4 space-y-2 text-xs">
              <div className="flex justify-between items-start gap-2">
                <div>
                  <span className="font-mono text-[10px] uppercase text-[var(--accent)] font-semibold">{d.channel}</span>
                  <h4 className="text-sm font-bold text-[var(--ink-primary)]">{d.title}</h4>
                </div>
                <span className={`font-mono text-[10px] uppercase font-semibold ${statusColorClass(d.status)}`}>{d.status}</span>
              </div>
              <p className="text-[var(--ink-secondary)] whitespace-pre-wrap">{d.body || d.summary}</p>
              <div className="flex gap-3 pt-2 border-t border-[var(--border-subtle)]">
                {d.status !== 'approved' && (
                  <button
                    type="button"
                    onClick={async () => {
                      const r = await adminApiFetch<{ draft: ContentDraftRecord }>(`/api/v1/content-drafts/${d.id}`, { method: 'PATCH', body: { status: 'approved' } });
                      setDrafts((p) => p.map((x) => (x.id === d.id ? r.draft : x)));
                    }}
                    className="text-emerald-600 font-semibold hover:underline"
                  >
                    Approve Draft
                  </button>
                )}
                <button
                  type="button"
                  onClick={async () => {
                    await adminApiFetch(`/api/v1/content-drafts/${d.id}`, { method: 'DELETE' });
                    setDrafts((p) => p.filter((x) => x.id !== d.id));
                  }}
                  className="text-rose-500 hover:underline"
                >
                  Delete
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

// =============================================================================
// KNOWLEDGE BASE (Context for Vectora AI OS)
// =============================================================================
export const KnowledgeBaseModule: React.FC = () => {
  const [entries, setEntries] = useState<KnowledgeBaseRecord[]>([]);
  const [form, setForm] = useState({ category: 'faq', title: '', content: '' });

  useEffect(() => {
    void adminApiFetch<{ entries: KnowledgeBaseRecord[] }>('/api/v1/knowledge-base').then((d) => setEntries(d.entries));
  }, []);

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-2xl font-bold text-[var(--ink-primary)]">Knowledge Base</h2>
        <p className="text-sm text-[var(--ink-muted)]">Store verified bio, skills, FAQs, services, and business policies used to ground Vectora AI OS.</p>
      </div>
      <div className="grid lg:grid-cols-12 gap-5">
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            const r = await adminApiFetch<{ entry: KnowledgeBaseRecord }>('/api/v1/knowledge-base', { method: 'POST', body: form });
            setEntries((p) => [r.entry, ...p]);
            setForm({ category: 'faq', title: '', content: '' });
          }}
          className="lg:col-span-4 crm-card p-5 space-y-3 h-fit"
        >
          <h3 className="text-sm font-bold flex items-center gap-1.5"><BookOpen className="w-4 h-4 text-[var(--accent)]" /> Add Entry</h3>
          <div className="min-w-0">
            <label className="crm-label">Category</label>
            <select className="crm-input crm-input-sm" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}><option value="bio">Bio</option><option value="skills">Skills</option><option value="services">Services</option><option value="projects">Projects</option><option value="faq">FAQ</option><option value="experience">Experience</option><option value="policy">Business Policy</option></select>
          </div>
          <div className="min-w-0">
            <label className="crm-label">Title *</label>
            <input required className="crm-input crm-input-sm" placeholder="e.g. Standard Pricing Policy" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
          </div>
          <div className="min-w-0">
            <label className="crm-label">Content *</label>
            <textarea required rows={5} className="crm-input crm-input-sm" placeholder="Grounded facts, pricing policies, or FAQs..." value={form.content} onChange={(e) => setForm({ ...form, content: e.target.value })} />
          </div>
          <button type="submit" className="crm-btn-primary crm-btn-sm w-full">Add Knowledge</button>
        </form>
        <div className="lg:col-span-8 space-y-3">
          {entries.length === 0 ? <div className="crm-card p-10 text-center text-xs text-[var(--ink-muted)]">No knowledge base entries yet.</div> : entries.map((k) => (
            <div key={k.id} className="crm-card p-4 space-y-1.5 text-xs">
              <div className="flex justify-between">
                <div>
                  <span className="font-mono text-[10px] uppercase text-[var(--accent)] font-semibold">{k.category}</span>
                  <h4 className="font-bold text-[var(--ink-primary)] text-sm">{k.title}</h4>
                </div>
                <button
                  type="button"
                  onClick={async () => {
                    await adminApiFetch(`/api/v1/knowledge-base/${k.id}`, { method: 'DELETE' });
                    setEntries((p) => p.filter((x) => x.id !== k.id));
                  }}
                  className="text-rose-500"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
              <p className="text-[var(--ink-secondary)] whitespace-pre-wrap">{k.content}</p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

import React, { useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  CalendarClock,
  ChevronDown,
  ChevronUp,
  Copy,
  Eye,
  EyeOff,
  Globe,
  GripVertical,
  History,
  Image as ImageIcon,
  Plus,
  RotateCcw,
  Search,
  Trash2,
} from 'lucide-react';
import { adminApiFetch, resolveBackendAssetUrl } from '../api';
import type {
  AuditLogEntry,
  ProjectCategory,
  ProjectItem,
  ProjectVersionEntry,
  PublishState,
  ServiceOffering,
  SiteContent,
  TestimonialItem,
} from '../types';

const inputCls =
  'crm-input rounded-xl bg-[var(--bg-page)] focus:border-[var(--accent-gold)]';
const labelCls =
  'crm-label font-mono text-[10px] tracking-[0.14em]';
const cardCls =
  'rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 sm:p-5';

function toDatetimeLocalValue(iso?: string): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function fromDatetimeLocalValue(val: string): string | undefined {
  if (!val) return undefined;
  const d = new Date(val);
  if (Number.isNaN(d.getTime())) return undefined;
  return d.toISOString();
}

function normalizeState(state?: PublishState): PublishState {
  if (state === 'draft' || state === 'scheduled') return state;
  return 'published';
}

// =============================================================================
// 1. PROFILE, HERO, CHAPTERS & SOCIAL LINKS EDITOR
// =============================================================================
export const ProfileAndHeroEditor: React.FC<{
  draft: SiteContent;
  onChange: (next: SiteContent) => void;
  onPickMedia: (onPicked: (url: string) => void) => void;
}> = ({ draft, onChange, onPickMedia }) => {
  const updateProfile = (patch: Partial<SiteContent['profile']>) =>
    onChange({ ...draft, profile: { ...draft.profile, ...patch } });

  const updateChapter = (
    key: 'about' | 'work' | 'now',
    patch: Partial<SiteContent['chapters']['about']>
  ) =>
    onChange({
      ...draft,
      chapters: {
        ...draft.chapters,
        [key]: { ...draft.chapters[key], ...patch },
      },
    });

  return (
    <div className="space-y-6">
      {/* Chapter Draft / Published / Scheduled Controls */}
      <div className={cardCls}>
        <div className="mb-4">
          <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-[var(--accent-gold)]">
            Chapter Publishing Controls
          </p>
          <h3 className="font-serif-editorial text-2xl text-[var(--ink-primary)]">
            Draft, Publish, or Schedule{' '}
            <span className="italic text-[var(--accent-gold)]">Chapters.</span>
          </h3>
          <p className="text-xs text-[var(--ink-muted)] mt-1">
            Control which portfolio chapters are live to visitors. Scheduled chapters automatically go live at the chosen date and time.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {(['about', 'work', 'now'] as const).map((key) => {
            const cfg = draft.chapters?.[key] ?? { publishState: 'published' as PublishState };
            const state = normalizeState(cfg.publishState);
            return (
              <div
                key={key}
                className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] p-3.5 space-y-2.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-serif-editorial text-xl capitalize text-[var(--ink-primary)]">
                    {key} Chapter
                  </span>
                  <PublishPill state={state} scheduledAt={cfg.scheduledPublishAt} />
                </div>

                <div>
                  <label className={labelCls}>Publish Status</label>
                  <select
                    value={state}
                    onChange={(e) => {
                      const nextState = e.target.value as PublishState;
                      updateChapter(key, {
                        publishState: nextState,
                        scheduledPublishAt:
                          nextState === 'scheduled'
                            ? cfg.scheduledPublishAt || new Date(Date.now() + 3600_000).toISOString()
                            : undefined,
                      });
                    }}
                    className={inputCls}
                  >
                    <option value="published">Published (Live)</option>
                    <option value="draft">Draft (Hidden)</option>
                    <option value="scheduled">Scheduled (Auto-Publish)</option>
                  </select>
                </div>

                {state === 'scheduled' && (
                  <div>
                    <label className={labelCls}>Go Live At</label>
                    <input
                      type="datetime-local"
                      value={toDatetimeLocalValue(cfg.scheduledPublishAt)}
                      onChange={(e) =>
                        updateChapter(key, {
                          scheduledPublishAt: fromDatetimeLocalValue(e.target.value),
                        })
                      }
                      className={inputCls}
                    />
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Hero & Identity */}
      <div className={cardCls}>
        <h3 className="font-serif-editorial text-2xl text-[var(--ink-primary)] mb-4">
          Hero Identity & <span className="italic text-[var(--accent-gold)]">Copy.</span>
        </h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-end">
          <div>
            <label className={labelCls}>Full Name</label>
            <input
              className={inputCls}
              value={draft.profile.name}
              onChange={(e) => updateProfile({ name: e.target.value })}
            />
          </div>
          <div>
            <label className={labelCls}>Navbar Brand Mark</label>
            <input
              className={inputCls}
              value={draft.profile.brandMark}
              onChange={(e) => updateProfile({ brandMark: e.target.value })}
            />
          </div>
          <div>
            <label className={labelCls}>Hero Title (Main Serif)</label>
            <input
              className={inputCls}
              value={draft.profile.heroTitle}
              onChange={(e) => updateProfile({ heroTitle: e.target.value })}
            />
          </div>
          <div>
            <label className={labelCls}>Hero Accent (Gold Italic)</label>
            <input
              className={inputCls}
              value={draft.profile.heroAccent}
              onChange={(e) => updateProfile({ heroAccent: e.target.value })}
            />
          </div>
          <div className="md:col-span-2">
            <label className={labelCls}>Hero Intro Paragraph</label>
            <textarea
              rows={3}
              className={inputCls}
              value={draft.profile.heroIntro}
              onChange={(e) => updateProfile({ heroIntro: e.target.value })}
            />
          </div>
          <div>
            <label className={labelCls}>Primary Contact Email</label>
            <input
              type="email"
              className={inputCls}
              value={draft.profile.email}
              onChange={(e) => updateProfile({ email: e.target.value })}
            />
          </div>
          <div>
            <label className={labelCls}>Hero Rotating Roles (comma-separated)</label>
            <input
              className={inputCls}
              value={draft.profile.heroRoles.join(', ')}
              onChange={(e) =>
                updateProfile({
                  heroRoles: e.target.value
                    .split(',')
                    .map((s) => s.trim())
                    .filter(Boolean),
                })
              }
            />
          </div>

          <div className="md:col-span-2">
            <label className={labelCls}>Portrait Image URL</label>
            <div className="flex flex-col sm:flex-row gap-2.5 items-stretch sm:items-center">
              {draft.profile.portraitUrl && (
                <img
                  src={resolveBackendAssetUrl(draft.profile.portraitUrl)}
                  alt="Portrait preview"
                  className="w-11 h-11 rounded-full object-cover border border-[var(--accent-gold)]/45 shrink-0"
                />
              )}
              <input
                className={`${inputCls} flex-1`}
                value={draft.profile.portraitUrl}
                onChange={(e) => updateProfile({ portraitUrl: e.target.value })}
              />
              <button
                type="button"
                onClick={() => onPickMedia((url) => updateProfile({ portraitUrl: url }))}
                className="h-[2.375rem] inline-flex items-center justify-center gap-1.5 rounded-xl border border-[var(--accent-gold)]/50 bg-[var(--accent-gold-bg)] px-3.5 text-xs font-medium text-[var(--accent-gold)] hover:opacity-90 shrink-0 cursor-pointer"
              >
                <ImageIcon className="w-3.5 h-3.5" /> Media Library
              </button>
            </div>
          </div>

          <div>
            <label className={labelCls}>Status Badge Prefix</label>
            <input
              className={inputCls}
              value={draft.profile.statusBadgePrefix}
              onChange={(e) => updateProfile({ statusBadgePrefix: e.target.value })}
            />
          </div>
          <div>
            <label className={labelCls}>Status Badge Text</label>
            <input
              className={inputCls}
              value={draft.profile.statusBadgeText}
              onChange={(e) => updateProfile({ statusBadgeText: e.target.value })}
            />
          </div>
          <div>
            <label className={labelCls}>Live Availability Chip (Hero, Services & Footer)</label>
            <input
              className={inputCls}
              placeholder="e.g. 2 slots open for January"
              value={draft.profile.availabilityText || draft.footer.availabilityText || ''}
              onChange={(e) => {
                onChange({
                  ...draft,
                  profile: { ...draft.profile, availabilityText: e.target.value },
                  footer: { ...draft.footer, availabilityText: e.target.value },
                });
              }}
            />
          </div>
          <div>
            <label className={labelCls}>Resume PDF URL</label>
            <input
              className={inputCls}
              placeholder="/assets/Abhinav-Kumar-Resume.pdf"
              value={draft.profile.resumeUrl || ''}
              onChange={(e) => updateProfile({ resumeUrl: e.target.value })}
            />
          </div>
          <div className="md:col-span-2">
            <label className={labelCls}>Call Booking Link (Calendly / Cal.com)</label>
            <input
              className={inputCls}
              placeholder="https://cal.com/your-handle/15min"
              value={draft.profile.bookingUrl || ''}
              onChange={(e) => updateProfile({ bookingUrl: e.target.value })}
            />
          </div>
        </div>
      </div>

      {/* Marquee & Social Links */}
      <div className={cardCls}>
        <h3 className="font-serif-editorial text-2xl text-[var(--ink-primary)] mb-4">
          Marquee Strips & <span className="italic text-[var(--accent-gold)]">Social Links.</span>
        </h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-5 items-end">
          <div>
            <label className={labelCls}>Top Marquee Items (comma-separated)</label>
            <input
              className={inputCls}
              value={draft.marquee.topItems.join(', ')}
              onChange={(e) =>
                onChange({
                  ...draft,
                  marquee: {
                    ...draft.marquee,
                    topItems: e.target.value.split(',').map((s) => s.trim()).filter(Boolean),
                  },
                })
              }
            />
          </div>
          <div>
            <label className={labelCls}>Bottom Marquee Items (comma-separated)</label>
            <input
              className={inputCls}
              value={draft.marquee.bottomItems.join(', ')}
              onChange={(e) =>
                onChange({
                  ...draft,
                  marquee: {
                    ...draft.marquee,
                    bottomItems: e.target.value.split(',').map((s) => s.trim()).filter(Boolean),
                  },
                })
              }
            />
          </div>
        </div>

        <div className="space-y-2.5">
          <div className="flex items-center justify-between">
            <label className={labelCls}>Profile Social Links</label>
            <button
              type="button"
              onClick={() =>
                updateProfile({
                  socialLinks: [
                    ...draft.profile.socialLinks,
                    { id: `soc-${Date.now()}`, label: 'New Link', handle: '@handle', url: 'https://' },
                  ],
                })
              }
              className="inline-flex items-center gap-1 rounded-full border border-[var(--border-subtle)] px-3 py-1 text-xs text-[var(--ink-primary)] hover:border-[var(--accent-gold)]"
            >
              <Plus className="w-3 h-3" /> Add Link
            </button>
          </div>
          {draft.profile.socialLinks.map((link, idx) => (
            <div key={link.id} className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center">
              <input
                className={`${inputCls} sm:col-span-3`}
                value={link.label}
                placeholder="Label"
                onChange={(e) => {
                  const next = [...draft.profile.socialLinks];
                  next[idx] = { ...link, label: e.target.value };
                  updateProfile({ socialLinks: next });
                }}
              />
              <input
                className={`${inputCls} sm:col-span-3`}
                value={link.handle}
                placeholder="Handle"
                onChange={(e) => {
                  const next = [...draft.profile.socialLinks];
                  next[idx] = { ...link, handle: e.target.value };
                  updateProfile({ socialLinks: next });
                }}
              />
              <input
                className={`${inputCls} sm:col-span-5`}
                value={link.url}
                placeholder="https://..."
                onChange={(e) => {
                  const next = [...draft.profile.socialLinks];
                  next[idx] = { ...link, url: e.target.value };
                  updateProfile({ socialLinks: next });
                }}
              />
              <button
                type="button"
                onClick={() =>
                  updateProfile({
                    socialLinks: draft.profile.socialLinks.filter((_, i) => i !== idx),
                  })
                }
                className="sm:col-span-1 h-[2.375rem] inline-flex items-center justify-center rounded-xl border border-rose-500/30 text-rose-400 hover:bg-rose-500/10 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

// =============================================================================
// 2. PROJECTS EDITOR (SEARCH, FILTER, SORT, DRAFT/SCHEDULE, MEDIA PICKER, VERSION HISTORY)
// =============================================================================
export const ProjectsEditor: React.FC<{
  token: string;
  draft: SiteContent;
  onChange: (next: SiteContent) => void;
  onServerContentReplaced: (nextContent: SiteContent, audit?: AuditLogEntry) => void;
  onPickMedia: (onPicked: (url: string) => void) => void;
  onOpenPreview: () => void;
}> = ({ token, draft, onChange, onServerContentReplaced, onPickMedia, onOpenPreview }) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | PublishState>('all');
  const [sortBy, setSortBy] = useState<'order' | 'updatedDesc' | 'updatedAsc' | 'nameAsc'>('order');
  const [expandedId, setExpandedId] = useState<string | null>(draft.projects[0]?.id ?? null);

  // Version history state
  const [historyProjectId, setHistoryProjectId] = useState<string | null>(null);
  const [versions, setVersions] = useState<ProjectVersionEntry[]>([]);
  const [loadingVersions, setLoadingVersions] = useState(false);
  const [restoringVersionId, setRestoringVersionId] = useState<string | null>(null);
  const [historyMessage, setHistoryMessage] = useState<string | null>(null);

  const filteredProjects = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = draft.projects
      .map((project, originalIndex) => ({ project, originalIndex }))
      .filter(({ project }) => {
        const st = normalizeState(project.publishState);
        if (statusFilter !== 'all' && st !== statusFilter) return false;
        if (!q) return true;
        return (
          project.title.toLowerCase().includes(q) ||
          project.shortDescription.toLowerCase().includes(q) ||
          project.category.toLowerCase().includes(q) ||
          project.technologies.some((t) => t.toLowerCase().includes(q))
        );
      });

    if (sortBy === 'updatedDesc') {
      list.sort((a, b) => Date.parse(b.project.updatedAt || '0') - Date.parse(a.project.updatedAt || '0'));
    } else if (sortBy === 'updatedAsc') {
      list.sort((a, b) => Date.parse(a.project.updatedAt || '0') - Date.parse(b.project.updatedAt || '0'));
    } else if (sortBy === 'nameAsc') {
      list.sort((a, b) => a.project.title.localeCompare(b.project.title));
    }
    return list;
  }, [draft.projects, searchQuery, statusFilter, sortBy]);

  const updateProjectById = (id: string, patch: Partial<ProjectItem>) => {
    const nowIso = new Date().toISOString();
    onChange({
      ...draft,
      projects: draft.projects.map((p) => (p.id === id ? { ...p, ...patch, updatedAt: nowIso } : p)),
    });
  };

  const [draggedProjIdx, setDraggedProjIdx] = useState<number | null>(null);

  const moveProject = (originalIdx: number, delta: -1 | 1) => {
    const target = originalIdx + delta;
    if (target < 0 || target >= draft.projects.length) return;
    const next = [...draft.projects];
    const [moved] = next.splice(originalIdx, 1);
    next.splice(target, 0, moved);
    onChange({ ...draft, projects: next });
  };

  const reorderProjectTo = (fromIdx: number, toIdx: number) => {
    if (fromIdx === toIdx || fromIdx < 0 || toIdx < 0) return;
    const next = [...draft.projects];
    const [moved] = next.splice(fromIdx, 1);
    next.splice(toIdx, 0, moved);
    onChange({ ...draft, projects: next });
  };

  const duplicateProject = (originalIdx: number) => {
    const source = draft.projects[originalIdx];
    if (!source) return;
    const copyId = `${source.id}-copy-${Date.now().toString(36)}`;
    const copy: ProjectItem = {
      ...JSON.parse(JSON.stringify(source)),
      id: copyId,
      slug: `${source.slug || source.id}-copy`,
      number: String(draft.projects.length + 1).padStart(2, '0'),
      title: `${source.title} (Copy)`,
      publishState: 'draft',
      scheduledPublishAt: undefined,
      updatedAt: new Date().toISOString(),
    };
    const next = [...draft.projects];
    next.splice(originalIdx + 1, 0, copy);
    onChange({ ...draft, projects: next });
    setExpandedId(copyId);
  };

  const addNewProject = () => {
    const id = `project-${Date.now()}`;
    const nextNum = String(draft.projects.length + 1).padStart(2, '0');
    const newItem: ProjectItem = {
      id,
      number: nextNum,
      title: 'Untitled Draft Project',
      category: 'AI Agents',
      categoryDisplay: 'AI Agent',
      status: 'Ongoing Lab',
      publishState: 'draft',
      updatedAt: new Date().toISOString(),
      shortDescription: 'Short editorial summary of what this system builds and solves.',
      fullDescription: 'Detailed technical overview of this build, architecture, and real-world impact.',
      previewCaption: 'System preview',
      isPreviewPlaceholder: false,
      isIllustrativeArchitecture: true,
      problemStatement: 'Describe the manual bottleneck or workflow problem.',
      solutionOverview: 'Explain how the system solves it cleanly.',
      features: ['Automated pipeline', 'Real-time monitoring'],
      technologies: ['TypeScript', 'Node.js'],
      integrations: ['REST API'],
      architectureNodes: [
        { id: 'n1', label: 'Trigger', role: 'Input', detail: 'Incoming event or user action' },
        { id: 'n2', label: 'AI Engine', role: 'Decision', detail: 'Reasoning and routing step' },
        { id: 'n3', label: 'Action', role: 'Output', detail: 'Automated execution' },
      ],
      workflowSteps: [
        { step: '01', title: 'Capture', detail: 'Ingest request payload cleanly.' },
        { step: '02', title: 'Execute', detail: 'Run workflow and persist results.' },
      ],
      dataFlow: [{ stage: 'Ingest', payload: 'JSON event', destination: 'Core workflow' }],
      testingAndErrorHandling: 'Retry handling with clear fallback states.',
      deploymentInfo: 'Cloud hosted',
    };
    onChange({ ...draft, projects: [newItem, ...draft.projects] });
    setExpandedId(id);
    setStatusFilter('all');
    setSearchQuery('');
  };

  const openVersionHistory = async (projectId: string) => {
    if (historyProjectId === projectId) {
      setHistoryProjectId(null);
      return;
    }
    setHistoryProjectId(projectId);
    setLoadingVersions(true);
    setHistoryMessage(null);
    try {
      const data = await adminApiFetch<{ versions: ProjectVersionEntry[] }>(
        `/api/admin/projects/${projectId}/versions`,
        { token }
      );
      setVersions(data.versions || []);
    } catch (err) {
      setHistoryMessage(err instanceof Error ? err.message : 'Failed to load version history.');
      setVersions([]);
    } finally {
      setLoadingVersions(false);
    }
  };

  const handleRestoreVersion = async (projectId: string, versionId: string) => {
    setRestoringVersionId(versionId);
    setHistoryMessage(null);
    try {
      const data = await adminApiFetch<{
        content: SiteContent;
        versions: ProjectVersionEntry[];
        auditEntry: AuditLogEntry;
      }>(`/api/admin/projects/${projectId}/versions/${versionId}/restore`, {
        method: 'POST',
        token,
      });
      setVersions(data.versions || []);
      onServerContentReplaced(data.content, data.auditEntry);
      setHistoryMessage('Restored earlier version and backed up the previous state automatically.');
    } catch (err) {
      setHistoryMessage(err instanceof Error ? err.message : 'Could not restore version.');
    } finally {
      setRestoringVersionId(null);
    }
  };

  const counts = useMemo(() => {
    let published = 0;
    let draftCount = 0;
    let scheduled = 0;
    for (const p of draft.projects) {
      const st = normalizeState(p.publishState);
      if (st === 'published') published += 1;
      else if (st === 'draft') draftCount += 1;
      else scheduled += 1;
    }
    return { published, draftCount, scheduled };
  }, [draft.projects]);

  return (
    <div className="space-y-5">
      {/* Search, Filter & Sort Toolbar */}
      <div className={cardCls}>
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div>
            <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-[var(--accent-gold)]">
              {counts.published} Published · {counts.draftCount} Drafts · {counts.scheduled} Scheduled
            </p>
            <h3 className="font-serif-editorial text-2xl sm:text-3xl text-[var(--ink-primary)]">
              Projects, Drafts & <span className="italic text-[var(--accent-gold)]">Versions.</span>
            </h3>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onOpenPreview}
              className="inline-flex items-center gap-1.5 rounded-full border border-[var(--accent-gold)]/50 bg-[var(--accent-gold-bg)] px-4 py-2 text-xs font-medium text-[var(--accent-gold)] hover:opacity-90"
            >
              <Eye className="w-3.5 h-3.5" /> Preview as Visitor
            </button>
            <button
              type="button"
              onClick={addNewProject}
              className="inline-flex items-center gap-1.5 rounded-full bg-[var(--accent-gold)] text-[#141418] px-4 py-2 text-xs font-semibold hover:opacity-90"
            >
              <Plus className="w-3.5 h-3.5" /> New Draft Project
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-center">
          <div className="md:col-span-6 relative">
            <Search className="w-4 h-4 text-[var(--ink-muted)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search projects by name, category, or stack..."
              className={`${inputCls} pl-10`}
            />
          </div>

          <div className="md:col-span-3">
            <select
              aria-label="Filter by publish status"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as 'all' | PublishState)}
              className={inputCls}
            >
              <option value="all">All Statuses ({draft.projects.length})</option>
              <option value="published">Published ({counts.published})</option>
              <option value="draft">Draft ({counts.draftCount})</option>
              <option value="scheduled">Scheduled ({counts.scheduled})</option>
            </select>
          </div>

          <div className="md:col-span-3">
            <select
              aria-label="Sort projects"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
              className={inputCls}
            >
              <option value="order">Sort: Deck Order</option>
              <option value="updatedDesc">Sort: Date Edited (Newest)</option>
              <option value="updatedAsc">Sort: Date Edited (Oldest)</option>
              <option value="nameAsc">Sort: Name (A–Z)</option>
            </select>
          </div>
        </div>
      </div>

      {/* Project List */}
      {filteredProjects.length === 0 ? (
        <div className={`${cardCls} text-center py-10`}>
          <p className="text-sm text-[var(--ink-muted)]">No projects match your current search or filter.</p>
        </div>
      ) : (
        <div className="space-y-3">
          {filteredProjects.map(({ project, originalIndex }) => {
            const pState = normalizeState(project.publishState);
            const isOpen = expandedId === project.id;
            const isHistoryOpen = historyProjectId === project.id;

            return (
              <div
                key={project.id}
                draggable={sortBy === 'order'}
                onDragStart={() => setDraggedProjIdx(originalIndex)}
                onDragOver={(e) => {
                  if (sortBy === 'order') e.preventDefault();
                }}
                onDrop={() => {
                  if (sortBy === 'order' && draggedProjIdx !== null) {
                    reorderProjectTo(draggedProjIdx, originalIndex);
                  }
                  setDraggedProjIdx(null);
                }}
                onDragEnd={() => setDraggedProjIdx(null)}
                className={`${cardCls} ${draggedProjIdx === originalIndex ? 'opacity-60 border-[var(--accent-gold)]' : ''}`}
              >
                {/* Summary Row */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <button
                    type="button"
                    onClick={() => setExpandedId(isOpen ? null : project.id)}
                    className="flex items-start sm:items-center gap-2.5 text-left min-w-0 flex-1"
                  >
                    {sortBy === 'order' && (
                      <span
                        title="Drag to reorder"
                        className="mt-0.5 sm:mt-0 cursor-grab text-[var(--ink-muted)] hover:text-[var(--accent-gold)]"
                      >
                        <GripVertical className="w-4 h-4" />
                      </span>
                    )}
                    <span className="mt-0.5 sm:mt-0 text-[var(--ink-muted)]">
                      {isOpen ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                    </span>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-[11px] text-[var(--accent-gold)]">
                          {project.number}
                        </span>
                        <span className="font-serif-editorial text-xl text-[var(--ink-primary)] truncate">
                          {project.title}
                        </span>
                        <PublishPill state={pState} scheduledAt={project.scheduledPublishAt} />
                        <span className="font-mono text-[10px] text-[var(--ink-muted)]">
                          {project.category}
                        </span>
                      </div>
                      <p className="text-xs text-[var(--ink-muted)] truncate mt-0.5">
                        {project.updatedAt
                          ? `Edited ${new Date(project.updatedAt).toLocaleString()}`
                          : 'Baseline build'}
                      </p>
                    </div>
                  </button>

                  <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                    {/* Quick Publish / Unpublish toggle */}
                    <button
                      type="button"
                      onClick={() =>
                        updateProjectById(project.id, {
                          publishState: pState === 'published' ? 'draft' : 'published',
                          scheduledPublishAt: undefined,
                        })
                      }
                      className={`inline-flex items-center gap-1 rounded-full border px-3 py-1 text-[11px] font-mono ${
                        pState === 'published'
                          ? 'border-[var(--border-subtle)] text-[var(--ink-muted)] hover:text-[var(--ink-primary)]'
                          : 'border-emerald-500/40 bg-emerald-500/10 text-emerald-400'
                      }`}
                    >
                      {pState === 'published' ? (
                        <>
                          <EyeOff className="w-3 h-3" /> Unpublish
                        </>
                      ) : (
                        <>
                          <Globe className="w-3 h-3" /> Publish
                        </>
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() => void openVersionHistory(project.id)}
                      className={`inline-flex items-center gap-1 rounded-full border px-3 py-1 text-[11px] font-mono ${
                        isHistoryOpen
                          ? 'border-[var(--accent-gold)] bg-[var(--accent-gold-bg)] text-[var(--accent-gold)]'
                          : 'border-[var(--border-subtle)] text-[var(--ink-muted)] hover:text-[var(--ink-primary)]'
                      }`}
                    >
                      <History className="w-3 h-3" /> History
                    </button>

                    {sortBy === 'order' && (
                      <>
                        <button
                          type="button"
                          onClick={() => moveProject(originalIndex, -1)}
                          disabled={originalIndex === 0}
                          className="p-1.5 rounded-lg border border-[var(--border-subtle)] text-[var(--ink-muted)] hover:text-[var(--ink-primary)] disabled:opacity-30"
                          title="Move up"
                        >
                          <ArrowUp className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => moveProject(originalIndex, 1)}
                          disabled={originalIndex === draft.projects.length - 1}
                          className="p-1.5 rounded-lg border border-[var(--border-subtle)] text-[var(--ink-muted)] hover:text-[var(--ink-primary)] disabled:opacity-30"
                          title="Move down"
                        >
                          <ArrowDown className="w-3.5 h-3.5" />
                        </button>
                      </>
                    )}

                    <button
                      type="button"
                      onClick={() => duplicateProject(originalIndex)}
                      className="p-1.5 rounded-lg border border-[var(--border-subtle)] text-[var(--ink-muted)] hover:text-[var(--accent-gold)] hover:border-[var(--accent-gold)]"
                      title="Duplicate project"
                    >
                      <Copy className="w-3.5 h-3.5" />
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        onChange({
                          ...draft,
                          projects: draft.projects.filter((p) => p.id !== project.id),
                        })
                      }
                      className="p-1.5 rounded-lg border border-rose-500/30 text-rose-400 hover:bg-rose-500/10"
                      title="Delete project"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {/* Version History Drawer */}
                {isHistoryOpen && (
                  <div className="mt-4 pt-4 border-t border-[var(--border-subtle)] rounded-xl bg-[var(--bg-page)] p-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-[var(--accent-gold)]">
                        Version History — {project.title}
                      </p>
                      <span className="font-mono text-[10px] text-[var(--ink-muted)]">
                        Snapshots created automatically on every saved edit
                      </span>
                    </div>

                    {historyMessage && (
                      <div className="rounded-lg border border-emerald-500/35 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-400">
                        {historyMessage}
                      </div>
                    )}

                    {loadingVersions ? (
                      <p className="text-xs text-[var(--ink-muted)]">Loading snapshots...</p>
                    ) : versions.length === 0 ? (
                      <p className="text-xs text-[var(--ink-muted)]">
                        No earlier versions yet. Edit and save this project to automatically record its version history.
                      </p>
                    ) : (
                      <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
                        {versions.map((ver) => (
                          <div
                            key={ver.versionId}
                            className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                          >
                            <div className="min-w-0">
                              <p className="text-xs font-medium text-[var(--ink-primary)] truncate">
                                Snapshot: "{ver.snapshot.title}" ({ver.snapshot.publishState || 'published'})
                              </p>
                              <p className="font-mono text-[10px] text-[var(--ink-muted)] mt-0.5">
                                {new Date(ver.savedAt).toLocaleString()} · by {ver.actor} · changed:{' '}
                                {ver.changedFields.join(', ')}
                              </p>
                            </div>
                            <button
                              type="button"
                              disabled={restoringVersionId === ver.versionId}
                              onClick={() => void handleRestoreVersion(project.id, ver.versionId)}
                              className="inline-flex items-center gap-1.5 rounded-full border border-[var(--accent-gold)]/50 bg-[var(--accent-gold-bg)] px-3 py-1.5 text-[11px] font-medium text-[var(--accent-gold)] hover:opacity-90 shrink-0"
                            >
                              <RotateCcw className="w-3 h-3" />
                              {restoringVersionId === ver.versionId ? 'Restoring...' : 'Restore'}
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {/* Full Editor Fields */}
                {isOpen && (
                  <div className="mt-4 pt-4 border-t border-[var(--border-subtle)] grid grid-cols-1 md:grid-cols-2 gap-4 items-end">
                    <div>
                      <label className={labelCls}>Project Title</label>
                      <input
                        className={inputCls}
                        value={project.title}
                        onChange={(e) => updateProjectById(project.id, { title: e.target.value })}
                      />
                    </div>
                    <div>
                      <label className={labelCls}>Category</label>
                      <select
                        className={inputCls}
                        value={project.category}
                        onChange={(e) =>
                          updateProjectById(project.id, {
                            category: e.target.value as ProjectCategory,
                            categoryDisplay: e.target.value,
                          })
                        }
                      >
                        <option value="Web Application">Web Application</option>
                        <option value="AI Agents">AI Agents</option>
                        <option value="Automation">Automation</option>
                        <option value="Experiments">Experiments</option>
                      </select>
                    </div>

                    {/* Publish State & Scheduled Publish Date */}
                    <div>
                      <label className={labelCls}>Publication State</label>
                      <select
                        className={inputCls}
                        value={pState}
                        onChange={(e) => {
                          const nextState = e.target.value as PublishState;
                          updateProjectById(project.id, {
                            publishState: nextState,
                            scheduledPublishAt:
                              nextState === 'scheduled'
                                ? project.scheduledPublishAt ||
                                  new Date(Date.now() + 3600_000).toISOString()
                                : undefined,
                          });
                        }}
                      >
                        <option value="published">Published (Live on public site)</option>
                        <option value="draft">Draft (Admin only)</option>
                        <option value="scheduled">Scheduled (Auto-publish on date)</option>
                      </select>
                    </div>

                    {pState === 'scheduled' ? (
                      <div>
                        <label className={labelCls}>Scheduled Publish Date & Time</label>
                        <input
                          type="datetime-local"
                          className={inputCls}
                          value={toDatetimeLocalValue(project.scheduledPublishAt)}
                          onChange={(e) =>
                            updateProjectById(project.id, {
                              scheduledPublishAt: fromDatetimeLocalValue(e.target.value),
                            })
                          }
                        />
                      </div>
                    ) : (
                      <div>
                        <label className={labelCls}>Build Status Label</label>
                        <select
                          className={inputCls}
                          value={project.status}
                          onChange={(e) =>
                            updateProjectById(project.id, {
                              status: e.target.value as ProjectItem['status'],
                            })
                          }
                        >
                          <option value="Live">Live</option>
                          <option value="Completed">Completed</option>
                          <option value="Ongoing Lab">Ongoing Lab</option>
                        </select>
                      </div>
                    )}

                    <div className="md:col-span-2">
                      <label className={labelCls}>Short Description (Deck Card)</label>
                      <textarea
                        rows={2}
                        className={inputCls}
                        value={project.shortDescription}
                        onChange={(e) =>
                          updateProjectById(project.id, { shortDescription: e.target.value })
                        }
                      />
                    </div>

                    <div className="md:col-span-2">
                      <label className={labelCls}>Full Description (Case Study Drawer)</label>
                      <textarea
                        rows={3}
                        className={inputCls}
                        value={project.fullDescription}
                        onChange={(e) =>
                          updateProjectById(project.id, { fullDescription: e.target.value })
                        }
                      />
                    </div>

                    <div>
                      <label className={labelCls}>Problem Statement</label>
                      <textarea
                        rows={2}
                        className={inputCls}
                        value={project.problemStatement}
                        onChange={(e) =>
                          updateProjectById(project.id, { problemStatement: e.target.value })
                        }
                      />
                    </div>
                    <div>
                      <label className={labelCls}>Solution Overview</label>
                      <textarea
                        rows={2}
                        className={inputCls}
                        value={project.solutionOverview}
                        onChange={(e) =>
                          updateProjectById(project.id, { solutionOverview: e.target.value })
                        }
                      />
                    </div>

                    <div>
                      <label className={labelCls}>URL Slug</label>
                      <input
                        className={inputCls}
                        placeholder="e.g. whatsapp-ai-agent"
                        value={project.slug || project.id}
                        onChange={(e) => updateProjectById(project.id, { slug: e.target.value })}
                      />
                    </div>

                    <div>
                      <label className={labelCls}>Result Metrics (comma-separated badges)</label>
                      <input
                        className={inputCls}
                        placeholder="e.g. 12+ hrs saved/week, < 3s response"
                        value={(project.resultMetrics || []).join(', ')}
                        onChange={(e) =>
                          updateProjectById(project.id, {
                            resultMetrics: e.target.value
                              .split(',')
                              .map((s) => s.trim())
                              .filter(Boolean),
                          })
                        }
                      />
                    </div>

                    <div className="md:col-span-2">
                      <label className={labelCls}>Outcome / Measurable Impact</label>
                      <textarea
                        rows={2}
                        className={inputCls}
                        value={project.outcome || ''}
                        onChange={(e) => updateProjectById(project.id, { outcome: e.target.value })}
                      />
                    </div>

                    <div>
                      <label className={labelCls}>Live Demo URL (optional)</label>
                      <input
                        className={inputCls}
                        placeholder="https://..."
                        value={project.liveUrl || ''}
                        onChange={(e) =>
                          updateProjectById(project.id, {
                            liveUrl: e.target.value.trim() || undefined,
                          })
                        }
                      />
                    </div>

                    <div>
                      <label className={labelCls}>Walkthrough Video / Loom URL (optional)</label>
                      <input
                        className={inputCls}
                        placeholder="https://..."
                        value={project.walkthroughUrl || ''}
                        onChange={(e) =>
                          updateProjectById(project.id, {
                            walkthroughUrl: e.target.value.trim() || undefined,
                          })
                        }
                      />
                    </div>

                    <div>
                      <label className={labelCls}>GitHub Repo URL (optional)</label>
                      <input
                        className={inputCls}
                        placeholder="https://github.com/..."
                        value={project.repoUrl || ''}
                        onChange={(e) =>
                          updateProjectById(project.id, {
                            repoUrl: e.target.value.trim() || undefined,
                          })
                        }
                      />
                    </div>

                    <div>
                      <label className={labelCls}>Preview Image (reuse from Media Library)</label>
                      <div className="flex items-center gap-2">
                        <input
                          className={`${inputCls} flex-1`}
                          placeholder="/api/media/..."
                          value={project.previewImage || ''}
                          onChange={(e) =>
                            updateProjectById(project.id, {
                              previewImage: e.target.value.trim() || undefined,
                            })
                          }
                        />
                        <button
                          type="button"
                          onClick={() =>
                            onPickMedia((url) =>
                              updateProjectById(project.id, { previewImage: url })
                            )
                          }
                          className="h-[2.375rem] inline-flex items-center justify-center gap-1 rounded-xl border border-[var(--accent-gold)]/50 bg-[var(--accent-gold-bg)] px-3 text-xs font-medium text-[var(--accent-gold)] shrink-0 cursor-pointer"
                        >
                          <ImageIcon className="w-3.5 h-3.5" /> Pick
                        </button>
                      </div>
                    </div>

                    <div>
                      <label className={labelCls}>Technologies (comma-separated)</label>
                      <input
                        className={inputCls}
                        value={project.technologies.join(', ')}
                        onChange={(e) =>
                          updateProjectById(project.id, {
                            technologies: e.target.value
                              .split(',')
                              .map((s) => s.trim())
                              .filter(Boolean),
                          })
                        }
                      />
                    </div>

                    <div>
                      <label className={labelCls}>Key Features (one per line)</label>
                      <textarea
                        rows={2}
                        className={inputCls}
                        value={project.features.join('\n')}
                        onChange={(e) =>
                          updateProjectById(project.id, {
                            features: e.target.value
                              .split('\n')
                              .map((s) => s.trim())
                              .filter(Boolean),
                          })
                        }
                      />
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

const PublishPill: React.FC<{ state: PublishState; scheduledAt?: string }> = ({
  state,
  scheduledAt,
}) => {
  if (state === 'published') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/35 bg-emerald-500/10 px-2 py-0.5 font-mono text-[9px] uppercase tracking-[0.14em] text-emerald-400">
        <Globe className="w-2.5 h-2.5" /> Published
      </span>
    );
  }
  if (state === 'scheduled') {
    return (
      <span
        className="inline-flex items-center gap-1 rounded-full border border-[var(--accent-gold)]/45 bg-[var(--accent-gold-bg)] px-2 py-0.5 font-mono text-[9px] uppercase tracking-[0.14em] text-[var(--accent-gold)]"
        title={scheduledAt ? `Scheduled for ${new Date(scheduledAt).toLocaleString()}` : undefined}
      >
        <CalendarClock className="w-2.5 h-2.5" /> Scheduled
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-full border border-[var(--border-strong)] bg-[var(--bg-page)] px-2 py-0.5 font-mono text-[9px] uppercase tracking-[0.14em] text-[var(--ink-muted)]">
      <EyeOff className="w-2.5 h-2.5" /> Draft
    </span>
  );
};

// =============================================================================
// 3. JOURNEY & TOP 7 LEARNING AREAS EDITOR
// =============================================================================
export const JourneyAndLearningEditor: React.FC<{
  draft: SiteContent;
  onChange: (next: SiteContent) => void;
}> = ({ draft, onChange }) => {
  const updateAbout = (patch: Partial<SiteContent['about']>) =>
    onChange({ ...draft, about: { ...draft.about, ...patch } });

  return (
    <div className="space-y-6">
      <div className={cardCls}>
        <h3 className="font-serif-editorial text-2xl text-[var(--ink-primary)] mb-4">
          About Chapter <span className="italic text-[var(--accent-gold)]">Narrative.</span>
        </h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-end">
          <div>
            <label className={labelCls}>Chapter Title</label>
            <input
              className={inputCls}
              value={draft.about.chapterTitle}
              onChange={(e) => updateAbout({ chapterTitle: e.target.value })}
            />
          </div>
          <div>
            <label className={labelCls}>Chapter Accent</label>
            <input
              className={inputCls}
              value={draft.about.chapterAccent}
              onChange={(e) => updateAbout({ chapterAccent: e.target.value })}
            />
          </div>
          <div className="md:col-span-2">
            <label className={labelCls}>Lead Statement</label>
            <textarea
              rows={2}
              className={inputCls}
              value={draft.about.lead}
              onChange={(e) => updateAbout({ lead: e.target.value })}
            />
          </div>
          <div className="md:col-span-2">
            <label className={labelCls}>Story Paragraphs (blank line between paragraphs)</label>
            <textarea
              rows={5}
              className={inputCls}
              value={draft.about.paragraphs.join('\n\n')}
              onChange={(e) =>
                updateAbout({
                  paragraphs: e.target.value
                    .split(/\n\s*\n/)
                    .map((s) => s.trim())
                    .filter(Boolean),
                })
              }
            />
          </div>
        </div>
      </div>

      <div className={cardCls}>
        <div className="flex items-center justify-between mb-4">
          <h3 className="font-serif-editorial text-2xl text-[var(--ink-primary)]">
            Builder Timeline <span className="italic text-[var(--accent-gold)]">Stops.</span>
          </h3>
          <button
            type="button"
            onClick={() =>
              updateAbout({
                journey: [
                  ...draft.about.journey,
                  {
                    id: `stop-${Date.now()}`,
                    step: String(draft.about.journey.length + 1).padStart(2, '0'),
                    shortTitle: 'New Milestone',
                    railLabel: 'Milestone',
                    dateRange: '2026',
                    phase: 'Building',
                    badge: 'Milestone',
                    isCurrent: false,
                    summary: '',
                  },
                ],
              })
            }
            className="inline-flex items-center gap-1 rounded-full border border-[var(--border-subtle)] px-3 py-1 text-xs text-[var(--ink-primary)] hover:border-[var(--accent-gold)]"
          >
            <Plus className="w-3 h-3" /> Add Stop
          </button>
        </div>
        <div className="space-y-3">
          {draft.about.journey.map((stop, idx) => (
            <div key={stop.id} className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-start">
              <input
                className={`${inputCls} sm:col-span-2`}
                value={stop.dateRange}
                onChange={(e) => {
                  const next = [...draft.about.journey];
                  next[idx] = { ...stop, dateRange: e.target.value };
                  updateAbout({ journey: next });
                }}
              />
              <input
                className={`${inputCls} sm:col-span-3`}
                value={stop.shortTitle}
                onChange={(e) => {
                  const next = [...draft.about.journey];
                  next[idx] = { ...stop, shortTitle: e.target.value };
                  updateAbout({ journey: next });
                }}
              />
              <input
                className={`${inputCls} sm:col-span-6`}
                value={stop.summary}
                onChange={(e) => {
                  const next = [...draft.about.journey];
                  next[idx] = { ...stop, summary: e.target.value };
                  updateAbout({ journey: next });
                }}
              />
              <button
                type="button"
                onClick={() =>
                  updateAbout({ journey: draft.about.journey.filter((_, i) => i !== idx) })
                }
                className="sm:col-span-1 p-2 rounded-xl border border-rose-500/30 text-rose-400 hover:bg-rose-500/10 flex items-center justify-center"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
        </div>
      </div>

      <div className={cardCls}>
        <h3 className="font-serif-editorial text-2xl text-[var(--ink-primary)] mb-4">
          Top 7 Learning <span className="italic text-[var(--accent-gold)]">Journey Areas.</span>
        </h3>
        <div className="space-y-3">
          {draft.learningAreas.map((area, idx) => (
            <div
              key={area.id}
              className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] p-3.5 grid grid-cols-1 md:grid-cols-2 gap-3 items-end"
            >
              <div>
                <label className={labelCls}>#{area.number} Title</label>
                <input
                  className={inputCls}
                  value={area.title}
                  onChange={(e) => {
                    const next = [...draft.learningAreas];
                    next[idx] = { ...area, title: e.target.value };
                    onChange({ ...draft, learningAreas: next });
                  }}
                />
              </div>
              <div>
                <label className={labelCls}>Date Label</label>
                <input
                  className={inputCls}
                  value={area.dateLabel}
                  onChange={(e) => {
                    const next = [...draft.learningAreas];
                    next[idx] = { ...area, dateLabel: e.target.value };
                    onChange({ ...draft, learningAreas: next });
                  }}
                />
              </div>
              <div className="md:col-span-2">
                <label className={labelCls}>Skills (comma-separated)</label>
                <input
                  className={inputCls}
                  value={area.skills.join(', ')}
                  onChange={(e) => {
                    const next = [...draft.learningAreas];
                    next[idx] = {
                      ...area,
                      skills: e.target.value.split(',').map((s) => s.trim()).filter(Boolean),
                    };
                    onChange({ ...draft, learningAreas: next });
                  }}
                />
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

// =============================================================================
// 4. VENTURES, WORK WITH ME SERVICES & TESTIMONIALS EDITOR
// =============================================================================
export const VenturesAndNowEditor: React.FC<{
  draft: SiteContent;
  onChange: (next: SiteContent) => void;
}> = ({ draft, onChange }) => {
  const services: ServiceOffering[] = draft.services ?? [];
  const testimonials: TestimonialItem[] = draft.testimonials ?? [];
  const [dragServiceIdx, setDragServiceIdx] = useState<number | null>(null);
  const [dragQuoteIdx, setDragQuoteIdx] = useState<number | null>(null);

  const reorderList = <T,>(items: T[], from: number, to: number): T[] => {
    if (from === to || from < 0 || to < 0) return items;
    const next = [...items];
    const [moved] = next.splice(from, 1);
    next.splice(to, 0, moved);
    return next;
  };

  return (
    <div className="space-y-6">
      {/* Ventures */}
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="font-serif-editorial text-2xl text-[var(--ink-primary)]">
            Ventures & <span className="italic text-[var(--accent-gold)]">Now.</span>
          </h3>
        </div>
        {draft.startups.map((st, idx) => (
          <div key={st.id} className={cardCls}>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-end">
              <div>
                <label className={labelCls}>Venture Name</label>
                <input
                  className={inputCls}
                  value={st.name}
                  onChange={(e) => {
                    const next = [...draft.startups];
                    next[idx] = { ...st, name: e.target.value };
                    onChange({ ...draft, startups: next });
                  }}
                />
              </div>
              <div>
                <label className={labelCls}>Role</label>
                <input
                  className={inputCls}
                  value={st.role}
                  onChange={(e) => {
                    const next = [...draft.startups];
                    next[idx] = { ...st, role: e.target.value };
                    onChange({ ...draft, startups: next });
                  }}
                />
              </div>
              <div>
                <label className={labelCls}>Website / Status</label>
                <input
                  className={inputCls}
                  value={st.websiteStatus}
                  onChange={(e) => {
                    const next = [...draft.startups];
                    next[idx] = { ...st, websiteStatus: e.target.value };
                    onChange({ ...draft, startups: next });
                  }}
                />
              </div>
              <div className="md:col-span-3">
                <label className={labelCls}>Services / Focus (comma-separated)</label>
                <input
                  className={inputCls}
                  value={st.services.join(', ')}
                  onChange={(e) => {
                    const next = [...draft.startups];
                    next[idx] = {
                      ...st,
                      services: e.target.value.split(',').map((s) => s.trim()).filter(Boolean),
                    };
                    onChange({ ...draft, startups: next });
                  }}
                />
              </div>
              <div className="md:col-span-3">
                <label className={labelCls}>Description</label>
                <textarea
                  rows={2}
                  className={inputCls}
                  value={st.description}
                  onChange={(e) => {
                    const next = [...draft.startups];
                    next[idx] = { ...st, description: e.target.value };
                    onChange({ ...draft, startups: next });
                  }}
                />
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Work With Me Services (Create, Edit, Duplicate, Drag-Reorder, Delete) */}
      <div className={cardCls}>
        <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
          <div>
            <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-[var(--accent-gold)]">
              Work With Me · Drag rows to reorder
            </p>
            <h3 className="font-serif-editorial text-2xl text-[var(--ink-primary)]">
              Service <span className="italic text-[var(--accent-gold)]">Offerings.</span>
            </h3>
          </div>
          <button
            type="button"
            onClick={() =>
              onChange({
                ...draft,
                services: [
                  ...services,
                  {
                    id: `srv-${Date.now()}`,
                    title: 'New Service Offering',
                    tagline: 'Custom Build',
                    priceRange: '$500 – $1,500',
                    turnaround: '1 – 2 weeks',
                    summary: 'Describe what this package delivers.',
                    includes: ['Architecture & build', 'Documentation & handoff'],
                  },
                ],
              })
            }
            className="inline-flex items-center gap-1 rounded-full border border-[var(--border-subtle)] px-3 py-1.5 text-xs text-[var(--ink-primary)] hover:border-[var(--accent-gold)]"
          >
            <Plus className="w-3 h-3" /> Add Service
          </button>
        </div>

        <div className="space-y-3">
          {services.map((srv, idx) => (
            <div
              key={srv.id}
              draggable
              onDragStart={() => setDragServiceIdx(idx)}
              onDragOver={(e) => e.preventDefault()}
              onDrop={() => {
                if (dragServiceIdx !== null) {
                  onChange({ ...draft, services: reorderList(services, dragServiceIdx, idx) });
                }
                setDragServiceIdx(null);
              }}
              onDragEnd={() => setDragServiceIdx(null)}
              className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] p-4 space-y-3"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-medium text-[var(--ink-primary)]">
                  <GripVertical className="w-4 h-4 cursor-grab text-[var(--ink-muted)]" />
                  <span>{srv.title}</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    title="Duplicate service"
                    onClick={() => {
                      const copy: ServiceOffering = {
                        ...srv,
                        id: `srv-${Date.now()}`,
                        title: `${srv.title} (Copy)`,
                        includes: [...srv.includes],
                      };
                      const next = [...services];
                      next.splice(idx + 1, 0, copy);
                      onChange({ ...draft, services: next });
                    }}
                    className="p-1.5 rounded-lg border border-[var(--border-subtle)] text-[var(--ink-muted)] hover:text-[var(--accent-gold)]"
                  >
                    <Copy className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    title="Delete service"
                    onClick={() =>
                      onChange({ ...draft, services: services.filter((_, i) => i !== idx) })
                    }
                    className="p-1.5 rounded-lg border border-rose-500/30 text-rose-400 hover:bg-rose-500/10"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3 items-end">
                <div>
                  <label className={labelCls}>Title</label>
                  <input
                    className={inputCls}
                    value={srv.title}
                    onChange={(e) => {
                      const next = [...services];
                      next[idx] = { ...srv, title: e.target.value };
                      onChange({ ...draft, services: next });
                    }}
                  />
                </div>
                <div>
                  <label className={labelCls}>Starting Price Range</label>
                  <input
                    className={inputCls}
                    value={srv.priceRange}
                    onChange={(e) => {
                      const next = [...services];
                      next[idx] = { ...srv, priceRange: e.target.value };
                      onChange({ ...draft, services: next });
                    }}
                  />
                </div>
                <div>
                  <label className={labelCls}>Turnaround</label>
                  <input
                    className={inputCls}
                    value={srv.turnaround}
                    onChange={(e) => {
                      const next = [...services];
                      next[idx] = { ...srv, turnaround: e.target.value };
                      onChange({ ...draft, services: next });
                    }}
                  />
                </div>
                <div className="md:col-span-3">
                  <label className={labelCls}>Summary</label>
                  <input
                    className={inputCls}
                    value={srv.summary}
                    onChange={(e) => {
                      const next = [...services];
                      next[idx] = { ...srv, summary: e.target.value };
                      onChange({ ...draft, services: next });
                    }}
                  />
                </div>
                <div className="md:col-span-3">
                  <label className={labelCls}>Deliverables (one per line)</label>
                  <textarea
                    rows={3}
                    className={inputCls}
                    value={srv.includes.join('\n')}
                    onChange={(e) => {
                      const next = [...services];
                      next[idx] = {
                        ...srv,
                        includes: e.target.value.split('\n').map((s) => s.trim()).filter(Boolean),
                      };
                      onChange({ ...draft, services: next });
                    }}
                  />
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Testimonials (Create, Edit, Duplicate, Drag-Reorder, Delete) */}
      <div className={cardCls}>
        <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
          <div>
            <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-[var(--accent-gold)]">
              Collaborator Quotes · Drag rows to reorder
            </p>
            <h3 className="font-serif-editorial text-2xl text-[var(--ink-primary)]">
              Client <span className="italic text-[var(--accent-gold)]">Testimonials.</span>
            </h3>
          </div>
          <button
            type="button"
            onClick={() =>
              onChange({
                ...draft,
                testimonials: [
                  ...testimonials,
                  {
                    id: `test-${Date.now()}`,
                    quote: 'Add your real collaborator quote here.',
                    name: 'Client Name',
                    role: 'Founder',
                    company: 'Company',
                    isPlaceholder: false,
                  },
                ],
              })
            }
            className="inline-flex items-center gap-1 rounded-full border border-[var(--border-subtle)] px-3 py-1.5 text-xs text-[var(--ink-primary)] hover:border-[var(--accent-gold)]"
          >
            <Plus className="w-3 h-3" /> Add Quote
          </button>
        </div>

        <div className="space-y-3">
          {testimonials.map((t, idx) => (
            <div
              key={t.id}
              draggable
              onDragStart={() => setDragQuoteIdx(idx)}
              onDragOver={(e) => e.preventDefault()}
              onDrop={() => {
                if (dragQuoteIdx !== null) {
                  onChange({
                    ...draft,
                    testimonials: reorderList(testimonials, dragQuoteIdx, idx),
                  });
                }
                setDragQuoteIdx(null);
              }}
              onDragEnd={() => setDragQuoteIdx(null)}
              className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] p-4 space-y-3"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-medium text-[var(--ink-primary)]">
                  <GripVertical className="w-4 h-4 cursor-grab text-[var(--ink-muted)]" />
                  <span>{t.name}</span>
                  {t.isPlaceholder && (
                    <span className="rounded-full border border-[var(--border-strong)] px-2 py-0.5 font-mono text-[9px] text-[var(--ink-muted)] uppercase">
                      Sample Placeholder
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    title="Duplicate testimonial"
                    onClick={() => {
                      const copy: TestimonialItem = {
                        ...t,
                        id: `test-${Date.now()}`,
                        name: `${t.name} (Copy)`,
                      };
                      const next = [...testimonials];
                      next.splice(idx + 1, 0, copy);
                      onChange({ ...draft, testimonials: next });
                    }}
                    className="p-1.5 rounded-lg border border-[var(--border-subtle)] text-[var(--ink-muted)] hover:text-[var(--accent-gold)]"
                  >
                    <Copy className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    title="Delete testimonial"
                    onClick={() =>
                      onChange({
                        ...draft,
                        testimonials: testimonials.filter((_, i) => i !== idx),
                      })
                    }
                    className="p-1.5 rounded-lg border border-rose-500/30 text-rose-400 hover:bg-rose-500/10"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3 items-end">
                <div>
                  <label className={labelCls}>Name</label>
                  <input
                    className={inputCls}
                    value={t.name}
                    onChange={(e) => {
                      const next = [...testimonials];
                      next[idx] = { ...t, name: e.target.value, isPlaceholder: false };
                      onChange({ ...draft, testimonials: next });
                    }}
                  />
                </div>
                <div>
                  <label className={labelCls}>Role</label>
                  <input
                    className={inputCls}
                    value={t.role}
                    onChange={(e) => {
                      const next = [...testimonials];
                      next[idx] = { ...t, role: e.target.value, isPlaceholder: false };
                      onChange({ ...draft, testimonials: next });
                    }}
                  />
                </div>
                <div>
                  <label className={labelCls}>Company</label>
                  <input
                    className={inputCls}
                    value={t.company}
                    onChange={(e) => {
                      const next = [...testimonials];
                      next[idx] = { ...t, company: e.target.value, isPlaceholder: false };
                      onChange({ ...draft, testimonials: next });
                    }}
                  />
                </div>
                <div className="md:col-span-3">
                  <label className={labelCls}>Quote</label>
                  <textarea
                    rows={2}
                    className={inputCls}
                    value={t.quote}
                    onChange={(e) => {
                      const next = [...testimonials];
                      next[idx] = { ...t, quote: e.target.value, isPlaceholder: false };
                      onChange({ ...draft, testimonials: next });
                    }}
                  />
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

// =============================================================================
// 5. SKILLS, FIELD NOTES & SOCIAL CARDS EDITOR
// =============================================================================
export const SkillsNotesSocialEditor: React.FC<{
  draft: SiteContent;
  onChange: (next: SiteContent) => void;
}> = ({ draft, onChange }) => (
  <div className="space-y-6">
    <div className={cardCls}>
      <h3 className="font-serif-editorial text-2xl text-[var(--ink-primary)] mb-4">
        Skill <span className="italic text-[var(--accent-gold)]">Categories.</span>
      </h3>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {draft.skillCategories.map((cat, idx) => (
          <div key={cat.id} className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] p-3.5 space-y-2.5">
            <input
              className={inputCls}
              value={cat.title}
              onChange={(e) => {
                const next = [...draft.skillCategories];
                next[idx] = { ...cat, title: e.target.value };
                onChange({ ...draft, skillCategories: next });
              }}
            />
            <textarea
              rows={2}
              className={inputCls}
              value={cat.skills.map((s) => s.name).join(', ')}
              onChange={(e) => {
                const names = e.target.value.split(',').map((s) => s.trim()).filter(Boolean);
                const existingMap = new Map(cat.skills.map((s) => [s.name, s.context]));
                const next = [...draft.skillCategories];
                next[idx] = {
                  ...cat,
                  skills: names.map((name) => ({
                    name,
                    context: existingMap.get(name) || 'Production systems & workflows',
                  })),
                };
                onChange({ ...draft, skillCategories: next });
              }}
            />
          </div>
        ))}
      </div>
    </div>

    <div className={cardCls}>
      <div className="flex items-center justify-between mb-4">
        <h3 className="font-serif-editorial text-2xl text-[var(--ink-primary)]">
          Field <span className="italic text-[var(--accent-gold)]">Notes.</span>
        </h3>
        <button
          type="button"
          onClick={() =>
            onChange({
              ...draft,
              journalEntries: [
                {
                  id: `note-${Date.now()}`,
                  slug: `builder-note-${Date.now().toString(36)}`,
                  title: 'New Builder Note',
                  topic: 'Systems',
                  statusLabel: 'Field Note',
                  publishedAt: new Date().toISOString().slice(0, 10),
                  readTime: '3 min read',
                  summary: 'Summary of field note.',
                  notes: ['Key lesson one'],
                  body: ['Write the full post body here.'],
                },
                ...draft.journalEntries,
              ],
            })
          }
          className="inline-flex items-center gap-1 rounded-full border border-[var(--border-subtle)] px-3 py-1 text-xs text-[var(--ink-primary)] hover:border-[var(--accent-gold)]"
        >
          <Plus className="w-3 h-3" /> Add Note
        </button>
      </div>
      <div className="space-y-3">
        {draft.journalEntries.map((note, idx) => (
          <div key={note.id} className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] p-3.5 space-y-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <input
                className={`${inputCls} flex-1 min-w-[200px]`}
                value={note.title}
                onChange={(e) => {
                  const next = [...draft.journalEntries];
                  next[idx] = { ...note, title: e.target.value };
                  onChange({ ...draft, journalEntries: next });
                }}
              />
              <input
                className={`${inputCls} w-44`}
                placeholder="url-slug"
                value={note.slug || note.id}
                onChange={(e) => {
                  const next = [...draft.journalEntries];
                  next[idx] = { ...note, slug: e.target.value };
                  onChange({ ...draft, journalEntries: next });
                }}
              />
              <button
                type="button"
                title="Duplicate note"
                onClick={() => {
                  const copy = {
                    ...note,
                    id: `note-${Date.now()}`,
                    slug: `${note.slug || note.id}-copy`,
                    title: `${note.title} (Copy)`,
                    notes: [...note.notes],
                    body: note.body ? [...note.body] : [],
                  };
                  const next = [...draft.journalEntries];
                  next.splice(idx + 1, 0, copy);
                  onChange({ ...draft, journalEntries: next });
                }}
                className="h-[2.375rem] w-[2.375rem] inline-flex items-center justify-center rounded-xl border border-[var(--border-subtle)] text-[var(--ink-muted)] hover:text-[var(--accent-gold)] cursor-pointer"
              >
                <Copy className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                title="Delete note"
                onClick={() =>
                  onChange({
                    ...draft,
                    journalEntries: draft.journalEntries.filter((_, i) => i !== idx),
                  })
                }
                className="h-[2.375rem] w-[2.375rem] inline-flex items-center justify-center rounded-xl border border-rose-500/30 text-rose-400 hover:bg-rose-500/10 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
            <textarea
              rows={2}
              className={inputCls}
              placeholder="Short summary..."
              value={note.summary}
              onChange={(e) => {
                const next = [...draft.journalEntries];
                next[idx] = { ...note, summary: e.target.value };
                onChange({ ...draft, journalEntries: next });
              }}
            />
            <textarea
              rows={3}
              className={inputCls}
              placeholder="Full post paragraphs (blank line between paragraphs)..."
              value={(note.body || []).join('\n\n')}
              onChange={(e) => {
                const next = [...draft.journalEntries];
                next[idx] = {
                  ...note,
                  body: e.target.value
                    .split(/\n\s*\n/)
                    .map((s) => s.trim())
                    .filter(Boolean),
                };
                onChange({ ...draft, journalEntries: next });
              }}
            />
          </div>
        ))}
      </div>
    </div>

    <div className={cardCls}>
      <h3 className="font-serif-editorial text-2xl text-[var(--ink-primary)] mb-4">
        Social Profile <span className="italic text-[var(--accent-gold)]">Cards.</span>
      </h3>
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {draft.socialCards.map((card, idx) => (
          <div key={card.id} className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] p-3.5 space-y-2.5">
            <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-[var(--accent-gold)]">
              {card.platform}
            </p>
            <input
              className={inputCls}
              value={card.handle}
              onChange={(e) => {
                const next = [...draft.socialCards];
                next[idx] = { ...card, handle: e.target.value };
                onChange({ ...draft, socialCards: next });
              }}
            />
            <input
              className={inputCls}
              value={card.url}
              onChange={(e) => {
                const next = [...draft.socialCards];
                next[idx] = { ...card, url: e.target.value };
                onChange({ ...draft, socialCards: next });
              }}
            />
          </div>
        ))}
      </div>
    </div>
  </div>
);

// =============================================================================
// 6. SECTIONS, VISIBILITY, SEO & FOOTER EDITOR
// =============================================================================
export const SectionsAndSeoEditor: React.FC<{
  draft: SiteContent;
  onChange: (next: SiteContent) => void;
}> = ({ draft, onChange }) => {
  const booleanToggles: Array<{ key: keyof SiteContent['sectionVisibility']; label: string }> = [
    { key: 'showHeroStats', label: 'Hero Stats Strip' },
    { key: 'showMarquee', label: 'Capabilities Marquee' },
    { key: 'showChapters', label: 'Three Chapters Section' },
    { key: 'showWorkWithMe', label: 'Work With Me Services' },
    { key: 'showTestimonials', label: 'Testimonials Quotes' },
    { key: 'showSocialCards', label: 'Social Profile Cards' },
    { key: 'showTrainJourney', label: 'Interactive Train Window Journey' },
    { key: 'showToolkit', label: 'Systems & Toolkit Section' },
    { key: 'showZapLinkFrame', label: 'Live ZapLink Interactive Frame' },
    { key: 'showSystemBlueprints', label: 'System Blueprints Grid' },
    { key: 'showFieldNotes', label: 'Field Notes Strip' },
    { key: 'announcementEnabled', label: 'Top Announcement Banner' },
  ];

  return (
    <div className="space-y-6">
      <div className={cardCls}>
        <h3 className="font-serif-editorial text-2xl text-[var(--ink-primary)] mb-4">
          Section <span className="italic text-[var(--accent-gold)]">Visibility.</span>
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 mb-4">
          {booleanToggles.map(({ key, label }) => {
            const on =
              key === 'showWorkWithMe' || key === 'showTestimonials'
                ? draft.sectionVisibility[key] !== false
                : Boolean(draft.sectionVisibility[key]);
            return (
              <button
                key={key}
                type="button"
                onClick={() =>
                  onChange({
                    ...draft,
                    sectionVisibility: { ...draft.sectionVisibility, [key]: !on },
                  })
                }
                className={`rounded-xl border px-3.5 py-2.5 text-left flex items-center justify-between gap-2 text-xs transition-colors ${
                  on
                    ? 'border-[var(--accent-gold)]/50 bg-[var(--accent-gold-bg)] text-[var(--ink-primary)]'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-page)] text-[var(--ink-muted)]'
                }`}
              >
                <span>{label}</span>
                <span className="font-mono text-[10px] uppercase">{on ? 'ON' : 'OFF'}</span>
              </button>
            );
          })}
        </div>
        <div>
          <label className={labelCls}>Announcement Banner Text</label>
          <input
            className={inputCls}
            value={draft.sectionVisibility.announcementText}
            onChange={(e) =>
              onChange({
                ...draft,
                sectionVisibility: { ...draft.sectionVisibility, announcementText: e.target.value },
              })
            }
          />
        </div>
      </div>

      <div className={cardCls}>
        <h3 className="font-serif-editorial text-2xl text-[var(--ink-primary)] mb-4">
          SEO Titles & <span className="italic text-[var(--accent-gold)]">Footer Copy.</span>
        </h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-end">
          <div>
            <label className={labelCls}>Home Page Title</label>
            <input
              className={inputCls}
              value={draft.seo.homeTitle}
              onChange={(e) => onChange({ ...draft, seo: { ...draft.seo, homeTitle: e.target.value } })}
            />
          </div>
          <div>
            <label className={labelCls}>About Page Title</label>
            <input
              className={inputCls}
              value={draft.seo.aboutTitle}
              onChange={(e) => onChange({ ...draft, seo: { ...draft.seo, aboutTitle: e.target.value } })}
            />
          </div>
          <div>
            <label className={labelCls}>Work Page Title</label>
            <input
              className={inputCls}
              value={draft.seo.workTitle}
              onChange={(e) => onChange({ ...draft, seo: { ...draft.seo, workTitle: e.target.value } })}
            />
          </div>
          <div>
            <label className={labelCls}>Now Page Title</label>
            <input
              className={inputCls}
              value={draft.seo.nowTitle}
              onChange={(e) => onChange({ ...draft, seo: { ...draft.seo, nowTitle: e.target.value } })}
            />
          </div>
          <div>
            <label className={labelCls}>Notes Page Title</label>
            <input
              className={inputCls}
              value={draft.seo.notesTitle || ''}
              onChange={(e) => onChange({ ...draft, seo: { ...draft.seo, notesTitle: e.target.value } })}
            />
          </div>
          <div>
            <label className={labelCls}>Contact Page Title</label>
            <input
              className={inputCls}
              value={draft.seo.contactTitle}
              onChange={(e) => onChange({ ...draft, seo: { ...draft.seo, contactTitle: e.target.value } })}
            />
          </div>
          <div className="md:col-span-2">
            <label className={labelCls}>Default Meta Description</label>
            <textarea
              rows={2}
              className={inputCls}
              value={draft.seo.metaDescription}
              onChange={(e) =>
                onChange({ ...draft, seo: { ...draft.seo, metaDescription: e.target.value } })
              }
            />
          </div>
          <div>
            <label className={labelCls}>Open Graph Share Image</label>
            <input
              className={inputCls}
              value={draft.seo.ogImage || '/assets/og/og-portfolio.png'}
              onChange={(e) => onChange({ ...draft, seo: { ...draft.seo, ogImage: e.target.value } })}
            />
          </div>
          <div>
            <label className={labelCls}>Footer Copyright</label>
            <input
              className={inputCls}
              value={draft.footer.copyrightText}
              onChange={(e) =>
                onChange({ ...draft, footer: { ...draft.footer, copyrightText: e.target.value } })
              }
            />
          </div>
        </div>
      </div>
    </div>
  );
};

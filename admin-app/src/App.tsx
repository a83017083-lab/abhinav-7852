import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  BookOpen,
  Briefcase,
  CalendarClock,
  Check,
  Compass,
  ExternalLink,
  Eye,
  FolderKanban,
  Image as ImageIcon,
  Inbox,
  LayoutDashboard,
  LogOut,
  Menu,
  Moon,
  Save,
  Search,
  Settings,
  ShieldCheck,
  Sliders,
  Sun,
  User,
  X,
} from 'lucide-react';
import {
  adminApiFetch,
  checkBackendHealth,
  clearStoredSession,
  fetchCookieSession,
  getPublicSiteUrl,
  readStoredSession,
  saveStoredSession,
  type StoredAdminSession,
} from './api';
import { AuthGate } from './components/AuthGate';
import {
  JourneyAndLearningEditor,
  ProfileAndHeroEditor,
  ProjectsEditor,
  SectionsAndSeoEditor,
  SkillsNotesSocialEditor,
  VenturesAndNowEditor,
} from './components/ContentEditors';
import { MediaLibraryPanel, MediaPickerModal } from './components/MediaLibraryPanel';
import { InquiriesCrmPanel, SecurityAndBackupsPanel } from './components/SecurityAndInquiries';
import { VisitorPreviewModal } from './components/VisitorPreviewModal';
import type {
  AdminDashboardPayload,
  AdminTabId,
  AuditLogEntry,
  BackendHealthStatus,
  MediaAsset,
  SiteContent,
} from './types';

const NAV_ITEMS: Array<{ id: AdminTabId; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'inquiries', label: 'Inquiries CRM', icon: Inbox },
  { id: 'profile', label: 'Profile & Chapters', icon: User },
  { id: 'projects', label: 'Projects & Versions', icon: FolderKanban },
  { id: 'media', label: 'Media Library', icon: ImageIcon },
  { id: 'journey', label: 'About & Top 7', icon: Compass },
  { id: 'ventures', label: 'Services, Quotes & Now', icon: Briefcase },
  { id: 'skills', label: 'Skills, Notes & Social', icon: BookOpen },
  { id: 'sections', label: 'Sections & SEO', icon: Sliders },
  { id: 'security', label: 'Security & Logs', icon: ShieldCheck },
];

export default function App() {
  const [isDark, setIsDark] = useState(true);
  const [session, setSession] = useState<StoredAdminSession | null>(() => readStoredSession());
  const [authChecking, setAuthChecking] = useState(true);
  const [dashboard, setDashboard] = useState<AdminDashboardPayload | null>(null);
  const [draft, setDraft] = useState<SiteContent | null>(null);
  const [dirty, setDirty] = useState(false);
  const [activeTab, setActiveTab] = useState<AdminTabId>('overview');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [health, setHealth] = useState<BackendHealthStatus>({ reachable: true });
  const [locatorQuery, setLocatorQuery] = useState('');
  const [previewOpen, setPreviewOpen] = useState(false);
  const [recoveryBanner, setRecoveryBanner] = useState<string[] | null>(null);
  const [mediaPickerCallback, setMediaPickerCallback] = useState<((url: string) => void) | null>(
    null
  );

  useEffect(() => {
    document.documentElement.classList.toggle('dark', isDark);
  }, [isDark]);

  const showToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast((cur) => (cur === msg ? null : cur)), 3200);
  };

  const refreshHealth = async () => {
    const h = await checkBackendHealth();
    setHealth(h);
  };

  const loadDashboard = async (activeSession: StoredAdminSession) => {
    setLoading(true);
    setErrorBanner(null);
    try {
      const [data, h] = await Promise.all([
        adminApiFetch<AdminDashboardPayload>('/api/admin/dashboard', {
          token: activeSession.token,
        }),
        checkBackendHealth(),
      ]);
      setDashboard(data);
      setDraft(data.content);
      setDirty(false);
      setHealth(h);
    } catch (err) {
      const apiErr = err as Error & { status?: number };
      if (apiErr.status === 401) {
        clearStoredSession();
        setSession(null);
        setDashboard(null);
        setDraft(null);
      } else {
        setErrorBanner(apiErr.message || 'Failed to load admin workspace from shared backend.');
        setHealth({ reachable: false });
      }
    } finally {
      setLoading(false);
    }
  };

  // Restore existing httpOnly cookie session on initial load
  useEffect(() => {
    let active = true;
    fetchCookieSession()
      .then((cookieSession) => {
        if (!active) return;
        if (cookieSession) setSession(cookieSession);
      })
      .finally(() => {
        if (active) setAuthChecking(false);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (session) {
      void loadDashboard(session);
    }
  }, [session?.username, session?.expiresAt]);

  // Periodic health check every 45s
  useEffect(() => {
    if (!session) return;
    const id = window.setInterval(() => void refreshHealth(), 45_000);
    return () => window.clearInterval(id);
  }, [session]);

  const handleSaveContent = async (sectionLabel?: string) => {
    if (!session || !draft) return;
    setSaving(true);
    setErrorBanner(null);
    try {
      const res = await adminApiFetch<{
        content: SiteContent;
        changedFields: string[];
        auditEntry: AuditLogEntry;
      }>('/api/admin/content', {
        method: 'PUT',
        token: session.token,
        body: { content: draft, sectionLabel: sectionLabel || activeTab },
      });
      setDraft(res.content);
      setDirty(false);
      setDashboard((prev) =>
        prev
          ? {
              ...prev,
              content: res.content,
              auditLogs: [res.auditEntry, ...prev.auditLogs].slice(0, 250),
            }
          : prev
      );
      showToast(
        res.changedFields.length > 0
          ? `Saved ${res.changedFields.length} field(s) to shared backend.`
          : 'Saved content to shared backend.'
      );
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : 'Failed to save changes.');
    } finally {
      setSaving(false);
    }
  };

  const handleLogout = async () => {
    if (session) {
      try {
        await adminApiFetch('/api/admin/auth/logout', {
          method: 'POST',
          token: session.token,
        });
      } catch {
        // ignore network error during logout
      }
    }
    clearStoredSession();
    setSession(null);
    setDashboard(null);
    setDraft(null);
    setDirty(false);
  };

  // Global Site Locator matches across content
  const locatorResults = useMemo(() => {
    const q = locatorQuery.trim().toLowerCase();
    if (!q || !draft) return [];
    const hits: Array<{ label: string; category: string; tab: AdminTabId }> = [];
    for (const p of draft.projects) {
      if (p.title.toLowerCase().includes(q) || p.shortDescription.toLowerCase().includes(q)) {
        hits.push({ label: p.title, category: `Project (${p.publishState || 'published'})`, tab: 'projects' });
      }
    }
    for (const n of draft.journalEntries) {
      if (n.title.toLowerCase().includes(q)) {
        hits.push({ label: n.title, category: 'Field Note', tab: 'skills' });
      }
    }
    for (const st of draft.startups) {
      if (st.name.toLowerCase().includes(q)) {
        hits.push({ label: st.name, category: 'Venture', tab: 'ventures' });
      }
    }
    for (const nav of NAV_ITEMS) {
      if (nav.label.toLowerCase().includes(q)) {
        hits.push({ label: nav.label, category: 'Admin Section', tab: nav.id });
      }
    }
    return hits.slice(0, 8);
  }, [locatorQuery, draft]);

  if (authChecking) {
    return (
      <div className="min-h-screen editorial-aura flex items-center justify-center p-6">
        <p className="font-mono text-xs text-[var(--ink-muted)]">Verifying secure session...</p>
      </div>
    );
  }

  if (!session) {
    return (
      <AuthGate
        isDark={isDark}
        onToggleTheme={() => setIsDark((d) => !d)}
        onAuthenticated={(newSession, freshCodes) => {
          saveStoredSession(newSession);
          if (freshCodes && freshCodes.length > 0) {
            setRecoveryBanner(freshCodes);
          }
          setSession(newSession);
        }}
      />
    );
  }

  const updateDraft = (next: SiteContent) => {
    setDraft(next);
    setDirty(true);
  };

  const handleMediaChange = (nextMedia: MediaAsset[], audit?: AuditLogEntry) => {
    setDashboard((prev) =>
      prev
        ? {
            ...prev,
            media: nextMedia,
            auditLogs: audit ? [audit, ...prev.auditLogs].slice(0, 250) : prev.auditLogs,
          }
        : prev
    );
  };

  const openMediaPicker = (onPicked: (url: string) => void) => {
    setMediaPickerCallback(() => onPicked);
  };

  const publishedProjectsCount =
    draft?.projects.filter((p) => (p.publishState ?? 'published') === 'published').length ?? 0;
  const draftProjectsCount =
    draft?.projects.filter((p) => p.publishState === 'draft').length ?? 0;
  const scheduledProjectsCount =
    draft?.projects.filter((p) => p.publishState === 'scheduled').length ?? 0;
  const unreadInquiries = dashboard?.inquiries.filter((i) => i.status === 'new').length ?? 0;

  return (
    <div className="min-h-screen editorial-aura flex flex-col lg:flex-row">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:flex-col w-64 shrink-0 border-r border-[var(--border-subtle)] bg-[var(--bg-surface)]/90 backdrop-blur-xl">
        <div className="p-5 border-b border-[var(--border-subtle)]">
          <p className="font-mono text-[10px] uppercase tracking-[0.22em] text-[var(--accent-gold)]">
            Abhinav Studio Console
          </p>
          <h1 className="font-serif-editorial text-2xl text-[var(--ink-primary)] mt-0.5">
            Studio <span className="italic text-[var(--accent-gold)]">Console.</span>
          </h1>
          <p className="text-[11px] text-[var(--ink-muted)] mt-1 truncate">
            Signed in as {session.username}
          </p>
        </div>

        <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
          {NAV_ITEMS.map(({ id, label, icon: Icon }) => {
            const active = activeTab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setActiveTab(id)}
                className={`w-full flex items-center justify-between gap-2.5 px-3.5 py-2.5 rounded-xl text-xs font-medium transition-colors ${
                  active
                    ? 'bg-[var(--accent-gold-bg)] text-[var(--accent-gold)] border border-[var(--accent-gold)]/35'
                    : 'text-[var(--ink-muted)] hover:text-[var(--ink-primary)] hover:bg-[var(--bg-page)]/60 border border-transparent'
                }`}
              >
                <span className="flex items-center gap-2.5 truncate">
                  <Icon className="w-4 h-4 shrink-0" />
                  <span className="truncate">{label}</span>
                </span>
                {id === 'inquiries' && unreadInquiries > 0 && (
                  <span className="rounded-full bg-[var(--accent-gold)] text-[#141418] px-1.5 py-0.5 font-mono text-[10px] font-bold">
                    {unreadInquiries}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-[var(--border-subtle)] space-y-2">
          <a
            href={getPublicSiteUrl()}
            target="_blank"
            rel="noopener noreferrer"
            className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl border border-[var(--border-subtle)] px-3 py-2 text-xs text-[var(--ink-muted)] hover:text-[var(--ink-primary)] hover:border-[var(--accent-gold)]"
          >
            <ExternalLink className="w-3.5 h-3.5" /> Open Public Site
          </a>
          <button
            type="button"
            onClick={() => void handleLogout()}
            className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl border border-rose-500/30 px-3 py-2 text-xs text-rose-400 hover:bg-rose-500/10"
          >
            <LogOut className="w-3.5 h-3.5" /> Sign Out
          </button>
        </div>
      </aside>

      {/* Mobile Navigation Drawer */}
      {mobileNavOpen && (
        <div className="fixed inset-0 z-50 lg:hidden bg-black/75 backdrop-blur-sm flex">
          <div className="w-72 max-w-[85vw] bg-[var(--bg-surface)] border-r border-[var(--border-subtle)] flex flex-col">
            <div className="p-4 border-b border-[var(--border-subtle)] flex items-center justify-between">
              <span className="font-serif-editorial text-2xl text-[var(--ink-primary)]">
                Studio <span className="italic text-[var(--accent-gold)]">Console.</span>
              </span>
              <button
                type="button"
                onClick={() => setMobileNavOpen(false)}
                className="p-1.5 rounded-lg border border-[var(--border-subtle)] text-[var(--ink-muted)]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
              {NAV_ITEMS.map(({ id, label, icon: Icon }) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => {
                    setActiveTab(id);
                    setMobileNavOpen(false);
                  }}
                  className={`w-full flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl text-xs font-medium ${
                    activeTab === id
                      ? 'bg-[var(--accent-gold-bg)] text-[var(--accent-gold)] border border-[var(--accent-gold)]/35'
                      : 'text-[var(--ink-muted)] hover:text-[var(--ink-primary)]'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{label}</span>
                </button>
              ))}
            </nav>
            <div className="p-3 border-t border-[var(--border-subtle)]">
              <button
                type="button"
                onClick={() => void handleLogout()}
                className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl border border-rose-500/30 px-3 py-2 text-xs text-rose-400"
              >
                <LogOut className="w-3.5 h-3.5" /> Sign Out
              </button>
            </div>
          </div>
          <div className="flex-1" onClick={() => setMobileNavOpen(false)} />
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Bar */}
        <header className="sticky top-0 z-30 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)]/90 backdrop-blur-xl px-4 sm:px-6 py-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 flex-1 min-w-[200px]">
              <button
                type="button"
                aria-label="Open menu"
                onClick={() => setMobileNavOpen(true)}
                className="lg:hidden p-2 rounded-xl border border-[var(--border-subtle)] text-[var(--ink-primary)]"
              >
                <Menu className="w-4 h-4" />
              </button>

              {/* Global Site Locator */}
              <div className="relative flex-1 max-w-md">
                <Search className="w-3.5 h-3.5 text-[var(--ink-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={locatorQuery}
                  onChange={(e) => setLocatorQuery(e.target.value)}
                  placeholder="Locate project, note, or section..."
                  className="w-full rounded-full border border-[var(--border-subtle)] bg-[var(--bg-page)] pl-9 pr-3.5 py-1.5 text-xs text-[var(--ink-primary)] focus:outline-none focus:border-[var(--accent-gold)]"
                />
                {locatorResults.length > 0 && (
                  <div className="absolute left-0 right-0 mt-1.5 rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-surface)] shadow-2xl overflow-hidden z-40">
                    {locatorResults.map((hit, idx) => (
                      <button
                        key={`${hit.tab}-${idx}`}
                        type="button"
                        onClick={() => {
                          setActiveTab(hit.tab);
                          setLocatorQuery('');
                        }}
                        className="w-full px-3.5 py-2 text-left text-xs hover:bg-[var(--accent-gold-bg)] flex items-center justify-between gap-2"
                      >
                        <span className="text-[var(--ink-primary)] truncate">{hit.label}</span>
                        <span className="font-mono text-[10px] text-[var(--accent-gold)] shrink-0">
                          {hit.category}
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => void refreshHealth()}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-full border font-mono text-[10px] ${
                  health.reachable
                    ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-400'
                    : 'border-rose-500/40 bg-rose-500/10 text-rose-400'
                }`}
                title="Shared Backend Health Check"
              >
                <Activity className="w-3 h-3" />
                <span className="hidden sm:inline">
                  {health.reachable ? `Backend Online` : 'Backend Offline'}
                </span>
              </button>

              {draft && (
                <button
                  type="button"
                  onClick={() => setPreviewOpen(true)}
                  className="inline-flex items-center gap-1.5 rounded-full border border-[var(--accent-gold)]/45 bg-[var(--accent-gold-bg)] px-3 py-1.5 text-xs font-medium text-[var(--accent-gold)] hover:opacity-90"
                >
                  <Eye className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Preview as Visitor</span>
                </button>
              )}

              <button
                type="button"
                disabled={!dirty || saving}
                onClick={() => void handleSaveContent()}
                className={`inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-semibold transition-all ${
                  dirty
                    ? 'bg-[var(--accent-gold)] text-[#141418] hover:opacity-90'
                    : 'border border-[var(--border-subtle)] text-[var(--ink-muted)] opacity-60'
                }`}
              >
                {saving ? (
                  'Saving...'
                ) : dirty ? (
                  <>
                    <Save className="w-3.5 h-3.5" /> Save Changes
                  </>
                ) : (
                  <>
                    <Check className="w-3.5 h-3.5" /> Synced
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={() => setIsDark((d) => !d)}
                aria-label="Toggle theme"
                className="w-8 h-8 rounded-full border border-[var(--border-subtle)] flex items-center justify-center text-[var(--ink-primary)] hover:border-[var(--accent-gold)]"
              >
                {isDark ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
              </button>
            </div>
          </div>
        </header>

        {/* Main Workspace Body */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-6xl w-full mx-auto space-y-5">
          {toast && (
            <div className="rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-4 py-2.5 text-xs text-emerald-400">
              {toast}
            </div>
          )}

          {errorBanner && (
            <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-2.5 text-xs text-rose-400">
              {errorBanner}
            </div>
          )}

          {recoveryBanner && (
            <div className="rounded-2xl border border-[var(--accent-gold)]/50 bg-[var(--accent-gold-bg)] p-4 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <p className="font-mono text-xs uppercase tracking-[0.16em] text-[var(--accent-gold)]">
                  Vault Activated — Save Your 8 One-Time Recovery Codes
                </p>
                <button
                  type="button"
                  onClick={() => setRecoveryBanner(null)}
                  className="text-xs text-[var(--ink-muted)] hover:text-[var(--ink-primary)]"
                >
                  Dismiss
                </button>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 font-mono text-xs">
                {recoveryBanner.map((code) => (
                  <span
                    key={code}
                    className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-2.5 py-1.5 text-center text-[var(--ink-primary)]"
                  >
                    {code}
                  </span>
                ))}
              </div>
            </div>
          )}

          {loading || !dashboard || !draft ? (
            <div className="py-16 text-center font-mono text-xs text-[var(--ink-muted)]">
              Loading shared CMS workspace...
            </div>
          ) : (
            <>
              {activeTab === 'overview' && (
                <div className="space-y-6">
                  <div>
                    <p className="font-mono text-[10px] uppercase tracking-[0.22em] text-[var(--accent-gold)]">
                      Live CMS Command Center
                    </p>
                    <h2 className="font-serif-editorial text-3xl sm:text-4xl text-[var(--ink-primary)] mt-1">
                      Welcome back,{' '}
                      <span className="italic text-[var(--accent-gold)]">
                        {dashboard.security.username}.
                      </span>
                    </h2>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
                    <StatCard
                      label="Published Projects"
                      value={String(publishedProjectsCount)}
                      sub={`${draftProjectsCount} drafts · ${scheduledProjectsCount} scheduled`}
                      onClick={() => setActiveTab('projects')}
                    />
                    <StatCard
                      label="Media Library"
                      value={String(dashboard.media.length)}
                      sub="Resized WebP & reusable assets"
                      onClick={() => setActiveTab('media')}
                    />
                    <StatCard
                      label="Client Inquiries"
                      value={String(dashboard.inquiries.length)}
                      sub={`${unreadInquiries} new unread`}
                      onClick={() => setActiveTab('inquiries')}
                    />
                    <StatCard
                      label="Recent Sign-Ins"
                      value={String(dashboard.signInLogs.length)}
                      sub="httpOnly cookie + 2FA + lockout"
                      onClick={() => setActiveTab('security')}
                    />
                  </div>

                  {/* Next Scheduled Publish Card */}
                  <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[var(--accent-gold)]/35 bg-[var(--accent-gold-bg)] text-[var(--accent-gold)]">
                        <CalendarClock className="w-4 h-4" />
                      </span>
                      <div className="min-w-0">
                        <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-[var(--accent-gold)]">
                          Next Scheduled Publish
                        </p>
                        {dashboard.nextScheduledPublish ? (
                          <p className="text-sm font-medium text-[var(--ink-primary)] truncate">
                            {dashboard.nextScheduledPublish.title}{' '}
                            <span className="font-mono text-xs text-[var(--ink-muted)]">
                              · {new Date(dashboard.nextScheduledPublish.scheduledPublishAt).toLocaleString()}
                            </span>
                          </p>
                        ) : (
                          <p className="text-xs text-[var(--ink-muted)]">
                            No upcoming scheduled projects or chapters — schedule any item in Projects or Chapters.
                          </p>
                        )}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        setActiveTab(
                          dashboard.nextScheduledPublish?.type === 'chapter' ? 'profile' : 'projects'
                        )
                      }
                      className="inline-flex items-center justify-center rounded-full border border-[var(--border-subtle)] px-3.5 py-1.5 font-mono text-[10px] uppercase tracking-[0.14em] text-[var(--ink-primary)] hover:border-[var(--accent-gold)] shrink-0"
                    >
                      Manage Schedule
                    </button>
                  </div>

                  {/* Quick Actions & Recent Activity */}
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                    <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-3">
                      <h3 className="font-serif-editorial text-2xl text-[var(--ink-primary)]">
                        Quick <span className="italic text-[var(--accent-gold)]">Controls.</span>
                      </h3>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        <button
                          type="button"
                          onClick={() => setActiveTab('projects')}
                          className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] p-3 text-left hover:border-[var(--accent-gold)]"
                        >
                          <p className="text-xs font-medium text-[var(--ink-primary)]">
                            Manage Drafts & Schedules
                          </p>
                          <p className="text-[11px] text-[var(--ink-muted)] mt-0.5">
                            Search, filter, schedule, or restore versions
                          </p>
                        </button>
                        <button
                          type="button"
                          onClick={() => setActiveTab('media')}
                          className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] p-3 text-left hover:border-[var(--accent-gold)]"
                        >
                          <p className="text-xs font-medium text-[var(--ink-primary)]">
                            Open Media Library
                          </p>
                          <p className="text-[11px] text-[var(--ink-muted)] mt-0.5">
                            Upload, resize, edit alt text, reuse
                          </p>
                        </button>
                        <button
                          type="button"
                          onClick={() => setPreviewOpen(true)}
                          className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] p-3 text-left hover:border-[var(--accent-gold)]"
                        >
                          <p className="text-xs font-medium text-[var(--ink-primary)]">
                            Preview as Visitor
                          </p>
                          <p className="text-[11px] text-[var(--ink-muted)] mt-0.5">
                            Inspect drafts before going live
                          </p>
                        </button>
                        <button
                          type="button"
                          onClick={() => setActiveTab('security')}
                          className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] p-3 text-left hover:border-[var(--accent-gold)]"
                        >
                          <p className="text-xs font-medium text-[var(--ink-primary)]">
                            Backup, Sign-Ins & Logs
                          </p>
                          <p className="text-[11px] text-[var(--ink-muted)] mt-0.5">
                            Export JSON, audit fields, rotate 2FA
                          </p>
                        </button>
                      </div>
                    </div>

                    <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-3">
                      <div className="flex items-center justify-between">
                        <h3 className="font-serif-editorial text-2xl text-[var(--ink-primary)]">
                          Latest <span className="italic text-[var(--accent-gold)]">Activity.</span>
                        </h3>
                        <button
                          type="button"
                          onClick={() => setActiveTab('security')}
                          className="font-mono text-[10px] uppercase text-[var(--accent-gold)] hover:underline"
                        >
                          View all
                        </button>
                      </div>
                      <div className="space-y-2">
                        {dashboard.auditLogs.slice(0, 5).map((log) => (
                          <div
                            key={log.id}
                            className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 py-2 text-xs"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-mono text-[10px] text-[var(--accent-gold)]">
                                {log.action}
                              </span>
                              <span className="font-mono text-[10px] text-[var(--ink-muted)]">
                                {new Date(log.timestamp).toLocaleTimeString()}
                              </span>
                            </div>
                            <p className="text-[var(--ink-primary)] mt-0.5 truncate">{log.detail}</p>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {activeTab === 'inquiries' && (
                <InquiriesCrmPanel
                  token={session.token}
                  inquiries={dashboard.inquiries}
                  onInquiriesChange={(next, audit) =>
                    setDashboard((prev) =>
                      prev
                        ? {
                            ...prev,
                            inquiries: next,
                            auditLogs: audit ? [audit, ...prev.auditLogs] : prev.auditLogs,
                          }
                        : prev
                    )
                  }
                />
              )}

              {activeTab === 'profile' && (
                <ProfileAndHeroEditor
                  draft={draft}
                  onChange={updateDraft}
                  onPickMedia={openMediaPicker}
                />
              )}

              {activeTab === 'projects' && (
                <ProjectsEditor
                  token={session.token}
                  draft={draft}
                  onChange={updateDraft}
                  onServerContentReplaced={(nextContent, audit) => {
                    setDraft(nextContent);
                    setDirty(false);
                    setDashboard((prev) =>
                      prev
                        ? {
                            ...prev,
                            content: nextContent,
                            auditLogs: audit ? [audit, ...prev.auditLogs] : prev.auditLogs,
                          }
                        : prev
                    );
                    showToast('Restored project version snapshot.');
                  }}
                  onPickMedia={openMediaPicker}
                  onOpenPreview={() => setPreviewOpen(true)}
                />
              )}

              {activeTab === 'media' && (
                <div className="space-y-4">
                  <div>
                    <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-[var(--accent-gold)]">
                      Shared Media Store
                    </p>
                    <h2 className="font-serif-editorial text-3xl text-[var(--ink-primary)]">
                      Media <span className="italic text-[var(--accent-gold)]">Library.</span>
                    </h2>
                  </div>
                  <MediaLibraryPanel
                    token={session.token}
                    media={dashboard.media}
                    onMediaChange={handleMediaChange}
                  />
                </div>
              )}

              {activeTab === 'journey' && (
                <JourneyAndLearningEditor draft={draft} onChange={updateDraft} />
              )}

              {activeTab === 'ventures' && (
                <VenturesAndNowEditor draft={draft} onChange={updateDraft} />
              )}

              {activeTab === 'skills' && (
                <SkillsNotesSocialEditor draft={draft} onChange={updateDraft} />
              )}

              {activeTab === 'sections' && (
                <SectionsAndSeoEditor draft={draft} onChange={updateDraft} />
              )}

              {activeTab === 'security' && (
                <SecurityAndBackupsPanel
                  token={session.token}
                  content={draft}
                  security={dashboard.security}
                  auditLogs={dashboard.auditLogs}
                  signInLogs={dashboard.signInLogs}
                  onContentReplaced={(nextContent, audit) => {
                    setDraft(nextContent);
                    setDirty(false);
                    setDashboard((prev) =>
                      prev
                        ? {
                            ...prev,
                            content: nextContent,
                            auditLogs: audit ? [audit, ...prev.auditLogs] : prev.auditLogs,
                          }
                        : prev
                    );
                  }}
                  onSecurityUpdated={(patch, audit) =>
                    setDashboard((prev) =>
                      prev
                        ? {
                            ...prev,
                            security: { ...prev.security, ...patch },
                            auditLogs: audit ? [audit, ...prev.auditLogs] : prev.auditLogs,
                          }
                        : prev
                    )
                  }
                />
              )}
            </>
          )}
        </main>
      </div>

      {/* Reusable Media Picker Modal */}
      {dashboard && (
        <MediaPickerModal
          open={Boolean(mediaPickerCallback)}
          token={session.token}
          media={dashboard.media}
          onClose={() => setMediaPickerCallback(null)}
          onMediaChange={handleMediaChange}
          onSelect={(asset) => {
            if (mediaPickerCallback) mediaPickerCallback(asset.url);
            setMediaPickerCallback(null);
            showToast(`Selected "${asset.filename}" from Media Library.`);
          }}
        />
      )}

      {/* Preview as Visitor Modal */}
      {draft && (
        <VisitorPreviewModal
          open={previewOpen}
          content={draft}
          onClose={() => setPreviewOpen(false)}
        />
      )}

      {/* Keep Settings icon import clean */}
      <span className="hidden" aria-hidden="true">
        <Settings className="w-0 h-0" />
      </span>
    </div>
  );
}

const StatCard: React.FC<{
  label: string;
  value: string;
  sub: string;
  onClick: () => void;
}> = ({ label, value, sub, onClick }) => (
  <button
    type="button"
    onClick={onClick}
    className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 text-left hover:border-[var(--accent-gold)] transition-colors"
  >
    <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-[var(--ink-muted)]">
      {label}
    </p>
    <p className="font-serif-editorial text-4xl text-[var(--accent-gold)] mt-1.5">{value}</p>
    <p className="text-xs text-[var(--ink-muted)] mt-1">{sub}</p>
  </button>
);

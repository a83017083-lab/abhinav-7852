import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  BarChart3,
  Bell,
  BellRing,
  BookOpen,
  Bot,
  Briefcase,
  Building2,
  Check,
  CheckCheck,
  CheckSquare,
  ChevronDown,
  Cpu,
  ExternalLink,
  Eye,
  FileSpreadsheet,
  FileText,
  FolderKanban,
  Globe,
  Image as ImageIcon,
  LayoutDashboard,
  LogOut,
  Mail,
  Megaphone,
  Menu,
  Palette,
  PanelLeftClose,
  PanelLeftOpen,
  PenSquare,
  Plug,
  Plus,
  Receipt,
  Save,
  Search,
  Server,
  Settings,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Ticket,
  TrendingUp,
  UserCircle,
  UserPlus,
  Users,
  UsersRound,
  Webhook,
  Workflow,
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
import { VisitorPreviewModal } from './components/VisitorPreviewModal';
import { OverviewModule } from './components/OverviewModule';
import { LeadsCrmModule } from './components/LeadsCrmModule';
import { CompaniesModule } from './components/CompaniesModule';
import { CustomFieldsModule } from './components/CustomFieldsModule';
import { FollowUpsModule } from './components/FollowUpsModule';
import {
  ClientsModule,
  ContactsModule,
  DealsModule,
  ProjectsModule,
  ServicesModule,
} from './components/BusinessModules';
import {
  CommunicationsModule,
  InvoicesModule,
  ProposalsDocumentsModule,
  TasksMeetingsModule,
} from './components/OperationsModules';
import {
  ContentManagementModule,
  KnowledgeBaseModule,
} from './components/AiAndAutomationModules';
import { AiOsWorkspace } from './components/AiOsWorkspace';
import { GlobalAiDrawer } from './components/GlobalAiDrawer';
import { TeamModule } from './components/TeamModule';
import { CampaignsModule } from './components/CampaignsModule';
import { ClientRequestsModule } from './components/ClientRequestsModule';
import { ActivityLogsModule, SettingsModule } from './components/SystemModules';
import { AnalyticsStudioModule } from './components/AnalyticsStudioModule';
import { GlobalSearchModal } from './components/GlobalSearchModal';
import { ReportsModule } from './components/ReportsModule';
import { IntegrationsHubModule } from './components/IntegrationsHubModule';
import { AutomationCenterModule } from './components/AutomationCenterModule';
import { McpServerModule } from './components/McpServerModule';
import { AiAgentsModule } from './components/AiAgentsModule';
import { ApiWebhooksModule, ExecutionMonitorModule } from './components/WebhooksAndExecutionModules';
import {
  THEME_PRESETS,
  applyThemeToDocument,
  createConfigFromPreset,
  fetchServerPreferences,
  loadLocalThemeConfig,
  normalizeThemeConfig,
  persistServerPreferences,
  saveLocalThemeConfig,
  type ThemeConfig,
} from './theme';
import {
  ADMIN_NAV_ITEMS,
  ROLE_LABELS,
  formatShortDate,
  type AdminModuleId,
  type CrmRole,
  type NavGroupId,
  type NotificationItem,
} from './crmTypes';
import type {
  AdminDashboardPayload,
  AuditLogEntry,
  BackendHealthStatus,
  MediaAsset,
  SiteContent,
} from './types';

const MODULE_ICONS: Record<AdminModuleId, React.ComponentType<{ className?: string; strokeWidth?: number }>> = {
  overview: LayoutDashboard,
  analytics: BarChart3,
  'ai-os': Sparkles,
  'portfolio-cms': Globe,
  leads: UserPlus,
  companies: Building2,
  contacts: Users,
  clients: UserCircle,
  deals: TrendingUp,
  'follow-ups': BellRing,
  'custom-fields': SlidersHorizontal,
  campaigns: Megaphone,
  projects: FolderKanban,
  services: Briefcase,
  proposals: FileText,
  invoices: Receipt,
  tasks: CheckSquare,
  'client-requests': Ticket,
  team: UsersRound,
  communications: Mail,
  content: PenSquare,
  'knowledge-base': BookOpen,
  media: ImageIcon,
  reports: FileSpreadsheet,
  'integrations-hub': Plug,
  'automation-center': Workflow,
  'ai-agents': Bot,
  'mcp-server': Server,
  'api-webhooks': Webhook,
  'execution-monitor': Cpu,
  settings: Settings,
  'activity-logs': Activity,
};

type CmsSubTab = 'profile' | 'projects' | 'journey' | 'ventures' | 'skills' | 'sections';

const CMS_SUB_TABS: Array<{ id: CmsSubTab; label: string }> = [
  { id: 'profile', label: 'Profile & Hero' },
  { id: 'projects', label: 'Projects & Versions' },
  { id: 'journey', label: 'About & Top 7' },
  { id: 'ventures', label: 'Services, Quotes & Now' },
  { id: 'skills', label: 'Skills & Social' },
  { id: 'sections', label: 'Sections & SEO' },
];

const NAV_GROUPS: NavGroupId[] = [
  'Workspace',
  'CRM & Sales',
  'Delivery',
  'AI & Intelligence',
  'Integrations Hub',
  'Automation',
  'System',
];

interface SearchHit {
  type: string;
  id: string;
  title: string;
  subtitle?: string;
}

export default function App() {
  const [themeConfig, setThemeConfig] = useState<ThemeConfig>(() => loadLocalThemeConfig());
  const isDark = themeConfig.isDark;
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [themeMenuOpen, setThemeMenuOpen] = useState(false);
  const [globalSearchOpen, setGlobalSearchOpen] = useState(false);
  const [aiDrawerOpen, setAiDrawerOpen] = useState(false);
  const [aiDrawerPrompt, setAiDrawerPrompt] = useState<string | null>(null);
  const [notifFilter, setNotifFilter] = useState<'all' | 'unread'>('all');

  const [session, setSession] = useState<StoredAdminSession | null>(() => readStoredSession());
  const [authChecking, setAuthChecking] = useState(true);
  const [dashboard, setDashboard] = useState<AdminDashboardPayload | null>(null);
  const [draft, setDraft] = useState<SiteContent | null>(null);
  const [dirty, setDirty] = useState(false);
  const [activeModule, setActiveModule] = useState<AdminModuleId>('overview');
  const [navDirection, setNavDirection] = useState<'forward' | 'back'>('forward');
  const [cmsSubTab, setCmsSubTab] = useState<CmsSubTab>('profile');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [toast, setToast] = useState<{ msg: string; type: 'success' | 'error' } | null>(null);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [health, setHealth] = useState<BackendHealthStatus>({ reachable: true });
  const [previewOpen, setPreviewOpen] = useState(false);
  const [recoveryBanner, setRecoveryBanner] = useState<string[] | null>(null);
  const [mediaPickerCallback, setMediaPickerCallback] = useState<((url: string) => void) | null>(null);
  const [overviewRefresh, setOverviewRefresh] = useState(0);

  // Top bar popovers & global search
  const [searchQuery, setSearchQuery] = useState('');
  const [searchHits, setSearchHits] = useState<SearchHit[]>([]);
  const [searchOpen, setSearchOpen] = useState(false);
  const [quickOpen, setQuickOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);

  const searchRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    applyThemeToDocument(themeConfig);
    saveLocalThemeConfig(themeConfig);
  }, [themeConfig]);

  // Global Ctrl/Cmd + K (Command Search) and Ctrl/Cmd + J (Ask Vectora AI OS)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setGlobalSearchOpen((v) => !v);
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'j') {
        e.preventDefault();
        setAiDrawerOpen((v) => !v);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // Load saved server preferences on authenticated session
  useEffect(() => {
    if (!session) return;
    void fetchServerPreferences().then((prefs) => {
      if (prefs.theme) {
        setThemeConfig(normalizeThemeConfig(prefs.theme));
      }
    });
  }, [session?.username]);

  const handleSaveThemeToServer = async (next: ThemeConfig) => {
    setThemeConfig(next);
    await persistServerPreferences({ theme: next });
  };

  // Close popovers on outside click
  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (searchRef.current && !searchRef.current.contains(e.target as Node)) {
        setSearchOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  const showToast = (msg: string, type: 'success' | 'error' = 'success') => {
    setToast({ msg, type });
    window.setTimeout(() => setToast((cur) => (cur?.msg === msg ? null : cur)), 3800);
  };

  const refreshHealth = async () => {
    const h = await checkBackendHealth();
    setHealth(h);
  };

  const refreshTopbarMeta = async (activeSession: StoredAdminSession) => {
    try {
      const notifRes = await adminApiFetch<{ notifications: NotificationItem[] }>('/api/v1/notifications', {
        token: activeSession.token,
      }).catch(() => ({ notifications: [] }));
      setNotifications(notifRes.notifications || []);
    } catch {
      // non-fatal
    }
  };

  const loadWorkspace = async (activeSession: StoredAdminSession) => {
    setLoading(true);
    setErrorBanner(null);
    const activeRole = (activeSession.role as CrmRole) || 'owner';
    try {
      const [data, draftRes, h] = await Promise.all([
        activeRole === 'owner'
          ? adminApiFetch<AdminDashboardPayload>('/api/admin/dashboard', {
              token: activeSession.token,
            })
          : adminApiFetch<AdminDashboardPayload>('/api/admin/dashboard', {
              token: activeSession.token,
            }).catch((err: Error & { status?: number }) => {
              if (err.status === 403) return null;
              throw err;
            }),
        activeRole === 'owner' || activeSession.allowedModules?.includes('portfolio-cms')
          ? adminApiFetch<{ draftContent?: SiteContent }>('/api/v1/portfolio/draft', {
              token: activeSession.token,
            }).catch(() => null)
          : Promise.resolve(null),
        checkBackendHealth(),
      ]);
      if (data) {
        setDashboard(data);
        setDraft(draftRes?.draftContent ?? data.content);
      } else if (draftRes?.draftContent) {
        setDraft(draftRes.draftContent);
      }
      setDirty(false);
      setHealth(h);
      void refreshTopbarMeta(activeSession);
    } catch (err) {
      const apiErr = err as Error & { status?: number };
      if (apiErr.status === 401) {
        clearStoredSession();
        setSession(null);
        setDashboard(null);
        setDraft(null);
      } else {
        setErrorBanner(apiErr.message || 'Unable to connect to the shared backend API.');
        setHealth({ reachable: false });
      }
    } finally {
      setLoading(false);
    }
  };

  // Restore httpOnly cookie session on mount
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
      void loadWorkspace(session);
    }
  }, [session?.username, session?.expiresAt]);

  useEffect(() => {
    if (!session) return;
    const id = window.setInterval(() => {
      void refreshHealth();
      void refreshTopbarMeta(session);
    }, 45_000);
    return () => window.clearInterval(id);
  }, [session]);

  // Global search across CRM + CMS + nav items
  useEffect(() => {
    const q = searchQuery.trim();
    if (!q || !session) {
      setSearchHits([]);
      return;
    }
    const timer = window.setTimeout(async () => {
      const localNav: SearchHit[] = ADMIN_NAV_ITEMS.filter((n) =>
        n.label.toLowerCase().includes(q.toLowerCase())
      ).map((n) => ({
        type: 'module',
        id: n.id,
        title: n.label,
        subtitle: n.group,
      }));
      try {
        const res = await adminApiFetch<{
          leads?: Array<{ id: string; fullName: string; email: string }>;
          clients?: Array<{ id: string; fullName: string; companyName: string }>;
          projects?: Array<{ id: string; title: string; status: string }>;
          tasks?: Array<{ id: string; title: string; status: string }>;
        }>(`/api/v1/search?q=${encodeURIComponent(q)}`, { token: session.token });
        const remote: SearchHit[] = [
          ...(res.leads || []).map((l) => ({
            type: 'leads',
            id: l.id,
            title: l.fullName,
            subtitle: `Lead · ${l.email}`,
          })),
          ...(res.clients || []).map((c) => ({
            type: 'clients',
            id: c.id,
            title: c.fullName,
            subtitle: `Client · ${c.companyName || 'Individual'}`,
          })),
          ...(res.projects || []).map((p) => ({
            type: 'projects',
            id: p.id,
            title: p.title,
            subtitle: `Project · ${p.status}`,
          })),
          ...(res.tasks || []).map((t) => ({
            type: 'tasks',
            id: t.id,
            title: t.title,
            subtitle: `Task · ${t.status}`,
          })),
        ];
        setSearchHits([...remote, ...localNav].slice(0, 10));
      } catch {
        setSearchHits(localNav.slice(0, 8));
      }
    }, 220);
    return () => window.clearTimeout(timer);
  }, [searchQuery, session]);

  const handleSaveDraft = async () => {
    if (!session || !draft) return;
    setSaving(true);
    setErrorBanner(null);
    try {
      await adminApiFetch('/api/v1/portfolio/draft', {
        method: 'PUT',
        token: session.token,
        body: { content: draft },
      });
      setDirty(false);
      showToast('Draft saved. Public portfolio stays unchanged until you click Publish Live.');
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : 'Failed to save portfolio draft.');
    } finally {
      setSaving(false);
    }
  };

  const handlePublishLive = async () => {
    if (!session || !draft) return;
    setPublishing(true);
    setErrorBanner(null);
    try {
      await adminApiFetch('/api/v1/portfolio/draft', {
        method: 'PUT',
        token: session.token,
        body: { content: draft },
      });
      await adminApiFetch('/api/v1/portfolio/publish', {
        method: 'POST',
        token: session.token,
      });
      const res = await adminApiFetch<{
        content: SiteContent;
        changedFields: string[];
        auditEntry: AuditLogEntry;
      }>('/api/admin/content', {
        method: 'PUT',
        token: session.token,
        body: { content: draft, sectionLabel: `cms-publish-${cmsSubTab}` },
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
      showToast('Published live to your public portfolio website.');
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : 'Failed to publish portfolio changes.');
    } finally {
      setPublishing(false);
    }
  };

  const handleMarkAllRead = async () => {
    if (!session) return;
    try {
      await adminApiFetch('/api/v1/notifications/read-all', {
        method: 'POST',
        token: session.token,
      });
      setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
    } catch {
      // ignore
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
        // ignore logout network errors
      }
    }
    clearStoredSession();
    setSession(null);
    setDashboard(null);
    setDraft(null);
    setDirty(false);
    setProfileOpen(false);
  };

  const userRole: CrmRole = (session?.role as CrmRole) || 'team_member';
  const displayName = session?.displayName || session?.username || 'Abhinav Kumar';
  const allowedSet = useMemo(() => {
    if (session?.allowedModules && session.allowedModules.length > 0) {
      return new Set<string>(session.allowedModules);
    }
    return new Set<string>(['overview']);
  }, [session?.allowedModules]);

  useEffect(() => {
    if (session && !allowedSet.has(activeModule)) {
      setActiveModule('overview');
    }
  }, [session, allowedSet, activeModule]);

  const groupedNav = useMemo(
    () =>
      NAV_GROUPS.map((group) => ({
        group,
        items: ADMIN_NAV_ITEMS.filter((i) => i.group === group && allowedSet.has(i.id)),
      })).filter((g) => g.items.length > 0),
    [allowedSet]
  );

  const unreadNotifCount = notifications.filter((n) => !n.isRead).length;

  if (authChecking) {
    return (
      <div className="min-h-screen editorial-aura flex items-center justify-center p-6">
        <div className="crm-card px-6 py-5 flex items-center gap-3">
          <div className="w-4 h-4 rounded-full border-2 border-[var(--accent)] border-t-transparent animate-spin" />
          <p className="font-mono text-xs text-[var(--ink-secondary)]">Verifying secure owner session...</p>
        </div>
      </div>
    );
  }

  const handleMarkSingleRead = async (id: string, isRead: boolean) => {
    if (!session) return;
    try {
      await adminApiFetch(`/api/v1/notifications/${id}/read`, {
        method: 'POST',
        token: session.token,
        body: { isRead },
      });
      setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, isRead } : n)));
    } catch {
      // ignore
    }
  };

  if (!session) {
    return (
      <AuthGate
        isDark={isDark}
        isEditorial={themeConfig.preset === 'editorial'}
        videoBackdrop={Boolean(themeConfig.videoBackdrop)}
        onToggleTheme={() => setThemeConfig(createConfigFromPreset(isDark ? 'light' : 'dark', themeConfig))}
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

  const selectModule = (id: AdminModuleId) => {
    if (id !== activeModule) {
      const prevIdx = ADMIN_NAV_ITEMS.findIndex((n) => n.id === activeModule);
      const nextIdx = ADMIN_NAV_ITEMS.findIndex((n) => n.id === id);
      setNavDirection(nextIdx >= 0 && prevIdx >= 0 && nextIdx < prevIdx ? 'back' : 'forward');
    }
    setActiveModule(id);
    setMobileNavOpen(false);
    setQuickOpen(false);
    setNotifOpen(false);
    setProfileOpen(false);
  };

  const renderSidebarNav = (collapsed = false) => (
    <nav className="flex-1 px-2.5 py-4 space-y-4 overflow-y-auto">
      {groupedNav.map(({ group, items }) => (
        <div key={group} className="space-y-1">
          {!collapsed && (
            <p className="px-3 text-[11px] font-bold uppercase tracking-[0.12em] mb-1.5" style={{ color: 'var(--sidebar-muted)' }}>
              {group}
            </p>
          )}
          {items.map((item) => {
            const Icon = MODULE_ICONS[item.id];
            const active = activeModule === item.id;
            return (
              <button
                key={item.id}
                type="button"
                title={collapsed ? item.label : undefined}
                onClick={() => selectModule(item.id)}
                style={
                  active
                    ? { backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }
                    : { color: 'var(--sidebar-ink)' }
                }
                className={`crm-nav-item w-full flex items-center ${collapsed ? 'justify-center px-2' : 'justify-between px-3'} gap-3 py-2.5 rounded-lg text-[14px] cursor-pointer ${
                  active ? 'font-bold' : 'font-semibold opacity-90 hover:opacity-100 hover:bg-[var(--sidebar-hover)]'
                }`}
              >
                <span className="flex items-center gap-3 min-w-0">
                  <Icon className="w-[18px] h-[18px] shrink-0" strokeWidth={active ? 2.4 : 2} />
                  {!collapsed && <span className="truncate">{item.label}</span>}
                </span>
                {!collapsed && active && <span className="crm-dot-pop w-2 h-2 rounded-full bg-[var(--accent)] shrink-0" />}
              </button>
            );
          })}
        </div>
      ))}
    </nav>
  );

  const activeNavMeta = ADMIN_NAV_ITEMS.find((n) => n.id === activeModule);

  return (
    <div className="min-h-screen bg-[var(--bg-page)] text-[var(--ink-primary)] flex">
      {/* Desktop Left Sidebar */}
      <aside
        className={`hidden lg:flex lg:flex-col shrink-0 border-r sticky top-0 h-screen no-print transition-all duration-200 ${
          sidebarCollapsed ? 'w-[68px]' : 'w-64'
        }`}
        style={{ backgroundColor: 'var(--bg-sidebar)', borderColor: 'var(--sidebar-border)' }}
      >
        <div
          className={`py-4 border-b flex items-center ${sidebarCollapsed ? 'justify-center px-2' : 'justify-between px-4'}`}
          style={{ borderColor: 'var(--sidebar-border)' }}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <div
              className="w-9 h-9 rounded-xl text-white flex items-center justify-center font-bold text-sm shadow-sm shrink-0"
              style={{ background: 'linear-gradient(135deg, var(--accent), var(--accent-purple))' }}
            >
              AK
            </div>
            {!sidebarCollapsed && (
              <div className="min-w-0">
                <p
                  className={`truncate ${themeConfig.preset === 'editorial' ? 'editorial-brand text-xl leading-none' : 'text-sm font-bold tracking-tight'}`}
                  style={{ color: 'var(--sidebar-ink)' }}
                >
                  {themeConfig.preset === 'editorial' ? (
                    <>Abhinav<sup className="text-[10px] ml-0.5 align-super">®</sup></>
                  ) : (
                    'Abhinav Kumar'
                  )}
                </p>
                <p className="text-[11px] font-mono truncate" style={{ color: 'var(--sidebar-muted)' }}>
                  Private Admin & CRM OS
                </p>
              </div>
            )}
          </div>
          {!sidebarCollapsed && (
            <button
              type="button"
              onClick={() => setSidebarCollapsed(true)}
              aria-label="Collapse sidebar"
              className="p-1.5 rounded-md hover:bg-[var(--sidebar-hover)] cursor-pointer"
              style={{ color: 'var(--sidebar-muted)' }}
            >
              <PanelLeftClose className="w-4 h-4" />
            </button>
          )}
        </div>

        {sidebarCollapsed && (
          <button
            type="button"
            onClick={() => setSidebarCollapsed(false)}
            aria-label="Expand sidebar"
            className="mx-auto mt-2 p-1.5 rounded-md hover:bg-[var(--sidebar-hover)] cursor-pointer"
            style={{ color: 'var(--sidebar-muted)' }}
          >
            <PanelLeftOpen className="w-4 h-4" />
          </button>
        )}

        {renderSidebarNav(sidebarCollapsed)}

        <div className="p-2.5 border-t space-y-1.5" style={{ borderColor: 'var(--sidebar-border)' }}>
          <a
            href={getPublicSiteUrl()}
            target="_blank"
            rel="noopener noreferrer"
            title="View Public Portfolio"
            className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg border px-2.5 py-2 text-xs font-medium hover:border-[var(--accent)] transition-colors"
            style={{ borderColor: 'var(--sidebar-border)', color: 'var(--sidebar-ink)' }}
          >
            <ExternalLink className="w-3.5 h-3.5 shrink-0" />
            {!sidebarCollapsed && <span>View Portfolio</span>}
          </a>
          <button
            type="button"
            onClick={() => void handleLogout()}
            title="Sign Out"
            className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg px-2.5 py-2 text-xs font-medium text-rose-500 hover:bg-rose-500/10 transition-colors cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5 shrink-0" />
            {!sidebarCollapsed && <span>Sign Out</span>}
          </button>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileNavOpen && (
        <div className="crm-backdrop-fade fixed inset-0 z-50 lg:hidden bg-slate-900/50 backdrop-blur-xs flex no-print">
          <div className="crm-drawer-slide w-80 max-w-[85vw] bg-[var(--bg-sidebar)] border-r border-[var(--border-subtle)] flex flex-col h-full shadow-2xl">
            <div className="px-4 py-4 border-b border-[var(--border-subtle)] flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div
                  className="w-9 h-9 rounded-lg text-white flex items-center justify-center font-bold text-sm shrink-0"
                  style={{ background: 'linear-gradient(135deg, var(--accent), var(--accent-purple))' }}
                >
                  AK
                </div>
                <span className="text-base font-bold text-[var(--ink-primary)]">Admin OS</span>
              </div>
              <button
                type="button"
                aria-label="Close navigation"
                onClick={() => setMobileNavOpen(false)}
                className="p-2 rounded-lg border border-[var(--border-subtle)] text-[var(--ink-primary)]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            {renderSidebarNav()}
            <div className="p-3 border-t space-y-2" style={{ borderColor: 'var(--sidebar-border)' }}>
              <a
                href={getPublicSiteUrl()}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full inline-flex items-center justify-center gap-2 rounded-lg border px-3 py-2.5 text-sm font-semibold hover:border-[var(--accent)] transition-colors"
                style={{ borderColor: 'var(--sidebar-border)', color: 'var(--sidebar-ink)' }}
              >
                <ExternalLink className="w-4 h-4 shrink-0" />
                <span>View Portfolio</span>
              </a>
              <button
                type="button"
                onClick={() => {
                  setMobileNavOpen(false);
                  void handleLogout();
                }}
                className="w-full inline-flex items-center justify-center gap-2 rounded-lg px-3 py-2.5 text-sm font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 transition-colors cursor-pointer"
              >
                <LogOut className="w-4 h-4 shrink-0" />
                <span>Sign Out</span>
              </button>
            </div>
          </div>
          <div className="flex-1" onClick={() => setMobileNavOpen(false)} />
        </div>
      )}

      {/* Main Column */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Navigation Bar */}
        <header className="sticky top-0 z-30 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)]/95 backdrop-blur-md px-3 sm:px-6 h-16 flex items-center justify-between gap-2 sm:gap-3 no-print">
          <div className="flex items-center gap-2 sm:gap-3 flex-1 min-w-0">
            <button
              type="button"
              aria-label="Open menu"
              onClick={() => setMobileNavOpen(true)}
              className="lg:hidden p-2 rounded-lg border border-[var(--border-subtle)] text-[var(--ink-primary)] shrink-0"
            >
              <Menu className="w-4 h-4" />
            </button>

            {/* Global Search Trigger (Ctrl/Cmd + K) */}
            <div ref={searchRef} className="relative flex-1 min-w-0 max-w-md">
              <button
                type="button"
                onClick={() => setGlobalSearchOpen(true)}
                className="w-full min-w-0 overflow-hidden rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] pl-8 sm:pl-9 pr-2.5 sm:pr-3 py-1.5 text-sm text-left text-[var(--ink-muted)] hover:border-[var(--accent)] focus:outline-none flex items-center justify-between gap-2 cursor-pointer"
              >
                <Search className="w-4 h-4 text-[var(--ink-muted)] absolute left-2.5 sm:left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <span className="truncate text-xs sm:text-sm font-medium sm:hidden">Search...</span>
                <span className="truncate text-xs sm:text-sm font-medium hidden sm:inline">Search CRM records, IDs, modules...</span>
                <kbd className="hidden sm:inline-block font-mono text-[10px] px-1.5 py-0.5 rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--ink-muted)] shrink-0">
                  ⌘K
                </kbd>
              </button>
            </div>
            {searchOpen && searchHits.length > 0 && (
              <div className="hidden">
                {searchHits.map((h) => h.id).join(',')}
              </div>
            )}
          </div>

          {/* Right Controls */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {/* Global Vectora AI OS Trigger (Ctrl/Cmd + J) */}
            <button
              type="button"
              onClick={() => {
                setAiDrawerPrompt(null);
                setAiDrawerOpen(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--accent)]/40 bg-[var(--accent-soft)] px-2.5 py-1.5 text-xs font-semibold text-[var(--accent)] hover:border-[var(--accent)] cursor-pointer shrink-0"
              title="Ask Vectora AI OS (Ctrl+J)"
            >
              <Sparkles className="w-3.5 h-3.5 shrink-0" />
              <span className="hidden sm:inline">Ask AI OS</span>
            </button>

            {/* System Health */}
            <button
              type="button"
              onClick={() => void refreshHealth()}
              className={`hidden md:inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[11px] font-mono ${
                health.reachable
                  ? 'border-emerald-300/80 dark:border-emerald-700/60 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-400'
                  : 'border-rose-300 bg-rose-50 dark:bg-rose-950/30 text-rose-700 dark:text-rose-400'
              }`}
              title="API Health Check"
            >
              <span
                className={`w-1.5 h-1.5 rounded-full ${
                  health.reachable ? 'bg-emerald-500' : 'bg-rose-500'
                }`}
              />
              <span>{health.reachable ? 'API Online' : 'API Offline'}</span>
            </button>

            {/* Quick Actions Dropdown */}
            <div className="relative">
              <button
                type="button"
                aria-label="Quick Add"
                onClick={() => {
                  setQuickOpen((v) => !v);
                  setNotifOpen(false);
                  setProfileOpen(false);
                }}
                className="crm-btn-primary py-1.5 px-2.5 sm:px-3 text-xs"
              >
                <Plus className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
                <span className="hidden sm:inline">Quick Add</span>
                <ChevronDown className="w-3 h-3 hidden sm:inline" />
              </button>
              {quickOpen && (
                <div className="crm-modal-enter absolute right-0 mt-1.5 w-48 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] shadow-xl py-1.5 z-40">
                  {[
                    { label: 'New Lead', id: 'leads' as AdminModuleId },
                    { label: 'New Client', id: 'clients' as AdminModuleId },
                    { label: 'New Project', id: 'projects' as AdminModuleId },
                    { label: 'New Task', id: 'tasks' as AdminModuleId },
                    { label: 'New Client Request', id: 'client-requests' as AdminModuleId },
                    { label: 'Create Invoice', id: 'invoices' as AdminModuleId },
                    { label: 'Open Portfolio CMS', id: 'portfolio-cms' as AdminModuleId },
                  ]
                    .filter((item) => allowedSet.has(item.id))
                    .map((item) => (
                    <button
                      key={item.label}
                      type="button"
                      onClick={() => selectModule(item.id)}
                      className="w-full px-3.5 py-2 text-left text-xs font-medium text-[var(--ink-primary)] hover:bg-[var(--accent-soft)]"
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Notifications */}
            <div className="relative">
              <button
                type="button"
                aria-label="Notifications"
                onClick={() => {
                  setNotifOpen((v) => !v);
                  setQuickOpen(false);
                  setProfileOpen(false);
                }}
                className="relative p-2 rounded-lg border border-[var(--border-subtle)] text-[var(--ink-secondary)] hover:border-[var(--accent)]"
              >
                <Bell className="w-4 h-4" />
                {unreadNotifCount > 0 && (
                  <span className="absolute -top-1 -right-1 min-w-[16px] h-4 px-1 rounded-full bg-[var(--accent)] text-white text-[10px] font-bold flex items-center justify-center">
                    {unreadNotifCount}
                  </span>
                )}
              </button>
              {notifOpen && (
                <div className="absolute right-0 mt-1.5 w-80 max-w-[90vw] rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] shadow-xl z-40 overflow-hidden crm-modal-enter">
                  <div className="px-4 py-2.5 border-b border-[var(--border-subtle)] flex items-center justify-between">
                    <span className="text-xs font-bold text-[var(--ink-primary)]">Notifications</span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setNotifFilter((f) => (f === 'all' ? 'unread' : 'all'))}
                        className="text-[10px] font-mono uppercase text-[var(--ink-muted)] hover:text-[var(--ink-primary)] cursor-pointer"
                      >
                        {notifFilter === 'all' ? 'Unread only' : 'Show all'}
                      </button>
                      {unreadNotifCount > 0 && (
                        <button
                          type="button"
                          onClick={() => void handleMarkAllRead()}
                          className="text-[11px] font-medium text-[var(--accent)] flex items-center gap-1 hover:underline cursor-pointer"
                        >
                          <CheckCheck className="w-3.5 h-3.5" /> All read
                        </button>
                      )}
                    </div>
                  </div>
                  <div className="max-h-72 overflow-y-auto divide-y divide-[var(--border-subtle)]">
                    {notifications.filter((n) => notifFilter === 'all' || !n.isRead).length === 0 ? (
                      <p className="p-5 text-center text-xs text-[var(--ink-muted)]">
                        {notifFilter === 'unread' ? 'All caught up — no unread notifications.' : 'No notifications yet.'}
                      </p>
                    ) : (
                      notifications
                        .filter((n) => notifFilter === 'all' || !n.isRead)
                        .slice(0, 12)
                        .map((n) => (
                          <div
                            key={n.id}
                            className={`px-4 py-2.5 text-xs ${n.isRead ? '' : 'bg-[var(--accent-soft)]/50'}`}
                          >
                            <div className="flex items-start justify-between gap-2">
                              <p className="font-semibold text-[var(--ink-primary)]">{n.title}</p>
                              <button
                                type="button"
                                onClick={() => void handleMarkSingleRead(n.id, !n.isRead)}
                                className="text-[10px] text-[var(--accent)] hover:underline shrink-0 cursor-pointer"
                              >
                                {n.isRead ? 'Unread' : 'Read'}
                              </button>
                            </div>
                            <p className="text-[var(--ink-muted)] mt-0.5">{n.body}</p>
                            <p className="font-mono text-[10px] text-[var(--ink-muted)] mt-1">
                              {n.kind} · {formatShortDate(n.createdAt)}
                            </p>
                          </div>
                        ))
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Quick 9-Theme Switcher */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setThemeMenuOpen((v) => !v);
                  setQuickOpen(false);
                  setNotifOpen(false);
                  setProfileOpen(false);
                }}
                aria-label="Choose theme"
                title={`Theme: ${themeConfig.preset}`}
                className="p-2 rounded-lg border border-[var(--border-subtle)] text-[var(--ink-secondary)] hover:border-[var(--accent)] cursor-pointer"
              >
                <Palette className="w-4 h-4" />
              </button>
              {themeMenuOpen && (
                <div className="absolute right-0 mt-1.5 w-56 crm-card shadow-xl p-2 z-40 crm-modal-enter space-y-1">
                  <p className="px-2 pt-1 pb-1 text-[10px] font-mono uppercase tracking-wider text-[var(--ink-muted)]">
                    Switch Theme
                  </p>
                  {THEME_PRESETS.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => {
                        const next = createConfigFromPreset(p.id, themeConfig);
                        void handleSaveThemeToServer(next);
                        setThemeMenuOpen(false);
                      }}
                      className={`w-full px-2.5 py-1.5 rounded-lg text-left text-xs flex items-center justify-between gap-2 cursor-pointer ${
                        themeConfig.preset === p.id
                          ? 'bg-[var(--accent-soft)] text-[var(--accent)] font-semibold'
                          : 'hover:bg-[var(--bg-surface-2)] text-[var(--ink-primary)]'
                      }`}
                    >
                      <span className="flex items-center gap-2">
                        <span
                          className="w-3.5 h-3.5 rounded-full border border-[var(--border-subtle)]"
                          style={{ background: `linear-gradient(135deg, ${p.colors.primary} 50%, ${p.colors.accent} 50%)` }}
                        />
                        {p.name}
                      </span>
                      {themeConfig.preset === p.id && <Check className="w-3 h-3" />}
                    </button>
                  ))}
                  <div className="border-t border-[var(--border-subtle)] pt-1 mt-1">
                    <button
                      type="button"
                      onClick={() => {
                        setThemeMenuOpen(false);
                        selectModule('settings');
                      }}
                      className="w-full px-2.5 py-1.5 rounded-lg text-left text-[11px] font-medium text-[var(--accent)] hover:bg-[var(--accent-soft)] cursor-pointer"
                    >
                      Customize colors & fonts →
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Profile Menu */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setProfileOpen((v) => !v);
                  setQuickOpen(false);
                  setNotifOpen(false);
                }}
                className="flex items-center gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-2.5 py-1.5 text-xs font-medium text-[var(--ink-primary)] hover:border-[var(--accent)]"
              >
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
                <span className="hidden sm:inline max-w-[100px] truncate">{session.username}</span>
                <ChevronDown className="w-3 h-3 text-[var(--ink-muted)]" />
              </button>
              {profileOpen && (
                <div className="crm-modal-enter absolute right-0 mt-1.5 w-52 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] shadow-xl py-1.5 z-40">
                  <div className="px-3.5 py-2 border-b border-[var(--border-subtle)]">
                    <p className="text-xs font-bold text-[var(--ink-primary)] truncate">{displayName}</p>
                    <p className="text-[11px] text-[var(--ink-muted)]">{ROLE_LABELS[userRole]} · Vectora AI CRM</p>
                  </div>
                  {allowedSet.has('settings') && (
                    <button
                      type="button"
                      onClick={() => selectModule('settings')}
                      className="w-full px-3.5 py-2 text-left text-xs text-[var(--ink-primary)] hover:bg-[var(--accent-soft)]"
                    >
                      Settings & Backups
                    </button>
                  )}
                  {allowedSet.has('activity-logs') && (
                    <button
                      type="button"
                      onClick={() => selectModule('activity-logs')}
                      className="w-full px-3.5 py-2 text-left text-xs text-[var(--ink-primary)] hover:bg-[var(--accent-soft)]"
                    >
                      Activity Logs
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => void handleLogout()}
                    className="w-full px-3.5 py-2 text-left text-xs text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30"
                  >
                    Sign Out
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Main Workspace Body */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1440px] w-full mx-auto space-y-5">
          {toast && (
            <div
              className={`crm-toast-enter rounded-xl border px-4 py-2.5 text-xs font-semibold flex items-center justify-between gap-2 ${
                toast.type === 'error'
                  ? 'border-rose-300 dark:border-rose-700/60 bg-rose-50 dark:bg-rose-950/40 text-rose-800 dark:text-rose-300'
                  : 'border-emerald-300 dark:border-emerald-700/60 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300'
              }`}
            >
              <span className="flex items-center gap-2">
                {toast.type === 'error' ? <X className="w-4 h-4 shrink-0" /> : <Check className="w-4 h-4 shrink-0" />} {toast.msg}
              </span>
              <button type="button" onClick={() => setToast(null)}>
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {errorBanner && (
            <div className="crm-toast-enter rounded-xl border border-rose-300 dark:border-rose-700/60 bg-rose-50 dark:bg-rose-950/40 px-4 py-2.5 text-xs font-semibold text-rose-800 dark:text-rose-300 flex items-center justify-between gap-2">
              <span>{errorBanner}</span>
              <button type="button" onClick={() => setErrorBanner(null)}>
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {recoveryBanner && (
            <div className="crm-toast-enter crm-card p-4 border-[var(--accent)]/50 bg-[var(--accent-soft)] space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-mono text-xs uppercase font-bold tracking-[0.12em] text-[var(--accent)]">
                  Vault Activated — Save Your 8 One-Time Recovery Codes
                </p>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      void navigator.clipboard?.writeText(recoveryBanner.join('\n')).then(
                        () => showToast('Recovery codes copied to clipboard.'),
                        () => showToast('Clipboard unavailable; please download instead.', 'error')
                      );
                    }}
                    className="crm-btn-secondary py-1 px-2 text-[11px]"
                  >
                    Copy
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const blob = new Blob(
                        [`Titan OS / Vectora Recovery Codes\nGenerated: ${new Date().toISOString()}\n\n${recoveryBanner.join('\n')}\n`],
                        { type: 'text/plain;charset=utf-8' }
                      );
                      const url = URL.createObjectURL(blob);
                      const a = document.createElement('a');
                      a.href = url;
                      a.download = 'titan-os-recovery-codes.txt';
                      a.click();
                      URL.revokeObjectURL(url);
                    }}
                    className="crm-btn-secondary py-1 px-2 text-[11px]"
                  >
                    Download .txt
                  </button>
                  <button
                    type="button"
                    onClick={() => setRecoveryBanner(null)}
                    className="text-xs text-[var(--ink-secondary)] hover:underline"
                  >
                    Dismiss
                  </button>
                </div>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 font-mono text-xs">
                {recoveryBanner.map((code) => (
                  <span
                    key={code}
                    className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-center font-semibold text-[var(--ink-primary)]"
                  >
                    {code}
                  </span>
                ))}
              </div>
            </div>
          )}

          {/* Active module breadcrumb for subpages */}
          {activeModule !== 'overview' && activeNavMeta && (
            <div key={`bc-${activeModule}`} className="crm-breadcrumb-enter text-xs font-mono text-[var(--ink-muted)] flex items-center gap-1.5 no-print">
              <span>{activeNavMeta.group}</span>
              <span>/</span>
              <span className="text-[var(--ink-primary)] font-bold">{activeNavMeta.label}</span>
            </div>
          )}

          <div
            key={activeModule}
            className={`${navDirection === 'back' ? 'crm-slide-back' : 'crm-slide-forward'} space-y-5`}
          >
          {activeModule === 'overview' && (
            <OverviewModule
              onNavigate={selectModule}
              onRefreshTrigger={overviewRefresh}
              isEditorial={themeConfig.preset === 'editorial'}
              videoBackdrop={Boolean(themeConfig.videoBackdrop)}
              role={userRole}
              displayName={displayName}
              onAskAi={(prompt) => {
                setAiDrawerPrompt(prompt || null);
                setAiDrawerOpen(true);
              }}
            />
          )}

          {activeModule === 'analytics' && (
            <AnalyticsStudioModule onNavigate={selectModule} />
          )}

          {activeModule === 'ai-os' && (
            <AiOsWorkspace
              role={userRole}
              contextModule={activeModule}
              onApprovalsChanged={() => setOverviewRefresh((n) => n + 1)}
            />
          )}

          {activeModule === 'reports' && <ReportsModule />}

          {activeModule === 'leads' && (
            <LeadsCrmModule onDataChanged={() => setOverviewRefresh((n) => n + 1)} />
          )}

          {activeModule === 'companies' && <CompaniesModule onToast={showToast} />}
          {activeModule === 'contacts' && <ContactsModule />}
          {activeModule === 'clients' && <ClientsModule />}
          {activeModule === 'deals' && <DealsModule />}
          {activeModule === 'follow-ups' && <FollowUpsModule onToast={showToast} />}
          {activeModule === 'custom-fields' && <CustomFieldsModule onToast={showToast} />}
          {activeModule === 'campaigns' && <CampaignsModule />}
          {activeModule === 'projects' && <ProjectsModule />}
          {activeModule === 'services' && <ServicesModule />}
          {activeModule === 'communications' && <CommunicationsModule />}
          {activeModule === 'proposals' && <ProposalsDocumentsModule />}
          {activeModule === 'invoices' && <InvoicesModule />}
          {activeModule === 'tasks' && <TasksMeetingsModule />}
          {activeModule === 'client-requests' && <ClientRequestsModule />}
          {activeModule === 'team' && <TeamModule role={userRole} />}
          {activeModule === 'content' && <ContentManagementModule />}
          {activeModule === 'knowledge-base' && <KnowledgeBaseModule />}
          {activeModule === 'integrations-hub' && (
            <IntegrationsHubModule
              sessionToken={session.token}
              isDark={isDark}
              onToast={(msg, type) => showToast(msg, type)}
            />
          )}
          {activeModule === 'automation-center' && (
            <AutomationCenterModule
              sessionToken={session.token}
              isDark={isDark}
              onToast={(msg, type) => showToast(msg, type)}
            />
          )}
          {activeModule === 'ai-agents' && (
            <AiAgentsModule
              sessionToken={session.token}
              isDark={isDark}
              onToast={(msg, type) => showToast(msg, type)}
            />
          )}
          {activeModule === 'mcp-server' && (
            <McpServerModule
              sessionToken={session.token}
              isDark={isDark}
              onToast={(msg, type) => showToast(msg, type)}
            />
          )}
          {activeModule === 'api-webhooks' && (
            <ApiWebhooksModule
              sessionToken={session.token}
              isDark={isDark}
              onToast={(msg, type) => showToast(msg, type)}
            />
          )}
          {activeModule === 'execution-monitor' && (
            <ExecutionMonitorModule
              sessionToken={session.token}
              isDark={isDark}
              onToast={(msg, type) => showToast(msg, type)}
            />
          )}
          {activeModule === 'activity-logs' && <ActivityLogsModule />}

          {activeModule === 'portfolio-cms' && (
            <div className="space-y-5">
              <div className="flex flex-wrap items-end justify-between gap-3">
                <div>
                  <h2 className="text-2xl font-bold text-[var(--ink-primary)]">Portfolio CMS</h2>
                  <p className="text-sm text-[var(--ink-muted)]">
                    Edit your public portfolio without changing source code. Changes go live only after you click Publish Live.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {draft && (
                    <button
                      type="button"
                      onClick={() => setPreviewOpen(true)}
                      className="crm-btn-secondary text-xs"
                    >
                      <Eye className="w-3.5 h-3.5" /> Preview Draft
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={!dirty || saving || !draft}
                    onClick={() => void handleSaveDraft()}
                    className="crm-btn-secondary text-xs"
                  >
                    <Save className="w-3.5 h-3.5" /> {saving ? 'Saving...' : dirty ? 'Save Draft' : 'Draft Saved'}
                  </button>
                  <button
                    type="button"
                    disabled={publishing || !draft}
                    onClick={() => void handlePublishLive()}
                    className="crm-btn-primary text-xs"
                  >
                    <Globe className="w-3.5 h-3.5" /> {publishing ? 'Publishing...' : 'Publish Live'}
                  </button>
                </div>
              </div>

              <div className="flex flex-wrap gap-1.5 border-b border-[var(--border-subtle)] pb-2">
                {CMS_SUB_TABS.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setCmsSubTab(t.id)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                      cmsSubTab === t.id
                        ? 'bg-[var(--accent)] text-white'
                        : 'bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>

              {loading || !draft ? (
                <div className="crm-card p-10 text-center text-xs text-[var(--ink-muted)]">
                  Loading portfolio content...
                </div>
              ) : (
                <div key={cmsSubTab} className="crm-slide-forward space-y-5">
                  {cmsSubTab === 'profile' && (
                    <ProfileAndHeroEditor
                      draft={draft}
                      onChange={updateDraft}
                      onPickMedia={openMediaPicker}
                    />
                  )}
                  {cmsSubTab === 'projects' && (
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
                  {cmsSubTab === 'journey' && (
                    <JourneyAndLearningEditor draft={draft} onChange={updateDraft} />
                  )}
                  {cmsSubTab === 'ventures' && (
                    <VenturesAndNowEditor draft={draft} onChange={updateDraft} />
                  )}
                  {cmsSubTab === 'skills' && (
                    <SkillsNotesSocialEditor draft={draft} onChange={updateDraft} />
                  )}
                  {cmsSubTab === 'sections' && (
                    <SectionsAndSeoEditor draft={draft} onChange={updateDraft} />
                  )}
                </div>
              )}
            </div>
          )}

          {activeModule === 'media' && (
            <div className="space-y-4">
              <div>
                <h2 className="text-2xl font-bold text-[var(--ink-primary)]">Files & Media Library</h2>
                <p className="text-sm text-[var(--ink-muted)]">
                  Upload, resize, edit alt text, and reuse images across your portfolio and CRM.
                </p>
              </div>
              {dashboard ? (
                <MediaLibraryPanel
                  token={session.token}
                  media={dashboard.media}
                  onMediaChange={handleMediaChange}
                />
              ) : (
                <div className="crm-card p-10 text-center text-xs text-[var(--ink-muted)]">
                  Loading media library...
                </div>
              )}
            </div>
          )}

          {activeModule === 'settings' && (
            dashboard && draft ? (
              <SettingsModule
                token={session.token}
                content={draft}
                security={dashboard.security}
                auditLogs={dashboard.auditLogs}
                signInLogs={dashboard.signInLogs}
                themeConfig={themeConfig}
                onThemeChange={setThemeConfig}
                onThemeSave={handleSaveThemeToServer}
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
            ) : (
              <div className="crm-card p-10 text-center text-xs text-[var(--ink-muted)]">
                Loading security settings...
              </div>
            )
          )}
          </div>
        </main>
      </div>

      {/* Global Command Search Modal (Ctrl/Cmd + K) */}
      <GlobalSearchModal
        open={globalSearchOpen}
        onClose={() => setGlobalSearchOpen(false)}
        onNavigate={selectModule}
        allowedModules={session.allowedModules}
      />

      {/* Central Vectora AI OS Slide-Over Drawer (Ctrl/Cmd + J) */}
      <GlobalAiDrawer
        open={aiDrawerOpen}
        onClose={() => setAiDrawerOpen(false)}
        contextModule={activeModule}
        role={userRole}
        initialPrompt={aiDrawerPrompt}
        onClearInitialPrompt={() => setAiDrawerPrompt(null)}
        onOpenWorkspace={() => {
          setAiDrawerOpen(false);
          selectModule('ai-os');
        }}
        onProposalDecided={() => setOverviewRefresh((n) => n + 1)}
      />

      {/* Media Picker Modal */}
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

      {/* Visitor Preview Modal */}
      {draft && (
        <VisitorPreviewModal
          open={previewOpen}
          content={draft}
          onClose={() => setPreviewOpen(false)}
        />
      )}
    </div>
  );
}

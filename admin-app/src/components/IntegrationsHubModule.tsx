import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  AlertCircle,
  CheckCircle2,
  ExternalLink,
  Eye,
  KeyRound,
  Link2,
  Loader2,
  LogOut,
  Mail,
  Plug,
  RefreshCw,
  Search,
  Send,
  Settings,
  Shield,
  Trash2,
  X,
} from 'lucide-react';
import { moduleApiFetch as adminApiFetch } from './moduleApiFetch';
import { getApiBaseUrl } from '../api';
import { formatShortDate } from '../crmTypes';
import { GoogleSignInButton } from './GoogleSignInButton';
import {
  type LiveToolResult,
  connectWithGoogle,
  disconnectGoogleSession,
  fetchLiveGoogleToolData,
  getGoogleAccessToken,
  initGoogleWorkspaceAuth,
  isGoogleToolId,
  sendGmailMessage,
} from '../lib/googleWorkspaceAuth';

export type IntegrationsSubsection =
  | 'all'
  | 'connected'
  | 'available'
  | 'google_workspace'
  | 'communication'
  | 'notes_productivity'
  | 'developer_tools'
  | 'ai_providers'
  | 'cloud_storage'
  | 'activity'
  | 'settings';

interface ConnectedAccountItem {
  id: string;
  integrationId: string;
  accountName: string;
  accountEmail: string;
  status: string;
  grantedScopes: string[];
  syncEnabled: boolean;
  syncIntervalMinutes: number;
  lastSyncAt: string | null;
  lastActivityAt: string | null;
  lastError: string;
  connectedAt: string | null;
  credentialType?: string;
  maskedPreview?: string;
}

interface IntegrationItem {
  id: string;
  name: string;
  slug: string;
  category: string;
  categoryLabel: string;
  secondaryCategories?: string[];
  description: string;
  authType: 'oauth2' | 'api_key' | 'server_env' | 'webhook' | 'unsupported';
  capabilities: string[];
  defaultScopes: string[];
  docsUrl: string;
  supportsMultiAccount: boolean;
  isOfficiallySupported: boolean;
  availabilityNote: string;
  status: string;
  oauthConfigured: boolean;
  envConfigured: boolean;
  connectedAccounts: ConnectedAccountItem[];
  connectedCount: number;
  credentialFields?: Array<{
    key: string;
    label: string;
    type: 'text' | 'password';
    placeholder: string;
    required: boolean;
  }>;
}

interface ActivityLogRow {
  id: string;
  integrationId: string;
  actor: string;
  action: string;
  status: string;
  detail: string;
  createdAt: string;
}

interface PermissionRow {
  id: string;
  capability: string;
  isAllowed: boolean;
  requiresApproval: boolean;
}

const SUBSECTIONS: Array<{ id: IntegrationsSubsection; label: string }> = [
  { id: 'all', label: 'All Integrations' },
  { id: 'connected', label: 'Connected Accounts' },
  { id: 'available', label: 'Available Apps' },
  { id: 'google_workspace', label: 'Google Workspace' },
  { id: 'communication', label: 'Communication Apps' },
  { id: 'notes_productivity', label: 'Notes & Productivity' },
  { id: 'developer_tools', label: 'Developer Tools' },
  { id: 'ai_providers', label: 'AI Providers' },
  { id: 'cloud_storage', label: 'Storage & Files' },
  { id: 'activity', label: 'Integration Activity' },
  { id: 'settings', label: 'Connection Settings' },
];

function StatusBadge({ status }: { status: string }) {
  const styles: Record<string, string> = {
    connected: 'bg-emerald-500/12 text-emerald-700 border-emerald-500/25',
    not_connected: 'bg-slate-500/10 text-slate-600 border-slate-500/20',
    permission_required: 'bg-amber-500/12 text-amber-700 border-amber-500/25',
    connection_error: 'bg-rose-500/12 text-rose-700 border-rose-500/25',
    temporarily_unavailable: 'bg-zinc-500/12 text-zinc-600 border-zinc-500/25',
    available: 'bg-blue-500/10 text-blue-700 border-blue-500/20',
  };
  const labels: Record<string, string> = {
    connected: 'Connected',
    not_connected: 'Not Connected',
    permission_required: 'Permission Required',
    connection_error: 'Connection Error',
    temporarily_unavailable: 'Unavailable',
    available: 'Available',
  };
  return (
    <span className={`inline-flex items-center px-2 py-0.5 text-[11px] font-medium rounded border ${styles[status] || styles.not_connected}`}>
      {labels[status] || status}
    </span>
  );
}

export function IntegrationsHubModule({
  sessionToken,
  isDark,
  onToast,
}: {
  sessionToken: string;
  isDark: boolean;
  onToast: (msg: string, type?: 'success' | 'error') => void;
}) {
  const [sub, setSub] = useState<IntegrationsSubsection>('all');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [items, setItems] = useState<IntegrationItem[]>([]);
  const [accounts, setAccounts] = useState<ConnectedAccountItem[]>([]);
  const [activityLogs, setActivityLogs] = useState<ActivityLogRow[]>([]);
  const [summary, setSummary] = useState({ total: 0, connectedApps: 0, connectedAccounts: 0, errors: 0 });
  const [testingId, setTestingId] = useState<string | null>(null);
  const [checkingHealth, setCheckingHealth] = useState(false);

  // Connect modal state
  const [connectTarget, setConnectTarget] = useState<IntegrationItem | null>(null);
  const [acctName, setAcctName] = useState('');
  const [acctEmail, setAcctEmail] = useState('');
  const [credInputs, setCredInputs] = useState<Record<string, string>>({});
  const [savingConnect, setSavingConnect] = useState(false);

  // Permissions modal
  const [permTarget, setPermTarget] = useState<ConnectedAccountItem | null>(null);
  const [perms, setPerms] = useState<PermissionRow[]>([]);

  // Direct Google Workspace client-side session state (access token cached strictly in memory)
  const [googleUserEmail, setGoogleUserEmail] = useState<string | null>(null);
  const [googleUserName, setGoogleUserName] = useState<string | null>(null);
  const [googleHasLiveToken, setGoogleHasLiveToken] = useState(false);
  const [googleConnecting, setGoogleConnecting] = useState(false);
  const [googleConnectingId, setGoogleConnectingId] = useState<string | null>(null);

  // Live Google Tool Inspector modal
  const [inspectTarget, setInspectTarget] = useState<IntegrationItem | null>(null);
  const [inspectLoading, setInspectLoading] = useState(false);
  const [inspectResult, setInspectResult] = useState<LiveToolResult | null>(null);

  // Gmail compose + mandatory explicit confirmation dialog before sending
  const [showCompose, setShowCompose] = useState(false);
  const [mailTo, setMailTo] = useState('');
  const [mailSubject, setMailSubject] = useState('');
  const [mailBody, setMailBody] = useState('');
  const [confirmSendOpen, setConfirmSendOpen] = useState(false);
  const [sendingMail, setSendingMail] = useState(false);

  // Custom disconnect confirmation modal (replaces window.confirm)
  const [disconnectTarget, setDisconnectTarget] = useState<{ id: string; name: string } | null>(null);
  const [disconnecting, setDisconnecting] = useState(false);

  const popupRef = useRef<Window | null>(null);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [catRes, acctRes, actRes] = await Promise.all([
        adminApiFetch<{ integrations: IntegrationItem[]; summary: typeof summary }>(
          '/api/v1/integrations/catalog',
          {},
          sessionToken
        ),
        adminApiFetch<{ accounts: ConnectedAccountItem[] }>('/api/v1/integrations/accounts', {}, sessionToken),
        adminApiFetch<{ activityLogs: ActivityLogRow[] }>('/api/v1/integrations/activity', {}, sessionToken),
      ]);
      setItems(catRes.integrations || []);
      setSummary(catRes.summary || { total: 0, connectedApps: 0, connectedAccounts: 0, errors: 0 });
      setAccounts(acctRes.accounts || []);
      setActivityLogs(actRes.activityLogs || []);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to load Integrations Hub', 'error');
    } finally {
      setLoading(false);
    }
  }, [sessionToken, onToast]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  useEffect(() => {
    const unsubscribe = initGoogleWorkspaceAuth(
      (user) => {
        setGoogleUserEmail(user.email || null);
        setGoogleUserName(user.displayName || user.email || null);
        setGoogleHasLiveToken(Boolean(getGoogleAccessToken()));
      },
      () => {
        setGoogleUserEmail(null);
        setGoogleUserName(null);
        setGoogleHasLiveToken(false);
      }
    );
    return unsubscribe;
  }, []);

  // Listen strictly for same-origin OAuth popup messages
  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (event.origin !== window.location.origin) return;
      if (!popupRef.current || event.source !== popupRef.current) return;
      if (event.data?.type === 'OAUTH_AUTH_SUCCESS') {
        popupRef.current = null;
        onToast(event.data.detail || 'Account connected via OAuth 2.0.', 'success');
        loadAll();
      } else if (event.data?.type === 'OAUTH_AUTH_ERROR') {
        popupRef.current = null;
        onToast(event.data.error || 'OAuth authorization failed.', 'error');
      }
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [loadAll, onToast]);

  const cardBg = isDark ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200';
  const mutedText = isDark ? 'text-slate-400' : 'text-slate-500';
  const headingText = isDark ? 'text-slate-100' : 'text-slate-900';

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((item) => {
      if (sub === 'available' && item.status === 'connected') return false;
      if (
        ['google_workspace', 'communication', 'notes_productivity', 'developer_tools', 'ai_providers', 'cloud_storage'].includes(sub)
      ) {
        const matchesPrimary = item.category === sub;
        const matchesSec = item.secondaryCategories?.includes(sub);
        if (!matchesPrimary && !matchesSec) return false;
      }
      if (q) {
        const hay = `${item.name} ${item.description} ${item.capabilities.join(' ')}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [items, sub, search]);

  const openConnect = (item: IntegrationItem) => {
    setConnectTarget(item);
    setAcctName(`${item.name} ${item.connectedAccounts.length > 0 ? `#${item.connectedAccounts.length + 1}` : 'Account'}`);
    setAcctEmail('');
    setCredInputs({});
  };

  const handleStartOAuth = async (item: IntegrationItem) => {
    try {
      const res = await adminApiFetch<{ url: string }>(
        `/api/v1/integrations/oauth/${encodeURIComponent(item.id)}/start?accountName=${encodeURIComponent(acctName || item.name)}`,
        {},
        sessionToken
      );
      const popup = window.open(res.url, 'oauth_connect_popup', 'width=620,height=720');
      if (!popup) {
        onToast('Allow popups to complete official OAuth 2.0 authorization.', 'error');
        return;
      }
      popupRef.current = popup;
      setConnectTarget(null);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'OAuth not configured for this provider yet.', 'error');
    }
  };

  const handleSaveCredentials = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!connectTarget) return;
    setSavingConnect(true);
    try {
      const res = await adminApiFetch<{ verified: boolean; message: string }>(
        '/api/v1/integrations/accounts',
        {
          method: 'POST',
          body: JSON.stringify({
            integrationId: connectTarget.id,
            accountName: acctName.trim() || connectTarget.name,
            accountEmail: acctEmail.trim() || undefined,
            credentials: credInputs,
          }),
        },
        sessionToken
      );
      onToast(res.message || (res.verified ? 'Verified and connected!' : 'Saved credentials.'), res.verified ? 'success' : 'error');
      setConnectTarget(null);
      await loadAll();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to save credentials.', 'error');
    } finally {
      setSavingConnect(false);
    }
  };

  const handleGoogleDirectConnect = async (integrationIds?: string[]) => {
    const key = integrationIds?.length === 1 ? integrationIds[0] : '__all__';
    setGoogleConnecting(true);
    setGoogleConnectingId(key);
    try {
      const { user, accessToken } = await connectWithGoogle();
      setGoogleUserEmail(user.email || null);
      setGoogleUserName(user.displayName || user.email || null);
      setGoogleHasLiveToken(true);

      const res = await adminApiFetch<{
        ok: boolean;
        email: string;
        connectedTools: Array<{ integrationId: string }>;
        missingTools: string[];
      }>(
        '/api/v1/integrations/google-workspace/connect',
        {
          method: 'POST',
          headers: { 'X-Google-Access-Token': accessToken },
          body: {
            integrationIds,
            accountLabel: acctName.trim() || user.displayName || user.email || undefined,
          },
        },
        sessionToken
      );

      const count = res.connectedTools?.length || 0;
      onToast(
        count > 0
          ? `Connected ${count} Google tool${count > 1 ? 's' : ''} for ${res.email}.`
          : `Signed in as ${res.email}.`,
        'success'
      );
      setConnectTarget(null);
      await loadAll();

      if (inspectTarget && isGoogleToolId(inspectTarget.id)) {
        setInspectLoading(true);
        const live = await fetchLiveGoogleToolData(inspectTarget.id, accessToken);
        setInspectResult(live);
        setInspectLoading(false);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Google sign-in was cancelled or blocked.';
      onToast(
        /popup-closed-by-user|cancelled/i.test(msg)
          ? 'Google sign-in was cancelled. Try again when ready.'
          : msg,
        'error'
      );
    } finally {
      setGoogleConnecting(false);
      setGoogleConnectingId(null);
    }
  };

  const handleGoogleDisconnectSession = async () => {
    await disconnectGoogleSession();
    setGoogleUserEmail(null);
    setGoogleUserName(null);
    setGoogleHasLiveToken(false);
    setInspectResult(null);
    onToast('Signed out of the live Google session.', 'success');
  };

  const openLiveInspector = async (item: IntegrationItem) => {
    setInspectTarget(item);
    setShowCompose(false);
    setInspectResult(null);

    if (isGoogleToolId(item.id)) {
      const token = getGoogleAccessToken();
      if (!token) {
        setInspectResult({
          ok: false,
          needsReauth: true,
          summary: '',
          items: [],
          error: 'Click "Continue with Google" to start a live session and view your data.',
        });
        return;
      }
      setInspectLoading(true);
      const res = await fetchLiveGoogleToolData(item.id, token);
      if (res.needsReauth) setGoogleHasLiveToken(false);
      setInspectResult(res);
      setInspectLoading(false);
      return;
    }

    const acct = item.connectedAccounts.find((a) => a.status === 'connected') || item.connectedAccounts[0];
    if (!acct) {
      setInspectResult({
        ok: false,
        summary: '',
        items: [],
        error: `Connect a ${item.name} account first to inspect live data.`,
      });
      return;
    }
    setInspectLoading(true);
    try {
      const res = await adminApiFetch<LiveToolResult>(
        `/api/v1/integrations/accounts/${acct.id}/live-preview`,
        {},
        sessionToken
      );
      setInspectResult(res);
    } catch (err) {
      setInspectResult({
        ok: false,
        summary: '',
        items: [],
        error: err instanceof Error ? err.message : `Failed to load live ${item.name} data.`,
      });
    } finally {
      setInspectLoading(false);
    }
  };

  const refreshLiveInspector = async () => {
    if (!inspectTarget) return;
    await openLiveInspector(inspectTarget);
  };

  const handleConfirmSendMail = async () => {
    const token = getGoogleAccessToken();
    if (!token) {
      setConfirmSendOpen(false);
      setGoogleHasLiveToken(false);
      onToast('Google session expired. Click "Continue with Google" to reconnect.', 'error');
      return;
    }
    setSendingMail(true);
    try {
      await sendGmailMessage(token, { to: mailTo, subject: mailSubject, body: mailBody });
      setConfirmSendOpen(false);
      setShowCompose(false);
      setMailTo('');
      setMailSubject('');
      setMailBody('');
      onToast('Email sent via Gmail.', 'success');
      await refreshLiveInspector();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to send email.', 'error');
    } finally {
      setSendingMail(false);
    }
  };

  const handleTestAccount = async (acctId: string) => {
    setTestingId(acctId);
    try {
      const gToken = getGoogleAccessToken();
      const res = await adminApiFetch<{ ok: boolean; detail: string; needsReauth?: boolean }>(
        `/api/v1/integrations/accounts/${acctId}/test`,
        {
          method: 'POST',
          headers: gToken ? { 'X-Google-Access-Token': gToken } : undefined,
        },
        sessionToken
      );
      if (res.needsReauth) setGoogleHasLiveToken(false);
      onToast(res.detail, res.ok ? 'success' : 'error');
      await loadAll();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Connection test failed.', 'error');
    } finally {
      setTestingId(null);
    }
  };

  const handleDisconnect = (acctId: string, name: string) => {
    setDisconnectTarget({ id: acctId, name });
  };

  const confirmDisconnectAccount = async () => {
    if (!disconnectTarget) return;
    setDisconnecting(true);
    try {
      await adminApiFetch(`/api/v1/integrations/accounts/${disconnectTarget.id}`, { method: 'DELETE' }, sessionToken);
      onToast(`Disconnected ${disconnectTarget.name}.`, 'success');
      setDisconnectTarget(null);
      await loadAll();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to disconnect.', 'error');
    } finally {
      setDisconnecting(false);
    }
  };

  const openPermissions = async (acct: ConnectedAccountItem) => {
    setPermTarget(acct);
    try {
      const res = await adminApiFetch<{ permissions: PermissionRow[] }>(
        `/api/v1/integrations/accounts/${acct.id}/permissions`,
        {},
        sessionToken
      );
      setPerms(res.permissions || []);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to load permissions.', 'error');
    }
  };

  const togglePermission = async (p: PermissionRow, field: 'isAllowed' | 'requiresApproval') => {
    if (!permTarget) return;
    const next = { ...p, [field]: !p[field] };
    try {
      await adminApiFetch(
        `/api/v1/integrations/accounts/${permTarget.id}/permissions/${p.id}`,
        { method: 'PUT', body: JSON.stringify({ isAllowed: next.isAllowed, requiresApproval: next.requiresApproval }) },
        sessionToken
      );
      setPerms((prev) => prev.map((row) => (row.id === p.id ? next : row)));
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to update permission.', 'error');
    }
  };

  const handleExportSafeConfig = async () => {
    try {
      const data = await adminApiFetch<Record<string, unknown>>('/api/v1/integrations/export-config', {}, sessionToken);
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'integrations-config-no-secrets.json';
      a.click();
      URL.revokeObjectURL(url);
      onToast('Exported safe integration config (no secrets).', 'success');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Export failed.', 'error');
    }
  };

  const handleHealthCheck = async () => {
    setCheckingHealth(true);
    try {
      const res = await adminApiFetch<{
        ok: boolean;
        checked?: number;
        healthy?: number;
        failed?: number;
        results?: Array<{ ok: boolean }>;
      }>('/api/v1/integrations/health-check', { method: 'POST' }, sessionToken);
      const total = res.checked ?? res.results?.length ?? 0;
      const healthy = res.healthy ?? res.results?.filter((r) => r.ok).length ?? 0;
      onToast(
        total === 0 ? 'No connected accounts to check.' : `Health check: ${healthy}/${total} connected accounts healthy.`,
        total > 0 && healthy < total ? 'error' : 'success'
      );
      await loadAll();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Health check failed.', 'error');
    } finally {
      setCheckingHealth(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Header & KPIs */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className={`text-xl font-semibold tracking-tight ${headingText}`}>Integrations Hub</h2>
          <p className={`text-xs mt-0.5 ${mutedText}`}>
            Connect external apps via official OAuth 2.0 or AES-256-GCM encrypted API tokens. Multi-account ready, zero fake statuses.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={checkingHealth}
            onClick={handleHealthCheck}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border transition cursor-pointer ${cardBg} ${headingText} hover:opacity-80 disabled:opacity-60`}
          >
            <Activity className={`w-3.5 h-3.5 ${checkingHealth ? 'animate-pulse' : ''}`} />
            {checkingHealth ? 'Checking...' : 'Run Health Check'}
          </button>
          <button
            type="button"
            onClick={handleExportSafeConfig}
            className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition ${cardBg} ${headingText} hover:opacity-80`}
          >
            Export Config (Safe)
          </button>
          <button
            type="button"
            onClick={loadAll}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-slate-900 text-white hover:bg-slate-800 dark:bg-blue-600 dark:hover:bg-blue-500"
          >
            <RefreshCw className="w-3.5 h-3.5" /> Refresh
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {[
          { label: 'Unique Apps', value: summary.total, icon: Plug },
          { label: 'Connected Apps', value: summary.connectedApps, icon: CheckCircle2 },
          { label: 'Connected Accounts', value: summary.connectedAccounts, icon: Link2 },
          { label: 'Errors', value: summary.errors, icon: AlertCircle },
        ].map((kpi) => (
          <div key={kpi.label} className={`rounded-xl border p-4 ${cardBg}`}>
            <div className="flex items-center justify-between">
              <span className={`text-xs ${mutedText}`}>{kpi.label}</span>
              <kpi.icon className={`w-4 h-4 ${mutedText}`} />
            </div>
            <div className={`text-2xl font-semibold mt-1 tabular-nums ${headingText}`}>{kpi.value}</div>
          </div>
        ))}
      </div>

      {/* Direct Google Workspace Sign-In Banner */}
      {(sub === 'all' || sub === 'available' || sub === 'connected' || sub === 'google_workspace') && (
        <div
          className={`rounded-xl border p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 ${
            isDark
              ? 'bg-slate-900/90 border-blue-500/30'
              : 'bg-gradient-to-r from-blue-50/80 via-white to-emerald-50/60 border-blue-200/80'
          }`}
        >
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className={`text-sm font-semibold ${headingText}`}>
                {googleHasLiveToken && googleUserEmail
                  ? `Google Connected: ${googleUserName || googleUserEmail}`
                  : 'Connect Google Workspace Tools Directly'}
              </h3>
              {googleHasLiveToken && (
                <span className="inline-flex items-center px-2 py-0.5 text-[10px] font-medium rounded border bg-emerald-500/12 text-emerald-700 border-emerald-500/25">
                  Live session active
                </span>
              )}
            </div>
            <p className={`text-xs leading-relaxed max-w-2xl ${mutedText}`}>
              {googleHasLiveToken && googleUserEmail
                ? `Active in-memory session for ${googleUserEmail}. Open any Google tool card to inspect live data or add another Google account.`
                : 'Sign in directly with Google to connect Gmail, Google Drive, Google Calendar, Google Contacts, Google Sheets, and Google Docs with permission — no manual API keys required.'}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <GoogleSignInButton
              label={googleHasLiveToken ? 'Switch / Add Google Account' : 'Continue with Google'}
              loading={googleConnecting && googleConnectingId === '__all__'}
              isDark={isDark}
              onClick={() => handleGoogleDirectConnect()}
            />
            {googleHasLiveToken && (
              <button
                type="button"
                onClick={handleGoogleDisconnectSession}
                className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border transition cursor-pointer ${cardBg} ${mutedText} hover:text-rose-600`}
              >
                <LogOut className="w-3.5 h-3.5" /> End Session
              </button>
            )}
          </div>
        </div>
      )}

      {/* Subsection Navigation */}
      <div className="flex flex-wrap gap-1.5 border-b pb-3 border-slate-200 dark:border-slate-800">
        {SUBSECTIONS.map((tab) => {
          const active = sub === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSub(tab.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-lg transition ${
                active
                  ? 'bg-slate-900 text-white dark:bg-blue-600'
                  : isDark
                    ? 'text-slate-300 hover:bg-slate-800'
                    : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Connected Accounts View */}
      {sub === 'connected' && (
        <div className={`rounded-xl border overflow-hidden ${cardBg}`}>
          <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
            <h3 className={`text-sm font-semibold ${headingText}`}>Connected Accounts ({accounts.length})</h3>
            <span className={`text-xs ${mutedText}`}>Never stores account passwords</span>
          </div>
          {accounts.length === 0 ? (
            <div className={`p-10 text-center text-sm ${mutedText}`}>
              No external accounts connected yet. Open Available Apps to authorize Gmail, GitHub, Notion, Slack, or other providers.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className={isDark ? 'bg-slate-800/60 text-slate-300' : 'bg-slate-50 text-slate-600'}>
                  <tr>
                    <th className="px-4 py-2.5">App / Account</th>
                    <th className="px-4 py-2.5">Status</th>
                    <th className="px-4 py-2.5">Key Preview</th>
                    <th className="px-4 py-2.5">Last Activity</th>
                    <th className="px-4 py-2.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                  {accounts.map((a) => (
                    <tr key={a.id}>
                      <td className="px-4 py-3">
                        <div className={`font-medium ${headingText}`}>{a.accountName}</div>
                        <div className={mutedText}>{a.integrationId}{a.accountEmail ? ` • ${a.accountEmail}` : ''}</div>
                        {a.lastError && <div className="text-[11px] text-rose-600 mt-0.5">{a.lastError}</div>}
                      </td>
                      <td className="px-4 py-3"><StatusBadge status={a.status} /></td>
                      <td className="px-4 py-3 font-mono text-[11px]">{a.maskedPreview || '—'}</td>
                      <td className={`px-4 py-3 ${mutedText}`}>{a.lastActivityAt ? formatShortDate(a.lastActivityAt) : '—'}</td>
                      <td className="px-4 py-3 text-right space-x-1.5 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => handleTestAccount(a.id)}
                          disabled={testingId === a.id}
                          className={`px-2 py-1 rounded border text-[11px] font-medium ${cardBg}`}
                        >
                          {testingId === a.id ? 'Testing...' : 'Test'}
                        </button>
                        <button
                          type="button"
                          onClick={() => openPermissions(a)}
                          className={`px-2 py-1 rounded border text-[11px] font-medium ${cardBg}`}
                        >
                          <Shield className="w-3 h-3 inline mr-1" />Permissions
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDisconnect(a.id, a.accountName)}
                          className="px-2 py-1 rounded border border-rose-500/30 text-rose-600 text-[11px] font-medium hover:bg-rose-500/10"
                        >
                          <Trash2 className="w-3 h-3 inline" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Activity View */}
      {sub === 'activity' && (
        <div className={`rounded-xl border overflow-hidden ${cardBg}`}>
          <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex items-center gap-2">
            <Activity className="w-4 h-4" />
            <h3 className={`text-sm font-semibold ${headingText}`}>Integration Activity Logs</h3>
          </div>
          {activityLogs.length === 0 ? (
            <div className={`p-8 text-center text-sm ${mutedText}`}>No integration activity recorded yet.</div>
          ) : (
            <div className="divide-y divide-slate-200 dark:divide-slate-800 max-h-[520px] overflow-y-auto">
              {activityLogs.map((log) => (
                <div key={log.id} className="px-4 py-3 flex items-start justify-between gap-4 text-xs">
                  <div>
                    <div className={`font-medium ${headingText}`}>
                      {log.integrationId} • {log.action}
                    </div>
                    <div className={`mt-0.5 ${mutedText}`}>{log.detail}</div>
                  </div>
                  <div className={`shrink-0 text-right ${mutedText}`}>
                    <div>{log.status}</div>
                    <div>{formatShortDate(log.createdAt)}</div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Connection Settings View */}
      {sub === 'settings' && (
        <div className={`rounded-xl border p-5 space-y-3 ${cardBg}`}>
          <div className="flex items-center gap-2">
            <Settings className="w-4 h-4" />
            <h3 className={`text-sm font-semibold ${headingText}`}>Security & Connection Policies</h3>
          </div>
          <ul className={`text-xs space-y-2 list-disc pl-5 ${mutedText}`}>
            <li>All stored API keys and OAuth tokens are encrypted at rest with AES-256-GCM in PostgreSQL (<code>integration_credentials</code>).</li>
            <li>Raw credentials and tokens are never returned to the browser or included in workflow JSON exports or execution logs.</li>
            <li>Google Gemini is strictly server-managed via <code>GEMINI_API_KEY</code> — never entered in client UI forms.</li>
            <li>OAuth 2.0 callback URL: <code>{`${getApiBaseUrl() || (typeof window !== 'undefined' ? window.location.origin : '')}/auth/callback`}</code> (supports single-use CSRF state & cookie nonce verification).</li>
            <li>Account passwords are never requested or accepted by this CRM.</li>
          </ul>
        </div>
      )}

      {/* Catalog Grid */}
      {sub !== 'connected' && sub !== 'activity' && sub !== 'settings' && (
        <>
          <div className="relative max-w-md">
            <Search className={`w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 ${mutedText}`} />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search apps or capabilities..."
              className={`w-full pl-9 pr-3 py-2 text-xs rounded-lg border outline-none ${cardBg} ${headingText}`}
            />
          </div>

          {loading ? (
            <div className="py-12 flex justify-center">
              <Loader2 className="w-5 h-5 animate-spin text-slate-400" />
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
              {filteredItems.map((item) => (
                <div key={item.id} className={`rounded-xl border p-4 flex flex-col justify-between gap-3 ${cardBg}`}>
                  <div className="space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h4 className={`text-sm font-semibold ${headingText}`}>{item.name}</h4>
                        <span className={`text-[11px] ${mutedText}`}>{item.categoryLabel}</span>
                      </div>
                      <StatusBadge status={item.status} />
                    </div>
                    <p className={`text-xs leading-relaxed ${mutedText}`}>{item.description}</p>
                    <div className="flex flex-wrap gap-1 pt-1">
                      {item.capabilities.slice(0, 4).map((cap) => (
                        <span
                          key={cap}
                          className={`text-[10px] px-1.5 py-0.5 rounded border ${isDark ? 'border-slate-700 text-slate-300' : 'border-slate-200 text-slate-600'}`}
                        >
                          {cap}
                        </span>
                      ))}
                    </div>
                    {item.availabilityNote && (
                      <p className={`text-[11px] italic ${item.isOfficiallySupported ? mutedText : 'text-amber-600'}`}>
                        {item.availabilityNote}
                      </p>
                    )}
                    {item.connectedCount > 0 && (
                      <div className="text-[11px] font-medium text-emerald-600">
                        {item.connectedCount} connected account{item.connectedCount > 1 ? 's' : ''}
                      </div>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
                    <a
                      href={item.docsUrl}
                      target="_blank"
                      rel="noreferrer"
                      className={`inline-flex items-center gap-1 text-[11px] ${mutedText} hover:underline`}
                    >
                      Docs <ExternalLink className="w-3 h-3" />
                    </a>
                    {item.authType === 'server_env' ? (
                      <span className={`text-[11px] font-medium ${mutedText}`}>Server-managed</span>
                    ) : item.authType === 'unsupported' ? (
                      <span className="text-[11px] text-amber-600 font-medium">Enterprise Only</span>
                    ) : isGoogleToolId(item.id) ? (
                      <div className="flex flex-wrap items-center gap-1.5">
                        {item.connectedCount > 0 && (
                          <button
                            type="button"
                            onClick={() => openLiveInspector(item)}
                            className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-medium rounded-lg border cursor-pointer ${cardBg} ${headingText} hover:opacity-80`}
                          >
                            <Eye className="w-3 h-3" /> Live Data
                          </button>
                        )}
                        <GoogleSignInButton
                          compact
                          label={item.connectedCount > 0 ? 'Add Google' : 'Continue with Google'}
                          loading={googleConnecting && googleConnectingId === item.id}
                          isDark={isDark}
                          onClick={() => handleGoogleDirectConnect([item.id])}
                        />
                      </div>
                    ) : (
                      <div className="flex flex-wrap items-center gap-1.5">
                        {item.connectedCount > 0 && (
                          <button
                            type="button"
                            onClick={() => openLiveInspector(item)}
                            className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-medium rounded-lg border cursor-pointer ${cardBg} ${headingText} hover:opacity-80`}
                          >
                            <Eye className="w-3 h-3" /> Live Data
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => openConnect(item)}
                          className="px-2.5 py-1.5 text-[11px] font-medium rounded-lg bg-slate-900 text-white hover:bg-slate-800 dark:bg-blue-600 dark:hover:bg-blue-500 cursor-pointer"
                        >
                          {item.connectedCount > 0 ? 'Add Account' : 'Connect Account'}
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </>
      )}

      {/* Connect Account Modal (mobile-safe!) */}
      {connectTarget && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-start sm:items-center justify-center p-4 overflow-y-auto">
          <div className={`w-full max-w-lg rounded-2xl border shadow-xl max-h-[88dvh] overflow-y-auto my-auto ${cardBg}`}>
            <div className="flex items-center justify-between p-4 border-b border-slate-200 dark:border-slate-800">
              <div>
                <h3 className={`text-sm font-semibold ${headingText}`}>Connect {connectTarget.name}</h3>
                <p className={`text-[11px] ${mutedText}`}>Encrypted with AES-256-GCM. Never enter account passwords.</p>
              </div>
              <button type="button" onClick={() => setConnectTarget(null)} className="p-1 rounded hover:bg-slate-100 dark:hover:bg-slate-800">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSaveCredentials} className="p-4 space-y-3">
              <div>
                <label className={`block text-[11px] font-medium mb-1 ${headingText}`}>Account Label</label>
                <input
                  type="text"
                  required
                  value={acctName}
                  onChange={(e) => setAcctName(e.target.value)}
                  placeholder="e.g. Business Gmail, Personal GitHub"
                  className={`w-full px-3 py-2 text-xs rounded-lg border ${cardBg} ${headingText}`}
                />
              </div>

              <div>
                <label className={`block text-[11px] font-medium mb-1 ${headingText}`}>Account Email (optional)</label>
                <input
                  type="email"
                  value={acctEmail}
                  onChange={(e) => setAcctEmail(e.target.value)}
                  placeholder="you@company.com"
                  className={`w-full px-3 py-2 text-xs rounded-lg border ${cardBg} ${headingText}`}
                />
              </div>

              {connectTarget.authType === 'oauth2' && (
                isGoogleToolId(connectTarget.id) ? (
                  <div className={`rounded-lg border p-3.5 text-xs space-y-2.5 ${isDark ? 'border-slate-700 bg-slate-800/50' : 'border-blue-200/80 bg-blue-50/50'}`}>
                    <div className="flex items-center justify-between">
                      <span className="font-medium">Direct Google Sign-In</span>
                      <span className="text-emerald-600 font-medium">Ready</span>
                    </div>
                    <p className={`text-[11px] leading-relaxed ${mutedText}`}>
                      Connects {connectTarget.name} directly using your Google account with permission. No manual API keys or passwords needed.
                    </p>
                    <GoogleSignInButton
                      fullWidth
                      label="Continue with Google"
                      loading={googleConnecting && googleConnectingId === connectTarget.id}
                      isDark={isDark}
                      onClick={() => handleGoogleDirectConnect([connectTarget.id])}
                    />
                  </div>
                ) : (
                  <div className={`rounded-lg border p-3 text-xs space-y-2 ${isDark ? 'border-slate-700 bg-slate-800/50' : 'border-slate-200 bg-slate-50'}`}>
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-medium">Official OAuth 2.0</span>
                      <span className={connectTarget.oauthConfigured ? 'text-emerald-600 font-medium' : 'text-slate-500'}>
                        {connectTarget.oauthConfigured ? 'OAuth Ready' : 'Use token below'}
                      </span>
                    </div>
                    {connectTarget.oauthConfigured ? (
                      <button
                        type="button"
                        onClick={() => handleStartOAuth(connectTarget)}
                        className="w-full px-3 py-2 rounded-lg bg-blue-600 text-white text-xs font-medium hover:bg-blue-500 cursor-pointer"
                      >
                        Continue with {connectTarget.name}
                      </button>
                    ) : (
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-[11px]">
                        <span className={mutedText}>
                          Connect instantly using your {connectTarget.name} API token below — encrypted at rest.
                        </span>
                        <a
                          href={connectTarget.docsUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 text-blue-600 hover:underline shrink-0 font-medium"
                        >
                          Get Token <ExternalLink className="w-3 h-3" />
                        </a>
                      </div>
                    )}
                  </div>
                )
              )}

              {connectTarget.credentialFields && connectTarget.credentialFields.length > 0 ? (
                <div className="space-y-3 pt-2 border-t border-slate-200 dark:border-slate-800">
                  <div className={`flex items-center gap-1.5 text-[11px] font-medium ${headingText}`}>
                    <KeyRound className="w-3.5 h-3.5" /> API Token / Credential Configuration
                  </div>
                  {connectTarget.credentialFields.map((f) => (
                    <div key={f.key}>
                      <label className={`block text-[11px] font-medium mb-1 ${headingText}`}>{f.label}</label>
                      <input
                        type={f.type}
                        required={f.required}
                        value={credInputs[f.key] || ''}
                        onChange={(e) => setCredInputs((prev) => ({ ...prev, [f.key]: e.target.value }))}
                        placeholder={f.placeholder}
                        className={`w-full px-3 py-2 text-xs rounded-lg border font-mono ${cardBg} ${headingText}`}
                      />
                    </div>
                  ))}
                  <div className="flex justify-end gap-2 pt-2">
                    <button
                      type="button"
                      onClick={() => setConnectTarget(null)}
                      className={`px-3 py-1.5 text-xs rounded-lg border ${cardBg}`}
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={savingConnect}
                      className="px-3 py-1.5 text-xs font-medium rounded-lg bg-slate-900 text-white hover:bg-slate-800 dark:bg-blue-600"
                    >
                      {savingConnect ? 'Verifying...' : 'Save & Verify'}
                    </button>
                  </div>
                </div>
              ) : (
                <div className="flex justify-end pt-2 border-t border-slate-200 dark:border-slate-800">
                  <button
                    type="button"
                    onClick={() => setConnectTarget(null)}
                    className={`px-3 py-1.5 text-xs rounded-lg border ${cardBg}`}
                  >
                    Cancel
                  </button>
                </div>
              )}
            </form>
          </div>
        </div>
      )}

      {/* Permissions Modal */}
      {permTarget && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-start sm:items-center justify-center p-4 overflow-y-auto">
          <div className={`w-full max-w-md rounded-2xl border shadow-xl max-h-[88dvh] overflow-y-auto my-auto ${cardBg}`}>
            <div className="flex items-center justify-between p-4 border-b border-slate-200 dark:border-slate-800">
              <h3 className={`text-sm font-semibold ${headingText}`}>Permissions — {permTarget.accountName}</h3>
              <button type="button" onClick={() => setPermTarget(null)} className="p-1"><X className="w-4 h-4" /></button>
            </div>
            <div className="p-4 space-y-2">
              {perms.length === 0 ? (
                <p className={`text-xs ${mutedText}`}>No granular capabilities configured for this account.</p>
              ) : (
                perms.map((p) => (
                  <div key={p.id} className={`flex items-center justify-between p-2.5 rounded-lg border text-xs ${isDark ? 'border-slate-800' : 'border-slate-200'}`}>
                    <span className={headingText}>{p.capability}</span>
                    <div className="flex items-center gap-3">
                      <label className="flex items-center gap-1 cursor-pointer">
                        <input type="checkbox" checked={p.isAllowed} onChange={() => togglePermission(p, 'isAllowed')} />
                        Allow
                      </label>
                      <label className="flex items-center gap-1 cursor-pointer">
                        <input type="checkbox" checked={p.requiresApproval} onChange={() => togglePermission(p, 'requiresApproval')} />
                        Approve
                      </label>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
      {/* Live Tool Inspector Modal (Google Workspace + Notion/GitHub/Slack/etc.) */}
      {inspectTarget && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-start sm:items-center justify-center p-4 overflow-y-auto">
          <div className={`w-full max-w-2xl rounded-2xl border shadow-xl max-h-[88dvh] overflow-y-auto my-auto ${cardBg}`}>
            <div className="flex items-center justify-between p-4 border-b border-slate-200 dark:border-slate-800">
              <div>
                <h3 className={`text-sm font-semibold ${headingText}`}>{inspectTarget.name} — Live Data</h3>
                <p className={`text-[11px] ${mutedText}`}>
                  {isGoogleToolId(inspectTarget.id)
                    ? googleUserEmail
                      ? `Connected as ${googleUserEmail}`
                      : 'Live Google session required'
                    : inspectTarget.connectedAccounts[0]?.accountEmail || inspectTarget.connectedAccounts[0]?.accountName || 'Connected account'}
                </p>
              </div>
              <div className="flex items-center gap-2">
                {inspectTarget.id === 'gmail' && googleHasLiveToken && (
                  <button
                    type="button"
                    onClick={() => setShowCompose((prev) => !prev)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-medium rounded-lg bg-blue-600 text-white hover:bg-blue-500 cursor-pointer"
                  >
                    <Mail className="w-3.5 h-3.5" /> {showCompose ? 'Back to Inbox' : 'Compose'}
                  </button>
                )}
                <button
                  type="button"
                  onClick={refreshLiveInspector}
                  disabled={inspectLoading}
                  className={`p-1.5 rounded-lg border cursor-pointer ${cardBg}`}
                  aria-label="Refresh live data"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${inspectLoading ? 'animate-spin' : ''}`} />
                </button>
                <button type="button" onClick={() => setInspectTarget(null)} className="p-1 rounded hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer">
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="p-4 space-y-4">
              {showCompose && inspectTarget.id === 'gmail' ? (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    setConfirmSendOpen(true);
                  }}
                  className="space-y-3"
                >
                  <div>
                    <label className={`block text-[11px] font-medium mb-1 ${headingText}`}>To</label>
                    <input
                      type="email"
                      required
                      value={mailTo}
                      onChange={(e) => setMailTo(e.target.value)}
                      placeholder="recipient@example.com"
                      className={`w-full px-3 py-2 text-xs rounded-lg border ${cardBg} ${headingText}`}
                    />
                  </div>
                  <div>
                    <label className={`block text-[11px] font-medium mb-1 ${headingText}`}>Subject</label>
                    <input
                      type="text"
                      required
                      value={mailSubject}
                      onChange={(e) => setMailSubject(e.target.value)}
                      placeholder="Subject line"
                      className={`w-full px-3 py-2 text-xs rounded-lg border ${cardBg} ${headingText}`}
                    />
                  </div>
                  <div>
                    <label className={`block text-[11px] font-medium mb-1 ${headingText}`}>Message</label>
                    <textarea
                      required
                      rows={5}
                      value={mailBody}
                      onChange={(e) => setMailBody(e.target.value)}
                      placeholder="Write your message..."
                      className={`w-full px-3 py-2 text-xs rounded-lg border ${cardBg} ${headingText}`}
                    />
                  </div>
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setShowCompose(false)}
                      className={`px-3 py-1.5 text-xs rounded-lg border cursor-pointer ${cardBg}`}
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-slate-900 text-white hover:bg-slate-800 dark:bg-blue-600 cursor-pointer"
                    >
                      <Send className="w-3.5 h-3.5" /> Review & Send
                    </button>
                  </div>
                </form>
              ) : inspectLoading ? (
                <div className="space-y-2.5">
                  {[1, 2, 3].map((n) => (
                    <div key={n} className={`h-14 rounded-lg border animate-pulse ${isDark ? 'bg-slate-800/60 border-slate-700' : 'bg-slate-100 border-slate-200'}`} />
                  ))}
                </div>
              ) : inspectResult && !inspectResult.ok ? (
                <div className={`rounded-xl border p-5 text-center space-y-3 ${isDark ? 'border-amber-500/30 bg-amber-500/5' : 'border-amber-200 bg-amber-50/70'}`}>
                  <p className={`text-xs ${headingText}`}>{inspectResult.error}</p>
                  {isGoogleToolId(inspectTarget.id) ? (
                    <GoogleSignInButton
                      label="Continue with Google"
                      loading={googleConnecting}
                      isDark={isDark}
                      onClick={() => handleGoogleDirectConnect([inspectTarget.id])}
                    />
                  ) : (
                    <button
                      type="button"
                      onClick={refreshLiveInspector}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border cursor-pointer ${cardBg}`}
                    >
                      <RefreshCw className="w-3.5 h-3.5" /> Retry
                    </button>
                  )}
                </div>
              ) : inspectResult && inspectResult.items.length === 0 ? (
                <div className={`p-8 text-center text-xs ${mutedText}`}>{inspectResult.summary || 'No items found.'}</div>
              ) : inspectResult ? (
                <div className="space-y-2">
                  <p className={`text-[11px] ${mutedText}`}>{inspectResult.summary}</p>
                  <div className={`divide-y rounded-xl border overflow-hidden ${isDark ? 'divide-slate-800 border-slate-800' : 'divide-slate-200 border-slate-200'}`}>
                    {inspectResult.items.map((item) => (
                      <div key={item.id} className="p-3 flex items-start justify-between gap-3 text-xs">
                        <div className="min-w-0">
                          <div className={`font-medium truncate ${headingText}`}>{item.title}</div>
                          <div className={`text-[11px] truncate ${mutedText}`}>{item.subtitle}</div>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          {item.meta && <span className={`text-[11px] ${mutedText}`}>{item.meta}</span>}
                          {item.url && (
                            <a
                              href={item.url}
                              target="_blank"
                              rel="noreferrer"
                              className="p-1 rounded hover:bg-slate-100 dark:hover:bg-slate-800 text-blue-600"
                              aria-label="Open in Google"
                            >
                              <ExternalLink className="w-3.5 h-3.5" />
                            </a>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              ) : null}
            </div>
          </div>
        </div>
      )}

      {/* Mandatory explicit confirmation dialog before sending an email via Gmail */}
      {confirmSendOpen && (
        <div className="fixed inset-0 z-[60] bg-black/60 flex items-center justify-center p-4">
          <div className={`w-full max-w-md rounded-2xl border shadow-2xl p-5 space-y-4 ${cardBg}`}>
            <div className="space-y-1">
              <h4 className={`text-sm font-semibold ${headingText}`}>Send this email via Gmail?</h4>
              <p className={`text-xs ${mutedText}`}>
                Please confirm the recipient and message before sending from {googleUserEmail || 'your Google account'}.
              </p>
            </div>
            <div className={`rounded-lg border p-3 text-xs space-y-1 ${isDark ? 'border-slate-700 bg-slate-800/50' : 'border-slate-200 bg-slate-50'}`}>
              <div><span className="font-medium">To:</span> {mailTo}</div>
              <div><span className="font-medium">Subject:</span> {mailSubject}</div>
              <div className={`pt-1 whitespace-pre-wrap max-h-32 overflow-y-auto ${mutedText}`}>{mailBody}</div>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                disabled={sendingMail}
                onClick={() => setConfirmSendOpen(false)}
                className={`px-3 py-1.5 text-xs rounded-lg border cursor-pointer ${cardBg}`}
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={sendingMail}
                onClick={handleConfirmSendMail}
                className="px-3.5 py-1.5 text-xs font-medium rounded-lg bg-blue-600 text-white hover:bg-blue-500 disabled:opacity-60 cursor-pointer"
              >
                {sendingMail ? 'Sending...' : 'Confirm & Send'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Disconnect Account Confirmation Modal */}
      {disconnectTarget && (
        <div className="fixed inset-0 z-[60] bg-black/60 flex items-center justify-center p-4">
          <div className={`w-full max-w-sm rounded-2xl border shadow-2xl p-5 space-y-4 ${cardBg}`}>
            <div className="space-y-1">
              <h4 className={`text-sm font-semibold ${headingText}`}>Disconnect Account?</h4>
              <p className={`text-xs ${mutedText}`}>
                Remove &ldquo;{disconnectTarget.name}&rdquo; from your Connected Accounts and clear its stored configuration?
              </p>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                disabled={disconnecting}
                onClick={() => setDisconnectTarget(null)}
                className={`px-3 py-1.5 text-xs rounded-lg border cursor-pointer ${cardBg}`}
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={disconnecting}
                onClick={confirmDisconnectAccount}
                className="px-3.5 py-1.5 text-xs font-medium rounded-lg bg-rose-600 text-white hover:bg-rose-500 disabled:opacity-60 cursor-pointer"
              >
                {disconnecting ? 'Disconnecting...' : 'Disconnect'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

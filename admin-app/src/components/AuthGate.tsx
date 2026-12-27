import React, { useEffect, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Check,
  Copy,
  KeyRound,
  Lock,
  Moon,
  RefreshCw,
  ShieldCheck,
  SlidersHorizontal,
  Sun,
} from 'lucide-react';
import {
  adminApiFetch,
  checkBackendHealth,
  getApiBaseUrl,
  readConnectionSettings,
  resetConnectionSettings,
  saveConnectionSettings,
  type StoredAdminSession,
} from '../api';
import { EDITORIAL_FALLBACK_BG, EDITORIAL_VIDEO_URL } from '../theme';
import type { BackendHealthStatus } from '../types';

interface AuthGateProps {
  isDark: boolean;
  isEditorial?: boolean;
  videoBackdrop?: boolean;
  onToggleTheme: () => void;
  onAuthenticated: (session: StoredAdminSession, freshRecoveryCodes?: string[]) => void;
}

interface AuthStatusResponse {
  configured: boolean;
  setupRequired: boolean;
  authMode: 'vault' | 'env';
  twoFactorRequired?: boolean;
  passwordResetSupported?: boolean;
}

export const AuthGate: React.FC<AuthGateProps> = ({
  isDark,
  isEditorial = false,
  videoBackdrop = false,
  onToggleTheme,
  onAuthenticated,
}) => {
  const [loadingStatus, setLoadingStatus] = useState(true);
  const [setupRequired, setSetupRequired] = useState(false);
  const [authMode, setAuthMode] = useState<'vault' | 'env'>('vault');
  const [health, setHealth] = useState<BackendHealthStatus>({ reachable: true });
  const [error, setError] = useState<string | null>(null);
  const [lockoutSec, setLockoutSec] = useState<number>(0);

  // Setup state (Username + Password only)
  const [setupUsername, setSetupUsername] = useState('abhinav');
  const [setupPassword, setSetupPassword] = useState('');
  const [setupConfirmPassword, setSetupConfirmPassword] = useState('');

  // Login / Forgot Password state
  const [authView, setAuthView] = useState<'login' | 'forgot'>('login');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [forgotUsername, setForgotUsername] = useState('');
  const [forgotRecoveryCode, setForgotRecoveryCode] = useState('');
  const [forgotNewPassword, setForgotNewPassword] = useState('');
  const [forgotConfirmPassword, setForgotConfirmPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Connection & Domain Settings panel
  const [showConnPanel, setShowConnPanel] = useState(false);
  const initialConn = readConnectionSettings();
  const [connApiBase, setConnApiBase] = useState(initialConn.apiBaseUrl);
  const [connPublicUrl, setConnPublicUrl] = useState(initialConn.publicSiteUrl);
  const [connAdminOrigin, setConnAdminOrigin] = useState(initialConn.adminOrigin);
  const [connSavedNotice, setConnSavedNotice] = useState<string | null>(null);
  const [copiedEnv, setCopiedEnv] = useState(false);

  const loadStatusAndHealth = async () => {
    setLoadingStatus(true);
    setError(null);
    const h = await checkBackendHealth();
    setHealth(h);
    if (!h.reachable) {
      setError(`Shared backend (${getApiBaseUrl() || window.location.origin}) is currently unreachable.`);
      setLoadingStatus(false);
      return;
    }
    try {
      const data = await adminApiFetch<AuthStatusResponse>('/api/admin/auth/status');
      setSetupRequired(Boolean(data.setupRequired));
      setAuthMode(data.authMode === 'env' ? 'env' : 'vault');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to reach admin authentication server.');
    } finally {
      setLoadingStatus(false);
    }
  };

  useEffect(() => {
    void loadStatusAndHealth();
  }, []);

  useEffect(() => {
    if (lockoutSec <= 0) return;
    const id = window.setInterval(() => {
      setLockoutSec((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(id);
  }, [lockoutSec]);

  const handleSetupSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (setupPassword !== setupConfirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    setSubmitting(true);
    try {
      const data = await adminApiFetch<{
        token: string;
        username: string;
        displayName?: string;
        role?: StoredAdminSession['role'];
        allowedModules?: string[];
        expiresAt: number;
        recoveryCodes: string[];
      }>('/api/admin/auth/setup-init', {
        method: 'POST',
        body: { username: setupUsername.trim(), password: setupPassword },
      });
      onAuthenticated(
        {
          token: data.token,
          username: data.username,
          displayName: data.displayName || data.username,
          role: data.role || 'owner',
          allowedModules: data.allowedModules,
          expiresAt: data.expiresAt,
        },
        data.recoveryCodes
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not initialize Studio Console.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (lockoutSec > 0) return;
    setError(null);
    setSubmitting(true);
    try {
      const data = await adminApiFetch<{
        token: string;
        username: string;
        displayName?: string;
        role?: StoredAdminSession['role'];
        allowedModules?: string[];
        expiresAt: number;
      }>('/api/admin/auth/login', {
        method: 'POST',
        body: { username: username.trim(), password },
      });
      onAuthenticated({
        token: data.token,
        username: data.username,
        displayName: data.displayName || data.username,
        role: data.role || 'owner',
        allowedModules: data.allowedModules,
        expiresAt: data.expiresAt,
      });
      setPassword('');
    } catch (err) {
      const apiErr = err as Error & { retryAfterSec?: number; lockedOut?: boolean };
      if (apiErr.lockedOut && apiErr.retryAfterSec) {
        setLockoutSec(apiErr.retryAfterSec);
      }
      setError(apiErr.message || 'Authentication failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleForgotSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (lockoutSec > 0) return;
    setError(null);
    if (forgotNewPassword !== forgotConfirmPassword) {
      setError('New passwords do not match.');
      return;
    }
    setSubmitting(true);
    try {
      const data = await adminApiFetch<{
        token: string;
        username: string;
        displayName?: string;
        role?: StoredAdminSession['role'];
        allowedModules?: string[];
        expiresAt: number;
      }>('/api/admin/auth/forgot-password', {
        method: 'POST',
        body: {
          username: forgotUsername.trim(),
          recoveryCode: forgotRecoveryCode.trim(),
          newPassword: forgotNewPassword,
        },
      });
      onAuthenticated({
        token: data.token,
        username: data.username,
        displayName: data.displayName || data.username,
        role: data.role || 'owner',
        allowedModules: data.allowedModules,
        expiresAt: data.expiresAt,
      });
    } catch (err) {
      const apiErr = err as Error & { retryAfterSec?: number; lockedOut?: boolean };
      if (apiErr.lockedOut && apiErr.retryAfterSec) {
        setLockoutSec(apiErr.retryAfterSec);
      }
      setError(apiErr.message || 'Password reset failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="relative min-h-screen editorial-aura flex flex-col justify-between px-4 sm:px-6 py-6 sm:py-10 overflow-hidden"
      style={isEditorial ? { backgroundColor: EDITORIAL_FALLBACK_BG } : undefined}
    >
      {isEditorial && videoBackdrop && (
        <>
          <video
            className="absolute inset-0 w-full h-full object-cover pointer-events-none"
            src={EDITORIAL_VIDEO_URL}
            autoPlay
            muted
            loop
            playsInline
            preload="auto"
            aria-hidden="true"
          />
          <div
            aria-hidden="true"
            className="absolute inset-0 pointer-events-none"
            style={{
              background:
                'linear-gradient(180deg, rgba(0, 0, 0, 0.20) 0%, rgba(0, 0, 0, 0.14) 100%), radial-gradient(75% 75% at 50% 50%, rgba(255, 255, 255, 0.84) 0%, rgba(244, 247, 250, 0.56) 62%, rgba(244, 247, 250, 0.34) 100%)',
            }}
          />
        </>
      )}

      <div className="relative z-10 max-w-5xl w-full mx-auto flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          {isEditorial ? (
            <span className="editorial-brand text-[30px] leading-none text-[#0f172a]">
              Abhinav<sup className="text-[13px] ml-0.5 align-super">®</sup>
            </span>
          ) : (
            <>
              <div className="w-8 h-8 rounded-full border border-[var(--accent-gold)]/45 bg-[var(--accent-gold-bg)] flex items-center justify-center text-[var(--accent-gold)]">
                <ShieldCheck className="w-4 h-4" />
              </div>
              <div>
                <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-[var(--accent-gold)]">
                  Abhinav Studio Console
                </p>
                <p className="text-xs text-[var(--ink-muted)]">
                  Private CMS &amp; Operations Suite
                </p>
              </div>
            </>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setShowConnPanel((prev) => !prev);
              setConnSavedNotice(null);
            }}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border text-[11px] font-mono transition-colors ${
              showConnPanel
                ? 'border-[var(--accent-gold)] bg-[var(--accent-gold-bg)] text-[var(--accent-gold)]'
                : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--ink-primary)] hover:border-[var(--accent-gold)]'
            }`}
          >
            <SlidersHorizontal className="w-3 h-3" />
            Connection &amp; Env
          </button>

          <button
            type="button"
            onClick={() => void loadStatusAndHealth()}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-full border text-[11px] font-mono backdrop-blur-sm ${
              health.reachable
                ? isEditorial && videoBackdrop
                  ? 'border-emerald-600/35 bg-white/85 text-emerald-700'
                  : 'border-emerald-500/35 bg-emerald-500/10 text-emerald-400'
                : isEditorial && videoBackdrop
                  ? 'border-rose-600/35 bg-white/85 text-rose-700'
                  : 'border-rose-500/40 bg-rose-500/10 text-rose-400'
            }`}
            title="Check shared backend API health"
          >
            <Activity className="w-3 h-3" />
            {health.reachable
              ? `API Online${health.latencyMs !== undefined ? ` · ${health.latencyMs}ms` : ''}`
              : 'API Offline'}
          </button>

          <button
            type="button"
            onClick={onToggleTheme}
            aria-label="Toggle theme"
            className="w-9 h-9 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] flex items-center justify-center text-[var(--ink-primary)] hover:border-[var(--accent-gold)] transition-colors"
          >
            {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>
        </div>
      </div>

      {showConnPanel && (
        <div className="relative z-10 max-w-lg w-full mx-auto mt-5 rounded-3xl border border-[var(--accent-gold)]/40 bg-[var(--bg-surface)]/95 backdrop-blur-xl p-5 sm:p-6 shadow-xl space-y-4">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-[var(--accent-gold)]">
                Shared Backend &amp; Domain Setup
              </p>
              <h2 className="font-serif-editorial text-2xl text-[var(--ink-primary)]">
                Connection <span className="italic text-[var(--accent-gold)]">Settings.</span>
              </h2>
            </div>
            <button
              type="button"
              onClick={() => setShowConnPanel(false)}
              className="text-xs font-mono text-[var(--ink-muted)] hover:text-[var(--ink-primary)]"
            >
              Close
            </button>
          </div>

          <div className="space-y-3">
            <div>
              <label className="block font-mono text-[10px] uppercase tracking-[0.16em] text-[var(--ink-muted)] mb-1">
                1. Shared Backend API URL (VITE_API_BASE_URL)
              </label>
              <input
                type="url"
                value={connApiBase}
                onChange={(e) => setConnApiBase(e.target.value)}
                placeholder="https://your-backend-url.run.app (leave empty for same origin)"
                className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3.5 py-2 text-xs text-[var(--ink-primary)] focus:outline-none focus:border-[var(--accent-gold)]"
              />
            </div>

            <div>
              <label className="block font-mono text-[10px] uppercase tracking-[0.16em] text-[var(--ink-muted)] mb-1">
                2. Public Portfolio Site URL (VITE_PUBLIC_SITE_URL)
              </label>
              <input
                type="url"
                value={connPublicUrl}
                onChange={(e) => setConnPublicUrl(e.target.value)}
                placeholder="https://yourdomain.com"
                className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3.5 py-2 text-xs text-[var(--ink-primary)] focus:outline-none focus:border-[var(--accent-gold)]"
              />
            </div>

            <div>
              <label className="block font-mono text-[10px] uppercase tracking-[0.16em] text-[var(--ink-muted)] mb-1">
                3. Standalone Admin Domain (ADMIN_ORIGIN)
              </label>
              <input
                type="url"
                value={connAdminOrigin}
                onChange={(e) => setConnAdminOrigin(e.target.value)}
                placeholder="https://admin.yourdomain.com"
                className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3.5 py-2 text-xs text-[var(--ink-primary)] focus:outline-none focus:border-[var(--accent-gold)]"
              />
            </div>
          </div>

          {connSavedNotice && (
            <p className="text-xs text-emerald-400 font-mono">{connSavedNotice}</p>
          )}

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                saveConnectionSettings({
                  apiBaseUrl: connApiBase,
                  publicSiteUrl: connPublicUrl,
                  adminOrigin: connAdminOrigin,
                });
                setConnSavedNotice('Saved connection URLs and re-tested backend health.');
                void loadStatusAndHealth();
              }}
              className="rounded-full bg-[var(--accent-gold)] text-[#141418] px-4 py-2 text-xs font-semibold hover:opacity-90"
            >
              Save &amp; Test Connection
            </button>
            <button
              type="button"
              onClick={async () => {
                const snippet = [
                  '# Standalone Admin App (admin-app/.env)',
                  `VITE_API_BASE_URL="${connApiBase || window.location.origin}"`,
                  `VITE_PUBLIC_SITE_URL="${connPublicUrl || window.location.origin}"`,
                  '',
                  '# Shared Backend (root .env / Secrets)',
                  `ADMIN_ORIGIN="${connAdminOrigin || window.location.origin}"`,
                ].join('\n');
                try {
                  await navigator.clipboard.writeText(snippet);
                  setCopiedEnv(true);
                  window.setTimeout(() => setCopiedEnv(false), 2000);
                } catch {
                  // ignore clipboard failure
                }
              }}
              className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-strong)] px-3.5 py-2 text-xs text-[var(--ink-primary)] hover:border-[var(--accent-gold)]"
            >
              {copiedEnv ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
              {copiedEnv ? 'Copied .env' : 'Copy .env Snippet'}
            </button>
            <button
              type="button"
              onClick={() => {
                resetConnectionSettings();
                setConnApiBase('');
                setConnPublicUrl('');
                setConnAdminOrigin(window.location.origin);
                setConnSavedNotice('Reset to automatic same-origin defaults.');
                void loadStatusAndHealth();
              }}
              className="rounded-full border border-[var(--border-subtle)] px-3 py-2 text-xs text-[var(--ink-muted)] hover:text-[var(--ink-primary)]"
            >
              Reset
            </button>
          </div>
          <p className="font-mono text-[10px] text-[var(--ink-muted)] leading-relaxed">
            Keep private secrets (ADMIN_SESSION_SECRET, optional ADMIN_API_KEY) only in your hosting provider&apos;s Secrets panel — never in public app variables.
          </p>
        </div>
      )}

      <div className={`relative z-10 max-w-lg w-full mx-auto my-8 ${isEditorial ? 'editorial-fade-rise editorial-delay-0' : ''}`}>
        <div className={`rounded-3xl border border-[var(--border-subtle)] backdrop-blur-xl p-6 sm:p-9 ${isEditorial ? 'bg-white/90 shadow-[0_24px_64px_rgba(15,23,42,0.16)]' : 'bg-[var(--bg-surface)]/95 shadow-[0_28px_80px_rgba(0,0,0,0.45)]'}`}>
          <div className="flex items-center gap-2.5 mb-5">
            <div className="w-10 h-10 rounded-full border border-[var(--accent-gold)]/45 bg-[var(--accent-gold-bg)] flex items-center justify-center text-[var(--accent-gold)]">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <p className="font-mono text-[10px] uppercase tracking-[0.22em] text-[var(--accent-gold)]">
                Username + Password · Recovery Reset
              </p>
              <h1 className={`font-serif-editorial leading-tight text-[var(--ink-primary)] ${isEditorial ? 'text-3xl sm:text-4xl tracking-[-0.03em]' : 'text-2xl sm:text-3xl'}`}>
                {setupRequired
                  ? 'Initialize'
                  : authView === 'forgot'
                    ? 'Reset Password for'
                    : 'Sign in to'}{' '}
                <span className={`${isEditorial ? 'not-italic' : 'italic'} text-[var(--accent-gold)]`}>Studio Console.</span>
              </h1>
            </div>
          </div>

          {lockoutSec > 0 && (
            <div className="mb-5 rounded-xl border border-amber-500/45 bg-amber-500/10 px-4 py-3 text-xs text-amber-300 flex items-start gap-2.5">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold">Login protection active</p>
                <p className="mt-0.5">
                  Repeated failed attempts triggered a temporary lockout. Retry in{' '}
                  <span className="font-mono font-semibold">
                    {Math.floor(lockoutSec / 60)}m {lockoutSec % 60}s
                  </span>
                  .
                </p>
              </div>
            </div>
          )}

          {error && (
            <div className="mb-5 rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-xs text-rose-400 flex items-center justify-between gap-3">
              <span>{error}</span>
              {!health.reachable && (
                <button
                  type="button"
                  onClick={() => void loadStatusAndHealth()}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-rose-400/40 hover:bg-rose-500/20 shrink-0"
                >
                  <RefreshCw className="w-3 h-3" /> Retry
                </button>
              )}
            </div>
          )}

          {loadingStatus ? (
            <div className="py-12 text-center font-mono text-xs text-[var(--ink-muted)]">
              Checking shared CMS backend & vault status...
            </div>
          ) : !health.reachable ? (
            <div className="py-6 text-center space-y-3">
              <p className="text-sm text-[var(--ink-muted)]">
                {getApiBaseUrl() ? (
                  <>
                    Cannot connect to the configured backend API at{' '}
                    <span className="font-mono text-[var(--ink-primary)]">{getApiBaseUrl()}</span>.
                    Verify that the backend server is running and{' '}
                    <code className="font-mono">VITE_API_BASE_URL</code> matches its HTTPS origin.
                  </>
                ) : (
                  <>
                    Cannot connect to the same-origin backend API at{' '}
                    <span className="font-mono text-[var(--ink-primary)]">
                      {typeof window !== 'undefined' ? window.location.origin : '(same origin)'}
                    </span>
                    . If the server is waking up from idle, tap Retry in a moment.
                  </>
                )}
              </p>
              {health.reason && (
                <p className="font-mono text-[11px] text-[var(--ink-muted)]">{health.reason}</p>
              )}
            </div>
          ) : setupRequired ? (
            <form onSubmit={handleSetupSubmit} className="space-y-4">
              <p className="text-sm text-[var(--ink-muted)] leading-relaxed">
                First-run setup: create your private admin username and strong password. You will
                receive 8 one-time recovery codes immediately to use with{' '}
                <span className="text-[var(--ink-primary)] font-medium">Forgot password?</span> if
                you ever get locked out.
              </p>

              <div>
                <label className="block font-mono text-[10px] uppercase tracking-[0.18em] text-[var(--ink-muted)] mb-1.5">
                  Admin Username
                </label>
                <input
                  type="text"
                  required
                  minLength={3}
                  maxLength={40}
                  value={setupUsername}
                  onChange={(e) => setSetupUsername(e.target.value)}
                  placeholder="abhinav"
                  className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3.5 py-2.5 text-sm text-[var(--ink-primary)] focus:outline-none focus:border-[var(--accent-gold)]"
                />
              </div>

              <div>
                <label className="block font-mono text-[10px] uppercase tracking-[0.18em] text-[var(--ink-muted)] mb-1.5">
                  Master Password (10+ chars, letters + number/symbol)
                </label>
                <input
                  type="password"
                  required
                  minLength={10}
                  value={setupPassword}
                  onChange={(e) => setSetupPassword(e.target.value)}
                  placeholder="Create a strong private password"
                  className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3.5 py-2.5 text-sm text-[var(--ink-primary)] focus:outline-none focus:border-[var(--accent-gold)]"
                />
              </div>

              <div>
                <label className="block font-mono text-[10px] uppercase tracking-[0.18em] text-[var(--ink-muted)] mb-1.5">
                  Confirm Password
                </label>
                <input
                  type="password"
                  required
                  minLength={10}
                  value={setupConfirmPassword}
                  onChange={(e) => setSetupConfirmPassword(e.target.value)}
                  placeholder="Repeat password"
                  className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3.5 py-2.5 text-sm text-[var(--ink-primary)] focus:outline-none focus:border-[var(--accent-gold)]"
                />
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full mt-2 inline-flex items-center justify-center gap-2 rounded-full bg-[var(--ink-primary)] text-[var(--bg-page)] px-6 py-3 text-sm font-medium hover:opacity-90 disabled:opacity-50 transition-opacity"
              >
                {submitting ? 'Creating Admin Account...' : 'Create Admin Account'}
                <ArrowRight className="w-4 h-4" />
              </button>
            </form>
          ) : authView === 'login' ? (
            <form onSubmit={handleLoginSubmit} className="space-y-4">
              <p className="text-sm text-[var(--ink-muted)] leading-relaxed">
                Enter your admin username and password to open your private CRM &amp; Portfolio CMS.
              </p>

              <div>
                <label className="block font-mono text-[10px] uppercase tracking-[0.18em] text-[var(--ink-muted)] mb-1.5">
                  Username
                </label>
                <input
                  type="text"
                  required
                  autoComplete="username"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="Enter admin username"
                  className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3.5 py-2.5 text-sm text-[var(--ink-primary)] focus:outline-none focus:border-[var(--accent-gold)]"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="block font-mono text-[10px] uppercase tracking-[0.18em] text-[var(--ink-muted)]">
                    Password
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      setForgotUsername(username);
                      setError(null);
                      setAuthView('forgot');
                    }}
                    className="text-xs text-[var(--accent-gold)] hover:underline"
                  >
                    Forgot password?
                  </button>
                </div>
                <input
                  type="password"
                  required
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter admin password"
                  className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3.5 py-2.5 text-sm text-[var(--ink-primary)] focus:outline-none focus:border-[var(--accent-gold)]"
                />
              </div>

              <button
                type="submit"
                disabled={submitting || lockoutSec > 0}
                className="w-full mt-2 inline-flex items-center justify-center gap-2 rounded-full bg-[var(--ink-primary)] text-[var(--bg-page)] px-6 py-3 text-sm font-medium hover:opacity-90 disabled:opacity-50"
              >
                <Lock className="w-4 h-4" />
                {submitting ? 'Signing in...' : 'Sign In to Studio Console'}
              </button>
            </form>
          ) : (
            <form onSubmit={handleForgotSubmit} className="space-y-4">
              {authMode === 'env' ? (
                <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-4 text-xs text-amber-200 leading-relaxed">
                  Admin credentials are currently managed by environment variables (
                  <code className="font-mono">ADMIN_USERNAME</code> and{' '}
                  <code className="font-mono">ADMIN_PASSWORD</code>). Update{' '}
                  <code className="font-mono">ADMIN_PASSWORD</code> in your hosting Secrets panel
                  and redeploy to reset your password.
                </div>
              ) : (
                <>
                  <p className="text-sm text-[var(--ink-muted)] leading-relaxed">
                    Reset your password using one of the 8 one-time recovery codes saved during
                    setup. Each code works once.
                  </p>

                  <div>
                    <label className="block font-mono text-[10px] uppercase tracking-[0.18em] text-[var(--ink-muted)] mb-1.5">
                      Admin Username
                    </label>
                    <input
                      type="text"
                      required
                      autoComplete="username"
                      value={forgotUsername}
                      onChange={(e) => setForgotUsername(e.target.value)}
                      placeholder="Enter admin username"
                      className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3.5 py-2.5 text-sm text-[var(--ink-primary)] focus:outline-none focus:border-[var(--accent-gold)]"
                    />
                  </div>

                  <div>
                    <label className="block font-mono text-[10px] uppercase tracking-[0.18em] text-[var(--ink-muted)] mb-1.5">
                      One-Time Recovery Code (XXXX-XXXX)
                    </label>
                    <input
                      type="text"
                      required
                      autoComplete="one-time-code"
                      value={forgotRecoveryCode}
                      onChange={(e) => setForgotRecoveryCode(e.target.value)}
                      placeholder="ABCD-1234"
                      className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-4 py-2.5 text-center font-mono text-base tracking-[0.2em] text-[var(--ink-primary)] focus:outline-none focus:border-[var(--accent-gold)]"
                    />
                  </div>

                  <div>
                    <label className="block font-mono text-[10px] uppercase tracking-[0.18em] text-[var(--ink-muted)] mb-1.5">
                      New Password (10+ chars, letters + number/symbol)
                    </label>
                    <input
                      type="password"
                      required
                      minLength={10}
                      autoComplete="new-password"
                      value={forgotNewPassword}
                      onChange={(e) => setForgotNewPassword(e.target.value)}
                      placeholder="Create a new strong password"
                      className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3.5 py-2.5 text-sm text-[var(--ink-primary)] focus:outline-none focus:border-[var(--accent-gold)]"
                    />
                  </div>

                  <div>
                    <label className="block font-mono text-[10px] uppercase tracking-[0.18em] text-[var(--ink-muted)] mb-1.5">
                      Confirm New Password
                    </label>
                    <input
                      type="password"
                      required
                      minLength={10}
                      autoComplete="new-password"
                      value={forgotConfirmPassword}
                      onChange={(e) => setForgotConfirmPassword(e.target.value)}
                      placeholder="Repeat new password"
                      className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3.5 py-2.5 text-sm text-[var(--ink-primary)] focus:outline-none focus:border-[var(--accent-gold)]"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={submitting || lockoutSec > 0}
                    className="w-full inline-flex items-center justify-center gap-2 rounded-full bg-[var(--accent-gold)] text-[#141418] px-6 py-3 text-sm font-semibold hover:opacity-90 disabled:opacity-50"
                  >
                    <KeyRound className="w-4 h-4" />
                    {submitting ? 'Resetting Password...' : 'Reset Password & Sign In'}
                  </button>

                  <p className="text-[11px] text-[var(--ink-muted)] leading-relaxed">
                    Lost all recovery codes? Rotate credentials on the server using{' '}
                    <code className="font-mono">ADMIN_USERNAME</code> and{' '}
                    <code className="font-mono">ADMIN_PASSWORD</code> environment secrets (or remove legacy{' '}
                    <code className="font-mono">.data/admin-auth.json</code> if file-backed) and redeploy.
                  </p>
                </>
              )}

              <button
                type="button"
                onClick={() => {
                  setAuthView('login');
                  setError(null);
                }}
                className="w-full inline-flex items-center justify-center gap-1.5 pt-1 text-xs text-[var(--ink-muted)] hover:text-[var(--ink-primary)]"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                Back to Sign In
              </button>
            </form>
          )}
        </div>
      </div>

      <div
        className={`relative z-10 max-w-5xl w-full mx-auto text-center font-mono text-[10px] uppercase tracking-[0.2em] ${
          isEditorial && videoBackdrop
            ? 'text-[#0f172a]'
            : 'text-[var(--ink-muted)]'
        }`}
      >
        <span
          className={
            isEditorial && videoBackdrop
              ? 'inline-block px-4 py-1.5 rounded-full bg-white/78 backdrop-blur-sm border border-[#0f172a]/10'
              : ''
          }
        >
          Username + Password · Recovery Code Reset · Rate-Limited Lockout · Connected to Shared CMS Backend
        </span>
      </div>
    </div>
  );
};

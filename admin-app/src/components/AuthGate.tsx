import React, { useEffect, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  Check,
  Copy,
  KeyRound,
  Lock,
  Moon,
  RefreshCw,
  ShieldCheck,
  SlidersHorizontal,
  Smartphone,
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
import type { BackendHealthStatus } from '../types';

interface AuthGateProps {
  isDark: boolean;
  onToggleTheme: () => void;
  onAuthenticated: (session: StoredAdminSession, freshRecoveryCodes?: string[]) => void;
}

interface AuthStatusResponse {
  configured: boolean;
  setupRequired: boolean;
  authMode: 'vault' | 'env';
  twoFactorRequired: boolean;
}

interface SetupInitResponse {
  setupToken: string;
  username: string;
  secretFormatted: string;
  secretRaw: string;
  otpauthUri: string;
  qrDataUrl: string;
}

export const AuthGate: React.FC<AuthGateProps> = ({
  isDark,
  onToggleTheme,
  onAuthenticated,
}) => {
  const [loadingStatus, setLoadingStatus] = useState(true);
  const [setupRequired, setSetupRequired] = useState(false);
  const [health, setHealth] = useState<BackendHealthStatus>({ reachable: true });
  const [error, setError] = useState<string | null>(null);
  const [lockoutSec, setLockoutSec] = useState<number>(0);

  // Setup state
  const [setupStep, setSetupStep] = useState<'credentials' | 'authenticator'>('credentials');
  const [setupUsername, setSetupUsername] = useState('abhinav');
  const [setupPassword, setSetupPassword] = useState('');
  const [setupConfirmPassword, setSetupConfirmPassword] = useState('');
  const [setupData, setSetupData] = useState<SetupInitResponse | null>(null);
  const [setupTotp, setSetupTotp] = useState('');
  const [copiedSecret, setCopiedSecret] = useState(false);

  // Login state
  const [loginStep, setLoginStep] = useState<'password' | 'totp'>('password');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [challengeToken, setChallengeToken] = useState('');
  const [totpCode, setTotpCode] = useState('');
  const [useRecovery, setUseRecovery] = useState(false);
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

  const handleSetupInit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (setupPassword !== setupConfirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    setSubmitting(true);
    try {
      const data = await adminApiFetch<SetupInitResponse>('/api/admin/auth/setup-init', {
        method: 'POST',
        body: { username: setupUsername.trim(), password: setupPassword },
      });
      setSetupData(data);
      setSetupStep('authenticator');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not initialize Studio Console.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSetupComplete = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!setupData) return;
    setError(null);
    setSubmitting(true);
    try {
      const data = await adminApiFetch<{
        token: string;
        username: string;
        expiresAt: number;
        recoveryCodes: string[];
      }>('/api/admin/auth/setup-complete', {
        method: 'POST',
        body: { setupToken: setupData.setupToken, totpCode: setupTotp.trim() },
      });
      onAuthenticated(
        { token: data.token, username: data.username, expiresAt: data.expiresAt },
        data.recoveryCodes
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Invalid 6-digit code.');
    } finally {
      setSubmitting(false);
    }
  };

  const handlePasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (lockoutSec > 0) return;
    setError(null);
    setSubmitting(true);
    try {
      const data = await adminApiFetch<{
        requires2FA: boolean;
        challengeToken: string;
        username: string;
      }>('/api/admin/auth/login', {
        method: 'POST',
        body: { username: username.trim(), password },
      });
      setChallengeToken(data.challengeToken);
      setLoginStep('totp');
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

  const handleTotpSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (lockoutSec > 0) return;
    setError(null);
    setSubmitting(true);
    try {
      const data = await adminApiFetch<{
        token: string;
        username: string;
        expiresAt: number;
      }>('/api/admin/auth/verify-2fa', {
        method: 'POST',
        body: {
          challengeToken,
          code: totpCode.trim(),
          useRecoveryCode: useRecovery,
        },
      });
      onAuthenticated({
        token: data.token,
        username: data.username,
        expiresAt: data.expiresAt,
      });
    } catch (err) {
      const apiErr = err as Error & { retryAfterSec?: number; lockedOut?: boolean };
      if (apiErr.lockedOut && apiErr.retryAfterSec) {
        setLockoutSec(apiErr.retryAfterSec);
      }
      setError(apiErr.message || 'Verification failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const copySecret = async () => {
    if (!setupData) return;
    try {
      await navigator.clipboard.writeText(setupData.secretRaw);
      setCopiedSecret(true);
      window.setTimeout(() => setCopiedSecret(false), 2000);
    } catch {
      // ignore clipboard errors
    }
  };

  return (
    <div className="min-h-screen editorial-aura flex flex-col justify-between px-4 sm:px-6 py-6 sm:py-10">
      <div className="max-w-5xl w-full mx-auto flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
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
            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-full border text-[11px] font-mono ${
              health.reachable
                ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-400'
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
        <div className="max-w-lg w-full mx-auto mt-5 rounded-3xl border border-[var(--accent-gold)]/40 bg-[var(--bg-surface)]/95 p-5 sm:p-6 shadow-xl space-y-4">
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

      <div className="max-w-lg w-full mx-auto my-8">
        <div className="rounded-3xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]/95 backdrop-blur-xl p-6 sm:p-9 shadow-[0_28px_80px_rgba(0,0,0,0.45)]">
          <div className="flex items-center gap-2.5 mb-5">
            <div className="w-10 h-10 rounded-full border border-[var(--accent-gold)]/45 bg-[var(--accent-gold-bg)] flex items-center justify-center text-[var(--accent-gold)]">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <p className="font-mono text-[10px] uppercase tracking-[0.22em] text-[var(--accent-gold)]">
                Password + Authenticator 2FA Only
              </p>
              <h1 className="font-serif-editorial text-2xl sm:text-3xl leading-tight text-[var(--ink-primary)]">
                {setupRequired ? 'Initialize' : 'Sign in to'}{' '}
                <span className="italic text-[var(--accent-gold)]">Studio Console.</span>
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
                Cannot connect to the shared backend API at{' '}
                <span className="font-mono text-[var(--ink-primary)]">
                  {getApiBaseUrl() || '(same origin)'}
                </span>
                . Check that the backend server is running and <code className="font-mono">VITE_API_BASE_URL</code> is configured.
              </p>
            </div>
          ) : setupRequired ? (
            setupStep === 'credentials' ? (
              <form onSubmit={handleSetupInit} className="space-y-4">
                <p className="text-sm text-[var(--ink-muted)] leading-relaxed">
                  First-run setup: create your private admin username and strong password. Next, you
                  will pair your Authenticator app (Google Authenticator, Authy, 1Password, or Microsoft Authenticator).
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
                  {submitting ? 'Generating 2FA Secret...' : 'Continue to Authenticator 2FA'}
                  <ArrowRight className="w-4 h-4" />
                </button>
              </form>
            ) : (
              <form onSubmit={handleSetupComplete} className="space-y-5">
                <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-page)] p-4 flex flex-col sm:flex-row items-center gap-4">
                  {setupData?.qrDataUrl && (
                    <img
                      src={setupData.qrDataUrl}
                      alt="Authenticator 2FA QR Code"
                      className="w-36 h-36 rounded-xl border border-[var(--border-subtle)] bg-white p-1.5 shrink-0"
                    />
                  )}
                  <div className="space-y-2 text-xs text-[var(--ink-muted)] min-w-0">
                    <p className="text-[var(--ink-primary)] font-medium flex items-center gap-1.5">
                      <Smartphone className="w-3.5 h-3.5 text-[var(--accent-gold)]" />
                      Scan in Authenticator App
                    </p>
                    <p className="leading-relaxed">
                      Scan this QR code or enter the manual Base32 setup key below.
                    </p>
                    <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-2 flex items-center justify-between gap-2">
                      <code className="font-mono text-[11px] text-[var(--accent-gold)] break-all">
                        {setupData?.secretFormatted}
                      </code>
                      <button
                        type="button"
                        onClick={copySecret}
                        className="shrink-0 p-1 text-[var(--ink-muted)] hover:text-[var(--ink-primary)]"
                        title="Copy manual secret"
                      >
                        {copiedSecret ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                      </button>
                    </div>
                  </div>
                </div>

                <div>
                  <label className="block font-mono text-[10px] uppercase tracking-[0.18em] text-[var(--ink-muted)] mb-1.5">
                    Enter 6-Digit Authenticator Code
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    required
                    maxLength={8}
                    value={setupTotp}
                    onChange={(e) => setSetupTotp(e.target.value)}
                    placeholder="123 456"
                    className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-4 py-3 text-center font-mono text-xl tracking-[0.35em] text-[var(--ink-primary)] focus:outline-none focus:border-[var(--accent-gold)]"
                  />
                </div>

                <div className="flex flex-col sm:flex-row gap-2.5">
                  <button
                    type="button"
                    onClick={() => setSetupStep('credentials')}
                    className="sm:w-1/3 rounded-full border border-[var(--border-subtle)] px-4 py-3 text-xs font-medium text-[var(--ink-muted)] hover:text-[var(--ink-primary)]"
                  >
                    Back
                  </button>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="flex-1 inline-flex items-center justify-center gap-2 rounded-full bg-[var(--accent-gold)] text-[#141418] px-6 py-3 text-sm font-semibold hover:opacity-90 disabled:opacity-50"
                  >
                    {submitting ? 'Locking Vault...' : 'Activate 2FA & Enter Admin'}
                  </button>
                </div>
              </form>
            )
          ) : loginStep === 'password' ? (
            <form onSubmit={handlePasswordSubmit} className="space-y-4">
              <p className="text-sm text-[var(--ink-muted)] leading-relaxed">
                Step 1 of 2 — Enter your admin username and password. Authenticator verification follows next.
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
                <label className="block font-mono text-[10px] uppercase tracking-[0.18em] text-[var(--ink-muted)] mb-1.5">
                  Password
                </label>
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
                {submitting ? 'Verifying...' : 'Verify Credentials'}
              </button>
            </form>
          ) : (
            <form onSubmit={handleTotpSubmit} className="space-y-4">
              <p className="text-sm text-[var(--ink-muted)] leading-relaxed">
                Step 2 of 2 — Open your Authenticator app and enter the 6-digit code for{' '}
                <span className="text-[var(--ink-primary)] font-medium">{username}</span>.
              </p>

              <div>
                <label className="block font-mono text-[10px] uppercase tracking-[0.18em] text-[var(--ink-muted)] mb-1.5">
                  {useRecovery ? 'One-Time Recovery Code (XXXX-XXXX)' : '6-Digit Authenticator Code'}
                </label>
                <input
                  type="text"
                  inputMode={useRecovery ? 'text' : 'numeric'}
                  autoComplete="one-time-code"
                  required
                  value={totpCode}
                  onChange={(e) => setTotpCode(e.target.value)}
                  placeholder={useRecovery ? 'ABCD-1234' : '123456'}
                  className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-4 py-3 text-center font-mono text-xl tracking-[0.3em] text-[var(--ink-primary)] focus:outline-none focus:border-[var(--accent-gold)]"
                />
              </div>

              <button
                type="submit"
                disabled={submitting || lockoutSec > 0}
                className="w-full inline-flex items-center justify-center gap-2 rounded-full bg-[var(--accent-gold)] text-[#141418] px-6 py-3 text-sm font-semibold hover:opacity-90 disabled:opacity-50"
              >
                <KeyRound className="w-4 h-4" />
                {submitting ? 'Verifying 2FA...' : 'Unlock Studio Console'}
              </button>

              <div className="flex items-center justify-between pt-1 text-xs">
                <button
                  type="button"
                  onClick={() => {
                    setLoginStep('password');
                    setTotpCode('');
                    setError(null);
                  }}
                  className="text-[var(--ink-muted)] hover:text-[var(--ink-primary)]"
                >
                  Change account
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setUseRecovery((prev) => !prev);
                    setTotpCode('');
                    setError(null);
                  }}
                  className="text-[var(--accent-gold)] hover:underline"
                >
                  {useRecovery ? 'Use 6-digit Authenticator code' : 'Use one-time recovery code'}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>

      <div className="max-w-5xl w-full mx-auto text-center font-mono text-[10px] uppercase tracking-[0.2em] text-[var(--ink-muted)]">
        Password + RFC 6238 TOTP · Rate-Limited Lockout · Connected to Shared CMS Backend
      </div>
    </div>
  );
};

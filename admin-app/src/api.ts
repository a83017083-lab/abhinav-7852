import type { BackendHealthStatus } from './types';

export const ADMIN_SESSION_STORAGE_KEY = 'portfolio_standalone_admin_session_v1';
const CONNECTION_SETTINGS_KEY = 'portfolio_admin_connection_urls_v1';

export interface ConnectionUrlSettings {
  apiBaseUrl: string;
  publicSiteUrl: string;
  adminOrigin: string;
}

function sanitizeHttpOrigin(raw: string): string {
  const trimmed = raw.trim().replace(/\/+$/, '');
  if (!trimmed) return '';
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return trimmed;
    }
  } catch {
    // invalid URL ignored
  }
  return '';
}

function isAllowedApiOverride(url: string): boolean {
  if (!url) return false;
  try {
    const parsed = new URL(url);
    const configured = sanitizeHttpOrigin(import.meta.env.VITE_API_BASE_URL || '');
    if (configured && parsed.origin === new URL(configured).origin) return true;
    if (typeof window !== 'undefined' && parsed.origin === window.location.origin) return true;
    const isLocal = parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1';
    if (isLocal && !import.meta.env.PROD) return true;
  } catch {
    return false;
  }
  return false;
}

export function readConnectionSettings(): ConnectionUrlSettings {
  try {
    const raw = window.localStorage.getItem(CONNECTION_SETTINGS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<ConnectionUrlSettings>;
      const rawApi = sanitizeHttpOrigin(parsed.apiBaseUrl || '');
      return {
        apiBaseUrl: isAllowedApiOverride(rawApi) ? rawApi : '',
        publicSiteUrl: sanitizeHttpOrigin(parsed.publicSiteUrl || ''),
        adminOrigin: sanitizeHttpOrigin(parsed.adminOrigin || ''),
      };
    }
  } catch {
    // ignore storage read errors
  }
  return {
    apiBaseUrl: sanitizeHttpOrigin(import.meta.env.VITE_API_BASE_URL || ''),
    publicSiteUrl: sanitizeHttpOrigin(import.meta.env.VITE_PUBLIC_SITE_URL || ''),
    adminOrigin: typeof window !== 'undefined' ? window.location.origin : '',
  };
}

export function saveConnectionSettings(next: ConnectionUrlSettings): ConnectionUrlSettings {
  const sanitizedApi = sanitizeHttpOrigin(next.apiBaseUrl);
  const clean: ConnectionUrlSettings = {
    apiBaseUrl: isAllowedApiOverride(sanitizedApi) ? sanitizedApi : '',
    publicSiteUrl: sanitizeHttpOrigin(next.publicSiteUrl),
    adminOrigin: sanitizeHttpOrigin(next.adminOrigin),
  };
  try {
    window.localStorage.setItem(CONNECTION_SETTINGS_KEY, JSON.stringify(clean));
  } catch {
    // ignore storage write errors
  }
  return clean;
}

export function resetConnectionSettings(): void {
  try {
    window.localStorage.removeItem(CONNECTION_SETTINGS_KEY);
  } catch {
    // ignore
  }
}

export function getApiBaseUrl(): string {
  const configured = sanitizeHttpOrigin(import.meta.env.VITE_API_BASE_URL || '');
  if (configured) return configured;
  if (typeof window !== 'undefined') {
    const saved = readConnectionSettings().apiBaseUrl;
    if (saved && isAllowedApiOverride(saved)) return saved;
  }
  // In local standalone dev (port 3001), default to shared backend on port 3000
  if (
    typeof window !== 'undefined' &&
    (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1') &&
    window.location.port === '3001'
  ) {
    return `${window.location.protocol}//${window.location.hostname}:3000`;
  }
  return '';
}

export function getPublicSiteUrl(): string {
  if (typeof window !== 'undefined') {
    const saved = readConnectionSettings().publicSiteUrl;
    if (saved) return saved;
  }
  const configured = sanitizeHttpOrigin(import.meta.env.VITE_PUBLIC_SITE_URL || '');
  if (configured) return configured;
  return getApiBaseUrl() || '/';
}

export function resolveBackendAssetUrl(rawUrl: string): string {
  const trimmed = (rawUrl || '').trim();
  if (!trimmed) return '';
  if (/^https?:\/\//i.test(trimmed) || trimmed.startsWith('data:')) return trimmed;
  const base = getApiBaseUrl();
  if (!base) return trimmed;
  return `${base}${trimmed.startsWith('/') ? trimmed : `/${trimmed}`}`;
}

export type AdminSessionRole = 'owner' | 'account_manager' | 'team_member' | 'finance';

export interface StoredAdminSession {
  token: string;
  username: string;
  displayName?: string;
  role?: AdminSessionRole;
  allowedModules?: string[];
  expiresAt: number;
}

// Sessions are persisted strictly in server-issued httpOnly cookies (never localStorage/sessionStorage).
export function readStoredSession(): StoredAdminSession | null {
  try {
    window.sessionStorage.removeItem(ADMIN_SESSION_STORAGE_KEY);
  } catch {
    // ignore
  }
  return null;
}

export function saveStoredSession(_session: StoredAdminSession): void {
  try {
    window.sessionStorage.removeItem(ADMIN_SESSION_STORAGE_KEY);
  } catch {
    // ignore
  }
}

export function clearStoredSession(): void {
  try {
    window.sessionStorage.removeItem(ADMIN_SESSION_STORAGE_KEY);
  } catch {
    // ignore
  }
}

export async function fetchCookieSession(): Promise<StoredAdminSession | null> {
  try {
    const data = await adminApiFetch<{
      authenticated: boolean;
      username: string;
      displayName?: string;
      role?: AdminSessionRole;
      allowedModules?: string[];
      expiresAt: number;
    }>('/api/admin/auth/me');
    if (data.authenticated && data.username) {
      return {
        token: '',
        username: data.username,
        displayName: data.displayName || data.username,
        role: data.role || 'owner',
        allowedModules: data.allowedModules,
        expiresAt: data.expiresAt,
      };
    }
    return null;
  } catch {
    return null;
  }
}

async function fetchHealthOnce(url: string, timeoutMs: number): Promise<BackendHealthStatus> {
  const started = performance.now();
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      cache: 'no-store',
      credentials: 'include',
      signal: controller.signal,
    });
    if (!res.ok) {
      return {
        reachable: false,
        httpStatus: res.status,
        reason: `Health check returned HTTP ${res.status}.`,
      };
    }
    const contentType = res.headers.get('content-type') || '';
    if (!contentType.toLowerCase().includes('application/json')) {
      return {
        reachable: false,
        httpStatus: res.status,
        reason: 'Health endpoint returned a non-JSON response (possible proxy or routing mismatch).',
      };
    }
    const data = (await res.json()) as {
      ok?: boolean;
      timestamp?: string;
      publishedProjectsCount?: number;
    };
    if (!data.ok) {
      return {
        reachable: false,
        httpStatus: res.status,
        reason: 'Backend health endpoint did not report ok: true.',
      };
    }
    return {
      reachable: true,
      timestamp: data.timestamp,
      publishedProjectsCount: data.publishedProjectsCount,
      latencyMs: Math.round(performance.now() - started),
      httpStatus: res.status,
    };
  } catch (err) {
    const isAbort = err instanceof DOMException && err.name === 'AbortError';
    return {
      reachable: false,
      reason: isAbort
        ? 'Health check timed out while waiting for the backend (cold start or slow connection).'
        : 'Network error reaching the backend health endpoint.',
    };
  } finally {
    window.clearTimeout(timer);
  }
}

export async function checkBackendHealth(): Promise<BackendHealthStatus> {
  const base = getApiBaseUrl();
  const url = `${base}/api/health`;
  const first = await fetchHealthOnce(url, 10000);
  if (first.reachable) return first;

  const isTransient =
    first.httpStatus === undefined ||
    first.httpStatus === 502 ||
    first.httpStatus === 503 ||
    first.httpStatus === 504;
  if (!isTransient) return first;

  await new Promise((resolve) => window.setTimeout(resolve, 600));
  return fetchHealthOnce(url, 12000);
}

export async function adminApiFetch<T>(
  path: string,
  options: {
    method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
    token?: string | null;
    body?: unknown;
    headers?: Record<string, string>;
  } = {}
): Promise<T> {
  const base = getApiBaseUrl();
  const headers: Record<string, string> = {
    'X-Requested-With': 'XMLHttpRequest',
    ...(options.headers || {}),
  };

  if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }
  if (options.token) {
    headers.Authorization = `Bearer ${options.token}`;
  }

  const res = await fetch(`${base}${path}`, {
    method: options.method ?? 'GET',
    headers,
    credentials: 'include',
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
    cache: 'no-store',
  });

  const data = (await res.json().catch(() => ({}))) as { error?: string; retryAfterSec?: number; lockedOut?: boolean };
  if (!res.ok) {
    const err = new Error(data.error || `Request failed (HTTP ${res.status})`) as Error & {
      status?: number;
      retryAfterSec?: number;
      lockedOut?: boolean;
    };
    err.status = res.status;
    err.retryAfterSec = data.retryAfterSec;
    err.lockedOut = data.lockedOut;
    throw err;
  }
  return data as T;
}

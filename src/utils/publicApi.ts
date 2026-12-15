import { DEFAULT_SITE_CONTENT, type SiteContent } from '../data/siteContent';

const LAST_PUBLISHED_CACHE_KEY = 'portfolio_last_published_content_v1';

export function getPublicApiBaseUrl(): string {
  const configured = (import.meta.env.VITE_API_BASE_URL || '').trim();
  return configured.replace(/\/+$/, '');
}

export function resolvePublicApiUrl(pathname: string): string {
  const base = getPublicApiBaseUrl();
  if (!base) return pathname;
  return `${base}${pathname.startsWith('/') ? pathname : `/${pathname}`}`;
}

export function resolveMediaUrl(url: string): string {
  const trimmed = (url || '').trim();
  if (!trimmed) return trimmed;
  if (trimmed.startsWith('/api/media/')) {
    return resolvePublicApiUrl(trimmed);
  }
  return trimmed;
}

export function readCachedPublishedContent(): SiteContent {
  try {
    const raw = window.localStorage.getItem(LAST_PUBLISHED_CACHE_KEY);
    if (!raw) return DEFAULT_SITE_CONTENT;
    const parsed = JSON.parse(raw) as SiteContent;
    if (parsed && parsed.profile && Array.isArray(parsed.projects)) {
      return parsed;
    }
  } catch {
    // Ignore storage read errors in restricted contexts
  }
  return DEFAULT_SITE_CONTENT;
}

export function writeCachedPublishedContent(content: SiteContent): void {
  try {
    window.localStorage.setItem(LAST_PUBLISHED_CACHE_KEY, JSON.stringify(content));
  } catch {
    // Ignore storage quota errors
  }
}

export async function fetchPublishedContentWithFallback(): Promise<{
  content: SiteContent;
  source: 'live' | 'cached_fallback';
}> {
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), 5000);
  try {
    const healthRes = await fetch(resolvePublicApiUrl('/api/health'), {
      signal: controller.signal,
    });
    if (!healthRes.ok) {
      throw new Error('Backend health check failed');
    }

    const res = await fetch(resolvePublicApiUrl('/api/site-content'), {
      signal: controller.signal,
    });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    const data = (await res.json()) as SiteContent;
    if (!data || !data.profile) {
      throw new Error('Invalid published content payload');
    }
    writeCachedPublishedContent(data);
    return { content: data, source: 'live' };
  } catch {
    return {
      content: readCachedPublishedContent(),
      source: 'cached_fallback',
    };
  } finally {
    window.clearTimeout(timeout);
  }
}

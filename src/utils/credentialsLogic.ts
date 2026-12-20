import type { CertificationItem } from '../data/portfolio';

export type QuickJumpTarget = {
  page: 'home' | 'about' | 'work' | 'now' | 'contact';
  sectionId?: string;
};

const LEGACY_PLACEHOLDER_RESUME = '/assets/Abhinav-Kumar-Resume-PLACEHOLDER.pdf';

export function isSafeAssetUrl(raw?: string | null): boolean {
  const value = (raw || '').trim();
  if (!value) return false;
  if (value.startsWith('/')) {
    return !value.startsWith('//');
  }
  try {
    const parsed = new URL(value);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function getSafeResumeUrl(candidate?: string | null, fallback = '/assets/Abhinav-Kumar-Resume.pdf'): string | null {
  const cleaned = (candidate || '').trim();
  if (cleaned && cleaned !== LEGACY_PLACEHOLDER_RESUME && isSafeAssetUrl(cleaned)) {
    return cleaned;
  }
  const fb = (fallback || '').trim();
  if (fb && fb !== LEGACY_PLACEHOLDER_RESUME && isSafeAssetUrl(fb)) {
    return fb;
  }
  return null;
}

export function hasCertificateImage(item: CertificationItem): boolean {
  return isSafeAssetUrl(item.imageUrl);
}

export function getDisplayableCertificates(items: CertificationItem[]): CertificationItem[] {
  const valid = (Array.isArray(items) ? items : []).filter(
    (item) => Boolean(item && item.id?.trim() && item.title?.trim())
  );
  // Keep uploaded certificate images ahead of pending slots while preserving order within each group
  return valid
    .map((item, index) => ({ item, index, hasImg: hasCertificateImage(item) }))
    .sort((a, b) => {
      if (a.hasImg !== b.hasImg) return a.hasImg ? -1 : 1;
      return a.index - b.index;
    })
    .map((entry) => entry.item);
}

export function resolveQuickJumpRoute(rawQuery: string): QuickJumpTarget {
  const q = (rawQuery || '').trim().toLowerCase();
  if (!q) return { page: 'home' };

  if (q.includes('resume') || q.includes('cv')) {
    return { page: 'home', sectionId: 'resume-download' };
  }
  if (q.includes('certif') || q.includes('certificate')) {
    return { page: 'home', sectionId: 'certifications' };
  }
  if (q.includes('achieve') || q.includes('award') || q.includes('milestone')) {
    return { page: 'home', sectionId: 'achievements' };
  }
  if (q.includes('exp') || q.includes('career') || q.includes('role')) {
    return { page: 'home', sectionId: 'experience' };
  }
  if (q.includes('skill') || q.includes('stack') || q.includes('tech')) {
    return { page: 'home', sectionId: 'skills' };
  }
  if (q.includes('about') || q.includes('intro') || q.includes('story') || q.includes('tool')) {
    return { page: 'about' };
  }
  if (
    q.includes('work') ||
    q.includes('project') ||
    q.includes('zap') ||
    q.includes('agent') ||
    q.includes('note') ||
    q.includes('blog')
  ) {
    return { page: 'work' };
  }
  if (q.includes('now') || q.includes('venture') || q.includes('startup') || q.includes('vectora')) {
    return { page: 'now' };
  }
  if (q.includes('contact') || q.includes('talk') || q.includes('mail') || q.includes('hire')) {
    return { page: 'contact' };
  }

  return { page: 'home' };
}

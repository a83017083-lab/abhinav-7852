import type { ProjectItem } from '../data/portfolio.ts';
import type { ChapterPublishConfig, PublishState, SiteContent } from '../data/siteContent.ts';

export interface ScheduledPromotionResult {
  content: SiteContent;
  changed: boolean;
  promotedItems: string[];
}

export function normalizePublishState(state?: PublishState): PublishState {
  if (state === 'draft' || state === 'scheduled' || state === 'published') {
    return state;
  }
  return 'published';
}

export function isScheduledDue(scheduledPublishAt: string | undefined, nowMs: number): boolean {
  if (!scheduledPublishAt || typeof scheduledPublishAt !== 'string') return false;
  const parsed = Date.parse(scheduledPublishAt);
  if (Number.isNaN(parsed)) return false;
  return parsed <= nowMs;
}

/**
 * Checks all projects and chapters (about, work, now) for scheduled items whose
 * scheduledPublishAt timestamp has arrived or passed, promoting them to 'published'.
 */
export function promoteScheduledContent(
  content: SiteContent,
  nowMs: number = Date.now()
): ScheduledPromotionResult {
  const nowIso = new Date(nowMs).toISOString();
  const promotedItems: string[] = [];
  let changed = false;

  const nextProjects = content.projects.map((project) => {
    const state = normalizePublishState(project.publishState);
    if (state === 'scheduled' && isScheduledDue(project.scheduledPublishAt, nowMs)) {
      changed = true;
      promotedItems.push(`project:${project.title || project.id}`);
      const next: ProjectItem = {
        ...project,
        publishState: 'published',
        scheduledPublishAt: undefined,
        updatedAt: nowIso,
      };
      return next;
    }
    return project;
  });

  const promoteChapter = (
    key: 'about' | 'work' | 'now',
    cfg: ChapterPublishConfig | undefined
  ): ChapterPublishConfig => {
    const current: ChapterPublishConfig = cfg ?? { publishState: 'published' };
    if (
      normalizePublishState(current.publishState) === 'scheduled' &&
      isScheduledDue(current.scheduledPublishAt, nowMs)
    ) {
      changed = true;
      promotedItems.push(`chapter:${key}`);
      return {
        publishState: 'published',
        updatedAt: nowIso,
      };
    }
    return current;
  };

  const nextChapters = {
    about: promoteChapter('about', content.chapters?.about),
    work: promoteChapter('work', content.chapters?.work),
    now: promoteChapter('now', content.chapters?.now),
  };

  if (!changed) {
    return { content, changed: false, promotedItems: [] };
  }

  return {
    content: {
      ...content,
      projects: nextProjects,
      chapters: nextChapters,
      updatedAt: nowIso,
    },
    changed: true,
    promotedItems,
  };
}

/**
 * Strips unpublished (draft or future-scheduled) projects from SiteContent before
 * serving to the public portfolio site. Chapters retain their publishState so the
 * public shell can cleanly hide unpublished chapters.
 */
export function filterPublishedContentForPublic(content: SiteContent): SiteContent {
  const publishedProjects = content.projects.filter(
    (project) => normalizePublishState(project.publishState) === 'published'
  );
  return {
    ...content,
    projects: publishedProjects,
  };
}

function stableJson(value: unknown): string {
  return JSON.stringify(value ?? null);
}

/**
 * Returns the list of field names that changed between two snapshots of the same ProjectItem.
 */
export function computeProjectChangedFields(prev: ProjectItem, next: ProjectItem): string[] {
  const fields: Array<keyof ProjectItem> = [
    'title',
    'slug',
    'number',
    'category',
    'categoryDisplay',
    'status',
    'publishState',
    'scheduledPublishAt',
    'shortDescription',
    'fullDescription',
    'problemStatement',
    'solutionOverview',
    'outcome',
    'resultMetrics',
    'features',
    'technologies',
    'integrations',
    'liveUrl',
    'repoUrl',
    'walkthroughUrl',
    'previewImage',
    'gallery',
    'previewCaption',
    'testingAndErrorHandling',
    'deploymentInfo',
    'featured',
    'order',
    'publishDate',
  ];
  const changed: string[] = [];
  for (const field of fields) {
    if (stableJson(prev[field]) !== stableJson(next[field])) {
      changed.push(field);
    }
  }
  return changed;
}

/**
 * Computes human-readable dot-paths of changed fields between two SiteContent states
 * for the field-level admin activity log.
 */
export function computeChangedFields(prev: SiteContent, next: SiteContent): string[] {
  const changes: string[] = [];

  const diffObjectKeys = <T extends Record<string, unknown>>(prefix: string, a: T, b: T) => {
    const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
    for (const key of keys) {
      if (stableJson(a[key]) !== stableJson(b[key])) {
        changes.push(`${prefix}.${key}`);
      }
    }
  };

  diffObjectKeys('profile', prev.profile as unknown as Record<string, unknown>, next.profile as unknown as Record<string, unknown>);
  diffObjectKeys('marquee', prev.marquee as unknown as Record<string, unknown>, next.marquee as unknown as Record<string, unknown>);
  diffObjectKeys('about', prev.about as unknown as Record<string, unknown>, next.about as unknown as Record<string, unknown>);
  diffObjectKeys('sectionVisibility', prev.sectionVisibility as unknown as Record<string, unknown>, next.sectionVisibility as unknown as Record<string, unknown>);
  diffObjectKeys('seo', prev.seo as unknown as Record<string, unknown>, next.seo as unknown as Record<string, unknown>);
  diffObjectKeys('footer', prev.footer as unknown as Record<string, unknown>, next.footer as unknown as Record<string, unknown>);

  // Chapters
  for (const key of ['about', 'work', 'now'] as const) {
    const prevCh = prev.chapters?.[key] ?? { publishState: 'published' };
    const nextCh = next.chapters?.[key] ?? { publishState: 'published' };
    if (prevCh.publishState !== nextCh.publishState) {
      changes.push(`chapters.${key}.publishState`);
    }
    if ((prevCh.scheduledPublishAt || '') !== (nextCh.scheduledPublishAt || '')) {
      changes.push(`chapters.${key}.scheduledPublishAt`);
    }
  }

  // Projects (granular per-project field diff)
  const prevById = new Map(prev.projects.map((p) => [p.id, p]));
  const nextById = new Map(next.projects.map((p) => [p.id, p]));

  for (const [id, nextProj] of nextById.entries()) {
    const prevProj = prevById.get(id);
    if (!prevProj) {
      changes.push(`projects[${id}] (added)`);
    } else {
      const pFields = computeProjectChangedFields(prevProj, nextProj);
      for (const f of pFields) {
        changes.push(`projects[${id}].${f}`);
      }
    }
  }
  for (const id of prevById.keys()) {
    if (!nextById.has(id)) {
      changes.push(`projects[${id}] (removed)`);
    }
  }

  // Array collections
  const listFields: Array<keyof SiteContent> = [
    'learningAreas',
    'startups',
    'services',
    'testimonials',
    'capabilities',
    'processSteps',
    'skillCategories',
    'journalEntries',
    'socialCards',
  ];
  for (const key of listFields) {
    if (stableJson(prev[key]) !== stableJson(next[key])) {
      changes.push(String(key));
    }
  }

  return changes.slice(0, 60);
}

export interface NextScheduledItem {
  type: 'project' | 'chapter';
  id: string;
  title: string;
  scheduledPublishAt: string;
}

/**
 * Finds the earliest upcoming scheduled project or chapter publish time after nowMs.
 */
export function getNextScheduledItem(
  content: SiteContent,
  nowMs: number = Date.now()
): NextScheduledItem | null {
  const upcoming: Array<NextScheduledItem & { ts: number }> = [];

  for (const project of content.projects) {
    if (normalizePublishState(project.publishState) === 'scheduled' && project.scheduledPublishAt) {
      const ts = Date.parse(project.scheduledPublishAt);
      if (!Number.isNaN(ts) && ts > nowMs) {
        upcoming.push({
          type: 'project',
          id: project.id,
          title: project.title,
          scheduledPublishAt: project.scheduledPublishAt,
          ts,
        });
      }
    }
  }

  const chapterLabels: Record<'about' | 'work' | 'now', string> = {
    about: 'Chapter 01 · About',
    work: 'Chapter 02 · Work',
    now: 'Chapter 03 · Now',
  };
  for (const key of ['about', 'work', 'now'] as const) {
    const ch = content.chapters?.[key];
    if (ch && normalizePublishState(ch.publishState) === 'scheduled' && ch.scheduledPublishAt) {
      const ts = Date.parse(ch.scheduledPublishAt);
      if (!Number.isNaN(ts) && ts > nowMs) {
        upcoming.push({
          type: 'chapter',
          id: key,
          title: chapterLabels[key],
          scheduledPublishAt: ch.scheduledPublishAt,
          ts,
        });
      }
    }
  }

  if (upcoming.length === 0) return null;
  upcoming.sort((a, b) => a.ts - b.ts);
  const { ts: _ts, ...earliest } = upcoming[0];
  return earliest;
}

export interface ValidatedImageResult {
  valid: true;
  mimeType: 'image/png' | 'image/jpeg' | 'image/webp';
  extension: 'png' | 'jpg' | 'webp';
}

export interface InvalidImageResult {
  valid: false;
  error: string;
}

/**
 * Validates raw image bytes via magic numbers (PNG, JPEG, WebP) and enforces size limits.
 */
export function validateImageBufferMagicBytes(
  buffer: Buffer,
  maxBytes: number = 5 * 1024 * 1024
): ValidatedImageResult | InvalidImageResult {
  if (!Buffer.isBuffer(buffer) || buffer.length < 12) {
    return { valid: false, error: 'Image file is empty or corrupted.' };
  }
  if (buffer.length > maxBytes) {
    return {
      valid: false,
      error: `Image exceeds the maximum upload size of ${Math.round(maxBytes / (1024 * 1024))} MB.`,
    };
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return { valid: true, mimeType: 'image/png', extension: 'png' };
  }

  // JPEG: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return { valid: true, mimeType: 'image/jpeg', extension: 'jpg' };
  }

  // WebP: RIFF....WEBP
  if (
    buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buffer.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return { valid: true, mimeType: 'image/webp', extension: 'webp' };
  }

  return {
    valid: false,
    error: 'Unsupported image format. Please upload a PNG, JPEG, or WebP image.',
  };
}

export function parseAllowedOrigins(envValue: string | undefined, isProd: boolean): string[] {
  const configured = (envValue || '')
    .split(',')
    .map((o) => o.trim().replace(/\/+$/, ''))
    .filter((o) => /^https?:\/\/[^/\s]+$/.test(o));

  if (!isProd) {
    const devDefaults = [
      'http://localhost:3001',
      'http://127.0.0.1:3001',
      'http://localhost:3000',
      'http://127.0.0.1:3000',
    ];
    return Array.from(new Set([...configured, ...devDefaults]));
  }
  return configured;
}

export interface SameOriginAdminRequestInput {
  origin?: string | string[];
  referer?: string | string[];
  secFetchSite?: string | string[];
  requestedWith?: string | string[];
  host?: string | string[];
  forwardedHost?: string | string[];
  forwardedProto?: string | string[];
  protocol?: string;
  appUrl?: string;
}

function firstHeaderValue(value: string | string[] | undefined): string {
  const raw = Array.isArray(value) ? value[0] : value;
  if (typeof raw !== 'string') return '';
  return raw.split(',')[0].trim();
}

function parseHttpOrigin(raw: string | undefined): string | null {
  if (!raw) return null;
  try {
    const parsed = new URL(raw.trim());
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
    return parsed.origin.toLowerCase();
  } catch {
    return null;
  }
}

function isLoopbackHost(host: string): boolean {
  const clean = host.trim().toLowerCase();
  return (
    clean === 'localhost' ||
    clean.startsWith('localhost:') ||
    clean === '127.0.0.1' ||
    clean.startsWith('127.0.0.1:') ||
    clean === '[::1]' ||
    clean.startsWith('[::1]:')
  );
}

/**
 * Verifies whether a /api/admin/* request without X-Admin-App-Key originates from the
 * same origin (e.g. embedded /admin-console/ preview or single-origin deployment).
 * Requires anti-CSRF header (X-Requested-With: XMLHttpRequest) and rejects any
 * cross-site / cross-origin / missing-browser-context request.
 */
export function isSameOriginAdminRequest(input: SameOriginAdminRequestInput): boolean {
  const requestedWith = firstHeaderValue(input.requestedWith);
  if (requestedWith !== 'XMLHttpRequest') {
    return false;
  }

  const secFetchSite = firstHeaderValue(input.secFetchSite).toLowerCase();
  if (secFetchSite && secFetchSite !== 'same-origin') {
    return false;
  }

  const rawProto = firstHeaderValue(input.forwardedProto) || firstHeaderValue(input.protocol) || 'http';
  const proto = rawProto.toLowerCase() === 'https' ? 'https' : 'http';
  const host = firstHeaderValue(input.host);
  const forwardedHost = firstHeaderValue(input.forwardedHost);

  const expectedOrigins = new Set<string>();
  if (host) {
    const hostOrigin = parseHttpOrigin(`${proto}://${host}`);
    if (hostOrigin) expectedOrigins.add(hostOrigin);
  }
  if (forwardedHost && (!host || isLoopbackHost(host))) {
    const fwdOrigin = parseHttpOrigin(`${proto}://${forwardedHost}`);
    if (fwdOrigin) expectedOrigins.add(fwdOrigin);
  }
  const configuredAppOrigin = parseHttpOrigin(input.appUrl);
  if (configuredAppOrigin) {
    expectedOrigins.add(configuredAppOrigin);
  }

  if (expectedOrigins.size === 0) {
    return false;
  }

  const rawOrigin = firstHeaderValue(input.origin);
  if (rawOrigin) {
    const parsedOrigin = parseHttpOrigin(rawOrigin);
    return parsedOrigin !== null && expectedOrigins.has(parsedOrigin);
  }

  const rawReferer = firstHeaderValue(input.referer);
  if (rawReferer) {
    const parsedReferer = parseHttpOrigin(rawReferer);
    return parsedReferer !== null && expectedOrigins.has(parsedReferer);
  }

  return secFetchSite === 'same-origin';
}


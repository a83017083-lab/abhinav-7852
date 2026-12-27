import { execFileSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {
  cloneDefaultSiteContent,
  type AdminInquiry,
  type AdminInquiryStatus,
  type AuditLogEntry,
  type MediaAsset,
  type ProjectVersionEntry,
  type SignInLogEntry,
  type SignInOutcome,
  type SiteContent,
} from '../data/siteContent.ts';
import { isSafePublicUrl } from './adminAuth.ts';
import {
  computeChangedFields,
  computeProjectChangedFields,
  filterPublishedContentForPublic,
  normalizePublishState,
  promoteScheduledContent,
  validateImageBufferMagicBytes,
} from './cmsHelpers.ts';

export interface StoredAdminAuth {
  username: string;
  passwordHash: string;
  totpSecret?: string;
  lastUsedTotpStep?: number | null;
  recoveryCodeHashes: string[];
  createdAt: string;
  updatedAt: string;
  source: 'vault' | 'env';
}

const DATA_ROOT = path.resolve(process.cwd(), '.data');
const MEDIA_ROOT = path.resolve(DATA_ROOT, 'media');
const ALLOWED_RESIZE_WIDTHS = new Set([400, 800, 1200, 1600]);

function resolveDataFile(filename: string): string {
  const safeName = path.basename(filename);
  const target = path.resolve(DATA_ROOT, safeName);
  if (!target.startsWith(DATA_ROOT + path.sep)) {
    throw new Error('Blocked unsafe data path resolution.');
  }
  return target;
}

function resolveMediaPath(filename: string): string {
  const safeName = path.basename(filename);
  if (!/^[a-zA-Z0-9._-]+$/.test(safeName)) {
    throw new Error('Invalid media filename.');
  }
  const target = path.resolve(MEDIA_ROOT, safeName);
  if (!target.startsWith(MEDIA_ROOT + path.sep)) {
    throw new Error('Blocked unsafe media path resolution.');
  }
  return target;
}

function ensureDataDir(): void {
  if (!fs.existsSync(DATA_ROOT)) {
    fs.mkdirSync(DATA_ROOT, { recursive: true, mode: 0o700 });
  }
}

function ensureMediaDir(): void {
  ensureDataDir();
  if (!fs.existsSync(MEDIA_ROOT)) {
    fs.mkdirSync(MEDIA_ROOT, { recursive: true, mode: 0o700 });
  }
}

function readJsonFile<T>(filename: string, fallback: T, failClosed = false): T {
  const filePath = resolveDataFile(filename);
  if (!fs.existsSync(filePath)) return fallback;
  try {
    const raw = fs.readFileSync(filePath, 'utf8');
    return JSON.parse(raw) as T;
  } catch (err) {
    if (failClosed) {
      throw new Error(
        `CRITICAL: Refusing to treat unreadable/corrupt "${filename}" as uninitialized: ${
          err instanceof Error ? err.message : String(err)
        }`
      );
    }
    console.error(`[CmsStore] Failed to parse "${filename}", using fallback.`);
    return fallback;
  }
}

function writeJsonFileAtomic(filename: string, data: unknown): void {
  ensureDataDir();
  const target = resolveDataFile(filename);
  const tmpPath = `${target}.${crypto.randomBytes(6).toString('hex')}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(data, null, 2), { encoding: 'utf8', mode: 0o600 });
  fs.renameSync(tmpPath, target);
}

export function assertSafeUrlsInSiteContent(content: SiteContent): string | null {
  if (!isSafePublicUrl(content.profile.portraitUrl)) {
    return 'Profile portrait URL must be http(s) or a relative path.';
  }
  if (content.profile.resumeUrl && !isSafePublicUrl(content.profile.resumeUrl)) {
    return 'Resume URL must be http(s) or a relative path.';
  }
  if (content.profile.bookingUrl && !isSafePublicUrl(content.profile.bookingUrl)) {
    return 'Booking URL must be http(s) or a relative path.';
  }
  const extraProfile = content.profile as unknown as Record<string, unknown>;
  for (const field of ['orbitVideoUrl', 'orbitPosterUrl', 'ambientVideoHlsUrl']) {
    const val = extraProfile[field];
    if (typeof val === 'string' && val.trim() && !isSafePublicUrl(val)) {
      return `Profile ${field} must be http(s) or a relative path.`;
    }
  }
  for (const s of content.profile.socialLinks) {
    if (!isSafePublicUrl(s.url)) {
      return `Social link "${s.label}" contains an unsafe URL.`;
    }
  }
  for (const card of content.socialCards) {
    if (!isSafePublicUrl(card.url) || !isSafePublicUrl(card.avatarUrl)) {
      return `Social card "${card.platform}" contains an unsafe URL.`;
    }
  }
  for (const p of content.projects) {
    if (p.liveUrl && !isSafePublicUrl(p.liveUrl)) {
      return `Project "${p.title}" liveUrl must be a valid http(s) URL.`;
    }
    if (p.repoUrl && !isSafePublicUrl(p.repoUrl)) {
      return `Project "${p.title}" repoUrl must be a valid http(s) URL.`;
    }
    if (p.walkthroughUrl && !isSafePublicUrl(p.walkthroughUrl)) {
      return `Project "${p.title}" walkthroughUrl must be a valid http(s) URL.`;
    }
    if (p.previewImage && !isSafePublicUrl(p.previewImage)) {
      return `Project "${p.title}" previewImage must be a valid http(s) or relative path.`;
    }
    const gallery = (p as unknown as Record<string, unknown>).gallery;
    if (Array.isArray(gallery)) {
      for (const item of gallery) {
        const gUrl = typeof item === 'string' ? item : (item as { url?: string })?.url;
        if (typeof gUrl === 'string' && gUrl.trim() && !isSafePublicUrl(gUrl)) {
          return `Project "${p.title}" gallery contains an unsafe URL.`;
        }
      }
    }
  }
  return null;
}

const LEGACY_PORTRAIT_URLS = new Set([
  '/assets/aistudio/IMG-20261104-WA0013_629a349c.jpg',
  '/abhinav-portrait.jpg',
]);

function sanitizeSocialUrl(url: string, fallbackUrl: string): string {
  if (!url) return fallbackUrl;
  if (/linkedin\.com\/public-profile\/settings/i.test(url)) {
    return fallbackUrl;
  }
  if (/instagram\.com\/abhinavbuilds0/i.test(url) && url.includes('?')) {
    return url.split('?')[0].replace(/\/?$/, '/');
  }
  return url;
}

function mergeWithDefaults(candidate: Partial<SiteContent>): SiteContent {
  const base = cloneDefaultSiteContent();
  const baseProjectMap = new Map(base.projects.map((p) => [p.id, p]));
  const baseNoteMap = new Map(base.journalEntries.map((n) => [n.id, n]));
  const baseSocialCardMap = new Map(base.socialCards.map((c) => [c.id, c]));
  const baseSocialLinkMap = new Map(base.profile.socialLinks.map((s) => [s.label.toLowerCase(), s]));

  const mergedProfile = { ...base.profile, ...(candidate.profile ?? {}) };
  if (LEGACY_PORTRAIT_URLS.has(mergedProfile.portraitUrl)) {
    mergedProfile.portraitUrl = base.profile.portraitUrl;
  }
  if (mergedProfile.resumeUrl === '/assets/Abhinav-Kumar-Resume-PLACEHOLDER.pdf') {
    mergedProfile.resumeUrl = base.profile.resumeUrl;
  }
  if (mergedProfile.bookingUrl === 'https://cal.com/abhinav-kumar-placeholder') {
    mergedProfile.bookingUrl = '';
  }
  mergedProfile.socialLinks = (
    Array.isArray(mergedProfile.socialLinks) ? mergedProfile.socialLinks : base.profile.socialLinks
  ).map((link) => {
    const def = baseSocialLinkMap.get(link.label.toLowerCase());
    return {
      ...link,
      url: sanitizeSocialUrl(link.url, def?.url ?? link.url),
    };
  });

  const hasPlaceholderText = (text?: string): boolean =>
    Boolean(text && /details to be updated|to be updated|replace with|coming soon|sample placeholder/i.test(text));

  const mergedProjects = (Array.isArray(candidate.projects) ? candidate.projects : base.projects).map((p) => {
    const def = baseProjectMap.get(p.id);
    const hasCustomPreview = Boolean(p.previewImage && p.previewImage.trim().length > 0);
    const staleIntegrations = Array.isArray(p.integrations) && p.integrations.some((item) => hasPlaceholderText(item));
    return {
      ...p,
      slug: p.slug || def?.slug,
      previewImage: hasCustomPreview ? p.previewImage : def?.previewImage,
      previewCaption: hasPlaceholderText(p.previewCaption) && def ? def.previewCaption : p.previewCaption,
      isPreviewPlaceholder: hasCustomPreview ? p.isPreviewPlaceholder : (def?.isPreviewPlaceholder ?? p.isPreviewPlaceholder),
      integrations: staleIntegrations && def ? def.integrations : p.integrations,
      deploymentInfo: hasPlaceholderText(p.deploymentInfo) && def ? def.deploymentInfo : p.deploymentInfo,
      resultMetrics: p.resultMetrics && p.resultMetrics.length > 0 ? p.resultMetrics : def?.resultMetrics,
      outcome: p.outcome || def?.outcome,
      repoUrl: p.repoUrl || def?.repoUrl,
      walkthroughUrl: p.walkthroughUrl || def?.walkthroughUrl,
      publishState: normalizePublishState(p.publishState),
    };
  });

  const mergedNotes = (Array.isArray(candidate.journalEntries) ? candidate.journalEntries : base.journalEntries).map(
    (entry) => {
      const def = baseNoteMap.get(entry.id);
      return {
        ...entry,
        slug: entry.slug || def?.slug,
        body: entry.body && entry.body.length > 0 ? entry.body : def?.body,
        readTime: entry.readTime || def?.readTime,
        publishedAt: entry.publishedAt || def?.publishedAt,
      };
    }
  );

  const mergedSocialCards = (Array.isArray(candidate.socialCards) ? candidate.socialCards : base.socialCards).map(
    (card) => {
      const def = baseSocialCardMap.get(card.id);
      const allDashes =
        Array.isArray(card.metrics) &&
        card.metrics.length > 0 &&
        card.metrics.every((m) => !m.value || m.value.trim() === '—' || m.value.trim() === '-');
      return {
        ...card,
        url: sanitizeSocialUrl(card.url, def?.url ?? card.url),
        avatarUrl: LEGACY_PORTRAIT_URLS.has(card.avatarUrl) ? base.profile.portraitUrl : card.avatarUrl,
        metrics: allDashes && def ? def.metrics : card.metrics,
      };
    }
  );

  const baseStartupMap = new Map(base.startups.map((s) => [s.id, s]));
  const mergedStartups = (Array.isArray(candidate.startups) ? candidate.startups : base.startups).map((s) => {
    const def = baseStartupMap.get(s.id);
    if (
      def &&
      (s.isPlaceholder ||
        hasPlaceholderText(s.role) ||
        hasPlaceholderText(s.websiteStatus) ||
        s.services?.some((srv) => hasPlaceholderText(srv)))
    ) {
      return def;
    }
    return s;
  });

  const baseTestimonialMap = new Map((base.testimonials ?? []).map((t) => [t.id, t]));
  const mergedTestimonials = (
    Array.isArray(candidate.testimonials) ? candidate.testimonials : (base.testimonials ?? [])
  ).map((t) => {
    const def = baseTestimonialMap.get(t.id);
    if (def && (t.isPlaceholder || hasPlaceholderText(t.quote) || /\(sample\)/i.test(t.name))) {
      return def;
    }
    return t;
  });

  return {
    profile: mergedProfile,
    marquee: { ...base.marquee, ...(candidate.marquee ?? {}) },
    chapters: {
      about: { ...base.chapters.about, ...(candidate.chapters?.about ?? {}) },
      work: { ...base.chapters.work, ...(candidate.chapters?.work ?? {}) },
      now: { ...base.chapters.now, ...(candidate.chapters?.now ?? {}) },
    },
    about: { ...base.about, ...(candidate.about ?? {}) },
    learningAreas: Array.isArray(candidate.learningAreas) ? candidate.learningAreas : base.learningAreas,
    projects: mergedProjects,
    startups: mergedStartups,
    services: Array.isArray(candidate.services) ? candidate.services : base.services,
    testimonials: mergedTestimonials,
    capabilities: Array.isArray(candidate.capabilities) ? candidate.capabilities : base.capabilities,
    processSteps: Array.isArray(candidate.processSteps) ? candidate.processSteps : base.processSteps,
    skillCategories: Array.isArray(candidate.skillCategories) ? candidate.skillCategories : base.skillCategories,
    journalEntries: mergedNotes,
    socialCards: mergedSocialCards,
    sectionVisibility: { ...base.sectionVisibility, ...(candidate.sectionVisibility ?? {}) },
    seo: { ...base.seo, ...(candidate.seo ?? {}) },
    footer: { ...base.footer, ...(candidate.footer ?? {}) },
    updatedAt: candidate.updatedAt ?? new Date().toISOString(),
  };
}

function probeImageDimensions(filePath: string): { width: number; height: number } {
  try {
    const out = execFileSync('identify', ['-format', '%w %h', filePath], {
      encoding: 'utf8',
      timeout: 5000,
    }).trim();
    const [wStr, hStr] = out.split(/\s+/);
    const width = Number.parseInt(wStr, 10);
    const height = Number.parseInt(hStr, 10);
    if (Number.isFinite(width) && Number.isFinite(height) && width > 0 && height > 0) {
      return { width, height };
    }
  } catch {
    // Fallback if identify is unavailable
  }
  return { width: 0, height: 0 };
}

export class CmsStore {
  private content: SiteContent;
  private inquiries: AdminInquiry[];
  private auditLogs: AuditLogEntry[];
  private signInLogs: SignInLogEntry[];
  private projectVersions: Record<string, ProjectVersionEntry[]>;
  private mediaLibrary: MediaAsset[];
  private authRecord: StoredAdminAuth | null;

  constructor() {
    const savedContent = readJsonFile<Partial<SiteContent> | null>('cms-content.json', null);
    this.content = savedContent ? mergeWithDefaults(savedContent) : cloneDefaultSiteContent();
    this.inquiries = readJsonFile<AdminInquiry[]>('inquiries.json', []);
    this.auditLogs = readJsonFile<AuditLogEntry[]>('audit-log.json', []);
    this.signInLogs = readJsonFile<SignInLogEntry[]>('signin-log.json', []);
    this.projectVersions = readJsonFile<Record<string, ProjectVersionEntry[]>>('project-versions.json', {});
    this.mediaLibrary = readJsonFile<MediaAsset[]>('media-library.json', []);
    this.authRecord = readJsonFile<StoredAdminAuth | null>('admin-auth.json', null, true);
  }

  private promoteScheduledIfNeeded(): void {
    const result = promoteScheduledContent(this.content, Date.now());
    if (result.changed) {
      this.content = result.content;
      writeJsonFileAtomic('cms-content.json', this.content);
      this.logAudit(
        'scheduler',
        'SCHEDULED_PUBLISHED',
        'Auto-Publisher',
        `Automatically published scheduled item(s): ${result.promotedItems.join(', ')}.`,
        result.promotedItems
      );
    }
  }

  getAuthRecord(): StoredAdminAuth | null {
    return this.authRecord;
  }

  saveAuthRecord(record: StoredAdminAuth): void {
    this.authRecord = record;
    writeJsonFileAtomic('admin-auth.json', record);
  }

  getContent(): SiteContent {
    this.promoteScheduledIfNeeded();
    return this.content;
  }

  getPublishedContent(): SiteContent {
    this.promoteScheduledIfNeeded();
    return filterPublishedContentForPublic(this.content);
  }

  saveContent(
    incoming: Partial<SiteContent>,
    actor = 'admin'
  ): { ok: true; content: SiteContent; changedFields: string[] } | { ok: false; error: string } {
    if (!incoming || typeof incoming !== 'object') {
      return { ok: false, error: 'Invalid site content payload.' };
    }
    this.promoteScheduledIfNeeded();
    const prev = this.content;
    const nowIso = new Date().toISOString();

    const merged = mergeWithDefaults({
      ...prev,
      ...incoming,
      updatedAt: nowIso,
    });

    const urlError = assertSafeUrlsInSiteContent(merged);
    if (urlError) {
      return { ok: false, error: urlError };
    }

    const changedFields = computeChangedFields(prev, merged);

    // Snapshot previous versions of any modified projects and stamp updatedAt
    const prevById = new Map(prev.projects.map((p) => [p.id, p]));
    let versionsChanged = false;
    merged.projects = merged.projects.map((nextProj) => {
      const prevProj = prevById.get(nextProj.id);
      if (!prevProj) {
        return { ...nextProj, updatedAt: nowIso };
      }
      const pDiff = computeProjectChangedFields(prevProj, nextProj);
      if (pDiff.length > 0) {
        const entry: ProjectVersionEntry = {
          versionId: `ver_${crypto.randomBytes(5).toString('hex')}`,
          projectId: prevProj.id,
          savedAt: nowIso,
          actor: actor.slice(0, 60),
          changedFields: pDiff,
          snapshot: JSON.parse(JSON.stringify(prevProj)),
        };
        const existing = this.projectVersions[prevProj.id] ?? [];
        this.projectVersions[prevProj.id] = [entry, ...existing].slice(0, 25);
        versionsChanged = true;
        return { ...nextProj, updatedAt: nowIso };
      }
      return { ...nextProj, updatedAt: prevProj.updatedAt ?? nextProj.updatedAt };
    });

    // Stamp updatedAt on chapters whose publishState or scheduledPublishAt changed
    for (const key of ['about', 'work', 'now'] as const) {
      const prevCh = prev.chapters[key];
      const nextCh = merged.chapters[key];
      if (
        prevCh.publishState !== nextCh.publishState ||
        (prevCh.scheduledPublishAt || '') !== (nextCh.scheduledPublishAt || '')
      ) {
        merged.chapters[key] = { ...nextCh, updatedAt: nowIso };
      }
    }

    this.content = merged;
    writeJsonFileAtomic('cms-content.json', this.content);
    if (versionsChanged) {
      writeJsonFileAtomic('project-versions.json', this.projectVersions);
    }

    return { ok: true, content: this.content, changedFields };
  }

  resetContent(actor = 'admin'): SiteContent {
    const nowIso = new Date().toISOString();
    // Snapshot current projects before resetting so nothing is permanently lost
    for (const proj of this.content.projects) {
      const entry: ProjectVersionEntry = {
        versionId: `ver_${crypto.randomBytes(5).toString('hex')}`,
        projectId: proj.id,
        savedAt: nowIso,
        actor: actor.slice(0, 60),
        changedFields: ['reset_backup'],
        snapshot: JSON.parse(JSON.stringify(proj)),
      };
      const existing = this.projectVersions[proj.id] ?? [];
      this.projectVersions[proj.id] = [entry, ...existing].slice(0, 25);
    }
    writeJsonFileAtomic('project-versions.json', this.projectVersions);

    this.content = {
      ...cloneDefaultSiteContent(),
      updatedAt: nowIso,
    };
    writeJsonFileAtomic('cms-content.json', this.content);
    return this.content;
  }

  // =========================================================================
  // PROJECT VERSION HISTORY
  // =========================================================================
  getProjectVersions(projectId: string): ProjectVersionEntry[] {
    return this.projectVersions[projectId] ?? [];
  }

  restoreProjectVersion(
    projectId: string,
    versionId: string,
    actor = 'admin'
  ): { ok: true; content: SiteContent; restoredTitle: string } | { ok: false; error: string } {
    const versions = this.projectVersions[projectId] ?? [];
    const targetVersion = versions.find((v) => v.versionId === versionId);
    if (!targetVersion) {
      return { ok: false, error: 'Project version snapshot not found.' };
    }

    const idx = this.content.projects.findIndex((p) => p.id === projectId);
    if (idx === -1) {
      return { ok: false, error: 'Target project no longer exists.' };
    }

    const nowIso = new Date().toISOString();
    const currentProj = this.content.projects[idx];
    const backupEntry: ProjectVersionEntry = {
      versionId: `ver_${crypto.randomBytes(5).toString('hex')}`,
      projectId,
      savedAt: nowIso,
      actor: actor.slice(0, 60),
      changedFields: ['pre_restore_snapshot'],
      snapshot: JSON.parse(JSON.stringify(currentProj)),
    };
    this.projectVersions[projectId] = [backupEntry, ...versions].slice(0, 25);

    const restoredProject = {
      ...JSON.parse(JSON.stringify(targetVersion.snapshot)),
      id: projectId,
      publishState: normalizePublishState(targetVersion.snapshot.publishState),
      updatedAt: nowIso,
    };

    const nextProjects = [
      ...this.content.projects.slice(0, idx),
      restoredProject,
      ...this.content.projects.slice(idx + 1),
    ];

    this.content = {
      ...this.content,
      projects: nextProjects,
      updatedAt: nowIso,
    };
    writeJsonFileAtomic('cms-content.json', this.content);
    writeJsonFileAtomic('project-versions.json', this.projectVersions);

    return { ok: true, content: this.content, restoredTitle: restoredProject.title };
  }

  // =========================================================================
  // MEDIA LIBRARY (UPLOAD, IMAGE RESIZING, THUMBNAILS & ALT TEXT)
  // =========================================================================
  listMedia(): MediaAsset[] {
    return this.mediaLibrary;
  }

  addMediaFromBase64(input: {
    dataUrlOrBase64: string;
    originalName?: string;
    alt?: string;
    maxWidth?: number | null;
    convertToWebp?: boolean;
  }): { ok: true; asset: MediaAsset } | { ok: false; error: string } {
    const rawStr = typeof input.dataUrlOrBase64 === 'string' ? input.dataUrlOrBase64.trim() : '';
    if (!rawStr) {
      return { ok: false, error: 'Missing image payload.' };
    }

    const base64Body = rawStr.includes(',') ? rawStr.slice(rawStr.indexOf(',') + 1) : rawStr;
    let buffer: Buffer;
    try {
      buffer = Buffer.from(base64Body, 'base64');
    } catch {
      return { ok: false, error: 'Invalid base64 image encoding.' };
    }

    const validated = validateImageBufferMagicBytes(buffer, 5 * 1024 * 1024);
    if (!validated.valid) {
      return { ok: false, error: validated.error };
    }

    ensureMediaDir();
    const id = `med_${crypto.randomBytes(6).toString('hex')}`;
    const safeSlug = (input.originalName || 'image')
      .replace(/\.[^.]+$/, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 32) || 'image';

    const wantWebp = input.convertToWebp !== false;
    let outputExt: 'png' | 'jpg' | 'webp' = wantWebp ? 'webp' : validated.extension;
    let outputMime: 'image/png' | 'image/jpeg' | 'image/webp' = wantWebp
      ? 'image/webp'
      : validated.mimeType;

    let filename = `${safeSlug}-${id}.${outputExt}`;
    let thumbFilename = `thumb-${safeSlug}-${id}.${outputExt}`;
    const tmpFilename = `tmp-${id}.${validated.extension}`;

    const tmpPath = resolveMediaPath(tmpFilename);
    let finalPath = resolveMediaPath(filename);
    let thumbPath = resolveMediaPath(thumbFilename);

    try {
      fs.writeFileSync(tmpPath, buffer, { mode: 0o600 });

      const resizeWidth =
        typeof input.maxWidth === 'number' && ALLOWED_RESIZE_WIDTHS.has(input.maxWidth)
          ? input.maxWidth
          : null;

      try {
        const convertArgs = [tmpPath, '-auto-orient', '-strip'];
        if (resizeWidth) {
          convertArgs.push('-resize', `${resizeWidth}x>`);
        }
        if (outputExt === 'jpg' || outputExt === 'webp') {
          convertArgs.push('-quality', '86');
        }
        convertArgs.push(finalPath);
        execFileSync('convert', convertArgs, { timeout: 12000 });

        // Generate 360px grid thumbnail
        execFileSync(
          'convert',
          [finalPath, '-auto-orient', '-strip', '-resize', '360x>', '-quality', '82', thumbPath],
          { timeout: 10000 }
        );
      } catch {
        // Safe fallback if ImageMagick fails on an edge-case image: keep original validated format
        outputExt = validated.extension;
        outputMime = validated.mimeType;
        filename = `${safeSlug}-${id}.${outputExt}`;
        thumbFilename = `thumb-${safeSlug}-${id}.${outputExt}`;
        finalPath = resolveMediaPath(filename);
        thumbPath = resolveMediaPath(thumbFilename);
        fs.copyFileSync(tmpPath, finalPath);
        fs.copyFileSync(tmpPath, thumbPath);
      }

      const stat = fs.statSync(finalPath);
      const dims = probeImageDimensions(finalPath);
      const nowIso = new Date().toISOString();

      const asset: MediaAsset = {
        id,
        filename,
        thumbFilename,
        url: `/api/media/${filename}`,
        thumbUrl: `/api/media/${thumbFilename}`,
        alt: (input.alt || safeSlug.replace(/-/g, ' ')).trim().slice(0, 220),
        width: dims.width,
        height: dims.height,
        sizeBytes: stat.size,
        mimeType: outputMime,
        createdAt: nowIso,
        updatedAt: nowIso,
      };

      this.mediaLibrary = [asset, ...this.mediaLibrary].slice(0, 250);
      writeJsonFileAtomic('media-library.json', this.mediaLibrary);
      return { ok: true, asset };
    } finally {
      if (fs.existsSync(tmpPath)) {
        try {
          fs.unlinkSync(tmpPath);
        } catch {
          // ignore cleanup failure
        }
      }
    }
  }

  updateMediaAlt(id: string, alt: string): MediaAsset | null {
    const idx = this.mediaLibrary.findIndex((m) => m.id === id);
    if (idx === -1) return null;
    const updated: MediaAsset = {
      ...this.mediaLibrary[idx],
      alt: alt.trim().slice(0, 220),
      updatedAt: new Date().toISOString(),
    };
    this.mediaLibrary = [
      ...this.mediaLibrary.slice(0, idx),
      updated,
      ...this.mediaLibrary.slice(idx + 1),
    ];
    writeJsonFileAtomic('media-library.json', this.mediaLibrary);
    return updated;
  }

  deleteMedia(id: string): boolean {
    const target = this.mediaLibrary.find((m) => m.id === id);
    if (!target) return false;
    this.mediaLibrary = this.mediaLibrary.filter((m) => m.id !== id);
    writeJsonFileAtomic('media-library.json', this.mediaLibrary);

    for (const fname of [target.filename, target.thumbFilename]) {
      try {
        const filePath = resolveMediaPath(fname);
        if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
      } catch {
        // ignore missing file
      }
    }
    return true;
  }

  resolvePublicMediaFile(filename: string): { filePath: string; mimeType: string } | null {
    try {
      const filePath = resolveMediaPath(filename);
      if (!fs.existsSync(filePath)) return null;
      const ext = path.extname(filePath).toLowerCase();
      const mimeType =
        ext === '.png'
          ? 'image/png'
          : ext === '.webp'
            ? 'image/webp'
            : ext === '.jpg' || ext === '.jpeg'
              ? 'image/jpeg'
              : null;
      if (!mimeType) return null;
      return { filePath, mimeType };
    } catch {
      return null;
    }
  }

  // =========================================================================
  // INQUIRIES CRM
  // =========================================================================
  getInquiries(): AdminInquiry[] {
    return this.inquiries;
  }

  addInquiry(input: {
    name: string;
    email: string;
    phone?: string;
    company?: string;
    budget?: string;
    subject: string;
    message: string;
    aiTrack?: string;
    aiImpactScore?: number;
    aiReady?: boolean;
  }): AdminInquiry {
    const now = new Date().toISOString();
    const cleanPhone = input.phone?.trim().slice(0, 32) || '';
    const cleanCompany = input.company?.trim().slice(0, 120) || '';
    const cleanBudget = input.budget?.trim().slice(0, 80) || '';
    const record: AdminInquiry = {
      id: `inq_${crypto.randomBytes(6).toString('hex')}`,
      name: input.name.trim().slice(0, 100),
      email: input.email.trim().slice(0, 160),
      ...(cleanPhone ? { phone: cleanPhone } : {}),
      ...(cleanCompany ? { company: cleanCompany } : {}),
      ...(cleanBudget ? { budget: cleanBudget } : {}),
      subject: input.subject.trim().slice(0, 140),
      message: input.message.trim().slice(0, 2000),
      status: 'new',
      notes: '',
      ...(input.aiTrack ? { aiTrack: input.aiTrack.slice(0, 60) } : {}),
      ...(typeof input.aiImpactScore === 'number'
        ? { aiImpactScore: Math.max(0, Math.min(100, Math.round(input.aiImpactScore))) }
        : {}),
      ...(typeof input.aiReady === 'boolean' ? { aiReady: input.aiReady } : {}),
      createdAt: now,
      updatedAt: now,
    };
    this.inquiries = [record, ...this.inquiries].slice(0, 500);
    writeJsonFileAtomic('inquiries.json', this.inquiries);
    return record;
  }

  updateInquiry(
    id: string,
    patch: { status?: AdminInquiryStatus; notes?: string }
  ): AdminInquiry | null {
    const allowedStatuses: AdminInquiryStatus[] = ['new', 'reviewed', 'replied', 'archived'];
    const idx = this.inquiries.findIndex((item) => item.id === id);
    if (idx === -1) return null;
    const current = this.inquiries[idx];
    const nextStatus =
      patch.status && allowedStatuses.includes(patch.status) ? patch.status : current.status;
    const nextNotes =
      typeof patch.notes === 'string' ? patch.notes.slice(0, 1000) : current.notes;

    const updated: AdminInquiry = {
      ...current,
      status: nextStatus,
      notes: nextNotes,
      updatedAt: new Date().toISOString(),
    };
    this.inquiries = [
      ...this.inquiries.slice(0, idx),
      updated,
      ...this.inquiries.slice(idx + 1),
    ];
    writeJsonFileAtomic('inquiries.json', this.inquiries);
    return updated;
  }

  deleteInquiry(id: string): boolean {
    const prevLen = this.inquiries.length;
    this.inquiries = this.inquiries.filter((item) => item.id !== id);
    if (this.inquiries.length === prevLen) return false;
    writeJsonFileAtomic('inquiries.json', this.inquiries);
    return true;
  }

  // =========================================================================
  // SIGN-IN LOGS & FIELD-LEVEL AUDIT LOGS
  // =========================================================================
  getSignInLogs(): SignInLogEntry[] {
    return this.signInLogs;
  }

  recordSignIn(input: {
    username: string;
    ip: string;
    userAgent: string;
    outcome: SignInOutcome;
    method: string;
  }): SignInLogEntry {
    const entry: SignInLogEntry = {
      id: `sin_${crypto.randomBytes(5).toString('hex')}`,
      timestamp: new Date().toISOString(),
      username: (input.username || 'unknown').slice(0, 60),
      ip: (input.ip || 'unknown').slice(0, 64),
      userAgent: (input.userAgent || 'unknown').slice(0, 140),
      outcome: input.outcome,
      method: input.method.slice(0, 60),
    };
    this.signInLogs = [entry, ...this.signInLogs].slice(0, 100);
    writeJsonFileAtomic('signin-log.json', this.signInLogs);
    return entry;
  }

  getAuditLogs(): AuditLogEntry[] {
    return this.auditLogs;
  }

  logAudit(
    actor: string,
    action: string,
    target: string,
    detail: string,
    changedFields?: string[]
  ): AuditLogEntry {
    const entry: AuditLogEntry = {
      id: `aud_${crypto.randomBytes(5).toString('hex')}`,
      timestamp: new Date().toISOString(),
      actor: actor.slice(0, 60),
      action: action.slice(0, 80),
      target: target.slice(0, 80),
      detail: detail.slice(0, 260),
      ...(changedFields && changedFields.length > 0 ? { changedFields: changedFields.slice(0, 40) } : {}),
    };
    this.auditLogs = [entry, ...this.auditLogs].slice(0, 250);
    writeJsonFileAtomic('audit-log.json', this.auditLogs);
    return entry;
  }
}

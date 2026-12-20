import crypto from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import { Router } from 'express';
import QRCode from 'qrcode';
import {
  SlidingWindowLimiter,
  buildOtpAuthUri,
  formatTotpSecretForDisplay,
  generateRecoveryCodes,
  generateTotpSecret,
  hashPassword,
  hashRecoveryCode,
  parseCookieHeader,
  signToken,
  timingSafeStringEqual,
  validatePasswordStrength,
  validateUsername,
  verifyPassword,
  verifyRecoveryCode,
  verifyToken,
  verifyTotpCode,
} from './adminAuth.ts';
import { getNextScheduledItem, normalizePublishState } from './cmsHelpers.ts';
import { CmsStore, type StoredAdminAuth } from './cmsStore.ts';
import { bridgePublicInquiryToLead } from './crmService.ts';
import type { AdminInquiryStatus, SiteContent } from '../data/siteContent.ts';

interface AuthenticatedRequest extends Request {
  adminUser?: {
    username: string;
    jti: string;
    exp: number;
  };
}

interface PendingSetup {
  username: string;
  passwordHash: string;
  totpSecret: string;
  expiresAt: number;
}

interface PendingRotation {
  username: string;
  totpSecret: string;
  expiresAt: number;
}

const DUMMY_PASSWORD_HASH = hashPassword(crypto.randomBytes(24).toString('hex'));
const ISSUER_NAME = 'Abhinav Portfolio Admin';
const SESSION_TTL_SECONDS = 8 * 60 * 60; // 8 hours
const CHALLENGE_TTL_SECONDS = 5 * 60; // 5 minutes
const MAX_AUTH_ATTEMPTS = 5;
const LOCKOUT_WINDOW_MS = 15 * 60 * 1000;

function getClientIp(req: Request): string {
  const forwarded = req.headers['x-forwarded-for'];
  if (typeof forwarded === 'string' && forwarded.trim()) {
    return forwarded.split(',')[0].trim();
  }
  return req.socket.remoteAddress || 'unknown';
}

function getUserAgent(req: Request): string {
  const ua = req.headers['user-agent'];
  return typeof ua === 'string' ? ua.slice(0, 140) : 'unknown';
}

const SESSION_COOKIE_NAME = 'admin_session';

function extractBearerToken(req: Request): string | null {
  const header = req.headers.authorization;
  if (!header || typeof header !== 'string') return null;
  if (!header.startsWith('Bearer ')) return null;
  const token = header.slice(7).trim();
  return token.length > 0 ? token : null;
}

function isSecureRequest(req: Request): boolean {
  if (req.secure) return true;
  const proto = req.headers['x-forwarded-proto'];
  if (typeof proto === 'string' && proto.split(',')[0].trim() === 'https') return true;
  return process.env.NODE_ENV === 'production';
}

function setSessionCookie(req: Request, res: Response, token: string): void {
  const secure = isSecureRequest(req);
  const parts = [
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}`,
    'HttpOnly',
    'Path=/',
    `Max-Age=${SESSION_TTL_SECONDS}`,
    secure ? 'SameSite=None' : 'SameSite=Lax',
  ];
  if (secure) {
    parts.push('Secure', 'Partitioned');
  }
  res.setHeader('Set-Cookie', parts.join('; '));
}

function clearSessionCookie(req: Request, res: Response): void {
  const secure = isSecureRequest(req);
  const parts = [
    `${SESSION_COOKIE_NAME}=`,
    'HttpOnly',
    'Path=/',
    'Max-Age=0',
    secure ? 'SameSite=None' : 'SameSite=Lax',
  ];
  if (secure) {
    parts.push('Secure', 'Partitioned');
  }
  res.setHeader('Set-Cookie', parts.join('; '));
}

export function createAdminAndCmsRouter(): Router {
  return createAdminAndCmsBundle().router;
}

export function createAdminAndCmsBundle(): {
  router: Router;
  store: CmsStore;
  verifySessionToken: (req: Request) => { username: string; jti: string; exp: number } | null;
} {
  const router = Router();
  const store = new CmsStore();

  const rawSessionSecret = process.env.ADMIN_SESSION_SECRET?.trim();
  const sessionSecret: Buffer = rawSessionSecret
    ? crypto.createHash('sha256').update(rawSessionSecret).digest()
    : crypto.randomBytes(32);

  // Optional shared API key for cross-origin Admin App -> Shared Backend calls.
  // Never exposed to the public portfolio app.
  const configuredAdminApiKey = process.env.ADMIN_API_KEY?.trim() || '';

  const envUsername = process.env.ADMIN_USERNAME?.trim() || '';
  const envPassword = process.env.ADMIN_PASSWORD?.trim() || '';
  const envTotpSecret = process.env.ADMIN_TOTP_SECRET?.trim().toUpperCase().replace(/[^A-Z2-7]/g, '') || '';
  const hasEnvCredentials = Boolean(envUsername && envPassword && envTotpSecret.length >= 16);
  const envAuthRecord: StoredAdminAuth | null = hasEnvCredentials
    ? {
        username: envUsername,
        passwordHash: hashPassword(envPassword),
        totpSecret: envTotpSecret,
        lastUsedTotpStep: null,
        recoveryCodeHashes: [],
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        source: 'env',
      }
    : null;

  const revokedJtis = new Set<string>();
  const pendingSetups = new Map<string, PendingSetup>();
  const pendingRotations = new Map<string, PendingRotation>();

  const authLimiter = new SlidingWindowLimiter(MAX_AUTH_ATTEMPTS, LOCKOUT_WINDOW_MS);
  const inquiryLimiter = new SlidingWindowLimiter(10, 15 * 60 * 1000);

  const getActiveAuth = (): StoredAdminAuth | null => {
    if (envAuthRecord) return envAuthRecord;
    return store.getAuthRecord();
  };

  const cleanupExpiredPending = () => {
    const now = Date.now();
    for (const [key, item] of pendingSetups.entries()) {
      if (item.expiresAt <= now) pendingSetups.delete(key);
    }
    for (const [key, item] of pendingRotations.entries()) {
      if (item.expiresAt <= now) pendingRotations.delete(key);
    }
  };

  // Optional app-level key guard on all /api/admin/* endpoints when ADMIN_API_KEY is configured
  router.use('/api/admin', (req: Request, res: Response, next: NextFunction) => {
    if (!configuredAdminApiKey) {
      next();
      return;
    }
    const provided = req.headers['x-admin-app-key'];
    if (typeof provided !== 'string' || !timingSafeStringEqual(provided, configuredAdminApiKey)) {
      res.status(403).json({ error: 'Invalid or missing Admin App key.' });
      return;
    }
    next();
  });

  const requireAdminAuth = (req: AuthenticatedRequest, res: Response, next: NextFunction): void => {
    const bearerToken = extractBearerToken(req);
    const cookies = parseCookieHeader(req.headers.cookie);
    const cookieToken = cookies[SESSION_COOKIE_NAME] || null;
    const token = bearerToken || cookieToken;
    const usedCookie = !bearerToken && Boolean(cookieToken);

    if (!token) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }

    // CSRF protection for cookie-authenticated state-changing requests
    const isMutating = !['GET', 'HEAD', 'OPTIONS'].includes(req.method.toUpperCase());
    if (usedCookie && isMutating) {
      const requestedWith = req.headers['x-requested-with'];
      if (requestedWith !== 'XMLHttpRequest') {
        res.status(403).json({ error: 'Missing required CSRF protection header.' });
        return;
      }
    }

    const payload = verifyToken(token, sessionSecret, 'admin_session');
    if (!payload || revokedJtis.has(payload.jti)) {
      if (usedCookie) clearSessionCookie(req, res);
      res.status(401).json({ error: 'Session expired or invalid. Please sign in again.' });
      return;
    }
    req.adminUser = {
      username: payload.sub,
      jti: payload.jti,
      exp: payload.exp,
    };
    next();
  };

  // =========================================================================
  // PUBLIC READ-ONLY HEALTH, MEDIA & PUBLISHED CONTENT ENDPOINTS
  // =========================================================================
  router.get('/api/health', (_req, res) => {
    const published = store.getPublishedContent();
    res.setHeader('Cache-Control', 'no-store');
    res.json({
      ok: true,
      service: 'portfolio-cms-backend',
      timestamp: new Date().toISOString(),
      publishedProjectsCount: published.projects.length,
    });
  });

  router.get('/api/site-content', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json(store.getPublishedContent());
  });

  router.get('/api/media/:filename', (req, res) => {
    const resolved = store.resolvePublicMediaFile(req.params.filename);
    if (!resolved) {
      res.status(404).json({ error: 'Media asset not found.' });
      return;
    }
    res.setHeader('Content-Type', resolved.mimeType);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    res.sendFile(resolved.filePath);
  });

  router.post('/api/inquiries', (req, res) => {
    const ip = getClientIp(req);
    const limit = inquiryLimiter.check(ip);
    if (!limit.allowed) {
      res.status(429).json({
        error: `Too many inquiries sent recently. Please try again in ${limit.retryAfterSec}s.`,
      });
      return;
    }

    const body = (req.body ?? {}) as Record<string, unknown>;
    const name = typeof body.name === 'string' ? body.name.trim() : '';
    const email = typeof body.email === 'string' ? body.email.trim() : '';
    const subject = typeof body.subject === 'string' ? body.subject.trim() : '';
    const message = typeof body.message === 'string' ? body.message.trim() : '';

    if (name.length < 2 || name.length > 100) {
      res.status(400).json({ error: 'Please provide your name (2–100 characters).' });
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 160) {
      res.status(400).json({ error: 'Please provide a valid email address.' });
      return;
    }
    if (subject.length < 2 || subject.length > 140) {
      res.status(400).json({ error: 'Please describe what you need (2–140 characters).' });
      return;
    }
    if (message.length < 10 || message.length > 2000) {
      res.status(400).json({ error: 'Message must be between 10 and 2000 characters.' });
      return;
    }

    inquiryLimiter.recordFailure(ip);
    const saved = store.addInquiry({
      name,
      email,
      subject,
      message,
      aiTrack: typeof body.aiTrack === 'string' ? body.aiTrack : undefined,
      aiImpactScore: typeof body.aiImpactScore === 'number' ? body.aiImpactScore : undefined,
      aiReady: typeof body.aiReady === 'boolean' ? body.aiReady : undefined,
    });

    void bridgePublicInquiryToLead({
      inquiryId: saved.id,
      name,
      email,
      subject,
      message,
      aiTrack: saved.aiTrack,
      aiImpactScore: saved.aiImpactScore,
      aiReady: saved.aiReady,
    });

    res.status(201).json({ id: saved.id, createdAt: saved.createdAt });
  });

  // =========================================================================
  // ADMIN AUTH ENDPOINTS (USERNAME + PASSWORD + AUTHENTICATOR 2FA ONLY)
  // =========================================================================
  router.get('/api/admin/auth/status', (_req, res) => {
    const active = getActiveAuth();
    res.setHeader('Cache-Control', 'no-store');
    res.json({
      configured: Boolean(active),
      setupRequired: !active,
      authMode: active?.source ?? 'vault',
      twoFactorRequired: true,
    });
  });

  router.get('/api/admin/auth/me', requireAdminAuth, (req: AuthenticatedRequest, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json({
      authenticated: true,
      username: req.adminUser?.username ?? '',
      expiresAt: (req.adminUser?.exp ?? 0) * 1000,
    });
  });

  router.post('/api/admin/auth/setup-init', async (req, res) => {
    cleanupExpiredPending();
    if (getActiveAuth()) {
      res.status(403).json({ error: 'Admin Vault is already configured and locked.' });
      return;
    }

    const body = (req.body ?? {}) as { username?: string; password?: string };
    const username = typeof body.username === 'string' ? body.username.trim() : '';
    const password = typeof body.password === 'string' ? body.password : '';

    const userErr = validateUsername(username);
    if (userErr) {
      res.status(400).json({ error: userErr });
      return;
    }
    const passErr = validatePasswordStrength(password);
    if (passErr) {
      res.status(400).json({ error: passErr });
      return;
    }

    const totpSecret = generateTotpSecret(20);
    const otpauthUri = buildOtpAuthUri(username, totpSecret, ISSUER_NAME);
    const qrDataUrl = await QRCode.toDataURL(otpauthUri, {
      width: 220,
      margin: 1,
      color: { dark: '#141418', light: '#FAFBF9' },
    });

    const pendingId = crypto.randomBytes(16).toString('hex');
    pendingSetups.set(pendingId, {
      username,
      passwordHash: hashPassword(password),
      totpSecret,
      expiresAt: Date.now() + 10 * 60 * 1000,
    });

    const { token: setupToken } = signToken(
      { sub: username, purpose: 'setup_pending', meta: { pendingId } },
      sessionSecret,
      10 * 60
    );

    res.json({
      setupToken,
      username,
      secretFormatted: formatTotpSecretForDisplay(totpSecret),
      secretRaw: totpSecret,
      otpauthUri,
      qrDataUrl,
    });
  });

  router.post('/api/admin/auth/setup-complete', (req, res) => {
    cleanupExpiredPending();
    if (getActiveAuth()) {
      res.status(403).json({ error: 'Admin Vault is already configured and locked.' });
      return;
    }

    const body = (req.body ?? {}) as { setupToken?: string; totpCode?: string };
    const setupToken = typeof body.setupToken === 'string' ? body.setupToken : '';
    const totpCode = typeof body.totpCode === 'string' ? body.totpCode : '';

    const tokenPayload = verifyToken(setupToken, sessionSecret, 'setup_pending');
    const pendingId = tokenPayload?.meta?.pendingId;
    if (!tokenPayload || !pendingId) {
      res.status(400).json({ error: 'Setup session expired. Please restart Step 1.' });
      return;
    }

    const pending = pendingSetups.get(pendingId);
    if (!pending || pending.expiresAt <= Date.now()) {
      pendingSetups.delete(pendingId);
      res.status(400).json({ error: 'Setup session expired. Please restart Step 1.' });
      return;
    }

    const check = verifyTotpCode(pending.totpSecret, totpCode, { window: 1 });
    if (!check.valid) {
      res.status(401).json({
        error: 'Invalid 6-digit authenticator code. Verify your device clock and try the latest code.',
      });
      return;
    }

    const recoveryCodes = generateRecoveryCodes(8);
    const nowIso = new Date().toISOString();
    const record: StoredAdminAuth = {
      username: pending.username,
      passwordHash: pending.passwordHash,
      totpSecret: pending.totpSecret,
      lastUsedTotpStep: check.matchedStep,
      recoveryCodeHashes: recoveryCodes.map((code) => hashRecoveryCode(code)),
      createdAt: nowIso,
      updatedAt: nowIso,
      source: 'vault',
    };

    store.saveAuthRecord(record);
    pendingSetups.clear();
    store.logAudit(
      record.username,
      'VAULT_INITIALIZED',
      'Security',
      'Admin Vault claimed with Password + Authenticator 2FA.',
      ['security.vault', 'security.totp']
    );
    store.recordSignIn({
      username: record.username,
      ip: getClientIp(req),
      userAgent: getUserAgent(req),
      outcome: 'success',
      method: 'Initial Vault Setup + TOTP',
    });

    const { token, payload } = signToken(
      { sub: record.username, purpose: 'admin_session' },
      sessionSecret,
      SESSION_TTL_SECONDS
    );

    setSessionCookie(req, res, token);
    res.status(201).json({
      token,
      username: record.username,
      expiresAt: payload.exp * 1000,
      recoveryCodes,
    });
  });

  router.post('/api/admin/auth/login', (req, res) => {
    const active = getActiveAuth();
    if (!active) {
      res.status(409).json({ error: 'Admin Vault is not set up yet.', setupRequired: true });
      return;
    }

    const ip = getClientIp(req);
    const ua = getUserAgent(req);
    const body = (req.body ?? {}) as { username?: string; password?: string };
    const username = typeof body.username === 'string' ? body.username.trim() : '';
    const password = typeof body.password === 'string' ? body.password : '';

    const limit = authLimiter.check(ip);
    if (!limit.allowed) {
      store.recordSignIn({
        username: username || active.username,
        ip,
        userAgent: ua,
        outcome: 'locked_out',
        method: 'Password (Rate Limited)',
      });
      res.status(429).json({
        error: `Account temporarily locked after repeated failed attempts. Try again in ${Math.ceil(limit.retryAfterSec / 60)} minute(s).`,
        lockedOut: true,
        retryAfterSec: limit.retryAfterSec,
      });
      return;
    }

    const userMatch = timingSafeStringEqual(username.toLowerCase(), active.username.toLowerCase());
    const passMatch = verifyPassword(password, userMatch ? active.passwordHash : DUMMY_PASSWORD_HASH);

    if (!userMatch || !passMatch) {
      authLimiter.recordFailure(ip);
      const afterCheck = authLimiter.check(ip);
      store.recordSignIn({
        username: username || 'unknown',
        ip,
        userAgent: ua,
        outcome: afterCheck.allowed ? 'failed_credentials' : 'locked_out',
        method: 'Password',
      });
      store.logAudit(username || 'unknown', 'LOGIN_FAILED', 'Auth', `Rejected credentials from ${ip}`);
      res.status(afterCheck.allowed ? 401 : 429).json({
        error: afterCheck.allowed
          ? 'Invalid username or password.'
          : `Too many failed attempts. Locked for ${Math.ceil(afterCheck.retryAfterSec / 60)} minute(s).`,
        lockedOut: !afterCheck.allowed,
        retryAfterSec: afterCheck.retryAfterSec,
      });
      return;
    }

    const { token: challengeToken } = signToken(
      { sub: active.username, purpose: '2fa_challenge' },
      sessionSecret,
      CHALLENGE_TTL_SECONDS
    );

    res.json({
      requires2FA: true,
      challengeToken,
      username: active.username,
    });
  });

  router.post('/api/admin/auth/verify-2fa', (req, res) => {
    const active = getActiveAuth();
    if (!active) {
      res.status(409).json({ error: 'Admin Vault is not configured.' });
      return;
    }

    const ip = getClientIp(req);
    const ua = getUserAgent(req);
    const limit = authLimiter.check(ip);
    if (!limit.allowed) {
      store.recordSignIn({
        username: active.username,
        ip,
        userAgent: ua,
        outcome: 'locked_out',
        method: '2FA (Rate Limited)',
      });
      res.status(429).json({
        error: `Too many failed verification attempts. Try again in ${Math.ceil(limit.retryAfterSec / 60)} minute(s).`,
        lockedOut: true,
        retryAfterSec: limit.retryAfterSec,
      });
      return;
    }

    const body = (req.body ?? {}) as {
      challengeToken?: string;
      code?: string;
      useRecoveryCode?: boolean;
    };
    const challengeToken = typeof body.challengeToken === 'string' ? body.challengeToken : '';
    const code = typeof body.code === 'string' ? body.code.trim() : '';
    const useRecovery = Boolean(body.useRecoveryCode);

    const challenge = verifyToken(challengeToken, sessionSecret, '2fa_challenge');
    if (!challenge || !timingSafeStringEqual(challenge.sub, active.username)) {
      res.status(401).json({ error: '2FA challenge expired. Please sign in with your password again.' });
      return;
    }

    let verified = false;
    let usedMethod = 'Authenticator TOTP';

    if (useRecovery) {
      const idx = active.recoveryCodeHashes.findIndex((storedHash) =>
        verifyRecoveryCode(code, storedHash)
      );
      if (idx !== -1) {
        verified = true;
        usedMethod = 'One-Time Recovery Code';
        active.recoveryCodeHashes = [
          ...active.recoveryCodeHashes.slice(0, idx),
          ...active.recoveryCodeHashes.slice(idx + 1),
        ];
        active.updatedAt = new Date().toISOString();
        if (active.source === 'vault') {
          store.saveAuthRecord(active);
        }
      }
    } else {
      const check = verifyTotpCode(active.totpSecret, code, {
        window: 1,
        lastUsedStep: active.lastUsedTotpStep,
      });
      if (check.valid) {
        verified = true;
        active.lastUsedTotpStep = check.matchedStep;
        if (active.source === 'vault') {
          store.saveAuthRecord(active);
        }
      }
    }

    if (!verified) {
      authLimiter.recordFailure(ip);
      const afterCheck = authLimiter.check(ip);
      store.recordSignIn({
        username: active.username,
        ip,
        userAgent: ua,
        outcome: afterCheck.allowed ? 'failed_2fa' : 'locked_out',
        method: usedMethod,
      });
      store.logAudit(active.username, '2FA_FAILED', 'Auth', `Invalid 2FA code (${usedMethod}) from ${ip}`);
      res.status(afterCheck.allowed ? 401 : 429).json({
        error: afterCheck.allowed
          ? useRecovery
            ? 'Invalid or already used recovery code.'
            : 'Invalid or already used 6-digit authenticator code.'
          : `Too many failed 2FA attempts. Locked for ${Math.ceil(afterCheck.retryAfterSec / 60)} minute(s).`,
        lockedOut: !afterCheck.allowed,
        retryAfterSec: afterCheck.retryAfterSec,
      });
      return;
    }

    authLimiter.reset(ip);
    const { token, payload } = signToken(
      { sub: active.username, purpose: 'admin_session' },
      sessionSecret,
      SESSION_TTL_SECONDS
    );

    store.recordSignIn({
      username: active.username,
      ip,
      userAgent: ua,
      outcome: 'success',
      method: usedMethod,
    });
    store.logAudit(active.username, 'LOGIN_SUCCESS', 'Auth', `Verified via ${usedMethod}`);

    setSessionCookie(req, res, token);
    res.json({
      token,
      username: active.username,
      expiresAt: payload.exp * 1000,
      remainingRecoveryCodes: active.recoveryCodeHashes.length,
    });
  });

  router.post('/api/admin/auth/logout', requireAdminAuth, (req: AuthenticatedRequest, res) => {
    if (req.adminUser) {
      revokedJtis.add(req.adminUser.jti);
      store.logAudit(req.adminUser.username, 'LOGOUT', 'Auth', 'Admin signed out and revoked session token.');
    }
    clearSessionCookie(req, res);
    res.json({ ok: true });
  });

  // =========================================================================
  // PROTECTED ADMIN HEALTH, DASHBOARD, CMS, VERSIONS, MEDIA & SECURITY
  // =========================================================================
  router.get('/api/admin/health', requireAdminAuth, (req: AuthenticatedRequest, res) => {
    const content = store.getContent();
    const publishedProjects = content.projects.filter(
      (p) => normalizePublishState(p.publishState) === 'published'
    ).length;
    const draftProjects = content.projects.filter(
      (p) => normalizePublishState(p.publishState) === 'draft'
    ).length;
    const scheduledProjects = content.projects.filter(
      (p) => normalizePublishState(p.publishState) === 'scheduled'
    ).length;

    res.setHeader('Cache-Control', 'no-store');
    res.json({
      ok: true,
      authenticatedAs: req.adminUser?.username ?? '',
      timestamp: new Date().toISOString(),
      totalProjects: content.projects.length,
      publishedProjects,
      draftProjects,
      scheduledProjects,
      nextScheduledPublish: getNextScheduledItem(content),
      mediaCount: store.listMedia().length,
    });
  });

  router.get('/api/admin/dashboard', requireAdminAuth, (req: AuthenticatedRequest, res) => {
    const active = getActiveAuth();
    const content = store.getContent();
    res.setHeader('Cache-Control', 'no-store');
    res.json({
      content,
      inquiries: store.getInquiries(),
      auditLogs: store.getAuditLogs(),
      signInLogs: store.getSignInLogs(),
      media: store.listMedia(),
      nextScheduledPublish: getNextScheduledItem(content),
      security: {
        username: req.adminUser?.username ?? active?.username ?? '',
        authMode: active?.source ?? 'vault',
        twoFactorEnabled: true,
        remainingRecoveryCodes: active?.recoveryCodeHashes.length ?? 0,
        sessionExpiresAt: (req.adminUser?.exp ?? 0) * 1000,
        updatedAt: active?.updatedAt ?? null,
      },
    });
  });

  router.put('/api/admin/content', requireAdminAuth, (req: AuthenticatedRequest, res) => {
    const actor = req.adminUser?.username || 'admin';
    const body = (req.body ?? {}) as { content?: Partial<SiteContent>; sectionLabel?: string };
    const incoming = body.content ?? (req.body as Partial<SiteContent>);
    const result = store.saveContent(incoming, actor);
    if (!result.ok) {
      res.status(400).json({ error: result.error });
      return;
    }

    const label =
      typeof body.sectionLabel === 'string' && body.sectionLabel.trim()
        ? body.sectionLabel.trim()
        : 'Site Content';
    const fieldSummary =
      result.changedFields.length > 0
        ? `Updated ${result.changedFields.length} field(s) in ${label}.`
        : `Saved ${label} (no field differences).`;

    const audit = store.logAudit(
      actor,
      'CONTENT_SAVED',
      label,
      fieldSummary,
      result.changedFields
    );

    res.json({
      content: result.content,
      changedFields: result.changedFields,
      auditEntry: audit,
    });
  });

  router.post('/api/admin/content/import', requireAdminAuth, (req: AuthenticatedRequest, res) => {
    const actor = req.adminUser?.username || 'admin';
    const body = (req.body ?? {}) as { content?: Partial<SiteContent> };
    if (!body.content || typeof body.content !== 'object') {
      res.status(400).json({ error: 'Invalid JSON backup format. Expected a SiteContent object.' });
      return;
    }
    const result = store.saveContent(body.content, actor);
    if (!result.ok) {
      res.status(400).json({ error: result.error });
      return;
    }
    const audit = store.logAudit(
      actor,
      'BACKUP_RESTORED',
      'Site Content',
      'Restored full website content from JSON backup.',
      result.changedFields
    );
    res.json({ content: result.content, auditEntry: audit });
  });

  router.post('/api/admin/content/reset', requireAdminAuth, (req: AuthenticatedRequest, res) => {
    const actor = req.adminUser?.username || 'admin';
    const reset = store.resetContent(actor);
    const audit = store.logAudit(
      actor,
      'CONTENT_RESET',
      'Site Content',
      'Reset all website sections back to verified baseline defaults.',
      ['siteContent.reset']
    );
    res.json({ content: reset, auditEntry: audit });
  });

  // =========================================================================
  // PROJECT VERSION HISTORY & RESTORE
  // =========================================================================
  router.get('/api/admin/projects/:id/versions', requireAdminAuth, (req, res) => {
    res.json({ versions: store.getProjectVersions(req.params.id) });
  });

  router.post(
    '/api/admin/projects/:id/versions/:versionId/restore',
    requireAdminAuth,
    (req: AuthenticatedRequest, res) => {
      const actor = req.adminUser?.username || 'admin';
      const result = store.restoreProjectVersion(req.params.id, req.params.versionId, actor);
      if (!result.ok) {
        res.status(404).json({ error: result.error });
        return;
      }
      const audit = store.logAudit(
        actor,
        'VERSION_RESTORED',
        result.restoredTitle,
        `Restored project "${result.restoredTitle}" to version ${req.params.versionId}.`,
        [`projects[${req.params.id}].restored`]
      );
      res.json({
        content: result.content,
        versions: store.getProjectVersions(req.params.id),
        auditEntry: audit,
      });
    }
  );

  // =========================================================================
  // MEDIA LIBRARY ENDPOINTS
  // =========================================================================
  router.get('/api/admin/media', requireAdminAuth, (_req, res) => {
    res.json({ media: store.listMedia() });
  });

  router.post('/api/admin/media', requireAdminAuth, (req: AuthenticatedRequest, res) => {
    const actor = req.adminUser?.username || 'admin';
    const body = (req.body ?? {}) as {
      dataUrl?: string;
      filename?: string;
      alt?: string;
      maxWidth?: number | null;
      convertToWebp?: boolean;
    };

    const result = store.addMediaFromBase64({
      dataUrlOrBase64: body.dataUrl || '',
      originalName: body.filename,
      alt: body.alt,
      maxWidth: body.maxWidth ?? null,
      convertToWebp: body.convertToWebp !== false,
    });

    if (!result.ok) {
      res.status(400).json({ error: result.error });
      return;
    }

    const audit = store.logAudit(
      actor,
      'MEDIA_UPLOADED',
      result.asset.filename,
      `Uploaded ${result.asset.filename} (${result.asset.width}x${result.asset.height}, ${Math.round(result.asset.sizeBytes / 1024)} KB).`,
      [`media.${result.asset.id}`]
    );

    res.status(201).json({ asset: result.asset, media: store.listMedia(), auditEntry: audit });
  });

  router.patch('/api/admin/media/:id', requireAdminAuth, (req: AuthenticatedRequest, res) => {
    const actor = req.adminUser?.username || 'admin';
    const body = (req.body ?? {}) as { alt?: string };
    if (typeof body.alt !== 'string') {
      res.status(400).json({ error: 'Alt text string is required.' });
      return;
    }
    const updated = store.updateMediaAlt(req.params.id, body.alt);
    if (!updated) {
      res.status(404).json({ error: 'Media asset not found.' });
      return;
    }
    const audit = store.logAudit(
      actor,
      'MEDIA_UPDATED',
      updated.filename,
      `Updated alt text on ${updated.filename}.`,
      [`media[${updated.id}].alt`]
    );
    res.json({ asset: updated, media: store.listMedia(), auditEntry: audit });
  });

  router.delete('/api/admin/media/:id', requireAdminAuth, (req: AuthenticatedRequest, res) => {
    const actor = req.adminUser?.username || 'admin';
    const removed = store.deleteMedia(req.params.id);
    if (!removed) {
      res.status(404).json({ error: 'Media asset not found.' });
      return;
    }
    const audit = store.logAudit(
      actor,
      'MEDIA_DELETED',
      req.params.id,
      'Removed asset from media library.',
      [`media[${req.params.id}] (removed)`]
    );
    res.json({ ok: true, media: store.listMedia(), auditEntry: audit });
  });

  // =========================================================================
  // SIGN-IN LOGS & INQUIRIES CRM
  // =========================================================================
  router.get('/api/admin/signin-logs', requireAdminAuth, (_req, res) => {
    res.json({ signInLogs: store.getSignInLogs() });
  });

  router.get('/api/admin/inquiries', requireAdminAuth, (_req, res) => {
    res.json({ inquiries: store.getInquiries() });
  });

  router.patch('/api/admin/inquiries/:id', requireAdminAuth, (req: AuthenticatedRequest, res) => {
    const { id } = req.params;
    const body = (req.body ?? {}) as { status?: AdminInquiryStatus; notes?: string };
    const updated = store.updateInquiry(id, body);
    if (!updated) {
      res.status(404).json({ error: 'Inquiry not found.' });
      return;
    }
    const audit = store.logAudit(
      req.adminUser?.username || 'admin',
      'INQUIRY_UPDATED',
      updated.name,
      `Set inquiry status to "${updated.status}".`,
      [`inquiries[${id}].status`, ...(typeof body.notes === 'string' ? [`inquiries[${id}].notes`] : [])]
    );
    res.json({ inquiry: updated, auditEntry: audit });
  });

  router.delete('/api/admin/inquiries/:id', requireAdminAuth, (req: AuthenticatedRequest, res) => {
    const { id } = req.params;
    const removed = store.deleteInquiry(id);
    if (!removed) {
      res.status(404).json({ error: 'Inquiry not found.' });
      return;
    }
    const audit = store.logAudit(
      req.adminUser?.username || 'admin',
      'INQUIRY_DELETED',
      id,
      'Deleted inquiry from inbox.',
      [`inquiries[${id}] (removed)`]
    );
    res.json({ ok: true, auditEntry: audit });
  });

  // =========================================================================
  // SECURITY (PASSWORD CHANGE, 2FA ROTATION, RECOVERY CODES)
  // =========================================================================
  router.post('/api/admin/security/change-password', requireAdminAuth, (req: AuthenticatedRequest, res) => {
    const active = getActiveAuth();
    if (!active) {
      res.status(409).json({ error: 'Admin Vault not configured.' });
      return;
    }
    if (active.source === 'env') {
      res.status(400).json({
        error: 'Credentials are managed via environment Secrets (ADMIN_USERNAME / ADMIN_PASSWORD). Update them in Settings -> Secrets.',
      });
      return;
    }

    const body = (req.body ?? {}) as {
      currentPassword?: string;
      newUsername?: string;
      newPassword?: string;
      totpCode?: string;
    };

    if (!verifyPassword(body.currentPassword || '', active.passwordHash)) {
      res.status(401).json({ error: 'Current password is incorrect.' });
      return;
    }

    const check = verifyTotpCode(active.totpSecret, body.totpCode || '', {
      window: 1,
      lastUsedStep: active.lastUsedTotpStep,
    });
    if (!check.valid) {
      res.status(401).json({ error: 'Valid 6-digit authenticator code is required to update credentials.' });
      return;
    }

    const nextUsername = body.newUsername?.trim() || active.username;
    const userErr = validateUsername(nextUsername);
    if (userErr) {
      res.status(400).json({ error: userErr });
      return;
    }

    let nextPasswordHash = active.passwordHash;
    const changedFields: string[] = [];
    if (nextUsername !== active.username) changedFields.push('security.username');
    if (body.newPassword && body.newPassword.length > 0) {
      const passErr = validatePasswordStrength(body.newPassword);
      if (passErr) {
        res.status(400).json({ error: passErr });
        return;
      }
      nextPasswordHash = hashPassword(body.newPassword);
      changedFields.push('security.password');
    }

    active.username = nextUsername;
    active.passwordHash = nextPasswordHash;
    active.lastUsedTotpStep = check.matchedStep;
    active.updatedAt = new Date().toISOString();
    store.saveAuthRecord(active);

    const audit = store.logAudit(
      nextUsername,
      'CREDENTIALS_UPDATED',
      'Security',
      'Updated admin username/password with 2FA verification.',
      changedFields.length > 0 ? changedFields : ['security.credentials']
    );
    res.json({ ok: true, username: nextUsername, auditEntry: audit });
  });

  router.post('/api/admin/security/rotate-2fa/init', requireAdminAuth, async (req: AuthenticatedRequest, res) => {
    cleanupExpiredPending();
    const active = getActiveAuth();
    if (!active) {
      res.status(409).json({ error: 'Admin Vault not configured.' });
      return;
    }
    if (active.source === 'env') {
      res.status(400).json({
        error: '2FA secret is managed via ADMIN_TOTP_SECRET in Settings -> Secrets.',
      });
      return;
    }

    const body = (req.body ?? {}) as { currentPassword?: string };
    if (!verifyPassword(body.currentPassword || '', active.passwordHash)) {
      res.status(401).json({ error: 'Current password is incorrect.' });
      return;
    }

    const totpSecret = generateTotpSecret(20);
    const otpauthUri = buildOtpAuthUri(active.username, totpSecret, ISSUER_NAME);
    const qrDataUrl = await QRCode.toDataURL(otpauthUri, {
      width: 220,
      margin: 1,
      color: { dark: '#141418', light: '#FAFBF9' },
    });

    const rotationId = crypto.randomBytes(16).toString('hex');
    pendingRotations.set(rotationId, {
      username: active.username,
      totpSecret,
      expiresAt: Date.now() + 10 * 60 * 1000,
    });

    res.json({
      rotationId,
      secretFormatted: formatTotpSecretForDisplay(totpSecret),
      secretRaw: totpSecret,
      qrDataUrl,
    });
  });

  router.post('/api/admin/security/rotate-2fa/confirm', requireAdminAuth, (req: AuthenticatedRequest, res) => {
    cleanupExpiredPending();
    const active = getActiveAuth();
    if (!active || active.source === 'env') {
      res.status(400).json({ error: 'Cannot rotate 2FA in current mode.' });
      return;
    }

    const body = (req.body ?? {}) as { rotationId?: string; totpCode?: string };
    const pending = body.rotationId ? pendingRotations.get(body.rotationId) : undefined;
    if (!pending || pending.expiresAt <= Date.now()) {
      res.status(400).json({ error: '2FA rotation expired. Please generate a new QR code.' });
      return;
    }

    const check = verifyTotpCode(pending.totpSecret, body.totpCode || '', { window: 1 });
    if (!check.valid) {
      res.status(401).json({ error: 'Invalid 6-digit code from the new Authenticator entry.' });
      return;
    }

    active.totpSecret = pending.totpSecret;
    active.lastUsedTotpStep = check.matchedStep;
    active.updatedAt = new Date().toISOString();
    store.saveAuthRecord(active);
    pendingRotations.delete(body.rotationId!);

    const audit = store.logAudit(
      active.username,
      '2FA_ROTATED',
      'Security',
      'Rotated Authenticator 2FA secret key.',
      ['security.totpSecret']
    );
    res.json({ ok: true, auditEntry: audit });
  });

  router.post(
    '/api/admin/security/regenerate-recovery-codes',
    requireAdminAuth,
    (req: AuthenticatedRequest, res) => {
      const active = getActiveAuth();
      if (!active || active.source === 'env') {
        res.status(400).json({
          error: 'Recovery codes are available only when using the interactive Admin Vault.',
        });
        return;
      }

      const body = (req.body ?? {}) as { totpCode?: string };
      const check = verifyTotpCode(active.totpSecret, body.totpCode || '', {
        window: 1,
        lastUsedStep: active.lastUsedTotpStep,
      });
      if (!check.valid) {
        res.status(401).json({ error: 'Valid 6-digit authenticator code required.' });
        return;
      }

      const recoveryCodes = generateRecoveryCodes(8);
      active.recoveryCodeHashes = recoveryCodes.map((c) => hashRecoveryCode(c));
      active.lastUsedTotpStep = check.matchedStep;
      active.updatedAt = new Date().toISOString();
      store.saveAuthRecord(active);

      const audit = store.logAudit(
        active.username,
        'RECOVERY_CODES_REGENERATED',
        'Security',
        'Generated 8 fresh one-time recovery codes.',
        ['security.recoveryCodes']
      );
      res.json({ recoveryCodes, remainingRecoveryCodes: recoveryCodes.length, auditEntry: audit });
    }
  );

  const verifySessionToken = (req: Request): { username: string; jti: string; exp: number } | null => {
    const bearerToken = extractBearerToken(req);
    const cookies = parseCookieHeader(req.headers.cookie);
    const cookieToken = cookies[SESSION_COOKIE_NAME] || null;
    const token = bearerToken && !bearerToken.startsWith('ak_') ? bearerToken : cookieToken;
    if (!token) return null;
    const payload = verifyToken(token, sessionSecret, 'admin_session');
    if (!payload || revokedJtis.has(payload.jti)) return null;
    return { username: payload.sub, jti: payload.jti, exp: payload.exp };
  };

  return { router, store, verifySessionToken };
}

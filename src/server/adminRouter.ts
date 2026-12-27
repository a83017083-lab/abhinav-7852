import crypto from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import { Router } from 'express';
import {
  SlidingWindowLimiter,
  generateRecoveryCodes,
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
} from './adminAuth.ts';
import {
  getNextScheduledItem,
  isSameOriginAdminRequest,
  normalizePublishState,
} from './cmsHelpers.ts';
import { CmsStore, type StoredAdminAuth } from './cmsStore.ts';
import { eq, and, sql } from 'drizzle-orm';
import { checkDatabaseHealth, db, isSqlConfigured } from '../db/index.ts';
import { adminUsers } from '../db/schema.ts';
import { getAllowedModules, normalizeCrmRole, type CrmRole } from './rbac.ts';
import {
  bridgePublicInquiryToLead,
  syncInquiryDeleteToLead,
  syncInquiryUpdateToLead,
  syncPortfolioContentToDb,
} from './crmService.ts';
import type { AdminInquiryStatus, SiteContent } from '../data/siteContent.ts';

export interface AdminSessionUser {
  username: string;
  jti: string;
  exp: number;
  role: CrmRole;
  displayName: string;
  userId?: string;
}

interface AuthenticatedRequest extends Request {
  adminUser?: AdminSessionUser;
}

const DUMMY_PASSWORD_HASH = hashPassword(crypto.randomBytes(24).toString('hex'));
const SESSION_TTL_SECONDS = 8 * 60 * 60; // 8 hours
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
  verifySessionToken: (req: Request) => AdminSessionUser | null;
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
  const hasEnvCredentials = Boolean(envUsername && envPassword);
  const envAuthRecord: StoredAdminAuth | null = hasEnvCredentials
    ? {
        username: envUsername,
        passwordHash: hashPassword(envPassword),
        recoveryCodeHashes: [],
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        source: 'env',
      }
    : null;

  const revokedJtis = new Set<string>();

  const authLimiter = new SlidingWindowLimiter(MAX_AUTH_ATTEMPTS, LOCKOUT_WINDOW_MS);
  const inquiryLimiter = new SlidingWindowLimiter(10, 15 * 60 * 1000);

  const getActiveAuth = (): StoredAdminAuth | null => {
    if (envAuthRecord) return envAuthRecord;
    return store.getAuthRecord();
  };

  // Optional shared API key guard for cross-origin Admin App -> Shared Backend calls.
  // Same-origin /admin-console/ requests pass without needing VITE_ADMIN_API_KEY in frontend bundles.
  // Any provided X-Admin-App-Key header must always match in constant time.
  const configuredAppUrl = process.env.APP_URL?.trim() || '';
  router.use('/api/admin', (req: Request, res: Response, next: NextFunction) => {
    if (!configuredAdminApiKey) {
      next();
      return;
    }

    const rawProvided = req.headers['x-admin-app-key'];
    const provided = typeof rawProvided === 'string' ? rawProvided.trim() : '';

    if (provided.length > 0) {
      if (!timingSafeStringEqual(provided, configuredAdminApiKey)) {
        res.status(403).json({ error: 'Invalid or missing Admin App key.' });
        return;
      }
      next();
      return;
    }

    const sameOrigin = isSameOriginAdminRequest({
      origin: req.headers.origin,
      referer: req.headers.referer,
      secFetchSite: req.headers['sec-fetch-site'],
      requestedWith: req.headers['x-requested-with'],
      host: req.headers.host,
      forwardedHost: req.headers['x-forwarded-host'],
      forwardedProto: req.headers['x-forwarded-proto'],
      protocol: req.protocol,
      appUrl: configuredAppUrl,
    });
    if (sameOrigin) {
      next();
      return;
    }

    res.status(403).json({ error: 'Invalid or missing Admin App key.' });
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
      role: normalizeCrmRole(payload.meta?.role),
      displayName: payload.meta?.displayName || payload.sub,
      userId: payload.meta?.userId || undefined,
    };
    next();
  };

  const requireOwnerOnly = (req: AuthenticatedRequest, res: Response, next: NextFunction): void => {
    requireAdminAuth(req, res, () => {
      if (req.adminUser?.role !== 'owner') {
        res.status(403).json({ error: 'Only the Owner account can perform this action.' });
        return;
      }
      next();
    });
  };

  // =========================================================================
  // PUBLIC READ-ONLY HEALTH, MEDIA & PUBLISHED CONTENT ENDPOINTS
  // =========================================================================
  router.get('/api/health', async (_req, res) => {
    const published = store.getPublishedContent();
    const database = await checkDatabaseHealth(2500);
    res.setHeader('Cache-Control', 'no-store');
    res.json({
      ok: true,
      service: 'portfolio-cms-backend',
      timestamp: new Date().toISOString(),
      publishedProjectsCount: published.projects.length,
      database,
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
    const phone = typeof body.phone === 'string' ? body.phone.trim() : '';
    const company = typeof body.company === 'string' ? body.company.trim() : '';
    const budget = typeof body.budget === 'string' ? body.budget.trim() : '';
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
    if (phone) {
      const digitCount = phone.replace(/\D/g, '').length;
      if (!/^[+\d()\s.-]{7,24}$/.test(phone) || digitCount < 7 || digitCount > 15) {
        res.status(400).json({ error: 'Please provide a valid phone number (7–15 digits).' });
        return;
      }
    }
    if (company.length > 120) {
      res.status(400).json({ error: 'Company name must be under 120 characters.' });
      return;
    }
    if (budget.length > 80) {
      res.status(400).json({ error: 'Budget must be under 80 characters.' });
      return;
    }
    if (subject.length < 2 || subject.length > 140) {
      res.status(400).json({ error: 'Please describe your service requirement (2–140 characters).' });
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
      phone,
      company,
      budget,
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
      phone,
      company,
      budget,
      subject,
      message,
      aiTrack: saved.aiTrack,
      aiImpactScore: saved.aiImpactScore,
      aiReady: saved.aiReady,
    });

    res.status(201).json({ id: saved.id, createdAt: saved.createdAt });
  });

  // =========================================================================
  // ADMIN AUTH ENDPOINTS (USERNAME + PASSWORD + RECOVERY-CODE FORGOT PASSWORD)
  // =========================================================================
  router.get('/api/admin/auth/status', (_req, res) => {
    const active = getActiveAuth();
    res.setHeader('Cache-Control', 'no-store');
    res.json({
      configured: Boolean(active),
      setupRequired: !active,
      authMode: active?.source ?? 'vault',
      twoFactorRequired: false,
      passwordResetSupported: active?.source !== 'env',
    });
  });

  router.get('/api/admin/auth/me', requireAdminAuth, (req: AuthenticatedRequest, res) => {
    const role = req.adminUser?.role ?? 'owner';
    res.setHeader('Cache-Control', 'no-store');
    res.json({
      authenticated: true,
      username: req.adminUser?.username ?? '',
      role,
      displayName: req.adminUser?.displayName ?? req.adminUser?.username ?? '',
      userId: req.adminUser?.userId ?? null,
      allowedModules: getAllowedModules(role),
      expiresAt: (req.adminUser?.exp ?? 0) * 1000,
    });
  });

  router.post('/api/admin/auth/setup-init', (req, res) => {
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

    const recoveryCodes = generateRecoveryCodes(8);
    const nowIso = new Date().toISOString();
    const record: StoredAdminAuth = {
      username,
      passwordHash: hashPassword(password),
      recoveryCodeHashes: recoveryCodes.map((code) => hashRecoveryCode(code)),
      createdAt: nowIso,
      updatedAt: nowIso,
      source: 'vault',
    };

    store.saveAuthRecord(record);
    store.logAudit(
      record.username,
      'VAULT_INITIALIZED',
      'Security',
      'Admin Vault initialized with Username + Password and 8 recovery codes.',
      ['security.vault', 'security.recoveryCodes']
    );
    store.recordSignIn({
      username: record.username,
      ip: getClientIp(req),
      userAgent: getUserAgent(req),
      outcome: 'success',
      method: 'Initial Vault Setup',
    });

    const { token, payload } = signToken(
      {
        sub: record.username,
        purpose: 'admin_session',
        meta: { role: 'owner', displayName: 'Abhinav Kumar' },
      },
      sessionSecret,
      SESSION_TTL_SECONDS
    );

    setSessionCookie(req, res, token);
    res.status(201).json({
      token,
      username: record.username,
      role: 'owner',
      displayName: 'Abhinav Kumar',
      allowedModules: getAllowedModules('owner'),
      expiresAt: payload.exp * 1000,
      recoveryCodes,
      completed: true,
    });
  });

  router.post('/api/admin/auth/login', async (req, res) => {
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

    // 1. Check primary Owner account (env or vault)
    const userMatch = timingSafeStringEqual(username.toLowerCase(), active.username.toLowerCase());
    const passMatch = verifyPassword(password, userMatch ? active.passwordHash : DUMMY_PASSWORD_HASH);

    if (userMatch && passMatch) {
      authLimiter.reset(ip);
      const { token, payload } = signToken(
        {
          sub: active.username,
          purpose: 'admin_session',
          meta: { role: 'owner', displayName: 'Abhinav Kumar' },
        },
        sessionSecret,
        SESSION_TTL_SECONDS
      );

      store.recordSignIn({
        username: active.username,
        ip,
        userAgent: ua,
        outcome: 'success',
        method: 'Username + Password (Owner)',
      });
      store.logAudit(active.username, 'LOGIN_SUCCESS', 'Auth', 'Signed in as Owner.');

      setSessionCookie(req, res, token);
      res.json({
        requires2FA: false,
        token,
        username: active.username,
        role: 'owner',
        displayName: 'Abhinav Kumar',
        allowedModules: getAllowedModules('owner'),
        expiresAt: payload.exp * 1000,
        remainingRecoveryCodes: active.recoveryCodeHashes.length,
      });
      return;
    }

    // 2. Check role-scoped team accounts stored in PostgreSQL admin_users
    if (username.length >= 2 && isSqlConfigured()) {
      try {
        const [teamUser] = await db
          .select()
          .from(adminUsers)
          .where(and(sql`lower(${adminUsers.username}) = ${username.toLowerCase()}`, eq(adminUsers.isActive, true)))
          .limit(1);

        if (teamUser && verifyPassword(password, teamUser.passwordHash)) {
          const role = normalizeCrmRole(teamUser.role);
          const displayName = teamUser.displayName || teamUser.username;
          authLimiter.reset(ip);
          const { token, payload } = signToken(
            {
              sub: teamUser.username,
              purpose: 'admin_session',
              meta: { role, displayName, userId: teamUser.id },
            },
            sessionSecret,
            SESSION_TTL_SECONDS
          );

          store.recordSignIn({
            username: teamUser.username,
            ip,
            userAgent: ua,
            outcome: 'success',
            method: `Username + Password (${role})`,
          });
          store.logAudit(teamUser.username, 'LOGIN_SUCCESS', 'Auth', `Signed in with role "${role}".`);

          setSessionCookie(req, res, token);
          res.json({
            requires2FA: false,
            token,
            username: teamUser.username,
            role,
            displayName,
            userId: teamUser.id,
            allowedModules: getAllowedModules(role),
            expiresAt: payload.exp * 1000,
            remainingRecoveryCodes: 0,
          });
          return;
        }
      } catch (err) {
        console.error('Team account lookup failed during login:', err);
      }
    }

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
  });

  router.post('/api/admin/auth/forgot-password', (req, res) => {
    const active = getActiveAuth();
    if (!active) {
      res.status(409).json({ error: 'Admin Vault is not set up yet.', setupRequired: true });
      return;
    }
    if (active.source === 'env') {
      res.status(403).json({
        error: 'Credentials are managed via server Secrets (ADMIN_USERNAME / ADMIN_PASSWORD). Update them in your hosting Secrets panel.',
      });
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
        method: 'Password Reset (Rate Limited)',
      });
      res.status(429).json({
        error: `Too many failed reset attempts. Try again in ${Math.ceil(limit.retryAfterSec / 60)} minute(s).`,
        lockedOut: true,
        retryAfterSec: limit.retryAfterSec,
      });
      return;
    }

    const body = (req.body ?? {}) as {
      username?: string;
      recoveryCode?: string;
      newPassword?: string;
    };
    const username = typeof body.username === 'string' ? body.username.trim() : '';
    const recoveryCode = typeof body.recoveryCode === 'string' ? body.recoveryCode.trim() : '';
    const newPassword = typeof body.newPassword === 'string' ? body.newPassword : '';

    const passErr = validatePasswordStrength(newPassword);
    if (passErr) {
      res.status(400).json({ error: passErr });
      return;
    }

    const userMatch = timingSafeStringEqual(username.toLowerCase(), active.username.toLowerCase());
    const matchedIdx = userMatch
      ? active.recoveryCodeHashes.findIndex((storedHash) =>
          verifyRecoveryCode(recoveryCode, storedHash)
        )
      : -1;

    if (!userMatch || matchedIdx === -1) {
      authLimiter.recordFailure(ip);
      const afterCheck = authLimiter.check(ip);
      store.recordSignIn({
        username: username || 'unknown',
        ip,
        userAgent: ua,
        outcome: afterCheck.allowed ? 'failed_credentials' : 'locked_out',
        method: 'Forgot Password Reset',
      });
      store.logAudit(
        username || 'unknown',
        'PASSWORD_RESET_FAILED',
        'Security',
        `Rejected password reset attempt from ${ip}`
      );
      res.status(afterCheck.allowed ? 401 : 429).json({
        error: afterCheck.allowed
          ? 'Invalid username or recovery code.'
          : `Too many failed attempts. Locked for ${Math.ceil(afterCheck.retryAfterSec / 60)} minute(s).`,
        lockedOut: !afterCheck.allowed,
        retryAfterSec: afterCheck.retryAfterSec,
      });
      return;
    }

    // Consume the used one-time recovery code and save the new password hash
    active.recoveryCodeHashes = [
      ...active.recoveryCodeHashes.slice(0, matchedIdx),
      ...active.recoveryCodeHashes.slice(matchedIdx + 1),
    ];
    active.passwordHash = hashPassword(newPassword);
    active.updatedAt = new Date().toISOString();
    store.saveAuthRecord(active);

    authLimiter.reset(ip);
    const { token, payload } = signToken(
      {
        sub: active.username,
        purpose: 'admin_session',
        meta: { role: 'owner', displayName: 'Abhinav Kumar' },
      },
      sessionSecret,
      SESSION_TTL_SECONDS
    );

    store.recordSignIn({
      username: active.username,
      ip,
      userAgent: ua,
      outcome: 'success',
      method: 'Recovery Code Password Reset',
    });
    store.logAudit(
      active.username,
      'PASSWORD_RESET_SUCCESS',
      'Security',
      `Password reset via one-time recovery code (${active.recoveryCodeHashes.length} remaining).`,
      ['security.password', 'security.recoveryCodes']
    );

    setSessionCookie(req, res, token);
    res.json({
      ok: true,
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
  router.get('/api/admin/health', requireAdminAuth, async (req: AuthenticatedRequest, res) => {
    const content = store.getContent();
    const database = await checkDatabaseHealth(2500);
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
      database,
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
        twoFactorEnabled: false,
        remainingRecoveryCodes: active?.recoveryCodeHashes.length ?? 0,
        sessionExpiresAt: (req.adminUser?.exp ?? 0) * 1000,
        updatedAt: active?.updatedAt ?? null,
      },
    });
  });

  router.put('/api/admin/content', requireOwnerOnly, (req: AuthenticatedRequest, res) => {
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

    void syncPortfolioContentToDb(result.content, actor);

    res.json({
      content: result.content,
      changedFields: result.changedFields,
      auditEntry: audit,
    });
  });

  router.post('/api/admin/content/import', requireOwnerOnly, (req: AuthenticatedRequest, res) => {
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
    void syncPortfolioContentToDb(result.content, actor);
    res.json({ content: result.content, auditEntry: audit });
  });

  router.post('/api/admin/content/reset', requireOwnerOnly, (req: AuthenticatedRequest, res) => {
    const actor = req.adminUser?.username || 'admin';
    const reset = store.resetContent(actor);
    const audit = store.logAudit(
      actor,
      'CONTENT_RESET',
      'Site Content',
      'Reset all website sections back to verified baseline defaults.',
      ['siteContent.reset']
    );
    void syncPortfolioContentToDb(reset, actor);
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
    void syncInquiryUpdateToLead({
      inquiryId: id,
      status: body.status,
      notes: typeof body.notes === 'string' ? body.notes : undefined,
    });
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
    void syncInquiryDeleteToLead(id);
    res.json({ ok: true, auditEntry: audit });
  });

  // =========================================================================
  // SECURITY (PASSWORD CHANGE & RECOVERY CODES FOR FORGOT PASSWORD)
  // =========================================================================
  router.post('/api/admin/security/change-password', requireOwnerOnly, (req: AuthenticatedRequest, res) => {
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
    };

    if (!verifyPassword(body.currentPassword || '', active.passwordHash)) {
      res.status(401).json({ error: 'Current password is incorrect.' });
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
    active.updatedAt = new Date().toISOString();
    store.saveAuthRecord(active);

    const audit = store.logAudit(
      nextUsername,
      'CREDENTIALS_UPDATED',
      'Security',
      'Updated admin username/password.',
      changedFields.length > 0 ? changedFields : ['security.credentials']
    );
    res.json({ ok: true, username: nextUsername, auditEntry: audit });
  });

  router.post(
    '/api/admin/security/regenerate-recovery-codes',
    requireOwnerOnly,
    (req: AuthenticatedRequest, res) => {
      const active = getActiveAuth();
      if (!active || active.source === 'env') {
        res.status(400).json({
          error: 'Recovery codes are available only when using the interactive Admin Vault.',
        });
        return;
      }

      const body = (req.body ?? {}) as { currentPassword?: string };
      if (!verifyPassword(body.currentPassword || '', active.passwordHash)) {
        res.status(401).json({ error: 'Current password is required to regenerate recovery codes.' });
        return;
      }

      const recoveryCodes = generateRecoveryCodes(8);
      active.recoveryCodeHashes = recoveryCodes.map((c) => hashRecoveryCode(c));
      active.updatedAt = new Date().toISOString();
      store.saveAuthRecord(active);

      const audit = store.logAudit(
        active.username,
        'RECOVERY_CODES_REGENERATED',
        'Security',
        'Generated 8 fresh one-time password recovery codes.',
        ['security.recoveryCodes']
      );
      res.json({ recoveryCodes, remainingRecoveryCodes: recoveryCodes.length, auditEntry: audit });
    }
  );

  const verifySessionToken = (req: Request): AdminSessionUser | null => {
    const bearerToken = extractBearerToken(req);
    const cookies = parseCookieHeader(req.headers.cookie);
    const cookieToken = cookies[SESSION_COOKIE_NAME] || null;
    const token = bearerToken && !bearerToken.startsWith('ak_') ? bearerToken : cookieToken;
    if (!token) return null;
    const payload = verifyToken(token, sessionSecret, 'admin_session');
    if (!payload || revokedJtis.has(payload.jti)) return null;
    return {
      username: payload.sub,
      jti: payload.jti,
      exp: payload.exp,
      role: normalizeCrmRole(payload.meta?.role),
      displayName: payload.meta?.displayName || payload.sub,
      userId: payload.meta?.userId || undefined,
    };
  };

  return { router, store, verifySessionToken };
}

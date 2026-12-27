import crypto from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import { Router } from 'express';
import {
  SlidingWindowLimiter,
  generateRecoveryCodes,
  hashPassword,
  hashPasswordAsync,
  hashRecoveryCode,
  parseCookieHeader,
  signToken,
  timingSafeStringEqual,
  validatePasswordStrength,
  validateUsername,
  verifyPasswordAsync,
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
import { db, isSqlConfigured, pingDatabase, getPoolStats } from '../db/index.ts';
import { adminSessions, adminUsers } from '../db/schema.ts';
import { canAccessModule, getAllowedModules, normalizeCrmRole, type CrmRole } from './rbac.ts';
import { bridgePublicInquiryToLead } from './crmService.ts';
import { getClientIp } from './sharedUtils.ts';
import type { AdminInquiryStatus, SiteContent } from '../data/siteContent.ts';

export interface AdminSessionUser {
  username: string;
  jti: string;
  exp: number;
  role: CrmRole;
  displayName: string;
  userId?: string;
  usedBearer?: boolean;
}

interface AuthenticatedRequest extends Request {
  adminUser?: AdminSessionUser;
}

const DUMMY_PASSWORD_HASH = hashPassword(crypto.randomBytes(24).toString('hex'));
const SESSION_TTL_SECONDS = 8 * 60 * 60; // 8 hours
const MAX_AUTH_ATTEMPTS = 5;
const LOCKOUT_WINDOW_MS = 15 * 60 * 1000;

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
  return false;
}

function setSessionCookie(req: Request, res: Response, token: string): void {
  const secure = isSecureRequest(req) || (process.env.NODE_ENV === 'production' && req.headers.origin?.startsWith('https://'));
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
  const secure = isSecureRequest(req) || (process.env.NODE_ENV === 'production' && req.headers.origin?.startsWith('https://'));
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
  if (!rawSessionSecret && process.env.NODE_ENV === 'production') {
    throw new Error('CRITICAL: ADMIN_SESSION_SECRET must be set in production.');
  }
  const sessionSecret: Buffer = rawSessionSecret
    ? crypto.createHash('sha256').update(`titan-session:${rawSessionSecret}`).digest()
    : crypto.randomBytes(32);

  const configuredAdminApiKey = process.env.ADMIN_API_KEY?.trim() || '';
  const configuredSetupToken = process.env.SETUP_TOKEN?.trim() || '';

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

  const revokedJtis = new Map<string, number>();
  const authLimiter = new SlidingWindowLimiter(MAX_AUTH_ATTEMPTS, LOCKOUT_WINDOW_MS);
  const accountLimiter = new SlidingWindowLimiter(MAX_AUTH_ATTEMPTS * 2, LOCKOUT_WINDOW_MS);
  const securityLimiter = new SlidingWindowLimiter(10, LOCKOUT_WINDOW_MS);
  const inquiryLimiter = new SlidingWindowLimiter(10, 15 * 60 * 1000);

  const persistSessionRecord = async (input: {
    jti: string;
    username: string;
    role: CrmRole;
    userId?: string;
    tokenVersion: number;
    ip: string;
    ua: string;
    exp: number;
  }) => {
    if (!isSqlConfigured()) return;
    try {
      await db
        .insert(adminSessions)
        .values({
          jti: input.jti,
          adminUserId: input.userId || null,
          username: input.username,
          role: input.role,
          tokenVersion: input.tokenVersion,
          ipAddress: input.ip,
          userAgent: input.ua,
          expiresAt: new Date(input.exp * 1000),
        })
        .onConflictDoNothing();
    } catch (err) {
      console.error('[Auth] Failed to persist session record:', err instanceof Error ? err.message : err);
    }
  };

  const revokeSessionRecord = async (jti: string) => {
    revokedJtis.set(jti, Date.now() + SESSION_TTL_SECONDS * 1000);
    if (revokedJtis.size > 5000) {
      const now = Date.now();
      for (const [k, exp] of revokedJtis.entries()) {
        if (exp <= now) revokedJtis.delete(k);
      }
    }
    if (!isSqlConfigured()) return;
    try {
      await db
        .update(adminSessions)
        .set({ revokedAt: new Date() })
        .where(eq(adminSessions.jti, jti));
    } catch (err) {
      console.error('[Auth] Failed to revoke session in DB:', err instanceof Error ? err.message : err);
    }
  };

  const verifySessionSync = (req: Request): AdminSessionUser | null => {
    const bearerToken = extractBearerToken(req);
    const cookies = parseCookieHeader(req.headers.cookie);
    const cookieToken = cookies[SESSION_COOKIE_NAME] || null;
    const isSessionBearer = Boolean(bearerToken && !bearerToken.startsWith('ak_') && !bearerToken.startsWith('mcp_'));
    const token = isSessionBearer ? bearerToken : cookieToken;
    const usedBearer = isSessionBearer;

    if (!token) return null;
    const payload = verifyToken(token, sessionSecret, 'admin_session');
    if (!payload) return null;
    const revokedExp = revokedJtis.get(payload.jti);
    if (revokedExp && revokedExp > Date.now()) return null;

    const role = normalizeCrmRole(payload.meta?.role);
    if (!role) return null; // Fail closed on missing/unknown role!

    return {
      username: payload.sub,
      jti: payload.jti,
      exp: payload.exp,
      role,
      displayName: payload.meta?.displayName || payload.sub,
      userId: payload.meta?.userId || undefined,
      usedBearer,
    };
  };

  const getActiveAuth = (): StoredAdminAuth | null => {
    if (envAuthRecord) return envAuthRecord;
    return store.getAuthRecord();
  };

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

  const requireAdminAuth = async (req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> => {
    const user = verifySessionSync(req);
    if (!user) {
      const cookies = parseCookieHeader(req.headers.cookie);
      if (cookies[SESSION_COOKIE_NAME]) clearSessionCookie(req, res);
      res.status(401).json({ error: 'Session expired or invalid. Please sign in again.' });
      return;
    }

    const isMutating = !['GET', 'HEAD', 'OPTIONS'].includes(req.method.toUpperCase());
    if (!user.usedBearer && isMutating) {
      const requestedWith = req.headers['x-requested-with'];
      if (requestedWith !== 'XMLHttpRequest') {
        res.status(403).json({ error: 'Missing required CSRF protection header.' });
        return;
      }
    }

    // Verify persistent session revocation & user tokenVersion when SQL is active
    if (isSqlConfigured()) {
      try {
        const [sess] = await db
          .select({ revokedAt: adminSessions.revokedAt, expiresAt: adminSessions.expiresAt, tokenVersion: adminSessions.tokenVersion })
          .from(adminSessions)
          .where(eq(adminSessions.jti, user.jti))
          .limit(1);
        if (sess && (sess.revokedAt || sess.expiresAt.getTime() <= Date.now())) {
          if (!user.usedBearer) clearSessionCookie(req, res);
          res.status(401).json({ error: 'Session has been revoked. Please sign in again.' });
          return;
        }
        if (user.userId) {
          const [uRow] = await db
            .select({ isActive: adminUsers.isActive, role: adminUsers.role, tokenVersion: adminUsers.tokenVersion })
            .from(adminUsers)
            .where(eq(adminUsers.id, user.userId))
            .limit(1);
          if (!uRow || !uRow.isActive) {
            if (!user.usedBearer) clearSessionCookie(req, res);
            res.status(401).json({ error: 'Account is disabled or no longer exists.' });
            return;
          }
          const latestRole = normalizeCrmRole(uRow.role);
          if (!latestRole || (sess && sess.tokenVersion !== uRow.tokenVersion)) {
            if (!user.usedBearer) clearSessionCookie(req, res);
            res.status(401).json({ error: 'Account permissions changed. Please sign in again.' });
            return;
          }
          user.role = latestRole;
        }
      } catch (err) {
        console.error('[Auth] Session DB verification warning:', err instanceof Error ? err.message : err);
      }
    }

    req.adminUser = user;
    next();
  };

  const requireOwnerOnly = (req: AuthenticatedRequest, res: Response, next: NextFunction): void => {
    void requireAdminAuth(req, res, () => {
      if (req.adminUser?.role !== 'owner') {
        res.status(403).json({ error: 'Only the Owner account can perform this action.' });
        return;
      }
      next();
    });
  };

  const requireAdminModule = (moduleId: string) => (req: AuthenticatedRequest, res: Response, next: NextFunction): void => {
    void requireAdminAuth(req, res, () => {
      if (!req.adminUser || !canAccessModule(req.adminUser.role, moduleId)) {
        res.status(403).json({ error: `Your role (${req.adminUser?.role ?? 'unknown'}) cannot access "${moduleId}".` });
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
    const dbPing = isSqlConfigured() ? await pingDatabase() : { ok: false, latencyMs: 0, error: 'not_configured' };
    res.setHeader('Cache-Control', 'no-store');
    res.status(dbPing.ok || !isSqlConfigured() ? 200 : 503).json({
      ok: dbPing.ok || !isSqlConfigured(),
      service: 'titan-os-backend',
      timestamp: new Date().toISOString(),
      uptimeSeconds: Math.round(process.uptime()),
      database: {
        configured: isSqlConfigured(),
        connected: dbPing.ok,
        latencyMs: dbPing.latencyMs,
        pool: getPoolStats(),
      },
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
    const role = req.adminUser?.role;
    if (!role) {
      res.status(401).json({ error: 'Invalid session role.' });
      return;
    }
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

  router.post('/api/admin/auth/setup-init', async (req, res) => {
    const ip = getClientIp(req);
    const limit = securityLimiter.check(`setup:${ip}`);
    if (!limit.allowed) {
      res.status(429).json({ error: `Too many setup attempts. Retry in ${limit.retryAfterSec}s.` });
      return;
    }
    securityLimiter.recordFailure(`setup:${ip}`);

    if (getActiveAuth()) {
      res.status(403).json({ error: 'Admin Vault is already configured and locked.' });
      return;
    }

    if (configuredSetupToken) {
      const providedToken = String(req.headers['x-setup-token'] || (req.body as { setupToken?: string })?.setupToken || '').trim();
      if (!providedToken || !timingSafeStringEqual(providedToken, configuredSetupToken)) {
        res.status(403).json({ error: 'Valid setup token is required to initialize Admin Vault.' });
        return;
      }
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
      passwordHash: await hashPasswordAsync(password),
      recoveryCodeHashes: recoveryCodes.map((code) => hashRecoveryCode(code)),
      createdAt: nowIso,
      updatedAt: nowIso,
      source: 'vault',
    };

    store.saveAuthRecord(record);
    securityLimiter.reset(`setup:${ip}`);
    store.logAudit(
      record.username,
      'VAULT_INITIALIZED',
      'Security',
      'Admin Vault initialized with Username + Password and 8 recovery codes.',
      ['security.vault', 'security.recoveryCodes']
    );
    store.recordSignIn({
      username: record.username,
      ip,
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
    await persistSessionRecord({
      jti: payload.jti,
      username: record.username,
      role: 'owner',
      tokenVersion: 1,
      ip,
      ua: getUserAgent(req),
      exp: payload.exp,
    });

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
    const acctKey = `acct:${username.toLowerCase().slice(0, 48)}`;

    const ipLimit = authLimiter.check(ip);
    const acctLimit = username ? accountLimiter.check(acctKey) : { allowed: true, retryAfterSec: 0 };
    if (!ipLimit.allowed || !acctLimit.allowed) {
      const retryAfterSec = Math.max(ipLimit.retryAfterSec, acctLimit.retryAfterSec);
      store.recordSignIn({
        username: username || active.username,
        ip,
        userAgent: ua,
        outcome: 'locked_out',
        method: 'Password (Rate Limited)',
      });
      res.status(429).json({
        error: `Account temporarily locked after repeated failed attempts. Try again in ${Math.ceil(retryAfterSec / 60)} minute(s).`,
        lockedOut: true,
        retryAfterSec,
      });
      return;
    }

    // 1. Check primary Owner account (env or vault)
    const userMatch = timingSafeStringEqual(username.toLowerCase(), active.username.toLowerCase());
    const passMatch = await verifyPasswordAsync(password, userMatch ? active.passwordHash : DUMMY_PASSWORD_HASH);

    if (userMatch && passMatch) {
      authLimiter.reset(ip);
      accountLimiter.reset(acctKey);
      const { token, payload } = signToken(
        {
          sub: active.username,
          purpose: 'admin_session',
          meta: { role: 'owner', displayName: 'Abhinav Kumar' },
        },
        sessionSecret,
        SESSION_TTL_SECONDS
      );
      await persistSessionRecord({
        jti: payload.jti,
        username: active.username,
        role: 'owner',
        tokenVersion: 1,
        ip,
        ua,
        exp: payload.exp,
      });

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

    // 2. Check role-scoped team accounts stored in PostgreSQL admin_users (constant-time dummy compare on miss)
    if (username.length >= 2 && isSqlConfigured()) {
      try {
        const [teamUser] = await db
          .select()
          .from(adminUsers)
          .where(and(sql`lower(${adminUsers.username}) = ${username.toLowerCase()}`, eq(adminUsers.isActive, true)))
          .limit(1);

        const teamPassOk = await verifyPasswordAsync(password, teamUser ? teamUser.passwordHash : DUMMY_PASSWORD_HASH);
        if (teamUser && teamPassOk) {
          const role = normalizeCrmRole(teamUser.role);
          if (!role) {
            res.status(403).json({ error: 'Account has an invalid role assignment.' });
            return;
          }
          const displayName = teamUser.displayName || teamUser.username;
          authLimiter.reset(ip);
          accountLimiter.reset(acctKey);
          const { token, payload } = signToken(
            {
              sub: teamUser.username,
              purpose: 'admin_session',
              meta: { role, displayName, userId: teamUser.id },
            },
            sessionSecret,
            SESSION_TTL_SECONDS
          );
          await persistSessionRecord({
            jti: payload.jti,
            username: teamUser.username,
            role,
            userId: teamUser.id,
            tokenVersion: teamUser.tokenVersion ?? 1,
            ip,
            ua,
            exp: payload.exp,
          });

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
        console.error('Team account lookup failed during login:', err instanceof Error ? err.message : err);
        res.status(503).json({ error: 'Authentication service temporarily unavailable.' });
        return;
      }
    }

    authLimiter.recordFailure(ip);
    if (username) accountLimiter.recordFailure(acctKey);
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

  router.post('/api/admin/auth/forgot-password', async (req, res) => {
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
    const acctLimit = accountLimiter.check('forgot:owner');
    if (!limit.allowed || !acctLimit.allowed) {
      const retryAfterSec = Math.max(limit.retryAfterSec, acctLimit.retryAfterSec);
      store.recordSignIn({
        username: active.username,
        ip,
        userAgent: ua,
        outcome: 'locked_out',
        method: 'Password Reset (Rate Limited)',
      });
      res.status(429).json({
        error: `Too many failed reset attempts. Try again in ${Math.ceil(retryAfterSec / 60)} minute(s).`,
        lockedOut: true,
        retryAfterSec,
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
      accountLimiter.recordFailure('forgot:owner');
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

    active.recoveryCodeHashes = [
      ...active.recoveryCodeHashes.slice(0, matchedIdx),
      ...active.recoveryCodeHashes.slice(matchedIdx + 1),
    ];
    active.passwordHash = await hashPasswordAsync(newPassword);
    active.updatedAt = new Date().toISOString();
    store.saveAuthRecord(active);

    authLimiter.reset(ip);
    accountLimiter.reset('forgot:owner');
    const { token, payload } = signToken(
      {
        sub: active.username,
        purpose: 'admin_session',
        meta: { role: 'owner', displayName: 'Abhinav Kumar' },
      },
      sessionSecret,
      SESSION_TTL_SECONDS
    );
    await persistSessionRecord({
      jti: payload.jti,
      username: active.username,
      role: 'owner',
      tokenVersion: 1,
      ip,
      ua,
      exp: payload.exp,
    });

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

  router.post('/api/admin/auth/logout', requireAdminAuth, async (req: AuthenticatedRequest, res) => {
    if (req.adminUser) {
      await revokeSessionRecord(req.adminUser.jti);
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
    const role = req.adminUser?.role;
    const isOwner = role === 'owner';
    const active = getActiveAuth();
    const content = store.getContent();
    res.setHeader('Cache-Control', 'no-store');
    res.json({
      content: isOwner || role === 'account_manager' ? content : store.getPublishedContent(),
      inquiries: role && canAccessModule(role, 'leads') ? store.getInquiries() : [],
      auditLogs: isOwner ? store.getAuditLogs() : [],
      signInLogs: isOwner ? store.getSignInLogs() : [],
      media: role && canAccessModule(role, 'media') ? store.listMedia() : [],
      nextScheduledPublish: getNextScheduledItem(content),
      security: {
        username: req.adminUser?.username ?? '',
        authMode: isOwner ? (active?.source ?? 'vault') : 'team_account',
        twoFactorEnabled: false,
        remainingRecoveryCodes: isOwner ? (active?.recoveryCodeHashes.length ?? 0) : 0,
        sessionExpiresAt: (req.adminUser?.exp ?? 0) * 1000,
        updatedAt: isOwner ? (active?.updatedAt ?? null) : null,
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
    res.json({ content: reset, auditEntry: audit });
  });

  // =========================================================================
  // PROJECT VERSION HISTORY & RESTORE (Owner Only)
  // =========================================================================
  router.get('/api/admin/projects/:id/versions', requireOwnerOnly, (req, res) => {
    res.json({ versions: store.getProjectVersions(req.params.id) });
  });

  router.post(
    '/api/admin/projects/:id/versions/:versionId/restore',
    requireOwnerOnly,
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
  // MEDIA LIBRARY ENDPOINTS (RBAC 'media' module)
  // =========================================================================
  router.get('/api/admin/media', requireAdminModule('media'), (_req, res) => {
    res.json({ media: store.listMedia() });
  });

  router.post('/api/admin/media', requireAdminModule('media'), (req: AuthenticatedRequest, res) => {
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

  router.patch('/api/admin/media/:id', requireAdminModule('media'), (req: AuthenticatedRequest, res) => {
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

  router.delete('/api/admin/media/:id', requireOwnerOnly, (req: AuthenticatedRequest, res) => {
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
  // SIGN-IN LOGS (Owner Only) & INQUIRIES CRM (RBAC 'leads' module)
  // =========================================================================
  router.get('/api/admin/signin-logs', requireOwnerOnly, (_req, res) => {
    res.json({ signInLogs: store.getSignInLogs() });
  });

  router.get('/api/admin/inquiries', requireAdminModule('leads'), (_req, res) => {
    res.json({ inquiries: store.getInquiries() });
  });

  router.patch('/api/admin/inquiries/:id', requireAdminModule('leads'), (req: AuthenticatedRequest, res) => {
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

  router.delete('/api/admin/inquiries/:id', requireOwnerOnly, (req: AuthenticatedRequest, res) => {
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
  // SECURITY (PASSWORD CHANGE & RECOVERY CODES FOR FORGOT PASSWORD)
  // =========================================================================
  router.post('/api/admin/security/change-password', requireOwnerOnly, async (req: AuthenticatedRequest, res) => {
    const ip = getClientIp(req);
    const limit = securityLimiter.check(`pw:${ip}`);
    if (!limit.allowed) {
      res.status(429).json({ error: `Too many password change attempts. Retry in ${limit.retryAfterSec}s.` });
      return;
    }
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

    if (!(await verifyPasswordAsync(body.currentPassword || '', active.passwordHash))) {
      securityLimiter.recordFailure(`pw:${ip}`);
      res.status(401).json({ error: 'Current password is incorrect.' });
      return;
    }
    securityLimiter.reset(`pw:${ip}`);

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
      nextPasswordHash = await hashPasswordAsync(body.newPassword);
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
    async (req: AuthenticatedRequest, res) => {
      const ip = getClientIp(req);
      const limit = securityLimiter.check(`rc:${ip}`);
      if (!limit.allowed) {
        res.status(429).json({ error: `Too many attempts. Retry in ${limit.retryAfterSec}s.` });
        return;
      }
      const active = getActiveAuth();
      if (!active || active.source === 'env') {
        res.status(400).json({
          error: 'Recovery codes are available only when using the interactive Admin Vault.',
        });
        return;
      }

      const body = (req.body ?? {}) as { currentPassword?: string };
      if (!(await verifyPasswordAsync(body.currentPassword || '', active.passwordHash))) {
        securityLimiter.recordFailure(`rc:${ip}`);
        res.status(401).json({ error: 'Current password is required to regenerate recovery codes.' });
        return;
      }
      securityLimiter.reset(`rc:${ip}`);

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

  const verifySessionToken = (req: Request): AdminSessionUser | null => verifySessionSync(req);

  return { router, store, verifySessionToken };
}

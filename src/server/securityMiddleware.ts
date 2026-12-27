import crypto from 'node:crypto';
import type { Request, Response, NextFunction } from 'express';
import { redactSecrets } from './cryptoVault.ts';

export function securityHeadersMiddleware(req: Request, res: Response, next: NextFunction): void {
  const reqId = (req.headers['x-request-id'] as string | undefined)?.slice(0, 64) || crypto.randomUUID();
  res.setHeader('X-Request-Id', reqId);
  (req as Request & { requestId?: string }).requestId = reqId;

  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), payment=()');
  res.setHeader('X-XSS-Protection', '0');
  if (process.env.NODE_ENV === 'production') {
    res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  }
  next();
}

export function globalErrorMiddleware(
  err: unknown,
  req: Request,
  res: Response,
  _next: NextFunction
): void {
  const e = err as { status?: number; statusCode?: number; type?: string; message?: string } | null;
  if (e?.type === 'entity.parse.failed') {
    res.status(400).json({ error: 'Invalid JSON request body.' });
    return;
  }
  if (e?.type === 'entity.too.large') {
    res.status(413).json({ error: 'Request payload exceeds size limit.' });
    return;
  }
  const status = typeof e?.status === 'number' ? e.status : typeof e?.statusCode === 'number' ? e.statusCode : 500;
  const reqId = (req as Request & { requestId?: string }).requestId || '';
  if (status >= 500) {
    console.error(
      JSON.stringify({
        level: 'error',
        requestId: reqId,
        method: req.method,
        path: req.originalUrl,
        error: redactSecrets(e?.message || 'Unhandled server error'),
      })
    );
  }
  if (res.headersSent) return;
  res.status(status).json({
    error: status >= 500 ? 'Internal server error.' : e?.message || 'Request failed.',
    ...(reqId ? { requestId: reqId } : {}),
  });
}

export function enforceCsrfOnCookieMutation(req: Request, res: Response, usedBearer: boolean): boolean {
  if (usedBearer) return true;
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method.toUpperCase())) return true;
  const xrw = String(req.headers['x-requested-with'] || '');
  if (xrw === 'XMLHttpRequest') return true;
  res.status(403).json({ error: 'Missing required CSRF protection header (X-Requested-With).' });
  return false;
}

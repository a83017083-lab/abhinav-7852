import crypto from 'node:crypto';
import type { Request, Response, NextFunction, RequestHandler } from 'express';

const STRICT_UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isValidUuid(value: unknown): value is string {
  return typeof value === 'string' && STRICT_UUID_RE.test(value.trim());
}

export function getClientIp(req: Request): string {
  // Rely strictly on Express req.ip (respects app.set('trust proxy', ...))
  // rather than blindly reading spoofable leftmost X-Forwarded-For values.
  return (req.ip || req.socket?.remoteAddress || 'unknown').slice(0, 80);
}

export function escapeLikePattern(raw: string): string {
  return raw.replace(/[\\%_]/g, '\\$&');
}

export function sanitizeExternalUrl(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('/')) {
    // Reject protocol-relative // and backslash /\ open-redirect bypasses
    if (trimmed.startsWith('//') || trimmed.startsWith('/\\') || /[\r\n\0\\]/.test(trimmed)) {
      return '';
    }
    return trimmed;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
    return '';
  } catch {
    return '';
  }
}

export function isSafeHttpUrlStrict(raw: unknown): boolean {
  if (typeof raw !== 'string' || !raw.trim()) return true;
  return Boolean(sanitizeExternalUrl(raw));
}

export function parseStrictOptionalDate(val: unknown): { ok: true; value: Date | null } | { ok: false; error: string } {
  if (val === undefined || val === null || val === '') {
    return { ok: true, value: null };
  }
  if (val instanceof Date) {
    if (Number.isNaN(val.getTime())) return { ok: false, error: 'Invalid date value.' };
    return { ok: true, value: val };
  }
  if (typeof val !== 'string' && typeof val !== 'number') {
    return { ok: false, error: 'Invalid date type.' };
  }
  const d = new Date(val);
  if (Number.isNaN(d.getTime())) {
    return { ok: false, error: 'Invalid date format.' };
  }
  return { ok: true, value: d };
}

export function mapDbError(err: unknown): { status: number; message: string } {
  const e = err as { code?: string; cause?: { code?: string }; message?: string } | null;
  const code = e?.code || e?.cause?.code || '';
  if (code === '23505') {
    return { status: 409, message: 'A record with this unique value already exists.' };
  }
  if (code === '23503') {
    return { status: 400, message: 'Referenced record does not exist or cannot be modified.' };
  }
  if (code === '22P02') {
    return { status: 400, message: 'Invalid input syntax or identifier format.' };
  }
  if (code === '23502') {
    return { status: 400, message: 'Required field is missing.' };
  }
  if (code === '42P01') {
    return { status: 503, message: 'Database schema is missing required tables. Run migrations first.' };
  }
  if (code === '57014') {
    return { status: 504, message: 'Database query timed out.' };
  }
  const msg = e?.message || '';
  if (/ECONNREFUSED|ENOTFOUND|Connection terminated|timeout/i.test(msg)) {
    return { status: 503, message: 'Database is temporarily unavailable.' };
  }
  return { status: 500, message: 'Internal database error.' };
}

export function sendDbError(res: Response, err: unknown, contextLabel?: string): void {
  const mapped = mapDbError(err);
  if (mapped.status >= 500) {
    console.error(`[DB${contextLabel ? `:${contextLabel}` : ''}]`, err instanceof Error ? err.message : err);
  }
  res.status(mapped.status).json({ error: mapped.message });
}

export function asyncHandler(
  fn: (req: Request, res: Response, next: NextFunction) => Promise<unknown>
): RequestHandler {
  return (req, res, next) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
}

export function generateHighEntropySlug(prefix: string): string {
  const base = prefix
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  return `${base || 'item'}-${crypto.randomBytes(4).toString('hex')}`;
}

export interface PaginationParams {
  page: number;
  limit: number;
  offset: number;
  order: 'asc' | 'desc';
  sort: string;
  q: string;
}

export function parsePaginationQuery(query: Request['query'], defaultLimit = 100, maxLimit = 500): PaginationParams {
  const rawPage = Number.parseInt(String(query.page ?? '1'), 10);
  const rawLimit = Number.parseInt(String(query.limit ?? String(defaultLimit)), 10);
  const page = Number.isFinite(rawPage) && rawPage >= 1 ? rawPage : 1;
  const limit = Number.isFinite(rawLimit) && rawLimit >= 1 ? Math.min(rawLimit, maxLimit) : defaultLimit;
  const offset = (page - 1) * limit;
  const order = String(query.order ?? 'desc').toLowerCase() === 'asc' ? 'asc' : 'desc';
  const sort = String(query.sort ?? 'createdAt').slice(0, 40);
  const q = typeof query.q === 'string' ? query.q.trim().slice(0, 120) : '';
  return { page, limit, offset, order, sort, q };
}

export function groupMoneyByCurrency<T>(
  rows: T[],
  getCurrency: (row: T) => string | null | undefined,
  getAmount: (row: T) => string | number | null | undefined
): Record<string, number> {
  const totals: Record<string, number> = {};
  for (const row of rows) {
    const cur = (getCurrency(row) || 'INR').toUpperCase().trim() || 'INR';
    const amt = Number(getAmount(row) ?? 0);
    if (!Number.isFinite(amt)) continue;
    totals[cur] = Math.round(((totals[cur] || 0) + amt) * 100) / 100;
  }
  return totals;
}

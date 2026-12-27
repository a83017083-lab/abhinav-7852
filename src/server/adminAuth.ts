import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';

const BCRYPT_ROUNDS = 12;

const BASE32_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
const RECOVERY_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export function base32Encode(buffer: Buffer): string {
  let bits = 0;
  let value = 0;
  let output = '';

  for (let i = 0; i < buffer.length; i += 1) {
    value = (value << 8) | buffer[i];
    bits += 8;
    while (bits >= 5) {
      output += BASE32_ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }

  if (bits > 0) {
    output += BASE32_ALPHABET[(value << (5 - bits)) & 31];
  }

  return output;
}

export function base32Decode(input: string): Buffer {
  const cleaned = input.toUpperCase().replace(/[\s=-]+/g, '');
  if (!cleaned) {
    throw new Error('Base32 secret cannot be empty.');
  }

  let bits = 0;
  let value = 0;
  const bytes: number[] = [];

  for (let i = 0; i < cleaned.length; i += 1) {
    const idx = BASE32_ALPHABET.indexOf(cleaned[i]);
    if (idx === -1) {
      throw new Error(`Invalid Base32 character: ${cleaned[i]}`);
    }
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      bytes.push((value >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }

  return Buffer.from(bytes);
}

export function generateTotpSecret(byteLength = 20): string {
  return base32Encode(crypto.randomBytes(byteLength));
}

export function formatTotpSecretForDisplay(secret: string): string {
  const clean = secret.toUpperCase().replace(/[^A-Z2-7]/g, '');
  return clean.match(/.{1,4}/g)?.join(' ') ?? clean;
}

export function generateTotpCode(
  secretBase32: string,
  timestampMs: number = Date.now(),
  periodSec = 30,
  digits = 6
): string {
  const key = base32Decode(secretBase32);
  const counter = Math.floor(timestampMs / 1000 / periodSec);
  const counterBuf = Buffer.alloc(8);
  const high = Math.floor(counter / 0x100000000);
  const low = counter >>> 0;
  counterBuf.writeUInt32BE(high, 0);
  counterBuf.writeUInt32BE(low, 4);

  const hmac = crypto.createHmac('sha1', key).update(counterBuf).digest();
  const offset = hmac[hmac.length - 1] & 0x0f;
  const binary =
    ((hmac[offset] & 0x7f) << 24) |
    ((hmac[offset + 1] & 0xff) << 16) |
    ((hmac[offset + 2] & 0xff) << 8) |
    (hmac[offset + 3] & 0xff);

  const otp = binary % 10 ** digits;
  return String(otp).padStart(digits, '0');
}

export interface VerifyTotpResult {
  valid: boolean;
  matchedStep: number | null;
}

export function verifyTotpCode(
  secretBase32: string,
  submittedCode: string,
  options?: {
    timestampMs?: number;
    periodSec?: number;
    window?: number;
    lastUsedStep?: number | null;
  }
): VerifyTotpResult {
  const normalized = submittedCode.replace(/[\s-]+/g, '');
  if (!/^\d{6}$/.test(normalized)) {
    return { valid: false, matchedStep: null };
  }

  const timestampMs = options?.timestampMs ?? Date.now();
  const periodSec = options?.periodSec ?? 30;
  const window = options?.window ?? 1;
  const lastUsedStep = options?.lastUsedStep ?? null;
  const currentStep = Math.floor(timestampMs / 1000 / periodSec);

  const submittedBuf = Buffer.from(normalized, 'utf8');

  for (let delta = -window; delta <= window; delta += 1) {
    const step = currentStep + delta;
    if (step < 0) continue;
    const expected = generateTotpCode(secretBase32, step * periodSec * 1000, periodSec, 6);
    const expectedBuf = Buffer.from(expected, 'utf8');
    if (
      submittedBuf.length === expectedBuf.length &&
      crypto.timingSafeEqual(submittedBuf, expectedBuf)
    ) {
      if (lastUsedStep !== null && step <= lastUsedStep) {
        return { valid: false, matchedStep: null };
      }
      return { valid: true, matchedStep: step };
    }
  }

  return { valid: false, matchedStep: null };
}

export function buildOtpAuthUri(
  username: string,
  secretBase32: string,
  issuer = 'Abhinav Studio Console'
): string {
  const cleanSecret = secretBase32.toUpperCase().replace(/[^A-Z2-7]/g, '');
  const label = `${encodeURIComponent(issuer)}:${encodeURIComponent(username)}`;
  return `otpauth://totp/${label}?secret=${cleanSecret}&issuer=${encodeURIComponent(issuer)}&algorithm=SHA1&digits=6&period=30`;
}

export function hashPassword(password: string): string {
  return bcrypt.hashSync(password, BCRYPT_ROUNDS);
}

export function verifyPassword(password: string, storedHash: string): boolean {
  if (!storedHash || typeof storedHash !== 'string') {
    return false;
  }
  if (
    storedHash.startsWith('$2a$') ||
    storedHash.startsWith('$2b$') ||
    storedHash.startsWith('$2y$')
  ) {
    try {
      return bcrypt.compareSync(password, storedHash);
    } catch {
      return false;
    }
  }
  const parts = storedHash.split('$');
  if (parts.length !== 3 || parts[0] !== 'scrypt') {
    return false;
  }
  const [, salt, storedHex] = parts;
  if (!salt || !storedHex || storedHex.length !== 128) {
    return false;
  }
  try {
    const derived = crypto.scryptSync(password, salt, 64);
    const storedBuf = Buffer.from(storedHex, 'hex');
    if (derived.length !== storedBuf.length) {
      return false;
    }
    return crypto.timingSafeEqual(derived, storedBuf);
  } catch {
    return false;
  }
}

export async function hashPasswordAsync(password: string): Promise<string> {
  return bcrypt.hash(password, BCRYPT_ROUNDS);
}

export async function verifyPasswordAsync(password: string, storedHash: string): Promise<boolean> {
  if (!storedHash || typeof storedHash !== 'string') {
    return false;
  }
  if (
    storedHash.startsWith('$2a$') ||
    storedHash.startsWith('$2b$') ||
    storedHash.startsWith('$2y$')
  ) {
    try {
      return await bcrypt.compare(password, storedHash);
    } catch {
      return false;
    }
  }
  return verifyPassword(password, storedHash);
}

export function parseCookieHeader(cookieHeader: string | undefined): Record<string, string> {
  const result = Object.create(null) as Record<string, string>;
  if (!cookieHeader || typeof cookieHeader !== 'string') return result;
  for (const part of cookieHeader.split(';')) {
    const eqIdx = part.indexOf('=');
    if (eqIdx <= 0) continue;
    const key = part.slice(0, eqIdx).trim();
    const val = part.slice(eqIdx + 1).trim();
    if (!key) continue;
    try {
      result[key] = decodeURIComponent(val);
    } catch {
      result[key] = val;
    }
  }
  return result;
}

export function timingSafeStringEqual(a: string, b: string): boolean {
  const aHash = crypto.createHash('sha256').update(a).digest();
  const bHash = crypto.createHash('sha256').update(b).digest();
  return crypto.timingSafeEqual(aHash, bHash);
}

export function validateUsername(username: string): string | null {
  const trimmed = username.trim();
  if (trimmed.length < 3 || trimmed.length > 40) {
    return 'Username must be between 3 and 40 characters.';
  }
  if (!/^[a-zA-Z0-9._-]+$/.test(trimmed)) {
    return 'Username may only use letters, numbers, dots, underscores, or hyphens.';
  }
  return null;
}

export function validatePasswordStrength(password: string): string | null {
  if (password.length < 10) {
    return 'Password must be at least 10 characters long.';
  }
  if (password.length > 128) {
    return 'Password must be 128 characters or fewer.';
  }
  if (!/[a-zA-Z]/.test(password) || !/[0-9!@#$%^&*()_+\-=[\]{};':"\\|,.<>/?]/.test(password)) {
    return 'Password must include letters plus at least one number or symbol.';
  }
  return null;
}

export function generateRecoveryCodes(count = 8): string[] {
  const codes: string[] = [];
  for (let i = 0; i < count; i += 1) {
    const bytes = crypto.randomBytes(8);
    let raw = '';
    for (let j = 0; j < 8; j += 1) {
      raw += RECOVERY_ALPHABET[bytes[j] % RECOVERY_ALPHABET.length];
    }
    codes.push(`${raw.slice(0, 4)}-${raw.slice(4)}`);
  }
  return codes;
}

export function hashRecoveryCode(code: string): string {
  const normalized = code.toUpperCase().replace(/[^A-Z0-9]/g, '');
  const salt = crypto.randomBytes(12).toString('hex');
  const digest = crypto.createHmac('sha256', salt).update(normalized).digest('hex');
  return `rc$${salt}$${digest}`;
}

export function verifyRecoveryCode(code: string, storedHash: string): boolean {
  const normalized = code.toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (normalized.length !== 8) return false;
  const parts = storedHash.split('$');
  if (parts.length !== 3 || parts[0] !== 'rc') return false;
  const [, salt, expectedHex] = parts;
  try {
    const computed = crypto.createHmac('sha256', salt).update(normalized).digest();
    const expected = Buffer.from(expectedHex, 'hex');
    if (computed.length !== expected.length) return false;
    return crypto.timingSafeEqual(computed, expected);
  } catch {
    return false;
  }
}

export type TokenPurpose = 'admin_session' | '2fa_challenge' | 'setup_pending';

export interface SignedTokenPayload {
  sub: string;
  purpose: TokenPurpose;
  jti: string;
  iat: number;
  exp: number;
  meta?: Record<string, string>;
}

export function signToken(
  input: { sub: string; purpose: TokenPurpose; meta?: Record<string, string> },
  secret: Buffer,
  ttlSeconds: number,
  nowMs: number = Date.now()
): { token: string; payload: SignedTokenPayload } {
  const iat = Math.floor(nowMs / 1000);
  const payload: SignedTokenPayload = {
    sub: input.sub,
    purpose: input.purpose,
    jti: crypto.randomBytes(16).toString('hex'),
    iat,
    exp: iat + ttlSeconds,
    ...(input.meta ? { meta: input.meta } : {}),
  };
  const encodedPayload = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const signature = crypto
    .createHmac('sha256', secret)
    .update(encodedPayload)
    .digest('base64url');
  return {
    token: `${encodedPayload}.${signature}`,
    payload,
  };
}

export function verifyToken(
  token: string,
  secret: Buffer,
  expectedPurpose: TokenPurpose,
  nowMs: number = Date.now()
): SignedTokenPayload | null {
  if (!token || typeof token !== 'string') return null;
  const dotIdx = token.indexOf('.');
  if (dotIdx <= 0 || dotIdx !== token.lastIndexOf('.')) return null;

  const encodedPayload = token.slice(0, dotIdx);
  const providedSig = token.slice(dotIdx + 1);
  if (!providedSig) return null;

  const expectedSig = crypto
    .createHmac('sha256', secret)
    .update(encodedPayload)
    .digest('base64url');

  const providedBuf = Buffer.from(providedSig, 'utf8');
  const expectedBuf = Buffer.from(expectedSig, 'utf8');
  if (providedBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(providedBuf, expectedBuf)) {
    return null;
  }

  try {
    const parsed = JSON.parse(
      Buffer.from(encodedPayload, 'base64url').toString('utf8')
    ) as SignedTokenPayload;
    if (!parsed || parsed.purpose !== expectedPurpose || typeof parsed.exp !== 'number') {
      return null;
    }
    const nowSec = Math.floor(nowMs / 1000);
    if (parsed.exp <= nowSec) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function isSafePublicUrl(url: string): boolean {
  const trimmed = url.trim();
  if (!trimmed) return true;
  if (trimmed.startsWith('/')) {
    return !trimmed.startsWith('//') && !trimmed.startsWith('/\\') && !/[\r\n\0\\]/.test(trimmed);
  }
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export class SlidingWindowLimiter {
  private readonly hits = new Map<string, number[]>();
  private readonly maxAttempts: number;
  private readonly windowMs: number;
  private readonly maxKeys: number;

  constructor(maxAttempts: number, windowMs: number, maxKeys = 5000) {
    this.maxAttempts = maxAttempts;
    this.windowMs = windowMs;
    this.maxKeys = maxKeys;
  }

  private prune(nowMs: number): void {
    const cutoff = nowMs - this.windowMs;
    for (const [k, timestamps] of this.hits.entries()) {
      const fresh = timestamps.filter((ts) => ts > cutoff);
      if (fresh.length === 0) {
        this.hits.delete(k);
      } else {
        this.hits.set(k, fresh);
      }
    }
    while (this.hits.size >= this.maxKeys) {
      const oldestKey = this.hits.keys().next().value;
      if (!oldestKey) break;
      this.hits.delete(oldestKey);
    }
  }

  check(key: string, nowMs: number = Date.now()): { allowed: boolean; retryAfterSec: number } {
    const cutoff = nowMs - this.windowMs;
    const recent = (this.hits.get(key) ?? []).filter((ts) => ts > cutoff);
    if (recent.length === 0) {
      this.hits.delete(key);
      return { allowed: true, retryAfterSec: 0 };
    }
    if (recent.length >= this.maxAttempts) {
      const oldest = recent[0];
      const retryAfterSec = Math.max(1, Math.ceil((oldest + this.windowMs - nowMs) / 1000));
      this.hits.set(key, recent);
      return { allowed: false, retryAfterSec };
    }
    this.hits.set(key, recent);
    return { allowed: true, retryAfterSec: 0 };
  }

  recordFailure(key: string, nowMs: number = Date.now()): void {
    if (this.hits.size >= this.maxKeys) {
      this.prune(nowMs);
    }
    const cutoff = nowMs - this.windowMs;
    const recent = (this.hits.get(key) ?? []).filter((ts) => ts > cutoff);
    recent.push(nowMs);
    this.hits.set(key, recent);
  }

  reset(key: string): void {
    this.hits.delete(key);
  }
}

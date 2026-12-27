import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import test from 'node:test';
import {
  SlidingWindowLimiter,
  base32Decode,
  base32Encode,
  buildOtpAuthUri,
  generateRecoveryCodes,
  generateTotpCode,
  generateTotpSecret,
  hashPassword,
  hashRecoveryCode,
  isSafePublicUrl,
  parseCookieHeader,
  signToken,
  validatePasswordStrength,
  validateUsername,
  verifyPassword,
  verifyRecoveryCode,
  verifyToken,
  verifyTotpCode,
} from './adminAuth';

test('Base32 encode/decode round-trip works for RFC 4648 vectors', () => {
  const raw = Buffer.from('12345678901234567890', 'ascii');
  const encoded = base32Encode(raw);
  assert.equal(encoded, 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ');
  assert.deepEqual(base32Decode(encoded), raw);
  assert.deepEqual(base32Decode('gezd gnbv-gy3t qojq gezd gnbv gy3t qojq'), raw);
});

test('RFC 6238 TOTP matches standard SHA1 test vector (t = 59s -> 287082)', () => {
  // RFC 6238 Appendix B test secret = ASCII "12345678901234567890"
  const secret = base32Encode(Buffer.from('12345678901234567890', 'ascii'));
  const codeAt59s = generateTotpCode(secret, 59 * 1000, 30, 6);
  assert.equal(codeAt59s, '287082');

  const check = verifyTotpCode(secret, '287082', { timestampMs: 59 * 1000 });
  assert.equal(check.valid, true);
  assert.equal(check.matchedStep, 1);

  // Replay protection blocks reusing the exact same time step
  const replay = verifyTotpCode(secret, '287082', {
    timestampMs: 59 * 1000,
    lastUsedStep: check.matchedStep,
  });
  assert.equal(replay.valid, false);
});

test('TOTP accepts ±1 clock drift window and rejects invalid codes', () => {
  const secret = generateTotpSecret();
  const baseMs = 1_750_000_000_000;
  const prevStepCode = generateTotpCode(secret, baseMs - 30_000);
  const farOldCode = generateTotpCode(secret, baseMs - 120_000);

  assert.equal(verifyTotpCode(secret, prevStepCode, { timestampMs: baseMs, window: 1 }).valid, true);
  assert.equal(verifyTotpCode(secret, farOldCode, { timestampMs: baseMs, window: 1 }).valid, false);
  assert.equal(verifyTotpCode(secret, '12345', { timestampMs: baseMs }).valid, false);
  assert.equal(verifyTotpCode(secret, 'abcdef', { timestampMs: baseMs }).valid, false);

  const uri = buildOtpAuthUri('abhinav', secret, 'Abhinav Portfolio Admin');
  assert.ok(uri.startsWith('otpauth://totp/'));
  assert.ok(uri.includes(`secret=${secret}`));
});

test('bcrypt password hashing verifies valid passwords, rejects wrong ones, and supports legacy scrypt hashes', () => {
  const hash = hashPassword('Vectora#2026Secure');
  assert.match(hash, /^\$2[aby]\$12\$/);
  assert.equal(verifyPassword('Vectora#2026Secure', hash), true);
  assert.equal(verifyPassword('Vectora#2026Wrong', hash), false);
  assert.equal(verifyPassword('anything', 'invalid-format'), false);

  // Legacy scrypt$ format remains verifiable for zero-downtime migration
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync('Legacy#Pass2026', salt, 64).toString('hex');
  const legacyHash = `scrypt$${salt}$${derived}`;
  assert.equal(verifyPassword('Legacy#Pass2026', legacyHash), true);
  assert.equal(verifyPassword('Wrong#Pass2026', legacyHash), false);
});

test('parseCookieHeader parses multiple cookies safely', () => {
  const cookies = parseCookieHeader('theme=dark; admin_session=abc.def%3D123; foo=bar');
  assert.equal(cookies.theme, 'dark');
  assert.equal(cookies.admin_session, 'abc.def=123');
  assert.equal(cookies.foo, 'bar');
  const empty = parseCookieHeader(undefined);
  assert.equal(Object.getPrototypeOf(empty), null);
  assert.equal(Object.keys(empty).length, 0);
});

test('username and password validators enforce secure bounds', () => {
  assert.equal(validateUsername('abhinav_admin'), null);
  assert.ok(validateUsername('ab'));
  assert.ok(validateUsername('bad user!'));

  assert.equal(validatePasswordStrength('VectoraAI!2026'), null);
  assert.ok(validatePasswordStrength('short1'));
  assert.ok(validatePasswordStrength('onlyletterswithoutnumbers'));
});

test('recovery codes hash and verify accurately', () => {
  const codes = generateRecoveryCodes(8);
  assert.equal(codes.length, 8);
  assert.match(codes[0], /^[A-Z2-9]{4}-[A-Z2-9]{4}$/);

  const stored = hashRecoveryCode(codes[0]);
  assert.equal(verifyRecoveryCode(codes[0], stored), true);
  assert.equal(verifyRecoveryCode(codes[0].toLowerCase().replace('-', ''), stored), true);
  assert.equal(verifyRecoveryCode('AAAA-BBBB', stored), false);
});

test('signed tokens enforce HMAC integrity, purpose, and expiration', () => {
  const secret = crypto.randomBytes(32);
  const now = 1_750_000_000_000;
  const { token } = signToken({ sub: 'abhinav', purpose: 'admin_session' }, secret, 3600, now);

  const ok = verifyToken(token, secret, 'admin_session', now + 10_000);
  assert.equal(ok?.sub, 'abhinav');

  // Wrong purpose rejected
  assert.equal(verifyToken(token, secret, '2fa_challenge', now + 10_000), null);
  // Expired token rejected
  assert.equal(verifyToken(token, secret, 'admin_session', now + 3_700_000), null);
  // Tampered token rejected
  assert.equal(verifyToken(`${token}x`, secret, 'admin_session', now + 10_000), null);
  // Different signing secret rejected
  assert.equal(verifyToken(token, crypto.randomBytes(32), 'admin_session', now + 10_000), null);
});

test('isSafePublicUrl allows http/https/relative paths and blocks javascript/data/protocol-relative URLs', () => {
  assert.equal(isSafePublicUrl('https://zaplink-lemon.vercel.app/'), true);
  assert.equal(isSafePublicUrl('http://localhost:3000'), true);
  assert.equal(isSafePublicUrl('/abhinav-portrait.jpg'), true);
  assert.equal(isSafePublicUrl(''), true);

  assert.equal(isSafePublicUrl('javascript:alert(1)'), false);
  assert.equal(isSafePublicUrl('data:text/html,<script>alert(1)</script>'), false);
  assert.equal(isSafePublicUrl('//evil.example/payload.js'), false);
});

test('SlidingWindowLimiter blocks after max failed attempts and resets cleanly', () => {
  const limiter = new SlidingWindowLimiter(3, 60_000);
  const t0 = 1_000_000;
  assert.equal(limiter.check('127.0.0.1', t0).allowed, true);
  limiter.recordFailure('127.0.0.1', t0 + 1000);
  limiter.recordFailure('127.0.0.1', t0 + 2000);
  limiter.recordFailure('127.0.0.1', t0 + 3000);

  const blocked = limiter.check('127.0.0.1', t0 + 4000);
  assert.equal(blocked.allowed, false);
  assert.ok(blocked.retryAfterSec > 0);

  // Allowed again after window expires
  assert.equal(limiter.check('127.0.0.1', t0 + 65_000).allowed, true);
});

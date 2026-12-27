import assert from 'node:assert/strict';
import test from 'node:test';
import {
  isBlockedIp,
  isPrivateOrReservedIpv4,
  isPrivateOrReservedIpv6,
  validateOutboundUrlSyntax,
} from './ssrfGuard.ts';
import { runSandboxedJs, validateSandboxCode } from './jsSandbox.ts';
import {
  decryptSecretObject,
  encryptSecretObject,
  redactSecrets,
  stripSecretsFromWorkflow,
} from './cryptoVault.ts';
import {
  escapeLikePattern,
  isSafeHttpUrlStrict,
  isValidUuid,
  parseStrictOptionalDate,
  sanitizeExternalUrl,
} from './sharedUtils.ts';
import { normalizeCrmRole, canApproveAiProposal } from './rbac.ts';
import { isSafePublicUrl, parseCookieHeader, verifyToken } from './adminAuth.ts';
import { getNextCronRun, isValidCronExpression } from './cronHelper.ts';
import { evaluateCondition, resolveTemplateString, validateAndSortWorkflowGraph } from './automationEngine.ts';
import { assertSafeUrlsInSiteContent } from './cmsStore.ts';
import { DEFAULT_SITE_CONTENT } from '../data/siteContent.ts';

test('SSRF guard blocks IPv4 loopback, RFC1918, metadata, and multicast ranges', () => {
  for (const ip of ['0.0.0.0', '127.0.0.1', '10.0.0.1', '172.16.5.4', '192.168.1.10', '169.254.169.254', '100.64.0.1', '224.0.0.1']) {
    assert.equal(isPrivateOrReservedIpv4(ip), true, `Expected ${ip} to be blocked`);
    assert.equal(isBlockedIp(ip), true, `Expected isBlockedIp(${ip}) === true`);
  }
  for (const ip of ['8.8.8.8', '1.1.1.1', '93.184.216.34']) {
    assert.equal(isPrivateOrReservedIpv4(ip), false, `Expected ${ip} to be allowed`);
    assert.equal(isBlockedIp(ip), false, `Expected isBlockedIp(${ip}) === false`);
  }
});

test('SSRF guard blocks IPv6 loopback, ULA, IPv4-mapped, NAT64, and 6to4 private addresses', () => {
  for (const ip of ['::1', '::', 'fc00::1', 'fd12:3456::1', 'fe80::1', '::ffff:127.0.0.1', '::ffff:169.254.169.254', '64:ff9b::127.0.0.1', '2002:7f00:1::']) {
    assert.equal(isPrivateOrReservedIpv6(ip), true, `Expected IPv6 ${ip} to be blocked`);
  }
  assert.equal(isBlockedIp('2606:4700:4700::1111'), false);
});

test('SSRF URL syntax validator blocks dangerous schemes, localhost, and metadata hosts', () => {
  for (const bad of [
    'http://127.0.0.1:5432/',
    'http://localhost:3000/api/admin/dashboard',
    'http://169.254.169.254/latest/meta-data/',
    'http://[64:ff9b::127.0.0.1]/',
    'http://[2002:7f00:1::]/',
    'http://[::ffff:127.0.0.1]/',
    'file:///etc/passwd',
    'gopher://127.0.0.1:6379/',
    'javascript:alert(1)',
    'http://user:pass@example.com/',
  ]) {
    const res = validateOutboundUrlSyntax(bad);
    assert.equal(res.ok, false, `Expected URL ${bad} to be rejected`);
  }
  const ok = validateOutboundUrlSyntax('https://api.github.com/zen');
  assert.equal(ok.ok, true);
});

test('JS sandbox blocks prototype/process escapes and enforces execution timeout', async () => {
  for (const exploit of [
    'return process.env;',
    'return require("fs").readFileSync("/etc/passwd");',
    'return globalThis.constructor.constructor("return process")();',
    'return import("node:fs");',
    'return eval("1+1");',
    'return new Function("return 1")();',
  ]) {
    const check = validateSandboxCode(exploit);
    assert.equal(check.ok, false, `Expected static guard to block: ${exploit}`);
  }

  // Runtime infinite loop must terminate cleanly within timeout
  const loopRes = await runSandboxedJs('while (true) {}', { x: 1 }, { timeoutMs: 200 });
  assert.equal(loopRes.ok, false);
  assert.match(String(loopRes.error || ''), /timed out|timeout/i);

  // Legitimate transformation executes safely
  const safeRes = await runSandboxedJs('return { doubled: (input.count || 0) * 2, upper: String(input.name || "").toUpperCase() };', {
    count: 21,
    name: 'titan',
  });
  assert.equal(safeRes.ok, true);
  assert.deepEqual(safeRes.output, { doubled: 42, upper: 'TITAN' });
});

test('XSS, open-redirect, UUID, date, and SQL LIKE escaping guards work strictly', () => {
  for (const bad of ['javascript:alert(1)', 'JaVaScRiPt:alert(1)', 'data:text/html,<script>alert(1)</script>', 'vbscript:msgbox(1)', '//evil.example.com', '/\\evil.com']) {
    assert.equal(sanitizeExternalUrl(bad), '', `sanitizeExternalUrl should reject ${bad}`);
    assert.equal(isSafeHttpUrlStrict(bad), false, `isSafeHttpUrlStrict should reject ${bad}`);
    assert.equal(isSafePublicUrl(bad), false, `isSafePublicUrl should reject ${bad}`);
  }
  assert.equal(isSafeHttpUrlStrict('https://example.com/path?a=1'), true);
  assert.equal(isValidUuid('550e8400-e29b-41d4-a716-446655440000'), true);
  assert.equal(isValidUuid("1' OR '1'='1"), false);
  assert.equal(escapeLikePattern('100%_test\\drop'), '100\\%\\_test\\\\drop');

  assert.equal(parseStrictOptionalDate('2026-12-27T12:00:00Z').ok, true);
  assert.equal(parseStrictOptionalDate('not-a-date').ok, false);

  const poisoned = structuredClone(DEFAULT_SITE_CONTENT);
  poisoned.profile.portraitUrl = 'javascript:alert(1)';
  assert.ok(assertSafeUrlsInSiteContent(poisoned), 'CMS URL validator must reject javascript: URLs');
});

test('Crypto vault encrypts/decrypts round-trip, detects tampering, and redacts secrets', () => {
  const key = 'titan-security-test-vault-key-32bytes-min!';
  const secretObj = { apiKey: 'sk-proj-SUPER_SECRET_TEST_1234567890', refreshToken: 'ghp_abcdefghijklmnopqrstuvwxyz123456' };
  const blob = encryptSecretObject(secretObj, key);
  assert.notEqual(blob.ciphertext, JSON.stringify(secretObj));
  const decrypted = decryptSecretObject(blob, key);
  assert.deepEqual(decrypted, secretObj);

  // Tamper authTag -> must throw
  const badTag = { ...blob, authTag: Buffer.from('0000000000000000').toString('base64') };
  assert.throws(() => decryptSecretObject(badTag, key));

  // Wrong key -> must throw
  assert.throws(() => decryptSecretObject(blob, 'completely-different-vault-key-32bytes!!'));

  // Secret redaction
  const redacted = redactSecrets({
    apiKey: 'sk-1234567890abcdef',
    token: 'ghp_1234567890abcdefghij123456',
    nested: { authorization: 'Bearer eyJhbGciOiJIUzI1NiJ9.payload.sig', safeField: 'hello' },
  }) as Record<string, unknown>;
  assert.ok(!JSON.stringify(redacted).includes('sk-1234567890abcdef'));
  assert.ok(!JSON.stringify(redacted).includes('ghp_1234567890abcdefghij123456'));
  assert.equal((redacted.nested as Record<string, unknown>).safeField, 'hello');

  // Workflow secret stripping
  const stripped = stripSecretsFromWorkflow({
    name: 'Test',
    nodes: [{ config: { apiKey: 'secret123', webhookSecret: 'whsec_abc', message: 'keep' } }],
  });
  assert.ok(!JSON.stringify(stripped).includes('secret123'));
  assert.ok(!JSON.stringify(stripped).includes('whsec_abc'));
  assert.ok(JSON.stringify(stripped).includes('keep'));
});

test('Auth and RBAC fail-closed checks reject forged tokens, unknown roles, and prototype pollution cookies', () => {
  assert.equal(normalizeCrmRole(undefined), null);
  assert.equal(normalizeCrmRole(''), null);
  assert.equal(normalizeCrmRole('superadmin'), null);
  assert.equal(normalizeCrmRole('__proto__'), null);
  assert.equal(normalizeCrmRole('owner'), 'owner');
  assert.equal(canApproveAiProposal('finance', 'create_invoice_draft'), false);
  assert.equal(canApproveAiProposal('owner', 'create_invoice_draft'), true);

  assert.equal(verifyToken('forged.payload.sig', Buffer.from('secret-key-min-32-chars-xxxxxxxxx'), 'admin_session'), null);

  const cookies = parseCookieHeader('__proto__=polluted; constructor=bad; sid=abc123');
  assert.equal(Object.getPrototypeOf(cookies), null);
  assert.equal(cookies.sid, 'abc123');
});

test('Cron helper and workflow graph validator handle cycles and invalid expressions safely', () => {
  assert.equal(isValidCronExpression('*/15 * * * *'), true);
  assert.equal(isValidCronExpression('invalid cron'), false);
  assert.equal(isValidCronExpression('99 99 * * *'), false);

  const base = new Date('2026-12-27T10:00:00.000Z');
  const nextUtc = getNextCronRun('0 12 * * *', base, 'UTC');
  assert.ok(nextUtc instanceof Date);
  assert.equal(nextUtc!.toISOString(), '2026-12-27T12:00:00.000Z');

  // Verify Asia/Kolkata (+05:30) half-hour timezone offset resolves 12:00 IST -> 06:30 UTC next day
  const nextIst = getNextCronRun('0 12 * * *', base, 'Asia/Kolkata');
  assert.ok(nextIst instanceof Date);
  assert.equal(nextIst!.toISOString(), '2026-12-28T06:30:00.000Z');

  // Cycle detection in workflow DAG
  const cyclic = validateAndSortWorkflowGraph(
    [
      { nodeKey: 'a', nodeType: 'manual_trigger', label: 'Start', config: {} },
      { nodeKey: 'b', nodeType: 'log', label: 'B', config: {} },
      { nodeKey: 'c', nodeType: 'log', label: 'C', config: {} },
    ],
    [
      { sourceNodeKey: 'a', targetNodeKey: 'b', sourceHandle: 'default' },
      { sourceNodeKey: 'b', targetNodeKey: 'c', sourceHandle: 'default' },
      { sourceNodeKey: 'c', targetNodeKey: 'b', sourceHandle: 'default' },
    ]
  );
  assert.equal(cyclic.valid, false);
  assert.ok(cyclic.errors.some((e) => /cycle/i.test(e)));

  // Condition evaluation & template resolution
  assert.equal(evaluateCondition(85, 'gte', '80'), true);
  assert.equal(evaluateCondition(40, 'gte', '80'), false);
  assert.equal(resolveTemplateString('Hello {{name}}!', { name: 'Titan' }), 'Hello Titan!');
});

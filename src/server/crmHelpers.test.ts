import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  buildIntegrationStatusSnapshot,
  calculateInvoiceTotals,
  csvEscapeCell,
  generateApiKey,
  generateEntityCode,
  hashApiKey,
  isSafeOutboundWebhookUrl,
  leadsToCsv,
  maskSecretValue,
  parseLeadsCsv,
  signWebhookPayload,
  verifyWebhookSignature,
} from './crmHelpers.ts';

test('generateEntityCode prefixes and uniqueness', () => {
  const a = generateEntityCode('LD');
  const b = generateEntityCode('LD');
  assert.match(a, /^LD-\d{4}-[0-9A-F]{6}$/);
  assert.notEqual(a, b);
});

test('calculateInvoiceTotals rounds accurately with GST tax rate', () => {
  const res = calculateInvoiceTotals(
    [
      { description: 'n8n Lead Automation', quantity: 1, unitPrice: 25000 },
      { description: 'WhatsApp Agent Setup', quantity: 2, unitPrice: 7500.5 },
    ],
    18
  );
  assert.equal(res.subtotal, 40001);
  assert.equal(res.taxRate, 18);
  assert.equal(res.taxAmount, 7200.18);
  assert.equal(res.total, 47201.18);
});

test('generateApiKey stores only hash and matches verification', () => {
  const generated = generateApiKey('ak_live');
  assert.ok(generated.rawKey.startsWith('ak_live_'));
  assert.equal(generated.keyHash, hashApiKey(generated.rawKey));
  assert.notEqual(generated.keyHash, generated.rawKey);
});

test('signWebhookPayload and verifyWebhookSignature enforce timestamp and HMAC match', () => {
  const secret = 'whsec_test_123456';
  const body = JSON.stringify({ event: 'lead.created', id: '123' });
  const nowSec = 1700000000;
  const sig = signWebhookPayload(secret, String(nowSec), body);
  assert.equal(verifyWebhookSignature(secret, String(nowSec), body, sig, 300, nowSec + 10), true);
  assert.equal(verifyWebhookSignature(secret, String(nowSec), body, `sha256=${sig}`, 300, nowSec + 10), true);
  assert.equal(verifyWebhookSignature(secret, String(nowSec), body, sig, 300, nowSec + 999), false);
  assert.equal(verifyWebhookSignature(secret, String(nowSec), `${body}x`, sig, 300, nowSec), false);
});

test('isSafeOutboundWebhookUrl allows public HTTPS and blocks private/loopback targets', () => {
  assert.equal(isSafeOutboundWebhookUrl('https://n8n.example.com/webhook/leads').ok, true);
  assert.equal(isSafeOutboundWebhookUrl('http://localhost:5678/webhook/test').ok, false);
  assert.equal(isSafeOutboundWebhookUrl('http://127.0.0.1/admin').ok, false);
  assert.equal(isSafeOutboundWebhookUrl('http://169.254.169.254/latest/meta-data').ok, false);
  assert.equal(isSafeOutboundWebhookUrl('http://192.168.1.5/hook').ok, false);
  assert.equal(isSafeOutboundWebhookUrl('http://10.0.0.2/hook').ok, false);
  assert.equal(isSafeOutboundWebhookUrl('file:///etc/passwd').ok, false);
  assert.equal(isSafeOutboundWebhookUrl('https://user:pass@n8n.example.com/hook').ok, false);
});

test('CSV export/import escapes formula injection and parses valid rows', () => {
  assert.equal(csvEscapeCell('=CMD()'), "'=CMD()");
  const csv = leadsToCsv([
    {
      fullName: 'Riya Sharma',
      email: 'riya@example.com',
      companyName: 'Acme, Inc.',
      priority: 'high',
      status: 'qualified',
      tags: ['n8n', 'urgent'],
      notes: 'Needs WhatsApp bot',
    },
  ]);
  const parsed = parseLeadsCsv(csv);
  assert.equal(parsed.errors.length, 0);
  assert.equal(parsed.rows.length, 1);
  assert.equal(parsed.rows[0].companyName, 'Acme, Inc.');
  assert.deepEqual(parsed.rows[0].tags, ['n8n', 'urgent']);
  assert.equal(parsed.rows[0].status, 'qualified');
});

test('maskSecretValue and buildIntegrationStatusSnapshot never leak raw secrets', () => {
  assert.equal(maskSecretValue(''), '');
  assert.equal(maskSecretValue('sk_123456789xyz'), 'sk_••••xyz');
  const snap = buildIntegrationStatusSnapshot({});
  assert.ok(snap.every((s) => s.status === 'pending_config'));
  const snapWithGemini = buildIntegrationStatusSnapshot({ GEMINI_API_KEY: 'abc123456789' });
  const gemini = snapWithGemini.find((s) => s.key === 'gemini_ai');
  assert.equal(gemini?.status, 'connected');
  assert.equal(JSON.stringify(snapWithGemini).includes('abc123456789'), false);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildN8nLeadPipelineBlueprint,
  computeLeadTemperature,
  dedupeLeadBatch,
  normalizeLeadPayload,
  parseStructuredAiQualification,
  routeByLeadTemperature,
  scoreLeadIntake,
  validateLeadPipelineFields,
} from './leadScoring.ts';

test('computeLeadTemperature classifies hot, warm, and cold thresholds accurately', () => {
  assert.equal(computeLeadTemperature(92), 'hot');
  assert.equal(computeLeadTemperature(75), 'hot');
  assert.equal(computeLeadTemperature(74), 'warm');
  assert.equal(computeLeadTemperature(45), 'warm');
  assert.equal(computeLeadTemperature(44), 'cold');
  assert.equal(computeLeadTemperature(0), 'cold');
});

test('normalizeLeadPayload maps portfolio aliases and builds dedupe key', () => {
  const normalized = normalizeLeadPayload({
    name: '  Riya   Sharma  ',
    email: '  RIYA@Example.COM ',
    phone: '+91 98765 43210',
    company: 'Acme Ops',
    subject: 'n8n Lead Automation',
    budget: '₹1L - ₹2L',
    message: 'Need a CRM webhook pipeline urgently.',
    tags: 'n8n, hot, n8n',
  });

  assert.equal(normalized.fullName, 'Riya Sharma');
  assert.equal(normalized.email, 'riya@example.com');
  assert.equal(normalized.companyName, 'Acme Ops');
  assert.equal(normalized.requiredService, 'n8n Lead Automation');
  assert.equal(normalized.budgetRange, '₹1L - ₹2L');
  assert.equal(normalized.dedupeKey, 'riya@example.com');
  assert.deepEqual(normalized.tags, ['n8n', 'hot']);
});

test('validateLeadPipelineFields catches invalid email and missing name/service', () => {
  const bad = normalizeLeadPayload({ name: 'A', email: 'not-an-email', phone: '123', message: 'short' });
  const result = validateLeadPipelineFields(bad);
  assert.equal(result.ok, false);
  if (!result.ok) {
    assert.ok(result.errors.length >= 3);
  }

  const good = normalizeLeadPayload({
    name: 'Kabir Mehta',
    email: 'kabir@company.io',
    phone: '+91 98111 22233',
    subject: 'AI Agent Development',
    message: 'Looking to automate inbound lead qualification this week.',
  });
  assert.equal(validateLeadPipelineFields(good).ok, true);
});

test('dedupeLeadBatch removes duplicate normalized keys in a batch', () => {
  const items = [
    normalizeLeadPayload({ name: 'One', email: 'a@b.com', subject: 'CRM' }),
    normalizeLeadPayload({ name: 'Dup', email: 'A@B.COM', subject: 'CRM' }),
    normalizeLeadPayload({ name: 'Two', email: 'c@d.com', subject: 'CRM' }),
  ];
  const deduped = dedupeLeadBatch(items);
  assert.equal(deduped.unique.length, 2);
  assert.equal(deduped.removedCount, 1);
});

test('scoreLeadIntake scores urgent high-budget inquiries as hot and respects Gemini override', () => {
  const hot = scoreLeadIntake({
    fullName: 'Vikram',
    email: 'vikram@enterprise.com',
    phone: '+91 98200 12345',
    companyName: 'Enterprise Labs',
    budgetRange: '₹2L retainer',
    requiredService: 'n8n AI Agent Automation',
    projectDescription: 'Urgent launch this week: connect WhatsApp webhook, PostgreSQL CRM, and Gemini qualification pipeline.',
  });
  assert.equal(hot.temperature, 'hot');
  assert.ok(hot.impactScore >= 75);
  assert.equal(hot.estimatedPriority, 'urgent');
  assert.equal(hot.scoringSource, 'rule_based');

  const override = scoreLeadIntake({
    fullName: 'Cold Test',
    email: 'cold@test.com',
    aiImpactScore: 30,
  });
  assert.equal(override.temperature, 'cold');
  assert.equal(override.impactScore, 30);
});

test('parseStructuredAiQualification parses fenced JSON and rejects invalid payloads', () => {
  const valid = parseStructuredAiQualification(
    '```json\n{"summary":"Strong fit","category":"n8n","requestedServices":["n8n"],"estimatedPriority":"high","suggestedNextAction":"Schedule call","impactScore":82,"ready":true}\n```'
  );
  assert.equal(valid.ok, true);
  if (valid.ok) {
    assert.equal(valid.data.temperature, 'hot');
    assert.equal(valid.data.impactScore, 82);
    assert.equal(valid.data.scoringSource, 'gemini_ai');
  }

  const invalidJson = parseStructuredAiQualification('not json at all');
  assert.equal(invalidJson.ok, false);

  const missingField = parseStructuredAiQualification('{"impactScore": 50}');
  assert.equal(missingField.ok, false);
});

test('routeByLeadTemperature maps follow-up cadence cleanly', () => {
  assert.equal(routeByLeadTemperature('hot').shouldCreateFollowUpTask, true);
  assert.equal(routeByLeadTemperature('hot').followUpHours, 4);
  assert.equal(routeByLeadTemperature('warm').shouldCreateFollowUpTask, true);
  assert.equal(routeByLeadTemperature('warm').followUpHours, 24);
  assert.equal(routeByLeadTemperature('cold').shouldCreateFollowUpTask, false);
});

test('buildN8nLeadPipelineBlueprint exposes all 16 numbered pipeline steps', () => {
  const bp = buildN8nLeadPipelineBlueprint('https://example.com');
  assert.equal(bp.meta.crmEndpoint, 'https://example.com/api/v1/webhooks/lead-pipeline');
  assert.ok(bp.nodes.some((n) => n.name.startsWith('01.')));
  assert.ok(bp.nodes.some((n) => n.name.startsWith('16.')));
});

import assert from 'node:assert/strict';
import test from 'node:test';
import {
  computeRetryBackoffMs,
  evaluateCondition,
  resolveTemplateString,
  validateAndSortWorkflowGraph,
} from './automationEngine.ts';
import { AUTOMATION_CATEGORIES, INTEGRATIONS_CATALOG, PORTFOLIO_LEAD_CAPTURE_WORKFLOW } from './integrationsCatalog.ts';

test('validateAndSortWorkflowGraph orders Portfolio Lead Capture DAG validly', () => {
  const result = validateAndSortWorkflowGraph(
    PORTFOLIO_LEAD_CAPTURE_WORKFLOW.nodes,
    PORTFOLIO_LEAD_CAPTURE_WORKFLOW.connections
  );
  assert.equal(result.valid, true);
  assert.equal(result.errors.length, 0);
  assert.equal(result.executionOrder[0], 'trigger_lead');
  assert.equal(result.executionOrder[result.executionOrder.length - 1], 'notify_admin');
});

test('validateAndSortWorkflowGraph detects cycles and missing endpoints', () => {
  const cyclic = validateAndSortWorkflowGraph(
    [
      { nodeKey: 'a', nodeType: 'event_trigger' },
      { nodeKey: 'b', nodeType: 'edit_fields' },
    ],
    [
      { sourceNodeKey: 'a', targetNodeKey: 'b' },
      { sourceNodeKey: 'b', targetNodeKey: 'a' },
    ]
  );
  assert.equal(cyclic.valid, false);
  assert.ok(cyclic.errors.some((e) => /cycle/i.test(e)));

  const missing = validateAndSortWorkflowGraph(
    [{ nodeKey: 'a', nodeType: 'event_trigger' }],
    [{ sourceNodeKey: 'a', targetNodeKey: 'nonexistent' }]
  );
  assert.equal(missing.valid, false);
  assert.ok(missing.errors.some((e) => /missing target/i.test(e)));
});

test('resolveTemplateString resolves nested paths safely', () => {
  const out = resolveTemplateString('Hi {{trigger.fullName}} — {{temperature}} ({{missing.key}})', {
    trigger: { fullName: 'Aarav Patel' },
    temperature: 'hot',
  });
  assert.equal(out, 'Hi Aarav Patel — hot ()');
});

test('evaluateCondition handles comparisons accurately', () => {
  assert.equal(evaluateCondition('Hot', 'equals', 'hot'), true);
  assert.equal(evaluateCondition(82, 'gte', 75), true);
  assert.equal(evaluateCondition('AI automation build', 'contains', 'automation'), true);
  assert.equal(evaluateCondition('', 'not_empty', ''), false);
});

test('computeRetryBackoffMs grows exponentially and caps safely', () => {
  assert.ok(computeRetryBackoffMs(1) < computeRetryBackoffMs(2));
  assert.ok(computeRetryBackoffMs(2) < computeRetryBackoffMs(3));
  assert.ok(computeRetryBackoffMs(20) <= 5 * 60_000);
});

test('Integrations catalog has zero duplicates (Google Drive appears exactly once)', () => {
  const ids = INTEGRATIONS_CATALOG.map((i) => i.id);
  assert.equal(new Set(ids).size, ids.length);
  const driveEntries = INTEGRATIONS_CATALOG.filter((i) => i.name === 'Google Drive');
  assert.equal(driveEntries.length, 1);
  assert.ok(driveEntries[0].secondaryCategories?.includes('cloud_storage'));
  const keep = INTEGRATIONS_CATALOG.find((i) => i.id === 'google_keep');
  assert.equal(keep?.isOfficiallySupported, false);
});

test('Automation engine exposes exactly the 5 final categories', () => {
  assert.equal(AUTOMATION_CATEGORIES.length, 5);
  const ids = AUTOMATION_CATEGORIES.map((c) => c.id);
  assert.deepEqual(ids, [
    'lead_generation',
    'client_management',
    'portfolio_content',
    'communication',
    'ai_portfolio',
  ]);
});

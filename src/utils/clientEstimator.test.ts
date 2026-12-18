import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateClientEstimate,
  formatCurrencyAmount,
} from './clientEstimator';

test('calculates baseline WhatsApp & Voice AI Agent estimate in INR accurately', () => {
  const result = calculateClientEstimate({
    trackId: 'whatsapp_voice_agent',
    addonIds: [],
    currency: 'INR',
    weeklyManualHours: 15,
    rushDelivery: false,
  });

  assert.equal(result.baseCost, 25000);
  assert.equal(result.addonsCost, 0);
  assert.equal(result.rushFee, 0);
  assert.equal(result.totalCost, 25000);
  assert.equal(result.formattedTotal, '₹25,000');
  assert.equal(result.timelineLabel, '7–12 days');
  assert.equal(result.milestones.reduce((s, m) => s + m.amount, 0), result.totalCost);
});

test('adds selected modules, deduplicates IDs, and applies 25% priority rush fee', () => {
  const result = calculateClientEstimate({
    trackId: 'workflow_automation',
    addonIds: ['crm_sheets_sync', 'crm_sheets_sync', 'bilingual_hindi_english'],
    currency: 'USD',
    weeklyManualHours: 20,
    rushDelivery: true,
  });

  // Base 200 + CRM 80 + Bilingual 65 = 345; 25% rush = 86; total = 431
  assert.equal(result.selectedAddons.length, 2);
  assert.equal(result.baseCost, 200);
  assert.equal(result.addonsCost, 145);
  assert.equal(result.rushFee, 86);
  assert.equal(result.totalCost, 431);
  assert.equal(result.formattedTotal, '$431');
  assert.ok(result.timelineMaxDays < 11); // compressed from 8 + 3 = 11 days
  assert.equal(result.milestones.reduce((s, m) => s + m.amount, 0), 431);
});

test('clamps extreme manual hours and formats brief summary cleanly', () => {
  const result = calculateClientEstimate({
    trackId: 'custom_ai_web_app',
    addonIds: ['knowledge_rag'],
    currency: 'INR',
    weeklyManualHours: 500,
    rushDelivery: false,
  });

  assert.ok(result.monthlyHoursSaved <= Math.round(80 * 4.3));
  assert.ok(result.paybackWeeks >= 1);
  assert.match(result.briefSummary, /Track: Focused AI Web App \/ MVP/);
  assert.match(result.briefSummary, /Custom Knowledge Base/);
});

test('formatCurrencyAmount handles INR lakh separators and USD formatting', () => {
  assert.equal(formatCurrencyAmount(125000, 'INR'), '₹1,25,000');
  assert.equal(formatCurrencyAmount(1250, 'USD'), '$1,250');
});

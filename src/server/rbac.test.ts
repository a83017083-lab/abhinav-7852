import test from 'node:test';
import assert from 'node:assert/strict';
import {
  canAccessModule,
  canApproveAiProposal,
  canPerformAiAction,
  getAllowedModules,
  normalizeCrmRole,
} from './rbac.ts';

test('normalizeCrmRole fails closed (returns null) for invalid or missing roles', () => {
  assert.equal(normalizeCrmRole('finance'), 'finance');
  assert.equal(normalizeCrmRole('team_member'), 'team_member');
  assert.equal(normalizeCrmRole('account_manager'), 'account_manager');
  assert.equal(normalizeCrmRole('owner'), 'owner');
  assert.equal(normalizeCrmRole(undefined), null);
  assert.equal(normalizeCrmRole('super_invalid'), null);
});

test('owner has access to every module including settings and team', () => {
  for (const mod of ['overview', 'invoices', 'team', 'settings', 'activity-logs', 'ai-os', 'campaigns', 'client-requests']) {
    assert.equal(canAccessModule('owner', mod), true);
  }
  assert.equal(getAllowedModules('owner').length >= 20, true);
});

test('team_member is blocked from invoices, settings, and team admin', () => {
  assert.equal(canAccessModule('team_member', 'tasks'), true);
  assert.equal(canAccessModule('team_member', 'projects'), true);
  assert.equal(canAccessModule('team_member', 'client-requests'), true);
  assert.equal(canAccessModule('team_member', 'campaigns'), true);
  assert.equal(canAccessModule('team_member', 'invoices'), false);
  assert.equal(canAccessModule('team_member', 'settings'), false);
  assert.equal(canAccessModule('team_member', 'team'), false);
  assert.equal(canAccessModule('team_member', 'leads'), false);
});

test('finance role sees finance modules and reports but not campaigns or settings', () => {
  assert.equal(canAccessModule('finance', 'invoices'), true);
  assert.equal(canAccessModule('finance', 'proposals'), true);
  assert.equal(canAccessModule('finance', 'reports'), true);
  assert.equal(canAccessModule('finance', 'campaigns'), false);
  assert.equal(canAccessModule('finance', 'settings'), false);
  assert.equal(canAccessModule('finance', 'leads'), false);
});

test('AI action proposals and approval authority follow role boundaries', () => {
  assert.equal(canPerformAiAction('team_member', 'create_invoice_draft'), false);
  assert.equal(canPerformAiAction('finance', 'create_invoice_draft'), true);
  assert.equal(canApproveAiProposal('team_member', 'create_invoice_draft'), false);
  assert.equal(canApproveAiProposal('finance', 'create_invoice_draft'), false);
  assert.equal(canApproveAiProposal('owner', 'create_invoice_draft'), true);
  assert.equal(canApproveAiProposal('account_manager', 'create_task'), true);
});

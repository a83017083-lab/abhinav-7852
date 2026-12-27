import assert from 'node:assert/strict';
import test from 'node:test';
import {
  GOOGLE_WORKSPACE_IDS,
  isGoogleWorkspaceIntegration,
  matchAuthorizedGoogleTools,
  parseGrantedScopes,
  validateGoogleTokenInfo,
} from './googleWorkspaceHelper.ts';

test('parseGrantedScopes deduplicates and trims space/comma strings', () => {
  const scopes = parseGrantedScopes(
    'https://www.googleapis.com/auth/gmail.readonly, https://www.googleapis.com/auth/drive.file  https://www.googleapis.com/auth/gmail.readonly'
  );
  assert.deepEqual(scopes, [
    'https://www.googleapis.com/auth/gmail.readonly',
    'https://www.googleapis.com/auth/drive.file',
  ]);
});

test('isGoogleWorkspaceIntegration recognizes all 6 Google tools only', () => {
  for (const id of GOOGLE_WORKSPACE_IDS) {
    assert.equal(isGoogleWorkspaceIntegration(id), true);
  }
  assert.equal(isGoogleWorkspaceIntegration('google_keep'), false);
  assert.equal(isGoogleWorkspaceIntegration('github'), false);
});

test('matchAuthorizedGoogleTools separates genuinely authorized tools from missing', () => {
  const res = matchAuthorizedGoogleTools([
    'https://www.googleapis.com/auth/gmail.readonly',
    'https://www.googleapis.com/auth/calendar.events',
  ]);
  assert.deepEqual(res.authorized, ['gmail', 'google_calendar']);
  assert.deepEqual(res.missing, ['google_drive', 'google_contacts', 'google_sheets', 'google_docs']);
});

test('matchAuthorizedGoogleTools respects requested subset', () => {
  const res = matchAuthorizedGoogleTools(
    ['https://www.googleapis.com/auth/drive.file'],
    ['gmail', 'google_drive']
  );
  assert.deepEqual(res.authorized, ['google_drive']);
  assert.deepEqual(res.missing, ['gmail']);
});

test('validateGoogleTokenInfo rejects expired, errored, unverified, or wrong-audience payloads', () => {
  assert.equal(validateGoogleTokenInfo({ error: 'invalid_token' }).ok, false);
  assert.equal(validateGoogleTokenInfo({ expires_in: '0', email: 'a@b.com', email_verified: true }).ok, false);
  assert.equal(validateGoogleTokenInfo({ expires_in: '3600', email: 'a@b.com', email_verified: 'false' }).ok, false);
  assert.equal(validateGoogleTokenInfo({ expires_in: '3600', email: 'a@b.com' }).ok, false);
  assert.equal(
    validateGoogleTokenInfo(
      { expires_in: '3600', email: 'a@b.com', email_verified: true, aud: 'other-client' },
      'expected-client'
    ).ok,
    false
  );

  const ok = validateGoogleTokenInfo(
    {
      expires_in: '3599',
      email: 'Owner@Example.com',
      email_verified: 'true',
      aud: 'expected-client',
      scope: 'https://www.googleapis.com/auth/gmail.send https://www.googleapis.com/auth/documents',
    },
    'expected-client'
  );
  assert.equal(ok.ok, true);
  if (ok.ok) {
    assert.equal(ok.email, 'owner@example.com');
    assert.equal(ok.expiresIn, 3599);
    assert.equal(ok.grantedScopes.length, 2);
  }

  const parent = matchAuthorizedGoogleTools(['https://www.googleapis.com/auth/drive']);
  assert.ok(parent.authorized.includes('google_drive'));
  assert.ok(parent.authorized.includes('google_sheets'));
});

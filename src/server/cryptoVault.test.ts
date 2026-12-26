import assert from 'node:assert/strict';
import test from 'node:test';
import {
  consumeOAuthPendingState,
  createOAuthPendingState,
  decryptSecretObject,
  encryptSecretObject,
  redactSecrets,
  stripSecretsFromWorkflow,
} from './cryptoVault.ts';

test('encryptSecretObject / decryptSecretObject round-trip and tamper protection', () => {
  const key = 'test-master-secret-key-for-unit-tests';
  const payload = { apiKey: 'sk-test-1234567890abcdef', label: 'Primary Key' };
  const blob = encryptSecretObject(payload, key);

  assert.notEqual(blob.ciphertext, JSON.stringify(payload));
  assert.ok(blob.maskedPreview.includes('••••'));
  assert.ok(!blob.maskedPreview.includes('1234567890'));

  const decrypted = decryptSecretObject(blob, key);
  assert.deepEqual(decrypted, payload);

  // Tamper authTag -> must throw
  assert.throws(() =>
    decryptSecretObject({ ...blob, authTag: Buffer.alloc(16, 1).toString('base64') }, key)
  );
  // Wrong key -> must throw
  assert.throws(() => decryptSecretObject(blob, 'different-key'));
});

test('redactSecrets masks nested sensitive keys and inline bearer tokens', () => {
  const dirty = {
    name: 'Lead Webhook',
    headers: {
      Authorization: 'Bearer super_secret_token_999999',
      'X-Custom': 'ok',
    },
    apiKey: 'sk-abcdef1234567890xyz',
    nested: {
      client_secret: 'shhh-secret',
      token: 'tok-123',
      normal: 'visible',
      inline: 'Used key ghp_1234567890abcdefghij in header',
    },
  };
  const clean = redactSecrets(dirty);
  assert.equal(clean.name, 'Lead Webhook');
  assert.equal(clean.headers.Authorization, '[REDACTED]');
  assert.equal(clean.headers['X-Custom'], 'ok');
  assert.equal(clean.apiKey, '[REDACTED]');
  assert.equal(clean.nested.client_secret, '[REDACTED]');
  assert.equal(clean.nested.token, '[REDACTED]');
  assert.equal(clean.nested.normal, 'visible');
  assert.ok(!clean.nested.inline.includes('ghp_1234567890abcdefghij'));
});

test('stripSecretsFromWorkflow removes account bindings and sensitive headers', () => {
  const wf = {
    name: 'Demo Workflow',
    nodes: [
      {
        nodeKey: 'http_1',
        connectedAccountId: '11111111-1111-1111-1111-111111111111',
        config: {
          url: 'https://example.com/hook',
          credentialId: 'cred-123',
          headers: {
            Authorization: 'Bearer secret-abc-123',
            'Content-Type': 'application/json',
          },
        },
      },
    ],
  };
  const stripped = stripSecretsFromWorkflow(wf);
  const node = stripped.nodes[0] as { connectedAccountId: unknown; config: Record<string, unknown> };
  assert.equal(node.connectedAccountId, null);
  assert.equal(node.config.credentialId, undefined);
  assert.equal((node.config.headers as Record<string, string>).Authorization, '[REDACTED]');
  assert.equal((node.config.headers as Record<string, string>)['Content-Type'], 'application/json');
});

test('OAuth pending state enforces single-use and cookie nonce matching', () => {
  const { state, nonce } = createOAuthPendingState('github', 'Work GitHub');
  // Wrong nonce fails AND consumes state (anti-replay)
  const bad = consumeOAuthPendingState(state, 'wrong-nonce');
  assert.equal(bad.ok, false);
  const reuse = consumeOAuthPendingState(state, nonce);
  assert.equal(reuse.ok, false);

  const pair2 = createOAuthPendingState('notion', 'Agency Notion');
  const ok = consumeOAuthPendingState(pair2.state, pair2.nonce);
  assert.equal(ok.ok, true);
  if (ok.ok) {
    assert.equal(ok.provider, 'notion');
    assert.equal(ok.accountName, 'Agency Notion');
  }
  const second = consumeOAuthPendingState(pair2.state, pair2.nonce);
  assert.equal(second.ok, false);
});

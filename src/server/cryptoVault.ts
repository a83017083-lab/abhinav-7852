import crypto from 'node:crypto';

const ALGORITHM = 'aes-256-gcm';
const IV_LENGTH = 12;

export interface EncryptedBlob {
  ciphertext: string;
  iv: string;
  authTag: string;
  keyVersion: number;
  maskedPreview: string;
}

const SECRET_KEY_PATTERN =
  /(secret|token|password|passwd|api[_-]?key|apikey|authorization|private[_-]?key|client[_-]?secret|access[_-]?token|refresh[_-]?token|webhook[_-]?secret|bearer|ciphertext|auth[_-]?tag|cookie)/i;

const globalVaultState = globalThis as typeof globalThis & {
  __vectoraEphemeralVaultKey?: Buffer;
  __vectoraOAuthPendingStates?: Map<
    string,
    {
      nonceHash: string;
      provider: string;
      accountName: string;
      expiresAt: number;
    }
  >;
};

export function deriveVaultKey(envKeyRaw?: string): Buffer {
  const raw =
    envKeyRaw?.trim() ||
    process.env.INTEGRATION_VAULT_KEY?.trim() ||
    process.env.AUTOMATION_CREDENTIALS_KEY?.trim() ||
    process.env.ADMIN_SESSION_SECRET?.trim() ||
    '';

  if (raw) {
    return crypto.createHash('sha256').update(`vectora-vault-v1:${raw}`, 'utf8').digest();
  }

  if (!globalVaultState.__vectoraEphemeralVaultKey) {
    globalVaultState.__vectoraEphemeralVaultKey = crypto.randomBytes(32);
    if (process.env.NODE_ENV === 'production') {
      console.warn(
        '[CryptoVault] WARNING: INTEGRATION_VAULT_KEY / ADMIN_SESSION_SECRET not set. Using ephemeral in-memory key; encrypted records will not survive restarts.'
      );
    }
  }
  return globalVaultState.__vectoraEphemeralVaultKey;
}

export function maskSecretPreview(secret: string): string {
  const trimmed = (secret || '').trim();
  if (!trimmed) return '';
  if (trimmed.length <= 8) return '••••••••';
  return `${trimmed.slice(0, 4)}••••${trimmed.slice(-4)}`;
}

export function encryptSecretObject(
  payload: Record<string, unknown>,
  overrideKey?: string
): EncryptedBlob {
  const key = deriveVaultKey(overrideKey);
  const iv = crypto.randomBytes(IV_LENGTH);
  const cipher = crypto.createCipheriv(ALGORITHM, key, iv);
  const plaintext = JSON.stringify(payload);
  const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const authTag = cipher.getAuthTag();

  const previewCandidate =
    String(
      payload.apiKey ||
        payload.accessToken ||
        payload.botToken ||
        payload.secretKey ||
        payload.signingSecret ||
        ''
    ) || Object.values(payload).find((v) => typeof v === 'string' && v.trim().length > 0)?.toString() || '';

  return {
    ciphertext: encrypted.toString('base64'),
    iv: iv.toString('base64'),
    authTag: authTag.toString('base64'),
    keyVersion: 1,
    maskedPreview: maskSecretPreview(previewCandidate),
  };
}

export function decryptSecretObject(
  blob: { ciphertext: string; iv: string; authTag: string },
  overrideKey?: string
): Record<string, unknown> {
  if (!blob.ciphertext || !blob.iv || !blob.authTag) {
    throw new Error('Encrypted credential blob is incomplete.');
  }
  const key = deriveVaultKey(overrideKey);
  const iv = Buffer.from(blob.iv, 'base64');
  const authTag = Buffer.from(blob.authTag, 'base64');
  const ciphertext = Buffer.from(blob.ciphertext, 'base64');

  const decipher = crypto.createDecipheriv(ALGORITHM, key, iv);
  decipher.setAuthTag(authTag);
  const decrypted = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
  const parsed = JSON.parse(decrypted.toString('utf8'));
  return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
    ? (parsed as Record<string, unknown>)
    : {};
}

export function redactSecrets<T>(value: T, depth = 0): T {
  if (depth > 8 || value === null || value === undefined) return value;
  if (typeof value === 'string') {
    // Redact inline Bearer / common token patterns
    return value
      .replace(/(Bearer\s+)[A-Za-z0-9._~+/=-]{8,}/gi, '$1[REDACTED]')
      .replace(/\b(sk-[A-Za-z0-9_-]{12,}|ghp_[A-Za-z0-9]{16,}|xox[baprs]-[A-Za-z0-9-]{10,}|mcp_live_[A-Za-z0-9_-]{8,}|ak_live_[A-Za-z0-9_-]{8,})\b/g, '[REDACTED]') as unknown as T;
  }
  if (Array.isArray(value)) {
    return value.map((item) => redactSecrets(item, depth + 1)) as unknown as T;
  }
  if (typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (SECRET_KEY_PATTERN.test(k) && v !== '' && v !== null && v !== undefined) {
        out[k] = '[REDACTED]';
      } else {
        out[k] = redactSecrets(v, depth + 1);
      }
    }
    return out as T;
  }
  return value;
}

export function stripSecretsFromWorkflow<T extends Record<string, unknown>>(workflowExport: T): T {
  const cleaned = redactSecrets(JSON.parse(JSON.stringify(workflowExport)) as Record<string, unknown>);
  if (Array.isArray(cleaned.nodes)) {
    cleaned.nodes = cleaned.nodes.map((node) => {
      if (!node || typeof node !== 'object') return node;
      const n = { ...(node as Record<string, unknown>) };
      // Never export account-specific IDs or secret headers
      if (n.connectedAccountId) {
        n.connectedAccountId = null;
      }
      if (n.config && typeof n.config === 'object') {
        const cfg = { ...(n.config as Record<string, unknown>) };
        delete cfg.credentialId;
        delete cfg.rawSecret;
        if (cfg.headers && typeof cfg.headers === 'object') {
          const safeHeaders: Record<string, string> = {};
          for (const [hk, hv] of Object.entries(cfg.headers as Record<string, unknown>)) {
            safeHeaders[hk] = SECRET_KEY_PATTERN.test(hk) ? '[REDACTED]' : String(hv ?? '');
          }
          cfg.headers = safeHeaders;
        }
        n.config = cfg;
      }
      return n;
    });
  }
  return cleaned as T;
}

// ==========================================
// OAuth 2.0 State & Redirect Helpers (3P)
// ==========================================

const OAUTH_STATE_TTL_MS = 10 * 60 * 1000;
const OAUTH_MAX_STATES = 500;
export const OAUTH_STATE_COOKIE_NAME = 'oauth_state_nonce';

const pendingStates = (globalVaultState.__vectoraOAuthPendingStates ??= new Map());

function sha256Hex(value: string): string {
  return crypto.createHash('sha256').update(value, 'utf8').digest('hex');
}

export function getAppBaseUrl(): string {
  const raw = process.env['APP_URL'] || 'http://localhost:3000';
  return raw.replace(/\/+$/, '');
}

export function getOAuthRedirectUri(callbackPath = '/auth/callback'): string {
  return `${getAppBaseUrl()}${callbackPath}`;
}

export function createOAuthPendingState(provider: string, accountName = ''): {
  state: string;
  nonce: string;
} {
  const now = Date.now();
  for (const [key, entry] of pendingStates.entries()) {
    if (entry.expiresAt <= now) pendingStates.delete(key);
  }
  while (pendingStates.size >= OAUTH_MAX_STATES) {
    const oldest = pendingStates.keys().next().value;
    if (!oldest) break;
    pendingStates.delete(oldest);
  }
  const state = crypto.randomBytes(32).toString('hex');
  const nonce = crypto.randomBytes(32).toString('hex');
  pendingStates.set(state, {
    nonceHash: sha256Hex(nonce),
    provider,
    accountName: accountName.slice(0, 120),
    expiresAt: now + OAUTH_STATE_TTL_MS,
  });
  return { state, nonce };
}

export function consumeOAuthPendingState(
  incomingState: string | undefined,
  cookieNonce: string | undefined
): { ok: true; provider: string; accountName: string } | { ok: false; error: string } {
  if (!incomingState || !cookieNonce) {
    return { ok: false, error: 'Missing OAuth state or verification cookie.' };
  }
  const entry = pendingStates.get(incomingState);
  if (!entry) {
    return { ok: false, error: 'Unknown or already-used OAuth state.' };
  }
  pendingStates.delete(incomingState);
  if (entry.expiresAt <= Date.now()) {
    return { ok: false, error: 'OAuth authorization session expired.' };
  }
  const expectedBuf = Buffer.from(entry.nonceHash, 'utf8');
  const actualBuf = Buffer.from(sha256Hex(cookieNonce), 'utf8');
  const valid =
    expectedBuf.length === actualBuf.length && crypto.timingSafeEqual(expectedBuf, actualBuf);
  if (!valid) {
    return { ok: false, error: 'OAuth state cookie mismatch.' };
  }
  return { ok: true, provider: entry.provider, accountName: entry.accountName };
}

export function renderOAuthCallbackHtml(success: boolean, detail?: string): string {
  const payload = success
    ? { type: 'OAUTH_AUTH_SUCCESS', detail: detail || 'Account connected.' }
    : { type: 'OAUTH_AUTH_ERROR', error: detail || 'Authorization failed.' };
  const safeJson = JSON.stringify(payload).replace(/</g, '\\u003c');
  const text = success
    ? 'Account connected successfully. This window will close automatically.'
    : 'Authorization did not complete. You can close this window and try again.';

  return `<!doctype html>
<html lang="en">
  <head><meta charset="utf-8" /><title>OAuth Callback</title></head>
  <body style="font-family:system-ui,sans-serif;padding:24px;text-align:center;">
    <script>
      (function () {
        var msg = ${safeJson};
        if (window.opener) {
          window.opener.postMessage(msg, window.location.origin);
          window.close();
        } else {
          window.location.href = '/admin-console/';
        }
      })();
    </script>
    <p>${text}</p>
  </body>
</html>`;
}

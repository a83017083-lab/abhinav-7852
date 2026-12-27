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
  /(secret|token|password|passwd|passphrase|api[_-]?key|apikey|authorization|private[_-]?key|client[_-]?secret|access[_-]?token|refresh[_-]?token|webhook[_-]?secret|webhook[_-]?url|bearer|ciphertext|auth[_-]?tag|cookie|otp|totp|recovery|credential|hmac|signature|jwt|dsn|connection[_-]?string|encryption[_-]?key)/i;

const globalVaultState = globalThis as typeof globalThis & {
  __vectoraEphemeralVaultKey?: Buffer;
  __vectoraVaultWarned?: boolean;
  __vectoraOAuthPendingStates?: Map<
    string,
    {
      nonceHash: string;
      provider: string;
      accountName: string;
      initiatedBy?: string;
      expiresAt: number;
    }
  >;
};

export function deriveVaultKey(envKeyRaw?: string, keyVersion = 1): Buffer {
  // Support versioned rotation via INTEGRATION_VAULT_KEY_V2, etc.
  const versionedEnv =
    keyVersion > 1 ? process.env[`INTEGRATION_VAULT_KEY_V${keyVersion}`]?.trim() : '';

  const raw =
    envKeyRaw?.trim() ||
    versionedEnv ||
    process.env.INTEGRATION_VAULT_KEY?.trim() ||
    process.env.AUTOMATION_CREDENTIALS_KEY?.trim() ||
    '';

  if (raw) {
    return crypto
      .hkdfSync('sha256', Buffer.from(raw, 'utf8'), Buffer.from('titan-os-vault-salt-v1'), Buffer.from(`key-v${keyVersion}`), 32)
      .slice(0, 32) as unknown as Buffer;
  }

  // Never reuse ADMIN_SESSION_SECRET for credential encryption in production!
  if (process.env.NODE_ENV === 'production') {
    throw new Error(
      'CRITICAL: INTEGRATION_VAULT_KEY or AUTOMATION_CREDENTIALS_KEY must be set in production. Refusing to use ephemeral or shared session key.'
    );
  }

  // Dev/test fallback so local dev works cleanly without exposing production secrets
  if (!globalVaultState.__vectoraEphemeralVaultKey) {
    globalVaultState.__vectoraEphemeralVaultKey = crypto.randomBytes(32);
    if (!globalVaultState.__vectoraVaultWarned) {
      globalVaultState.__vectoraVaultWarned = true;
      console.warn(
        '[CryptoVault] Dev mode: INTEGRATION_VAULT_KEY not set; using ephemeral in-memory key for this process.'
      );
    }
  }
  return globalVaultState.__vectoraEphemeralVaultKey;
}

function getKeyBuffer(envKeyRaw?: string, keyVersion = 1): Buffer {
  return Buffer.from(deriveVaultKey(envKeyRaw, keyVersion));
}

export function getActiveVaultKeyVersion(): number {
  const v = Number.parseInt(process.env.INTEGRATION_VAULT_KEY_VERSION || '1', 10);
  return Number.isInteger(v) && v >= 1 ? v : 1;
}

export function maskSecretPreview(secret: string): string {
  const trimmed = (secret || '').trim();
  if (!trimmed) return '';
  if (trimmed.length <= 10) return '••••••••••';
  return `${trimmed.slice(0, 3)}••••${trimmed.slice(-3)}`;
}

export function encryptSecretObject(
  payload: Record<string, unknown>,
  overrideKey?: string
): EncryptedBlob {
  const keyVersion = overrideKey ? 1 : getActiveVaultKeyVersion();
  const key = getKeyBuffer(overrideKey, keyVersion);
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
    ) ||
    Object.values(payload).find((v) => typeof v === 'string' && v.trim().length > 0)?.toString() ||
    '';

  return {
    ciphertext: encrypted.toString('base64'),
    iv: iv.toString('base64'),
    authTag: authTag.toString('base64'),
    keyVersion,
    maskedPreview: maskSecretPreview(previewCandidate),
  };
}

export function decryptSecretObject(
  blob: { ciphertext: string; iv: string; authTag: string; keyVersion?: number },
  overrideKey?: string
): Record<string, unknown> {
  if (!blob.ciphertext || !blob.iv || !blob.authTag) {
    throw new Error('Encrypted credential blob is incomplete.');
  }
  const keyVersion = blob.keyVersion && blob.keyVersion >= 1 ? blob.keyVersion : 1;
  const key = getKeyBuffer(overrideKey, keyVersion);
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
  if (depth > 16) return '[MAX_DEPTH_REDACTED]' as unknown as T;
  if (value === null || value === undefined) return value;
  if (typeof value === 'string') {
    return value
      .replace(/(Bearer\s+)[A-Za-z0-9._~+/=-]{8,}/gi, '$1[REDACTED]')
      .replace(/(Basic\s+)[A-Za-z0-9+/=]{8,}/gi, '$1[REDACTED]')
      .replace(
        /\b(sk-[A-Za-z0-9_-]{12,}|sk_live_[A-Za-z0-9_-]{8,}|pk_live_[A-Za-z0-9_-]{8,}|ghp_[A-Za-z0-9]{16,}|github_pat_[A-Za-z0-9_]{20,}|glpat-[A-Za-z0-9_-]{16,}|ntn_[A-Za-z0-9]{16,}|lin_api_[A-Za-z0-9]{16,}|figd_[A-Za-z0-9_-]{16,}|whsec_[A-Za-z0-9_-]{12,}|rzp_live_[A-Za-z0-9]{10,}|AIza[0-9A-Za-z_-]{30,}|AKIA[0-9A-Z]{16}|EAAG[A-Za-z0-9]{20,}|xox[baprs]-[A-Za-z0-9-]{10,}|mcp_live_[A-Za-z0-9_-]{8,}|ak_live_[A-Za-z0-9_-]{8,}|eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,})\b/g,
        '[REDACTED]'
      ) as unknown as T;
  }
  if (Array.isArray(value)) {
    return value.map((item) => redactSecrets(item, depth + 1)) as unknown as T;
  }
  if (typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (k === '__proto__' || k === 'constructor' || k === 'prototype') continue;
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

export function sha256Hex(value: string): string {
  return crypto.createHash('sha256').update(value, 'utf8').digest('hex');
}

export function getAppBaseUrl(): string {
  const raw = process.env['APP_URL'] || 'http://localhost:3000';
  return raw.replace(/\/+$/, '');
}

export function getOAuthRedirectUri(callbackPath = '/auth/callback'): string {
  return `${getAppBaseUrl()}${callbackPath}`;
}

export function createOAuthPendingState(
  provider: string,
  accountName = '',
  initiatedBy = ''
): { state: string; nonce: string } {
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
    initiatedBy: initiatedBy.slice(0, 80),
    expiresAt: now + OAUTH_STATE_TTL_MS,
  });
  return { state, nonce };
}

export function consumeOAuthPendingState(
  incomingState: string | undefined,
  cookieNonce: string | undefined
):
  | { ok: true; provider: string; accountName: string; initiatedBy?: string }
  | { ok: false; error: string } {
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
  return { ok: true, provider: entry.provider, accountName: entry.accountName, initiatedBy: entry.initiatedBy };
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

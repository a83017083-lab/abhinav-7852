export const GOOGLE_WORKSPACE_SCOPES = [
  'https://www.googleapis.com/auth/userinfo.email',
  'https://www.googleapis.com/auth/userinfo.profile',
  'https://www.googleapis.com/auth/gmail.readonly',
  'https://www.googleapis.com/auth/gmail.send',
  'https://www.googleapis.com/auth/gmail.compose',
  'https://www.googleapis.com/auth/drive.file',
  'https://www.googleapis.com/auth/drive.metadata.readonly',
  'https://www.googleapis.com/auth/calendar.events',
  'https://www.googleapis.com/auth/contacts.readonly',
  'https://www.googleapis.com/auth/spreadsheets',
  'https://www.googleapis.com/auth/documents',
] as const;

export const GOOGLE_WORKSPACE_TOOL_SCOPES: Record<string, string[]> = {
  gmail: [
    'https://www.googleapis.com/auth/gmail.readonly',
    'https://www.googleapis.com/auth/gmail.send',
    'https://www.googleapis.com/auth/gmail.compose',
  ],
  google_drive: [
    'https://www.googleapis.com/auth/drive.file',
    'https://www.googleapis.com/auth/drive.metadata.readonly',
  ],
  google_calendar: ['https://www.googleapis.com/auth/calendar.events'],
  google_contacts: ['https://www.googleapis.com/auth/contacts.readonly'],
  google_sheets: ['https://www.googleapis.com/auth/spreadsheets'],
  google_docs: ['https://www.googleapis.com/auth/documents'],
};

export const GOOGLE_WORKSPACE_IDS = Object.keys(GOOGLE_WORKSPACE_TOOL_SCOPES);

export function isGoogleWorkspaceIntegration(integrationId: string): boolean {
  return GOOGLE_WORKSPACE_IDS.includes(integrationId);
}

export function parseGrantedScopes(rawScope?: string | string[] | null): string[] {
  if (!rawScope) return [];
  const items = Array.isArray(rawScope) ? rawScope : rawScope.split(/[\s,]+/);
  return Array.from(new Set(items.map((s) => s.trim()).filter(Boolean)));
}

const GOOGLE_PARENT_SCOPES: Record<string, string[]> = {
  gmail: ['https://mail.google.com/', 'https://www.googleapis.com/auth/gmail.modify'],
  google_drive: ['https://www.googleapis.com/auth/drive'],
  google_calendar: ['https://www.googleapis.com/auth/calendar'],
  google_contacts: ['https://www.googleapis.com/auth/contacts'],
  google_sheets: ['https://www.googleapis.com/auth/drive'],
  google_docs: ['https://www.googleapis.com/auth/drive'],
};

/**
 * Matches which Google Workspace tools are genuinely authorized based on
 * the granted OAuth scopes returned by Google's tokeninfo endpoint.
 * A tool is authorized if ANY of its required scopes (or a broader parent scope) is present.
 */
export function matchAuthorizedGoogleTools(
  grantedScopes: string[],
  requestedIds?: string[]
): { authorized: string[]; missing: string[] } {
  const scopeSet = new Set(grantedScopes);
  const candidates = requestedIds?.length
    ? requestedIds.filter((id) => GOOGLE_WORKSPACE_IDS.includes(id))
    : GOOGLE_WORKSPACE_IDS;

  const authorized: string[] = [];
  const missing: string[] = [];

  for (const id of candidates) {
    const required = GOOGLE_WORKSPACE_TOOL_SCOPES[id] || [];
    const parents = GOOGLE_PARENT_SCOPES[id] || [];
    const hasAccess = required.some((s) => scopeSet.has(s)) || parents.some((s) => scopeSet.has(s));
    if (hasAccess) authorized.push(id);
    else missing.push(id);
  }

  return { authorized, missing };
}

export interface GoogleTokenInfoPayload {
  email?: string;
  email_verified?: string | boolean;
  expires_in?: string | number;
  scope?: string;
  sub?: string;
  aud?: string;
  azp?: string;
  error?: string;
  error_description?: string;
}

export function validateGoogleTokenInfo(
  info: GoogleTokenInfoPayload,
  expectedClientId?: string
): { ok: true; expiresIn: number; grantedScopes: string[]; email: string } | { ok: false; error: string } {
  if (info.error || info.error_description) {
    return { ok: false, error: info.error_description || info.error || 'Invalid Google access token.' };
  }
  const expiresIn = typeof info.expires_in === 'number' ? info.expires_in : Number(info.expires_in || 0);
  if (!Number.isFinite(expiresIn) || expiresIn <= 0) {
    return { ok: false, error: 'Google access token has expired. Please continue with Google again.' };
  }
  if (expectedClientId && expectedClientId.trim()) {
    const target = expectedClientId.trim();
    const audMatches = info.aud === target || info.azp === target;
    if (!audMatches) {
      return { ok: false, error: 'Google access token was not issued for this application.' };
    }
  }
  const verified = info.email_verified === true || info.email_verified === 'true';
  if (!verified) {
    return { ok: false, error: 'Google account email must be explicitly verified.' };
  }
  return {
    ok: true,
    expiresIn,
    grantedScopes: parseGrantedScopes(info.scope),
    email: (info.email || '').trim().toLowerCase(),
  };
}

import { getApp, getApps, initializeApp } from 'firebase/app';
import {
  GoogleAuthProvider,
  getAuth,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import firebaseConfig from '../../../firebase-applet-config.json';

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

export const GOOGLE_WORKSPACE_TOOL_IDS = [
  'gmail',
  'google_drive',
  'google_calendar',
  'google_contacts',
  'google_sheets',
  'google_docs',
] as const;

export type GoogleWorkspaceToolId = (typeof GOOGLE_WORKSPACE_TOOL_IDS)[number];

export function isGoogleToolId(id: string): id is GoogleWorkspaceToolId {
  return (GOOGLE_WORKSPACE_TOOL_IDS as readonly string[]).includes(id);
}

const app = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
const auth = getAuth(app);

// Strictly in-memory token cache (NEVER persisted in localStorage or sessionStorage).
let cachedAccessToken: string | null = null;
let cachedUser: User | null = null;
let isSigningIn = false;

function buildProvider(selectAccount = true): GoogleAuthProvider {
  const provider = new GoogleAuthProvider();
  for (const scope of GOOGLE_WORKSPACE_SCOPES) {
    provider.addScope(scope);
  }
  if (selectAccount) {
    provider.setCustomParameters({ prompt: 'select_account' });
  }
  return provider;
}

export function initGoogleWorkspaceAuth(
  onAuthReady: (user: User, accessToken: string) => void,
  onSignedOut: () => void
): () => void {
  return onAuthStateChanged(auth, (user) => {
    if (user && cachedAccessToken) {
      cachedUser = user;
      onAuthReady(user, cachedAccessToken);
    } else if (!isSigningIn) {
      cachedAccessToken = null;
      cachedUser = null;
      onSignedOut();
    }
  });
}

export async function connectWithGoogle(): Promise<{
  user: User;
  accessToken: string;
}> {
  isSigningIn = true;
  try {
    const result = await signInWithPopup(auth, buildProvider(true));
    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (!credential?.accessToken) {
      throw new Error('Google sign-in succeeded, but no Workspace access token was returned. Please try again.');
    }
    cachedAccessToken = credential.accessToken;
    cachedUser = result.user;
    return { user: result.user, accessToken: cachedAccessToken };
  } finally {
    isSigningIn = false;
  }
}

export function getGoogleAccessToken(): string | null {
  return cachedAccessToken;
}

export function getGoogleUser(): User | null {
  return cachedUser;
}

export async function disconnectGoogleSession(): Promise<void> {
  cachedAccessToken = null;
  cachedUser = null;
  try {
    await signOut(auth);
  } catch {
    // Ignore sign-out errors if session was already cleared
  }
}

export interface LiveToolItem {
  id: string;
  title: string;
  subtitle: string;
  meta: string;
  url?: string;
}

export interface LiveToolResult {
  ok: boolean;
  needsReauth?: boolean;
  summary: string;
  items: LiveToolItem[];
  error?: string;
}

async function googleFetchJson(url: string, accessToken: string, init?: RequestInit): Promise<Record<string, unknown>> {
  const res = await fetch(url, {
    ...init,
    headers: {
      Authorization: `Bearer ${accessToken}`,
      ...(init?.headers || {}),
    },
  });
  if (res.status === 401) {
    cachedAccessToken = null;
    const err = new Error('Google session expired. Click "Continue with Google" to reconnect.') as Error & {
      status?: number;
    };
    err.status = 401;
    throw err;
  }
  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok) {
    const msg =
      typeof (data.error as { message?: string } | undefined)?.message === 'string'
        ? (data.error as { message: string }).message
        : `Google API returned HTTP ${res.status}.`;
    throw new Error(msg);
  }
  return data;
}

export async function fetchLiveGoogleToolData(
  toolId: GoogleWorkspaceToolId,
  accessToken: string
): Promise<LiveToolResult> {
  try {
    switch (toolId) {
      case 'gmail': {
        const list = await googleFetchJson(
          'https://gmail.googleapis.com/gmail/v1/users/me/messages?maxResults=6',
          accessToken
        );
        const refs = (Array.isArray(list.messages) ? list.messages : []) as Array<{ id: string }>;
        if (refs.length === 0) {
          return { ok: true, summary: 'Gmail connected. Inbox returned 0 recent messages.', items: [] };
        }
        const items: LiveToolItem[] = await Promise.all(
          refs.map(async (m) => {
            const detail = await googleFetchJson(
              `https://gmail.googleapis.com/gmail/v1/users/me/messages/${encodeURIComponent(m.id)}?format=metadata&metadataHeaders=Subject&metadataHeaders=From&metadataHeaders=Date`,
              accessToken
            );
            const payload = (detail.payload || {}) as { headers?: Array<{ name: string; value: string }> };
            const hdrs = payload.headers || [];
            const getHdr = (name: string) => hdrs.find((h) => h.name.toLowerCase() === name.toLowerCase())?.value || '';
            return {
              id: m.id,
              title: getHdr('Subject') || '(No subject)',
              subtitle: getHdr('From') || 'Unknown sender',
              meta: getHdr('Date') || '',
              url: `https://mail.google.com/mail/u/0/#inbox/${encodeURIComponent(m.id)}`,
            };
          })
        );
        return { ok: true, summary: `Showing ${items.length} recent Gmail message(s).`, items };
      }

      case 'google_drive': {
        const data = await googleFetchJson(
          'https://www.googleapis.com/drive/v3/files?pageSize=8&fields=files(id,name,mimeType,modifiedTime,webViewLink)&orderBy=modifiedTime%20desc',
          accessToken
        );
        const files = (Array.isArray(data.files) ? data.files : []) as Array<{
          id: string;
          name: string;
          mimeType: string;
          modifiedTime?: string;
          webViewLink?: string;
        }>;
        return {
          ok: true,
          summary: files.length > 0 ? `Showing ${files.length} recent Drive file(s).` : 'No accessible Drive files found yet.',
          items: files.map((f) => ({
            id: f.id,
            title: f.name,
            subtitle: f.mimeType.replace('application/vnd.google-apps.', 'Google '),
            meta: f.modifiedTime ? new Date(f.modifiedTime).toLocaleDateString() : '',
            url: f.webViewLink,
          })),
        };
      }

      case 'google_calendar': {
        const nowIso = encodeURIComponent(new Date().toISOString());
        const data = await googleFetchJson(
          `https://www.googleapis.com/calendar/v3/calendars/primary/events?maxResults=8&singleEvents=true&orderBy=startTime&timeMin=${nowIso}`,
          accessToken
        );
        const events = (Array.isArray(data.items) ? data.items : []) as Array<{
          id: string;
          summary?: string;
          start?: { dateTime?: string; date?: string };
          location?: string;
          htmlLink?: string;
        }>;
        return {
          ok: true,
          summary: events.length > 0 ? `Showing ${events.length} upcoming Calendar event(s).` : 'No upcoming events on your primary calendar.',
          items: events.map((ev) => ({
            id: ev.id,
            title: ev.summary || '(Untitled event)',
            subtitle: ev.location || 'Primary calendar',
            meta: ev.start?.dateTime
              ? new Date(ev.start.dateTime).toLocaleString()
              : ev.start?.date || '',
            url: ev.htmlLink,
          })),
        };
      }

      case 'google_contacts': {
        const data = await googleFetchJson(
          'https://people.googleapis.com/v1/people/me/connections?pageSize=10&personFields=names,emailAddresses',
          accessToken
        );
        const people = (Array.isArray(data.connections) ? data.connections : []) as Array<{
          resourceName: string;
          names?: Array<{ displayName?: string }>;
          emailAddresses?: Array<{ value?: string }>;
        }>;
        return {
          ok: true,
          summary: people.length > 0 ? `Showing ${people.length} Google contact(s).` : 'No contacts found in this Google account.',
          items: people.map((p) => ({
            id: p.resourceName,
            title: p.names?.[0]?.displayName || 'Unnamed Contact',
            subtitle: p.emailAddresses?.[0]?.value || 'No email address',
            meta: 'Google Contacts',
          })),
        };
      }

      case 'google_sheets': {
        const q = encodeURIComponent("mimeType='application/vnd.google-apps.spreadsheet' and trashed=false");
        const data = await googleFetchJson(
          `https://www.googleapis.com/drive/v3/files?q=${q}&pageSize=8&fields=files(id,name,modifiedTime,webViewLink)&orderBy=modifiedTime%20desc`,
          accessToken
        );
        const files = (Array.isArray(data.files) ? data.files : []) as Array<{
          id: string;
          name: string;
          modifiedTime?: string;
          webViewLink?: string;
        }>;
        return {
          ok: true,
          summary: files.length > 0 ? `Showing ${files.length} accessible Google Sheet(s).` : 'No spreadsheets accessible with the current permission yet.',
          items: files.map((f) => ({
            id: f.id,
            title: f.name,
            subtitle: 'Google Spreadsheet',
            meta: f.modifiedTime ? new Date(f.modifiedTime).toLocaleDateString() : '',
            url: f.webViewLink,
          })),
        };
      }

      case 'google_docs': {
        const q = encodeURIComponent("mimeType='application/vnd.google-apps.document' and trashed=false");
        const data = await googleFetchJson(
          `https://www.googleapis.com/drive/v3/files?q=${q}&pageSize=8&fields=files(id,name,modifiedTime,webViewLink)&orderBy=modifiedTime%20desc`,
          accessToken
        );
        const files = (Array.isArray(data.files) ? data.files : []) as Array<{
          id: string;
          name: string;
          modifiedTime?: string;
          webViewLink?: string;
        }>;
        return {
          ok: true,
          summary: files.length > 0 ? `Showing ${files.length} accessible Google Doc(s).` : 'No Google Docs accessible with the current permission yet.',
          items: files.map((f) => ({
            id: f.id,
            title: f.name,
            subtitle: 'Google Document',
            meta: f.modifiedTime ? new Date(f.modifiedTime).toLocaleDateString() : '',
            url: f.webViewLink,
          })),
        };
      }
    }
  } catch (err) {
    const status = (err as { status?: number })?.status;
    return {
      ok: false,
      needsReauth: status === 401,
      summary: '',
      items: [],
      error: err instanceof Error ? err.message : 'Failed to load live Google Workspace data.',
    };
  }
}

export async function sendGmailMessage(
  accessToken: string,
  params: { to: string; subject: string; body: string }
): Promise<{ id: string }> {
  const safeTo = params.to.replace(/[\r\n]+/g, ' ').trim();
  const safeSubject = params.subject.replace(/[\r\n]+/g, ' ').trim();
  const rawMime = [
    `To: ${safeTo}`,
    `Subject: ${safeSubject}`,
    'MIME-Version: 1.0',
    'Content-Type: text/plain; charset=utf-8',
    '',
    params.body,
  ].join('\r\n');

  const bytes = new TextEncoder().encode(rawMime);
  let binary = '';
  for (const b of bytes) binary += String.fromCharCode(b);
  const raw = btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

  const res = await googleFetchJson('https://gmail.googleapis.com/gmail/v1/users/me/messages/send', accessToken, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ raw }),
  });
  return { id: String(res.id || '') };
}

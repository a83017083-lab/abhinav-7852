import type { Request, RequestHandler, Response } from 'express';
import { Router } from 'express';
import { and, desc, eq } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '../db/index.ts';
import {
  connectedAccounts,
  integrationActivityLogs,
  integrationCredentials,
  integrationPermissions,
  integrationSyncLogs,
  integrations,
} from '../db/schema.ts';
import {
  OAUTH_STATE_COOKIE_NAME,
  consumeOAuthPendingState,
  createOAuthPendingState,
  decryptSecretObject,
  encryptSecretObject,
  getOAuthRedirectUri,
  renderOAuthCallbackHtml,
  sha256Hex,
} from './cryptoVault.ts';
import fs from 'node:fs';
import path from 'node:path';
import { ensureAutomationSeed } from './automationEngine.ts';
import {
  isGoogleWorkspaceIntegration,
  matchAuthorizedGoogleTools,
  validateGoogleTokenInfo,
} from './googleWorkspaceHelper.ts';
import { INTEGRATIONS_CATALOG, INTEGRATION_CATEGORY_LABELS } from './integrationsCatalog.ts';
import { oauthPendingStates } from '../db/schema.ts';
import { safeFetchOutbound, validateOutboundUrlSyntax } from './ssrfGuard.ts';
import { lt } from 'drizzle-orm';

let firebaseOAuthCache: { value: boolean; clientId: string; checkedAt: number } | null = null;
function getFirebaseGoogleOAuthConfig(): { configured: boolean; clientId: string } {
  const now = Date.now();
  if (firebaseOAuthCache && now - firebaseOAuthCache.checkedAt < 60_000) {
    return { configured: firebaseOAuthCache.value, clientId: firebaseOAuthCache.clientId };
  }
  try {
    const cfgPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
    if (!fs.existsSync(cfgPath)) {
      firebaseOAuthCache = { value: false, clientId: '', checkedAt: now };
      return { configured: false, clientId: '' };
    }
    const raw = JSON.parse(fs.readFileSync(cfgPath, 'utf8')) as { oAuthClientId?: string; apiKey?: string };
    const clientId = raw.oAuthClientId?.trim() || '';
    const value = Boolean(clientId && raw.apiKey?.trim());
    firebaseOAuthCache = { value, clientId, checkedAt: now };
    return { configured: value, clientId };
  } catch {
    firebaseOAuthCache = { value: false, clientId: '', checkedAt: now };
    return { configured: false, clientId: '' };
  }
}

function isFirebaseGoogleOAuthConfigured(): boolean {
  return getFirebaseGoogleOAuthConfig().configured;
}

async function runGoogleWorkspaceLiveProbe(
  integrationId: string,
  accessToken: string
): Promise<{ ok: boolean; status: string; detail: string; needsReauth?: boolean }> {
  const timeout = AbortSignal.timeout(7000);
  const headers = { Authorization: `Bearer ${accessToken}` };
  try {
    let url = 'https://www.googleapis.com/oauth2/v3/userinfo';
    let label = integrationId;
    if (integrationId === 'gmail') {
      url = 'https://gmail.googleapis.com/gmail/v1/users/me/profile';
      label = 'Gmail';
    } else if (integrationId === 'google_drive' || integrationId === 'google_sheets' || integrationId === 'google_docs') {
      const q =
        integrationId === 'google_sheets'
          ? "?q=mimeType='application/vnd.google-apps.spreadsheet'%20and%20trashed=false&pageSize=1&fields=files(id)"
          : integrationId === 'google_docs'
            ? "?q=mimeType='application/vnd.google-apps.document'%20and%20trashed=false&pageSize=1&fields=files(id)"
            : '?pageSize=1&fields=files(id)';
      url = `https://www.googleapis.com/drive/v3/files${q}`;
      label = integrationId === 'google_sheets' ? 'Google Sheets' : integrationId === 'google_docs' ? 'Google Docs' : 'Google Drive';
    } else if (integrationId === 'google_calendar') {
      url = 'https://www.googleapis.com/calendar/v3/calendars/primary/events?maxResults=1';
      label = 'Google Calendar';
    } else if (integrationId === 'google_contacts') {
      url = 'https://people.googleapis.com/v1/people/me/connections?pageSize=1&personFields=names';
      label = 'Google Contacts';
    }

    const r = await fetch(url, { headers, signal: timeout });
    if (r.status === 401) {
      return {
        ok: false,
        status: 'permission_required',
        needsReauth: true,
        detail: `Google session expired for ${label}. Click "Continue with Google" to reconnect.`,
      };
    }
    if (!r.ok) {
      return { ok: false, status: 'connection_error', detail: `${label} API returned HTTP ${r.status}.` };
    }
    return { ok: true, status: 'connected', detail: `Live ${label} connection verified with Google.` };
  } catch (err) {
    return {
      ok: false,
      status: 'connection_error',
      detail: err instanceof Error ? err.message : 'Network error verifying Google Workspace tool.',
    };
  }
}

interface AuthReq extends Request {
  adminUser?: { username: string; role: string; displayName: string };
}

function isValidUuid(id: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);
}

const OAUTH_PROVIDER_CONFIG: Record<
  string,
  {
    integrationId: string;
    authorizeUrl: string;
    tokenUrl: string;
    scope: string;
    clientIdEnv: string;
    clientSecretEnv: string;
    basicAuth?: boolean;
  }
> = {
  github: {
    integrationId: 'github',
    authorizeUrl: 'https://github.com/login/oauth/authorize',
    tokenUrl: 'https://github.com/login/oauth/access_token',
    scope: 'read:user repo',
    clientIdEnv: 'GITHUB_CLIENT_ID',
    clientSecretEnv: 'GITHUB_CLIENT_SECRET',
  },
  notion: {
    integrationId: 'notion',
    authorizeUrl: 'https://api.notion.com/v1/oauth/authorize',
    tokenUrl: 'https://api.notion.com/v1/oauth/token',
    scope: '',
    clientIdEnv: 'NOTION_CLIENT_ID',
    clientSecretEnv: 'NOTION_CLIENT_SECRET',
    basicAuth: true,
  },
  slack: {
    integrationId: 'slack',
    authorizeUrl: 'https://slack.com/oauth/v2/authorize',
    tokenUrl: 'https://slack.com/api/oauth.v2.access',
    scope: 'chat:write,channels:read',
    clientIdEnv: 'SLACK_CLIENT_ID',
    clientSecretEnv: 'SLACK_CLIENT_SECRET',
  },
  discord: {
    integrationId: 'discord',
    authorizeUrl: 'https://discord.com/api/oauth2/authorize',
    tokenUrl: 'https://discord.com/api/oauth2/token',
    scope: 'identify webhook.incoming',
    clientIdEnv: 'DISCORD_CLIENT_ID',
    clientSecretEnv: 'DISCORD_CLIENT_SECRET',
  },
  gitlab: {
    integrationId: 'gitlab',
    authorizeUrl: 'https://gitlab.com/oauth/authorize',
    tokenUrl: 'https://gitlab.com/oauth/token',
    scope: 'read_api',
    clientIdEnv: 'GITLAB_CLIENT_ID',
    clientSecretEnv: 'GITLAB_CLIENT_SECRET',
  },
  zoom: {
    integrationId: 'zoom',
    authorizeUrl: 'https://zoom.us/oauth/authorize',
    tokenUrl: 'https://zoom.us/oauth/token',
    scope: '',
    clientIdEnv: 'ZOOM_CLIENT_ID',
    clientSecretEnv: 'ZOOM_CLIENT_SECRET',
    basicAuth: true,
  },
  calendly: {
    integrationId: 'calendly',
    authorizeUrl: 'https://auth.calendly.com/oauth/authorize',
    tokenUrl: 'https://auth.calendly.com/oauth/token',
    scope: '',
    clientIdEnv: 'CALENDLY_CLIENT_ID',
    clientSecretEnv: 'CALENDLY_CLIENT_SECRET',
  },
  dropbox: {
    integrationId: 'dropbox',
    authorizeUrl: 'https://www.dropbox.com/oauth2/authorize',
    tokenUrl: 'https://api.dropboxapi.com/oauth2/token',
    scope: 'files.metadata.read files.content.write',
    clientIdEnv: 'DROPBOX_CLIENT_ID',
    clientSecretEnv: 'DROPBOX_CLIENT_SECRET',
  },
  onedrive: {
    integrationId: 'onedrive',
    authorizeUrl: 'https://login.microsoftonline.com/common/oauth2/v2.0/authorize',
    tokenUrl: 'https://login.microsoftonline.com/common/oauth2/v2.0/token',
    scope: 'Files.ReadWrite offline_access',
    clientIdEnv: 'ONEDRIVE_CLIENT_ID',
    clientSecretEnv: 'ONEDRIVE_CLIENT_SECRET',
  },
  linear: {
    integrationId: 'linear',
    authorizeUrl: 'https://linear.app/oauth/authorize',
    tokenUrl: 'https://api.linear.app/oauth/token',
    scope: 'read,write',
    clientIdEnv: 'LINEAR_CLIENT_ID',
    clientSecretEnv: 'LINEAR_CLIENT_SECRET',
  },
  airtable: {
    integrationId: 'airtable',
    authorizeUrl: 'https://airtable.com/oauth2/v1/authorize',
    tokenUrl: 'https://airtable.com/oauth2/v1/token',
    scope: 'data.records:read data.records:write schema.bases:read',
    clientIdEnv: 'AIRTABLE_CLIENT_ID',
    clientSecretEnv: 'AIRTABLE_CLIENT_SECRET',
    basicAuth: true,
  },
  figma: {
    integrationId: 'figma',
    authorizeUrl: 'https://www.figma.com/oauth',
    tokenUrl: 'https://www.figma.com/api/oauth/token',
    scope: 'file_read',
    clientIdEnv: 'FIGMA_CLIENT_ID',
    clientSecretEnv: 'FIGMA_CLIENT_SECRET',
  },
  asana: {
    integrationId: 'asana',
    authorizeUrl: 'https://app.asana.com/-/oauth_authorize',
    tokenUrl: 'https://app.asana.com/-/oauth_token',
    scope: 'default',
    clientIdEnv: 'ASANA_CLIENT_ID',
    clientSecretEnv: 'ASANA_CLIENT_SECRET',
  },
  hubspot: {
    integrationId: 'hubspot',
    authorizeUrl: 'https://app.hubspot.com/oauth/authorize',
    tokenUrl: 'https://api.hubapi.com/oauth/v1/token',
    scope: 'crm.objects.contacts.read crm.objects.contacts.write',
    clientIdEnv: 'HUBSPOT_CLIENT_ID',
    clientSecretEnv: 'HUBSPOT_CLIENT_SECRET',
  },
};

function parseCookieValue(cookieHeader: string | undefined, name: string): string | undefined {
  if (!cookieHeader) return undefined;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const k = part.slice(0, idx).trim();
    if (k === name) return decodeURIComponent(part.slice(idx + 1).trim());
  }
  return undefined;
}

async function runRealConnectionProbe(
  integrationId: string,
  secret: Record<string, unknown>
): Promise<{ ok: boolean; status: string; detail: string; email?: string; externalId?: string }> {
  const token = String(secret.apiKey || secret.accessToken || secret.botToken || '').trim();
  const timeout = AbortSignal.timeout(7000);

  try {
    switch (integrationId) {
      case 'google_gemini': {
        const hasKey = Boolean(process.env.GEMINI_API_KEY?.trim());
        return hasKey
          ? { ok: true, status: 'connected', detail: 'GEMINI_API_KEY is active on server runtime.' }
          : { ok: false, status: 'not_connected', detail: 'GEMINI_API_KEY is not set on server.' };
      }
      case 'github': {
        if (!token) return { ok: false, status: 'permission_required', detail: 'Missing GitHub access token.' };
        const r = await fetch('https://api.github.com/user', {
          headers: { Authorization: `Bearer ${token}`, Accept: 'application/vnd.github+json', 'User-Agent': 'vectora-crm' },
          signal: timeout,
        });
        if (!r.ok) return { ok: false, status: 'connection_error', detail: `GitHub API returned HTTP ${r.status}.` };
        const data = (await r.json()) as { login?: string; email?: string; id?: number };
        return { ok: true, status: 'connected', detail: `Verified GitHub user @${data.login || 'unknown'}.`, email: data.email || '', externalId: String(data.id || '') };
      }
      case 'notion': {
        if (!token) return { ok: false, status: 'permission_required', detail: 'Missing Notion integration token.' };
        const r = await fetch('https://api.notion.com/v1/users/me', {
          headers: { Authorization: `Bearer ${token}`, 'Notion-Version': '2022-06-28' },
          signal: timeout,
        });
        if (!r.ok) return { ok: false, status: 'connection_error', detail: `Notion API returned HTTP ${r.status}.` };
        const data = (await r.json()) as { name?: string; id?: string };
        return { ok: true, status: 'connected', detail: `Verified Notion bot "${data.name || 'Workspace'}".`, externalId: data.id || '' };
      }
      case 'slack': {
        if (!token) return { ok: false, status: 'permission_required', detail: 'Missing Slack bot token.' };
        const r = await fetch('https://slack.com/api/auth.test', {
          method: 'POST',
          headers: { Authorization: `Bearer ${token}` },
          signal: timeout,
        });
        const data = (await r.json()) as { ok?: boolean; team?: string; error?: string; user_id?: string };
        if (!data.ok) return { ok: false, status: 'connection_error', detail: `Slack error: ${data.error || 'unknown'}.` };
        return { ok: true, status: 'connected', detail: `Verified Slack workspace "${data.team || 'Connected'}".`, externalId: data.user_id || '' };
      }
      case 'telegram': {
        if (!token) return { ok: false, status: 'permission_required', detail: 'Missing Telegram bot token.' };
        const r = await fetch(`https://api.telegram.org/bot${encodeURIComponent(token)}/getMe`, { signal: timeout });
        const data = (await r.json()) as { ok?: boolean; result?: { username?: string; id?: number }; description?: string };
        if (!data.ok) return { ok: false, status: 'connection_error', detail: `Telegram error: ${data.description || 'invalid token'}.` };
        return { ok: true, status: 'connected', detail: `Verified Telegram bot @${data.result?.username || 'bot'}.`, externalId: String(data.result?.id || '') };
      }
      case 'discord': {
        const webhookUrl = String(secret.webhookUrl || '').trim();
        if (webhookUrl && webhookUrl.startsWith('https://discord.com/api/webhooks/')) {
          const r = await fetch(webhookUrl, { method: 'GET', signal: timeout });
          if (!r.ok) return { ok: false, status: 'connection_error', detail: `Discord webhook returned HTTP ${r.status}.` };
          const data = (await r.json()) as { name?: string; id?: string };
          return { ok: true, status: 'connected', detail: `Verified Discord webhook "${data.name || 'channel'}".`, externalId: data.id || '' };
        }
        return { ok: false, status: 'permission_required', detail: 'Provide a valid Discord webhook URL or authorize via OAuth.' };
      }
      case 'todoist': {
        if (!token) return { ok: false, status: 'permission_required', detail: 'Missing Todoist API token.' };
        const r = await fetch('https://api.todoist.com/rest/v2/projects', {
          headers: { Authorization: `Bearer ${token}` },
          signal: timeout,
        });
        if (!r.ok) return { ok: false, status: 'connection_error', detail: `Todoist returned HTTP ${r.status}.` };
        return { ok: true, status: 'connected', detail: 'Verified Todoist REST API access.' };
      }
      case 'openai': {
        if (!token) return { ok: false, status: 'permission_required', detail: 'Missing OpenAI API key.' };
        const r = await fetch('https://api.openai.com/v1/models', {
          headers: { Authorization: `Bearer ${token}` },
          signal: timeout,
        });
        if (!r.ok) return { ok: false, status: 'connection_error', detail: `OpenAI API returned HTTP ${r.status}.` };
        return { ok: true, status: 'connected', detail: 'Verified OpenAI API key.' };
      }
      case 'anthropic': {
        if (!token) return { ok: false, status: 'permission_required', detail: 'Missing Anthropic API key.' };
        const r = await fetch('https://api.anthropic.com/v1/models', {
          headers: { 'x-api-key': token, 'anthropic-version': '2023-06-01' },
          signal: timeout,
        });
        if (!r.ok) return { ok: false, status: 'connection_error', detail: `Anthropic API returned HTTP ${r.status}.` };
        return { ok: true, status: 'connected', detail: 'Verified Anthropic API key.' };
      }
      case 'stripe': {
        if (!token) return { ok: false, status: 'permission_required', detail: 'Missing Stripe secret key.' };
        const r = await fetch('https://api.stripe.com/v1/balance', {
          headers: { Authorization: `Bearer ${token}` },
          signal: timeout,
        });
        if (!r.ok) return { ok: false, status: 'connection_error', detail: `Stripe API returned HTTP ${r.status}.` };
        return { ok: true, status: 'connected', detail: 'Verified Stripe account balance read access.' };
      }
      case 'razorpay': {
        const keyId = String(secret.keyId || '').trim();
        if (!keyId || !token) return { ok: false, status: 'permission_required', detail: 'Both Razorpay Key ID and Key Secret are required.' };
        const auth = Buffer.from(`${keyId}:${token}`).toString('base64');
        const r = await fetch('https://api.razorpay.com/v1/payments?count=1', {
          headers: { Authorization: `Basic ${auth}` },
          signal: timeout,
        });
        if (!r.ok) return { ok: false, status: 'connection_error', detail: `Razorpay API returned HTTP ${r.status}.` };
        return { ok: true, status: 'connected', detail: 'Verified Razorpay API credentials.' };
      }
      case 'whatsapp_business': {
        const phoneId = String(secret.phoneNumberId || '').trim();
        if (!token || !phoneId) return { ok: false, status: 'permission_required', detail: 'Access Token and Phone Number ID required.' };
        const r = await fetch(`https://graph.facebook.com/v20.0/${encodeURIComponent(phoneId)}`, {
          headers: { Authorization: `Bearer ${token}` },
          signal: timeout,
        });
        if (!r.ok) return { ok: false, status: 'connection_error', detail: `Meta Graph API returned HTTP ${r.status}.` };
        return { ok: true, status: 'connected', detail: 'Verified WhatsApp Business Phone Number ID.' };
      }
      case 'calendly': {
        if (!token) return { ok: false, status: 'permission_required', detail: 'Missing Calendly token.' };
        const r = await fetch('https://api.calendly.com/users/me', {
          headers: { Authorization: `Bearer ${token}` },
          signal: timeout,
        });
        if (!r.ok) return { ok: false, status: 'connection_error', detail: `Calendly API returned HTTP ${r.status}.` };
        const data = (await r.json()) as { resource?: { email?: string; uri?: string } };
        return { ok: true, status: 'connected', detail: 'Verified Calendly account.', email: data.resource?.email || '', externalId: data.resource?.uri || '' };
      }
      case 'airtable': {
        if (!token) return { ok: false, status: 'permission_required', detail: 'Missing Airtable Personal Access Token.' };
        const r = await fetch('https://api.airtable.com/v0/meta/whoami', {
          headers: { Authorization: `Bearer ${token}` },
          signal: timeout,
        });
        if (!r.ok) return { ok: false, status: 'connection_error', detail: `Airtable API returned HTTP ${r.status}.` };
        const data = (await r.json()) as { id?: string; email?: string };
        return { ok: true, status: 'connected', detail: 'Verified Airtable account.', email: data.email || '', externalId: data.id || '' };
      }
      case 'linear': {
        if (!token) return { ok: false, status: 'permission_required', detail: 'Missing Linear API key.' };
        const r = await fetch('https://api.linear.app/graphql', {
          method: 'POST',
          headers: { Authorization: token, 'Content-Type': 'application/json' },
          body: JSON.stringify({ query: '{ viewer { id name email } }' }),
          signal: timeout,
        });
        if (!r.ok) return { ok: false, status: 'connection_error', detail: `Linear API returned HTTP ${r.status}.` };
        const data = (await r.json()) as { data?: { viewer?: { id?: string; name?: string; email?: string } }; errors?: Array<{ message?: string }> };
        if (data.errors?.length || !data.data?.viewer) {
          return { ok: false, status: 'connection_error', detail: data.errors?.[0]?.message || 'Invalid Linear API key.' };
        }
        return { ok: true, status: 'connected', detail: `Verified Linear user ${data.data.viewer.name || 'OK'}.`, email: data.data.viewer.email || '', externalId: data.data.viewer.id || '' };
      }
      case 'figma': {
        if (!token) return { ok: false, status: 'permission_required', detail: 'Missing Figma Personal Access Token.' };
        const r = await fetch('https://api.figma.com/v1/me', {
          headers: { 'X-Figma-Token': token },
          signal: timeout,
        });
        if (!r.ok) return { ok: false, status: 'connection_error', detail: `Figma API returned HTTP ${r.status}.` };
        const data = (await r.json()) as { id?: string; handle?: string; email?: string };
        return { ok: true, status: 'connected', detail: `Verified Figma account ${data.handle || 'OK'}.`, email: data.email || '', externalId: data.id || '' };
      }
      case 'trello': {
        const keyId = String(secret.keyId || '').trim();
        if (!keyId || !token) return { ok: false, status: 'permission_required', detail: 'Both Trello API Key and Token are required.' };
        const r = await fetch(`https://api.trello.com/1/members/me?key=${encodeURIComponent(keyId)}&token=${encodeURIComponent(token)}`, { signal: timeout });
        if (!r.ok) return { ok: false, status: 'connection_error', detail: `Trello API returned HTTP ${r.status}.` };
        const data = (await r.json()) as { id?: string; username?: string; email?: string };
        return { ok: true, status: 'connected', detail: `Verified Trello user @${data.username || 'user'}.`, email: data.email || '', externalId: data.id || '' };
      }
      case 'asana': {
        if (!token) return { ok: false, status: 'permission_required', detail: 'Missing Asana Personal Access Token.' };
        const r = await fetch('https://app.asana.com/api/1.0/users/me', {
          headers: { Authorization: `Bearer ${token}` },
          signal: timeout,
        });
        if (!r.ok) return { ok: false, status: 'connection_error', detail: `Asana API returned HTTP ${r.status}.` };
        const data = (await r.json()) as { data?: { gid?: string; name?: string; email?: string } };
        return { ok: true, status: 'connected', detail: `Verified Asana user ${data.data?.name || 'OK'}.`, email: data.data?.email || '', externalId: data.data?.gid || '' };
      }
      case 'clickup': {
        if (!token) return { ok: false, status: 'permission_required', detail: 'Missing ClickUp API token.' };
        const r = await fetch('https://api.clickup.com/api/v2/user', {
          headers: { Authorization: token },
          signal: timeout,
        });
        if (!r.ok) return { ok: false, status: 'connection_error', detail: `ClickUp API returned HTTP ${r.status}.` };
        const data = (await r.json()) as { user?: { id?: number; username?: string; email?: string } };
        return { ok: true, status: 'connected', detail: `Verified ClickUp user ${data.user?.username || 'OK'}.`, email: data.user?.email || '', externalId: String(data.user?.id || '') };
      }
      case 'hubspot': {
        if (!token) return { ok: false, status: 'permission_required', detail: 'Missing HubSpot Private App token.' };
        const r = await fetch('https://api.hubapi.com/crm/v3/objects/contacts?limit=1', {
          headers: { Authorization: `Bearer ${token}` },
          signal: timeout,
        });
        if (!r.ok) return { ok: false, status: 'connection_error', detail: `HubSpot API returned HTTP ${r.status}.` };
        return { ok: true, status: 'connected', detail: 'Verified HubSpot CRM API access.' };
      }
      case 'gitlab': {
        if (!token) return { ok: false, status: 'permission_required', detail: 'Missing GitLab access token.' };
        const rawBase = String(secret.baseUrl || 'https://gitlab.com').trim().replace(/\/+$/, '');
        const safeBase = /^https:\/\/[a-z0-9.-]+$/i.test(rawBase) ? rawBase : 'https://gitlab.com';
        const r = await fetch(`${safeBase}/api/v4/user`, {
          headers: { 'PRIVATE-TOKEN': token },
          signal: timeout,
        });
        if (!r.ok) return { ok: false, status: 'connection_error', detail: `GitLab API returned HTTP ${r.status}.` };
        const data = (await r.json()) as { id?: number; username?: string; email?: string };
        return { ok: true, status: 'connected', detail: `Verified GitLab user @${data.username || 'user'}.`, email: data.email || '', externalId: String(data.id || '') };
      }
      case 'dropbox': {
        if (!token) return { ok: false, status: 'permission_required', detail: 'Missing Dropbox access token.' };
        const r = await fetch('https://api.dropboxapi.com/2/users/get_current_account', {
          method: 'POST',
          headers: { Authorization: `Bearer ${token}` },
          signal: timeout,
        });
        if (!r.ok) return { ok: false, status: 'connection_error', detail: `Dropbox API returned HTTP ${r.status}.` };
        const data = (await r.json()) as { account_id?: string; email?: string };
        return { ok: true, status: 'connected', detail: 'Verified Dropbox account.', email: data.email || '', externalId: data.account_id || '' };
      }
      case 'onedrive': {
        if (!token) return { ok: false, status: 'permission_required', detail: 'Missing Microsoft Graph access token.' };
        const r = await fetch('https://graph.microsoft.com/v1.0/me', {
          headers: { Authorization: `Bearer ${token}` },
          signal: timeout,
        });
        if (!r.ok) return { ok: false, status: 'connection_error', detail: `OneDrive Graph API returned HTTP ${r.status}.` };
        const data = (await r.json()) as { id?: string; mail?: string; userPrincipalName?: string };
        return { ok: true, status: 'connected', detail: 'Verified Microsoft OneDrive account.', email: data.mail || data.userPrincipalName || '', externalId: data.id || '' };
      }
      case 'zoom': {
        if (!token) return { ok: false, status: 'permission_required', detail: 'Missing Zoom OAuth access token.' };
        const r = await fetch('https://api.zoom.us/v2/users/me', {
          headers: { Authorization: `Bearer ${token}` },
          signal: timeout,
        });
        if (!r.ok) return { ok: false, status: 'connection_error', detail: `Zoom API returned HTTP ${r.status}.` };
        const data = (await r.json()) as { id?: string; email?: string };
        return { ok: true, status: 'connected', detail: 'Verified Zoom account.', email: data.email || '', externalId: data.id || '' };
      }
      default: {
        if (!token) {
          return { ok: false, status: 'not_connected', detail: 'No credentials or OAuth token authorized yet.' };
        }
        return { ok: false, status: 'permission_required', detail: `Credential saved encrypted. Live API verification probe for "${integrationId}" requires OAuth consent.` };
      }
    }
  } catch (err) {
    return {
      ok: false,
      status: 'connection_error',
      detail: err instanceof Error ? err.message : 'Network error verifying provider.',
    };
  }
}

async function syncIntegrationStatusFromAccounts(integrationId: string): Promise<void> {
  if (integrationId === 'google_gemini') return;
  const entry = INTEGRATIONS_CATALOG.find((c) => c.id === integrationId);
  if (entry?.authType === 'unsupported') return;

  const accts = await db
    .select({ status: connectedAccounts.status })
    .from(connectedAccounts)
    .where(eq(connectedAccounts.integrationId, integrationId));

  let nextStatus = 'not_connected';
  if (accts.some((a) => a.status === 'connected')) nextStatus = 'connected';
  else if (accts.some((a) => a.status === 'connection_error')) nextStatus = 'connection_error';
  else if (accts.some((a) => a.status === 'permission_required')) nextStatus = 'permission_required';

  await db
    .update(integrations)
    .set({ status: nextStatus, updatedAt: new Date() })
    .where(eq(integrations.id, integrationId));
}

export function createOAuthCallbackHandler() {
  return async (req: Request, res: Response) => {
    const error = typeof req.query.error === 'string' ? req.query.error : undefined;
    const code = typeof req.query.code === 'string' ? req.query.code : undefined;
    const state = typeof req.query.state === 'string' ? req.query.state : undefined;
    const nonce = parseCookieValue(req.headers.cookie, OAUTH_STATE_COOKIE_NAME);

    res.clearCookie(OAUTH_STATE_COOKIE_NAME, {
      httpOnly: true,
      secure: true,
      sameSite: 'none',
      path: '/auth/callback',
    });

    if (error) {
      res.status(400).type('html').send(renderOAuthCallbackHtml(false, error));
      return;
    }

    let check = consumeOAuthPendingState(state, nonce);
    if (!check.ok && state && nonce) {
      try {
        const stateHash = sha256Hex(state);
        const nonceHash = sha256Hex(nonce);
        const [row] = await db
          .delete(oauthPendingStates)
          .where(eq(oauthPendingStates.stateHash, stateHash))
          .returning();
        if (row && row.expiresAt.getTime() > Date.now() && row.nonceHash === nonceHash) {
          check = {
            ok: true,
            provider: row.provider,
            accountName: row.accountName || `${row.provider} Account`,
            initiatedBy: row.initiatedBy || 'owner',
          } as unknown as typeof check;
        }
      } catch {
        // Keep fail-closed check result
      }
    }
    if (!code || !check.ok) {
      res.status(400).type('html').send(renderOAuthCallbackHtml(false, check.ok ? 'Missing code.' : check.error));
      return;
    }

    const cfg = OAUTH_PROVIDER_CONFIG[check.provider];
    if (!cfg) {
      res.status(400).type('html').send(renderOAuthCallbackHtml(false, 'Unsupported OAuth provider.'));
      return;
    }

    const clientId = process.env[cfg.clientIdEnv]?.trim() || '';
    const clientSecret = process.env[cfg.clientSecretEnv]?.trim() || '';
    if (!clientId || !clientSecret) {
      res.status(500).type('html').send(renderOAuthCallbackHtml(false, `${cfg.clientIdEnv} not configured on server.`));
      return;
    }

    try {
      const headers: Record<string, string> = {
        Accept: 'application/json',
        'Content-Type': 'application/x-www-form-urlencoded',
      };
      const bodyParams = new URLSearchParams({
        grant_type: 'authorization_code',
        code,
        redirect_uri: getOAuthRedirectUri('/auth/callback'),
      });
      if (cfg.basicAuth) {
        headers.Authorization = `Basic ${Buffer.from(`${clientId}:${clientSecret}`).toString('base64')}`;
      } else {
        bodyParams.set('client_id', clientId);
        bodyParams.set('client_secret', clientSecret);
      }

      const tokenRes = await fetch(cfg.tokenUrl, { method: 'POST', headers, body: bodyParams, signal: AbortSignal.timeout(10000) });
      const tokenData = (await tokenRes.json()) as {
        access_token?: string;
        refresh_token?: string;
        scope?: string;
        expires_in?: number;
        error?: string;
        bot_id?: string;
      };
      if (!tokenRes.ok || !tokenData.access_token) {
        throw new Error(tokenData.error || 'OAuth token exchange failed.');
      }

      const probe = await runRealConnectionProbe(cfg.integrationId, { accessToken: tokenData.access_token });
      const [acct] = await db
        .insert(connectedAccounts)
        .values({
          integrationId: cfg.integrationId,
          accountName: check.accountName || `${check.provider} Account`,
          accountEmail: probe.email || '',
          externalAccountId: probe.externalId || tokenData.bot_id || '',
          status: probe.ok ? 'connected' : 'permission_required',
          grantedScopes: tokenData.scope ? tokenData.scope.split(/[\s,]+/).filter(Boolean) : [],
          tokenExpiresAt: tokenData.expires_in ? new Date(Date.now() + tokenData.expires_in * 1000) : null,
          connectedAt: new Date(),
          lastActivityAt: new Date(),
          lastError: probe.ok ? '' : probe.detail,
        })
        .returning();

      const encrypted = encryptSecretObject({
        accessToken: tokenData.access_token,
        refreshToken: tokenData.refresh_token || '',
      });
      await db.insert(integrationCredentials).values({
        connectedAccountId: acct.id,
        credentialType: 'oauth2',
        ciphertext: encrypted.ciphertext,
        iv: encrypted.iv,
        authTag: encrypted.authTag,
        keyVersion: encrypted.keyVersion,
        maskedPreview: encrypted.maskedPreview,
      });

      const entry = INTEGRATIONS_CATALOG.find((c) => c.id === cfg.integrationId);
      if (entry && entry.capabilities.length > 0) {
        await db
          .insert(integrationPermissions)
          .values(
            entry.capabilities.map((cap) => ({
              connectedAccountId: acct.id,
              capability: cap,
              isAllowed: true,
              requiresApproval: /send|create|update|delete|upload|manage/i.test(cap),
              allowedRoles: ['owner'],
              updatedBy: 'oauth-callback',
            }))
          )
          .onConflictDoNothing();
      }

      await syncIntegrationStatusFromAccounts(cfg.integrationId);
      await db.insert(integrationActivityLogs).values({
        integrationId: cfg.integrationId,
        connectedAccountId: acct.id,
        actor: 'oauth-callback',
        action: 'OAUTH_CONNECTED',
        status: 'success',
        detail: `Connected ${acct.accountName} via official OAuth 2.0.`,
      });

      res.type('html').send(renderOAuthCallbackHtml(true, `${acct.accountName} connected.`));
    } catch (err) {
      res.status(500).type('html').send(renderOAuthCallbackHtml(false, err instanceof Error ? err.message : 'OAuth exchange failed.'));
    }
  };
}

export function createIntegrationsRouter(requireOwner: RequestHandler): Router {
  const router = Router();

  router.use(async (_req, _res, next) => {
    await ensureAutomationSeed();
    next();
  });

  // List full deduplicated catalog + live status + connected account counts
  router.get('/catalog', requireOwner, async (req, res) => {
    try {
      const category = typeof req.query.category === 'string' ? req.query.category.trim() : '';
      const q = typeof req.query.q === 'string' ? req.query.q.trim().toLowerCase() : '';

      const dbIntegrations = await db.select().from(integrations);
      const dbAccounts = await db
        .select({
          id: connectedAccounts.id,
          integrationId: connectedAccounts.integrationId,
          accountName: connectedAccounts.accountName,
          accountEmail: connectedAccounts.accountEmail,
          status: connectedAccounts.status,
          grantedScopes: connectedAccounts.grantedScopes,
          syncEnabled: connectedAccounts.syncEnabled,
          syncIntervalMinutes: connectedAccounts.syncIntervalMinutes,
          lastSyncAt: connectedAccounts.lastSyncAt,
          lastActivityAt: connectedAccounts.lastActivityAt,
          lastError: connectedAccounts.lastError,
          connectedAt: connectedAccounts.connectedAt,
        })
        .from(connectedAccounts)
        .orderBy(desc(connectedAccounts.createdAt));

      const dbById = new Map(dbIntegrations.map((i) => [i.id, i]));
      const accountsByIntegration = new Map<string, typeof dbAccounts>();
      for (const a of dbAccounts) {
        const list = accountsByIntegration.get(a.integrationId) || [];
        list.push(a);
        accountsByIntegration.set(a.integrationId, list);
      }

      const items = INTEGRATIONS_CATALOG.filter((entry) => {
        if (category && category !== 'all') {
          const matchesPrimary = entry.category === category;
          const matchesSecondary = entry.secondaryCategories?.includes(category as never);
          if (!matchesPrimary && !matchesSecondary) return false;
        }
        if (q) {
          const hay = `${entry.name} ${entry.description} ${entry.capabilities.join(' ')}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      }).map((entry) => {
        const dbRow = dbById.get(entry.id);
        const accounts = accountsByIntegration.get(entry.id) || [];
        const googleReady = isGoogleWorkspaceIntegration(entry.id) && isFirebaseGoogleOAuthConfigured();
        const oauthConfigured =
          googleReady ||
          Boolean(
            entry.envKeys?.clientId &&
              entry.envKeys?.clientSecret &&
              process.env[entry.envKeys.clientId]?.trim() &&
              process.env[entry.envKeys.clientSecret]?.trim()
          );
        return {
          ...entry,
          categoryLabel: INTEGRATION_CATEGORY_LABELS[entry.category],
          status:
            entry.authType === 'unsupported'
              ? 'temporarily_unavailable'
              : entry.id === 'google_gemini'
                ? process.env.GEMINI_API_KEY?.trim()
                  ? 'connected'
                  : 'not_connected'
                : dbRow?.status || 'not_connected',
          isEnabled: dbRow?.isEnabled ?? entry.isOfficiallySupported,
          lastTestedAt: dbRow?.lastTestedAt || null,
          oauthConfigured,
          envConfigured: Boolean(entry.envKeys?.apiKey && process.env[entry.envKeys.apiKey]?.trim()),
          connectedAccounts: accounts,
          connectedCount: accounts.filter((a) => a.status === 'connected').length,
        };
      });

      res.json({
        categories: INTEGRATION_CATEGORY_LABELS,
        integrations: items,
        summary: {
          total: INTEGRATIONS_CATALOG.length,
          connectedApps: new Set(dbAccounts.filter((a) => a.status === 'connected').map((a) => a.integrationId)).size + (process.env.GEMINI_API_KEY?.trim() ? 1 : 0),
          connectedAccounts: dbAccounts.filter((a) => a.status === 'connected').length,
          errors: dbAccounts.filter((a) => a.status === 'connection_error').length,
        },
      });
    } catch (err) {
      console.error('[Integrations] catalog error:', err);
      res.status(500).json({ error: 'Failed to load integrations catalog.' });
    }
  });

  // List all connected accounts (zero raw secrets exposed!)
  router.get('/accounts', requireOwner, async (req, res) => {
    try {
      const integrationId = typeof req.query.integrationId === 'string' ? req.query.integrationId.trim() : '';
      const rows = await db
        .select({
          id: connectedAccounts.id,
          integrationId: connectedAccounts.integrationId,
          accountName: connectedAccounts.accountName,
          accountEmail: connectedAccounts.accountEmail,
          externalAccountId: connectedAccounts.externalAccountId,
          status: connectedAccounts.status,
          grantedScopes: connectedAccounts.grantedScopes,
          syncEnabled: connectedAccounts.syncEnabled,
          syncIntervalMinutes: connectedAccounts.syncIntervalMinutes,
          syncSettings: connectedAccounts.syncSettings,
          lastSyncAt: connectedAccounts.lastSyncAt,
          lastActivityAt: connectedAccounts.lastActivityAt,
          lastError: connectedAccounts.lastError,
          connectedAt: connectedAccounts.connectedAt,
          revokedAt: connectedAccounts.revokedAt,
          credentialType: integrationCredentials.credentialType,
          maskedPreview: integrationCredentials.maskedPreview,
          rotatedAt: integrationCredentials.rotatedAt,
        })
        .from(connectedAccounts)
        .leftJoin(integrationCredentials, eq(integrationCredentials.connectedAccountId, connectedAccounts.id))
        .where(integrationId ? eq(connectedAccounts.integrationId, integrationId) : undefined)
        .orderBy(desc(connectedAccounts.createdAt));

      res.json({ accounts: rows });
    } catch (err) {
      console.error('[Integrations] accounts error:', err);
      res.status(500).json({ error: 'Failed to load connected accounts.' });
    }
  });

  // Create / connect an API-key / token-based account (encrypted AES-256-GCM at rest)
  const connectSchema = z.object({
    integrationId: z.string().min(2).max(60),
    accountName: z.string().min(1).max(120),
    accountEmail: z.string().max(160).optional(),
    credentials: z.record(z.string(), z.string().max(4000)).optional(),
    syncEnabled: z.boolean().optional(),
    syncIntervalMinutes: z.number().int().min(5).max(1440).optional(),
  });

  router.post('/accounts', requireOwner, async (req: AuthReq, res) => {
    const parsed = connectSchema.safeParse(req.body);
    if (!parsed.success) return void res.status(400).json({ error: 'Invalid account payload.' });

    const entry = INTEGRATIONS_CATALOG.find((c) => c.id === parsed.data.integrationId);
    if (!entry) return void res.status(404).json({ error: 'Integration not found in catalog.' });
    if (entry.authType === 'unsupported') {
      return void res.status(400).json({ error: entry.availabilityNote });
    }
    if (entry.authType === 'server_env') {
      return void res.status(400).json({ error: 'This provider is managed server-side via environment secrets.' });
    }

    const creds = parsed.data.credentials || {};
    const hasSecret = Object.values(creds).some((v) => String(v).trim().length > 0);

    try {
      let status = hasSecret ? 'permission_required' : 'not_connected';
      let lastError = '';
      let email = parsed.data.accountEmail || '';
      let externalId = '';

      if (hasSecret) {
        const probe = await runRealConnectionProbe(entry.id, creds);
        status = probe.status;
        lastError = probe.ok ? '' : probe.detail;
        if (probe.email) email = probe.email;
        if (probe.externalId) externalId = probe.externalId;
      }

      const [account] = await db
        .insert(connectedAccounts)
        .values({
          integrationId: entry.id,
          accountName: parsed.data.accountName.trim(),
          accountEmail: email,
          externalAccountId: externalId,
          status,
          grantedScopes: status === 'connected' ? entry.defaultScopes : [],
          syncEnabled: Boolean(parsed.data.syncEnabled),
          syncIntervalMinutes: parsed.data.syncIntervalMinutes || 30,
          lastError,
          connectedBy: req.adminUser?.username || 'owner',
          connectedAt: status === 'connected' ? new Date() : null,
          lastActivityAt: new Date(),
        })
        .returning();

      let maskedPreview = '';
      if (hasSecret) {
        const enc = encryptSecretObject(creds);
        maskedPreview = enc.maskedPreview;
        await db.insert(integrationCredentials).values({
          connectedAccountId: account.id,
          credentialType: entry.authType === 'oauth2' ? 'token' : 'api_key',
          ciphertext: enc.ciphertext,
          iv: enc.iv,
          authTag: enc.authTag,
          keyVersion: enc.keyVersion,
          maskedPreview: enc.maskedPreview,
        });
      }

      // Seed per-capability permissions
      if (entry.capabilities.length > 0) {
        await db
          .insert(integrationPermissions)
          .values(
            entry.capabilities.map((cap) => ({
              connectedAccountId: account.id,
              capability: cap,
              isAllowed: true,
              requiresApproval: /send|create|update|delete|upload/i.test(cap),
              allowedRoles: ['owner'],
              updatedBy: req.adminUser?.username || 'owner',
            }))
          )
          .onConflictDoNothing();
      }

      await syncIntegrationStatusFromAccounts(entry.id);
      await db.insert(integrationActivityLogs).values({
        integrationId: entry.id,
        connectedAccountId: account.id,
        actor: req.adminUser?.username || 'owner',
        action: 'ACCOUNT_CONNECTED',
        status: status === 'connected' ? 'success' : 'warning',
        detail: status === 'connected' ? `Verified and connected "${account.accountName}".` : `Saved "${account.accountName}" (${status}): ${lastError || 'Verification pending.'}`,
      });

      res.status(201).json({
        account: { ...account, maskedPreview },
        verified: status === 'connected',
        message: lastError || 'Connection verified successfully.',
      });
    } catch (err) {
      console.error('[Integrations] connect error:', err);
      res.status(500).json({ error: 'Failed to save connected account.' });
    }
  });

  // Real test connection endpoint
  router.post('/accounts/:id/test', requireOwner, async (req: AuthReq, res) => {
    if (!isValidUuid(req.params.id)) return void res.status(400).json({ error: 'Invalid account ID.' });
    try {
      const [acct] = await db.select().from(connectedAccounts).where(eq(connectedAccounts.id, req.params.id)).limit(1);
      if (!acct) return void res.status(404).json({ error: 'Account not found.' });

      const [cred] = await db
        .select()
        .from(integrationCredentials)
        .where(eq(integrationCredentials.connectedAccountId, acct.id))
        .limit(1);

      const googleTokenHeader = typeof req.headers['x-google-access-token'] === 'string'
        ? req.headers['x-google-access-token'].trim()
        : '';

      if (isGoogleWorkspaceIntegration(acct.integrationId) && !cred) {
        if (!googleTokenHeader) {
          return void res.json({
            ok: false,
            status: 'permission_required',
            needsReauth: true,
            detail: 'Click "Continue with Google" above to refresh your live Google session and test this tool.',
          });
        }
        const gProbe = await runGoogleWorkspaceLiveProbe(acct.integrationId, googleTokenHeader);
        await db
          .update(connectedAccounts)
          .set({
            status: gProbe.status,
            lastError: gProbe.ok ? '' : gProbe.detail,
            lastSyncAt: gProbe.ok ? new Date() : acct.lastSyncAt,
            lastActivityAt: new Date(),
            updatedAt: new Date(),
          })
          .where(eq(connectedAccounts.id, acct.id));
        await syncIntegrationStatusFromAccounts(acct.integrationId);
        await db.insert(integrationSyncLogs).values({
          connectedAccountId: acct.id,
          integrationId: acct.integrationId,
          status: gProbe.ok ? 'success' : 'error',
          recordsProcessed: 0,
          durationMs: 0,
          summary: gProbe.detail,
          errorMessage: gProbe.ok ? '' : gProbe.detail,
        });
        await db.insert(integrationActivityLogs).values({
          integrationId: acct.integrationId,
          connectedAccountId: acct.id,
          actor: req.adminUser?.username || 'owner',
          action: 'TEST_CONNECTION',
          status: gProbe.ok ? 'success' : 'error',
          detail: gProbe.detail,
        });
        return void res.json(gProbe);
      }

      const secret = cred
        ? decryptSecretObject({ ciphertext: cred.ciphertext, iv: cred.iv, authTag: cred.authTag })
        : {};
      const probe = await runRealConnectionProbe(acct.integrationId, secret);

      await db
        .update(connectedAccounts)
        .set({
          status: probe.status,
          lastError: probe.ok ? '' : probe.detail,
          accountEmail: probe.email || acct.accountEmail,
          lastActivityAt: new Date(),
          connectedAt: probe.ok ? acct.connectedAt || new Date() : acct.connectedAt,
          updatedAt: new Date(),
        })
        .where(eq(connectedAccounts.id, acct.id));

      await syncIntegrationStatusFromAccounts(acct.integrationId);
      await db.insert(integrationSyncLogs).values({
        connectedAccountId: acct.id,
        integrationId: acct.integrationId,
        status: probe.ok ? 'success' : 'error',
        recordsProcessed: 0,
        durationMs: 0,
        summary: probe.detail,
        errorMessage: probe.ok ? '' : probe.detail,
      });
      await db.insert(integrationActivityLogs).values({
        integrationId: acct.integrationId,
        connectedAccountId: acct.id,
        actor: req.adminUser?.username || 'owner',
        action: 'TEST_CONNECTION',
        status: probe.ok ? 'success' : 'error',
        detail: probe.detail,
      });

      res.json({ ok: probe.ok, status: probe.status, detail: probe.detail });
    } catch (err) {
      console.error('[Integrations] test error:', err);
      res.status(500).json({ error: 'Connection test failed.' });
    }
  });

  // Server-side live data preview for non-Google connected tools (never leaks decrypted tokens to client)
  router.get('/accounts/:id/live-preview', requireOwner, async (req, res) => {
    if (!isValidUuid(req.params.id)) return void res.status(400).json({ error: 'Invalid account ID.' });
    try {
      const [acct] = await db.select().from(connectedAccounts).where(eq(connectedAccounts.id, req.params.id)).limit(1);
      if (!acct) return void res.status(404).json({ error: 'Connected account not found.' });

      const [cred] = await db
        .select()
        .from(integrationCredentials)
        .where(eq(integrationCredentials.connectedAccountId, acct.id))
        .limit(1);
      if (!cred) {
        return void res.json({ ok: false, summary: '', items: [], error: 'No stored token found for this account.' });
      }

      const secret = decryptSecretObject({ ciphertext: cred.ciphertext, iv: cred.iv, authTag: cred.authTag });
      const token = String(secret.apiKey || secret.accessToken || secret.botToken || '').trim();
      const timeout = AbortSignal.timeout(8000);
      let items: Array<{ id: string; title: string; subtitle: string; meta: string; url?: string }> = [];
      let summary = '';

      switch (acct.integrationId) {
        case 'notion': {
          const r = await fetch('https://api.notion.com/v1/search', {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${token}`,
              'Notion-Version': '2022-06-28',
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({ page_size: 8 }),
            signal: timeout,
          });
          if (!r.ok) throw new Error(`Notion API returned HTTP ${r.status}.`);
          const data = (await r.json()) as { results?: Array<Record<string, unknown>> };
          items = (data.results || []).map((row) => {
            const props = (row.properties || {}) as Record<string, { title?: Array<{ plain_text?: string }> }>;
            const titleArr = Object.values(props).find((p) => Array.isArray(p?.title))?.title;
            const dbTitle = Array.isArray(row.title) ? (row.title as Array<{ plain_text?: string }>)[0]?.plain_text : undefined;
            return {
              id: String(row.id || ''),
              title: titleArr?.[0]?.plain_text || dbTitle || 'Untitled Notion item',
              subtitle: String(row.object || 'page'),
              meta: row.last_edited_time ? new Date(String(row.last_edited_time)).toLocaleDateString() : '',
              url: typeof row.url === 'string' ? row.url : undefined,
            };
          });
          summary = items.length ? `Showing ${items.length} recent Notion page(s)/database(s).` : 'No pages shared with this Notion integration yet.';
          break;
        }
        case 'github': {
          const r = await fetch('https://api.github.com/user/repos?per_page=8&sort=updated', {
            headers: { Authorization: `Bearer ${token}`, Accept: 'application/vnd.github+json', 'User-Agent': 'vectora-crm' },
            signal: timeout,
          });
          if (!r.ok) throw new Error(`GitHub API returned HTTP ${r.status}.`);
          const repos = (await r.json()) as Array<{ id: number; full_name: string; description?: string; html_url?: string; updated_at?: string; private?: boolean }>;
          items = repos.map((repo) => ({
            id: String(repo.id),
            title: repo.full_name,
            subtitle: repo.description || (repo.private ? 'Private repository' : 'Public repository'),
            meta: repo.updated_at ? new Date(repo.updated_at).toLocaleDateString() : '',
            url: repo.html_url,
          }));
          summary = items.length ? `Showing ${items.length} recently updated GitHub repo(s).` : 'No repositories accessible with this token.';
          break;
        }
        case 'slack': {
          const r = await fetch('https://slack.com/api/conversations.list?limit=10&types=public_channel,private_channel', {
            headers: { Authorization: `Bearer ${token}` },
            signal: timeout,
          });
          const data = (await r.json()) as { ok?: boolean; error?: string; channels?: Array<{ id: string; name: string; num_members?: number; is_private?: boolean }> };
          if (!data.ok) throw new Error(`Slack error: ${data.error || 'failed'}`);
          items = (data.channels || []).map((c) => ({
            id: c.id,
            title: `#${c.name}`,
            subtitle: c.is_private ? 'Private channel' : 'Public channel',
            meta: `${c.num_members ?? 0} members`,
          }));
          summary = items.length ? `Showing ${items.length} Slack channel(s).` : 'No channels accessible to this Slack bot yet.';
          break;
        }
        case 'linear': {
          const r = await fetch('https://api.linear.app/graphql', {
            method: 'POST',
            headers: { Authorization: token, 'Content-Type': 'application/json' },
            body: JSON.stringify({ query: '{ issues(first: 8) { nodes { id identifier title url state { name } } } }' }),
            signal: timeout,
          });
          const data = (await r.json()) as { data?: { issues?: { nodes?: Array<{ id: string; identifier: string; title: string; url?: string; state?: { name?: string } }> } } };
          items = (data.data?.issues?.nodes || []).map((n) => ({
            id: n.id,
            title: `${n.identifier} — ${n.title}`,
            subtitle: 'Linear Issue',
            meta: n.state?.name || '',
            url: n.url,
          }));
          summary = items.length ? `Showing ${items.length} Linear issue(s).` : 'No Linear issues found.';
          break;
        }
        case 'airtable': {
          const r = await fetch('https://api.airtable.com/v0/meta/bases', {
            headers: { Authorization: `Bearer ${token}` },
            signal: timeout,
          });
          if (!r.ok) throw new Error(`Airtable API returned HTTP ${r.status}.`);
          const data = (await r.json()) as { bases?: Array<{ id: string; name: string; permissionLevel?: string }> };
          items = (data.bases || []).map((b) => ({
            id: b.id,
            title: b.name,
            subtitle: 'Airtable Base',
            meta: b.permissionLevel || '',
          }));
          summary = items.length ? `Showing ${items.length} Airtable base(s).` : 'No bases shared with this Airtable token.';
          break;
        }
        case 'todoist': {
          const r = await fetch('https://api.todoist.com/rest/v2/projects', {
            headers: { Authorization: `Bearer ${token}` },
            signal: timeout,
          });
          if (!r.ok) throw new Error(`Todoist API returned HTTP ${r.status}.`);
          const rows = (await r.json()) as Array<{ id: string; name: string; url?: string }>;
          items = rows.slice(0, 10).map((p) => ({ id: p.id, title: p.name, subtitle: 'Todoist Project', meta: '', url: p.url }));
          summary = items.length ? `Showing ${items.length} Todoist project(s).` : 'No Todoist projects found.';
          break;
        }
        case 'trello': {
          const keyId = String(secret.keyId || '').trim();
          const r = await fetch(`https://api.trello.com/1/members/me/boards?key=${encodeURIComponent(keyId)}&token=${encodeURIComponent(token)}&fields=name,url`, { signal: timeout });
          if (!r.ok) throw new Error(`Trello API returned HTTP ${r.status}.`);
          const boards = (await r.json()) as Array<{ id: string; name: string; url?: string }>;
          items = boards.slice(0, 10).map((b) => ({ id: b.id, title: b.name, subtitle: 'Trello Board', meta: '', url: b.url }));
          summary = items.length ? `Showing ${items.length} Trello board(s).` : 'No Trello boards found.';
          break;
        }
        case 'asana': {
          const r = await fetch('https://app.asana.com/api/1.0/workspaces', {
            headers: { Authorization: `Bearer ${token}` },
            signal: timeout,
          });
          if (!r.ok) throw new Error(`Asana API returned HTTP ${r.status}.`);
          const data = (await r.json()) as { data?: Array<{ gid: string; name: string }> };
          items = (data.data || []).map((w) => ({ id: w.gid, title: w.name, subtitle: 'Asana Workspace', meta: '' }));
          summary = items.length ? `Showing ${items.length} Asana workspace(s).` : 'No Asana workspaces found.';
          break;
        }
        case 'clickup': {
          const r = await fetch('https://api.clickup.com/api/v2/team', {
            headers: { Authorization: token },
            signal: timeout,
          });
          if (!r.ok) throw new Error(`ClickUp API returned HTTP ${r.status}.`);
          const data = (await r.json()) as { teams?: Array<{ id: string; name: string }> };
          items = (data.teams || []).map((t) => ({ id: t.id, title: t.name, subtitle: 'ClickUp Workspace', meta: '' }));
          summary = items.length ? `Showing ${items.length} ClickUp workspace(s).` : 'No ClickUp workspaces found.';
          break;
        }
        case 'hubspot': {
          const r = await fetch('https://api.hubapi.com/crm/v3/objects/contacts?limit=8&properties=firstname,lastname,email', {
            headers: { Authorization: `Bearer ${token}` },
            signal: timeout,
          });
          if (!r.ok) throw new Error(`HubSpot API returned HTTP ${r.status}.`);
          const data = (await r.json()) as { results?: Array<{ id: string; properties?: { firstname?: string; lastname?: string; email?: string } }> };
          items = (data.results || []).map((c) => ({
            id: c.id,
            title: `${c.properties?.firstname || ''} ${c.properties?.lastname || ''}`.trim() || 'HubSpot Contact',
            subtitle: c.properties?.email || 'No email',
            meta: 'CRM Contact',
          }));
          summary = items.length ? `Showing ${items.length} HubSpot contact(s).` : 'No HubSpot contacts found.';
          break;
        }
        default: {
          const probe = await runRealConnectionProbe(acct.integrationId, secret);
          return void res.json({
            ok: probe.ok,
            summary: probe.detail,
            items: [],
            error: probe.ok ? undefined : probe.detail,
          });
        }
      }

      res.json({ ok: true, summary, items });
    } catch (err) {
      res.json({
        ok: false,
        summary: '',
        items: [],
        error: err instanceof Error ? err.message : 'Failed to fetch live preview.',
      });
    }
  });

  // Update sync settings / account name / rotate credentials
  router.patch('/accounts/:id', requireOwner, async (req: AuthReq, res) => {
    if (!isValidUuid(req.params.id)) return void res.status(400).json({ error: 'Invalid account ID.' });
    try {
      const [acct] = await db.select().from(connectedAccounts).where(eq(connectedAccounts.id, req.params.id)).limit(1);
      if (!acct) return void res.status(404).json({ error: 'Account not found.' });

      const patch: Record<string, unknown> = { updatedAt: new Date() };
      if (typeof req.body?.accountName === 'string' && req.body.accountName.trim()) {
        patch.accountName = req.body.accountName.trim().slice(0, 120);
      }
      if (typeof req.body?.syncEnabled === 'boolean') patch.syncEnabled = req.body.syncEnabled;
      if (typeof req.body?.syncIntervalMinutes === 'number') {
        patch.syncIntervalMinutes = Math.min(1440, Math.max(5, Math.round(req.body.syncIntervalMinutes)));
      }
      if (req.body?.syncSettings && typeof req.body.syncSettings === 'object') {
        patch.syncSettings = req.body.syncSettings;
      }

      if (req.body?.credentials && typeof req.body.credentials === 'object' && Object.keys(req.body.credentials).length > 0) {
        const enc = encryptSecretObject(req.body.credentials as Record<string, unknown>);
        await db
          .insert(integrationCredentials)
          .values({
            connectedAccountId: acct.id,
            credentialType: typeof req.body.credentialType === 'string' ? req.body.credentialType : 'api_key',
            ciphertext: enc.ciphertext,
            iv: enc.iv,
            authTag: enc.authTag,
            keyVersion: enc.keyVersion,
            maskedPreview: enc.maskedPreview,
            rotatedAt: new Date(),
          })
          .onConflictDoUpdate({
            target: integrationCredentials.connectedAccountId,
            set: {
              ciphertext: enc.ciphertext,
              iv: enc.iv,
              authTag: enc.authTag,
              keyVersion: enc.keyVersion,
              maskedPreview: enc.maskedPreview,
              rotatedAt: new Date(),
              updatedAt: new Date(),
            },
          });
      }

      const [updated] = await db.update(connectedAccounts).set(patch).where(eq(connectedAccounts.id, acct.id)).returning();
      res.json({ account: updated });
    } catch (err) {
      console.error('[Integrations] patch error:', err instanceof Error ? err.message : err);
      res.status(500).json({ error: 'Failed to update account settings.' });
    }
  });

  // Disconnect & delete encrypted credentials
  router.delete('/accounts/:id', requireOwner, async (req: AuthReq, res) => {
    if (!isValidUuid(req.params.id)) return void res.status(400).json({ error: 'Invalid account ID.' });
    try {
      const [acct] = await db.select().from(connectedAccounts).where(eq(connectedAccounts.id, req.params.id)).limit(1);
      if (!acct) return void res.status(404).json({ error: 'Account not found.' });

      await db.delete(connectedAccounts).where(eq(connectedAccounts.id, acct.id));
      await syncIntegrationStatusFromAccounts(acct.integrationId);
      await db.insert(integrationActivityLogs).values({
        integrationId: acct.integrationId,
        actor: req.adminUser?.username || 'owner',
        action: 'ACCOUNT_DISCONNECTED',
        status: 'info',
        detail: `Disconnected account "${acct.accountName}" and removed encrypted credentials.`,
      });
      res.json({ ok: true });
    } catch (err) {
      console.error('[Integrations] disconnect error:', err instanceof Error ? err.message : err);
      res.status(500).json({ error: 'Failed to disconnect account.' });
    }
  });

  // Permissions for a connected account (strict boolean validation, fail closed)
  router.get('/accounts/:id/permissions', requireOwner, async (req, res) => {
    if (!isValidUuid(req.params.id)) return void res.status(400).json({ error: 'Invalid account ID.' });
    const rows = await db
      .select()
      .from(integrationPermissions)
      .where(eq(integrationPermissions.connectedAccountId, req.params.id));
    res.json({ permissions: rows });
  });

  router.put('/accounts/:id/permissions/:permId', requireOwner, async (req: AuthReq, res) => {
    if (!isValidUuid(req.params.id) || !isValidUuid(req.params.permId)) {
      return void res.status(400).json({ error: 'Invalid ID.' });
    }
    const permSchema = z.object({
      isAllowed: z.boolean(),
      requiresApproval: z.boolean(),
    });
    const parsed = permSchema.safeParse(req.body);
    if (!parsed.success) {
      return void res.status(400).json({ error: 'Both isAllowed and requiresApproval must be explicit booleans.' });
    }
    const [updated] = await db
      .update(integrationPermissions)
      .set({
        isAllowed: parsed.data.isAllowed,
        requiresApproval: parsed.data.requiresApproval,
        updatedBy: req.adminUser?.username || 'owner',
        updatedAt: new Date(),
      })
      .where(and(eq(integrationPermissions.id, req.params.permId), eq(integrationPermissions.connectedAccountId, req.params.id)))
      .returning();
    if (!updated) return void res.status(404).json({ error: 'Permission record not found.' });
    res.json({ permission: updated });
  });

  // Activity & sync logs
  router.get('/activity', requireOwner, async (req, res) => {
    const integrationId = typeof req.query.integrationId === 'string' ? req.query.integrationId.trim() : '';
    const logs = await db
      .select()
      .from(integrationActivityLogs)
      .where(integrationId ? eq(integrationActivityLogs.integrationId, integrationId) : undefined)
      .orderBy(desc(integrationActivityLogs.createdAt))
      .limit(120);
    const syncLogs = await db
      .select()
      .from(integrationSyncLogs)
      .where(integrationId ? eq(integrationSyncLogs.integrationId, integrationId) : undefined)
      .orderBy(desc(integrationSyncLogs.createdAt))
      .limit(60);
    res.json({ activityLogs: logs, syncLogs });
  });

  // Verify client-side Google Workspace OAuth access token and record authorized tools metadata
  // (No raw Google access tokens are persisted in browser storage or returned to clients.)
  const googleConnectSchema = z.object({
    integrationIds: z.array(z.string().min(2).max(60)).optional(),
    accountLabel: z.string().max(120).optional(),
  });

  router.post('/google-workspace/connect', requireOwner, async (req: AuthReq, res) => {
    const accessToken = typeof req.headers['x-google-access-token'] === 'string'
      ? req.headers['x-google-access-token'].trim()
      : '';
    if (!accessToken) {
      return void res.status(401).json({ error: 'Missing X-Google-Access-Token header.' });
    }

    const parsed = googleConnectSchema.safeParse(req.body || {});
    if (!parsed.success) {
      return void res.status(400).json({ error: 'Invalid request payload.' });
    }

    try {
      const timeout = AbortSignal.timeout(8000);
      const [tokenInfoRes, userInfoRes] = await Promise.all([
        fetch('https://oauth2.googleapis.com/tokeninfo', {
          method: 'POST',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          body: new URLSearchParams({ access_token: accessToken }),
          signal: timeout,
        }),
        fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
          headers: { Authorization: `Bearer ${accessToken}` },
          signal: timeout,
        }),
      ]);

      const tokenInfo = (await tokenInfoRes.json().catch(() => ({}))) as Record<string, unknown>;
      const expectedClientId =
        process.env.GOOGLE_OAUTH_CLIENT_ID?.trim() || getFirebaseGoogleOAuthConfig().clientId || undefined;
      const valid = validateGoogleTokenInfo(tokenInfo, expectedClientId);
      if (!tokenInfoRes.ok || !valid.ok) {
        return void res.status(401).json({
          error: valid.ok ? 'Google token verification failed.' : valid.error,
        });
      }

      const userInfo = userInfoRes.ok
        ? ((await userInfoRes.json().catch(() => ({}))) as { email?: string; name?: string; sub?: string })
        : {};
      const email = (userInfo.email || valid.email || '').trim().toLowerCase();
      const displayName = (parsed.data.accountLabel || userInfo.name || email || 'Google Account').trim().slice(0, 120);
      const externalId = (userInfo.sub || String(tokenInfo.sub || email || '')).trim();
      if (!email) {
        return void res.status(400).json({ error: 'Could not determine verified email from Google token.' });
      }

      const { authorized, missing } = matchAuthorizedGoogleTools(
        valid.grantedScopes,
        parsed.data.integrationIds
      );
      if (authorized.length === 0) {
        return void res.status(403).json({
          error: 'No requested Google Workspace tool permissions were granted. Please accept the permissions and try again.',
          missing,
        });
      }

      const expiresAt = new Date(Date.now() + valid.expiresIn * 1000);
      const encryptedGoogleCred = encryptSecretObject({ accessToken });
      const connectedResults: Array<{ integrationId: string; accountId: string; accountEmail: string }> = [];

      for (const integrationId of authorized) {
        const entry = INTEGRATIONS_CATALOG.find((c) => c.id === integrationId);
        if (!entry) continue;

        const existingRows = await db
          .select()
          .from(connectedAccounts)
          .where(and(eq(connectedAccounts.integrationId, integrationId), eq(connectedAccounts.accountEmail, email)))
          .limit(1);

        let acctId: string;
        if (existingRows.length > 0) {
          const [updated] = await db
            .update(connectedAccounts)
            .set({
              accountName: `${entry.name} (${email})`.slice(0, 120),
              externalAccountId: externalId || existingRows[0].externalAccountId,
              status: 'connected',
              grantedScopes: valid.grantedScopes,
              tokenExpiresAt: expiresAt,
              lastSyncAt: new Date(),
              lastActivityAt: new Date(),
              lastError: '',
              updatedAt: new Date(),
            })
            .where(eq(connectedAccounts.id, existingRows[0].id))
            .returning({ id: connectedAccounts.id });
          acctId = updated.id;
        } else {
          const [inserted] = await db
            .insert(connectedAccounts)
            .values({
              integrationId,
              accountName: `${entry.name} (${email})`.slice(0, 120),
              accountEmail: email,
              externalAccountId: externalId,
              status: 'connected',
              grantedScopes: valid.grantedScopes,
              tokenExpiresAt: expiresAt,
              syncEnabled: true,
              syncIntervalMinutes: 30,
              connectedBy: req.adminUser?.username || displayName || 'owner',
              connectedAt: new Date(),
              lastSyncAt: new Date(),
              lastActivityAt: new Date(),
              lastError: '',
            })
            .returning({ id: connectedAccounts.id });
          acctId = inserted.id;

          if (entry.capabilities.length > 0) {
            await db
              .insert(integrationPermissions)
              .values(
                entry.capabilities.map((cap) => ({
                  connectedAccountId: acctId,
                  capability: cap,
                  isAllowed: true,
                  requiresApproval: /send|create|update|delete|upload|manage/i.test(cap),
                  allowedRoles: ['owner'],
                  updatedBy: req.adminUser?.username || 'owner',
                }))
              )
              .onConflictDoNothing();
          }
        }

        // Persist encrypted access token server-side so automation/MCP connectors can act securely
        await db
          .insert(integrationCredentials)
          .values({
            connectedAccountId: acctId,
            credentialType: 'oauth2',
            ciphertext: encryptedGoogleCred.ciphertext,
            iv: encryptedGoogleCred.iv,
            authTag: encryptedGoogleCred.authTag,
            keyVersion: encryptedGoogleCred.keyVersion,
            maskedPreview: encryptedGoogleCred.maskedPreview,
            rotatedAt: new Date(),
          })
          .onConflictDoUpdate({
            target: integrationCredentials.connectedAccountId,
            set: {
              credentialType: 'oauth2',
              ciphertext: encryptedGoogleCred.ciphertext,
              iv: encryptedGoogleCred.iv,
              authTag: encryptedGoogleCred.authTag,
              keyVersion: encryptedGoogleCred.keyVersion,
              maskedPreview: encryptedGoogleCred.maskedPreview,
              rotatedAt: new Date(),
              updatedAt: new Date(),
            },
          });

        await syncIntegrationStatusFromAccounts(integrationId);
        await db.insert(integrationActivityLogs).values({
          integrationId,
          connectedAccountId: acctId,
          actor: req.adminUser?.username || email,
          action: 'GOOGLE_WORKSPACE_CONNECTED',
          status: 'success',
          detail: `Verified direct Google login for ${email} (${entry.name}).`,
        });

        connectedResults.push({ integrationId, accountId: acctId, accountEmail: email });
      }

      res.json({
        ok: true,
        email,
        displayName,
        connectedTools: connectedResults,
        missingTools: missing,
        grantedScopes: valid.grantedScopes,
      });
    } catch (err) {
      console.error('[Integrations] google-workspace/connect error:', err instanceof Error ? err.message : err);
      res.status(500).json({ error: 'Failed to verify Google Workspace connection.' });
    }
  });

  // Start 3P OAuth 2.0 popup flow (persists state in DB + memory fallback)
  router.get('/oauth/:provider/start', requireOwner, async (req: AuthReq, res) => {
    const provider = req.params.provider.toLowerCase();
    const cfg = OAUTH_PROVIDER_CONFIG[provider];
    if (!cfg) {
      return void res.status(400).json({ error: `OAuth flow is not configured for "${provider}".` });
    }
    const clientId = process.env[cfg.clientIdEnv]?.trim();
    if (!clientId) {
      return void res.status(400).json({
        error: `${cfg.clientIdEnv} is not configured in server secrets. Add ${cfg.clientIdEnv} & ${cfg.clientSecretEnv} or use an API token.`,
      });
    }

    const accountName = typeof req.query.accountName === 'string' ? req.query.accountName.slice(0, 120) : `${provider} Account`;
    const initiatedBy = req.adminUser?.username || 'owner';
    const { state, nonce } = createOAuthPendingState(provider, accountName, initiatedBy);

    try {
      await db.delete(oauthPendingStates).where(lt(oauthPendingStates.expiresAt, new Date()));
      await db.insert(oauthPendingStates).values({
        stateHash: sha256Hex(state),
        nonceHash: sha256Hex(nonce),
        provider,
        accountName,
        initiatedBy,
        expiresAt: new Date(Date.now() + 10 * 60 * 1000),
      });
    } catch {
      // In-memory state map still protects single-instance flows
    }

    res.cookie(OAUTH_STATE_COOKIE_NAME, nonce, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: process.env.NODE_ENV === 'production' ? 'none' : 'lax',
      path: '/auth/callback',
      maxAge: 10 * 60 * 1000,
    });

    const params = new URLSearchParams({
      client_id: clientId,
      redirect_uri: getOAuthRedirectUri('/auth/callback'),
      response_type: 'code',
      state,
    });
    if (cfg.scope) params.set('scope', cfg.scope);
    if (provider === 'notion') params.set('owner', 'user');
    if (provider === 'dropbox') params.set('token_access_type', 'offline');

    res.json({ url: `${cfg.authorizeUrl}?${params.toString()}` });
  });

  // Bulk health check across connected accounts
  router.post('/health-check', requireOwner, async (_req, res) => {
    try {
      const accts = await db.select().from(connectedAccounts).limit(50);
      const results: Array<{ id: string; integrationId: string; accountName: string; ok: boolean; status: string; detail: string }> = [];
      for (const acct of accts) {
        if (acct.tokenExpiresAt && acct.tokenExpiresAt.getTime() < Date.now()) {
          results.push({ id: acct.id, integrationId: acct.integrationId, accountName: acct.accountName, ok: false, status: 'permission_required', detail: 'Token expired. Reconnect account.' });
          await db.update(connectedAccounts).set({ status: 'permission_required', lastError: 'Token expired.', updatedAt: new Date() }).where(eq(connectedAccounts.id, acct.id));
          continue;
        }
        const [cred] = await db
          .select()
          .from(integrationCredentials)
          .where(eq(integrationCredentials.connectedAccountId, acct.id))
          .limit(1);
        if (!cred) {
          results.push({ id: acct.id, integrationId: acct.integrationId, accountName: acct.accountName, ok: false, status: 'not_connected', detail: 'No stored credential.' });
          continue;
        }
        if (isGoogleWorkspaceIntegration(acct.integrationId)) {
          const secret = decryptSecretObject({ ciphertext: cred.ciphertext, iv: cred.iv, authTag: cred.authTag });
          const gProbe = await runGoogleWorkspaceLiveProbe(acct.integrationId, String(secret.accessToken || ''));
          results.push({ id: acct.id, integrationId: acct.integrationId, accountName: acct.accountName, ok: gProbe.ok, status: gProbe.status, detail: gProbe.detail });
          await db.update(connectedAccounts).set({ status: gProbe.status, lastError: gProbe.ok ? '' : gProbe.detail, lastActivityAt: new Date(), updatedAt: new Date() }).where(eq(connectedAccounts.id, acct.id));
        } else {
          const secret = decryptSecretObject({ ciphertext: cred.ciphertext, iv: cred.iv, authTag: cred.authTag });
          const probe = await runRealConnectionProbe(acct.integrationId, secret);
          results.push({ id: acct.id, integrationId: acct.integrationId, accountName: acct.accountName, ok: probe.ok, status: probe.status, detail: probe.detail });
          await db.update(connectedAccounts).set({ status: probe.status, lastError: probe.ok ? '' : probe.detail, lastActivityAt: new Date(), updatedAt: new Date() }).where(eq(connectedAccounts.id, acct.id));
        }
        await syncIntegrationStatusFromAccounts(acct.integrationId);
      }
      res.json({ checkedAt: new Date().toISOString(), count: results.length, healthy: results.filter((r) => r.ok).length, results });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Health check failed.' });
    }
  });

  // Export safe config snapshot (zero secrets)
  router.get('/export-config', requireOwner, async (_req, res) => {
    const rows = await db
      .select({
        id: integrations.id,
        name: integrations.name,
        category: integrations.category,
        status: integrations.status,
        isEnabled: integrations.isEnabled,
      })
      .from(integrations);
    res.json({
      exportedAt: new Date().toISOString(),
      containsSecrets: false,
      integrations: rows,
    });
  });

  return router;
}

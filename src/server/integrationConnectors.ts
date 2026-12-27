import { GoogleGenAI } from '@google/genai';
import { eq } from 'drizzle-orm';
import { db } from '../db/index.ts';
import { connectedAccounts, integrationCredentials, integrationActivityLogs } from '../db/schema.ts';
import { decryptSecretObject, redactSecrets } from './cryptoVault.ts';
import { safeFetchOutbound } from './ssrfGuard.ts';

export interface LoadedIntegrationAccount {
  account: typeof connectedAccounts.$inferSelect;
  secret: Record<string, unknown>;
}

export async function loadConnectedAccount(
  integrationId: string,
  accountId?: string | null
): Promise<LoadedIntegrationAccount | null> {
  const rows = accountId
    ? await db.select().from(connectedAccounts).where(eq(connectedAccounts.id, accountId)).limit(1)
    : await db.select().from(connectedAccounts).where(eq(connectedAccounts.integrationId, integrationId)).limit(5);

  const account = rows.find((r) => r.status === 'connected' && (!integrationId || r.integrationId === integrationId));
  if (!account) return null;

  const [cred] = await db
    .select()
    .from(integrationCredentials)
    .where(eq(integrationCredentials.connectedAccountId, account.id))
    .limit(1);

  if (!cred) {
    return { account, secret: {} };
  }
  const secret = decryptSecretObject({
    ciphertext: cred.ciphertext,
    iv: cred.iv,
    authTag: cred.authTag,
    keyVersion: cred.keyVersion,
  });
  return { account, secret };
}

async function logConnectorActivity(
  account: typeof connectedAccounts.$inferSelect,
  action: string,
  status: 'info' | 'success' | 'warning' | 'error',
  detail: string
) {
  await db
    .insert(integrationActivityLogs)
    .values({
      integrationId: account.integrationId,
      connectedAccountId: account.id,
      actor: 'titan-connector',
      action,
      status,
      detail: redactSecrets(detail).slice(0, 500),
    })
    .catch(() => undefined);
}

// =============================================================================
// GMAIL CONNECTOR (Real REST API via OAuth Access Token)
// =============================================================================
export async function executeGmailSearch(query: string, maxResults = 10, accountId?: string | null) {
  const loaded = await loadConnectedAccount('gmail', accountId);
  const accessToken = String(loaded?.secret.accessToken || '').trim();
  if (!loaded || !accessToken) {
    return {
      ok: false,
      status: 'not_connected',
      error: 'Gmail account with OAuth accessToken is not connected. Connect Gmail in Integrations Hub.',
    };
  }
  const url = `https://gmail.googleapis.com/gmail/v1/users/me/messages?maxResults=${Math.min(Math.max(maxResults, 1), 25)}&q=${encodeURIComponent(query || 'in:inbox')}`;
  const res = await safeFetchOutbound(url, {
    method: 'GET',
    headers: { Authorization: `Bearer ${accessToken}`, Accept: 'application/json' },
    timeoutMs: 10_000,
    allowHttp: false,
  });
  const data = (await res.json().catch(() => ({}))) as { messages?: Array<{ id: string; threadId: string }>; error?: { message?: string } };
  if (!res.ok) {
    await logConnectorActivity(loaded.account, 'gmail.search', 'error', data.error?.message || `HTTP ${res.status}`);
    return { ok: false, status: 'api_error', error: redactSecrets(data.error?.message || `Gmail HTTP ${res.status}`) };
  }
  await logConnectorActivity(loaded.account, 'gmail.search', 'success', `Searched "${query}" (${data.messages?.length ?? 0} messages).`);
  return { ok: true, status: 'ok', messages: data.messages || [], accountName: loaded.account.accountName };
}

export async function executeGmailSend(
  input: { to: string; subject: string; body: string },
  accountId?: string | null
) {
  const loaded = await loadConnectedAccount('gmail', accountId);
  const accessToken = String(loaded?.secret.accessToken || '').trim();
  if (!loaded || !accessToken) {
    return {
      ok: false,
      status: 'not_connected',
      error: 'Gmail account with send-enabled OAuth token is not connected. Connect Gmail in Integrations Hub.',
    };
  }
  const safeTo = input.to.replace(/[\r\n]/g, '').trim();
  const safeSubject = `=?UTF-8?B?${Buffer.from(input.subject.replace(/[\r\n]/g, ' ').trim(), 'utf8').toString('base64')}?=`;
  const rfc2822 = [
    `To: ${safeTo}`,
    `Subject: ${safeSubject}`,
    'MIME-Version: 1.0',
    'Content-Type: text/plain; charset="UTF-8"',
    '',
    input.body,
  ].join('\r\n');
  const raw = Buffer.from(rfc2822, 'utf8').toString('base64url');

  const res = await safeFetchOutbound('https://gmail.googleapis.com/gmail/v1/users/me/messages/send', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ raw }),
    timeoutMs: 12_000,
    allowHttp: false,
  });
  const data = (await res.json().catch(() => ({}))) as { id?: string; threadId?: string; error?: { message?: string } };
  if (!res.ok) {
    await logConnectorActivity(loaded.account, 'gmail.send', 'error', data.error?.message || `HTTP ${res.status}`);
    return { ok: false, status: 'api_error', error: redactSecrets(data.error?.message || `Gmail send HTTP ${res.status}`) };
  }
  await logConnectorActivity(loaded.account, 'gmail.send', 'success', `Sent email to ${safeTo} (id: ${data.id || 'n/a'}).`);
  return { ok: true, status: 'sent', messageId: data.id, threadId: data.threadId };
}

// =============================================================================
// GOOGLE CALENDAR CONNECTOR
// =============================================================================
export async function executeCalendarCreateEvent(
  input: { summary: string; startIso: string; endIso: string; description?: string; attendees?: string[] },
  accountId?: string | null
) {
  const loaded = await loadConnectedAccount('google_calendar', accountId);
  const accessToken = String(loaded?.secret.accessToken || '').trim();
  if (!loaded || !accessToken) {
    return {
      ok: false,
      status: 'not_connected',
      error: 'Google Calendar account with OAuth token is not connected.',
    };
  }
  const res = await safeFetchOutbound('https://www.googleapis.com/calendar/v3/calendars/primary/events', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      summary: input.summary,
      description: input.description || '',
      start: { dateTime: input.startIso },
      end: { dateTime: input.endIso },
      attendees: (input.attendees || []).filter(Boolean).map((email) => ({ email })),
    }),
    timeoutMs: 12_000,
    allowHttp: false,
  });
  const data = (await res.json().catch(() => ({}))) as { id?: string; htmlLink?: string; error?: { message?: string } };
  if (!res.ok) {
    await logConnectorActivity(loaded.account, 'calendar.create_event', 'error', data.error?.message || `HTTP ${res.status}`);
    return { ok: false, status: 'api_error', error: redactSecrets(data.error?.message || `Calendar HTTP ${res.status}`) };
  }
  await logConnectorActivity(loaded.account, 'calendar.create_event', 'success', `Created event "${input.summary}".`);
  return { ok: true, status: 'created', eventId: data.id, htmlLink: data.htmlLink };
}

// =============================================================================
// GITHUB CONNECTOR
// =============================================================================
export async function executeGitHubListRepos(limit = 10, accountId?: string | null) {
  const loaded = await loadConnectedAccount('github', accountId);
  const token = String(loaded?.secret.accessToken || loaded?.secret.apiKey || loaded?.secret.personalAccessToken || '').trim();
  if (!loaded || !token) {
    return {
      ok: false,
      status: 'not_connected',
      error: 'GitHub account token is not connected in Integrations Hub.',
    };
  }
  const res = await safeFetchOutbound(`https://api.github.com/user/repos?sort=updated&per_page=${Math.min(Math.max(limit, 1), 30)}`, {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: 'application/vnd.github+json',
      'User-Agent': 'TitanOS-CRM/2.0',
    },
    timeoutMs: 10_000,
    allowHttp: false,
  });
  const data = (await res.json().catch(() => ([]))) as Array<{ id: number; full_name: string; private: boolean; html_url: string; updated_at: string }> | { message?: string };
  if (!res.ok || !Array.isArray(data)) {
    const errMsg = !Array.isArray(data) && data?.message ? data.message : `GitHub HTTP ${res.status}`;
    await logConnectorActivity(loaded.account, 'github.list_repos', 'error', errMsg);
    return { ok: false, status: 'api_error', error: redactSecrets(errMsg) };
  }
  await logConnectorActivity(loaded.account, 'github.list_repos', 'success', `Listed ${data.length} repositories.`);
  return {
    ok: true,
    status: 'ok',
    repositories: data.map((r) => ({
      id: r.id,
      fullName: r.full_name,
      private: r.private,
      url: r.html_url,
      updatedAt: r.updated_at,
    })),
  };
}

// =============================================================================
// NOTION CONNECTOR
// =============================================================================
export async function executeNotionCreatePage(
  input: { parentDatabaseId: string; title: string; content?: string },
  accountId?: string | null
) {
  const loaded = await loadConnectedAccount('notion', accountId);
  const token = String(loaded?.secret.accessToken || loaded?.secret.apiKey || loaded?.secret.botToken || '').trim();
  if (!loaded || !token) {
    return { ok: false, status: 'not_connected', error: 'Notion integration token is not connected.' };
  }
  const res = await safeFetchOutbound('https://api.notion.com/v1/pages', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Notion-Version': '2022-06-28',
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      parent: { database_id: input.parentDatabaseId },
      properties: {
        Name: { title: [{ text: { content: input.title.slice(0, 200) } }] },
      },
      children: input.content
        ? [{ object: 'block', type: 'paragraph', paragraph: { rich_text: [{ type: 'text', text: { content: input.content.slice(0, 1800) } }] } }]
        : [],
    }),
    timeoutMs: 12_000,
    allowHttp: false,
  });
  const data = (await res.json().catch(() => ({}))) as { id?: string; url?: string; message?: string };
  if (!res.ok) {
    await logConnectorActivity(loaded.account, 'notion.create_page', 'error', data.message || `HTTP ${res.status}`);
    return { ok: false, status: 'api_error', error: redactSecrets(data.message || `Notion HTTP ${res.status}`) };
  }
  await logConnectorActivity(loaded.account, 'notion.create_page', 'success', `Created page "${input.title}".`);
  return { ok: true, status: 'created', pageId: data.id, url: data.url };
}

// =============================================================================
// MULTI-PROVIDER AI COMPLETION ROUTER (Gemini, OpenAI, Anthropic)
// =============================================================================
export const ALLOWED_AI_MODELS = new Set([
  'gemini-helium',
  'gemini-2.5-flash',
  'gemini-2.5-pro',
  'gpt-4o-mini',
  'gpt-4o',
  'claude-3-5-sonnet-latest',
  'claude-3-5-haiku-latest',
]);

export async function runMultiProviderAiText(input: {
  prompt: string;
  systemInstruction?: string;
  model?: string;
  timeoutMs?: number;
}): Promise<{ ok: boolean; text: string; provider: string; modelUsed: string; error?: string }> {
  const model = (input.model || 'gemini-helium').trim();
  const timeoutMs = Math.min(Math.max(input.timeoutMs ?? 15_000, 2000), 30_000);

  // OpenAI route
  if (model.startsWith('gpt-')) {
    const loaded = await loadConnectedAccount('openai');
    const apiKey = String(loaded?.secret.apiKey || process.env.OPENAI_API_KEY || '').trim();
    if (!apiKey) {
      return { ok: false, text: '', provider: 'openai', modelUsed: model, error: 'OpenAI API key is not configured.' };
    }
    const res = await safeFetchOutbound('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model,
        messages: [
          ...(input.systemInstruction ? [{ role: 'system', content: input.systemInstruction }] : []),
          { role: 'user', content: input.prompt },
        ],
      }),
      timeoutMs,
      allowHttp: false,
    });
    const data = (await res.json().catch(() => ({}))) as { choices?: Array<{ message?: { content?: string } }>; error?: { message?: string } };
    if (!res.ok) {
      return { ok: false, text: '', provider: 'openai', modelUsed: model, error: redactSecrets(data.error?.message || `OpenAI HTTP ${res.status}`) };
    }
    return { ok: true, text: data.choices?.[0]?.message?.content?.trim() || '', provider: 'openai', modelUsed: model };
  }

  // Anthropic route
  if (model.startsWith('claude-')) {
    const loaded = await loadConnectedAccount('anthropic');
    const apiKey = String(loaded?.secret.apiKey || process.env.ANTHROPIC_API_KEY || '').trim();
    if (!apiKey) {
      return { ok: false, text: '', provider: 'anthropic', modelUsed: model, error: 'Anthropic API key is not configured.' };
    }
    const res = await safeFetchOutbound('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'x-api-key': apiKey,
        'anthropic-version': '2023-06-01',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model,
        max_tokens: 1024,
        ...(input.systemInstruction ? { system: input.systemInstruction } : {}),
        messages: [{ role: 'user', content: input.prompt }],
      }),
      timeoutMs,
      allowHttp: false,
    });
    const data = (await res.json().catch(() => ({}))) as { content?: Array<{ text?: string }>; error?: { message?: string } };
    if (!res.ok) {
      return { ok: false, text: '', provider: 'anthropic', modelUsed: model, error: redactSecrets(data.error?.message || `Anthropic HTTP ${res.status}`) };
    }
    return { ok: true, text: data.content?.[0]?.text?.trim() || '', provider: 'anthropic', modelUsed: model };
  }

  // Gemini route (default)
  const loadedGemini = await loadConnectedAccount('google_gemini');
  const geminiKey = String(loadedGemini?.secret.apiKey || process.env.GEMINI_API_KEY || '').trim();
  if (!geminiKey) {
    return { ok: false, text: '', provider: 'google_gemini', modelUsed: model, error: 'GEMINI_API_KEY is not configured.' };
  }
  const safeModel = ALLOWED_AI_MODELS.has(model) ? model : 'gemini-helium';
  try {
    const ai = new GoogleGenAI({ apiKey: geminiKey });
    const interaction = await Promise.race([
      ai.interactions.create({
        model: safeModel,
        ...(input.systemInstruction ? { system_instruction: input.systemInstruction } : {}),
        input: input.prompt,
        store: false,
      }),
      new Promise<never>((_, reject) => setTimeout(() => reject(new Error('Gemini request timed out.')), timeoutMs)),
    ]);
    return { ok: true, text: (interaction.output_text || '').trim(), provider: 'google_gemini', modelUsed: safeModel };
  } catch (err) {
    return {
      ok: false,
      text: '',
      provider: 'google_gemini',
      modelUsed: safeModel,
      error: redactSecrets(err instanceof Error ? err.message : 'Gemini call failed'),
    };
  }
}

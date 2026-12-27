import { eq } from 'drizzle-orm';
import { db } from '../db/index.ts';
import { externalMcpServers } from '../db/schema.ts';
import { decryptSecretObject, encryptSecretObject, redactSecrets } from './cryptoVault.ts';
import { safeFetchOutbound } from './ssrfGuard.ts';

export interface ExternalMcpTool {
  name: string;
  description?: string;
  inputSchema?: Record<string, unknown>;
}

async function sendExternalMcpRpc(
  server: typeof externalMcpServers.$inferSelect,
  method: string,
  params: Record<string, unknown> = {}
): Promise<{ ok: boolean; result?: unknown; error?: string; statusCode?: number }> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    Accept: 'application/json, text/event-stream',
    'User-Agent': 'TitanOS-MCP-Client/2.0',
  };

  if (server.authType !== 'none' && server.secretCiphertext && server.secretIv && server.secretAuthTag) {
    try {
      const secret = decryptSecretObject({
        ciphertext: server.secretCiphertext,
        iv: server.secretIv,
        authTag: server.secretAuthTag,
      });
      const token = String(secret.token || secret.apiKey || '').trim();
      if (token) {
        if (server.authType === 'bearer') headers.Authorization = `Bearer ${token}`;
        else headers['X-API-Key'] = token;
      }
    } catch {
      return { ok: false, error: 'Failed to decrypt server credentials.' };
    }
  }

  try {
    const res = await safeFetchOutbound(server.endpointUrl, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        jsonrpc: '2.0',
        id: `titan-${Date.now()}`,
        method,
        params,
      }),
      timeoutMs: 12_000,
      maxRedirects: 0,
    });
    const text = await res.text();
    if (!res.ok) {
      return {
        ok: false,
        statusCode: res.status,
        error: redactSecrets(`External MCP HTTP ${res.status}: ${text.slice(0, 240)}`),
      };
    }
    const parsed = JSON.parse(text) as { result?: unknown; error?: { message?: string } };
    if (parsed.error) {
      return {
        ok: false,
        statusCode: res.status,
        error: redactSecrets(parsed.error.message || 'External MCP RPC error'),
      };
    }
    return { ok: true, statusCode: res.status, result: parsed.result };
  } catch (err) {
    return {
      ok: false,
      error: redactSecrets(err instanceof Error ? err.message : 'External MCP connection failed'),
    };
  }
}

export async function pingAndDiscoverExternalMcp(serverId: string): Promise<{
  ok: boolean;
  status: string;
  tools: ExternalMcpTool[];
  error?: string;
}> {
  const [server] = await db
    .select()
    .from(externalMcpServers)
    .where(eq(externalMcpServers.id, serverId))
    .limit(1);
  if (!server) {
    return { ok: false, status: 'error', tools: [], error: 'External MCP server not found.' };
  }

  const initRes = await sendExternalMcpRpc(server, 'initialize', {
    protocolVersion: '2025-03-26',
    clientInfo: { name: 'Project Titan OS', version: '2.0.0' },
    capabilities: {},
  });
  if (!initRes.ok) {
    await db
      .update(externalMcpServers)
      .set({
        status: 'error',
        lastPingAt: new Date(),
        lastError: initRes.error || 'Initialization failed',
        updatedAt: new Date(),
      })
      .where(eq(externalMcpServers.id, serverId));
    return { ok: false, status: 'error', tools: [], error: initRes.error };
  }

  const listRes = await sendExternalMcpRpc(server, 'tools/list', {});
  const rawTools = Array.isArray((listRes.result as { tools?: unknown[] })?.tools)
    ? ((listRes.result as { tools: ExternalMcpTool[] }).tools)
    : [];

  const sanitizedTools = rawTools
    .filter((t) => t && typeof t.name === 'string')
    .slice(0, 100)
    .map((t) => ({
      name: t.name.slice(0, 120),
      description: String(t.description || '').slice(0, 400),
      inputSchema: (t.inputSchema && typeof t.inputSchema === 'object' ? t.inputSchema : {}) as Record<string, unknown>,
    }));

  await db
    .update(externalMcpServers)
    .set({
      status: listRes.ok ? 'connected' : 'error',
      cachedTools: sanitizedTools,
      lastPingAt: new Date(),
      lastError: listRes.ok ? '' : listRes.error || 'tools/list failed',
      updatedAt: new Date(),
    })
    .where(eq(externalMcpServers.id, serverId));

  return {
    ok: listRes.ok,
    status: listRes.ok ? 'connected' : 'error',
    tools: sanitizedTools,
    error: listRes.ok ? undefined : listRes.error,
  };
}

export async function callExternalMcpTool(
  serverId: string,
  toolName: string,
  args: Record<string, unknown>
): Promise<{ ok: boolean; result?: unknown; error?: string }> {
  const [server] = await db
    .select()
    .from(externalMcpServers)
    .where(eq(externalMcpServers.id, serverId))
    .limit(1);
  if (!server || !server.isEnabled) {
    return { ok: false, error: 'External MCP server not found or disabled.' };
  }
  const res = await sendExternalMcpRpc(server, 'tools/call', {
    name: toolName,
    arguments: args,
  });
  return res.ok ? { ok: true, result: res.result } : { ok: false, error: res.error };
}

export function encryptExternalMcpSecret(token: string) {
  return encryptSecretObject({ token: token.trim() });
}

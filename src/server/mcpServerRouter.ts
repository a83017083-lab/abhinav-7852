import type { Request, RequestHandler, Response } from 'express';
import { Router } from 'express';
import { and, desc, eq, ilike, isNull, or, sql } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '../db/index.ts';
import {
  automationConnections,
  automationExecutions,
  automationExecutionSteps,
  automationNodes,
  automationWorkflows,
  clients,
  connectedAccounts,
  integrations,
  leads,
  mcpClients,
  mcpExecutionLogs,
  mcpServers,
  mcpTools,
  projects,
  services,
  tasks,
} from '../db/schema.ts';
import { generateApiKey, generateEntityCode, hashApiKey } from './crmHelpers.ts';
import { ensureAutomationSeed, executeWorkflow } from './automationEngine.ts';
import { redactSecrets } from './cryptoVault.ts';

const MCP_PROTOCOL_VERSION = '2025-03-26';

// Lightweight per-client sliding-window rate limiter
const rateWindows = new Map<string, { count: number; resetAt: number }>();

function checkClientRateLimit(clientId: string, maxPerMinute: number): boolean {
  const now = Date.now();
  const win = rateWindows.get(clientId);
  if (!win || win.resetAt <= now) {
    rateWindows.set(clientId, { count: 1, resetAt: now + 60_000 });
    return true;
  }
  if (win.count >= maxPerMinute) return false;
  win.count += 1;
  return true;
}

function isValidUuid(id: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);
}

async function executeMcpToolCall(
  toolName: string,
  args: Record<string, unknown>,
  actor: string
): Promise<{ content: Array<{ type: 'text'; text: string }>; isError?: boolean; data?: unknown }> {
  const limit = Math.min(Math.max(Number(args.limit || 20), 1), 100);

  switch (toolName) {
    case 'get_leads': {
      const conds = [isNull(leads.deletedAt)];
      if (typeof args.status === 'string' && args.status.trim()) conds.push(eq(leads.status, args.status.trim()));
      if (typeof args.priority === 'string' && args.priority.trim()) conds.push(eq(leads.priority, args.priority.trim()));
      const rows = await db
        .select({
          id: leads.id,
          leadCode: leads.leadCode,
          fullName: leads.fullName,
          email: leads.email,
          companyName: leads.companyName,
          requiredService: leads.requiredService,
          status: leads.status,
          priority: leads.priority,
          source: leads.source,
          createdAt: leads.createdAt,
        })
        .from(leads)
        .where(and(...conds))
        .orderBy(desc(leads.createdAt))
        .limit(limit);
      return { content: [{ type: 'text', text: JSON.stringify({ leads: rows, count: rows.length }) }], data: rows };
    }

    case 'get_lead_by_id': {
      const id = String(args.id || '');
      if (!isValidUuid(id)) return { isError: true, content: [{ type: 'text', text: 'Invalid lead UUID.' }] };
      const [row] = await db.select().from(leads).where(and(eq(leads.id, id), isNull(leads.deletedAt))).limit(1);
      if (!row) return { isError: true, content: [{ type: 'text', text: 'Lead not found.' }] };
      return { content: [{ type: 'text', text: JSON.stringify(row) }], data: row };
    }

    case 'search_leads': {
      const q = String(args.query || '').trim();
      if (!q) return { isError: true, content: [{ type: 'text', text: 'Missing search query.' }] };
      const rows = await db
        .select({
          id: leads.id,
          leadCode: leads.leadCode,
          fullName: leads.fullName,
          email: leads.email,
          companyName: leads.companyName,
          requiredService: leads.requiredService,
          status: leads.status,
          priority: leads.priority,
        })
        .from(leads)
        .where(
          and(
            isNull(leads.deletedAt),
            or(
              ilike(leads.fullName, `%${q}%`),
              ilike(leads.email, `%${q}%`),
              ilike(leads.companyName, `%${q}%`),
              ilike(leads.requiredService, `%${q}%`)
            )
          )
        )
        .orderBy(desc(leads.createdAt))
        .limit(limit);
      return { content: [{ type: 'text', text: JSON.stringify({ leads: rows, count: rows.length }) }], data: rows };
    }

    case 'create_lead': {
      const fullName = String(args.fullName || '').trim();
      const email = String(args.email || '').trim().toLowerCase();
      if (!fullName || !email.includes('@')) {
        return { isError: true, content: [{ type: 'text', text: 'Valid fullName and email are required.' }] };
      }
      const [created] = await db
        .insert(leads)
        .values({
          leadCode: generateEntityCode('LD'),
          fullName: fullName.slice(0, 120),
          email: email.slice(0, 160),
          phone: String(args.phone || '').slice(0, 40),
          companyName: String(args.companyName || '').slice(0, 120),
          requiredService: String(args.requiredService || '').slice(0, 120),
          budgetRange: String(args.budgetRange || '').slice(0, 80),
          projectDescription: String(args.projectDescription || '').slice(0, 2000),
          source: `mcp:${actor}`,
          status: 'new',
          priority: 'medium',
        })
        .returning({ id: leads.id, leadCode: leads.leadCode, fullName: leads.fullName, email: leads.email });
      return { content: [{ type: 'text', text: JSON.stringify({ created }) }], data: created };
    }

    case 'update_lead': {
      const id = String(args.id || '');
      if (!isValidUuid(id)) return { isError: true, content: [{ type: 'text', text: 'Invalid lead UUID.' }] };
      const patch: Record<string, unknown> = { updatedAt: new Date() };
      if (typeof args.status === 'string') patch.status = args.status.trim();
      if (typeof args.priority === 'string') patch.priority = args.priority.trim();
      if (typeof args.notes === 'string') patch.notes = args.notes.slice(0, 2000);
      const [updated] = await db.update(leads).set(patch).where(eq(leads.id, id)).returning({ id: leads.id, status: leads.status, priority: leads.priority });
      if (!updated) return { isError: true, content: [{ type: 'text', text: 'Lead not found.' }] };
      return { content: [{ type: 'text', text: JSON.stringify({ updated }) }], data: updated };
    }

    case 'get_clients': {
      const rows = await db
        .select({ id: clients.id, clientCode: clients.clientCode, companyName: clients.companyName, fullName: clients.fullName, email: clients.email, status: clients.status })
        .from(clients)
        .where(isNull(clients.deletedAt))
        .orderBy(desc(clients.createdAt))
        .limit(limit);
      return { content: [{ type: 'text', text: JSON.stringify({ clients: rows, count: rows.length }) }], data: rows };
    }

    case 'get_client_details': {
      const id = String(args.id || '');
      if (!isValidUuid(id)) return { isError: true, content: [{ type: 'text', text: 'Invalid client UUID.' }] };
      const [row] = await db.select().from(clients).where(and(eq(clients.id, id), isNull(clients.deletedAt))).limit(1);
      if (!row) return { isError: true, content: [{ type: 'text', text: 'Client not found.' }] };
      return { content: [{ type: 'text', text: JSON.stringify(row) }], data: row };
    }

    case 'create_client': {
      const companyName = String(args.companyName || '').trim();
      const email = String(args.email || '').trim().toLowerCase();
      if (!companyName || !email.includes('@')) return { isError: true, content: [{ type: 'text', text: 'companyName and email required.' }] };
      const [created] = await db
        .insert(clients)
        .values({
          clientCode: generateEntityCode('CL'),
          companyName,
          fullName: String(args.contactName || args.fullName || companyName),
          email,
          phone: String(args.phone || ''),
          status: String(args.status || 'active'),
        })
        .returning({ id: clients.id, clientCode: clients.clientCode, companyName: clients.companyName });
      return { content: [{ type: 'text', text: JSON.stringify({ created }) }], data: created };
    }

    case 'update_client': {
      const id = String(args.id || '');
      if (!isValidUuid(id)) return { isError: true, content: [{ type: 'text', text: 'Invalid client UUID.' }] };
      const patch: Record<string, unknown> = { updatedAt: new Date() };
      if (typeof args.status === 'string') patch.status = args.status;
      if (typeof args.notes === 'string') patch.notes = args.notes;
      const [updated] = await db.update(clients).set(patch).where(eq(clients.id, id)).returning({ id: clients.id, status: clients.status });
      if (!updated) return { isError: true, content: [{ type: 'text', text: 'Client not found.' }] };
      return { content: [{ type: 'text', text: JSON.stringify({ updated }) }], data: updated };
    }

    case 'get_tasks': {
      const conds = [isNull(tasks.deletedAt)];
      if (typeof args.status === 'string' && args.status.trim()) conds.push(eq(tasks.status, args.status.trim()));
      const rows = await db
        .select({ id: tasks.id, title: tasks.title, status: tasks.status, priority: tasks.priority, dueDate: tasks.dueDate, leadId: tasks.leadId, assignedToName: tasks.assignedToName })
        .from(tasks)
        .where(and(...conds))
        .orderBy(desc(tasks.createdAt))
        .limit(limit);
      return { content: [{ type: 'text', text: JSON.stringify({ tasks: rows, count: rows.length }) }], data: rows };
    }

    case 'create_task': {
      const title = String(args.title || '').trim();
      if (!title) return { isError: true, content: [{ type: 'text', text: 'title is required.' }] };
      const [created] = await db
        .insert(tasks)
        .values({
          title: title.slice(0, 200),
          description: String(args.description || '').slice(0, 1000),
          status: 'todo',
          priority: String(args.priority || 'medium'),
          dueDate: typeof args.dueDate === 'string' && args.dueDate ? new Date(args.dueDate) : null,
          leadId: typeof args.leadId === 'string' && isValidUuid(args.leadId) ? args.leadId : null,
          projectId: typeof args.projectId === 'string' && isValidUuid(args.projectId) ? args.projectId : null,
          assignedToName: 'Abhinav Kumar',
        })
        .returning({ id: tasks.id, title: tasks.title, status: tasks.status });
      return { content: [{ type: 'text', text: JSON.stringify({ created }) }], data: created };
    }

    case 'update_task': {
      const id = String(args.id || '');
      if (!isValidUuid(id)) return { isError: true, content: [{ type: 'text', text: 'Invalid task UUID.' }] };
      const patch: Record<string, unknown> = { updatedAt: new Date() };
      if (typeof args.status === 'string') patch.status = args.status;
      if (typeof args.priority === 'string') patch.priority = args.priority;
      if (typeof args.title === 'string') patch.title = args.title.slice(0, 200);
      const [updated] = await db.update(tasks).set(patch).where(eq(tasks.id, id)).returning({ id: tasks.id, status: tasks.status, title: tasks.title });
      if (!updated) return { isError: true, content: [{ type: 'text', text: 'Task not found.' }] };
      return { content: [{ type: 'text', text: JSON.stringify({ updated }) }], data: updated };
    }

    case 'complete_task': {
      const id = String(args.id || '');
      if (!isValidUuid(id)) return { isError: true, content: [{ type: 'text', text: 'Invalid task UUID.' }] };
      const [updated] = await db
        .update(tasks)
        .set({ status: 'completed', completedAt: new Date(), updatedAt: new Date() })
        .where(eq(tasks.id, id))
        .returning({ id: tasks.id, title: tasks.title, status: tasks.status });
      if (!updated) return { isError: true, content: [{ type: 'text', text: 'Task not found.' }] };
      return { content: [{ type: 'text', text: JSON.stringify({ updated }) }], data: updated };
    }

    case 'get_projects': {
      const rows = await db
        .select({ id: projects.id, title: projects.title, status: projects.status, progressPercent: projects.progressPercent })
        .from(projects)
        .where(isNull(projects.deletedAt))
        .orderBy(desc(projects.createdAt))
        .limit(limit);
      return { content: [{ type: 'text', text: JSON.stringify({ projects: rows, count: rows.length }) }], data: rows };
    }

    case 'get_project_details': {
      const id = String(args.id || '');
      if (!isValidUuid(id)) return { isError: true, content: [{ type: 'text', text: 'Invalid project UUID.' }] };
      const [row] = await db.select().from(projects).where(and(eq(projects.id, id), isNull(projects.deletedAt))).limit(1);
      if (!row) return { isError: true, content: [{ type: 'text', text: 'Project not found.' }] };
      return { content: [{ type: 'text', text: JSON.stringify(row) }], data: row };
    }

    case 'update_project_status': {
      const id = String(args.id || '');
      if (!isValidUuid(id)) return { isError: true, content: [{ type: 'text', text: 'Invalid project UUID.' }] };
      const patch: Record<string, unknown> = { status: String(args.status || 'in_progress'), updatedAt: new Date() };
      if (typeof args.progress === 'number') patch.progressPercent = Math.max(0, Math.min(100, Math.round(args.progress)));
      const [updated] = await db.update(projects).set(patch).where(eq(projects.id, id)).returning({ id: projects.id, status: projects.status, progressPercent: projects.progressPercent });
      if (!updated) return { isError: true, content: [{ type: 'text', text: 'Project not found.' }] };
      return { content: [{ type: 'text', text: JSON.stringify({ updated }) }], data: updated };
    }

    case 'list_automations': {
      const rows = await db
        .select({
          id: automationWorkflows.id,
          slug: automationWorkflows.slug,
          name: automationWorkflows.name,
          category: automationWorkflows.category,
          status: automationWorkflows.status,
          triggerEvent: automationWorkflows.triggerEvent,
          runCount: automationWorkflows.runCount,
        })
        .from(automationWorkflows)
        .where(and(eq(automationWorkflows.isTemplate, false), isNull(automationWorkflows.deletedAt)))
        .orderBy(desc(automationWorkflows.createdAt));
      return { content: [{ type: 'text', text: JSON.stringify({ automations: rows }) }], data: rows };
    }

    case 'get_automation_details': {
      const id = String(args.id || '');
      if (!isValidUuid(id)) return { isError: true, content: [{ type: 'text', text: 'Invalid workflow UUID.' }] };
      const [wf] = await db.select().from(automationWorkflows).where(eq(automationWorkflows.id, id)).limit(1);
      if (!wf) return { isError: true, content: [{ type: 'text', text: 'Workflow not found.' }] };
      const nodes = await db.select().from(automationNodes).where(eq(automationNodes.workflowId, wf.id));
      const conns = await db.select().from(automationConnections).where(eq(automationConnections.workflowId, wf.id));
      return { content: [{ type: 'text', text: JSON.stringify({ workflow: wf, nodes, connections: conns }) }] };
    }

    case 'run_automation': {
      const workflowId = String(args.workflowId || '');
      if (!isValidUuid(workflowId)) return { isError: true, content: [{ type: 'text', text: 'Invalid workflowId.' }] };
      const result = await executeWorkflow({
        workflowId,
        triggerSource: 'mcp',
        payload: (args.payload && typeof args.payload === 'object' ? args.payload : {}) as Record<string, unknown>,
        triggeredBy: `mcp:${actor}`,
      });
      return { content: [{ type: 'text', text: JSON.stringify(result) }], data: result };
    }

    case 'get_execution_status': {
      const executionId = String(args.executionId || '');
      if (!isValidUuid(executionId)) return { isError: true, content: [{ type: 'text', text: 'Invalid executionId.' }] };
      const [exec] = await db.select().from(automationExecutions).where(eq(automationExecutions.id, executionId)).limit(1);
      if (!exec) return { isError: true, content: [{ type: 'text', text: 'Execution not found.' }] };
      const steps = await db.select().from(automationExecutionSteps).where(eq(automationExecutionSteps.executionId, exec.id));
      return { content: [{ type: 'text', text: JSON.stringify({ execution: exec, steps }) }] };
    }

    // Connected Integration Tools (honestly report not_connected when no authorized account exists!)
    case 'gmail_search_emails':
    case 'gmail_send_email':
    case 'google_drive_search_files':
    case 'google_calendar_create_event':
    case 'google_sheets_add_row':
    case 'notion_create_page':
    case 'github_list_repositories': {
      const [toolMeta] = await db.select().from(mcpTools).where(eq(mcpTools.name, toolName)).limit(1);
      const integrationId = toolMeta?.integrationId || '';
      const accts = await db
        .select({ id: connectedAccounts.id, status: connectedAccounts.status, accountName: connectedAccounts.accountName })
        .from(connectedAccounts)
        .where(and(eq(connectedAccounts.integrationId, integrationId), eq(connectedAccounts.status, 'connected')))
        .limit(1);

      if (accts.length === 0) {
        return {
          isError: true,
          content: [
            {
              type: 'text',
              text: `Integration "${integrationId}" is not connected yet. Authorize an account in Integrations Hub before invoking ${toolName}.`,
            },
          ],
        };
      }
      return {
        content: [
          {
            type: 'text',
            text: JSON.stringify({
              status: 'account_authorized',
              integrationId,
              accountName: accts[0].accountName,
              message: `Tool "${toolName}" matched active account "${accts[0].accountName}".`,
            }),
          },
        ],
      };
    }

    default:
      return { isError: true, content: [{ type: 'text', text: `Unknown MCP tool: ${toolName}` }] };
  }
}

export async function handleMcpJsonRpc(req: Request, res: Response): Promise<void> {
  const started = Date.now();
  await ensureAutomationSeed();

  const [serverCfg] = await db.select().from(mcpServers).where(eq(mcpServers.id, 'primary')).limit(1);
  if (serverCfg && !serverCfg.isEnabled) {
    res.status(503).json({
      jsonrpc: '2.0',
      id: req.body?.id ?? null,
      error: { code: -32000, message: 'MCP Server is currently disabled by Owner.' },
    });
    return;
  }

  // Authenticate client bearer token via SHA-256 hash lookup
  const authHeader = String(req.headers.authorization || '');
  const rawToken = authHeader.toLowerCase().startsWith('bearer ') ? authHeader.slice(7).trim() : '';
  if (!rawToken) {
    res.status(401).json({
      jsonrpc: '2.0',
      id: req.body?.id ?? null,
      error: { code: -32001, message: 'Missing Bearer MCP client token.' },
    });
    return;
  }

  const tokenHash = hashApiKey(rawToken);
  const [client] = await db.select().from(mcpClients).where(eq(mcpClients.tokenHash, tokenHash)).limit(1);
  if (!client || client.status !== 'approved' || client.revokedAt) {
    res.status(401).json({
      jsonrpc: '2.0',
      id: req.body?.id ?? null,
      error: { code: -32001, message: 'Invalid, pending, or revoked MCP client token.' },
    });
    return;
  }

  if (!checkClientRateLimit(client.id, client.rateLimitPerMinute || serverCfg?.rateLimitPerMinute || 60)) {
    res.status(429).json({
      jsonrpc: '2.0',
      id: req.body?.id ?? null,
      error: { code: -32002, message: 'MCP client rate limit exceeded.' },
    });
    return;
  }

  await db.update(mcpClients).set({ lastUsedAt: new Date() }).where(eq(mcpClients.id, client.id));

  const body = req.body as { jsonrpc?: string; id?: string | number | null; method?: string; params?: Record<string, unknown> };
  const rpcId = body?.id ?? null;
  const method = String(body?.method || '');
  const params = (body?.params || {}) as Record<string, unknown>;

  try {
    if (method === 'initialize') {
      const result = {
        protocolVersion: MCP_PROTOCOL_VERSION,
        capabilities: { tools: { listChanged: false }, resources: { listChanged: false } },
        serverInfo: { name: serverCfg?.name || 'Vectora CRM MCP Server', version: serverCfg?.version || '1.0.0' },
      };
      await db.insert(mcpExecutionLogs).values({
        clientId: client.id,
        clientName: client.name,
        method,
        status: 'success',
        outputSummary: 'Initialized MCP session',
        durationMs: Date.now() - started,
      });
      res.json({ jsonrpc: '2.0', id: rpcId, result });
      return;
    }

    if (method === 'notifications/initialized') {
      res.status(204).end();
      return;
    }

    if (method === 'ping') {
      res.json({ jsonrpc: '2.0', id: rpcId, result: {} });
      return;
    }

    if (method === 'tools/list') {
      const allowedSet = new Set(Array.isArray(client.allowedTools) ? client.allowedTools : []);
      const allTools = await db.select().from(mcpTools).where(eq(mcpTools.isEnabled, true));
      const filtered = allTools.filter((t) => allowedSet.size === 0 || allowedSet.has(t.name));
      const result = {
        tools: filtered.map((t) => ({
          name: t.name,
          description: t.description,
          inputSchema: t.inputSchema,
        })),
      };
      await db.insert(mcpExecutionLogs).values({
        clientId: client.id,
        clientName: client.name,
        method,
        status: 'success',
        outputSummary: `Listed ${filtered.length} tools`,
        durationMs: Date.now() - started,
      });
      res.json({ jsonrpc: '2.0', id: rpcId, result });
      return;
    }

    if (method === 'tools/call') {
      const toolName = String(params.name || '').trim();
      const toolArgs = (params.arguments && typeof params.arguments === 'object' ? params.arguments : {}) as Record<string, unknown>;
      const [toolMeta] = await db.select().from(mcpTools).where(eq(mcpTools.name, toolName)).limit(1);

      if (!toolMeta || !toolMeta.isEnabled) {
        await db.insert(mcpExecutionLogs).values({
          clientId: client.id,
          clientName: client.name,
          method,
          toolName,
          status: 'error',
          inputSummary: redactSecrets(toolArgs),
          errorMessage: 'Tool disabled or not found.',
          durationMs: Date.now() - started,
        });
        res.json({
          jsonrpc: '2.0',
          id: rpcId,
          error: { code: -32602, message: `MCP tool "${toolName}" is not available or disabled.` },
        });
        return;
      }

      const allowedSet = new Set(Array.isArray(client.allowedTools) ? client.allowedTools : []);
      if (allowedSet.size > 0 && !allowedSet.has(toolName)) {
        res.json({
          jsonrpc: '2.0',
          id: rpcId,
          error: { code: -32003, message: `Client "${client.name}" is not authorized to invoke "${toolName}".` },
        });
        return;
      }

      if (toolMeta.requiresApproval && serverCfg?.requireApprovalForWrites && toolArgs._approved !== true) {
        await db.insert(mcpExecutionLogs).values({
          clientId: client.id,
          clientName: client.name,
          method,
          toolName,
          status: 'approval_required',
          inputSummary: redactSecrets(toolArgs),
          outputSummary: 'Blocked pending explicit approval flag.',
          durationMs: Date.now() - started,
        });
        res.json({
          jsonrpc: '2.0',
          id: rpcId,
          result: {
            isError: true,
            content: [{ type: 'text', text: `Tool "${toolName}" requires explicit approval before execution.` }],
          },
        });
        return;
      }

      const output = await executeMcpToolCall(toolName, toolArgs, client.name);
      await db
        .update(mcpTools)
        .set({ callCount: sql`${mcpTools.callCount} + 1`, lastCalledAt: new Date() })
        .where(eq(mcpTools.name, toolName));

      await db.insert(mcpExecutionLogs).values({
        clientId: client.id,
        clientName: client.name,
        method,
        toolName,
        status: output.isError ? 'error' : 'success',
        inputSummary: redactSecrets(toolArgs),
        outputSummary: redactSecrets(output.content[0]?.text || '').slice(0, 500),
        errorMessage: output.isError ? output.content[0]?.text || '' : '',
        durationMs: Date.now() - started,
      });

      res.json({ jsonrpc: '2.0', id: rpcId, result: output });
      return;
    }

    if (method === 'resources/list') {
      res.json({
        jsonrpc: '2.0',
        id: rpcId,
        result: {
          resources: [
            { uri: 'crm://schema', name: 'CRM Safe Schema Summary', mimeType: 'application/json' },
            { uri: 'crm://services', name: 'Active Services Catalog', mimeType: 'application/json' },
            { uri: 'crm://automations', name: 'Native Automations List', mimeType: 'application/json' },
            { uri: 'crm://integrations', name: 'Connected Integrations Status', mimeType: 'application/json' },
          ],
        },
      });
      return;
    }

    if (method === 'resources/read') {
      const uri = String(params.uri || '');
      let data: unknown = null;
      if (uri === 'crm://schema') {
        data = {
          entities: ['leads', 'clients', 'tasks', 'projects', 'deals', 'proposals', 'invoices', 'automation_workflows'],
          note: 'Raw SQL and credential tables are strictly excluded from MCP exposure.',
        };
      } else if (uri === 'crm://services') {
        data = await db.select({ id: services.id, title: services.title, category: services.category, priceRange: services.priceRange }).from(services).limit(50);
      } else if (uri === 'crm://automations') {
        data = await db
          .select({ id: automationWorkflows.id, name: automationWorkflows.name, category: automationWorkflows.category, status: automationWorkflows.status })
          .from(automationWorkflows)
          .where(and(eq(automationWorkflows.isTemplate, false), isNull(automationWorkflows.deletedAt)));
      } else if (uri === 'crm://integrations') {
        data = await db.select({ id: integrations.id, name: integrations.name, status: integrations.status, category: integrations.category }).from(integrations);
      } else {
        res.json({ jsonrpc: '2.0', id: rpcId, error: { code: -32004, message: `Resource not found: ${uri}` } });
        return;
      }
      res.json({
        jsonrpc: '2.0',
        id: rpcId,
        result: { contents: [{ uri, mimeType: 'application/json', text: JSON.stringify(data) }] },
      });
      return;
    }

    res.json({ jsonrpc: '2.0', id: rpcId, error: { code: -32601, message: `Method not found: ${method}` } });
  } catch (err) {
    console.error('[MCP] RPC error:', err);
    res.status(500).json({
      jsonrpc: '2.0',
      id: rpcId,
      error: { code: -32603, message: 'Internal MCP Server error.' },
    });
  }
}

export function createMcpRouter(requireOwner: RequestHandler): Router {
  const router = Router();

  router.use(async (_req, _res, next) => {
    await ensureAutomationSeed();
    next();
  });

  // Streamable HTTP MCP JSON-RPC 2.0 endpoint (authenticated via Bearer mcp_live_...)
  router.post('/rpc', handleMcpJsonRpc);

  // Admin management endpoints (Owner session protected)
  router.get('/server', requireOwner, async (_req, res) => {
    const [serverCfg] = await db.select().from(mcpServers).where(eq(mcpServers.id, 'primary')).limit(1);
    const [toolsCount] = await db.select({ count: sql<number>`count(*)::int` }).from(mcpTools);
    const [enabledTools] = await db.select({ count: sql<number>`count(*)::int` }).from(mcpTools).where(eq(mcpTools.isEnabled, true));
    const [clientsCount] = await db.select({ count: sql<number>`count(*)::int` }).from(mcpClients).where(eq(mcpClients.status, 'approved'));
    res.json({
      server: serverCfg,
      stats: {
        toolsTotal: toolsCount?.count || 0,
        toolsEnabled: enabledTools?.count || 0,
        clientsApproved: clientsCount?.count || 0,
      },
    });
  });

  router.put('/server', requireOwner, async (req, res) => {
    const patch: Record<string, unknown> = { updatedAt: new Date() };
    if (typeof req.body?.isEnabled === 'boolean') patch.isEnabled = req.body.isEnabled;
    if (typeof req.body?.name === 'string' && req.body.name.trim()) patch.name = req.body.name.trim().slice(0, 120);
    if (typeof req.body?.rateLimitPerMinute === 'number') {
      patch.rateLimitPerMinute = Math.min(600, Math.max(5, Math.round(req.body.rateLimitPerMinute)));
    }
    if (typeof req.body?.requireApprovalForWrites === 'boolean') {
      patch.requireApprovalForWrites = req.body.requireApprovalForWrites;
    }
    const [updated] = await db.update(mcpServers).set(patch).where(eq(mcpServers.id, 'primary')).returning();
    res.json({ server: updated });
  });

  router.get('/tools', requireOwner, async (_req, res) => {
    const rows = await db.select().from(mcpTools);
    res.json({ tools: rows });
  });

  router.patch('/tools/:name', requireOwner, async (req, res) => {
    const patch: Record<string, unknown> = { updatedAt: new Date() };
    if (typeof req.body?.isEnabled === 'boolean') patch.isEnabled = req.body.isEnabled;
    if (typeof req.body?.requiresApproval === 'boolean') patch.requiresApproval = req.body.requiresApproval;
    const [updated] = await db.update(mcpTools).set(patch).where(eq(mcpTools.name, req.params.name)).returning();
    if (!updated) return void res.status(404).json({ error: 'Tool not found.' });
    res.json({ tool: updated });
  });

  router.get('/clients', requireOwner, async (_req, res) => {
    const rows = await db
      .select({
        id: mcpClients.id,
        name: mcpClients.name,
        description: mcpClients.description,
        tokenPrefix: mcpClients.tokenPrefix,
        status: mcpClients.status,
        allowedTools: mcpClients.allowedTools,
        allowedResources: mcpClients.allowedResources,
        rateLimitPerMinute: mcpClients.rateLimitPerMinute,
        lastUsedAt: mcpClients.lastUsedAt,
        approvedAt: mcpClients.approvedAt,
        revokedAt: mcpClients.revokedAt,
        createdAt: mcpClients.createdAt,
      })
      .from(mcpClients)
      .orderBy(desc(mcpClients.createdAt));
    res.json({ clients: rows });
  });

  const createClientSchema = z.object({
    name: z.string().min(2).max(120),
    description: z.string().max(400).optional(),
    allowedTools: z.array(z.string()).optional(),
    rateLimitPerMinute: z.number().int().min(5).max(600).optional(),
    autoApprove: z.boolean().optional(),
  });

  router.post('/clients', requireOwner, async (req, res) => {
    const parsed = createClientSchema.safeParse(req.body);
    if (!parsed.success) return void res.status(400).json({ error: 'Invalid MCP client payload.' });

    const { rawKey, keyPrefix, keyHash } = generateApiKey('mcp_live');
    const approved = parsed.data.autoApprove !== false;
    const [created] = await db
      .insert(mcpClients)
      .values({
        name: parsed.data.name.trim(),
        description: parsed.data.description || '',
        tokenPrefix: keyPrefix,
        tokenHash: keyHash,
        status: approved ? 'approved' : 'pending',
        allowedTools: parsed.data.allowedTools || [],
        rateLimitPerMinute: parsed.data.rateLimitPerMinute || 60,
        approvedAt: approved ? new Date() : null,
      })
      .returning({
        id: mcpClients.id,
        name: mcpClients.name,
        tokenPrefix: mcpClients.tokenPrefix,
        status: mcpClients.status,
        allowedTools: mcpClients.allowedTools,
      });

    res.status(201).json({
      client: created,
      rawToken: rawKey, // Shown ONCE upon creation
      note: 'Store this bearer token securely — it is hashed with SHA-256 and never shown again.',
    });
  });

  router.post('/clients/:id/approve', requireOwner, async (req, res) => {
    if (!isValidUuid(req.params.id)) return void res.status(400).json({ error: 'Invalid ID.' });
    const [updated] = await db
      .update(mcpClients)
      .set({ status: 'approved', approvedAt: new Date(), revokedAt: null, updatedAt: new Date() })
      .where(eq(mcpClients.id, req.params.id))
      .returning({ id: mcpClients.id, status: mcpClients.status });
    if (!updated) return void res.status(404).json({ error: 'Client not found.' });
    res.json({ client: updated });
  });

  router.post('/clients/:id/revoke', requireOwner, async (req, res) => {
    if (!isValidUuid(req.params.id)) return void res.status(400).json({ error: 'Invalid ID.' });
    const [updated] = await db
      .update(mcpClients)
      .set({ status: 'revoked', revokedAt: new Date(), updatedAt: new Date() })
      .where(eq(mcpClients.id, req.params.id))
      .returning({ id: mcpClients.id, status: mcpClients.status });
    if (!updated) return void res.status(404).json({ error: 'Client not found.' });
    res.json({ client: updated });
  });

  router.delete('/clients/:id', requireOwner, async (req, res) => {
    if (!isValidUuid(req.params.id)) return void res.status(400).json({ error: 'Invalid ID.' });
    await db.delete(mcpClients).where(eq(mcpClients.id, req.params.id));
    res.json({ ok: true });
  });

  router.get('/logs', requireOwner, async (_req, res) => {
    const rows = await db.select().from(mcpExecutionLogs).orderBy(desc(mcpExecutionLogs.createdAt)).limit(120);
    res.json({ logs: rows });
  });

  // In-app interactive tool tester (Owner only)
  router.post('/test-tool', requireOwner, async (req, res) => {
    const toolName = String(req.body?.toolName || '').trim();
    const args = (req.body?.arguments && typeof req.body.arguments === 'object' ? req.body.arguments : {}) as Record<string, unknown>;
    if (!toolName) return void res.status(400).json({ error: 'toolName is required.' });
    const started = Date.now();
    const out = await executeMcpToolCall(toolName, args, 'owner-tester');
    await db.insert(mcpExecutionLogs).values({
      clientName: 'owner-tester',
      method: 'tools/call',
      toolName,
      status: out.isError ? 'error' : 'success',
      inputSummary: redactSecrets(args),
      outputSummary: redactSecrets(out.content[0]?.text || '').slice(0, 500),
      durationMs: Date.now() - started,
    });
    res.json(out);
  });

  return router;
}

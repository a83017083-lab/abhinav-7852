import crypto from 'node:crypto';
import { GoogleGenAI } from '@google/genai';
import { and, asc, desc, eq, ilike, isNull, lte, or, sql } from 'drizzle-orm';
import { db, isSqlConfigured } from '../db/index.ts';
import {
  aiAgentToolPermissions,
  aiAgents,
  automationConnections,
  automationEvents,
  automationExecutionSteps,
  automationExecutions,
  automationJobQueue,
  automationNodes,
  automationSchedules,
  automationTriggers,
  automationWorkflows,
  communications,
  connectedAccounts,
  integrationActivityLogs,
  integrationCredentials,
  integrations,
  leadNotes,
  leads,
  mcpServers,
  mcpTools,
  notifications,
  tasks,
} from '../db/schema.ts';
import { generateEntityCode, isSafeOutboundWebhookUrl } from './crmHelpers.ts';
import { decryptSecretObject, redactSecrets } from './cryptoVault.ts';
import {
  AUTOMATION_TEMPLATES,
  DEFAULT_AI_AGENTS,
  INTEGRATIONS_CATALOG,
  MCP_TOOLS_CATALOG,
  type WorkflowTemplateSeed,
} from './integrationsCatalog.ts';
import { routeByLeadTemperature, scoreLeadIntake } from './leadScoring.ts';

// ==========================================
// PURE WORKFLOW GRAPH HELPERS (Unit Tested)
// ==========================================

export interface GraphNodeLike {
  nodeKey: string;
  nodeType: string;
  category?: string;
  label?: string;
  config?: Record<string, unknown>;
  connectedAccountId?: string | null;
  isDisabled?: boolean;
}

export interface GraphEdgeLike {
  sourceNodeKey: string;
  targetNodeKey: string;
  sourceHandle?: string;
  targetHandle?: string;
  label?: string;
}

export interface GraphValidationResult {
  valid: boolean;
  errors: string[];
  warnings: string[];
  executionOrder: string[];
}

export function validateAndSortWorkflowGraph(
  nodes: GraphNodeLike[],
  edges: GraphEdgeLike[]
): GraphValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];
  if (nodes.length === 0) {
    return { valid: false, errors: ['Workflow must contain at least one node.'], warnings, executionOrder: [] };
  }

  const nodeMap = new Map<string, GraphNodeLike>();
  for (const n of nodes) {
    if (!n.nodeKey || !n.nodeKey.trim()) {
      errors.push('Every node must have a non-empty nodeKey.');
      continue;
    }
    if (nodeMap.has(n.nodeKey)) {
      errors.push(`Duplicate node key: "${n.nodeKey}".`);
      continue;
    }
    nodeMap.set(n.nodeKey, n);
  }

  const triggers = nodes.filter((n) => n.category === 'trigger' || n.nodeType.endsWith('_trigger'));
  if (triggers.length === 0) {
    warnings.push('No explicit trigger node found; workflow will run from the first root node.');
  }

  const adj = new Map<string, string[]>();
  const inDegree = new Map<string, number>();
  for (const k of nodeMap.keys()) {
    adj.set(k, []);
    inDegree.set(k, 0);
  }

  for (const edge of edges) {
    if (!nodeMap.has(edge.sourceNodeKey)) {
      errors.push(`Connection references missing source node "${edge.sourceNodeKey}".`);
      continue;
    }
    if (!nodeMap.has(edge.targetNodeKey)) {
      errors.push(`Connection references missing target node "${edge.targetNodeKey}".`);
      continue;
    }
    if (edge.sourceNodeKey === edge.targetNodeKey) {
      errors.push(`Self-loop detected on node "${edge.sourceNodeKey}".`);
      continue;
    }
    adj.get(edge.sourceNodeKey)!.push(edge.targetNodeKey);
    inDegree.set(edge.targetNodeKey, (inDegree.get(edge.targetNodeKey) || 0) + 1);
  }

  // Kahn's topological sort
  const queue: string[] = [];
  for (const [key, deg] of inDegree.entries()) {
    if (deg === 0) queue.push(key);
  }

  const order: string[] = [];
  while (queue.length > 0) {
    const cur = queue.shift()!;
    order.push(cur);
    for (const next of adj.get(cur) || []) {
      const nextDeg = (inDegree.get(next) || 0) - 1;
      inDegree.set(next, nextDeg);
      if (nextDeg === 0) queue.push(next);
    }
  }

  if (order.length !== nodeMap.size) {
    errors.push('Workflow contains a cycle. Remove circular connections before saving.');
  }

  return {
    valid: errors.length === 0,
    errors,
    warnings,
    executionOrder: order,
  };
}

export function resolveTemplateString(template: string, context: Record<string, unknown>): string {
  return template.replace(/\{\{\s*([a-zA-Z0-9_.-]+)\s*\}\}/g, (_match, pathExpr: string) => {
    const parts = pathExpr.split('.');
    let cur: unknown = context;
    for (const p of parts) {
      if (cur && typeof cur === 'object' && p in (cur as Record<string, unknown>)) {
        cur = (cur as Record<string, unknown>)[p];
      } else {
        return '';
      }
    }
    if (cur === null || cur === undefined) return '';
    return typeof cur === 'object' ? JSON.stringify(cur) : String(cur);
  });
}

export function evaluateCondition(
  actual: unknown,
  operator: string,
  expected: unknown
): boolean {
  const actualStr = actual === null || actual === undefined ? '' : String(actual).trim().toLowerCase();
  const expectedStr = expected === null || expected === undefined ? '' : String(expected).trim().toLowerCase();
  switch (operator) {
    case 'equals':
    case '==':
      return actualStr === expectedStr;
    case 'not_equals':
    case '!=':
      return actualStr !== expectedStr;
    case 'contains':
      return actualStr.includes(expectedStr);
    case 'not_empty':
    case 'exists':
      return actualStr.length > 0;
    case 'empty':
      return actualStr.length === 0;
    case 'gt':
      return Number(actual) > Number(expected);
    case 'gte':
      return Number(actual) >= Number(expected);
    case 'lt':
      return Number(actual) < Number(expected);
    case 'lte':
      return Number(actual) <= Number(expected);
    default:
      return actualStr === expectedStr;
  }
}

export function computeRetryBackoffMs(attempt: number): number {
  const base = 5_000; // 5s, 20s, 60s capped
  return Math.min(base * Math.pow(3, Math.max(0, attempt - 1)), 5 * 60_000);
}

// ==========================================
// NON-DESTRUCTIVE SEEDING
// ==========================================
let automationSeedPromise: Promise<void> | null = null;

async function upsertWorkflowSeed(tpl: WorkflowTemplateSeed): Promise<void> {
  const [existing] = await db
    .select()
    .from(automationWorkflows)
    .where(eq(automationWorkflows.slug, tpl.slug))
    .limit(1);
  if (existing) return;

  const [created] = await db
    .insert(automationWorkflows)
    .values({
      slug: tpl.slug,
      name: tpl.name,
      description: tpl.description,
      category: tpl.category,
      status: tpl.status,
      isTemplate: tpl.isTemplate,
      isAiPowered: tpl.isAiPowered,
      triggerEvent: tpl.triggerEvent,
      tags: tpl.tags,
      settings: { timeoutMs: 25000, maxRetries: 3 },
      createdBy: 'system',
    })
    .returning();

  if (!created) return;

  await db.insert(automationNodes).values(
    tpl.nodes.map((n) => ({
      workflowId: created.id,
      nodeKey: n.nodeKey,
      nodeType: n.nodeType,
      category: n.category,
      label: n.label,
      positionX: n.positionX,
      positionY: n.positionY,
      config: n.config,
    }))
  );

  if (tpl.connections.length > 0) {
    await db.insert(automationConnections).values(
      tpl.connections.map((c) => ({
        workflowId: created.id,
        sourceNodeKey: c.sourceNodeKey,
        targetNodeKey: c.targetNodeKey,
        sourceHandle: c.sourceHandle || 'default',
        targetHandle: c.targetHandle || 'default',
        label: c.label || '',
      }))
    );
  }

  await db.insert(automationTriggers).values({
    workflowId: created.id,
    triggerType: 'event',
    eventName: tpl.triggerEvent,
    isActive: tpl.status === 'active',
  });
}

export async function ensureAutomationSeed(): Promise<void> {
  if (automationSeedPromise) return automationSeedPromise;
  automationSeedPromise = (async () => {
    try {
      // 1. Seed deduplicated Integrations catalog with honest statuses
      const hasGeminiEnv = Boolean(process.env.GEMINI_API_KEY?.trim());
      for (const entry of INTEGRATIONS_CATALOG) {
        const defaultStatus =
          entry.authType === 'unsupported'
            ? 'temporarily_unavailable'
            : entry.id === 'google_gemini'
              ? hasGeminiEnv
                ? 'connected'
                : 'not_connected'
              : 'not_connected';
        await db
          .insert(integrations)
          .values({
            id: entry.id,
            name: entry.name,
            slug: entry.slug,
            category: entry.category,
            description: entry.description,
            authType: entry.authType,
            capabilities: entry.capabilities,
            defaultScopes: entry.defaultScopes,
            docsUrl: entry.docsUrl,
            supportsMultiAccount: entry.supportsMultiAccount,
            isOfficiallySupported: entry.isOfficiallySupported,
            availabilityNote: entry.availabilityNote,
            status: defaultStatus,
            isEnabled: entry.isOfficiallySupported,
            config: {
              secondaryCategories: entry.secondaryCategories || [],
            },
          })
          .onConflictDoNothing();
      }

      // Sync honest status for Google Gemini based on live env var
      await db
        .update(integrations)
        .set({ status: hasGeminiEnv ? 'connected' : 'not_connected', updatedAt: new Date() })
        .where(eq(integrations.id, 'google_gemini'));

      // 2. Seed primary MCP server record
      await db
        .insert(mcpServers)
        .values({
          id: 'primary',
          name: 'Vectora CRM MCP Server',
          version: '1.0.0',
          protocolVersion: '2025-03-26',
          endpointPath: '/api/v1/mcp/rpc',
          authMethod: 'bearer_token',
          isEnabled: true,
          rateLimitPerMinute: 60,
          requireApprovalForWrites: true,
        })
        .onConflictDoNothing();

      // 3. Seed MCP tools catalog
      for (const tool of MCP_TOOLS_CATALOG) {
        await db
          .insert(mcpTools)
          .values({
            name: tool.name,
            displayName: tool.displayName,
            category: tool.category,
            integrationId: tool.integrationId,
            description: tool.description,
            inputSchema: tool.inputSchema,
            isWriteAction: tool.isWriteAction,
            requiresApproval: tool.requiresApproval,
            isEnabled: true,
          })
          .onConflictDoNothing();
      }

      // 4. Seed 5 default AI Agents
      for (const agent of DEFAULT_AI_AGENTS) {
        const [existing] = await db
          .select()
          .from(aiAgents)
          .where(eq(aiAgents.slug, agent.slug))
          .limit(1);
        if (!existing) {
          const [createdAgent] = await db
            .insert(aiAgents)
            .values({
              slug: agent.slug,
              name: agent.name,
              description: agent.description,
              purpose: agent.purpose,
              model: agent.model,
              systemInstructions: agent.systemInstructions,
              memoryEnabled: true,
              knowledgeSources: agent.knowledgeSources,
              requireApprovalHighImpact: agent.requireApprovalHighImpact,
              isEnabled: true,
            })
            .returning();
          if (createdAgent && agent.allowedTools.length > 0) {
            await db
              .insert(aiAgentToolPermissions)
              .values(
                agent.allowedTools.map((toolName) => ({
                  agentId: createdAgent.id,
                  toolName,
                  isAllowed: true,
                  requiresApproval:
                    toolName.includes('send_email') ||
                    toolName.includes('create_event') ||
                    toolName.includes('create_client'),
                }))
              )
              .onConflictDoNothing();
          }
        }
      }

      // 5. Seed First Fully Working Native Automation + templates across the 5 categories
      for (const tpl of AUTOMATION_TEMPLATES) {
        await upsertWorkflowSeed(tpl);
      }
    } catch (err) {
      console.error('[AutomationEngine] Non-destructive seed warning:', err);
      automationSeedPromise = null;
    }
  })();
  return automationSeedPromise;
}

// ==========================================
// PERSISTENT EVENT OUTBOX & JOB ENQUEUE
// ==========================================
export async function publishAutomationEvent(input: {
  eventName: string;
  sourceModule?: string;
  entityType?: string;
  entityId?: string;
  payload: Record<string, unknown>;
  idempotencyKey?: string;
}): Promise<{ eventId: string | null; queuedJobs: number; duplicate: boolean }> {
  await ensureAutomationSeed();
  const eventKey =
    input.idempotencyKey?.trim() ||
    `${input.eventName}:${input.entityId || crypto.randomUUID()}:${Date.now()}`;

  const [existing] = await db
    .select()
    .from(automationEvents)
    .where(eq(automationEvents.eventKey, eventKey))
    .limit(1);
  if (existing) {
    return { eventId: existing.id, queuedJobs: 0, duplicate: true };
  }

  const [eventRow] = await db
    .insert(automationEvents)
    .values({
      eventKey,
      eventName: input.eventName,
      sourceModule: input.sourceModule || 'crm',
      entityType: input.entityType || '',
      entityId: input.entityId || '',
      payload: redactSecrets(input.payload),
      status: 'pending',
    })
    .onConflictDoNothing()
    .returning();

  if (!eventRow) {
    return { eventId: null, queuedJobs: 0, duplicate: true };
  }

  // Find active non-template workflows subscribed to this event
  const matchingWorkflows = await db
    .select()
    .from(automationWorkflows)
    .where(
      and(
        eq(automationWorkflows.status, 'active'),
        eq(automationWorkflows.isTemplate, false),
        eq(automationWorkflows.triggerEvent, input.eventName),
        isNull(automationWorkflows.deletedAt)
      )
    );

  let queuedJobs = 0;
  for (const wf of matchingWorkflows) {
    const jobKey = `evt:${eventRow.id}:wf:${wf.id}`;
    const inserted = await db
      .insert(automationJobQueue)
      .values({
        jobType: 'run_workflow',
        workflowId: wf.id,
        eventId: eventRow.id,
        idempotencyKey: jobKey,
        payload: redactSecrets(input.payload),
        status: 'pending',
        attempts: 0,
        maxAttempts: 3,
      })
      .onConflictDoNothing()
      .returning();
    if (inserted.length > 0) queuedJobs += 1;
  }

  await db
    .update(automationEvents)
    .set({ status: queuedJobs > 0 ? 'queued' : 'processed', processedAt: queuedJobs > 0 ? null : new Date() })
    .where(eq(automationEvents.id, eventRow.id));

  return { eventId: eventRow.id, queuedJobs, duplicate: false };
}

// ==========================================
// AI QUALIFICATION HELPER (Gemini + Fallback)
// ==========================================
async function runAiLeadQualificationNode(leadData: Record<string, unknown>) {
  const baseline = scoreLeadIntake({
    fullName: String(leadData.fullName || ''),
    email: String(leadData.email || ''),
    phone: String(leadData.phone || ''),
    companyName: String(leadData.companyName || ''),
    budgetRange: String(leadData.budgetRange || ''),
    requiredService: String(leadData.requiredService || ''),
    projectDescription: String(leadData.projectDescription || ''),
    aiImpactScore: typeof leadData.aiImpactScore === 'number' ? leadData.aiImpactScore : undefined,
    aiReady: typeof leadData.aiReady === 'boolean' ? leadData.aiReady : undefined,
    aiTrack: String(leadData.aiTrack || ''),
  });

  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    return { ...baseline, engine: 'deterministic_fallback', aiUsed: false };
  }

  try {
    const ai = new GoogleGenAI({ apiKey });
    const prompt = [
      'Qualify this CRM inbound lead strictly from the JSON data provided.',
      'Return ONLY valid JSON with keys: summary (string), category (string), estimatedPriority ("low"|"medium"|"high"|"urgent"), temperature ("hot"|"warm"|"cold"), impactScore (number 0-100), suggestedNextAction (string).',
      'Lead data:',
      JSON.stringify({
        fullName: leadData.fullName,
        companyName: leadData.companyName,
        requiredService: leadData.requiredService,
        budgetRange: leadData.budgetRange,
        projectDescription: String(leadData.projectDescription || '').slice(0, 1200),
      }),
    ].join('\n');

    const interaction = await Promise.race([
      ai.interactions.create({
        model: 'gemini-helium',
        input: prompt,
        store: false,
      }),
      new Promise<never>((_, reject) =>
        setTimeout(() => reject(new Error('Gemini qualification timed out after 10s')), 10_000)
      ),
    ]);

    const rawText = (interaction.output_text || '').trim();
    const jsonText = rawText.replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/i, '').trim();
    const parsed = JSON.parse(jsonText) as Record<string, unknown>;
    const temp =
      parsed.temperature === 'hot' || parsed.temperature === 'warm' || parsed.temperature === 'cold'
        ? parsed.temperature
        : baseline.temperature;
    const priority =
      parsed.estimatedPriority === 'urgent' ||
      parsed.estimatedPriority === 'high' ||
      parsed.estimatedPriority === 'medium' ||
      parsed.estimatedPriority === 'low'
        ? parsed.estimatedPriority
        : baseline.estimatedPriority;
    const scoreNum =
      typeof parsed.impactScore === 'number' && Number.isFinite(parsed.impactScore)
        ? Math.max(0, Math.min(100, Math.round(parsed.impactScore)))
        : baseline.impactScore;

    return {
      ...baseline,
      summary: typeof parsed.summary === 'string' && parsed.summary.trim() ? parsed.summary.trim() : baseline.summary,
      category: typeof parsed.category === 'string' && parsed.category.trim() ? parsed.category.trim() : baseline.category,
      temperature: temp,
      estimatedPriority: priority,
      impactScore: scoreNum,
      suggestedNextAction:
        typeof parsed.suggestedNextAction === 'string' && parsed.suggestedNextAction.trim()
          ? parsed.suggestedNextAction.trim()
          : baseline.suggestedNextAction,
      engine: 'gemini-helium',
      aiUsed: true,
    };
  } catch (err) {
    return {
      ...baseline,
      engine: 'deterministic_fallback',
      aiUsed: false,
      fallbackReason: err instanceof Error ? err.message : 'AI qualification unavailable',
    };
  }
}

// ==========================================
// CONNECTED APP CREDENTIAL LOADER
// ==========================================
async function loadConnectedAccountSecret(accountId: string | null | undefined) {
  if (!accountId) return null;
  const [account] = await db
    .select()
    .from(connectedAccounts)
    .where(eq(connectedAccounts.id, accountId))
    .limit(1);
  if (!account || account.status !== 'connected') return null;

  const [cred] = await db
    .select()
    .from(integrationCredentials)
    .where(eq(integrationCredentials.connectedAccountId, accountId))
    .limit(1);
  if (!cred) return { account, secret: {} as Record<string, unknown> };

  return {
    account,
    secret: decryptSecretObject({
      ciphertext: cred.ciphertext,
      iv: cred.iv,
      authTag: cred.authTag,
    }),
  };
}

// ==========================================
// WORKFLOW EXECUTION ENGINE
// ==========================================
export async function executeWorkflow(input: {
  workflowId: string;
  triggerSource?: 'event' | 'manual' | 'webhook' | 'schedule' | 'mcp' | 'retry';
  eventId?: string | null;
  payload: Record<string, unknown>;
  triggeredBy?: string;
  idempotencyKey?: string;
}): Promise<{
  executionId: string;
  status: 'success' | 'failed' | 'cancelled';
  steps: Array<{ nodeKey: string; label: string; status: string; durationMs: number; output: Record<string, unknown> }>;
  outputSummary: Record<string, unknown>;
  errorMessage?: string;
}> {
  await ensureAutomationSeed();
  const startedMs = Date.now();

  const [wf] = await db
    .select()
    .from(automationWorkflows)
    .where(and(eq(automationWorkflows.id, input.workflowId), isNull(automationWorkflows.deletedAt)))
    .limit(1);
  if (!wf) {
    throw new Error('Workflow not found.');
  }

  const nodes = await db
    .select()
    .from(automationNodes)
    .where(eq(automationNodes.workflowId, wf.id))
    .orderBy(asc(automationNodes.positionX));

  const edges = await db
    .select()
    .from(automationConnections)
    .where(eq(automationConnections.workflowId, wf.id));

  const graph = validateAndSortWorkflowGraph(
    nodes.map((n) => ({
      nodeKey: n.nodeKey,
      nodeType: n.nodeType,
      category: n.category,
      label: n.label,
      config: n.config as Record<string, unknown>,
      connectedAccountId: n.connectedAccountId,
      isDisabled: n.isDisabled,
    })),
    edges.map((e) => ({
      sourceNodeKey: e.sourceNodeKey,
      targetNodeKey: e.targetNodeKey,
      sourceHandle: e.sourceHandle,
      targetHandle: e.targetHandle,
      label: e.label || '',
    }))
  );

  if (!graph.valid) {
    throw new Error(`Invalid workflow graph: ${graph.errors.join(' ')}`);
  }

  const [execution] = await db
    .insert(automationExecutions)
    .values({
      workflowId: wf.id,
      eventId: input.eventId || null,
      triggerSource: input.triggerSource || 'manual',
      idempotencyKey: input.idempotencyKey || null,
      status: 'running',
      inputPayload: redactSecrets(input.payload),
      startedAt: new Date(),
      triggeredBy: input.triggeredBy || 'system',
    })
    .returning();

  const nodeByKey = new Map(nodes.map((n) => [n.nodeKey, n]));
  const context: Record<string, unknown> = {
    trigger: { ...input.payload },
    ...input.payload,
  };

  const stepResults: Array<{
    nodeKey: string;
    label: string;
    status: string;
    durationMs: number;
    output: Record<string, unknown>;
  }> = [];

  let halted = false;
  let finalError = '';
  let stepOrder = 0;

  for (const nodeKey of graph.executionOrder) {
    if (halted) break;
    const node = nodeByKey.get(nodeKey);
    if (!node) continue;
    stepOrder += 1;
    const stepStart = Date.now();

    if (node.isDisabled) {
      await db.insert(automationExecutionSteps).values({
        executionId: execution.id,
        nodeKey: node.nodeKey,
        nodeLabel: node.label,
        nodeType: node.nodeType,
        stepOrder,
        status: 'skipped',
        inputData: {},
        outputData: { skipped: true },
        durationMs: 0,
        finishedAt: new Date(),
      });
      continue;
    }

    const cfg = (node.config || {}) as Record<string, unknown>;
    const stepInputSnapshot = redactSecrets({ ...context });

    try {
      let output: Record<string, unknown> = {};

      switch (node.nodeType) {
        case 'event_trigger':
        case 'manual_trigger':
        case 'webhook_trigger':
        case 'schedule_trigger': {
          output = { triggered: true, event: String(cfg.eventName || wf.triggerEvent), payloadKeys: Object.keys(input.payload) };
          break;
        }

        case 'edit_fields':
        case 'set_variables': {
          const mappings = (cfg.mappings || cfg.variables || {}) as Record<string, unknown>;
          const mapped: Record<string, unknown> = {};
          for (const [k, v] of Object.entries(mappings)) {
            const val = typeof v === 'string' ? resolveTemplateString(v, context) : v;
            mapped[k] = typeof val === 'string' ? val.trim() : val;
            context[k] = mapped[k];
          }
          if (typeof context.email === 'string') {
            context.email = context.email.toLowerCase();
            mapped.email = context.email;
          }
          output = { normalized: mapped };
          break;
        }

        case 'validate_fields': {
          const required = Array.isArray(cfg.required) ? cfg.required.map(String) : ['fullName', 'email'];
          const missing = required.filter((field) => {
            const val = context[field];
            return val === null || val === undefined || String(val).trim() === '';
          });
          if (missing.length > 0) {
            throw new Error(`Validation failed. Missing required fields: ${missing.join(', ')}`);
          }
          output = { valid: true, checkedFields: required };
          break;
        }

        case 'filter':
        case 'if_condition': {
          const field = String(cfg.field || '');
          const op = String(cfg.operator || 'equals');
          const expected = cfg.value;
          const passed = evaluateCondition(context[field], op, expected);
          output = { field, operator: op, expected, passed };
          if (!passed && node.nodeType === 'filter') {
            halted = true;
          }
          break;
        }

        case 'json_parser': {
          const field = String(cfg.field || 'rawJson');
          const raw = String(context[field] || '{}');
          const parsed = JSON.parse(raw) as Record<string, unknown>;
          context.parsedJson = parsed;
          output = { parsedKeys: Object.keys(parsed) };
          break;
        }

        case 'merge': {
          output = { mergedKeys: Object.keys(context).length };
          break;
        }

        case 'db_dedupe_lead': {
          const email = String(context.email || '').trim().toLowerCase();
          const currentLeadId = String(context.leadId || '');
          if (email) {
            const dupRows = await db
              .select({ id: leads.id, leadCode: leads.leadCode, fullName: leads.fullName })
              .from(leads)
              .where(and(sql`lower(${leads.email}) = ${email}`, isNull(leads.deletedAt)))
              .limit(5);
            const otherDuplicates = dupRows.filter((r) => r.id !== currentLeadId);
            context.isDuplicate = otherDuplicates.length > 0;
            context.duplicateCount = otherDuplicates.length;
            output = {
              email,
              matchedRecords: dupRows.length,
              otherDuplicates: otherDuplicates.length,
              isDuplicate: context.isDuplicate,
            };
          } else {
            output = { skipped: true, reason: 'No email present' };
          }
          break;
        }

        case 'ai_lead_qualification': {
          const qualification = await runAiLeadQualificationNode(context);
          context.aiQualification = qualification;
          context.temperature = qualification.temperature;
          context.impactScore = qualification.impactScore;
          context.priority = qualification.estimatedPriority;
          context.suggestedNextAction = qualification.suggestedNextAction;
          context.category = qualification.category;
          output = {
            engine: qualification.engine,
            aiUsed: qualification.aiUsed,
            temperature: qualification.temperature,
            impactScore: qualification.impactScore,
            priority: qualification.estimatedPriority,
            summary: qualification.summary,
            suggestedNextAction: qualification.suggestedNextAction,
          };
          break;
        }

        case 'ai_text_prompt': {
          const promptTemplate = String(cfg.prompt || '');
          const resolvedPrompt = resolveTemplateString(promptTemplate, context);
          const apiKey = process.env.GEMINI_API_KEY?.trim();
          if (!apiKey) {
            context.aiOutput = 'AI provider unavailable (GEMINI_API_KEY not configured on server).';
            output = { aiUsed: false, text: context.aiOutput };
          } else {
            const ai = new GoogleGenAI({ apiKey });
            const interaction = await ai.interactions.create({
              model: String(cfg.model || 'gemini-helium'),
              input: resolvedPrompt,
              store: false,
            });
            const text = (interaction.output_text || '').trim();
            context.aiOutput = text;
            output = { aiUsed: true, model: String(cfg.model || 'gemini-helium'), text: text.slice(0, 1500) };
          }
          break;
        }

        case 'switch': {
          const field = String(cfg.field || 'temperature');
          const value = String(context[field] || 'warm').toLowerCase();
          const cases = (cfg.cases || {}) as Record<string, Record<string, unknown>>;
          const branchCfg = cases[value] || cases.warm || { priority: 'medium', dueHours: 24 };
          context.priority = String(branchCfg.priority || context.priority || 'medium');
          context.dueHours = Number(branchCfg.dueHours || 24);
          context.routeBranch = value;
          output = { field, matchedBranch: value, applied: branchCfg };
          break;
        }

        case 'db_update_lead': {
          const leadId = String(context.leadId || '');
          if (leadId && /^[0-9a-f-]{36}$/i.test(leadId)) {
            const temp = String(context.temperature || 'warm') as 'hot' | 'warm' | 'cold';
            const route = routeByLeadTemperature(temp);
            const qual = (context.aiQualification || {}) as Record<string, unknown>;
            const [existingLead] = await db
              .select({ tags: leads.tags })
              .from(leads)
              .where(eq(leads.id, leadId))
              .limit(1);
            const mergedTags = Array.from(
              new Set([...(Array.isArray(existingLead?.tags) ? existingLead.tags : []), route.crmTag])
            );
            const [updated] = await db
              .update(leads)
              .set({
                priority: String(context.priority || route.priority || 'medium'),
                aiQualification: qual,
                tags: mergedTags,
                notes: [
                  context.budgetRange ? `Budget: ${context.budgetRange}` : '',
                  `AI Score: ${context.impactScore ?? 0}/100 (${route.label})`,
                  `Recommended Action: ${context.suggestedNextAction || 'Review inquiry'}`,
                ]
                  .filter(Boolean)
                  .join('\n'),
                updatedAt: new Date(),
              })
              .where(eq(leads.id, leadId))
              .returning({ id: leads.id, leadCode: leads.leadCode, priority: leads.priority });

            if (updated && cfg.appendNote !== false) {
              await db.insert(leadNotes).values({
                leadId: updated.id,
                author: 'automation-engine',
                kind: 'note',
                body: `Native automation qualified lead as ${route.label} (${context.impactScore ?? 0}/100) via ${String(qual.engine || 'engine')}. Next action: ${String(context.suggestedNextAction || 'Follow up')}.`,
              });
            }
            output = { updated: Boolean(updated), leadId, priority: updated?.priority, tag: route.crmTag };
          } else {
            output = { skipped: true, reason: 'No leadId in workflow context' };
          }
          break;
        }

        case 'db_create_followup_task': {
          const leadId = String(context.leadId || '');
          const isValidLeadUuid = /^[0-9a-f-]{36}$/i.test(leadId);
          const title = resolveTemplateString(
            String(cfg.titleTemplate || 'Follow up with {{fullName}}'),
            context
          ).slice(0, 200);

          let existingTask: { id: string; title: string } | undefined;
          if (cfg.preventDuplicate !== false && isValidLeadUuid) {
            const [dup] = await db
              .select({ id: tasks.id, title: tasks.title })
              .from(tasks)
              .where(and(eq(tasks.leadId, leadId), isNull(tasks.deletedAt), ilike(tasks.title, 'Follow up%')))
              .limit(1);
            existingTask = dup;
          }

          if (existingTask) {
            context.followUpTaskId = existingTask.id;
            output = { deduplicated: true, taskId: existingTask.id, title: existingTask.title };
          } else {
            const dueHours = Number(context.dueHours || 24);
            const dueDate = new Date(Date.now() + dueHours * 3600_000);
            const [task] = await db
              .insert(tasks)
              .values({
                title: title || 'Follow up on new inquiry',
                description: `Auto-created by "${wf.name}". Recommended action: ${String(context.suggestedNextAction || 'Contact lead')}.`,
                status: 'todo',
                priority: String(context.priority || 'medium'),
                dueDate,
                leadId: isValidLeadUuid ? leadId : null,
                assignedToName: 'Abhinav Kumar',
              })
              .returning({ id: tasks.id, title: tasks.title });
            context.followUpTaskId = task?.id;
            output = { created: true, taskId: task?.id, title, dueHours };
          }
          break;
        }

        case 'notify_admin': {
          const title = resolveTemplateString(String(cfg.titleTemplate || 'Automation alert'), context).slice(0, 180);
          const body = resolveTemplateString(
            String(cfg.bodyTemplate || '{{requiredService}} • {{email}} • Score {{impactScore}}/100'),
            context
          ).slice(0, 400);
          const [notif] = await db
            .insert(notifications)
            .values({
              kind: String(cfg.kind || 'system'),
              title,
              body,
              entityType: context.leadId ? 'lead' : 'workflow',
              entityId: String(context.leadId || wf.id),
            })
            .returning({ id: notifications.id });
          output = { created: true, notificationId: notif?.id, title };
          break;
        }

        case 'create_comm_draft': {
          const subject = resolveTemplateString(String(cfg.subjectTemplate || 'Follow-up from Vectora AI'), context);
          const body = resolveTemplateString(
            String(cfg.bodyTemplate || 'Hi {{fullName}},\n\nThanks for reaching out about {{requiredService}}.'),
            context
          );
          const [draft] = await db
            .insert(communications)
            .values({
              channel: String(cfg.channel || 'email'),
              direction: 'outbound',
              recipientName: String(context.fullName || ''),
              recipientAddress: String(context.email || 'draft@local'),
              subject,
              body,
              status: 'draft',
              leadId: /^[0-9a-f-]{36}$/i.test(String(context.leadId || '')) ? String(context.leadId) : null,
            })
            .returning({ id: communications.id });
          output = { created: true, draftId: draft?.id, channel: String(cfg.channel || 'email'), status: 'draft' };
          break;
        }

        case 'http_request': {
          const targetUrl = resolveTemplateString(String(cfg.url || ''), context);
          const safe = isSafeOutboundWebhookUrl(targetUrl);
          if (!safe.ok) throw new Error(safe.error);
          const method = String(cfg.method || 'POST').toUpperCase();
          const timeoutMs = Math.min(Math.max(Number(cfg.timeoutMs || 8000), 1000), 20000);
          const res = await fetch(safe.url, {
            method,
            headers: { 'Content-Type': 'application/json', 'User-Agent': 'Vectora-CRM-Automation/1.0' },
            body: method === 'GET' || method === 'HEAD' ? undefined : JSON.stringify(redactSecrets(context)),
            signal: AbortSignal.timeout(timeoutMs),
          });
          const text = await res.text().catch(() => '');
          output = { statusCode: res.status, ok: res.ok, responsePreview: text.slice(0, 500) };
          if (!res.ok) {
            throw new Error(`HTTP request returned status ${res.status}`);
          }
          break;
        }

        case 'connected_app_action': {
          const loaded = await loadConnectedAccountSecret(node.connectedAccountId);
          if (!loaded) {
            output = {
              skipped: true,
              status: 'not_connected',
              message: 'No connected account authorized for this node. Connect an account in Integrations Hub.',
            };
          } else {
            await db.insert(integrationActivityLogs).values({
              integrationId: loaded.account.integrationId,
              connectedAccountId: loaded.account.id,
              actor: 'automation-engine',
              action: String(cfg.action || 'workflow_action'),
              status: 'info',
              detail: `Node "${node.label}" prepared using account "${loaded.account.accountName}".`,
            });
            output = {
              accountId: loaded.account.id,
              accountName: loaded.account.accountName,
              integrationId: loaded.account.integrationId,
              action: String(cfg.action || 'workflow_action'),
              status: 'account_verified',
            };
          }
          break;
        }

        case 'delay': {
          const ms = Math.min(Math.max(Number(cfg.delayMs || 100), 0), 2000);
          await new Promise((resolve) => setTimeout(resolve, ms));
          output = { delayedMs: ms };
          break;
        }

        case 'error_handler': {
          output = { handled: true, note: 'Error boundary active.' };
          break;
        }

        case 'stop': {
          halted = true;
          output = { stopped: true };
          break;
        }

        default: {
          output = { passthrough: true, nodeType: node.nodeType };
        }
      }

      const durationMs = Date.now() - stepStart;
      await db.insert(automationExecutionSteps).values({
        executionId: execution.id,
        nodeKey: node.nodeKey,
        nodeLabel: node.label,
        nodeType: node.nodeType,
        stepOrder,
        status: 'success',
        inputData: stepInputSnapshot,
        outputData: redactSecrets(output),
        durationMs,
        finishedAt: new Date(),
      });
      stepResults.push({ nodeKey: node.nodeKey, label: node.label, status: 'success', durationMs, output: redactSecrets(output) });
    } catch (err) {
      const durationMs = Date.now() - stepStart;
      const msg = err instanceof Error ? err.message : 'Node execution failed';
      finalError = `${node.label}: ${msg}`;
      await db.insert(automationExecutionSteps).values({
        executionId: execution.id,
        nodeKey: node.nodeKey,
        nodeLabel: node.label,
        nodeType: node.nodeType,
        stepOrder,
        status: 'failed',
        inputData: stepInputSnapshot,
        outputData: {},
        errorMessage: redactSecrets(msg),
        durationMs,
        finishedAt: new Date(),
      });
      stepResults.push({ nodeKey: node.nodeKey, label: node.label, status: 'failed', durationMs, output: { error: msg } });
      halted = true;
    }
  }

  const totalDuration = Date.now() - startedMs;
  const finalStatus: 'success' | 'failed' = finalError ? 'failed' : 'success';
  const summary = {
    stepsExecuted: stepResults.length,
    temperature: context.temperature,
    impactScore: context.impactScore,
    followUpTaskId: context.followUpTaskId,
    leadId: context.leadId,
  };

  await db
    .update(automationExecutions)
    .set({
      status: finalStatus,
      outputSummary: redactSecrets(summary),
      errorMessage: finalError,
      durationMs: totalDuration,
      finishedAt: new Date(),
    })
    .where(eq(automationExecutions.id, execution.id));

  await db
    .update(automationWorkflows)
    .set({
      lastRunAt: new Date(),
      lastRunStatus: finalStatus,
      runCount: sql`${automationWorkflows.runCount} + 1`,
      successCount: finalStatus === 'success' ? sql`${automationWorkflows.successCount} + 1` : automationWorkflows.successCount,
      failureCount: finalStatus === 'failed' ? sql`${automationWorkflows.failureCount} + 1` : automationWorkflows.failureCount,
      updatedAt: new Date(),
    })
    .where(eq(automationWorkflows.id, wf.id));

  return {
    executionId: execution.id,
    status: finalStatus,
    steps: stepResults,
    outputSummary: summary,
    errorMessage: finalError || undefined,
  };
}

// ==========================================
// DURABLE DATABASE JOB QUEUE WORKER
// ==========================================
const workerState = {
  running: false,
  workerId: `worker-${process.pid}-${crypto.randomBytes(2).toString('hex')}`,
  lastTickAt: null as string | null,
  jobsProcessed: 0,
  jobsFailed: 0,
  timer: null as ReturnType<typeof setInterval> | null,
};

export function getWorkerHealth() {
  return {
    running: workerState.running,
    workerId: workerState.workerId,
    lastTickAt: workerState.lastTickAt,
    jobsProcessed: workerState.jobsProcessed,
    jobsFailed: workerState.jobsFailed,
  };
}

export async function processNextAutomationJob(): Promise<{
  processed: boolean;
  jobId?: string;
  status?: string;
  executionId?: string;
}> {
  await ensureAutomationSeed();
  workerState.lastTickAt = new Date().toISOString();

  const [job] = await db
    .select()
    .from(automationJobQueue)
    .where(and(eq(automationJobQueue.status, 'pending'), lte(automationJobQueue.availableAt, new Date())))
    .orderBy(asc(automationJobQueue.createdAt))
    .limit(1);

  if (!job) return { processed: false };

  // Optimistic lock claim
  const [locked] = await db
    .update(automationJobQueue)
    .set({
      status: 'running',
      lockedAt: new Date(),
      lockedBy: workerState.workerId,
      attempts: job.attempts + 1,
      updatedAt: new Date(),
    })
    .where(and(eq(automationJobQueue.id, job.id), eq(automationJobQueue.status, 'pending')))
    .returning();

  if (!locked || !locked.workflowId) return { processed: false };

  try {
    const result = await executeWorkflow({
      workflowId: locked.workflowId,
      triggerSource: 'event',
      eventId: locked.eventId,
      payload: (locked.payload || {}) as Record<string, unknown>,
      triggeredBy: workerState.workerId,
      idempotencyKey: locked.idempotencyKey ? `exec:${locked.idempotencyKey}:a${locked.attempts}` : undefined,
    });

    if (result.status === 'success') {
      await db
        .update(automationJobQueue)
        .set({ status: 'completed', executionId: result.executionId, lastError: '', updatedAt: new Date() })
        .where(eq(automationJobQueue.id, locked.id));
      if (locked.eventId) {
        await db
          .update(automationEvents)
          .set({ status: 'processed', processedAt: new Date() })
          .where(eq(automationEvents.id, locked.eventId));
      }
      workerState.jobsProcessed += 1;
      return { processed: true, jobId: locked.id, status: 'completed', executionId: result.executionId };
    }

    throw new Error(result.errorMessage || 'Workflow execution failed.');
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Job failed';
    const exhausted = locked.attempts >= locked.maxAttempts;
    await db
      .update(automationJobQueue)
      .set({
        status: exhausted ? 'dead_letter' : 'pending',
        availableAt: new Date(Date.now() + computeRetryBackoffMs(locked.attempts)),
        lastError: redactSecrets(msg),
        updatedAt: new Date(),
      })
      .where(eq(automationJobQueue.id, locked.id));
    if (exhausted && locked.eventId) {
      await db
        .update(automationEvents)
        .set({ status: 'failed', errorMessage: redactSecrets(msg), processedAt: new Date() })
        .where(eq(automationEvents.id, locked.eventId));
    }
    workerState.jobsFailed += 1;
    return { processed: true, jobId: locked.id, status: exhausted ? 'dead_letter' : 'retry_scheduled' };
  }
}

export async function runDueSchedules(): Promise<number> {
  const due = await db
    .select()
    .from(automationSchedules)
    .where(and(eq(automationSchedules.isActive, true), lte(automationSchedules.nextRunAt, new Date())))
    .limit(10);

  let triggered = 0;
  for (const sched of due) {
    const nextRun = new Date(Date.now() + Math.max(5, sched.intervalMinutes) * 60_000);
    await db
      .update(automationSchedules)
      .set({ lastRunAt: new Date(), nextRunAt: nextRun, updatedAt: new Date() })
      .where(eq(automationSchedules.id, sched.id));

    await db
      .insert(automationJobQueue)
      .values({
        jobType: 'run_workflow',
        workflowId: sched.workflowId,
        idempotencyKey: `sched:${sched.id}:${Math.floor(Date.now() / 60_000)}`,
        payload: { scheduleId: sched.id, scheduleName: sched.name, triggeredAt: new Date().toISOString() },
        status: 'pending',
      })
      .onConflictDoNothing();
    triggered += 1;
  }
  return triggered;
}

export function startAutomationWorker(intervalMs = 4000): void {
  if (workerState.timer) return;
  workerState.running = true;
  let busy = false;
  let lastErrorAt = 0;
  let lastSkippedNotice = false;
  workerState.timer = setInterval(async () => {
    if (busy) return;
    if (!isSqlConfigured()) {
      if (!lastSkippedNotice) {
        lastSkippedNotice = true;
        console.warn('[AutomationWorker] Database is not configured; background polling paused.');
      }
      return;
    }
    lastSkippedNotice = false;
    busy = true;
    try {
      await processNextAutomationJob();
      await runDueSchedules();
    } catch (err) {
      const now = Date.now();
      if (now - lastErrorAt > 60_000) {
        lastErrorAt = now;
        console.error('[AutomationWorker] tick error (throttled 60s):', err);
      }
    } finally {
      busy = false;
    }
  }, intervalMs);
  workerState.timer.unref?.();
}

export function stopAutomationWorker(): void {
  if (workerState.timer) {
    clearInterval(workerState.timer);
    workerState.timer = null;
  }
  workerState.running = false;
}

// Drain queue synchronously for tests/admin manual flush
export async function drainAutomationQueue(maxJobs = 10): Promise<number> {
  let count = 0;
  for (let i = 0; i < maxJobs; i++) {
    const res = await processNextAutomationJob();
    if (!res.processed) break;
    count += 1;
  }
  return count;
}

export async function getRecentAutomationMetrics() {
  const [execTotal] = await db.select({ count: sql<number>`count(*)::int` }).from(automationExecutions);
  const [execOk] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(automationExecutions)
    .where(eq(automationExecutions.status, 'success'));
  const [execFail] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(automationExecutions)
    .where(eq(automationExecutions.status, 'failed'));
  const [wfTotal] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(automationWorkflows)
    .where(and(eq(automationWorkflows.isTemplate, false), isNull(automationWorkflows.deletedAt)));
  const [wfActive] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(automationWorkflows)
    .where(and(eq(automationWorkflows.status, 'active'), eq(automationWorkflows.isTemplate, false), isNull(automationWorkflows.deletedAt)));
  const [queuePending] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(automationJobQueue)
    .where(eq(automationJobQueue.status, 'pending'));
  const [queueDead] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(automationJobQueue)
    .where(eq(automationJobQueue.status, 'dead_letter'));
  const recent = await db
    .select()
    .from(automationExecutions)
    .orderBy(desc(automationExecutions.createdAt))
    .limit(15);

  return {
    workflowsTotal: wfTotal?.count || 0,
    workflowsActive: wfActive?.count || 0,
    executionsTotal: execTotal?.count || 0,
    executionsSucceeded: execOk?.count || 0,
    executionsFailed: execFail?.count || 0,
    queuePending: queuePending?.count || 0,
    deadLetterCount: queueDead?.count || 0,
    recentExecutions: recent,
    worker: getWorkerHealth(),
  };
}

import crypto from 'node:crypto';
import { GoogleGenAI } from '@google/genai';
import type { Request, RequestHandler, Response } from 'express';
import { Router } from 'express';
import { and, asc, desc, eq, isNull, sql } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '../db/index.ts';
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
  automationWorkflows,
  integrationWebhookSubscriptions,
  leads,
  projects,
  tasks,
} from '../db/schema.ts';
import { isSafeOutboundWebhookUrl, signWebhookPayload, verifyWebhookSignature } from './crmHelpers.ts';
import {
  decryptSecretObject,
  encryptSecretObject,
  redactSecrets,
  stripSecretsFromWorkflow,
} from './cryptoVault.ts';
import {
  ensureAutomationSeed,
  executeWorkflow,
  getRecentAutomationMetrics,
  getWorkerHealth,
  processNextAutomationJob,
  publishAutomationEvent,
  validateAndSortWorkflowGraph,
} from './automationEngine.ts';
import { AUTOMATION_CATEGORIES, WORKFLOW_NODE_PALETTE } from './integrationsCatalog.ts';

function isValidUuid(id: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);
}

// Public incoming webhook handler: /api/webhooks/in/:token
export async function handleIncomingWebhook(req: Request, res: Response): Promise<void> {
  try {
    const token = String(req.params.token || '').trim();
    if (!token) return void res.status(400).json({ error: 'Missing webhook token.' });

    const [sub] = await db
      .select()
      .from(integrationWebhookSubscriptions)
      .where(and(eq(integrationWebhookSubscriptions.webhookToken, token), eq(integrationWebhookSubscriptions.direction, 'incoming')))
      .limit(1);

    if (!sub || !sub.isActive) {
      return void res.status(404).json({ error: 'Webhook endpoint not found or inactive.' });
    }

    // Optional HMAC verification if signing secret configured
    if (sub.secretCiphertext && sub.secretIv && sub.secretAuthTag) {
      const secretObj = decryptSecretObject({
        ciphertext: sub.secretCiphertext,
        iv: sub.secretIv,
        authTag: sub.secretAuthTag,
      });
      const signingSecret = String(secretObj.signingSecret || '');
      const sig = String(req.headers['x-webhook-signature'] || '');
      const ts = String(req.headers['x-webhook-timestamp'] || '');
      if (signingSecret) {
        const rawBody = JSON.stringify(req.body || {});
        if (!verifyWebhookSignature(signingSecret, ts, rawBody, sig)) {
          return void res.status(401).json({ error: 'Invalid webhook HMAC signature or expired timestamp.' });
        }
      }
    }

    const idempotencyKey =
      String(req.headers['x-idempotency-key'] || '').trim() ||
      `webhook:${sub.id}:${crypto.createHash('sha256').update(JSON.stringify(req.body || {})).digest('hex').slice(0, 16)}`;

    const eventName = (Array.isArray(sub.events) && sub.events[0]) || 'webhook.received';
    const result = await publishAutomationEvent({
      eventName: String(eventName),
      sourceModule: 'webhook',
      entityType: 'webhook',
      entityId: sub.id,
      idempotencyKey,
      payload: typeof req.body === 'object' && req.body ? (req.body as Record<string, unknown>) : {},
    });

    await db
      .update(integrationWebhookSubscriptions)
      .set({
        lastTriggeredAt: new Date(),
        lastStatusCode: 202,
        lastResponseSummary: result.duplicate ? 'Duplicate ignored' : `Queued ${result.queuedJobs} workflow(s)`,
        updatedAt: new Date(),
      })
      .where(eq(integrationWebhookSubscriptions.id, sub.id));

    res.status(202).json({ ok: true, ...result });
  } catch (err) {
    console.error('[Webhook] incoming error:', err);
    res.status(500).json({ error: 'Webhook processing error.' });
  }
}

export function createAutomationRouter(requireOwner: RequestHandler): Router {
  const router = Router();

  router.use(async (_req, _res, next) => {
    await ensureAutomationSeed();
    next();
  });

  // ── AUTOMATION CENTER METRICS & CATALOG ──
  router.get('/automations/overview', requireOwner, async (_req, res) => {
    try {
      const metrics = await getRecentAutomationMetrics();
      const byCategory = await db
        .select({ category: automationWorkflows.category, count: sql<number>`count(*)::int` })
        .from(automationWorkflows)
        .where(and(eq(automationWorkflows.isTemplate, false), isNull(automationWorkflows.deletedAt)))
        .groupBy(automationWorkflows.category);

      res.json({
        metrics,
        categories: AUTOMATION_CATEGORIES,
        nodePalette: WORKFLOW_NODE_PALETTE,
        byCategory,
      });
    } catch (err) {
      console.error('[Automations] overview error:', err);
      res.status(500).json({ error: 'Failed to load automation overview.' });
    }
  });

  // List workflows + templates
  router.get('/automations/workflows', requireOwner, async (req, res) => {
    try {
      const includeTemplates = req.query.templates === 'true';
      const category = typeof req.query.category === 'string' ? req.query.category.trim() : '';
      const conds = [isNull(automationWorkflows.deletedAt)];
      if (!includeTemplates) conds.push(eq(automationWorkflows.isTemplate, false));
      if (category && category !== 'all') conds.push(eq(automationWorkflows.category, category));

      const rows = await db
        .select()
        .from(automationWorkflows)
        .where(and(...conds))
        .orderBy(asc(automationWorkflows.isTemplate), desc(automationWorkflows.updatedAt));
      res.json({ workflows: rows });
    } catch (err) {
      console.error('[Automations] list error:', err);
      res.status(500).json({ error: 'Failed to list workflows.' });
    }
  });

  // Get single workflow with nodes, connections, and schedules
  router.get('/automations/workflows/:id', requireOwner, async (req, res) => {
    if (!isValidUuid(req.params.id)) return void res.status(400).json({ error: 'Invalid workflow ID.' });
    const [wf] = await db
      .select()
      .from(automationWorkflows)
      .where(and(eq(automationWorkflows.id, req.params.id), isNull(automationWorkflows.deletedAt)))
      .limit(1);
    if (!wf) return void res.status(404).json({ error: 'Workflow not found.' });

    const nodes = await db.select().from(automationNodes).where(eq(automationNodes.workflowId, wf.id)).orderBy(asc(automationNodes.positionX));
    const connections = await db.select().from(automationConnections).where(eq(automationConnections.workflowId, wf.id));
    const schedules = await db.select().from(automationSchedules).where(eq(automationSchedules.workflowId, wf.id));
    res.json({ workflow: wf, nodes, connections, schedules });
  });

  const saveWorkflowSchema = z.object({
    name: z.string().min(2).max(160),
    description: z.string().max(1000).optional(),
    category: z.enum(['lead_generation', 'client_management', 'portfolio_content', 'communication', 'ai_portfolio']),
    status: z.enum(['active', 'draft', 'paused']).optional(),
    isAiPowered: z.boolean().optional(),
    triggerEvent: z.string().min(2).max(80).optional(),
    tags: z.array(z.string()).optional(),
    nodes: z
      .array(
        z.object({
          nodeKey: z.string().min(1).max(80),
          nodeType: z.string().min(1).max(80),
          category: z.string().min(1).max(40),
          label: z.string().min(1).max(120),
          positionX: z.number(),
          positionY: z.number(),
          config: z.record(z.string(), z.unknown()).optional(),
          connectedAccountId: z.string().nullable().optional(),
          isDisabled: z.boolean().optional(),
        })
      )
      .optional(),
    connections: z
      .array(
        z.object({
          sourceNodeKey: z.string().min(1),
          targetNodeKey: z.string().min(1),
          sourceHandle: z.string().optional(),
          targetHandle: z.string().optional(),
          label: z.string().optional(),
        })
      )
      .optional(),
  });

  router.post('/automations/workflows', requireOwner, async (req, res) => {
    const parsed = saveWorkflowSchema.safeParse(req.body);
    if (!parsed.success) return void res.status(400).json({ error: 'Invalid workflow definition.' });

    const nodes = parsed.data.nodes || [
      { nodeKey: 'trigger_1', nodeType: 'manual_trigger', category: 'trigger', label: 'Manual Trigger', positionX: 120, positionY: 180, config: {} },
    ];
    const connections = parsed.data.connections || [];
    const graphCheck = validateAndSortWorkflowGraph(nodes, connections);
    if (!graphCheck.valid) {
      return void res.status(400).json({ error: graphCheck.errors.join(' ') });
    }

    const slug = `${parsed.data.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 48)}-${crypto.randomBytes(2).toString('hex')}`;
    const [wf] = await db
      .insert(automationWorkflows)
      .values({
        slug,
        name: parsed.data.name.trim(),
        description: parsed.data.description || '',
        category: parsed.data.category,
        status: parsed.data.status || 'draft',
        isTemplate: false,
        isAiPowered: Boolean(parsed.data.isAiPowered || nodes.some((n) => n.category === 'ai')),
        triggerEvent: parsed.data.triggerEvent || 'manual',
        tags: parsed.data.tags || [],
      })
      .returning();

    await db.insert(automationNodes).values(
      nodes.map((n) => ({
        workflowId: wf.id,
        nodeKey: n.nodeKey,
        nodeType: n.nodeType,
        category: n.category,
        label: n.label,
        positionX: Math.round(n.positionX),
        positionY: Math.round(n.positionY),
        config: n.config || {},
        connectedAccountId: n.connectedAccountId && isValidUuid(n.connectedAccountId) ? n.connectedAccountId : null,
        isDisabled: Boolean(n.isDisabled),
      }))
    );

    if (connections.length > 0) {
      await db.insert(automationConnections).values(
        connections.map((c) => ({
          workflowId: wf.id,
          sourceNodeKey: c.sourceNodeKey,
          targetNodeKey: c.targetNodeKey,
          sourceHandle: c.sourceHandle || 'default',
          targetHandle: c.targetHandle || 'default',
          label: c.label || '',
        }))
      );
    }

    res.status(201).json({ workflow: wf, warnings: graphCheck.warnings });
  });

  // Update workflow graph + metadata
  router.put('/automations/workflows/:id', requireOwner, async (req, res) => {
    if (!isValidUuid(req.params.id)) return void res.status(400).json({ error: 'Invalid ID.' });
    const parsed = saveWorkflowSchema.partial().safeParse(req.body);
    if (!parsed.success) return void res.status(400).json({ error: 'Invalid workflow update.' });

    const [existing] = await db.select().from(automationWorkflows).where(eq(automationWorkflows.id, req.params.id)).limit(1);
    if (!existing) return void res.status(404).json({ error: 'Workflow not found.' });

    if (parsed.data.nodes) {
      const check = validateAndSortWorkflowGraph(parsed.data.nodes, parsed.data.connections || []);
      if (!check.valid) return void res.status(400).json({ error: check.errors.join(' ') });

      await db.delete(automationNodes).where(eq(automationNodes.workflowId, existing.id));
      await db.delete(automationConnections).where(eq(automationConnections.workflowId, existing.id));
      await db.insert(automationNodes).values(
        parsed.data.nodes.map((n) => ({
          workflowId: existing.id,
          nodeKey: n.nodeKey,
          nodeType: n.nodeType,
          category: n.category,
          label: n.label,
          positionX: Math.round(n.positionX),
          positionY: Math.round(n.positionY),
          config: n.config || {},
          connectedAccountId: n.connectedAccountId && isValidUuid(n.connectedAccountId) ? n.connectedAccountId : null,
          isDisabled: Boolean(n.isDisabled),
        }))
      );
      if (parsed.data.connections && parsed.data.connections.length > 0) {
        await db.insert(automationConnections).values(
          parsed.data.connections.map((c) => ({
            workflowId: existing.id,
            sourceNodeKey: c.sourceNodeKey,
            targetNodeKey: c.targetNodeKey,
            sourceHandle: c.sourceHandle || 'default',
            targetHandle: c.targetHandle || 'default',
            label: c.label || '',
          }))
        );
      }
    }

    const [updated] = await db
      .update(automationWorkflows)
      .set({
        name: parsed.data.name ?? existing.name,
        description: parsed.data.description ?? existing.description,
        category: parsed.data.category ?? existing.category,
        status: parsed.data.status ?? existing.status,
        triggerEvent: parsed.data.triggerEvent ?? existing.triggerEvent,
        isAiPowered: parsed.data.isAiPowered ?? existing.isAiPowered,
        tags: parsed.data.tags ?? existing.tags,
        version: existing.version + 1,
        updatedAt: new Date(),
      })
      .where(eq(automationWorkflows.id, existing.id))
      .returning();

    res.json({ workflow: updated });
  });

  // Duplicate workflow (or instantiate from template)
  router.post('/automations/workflows/:id/duplicate', requireOwner, async (req, res) => {
    if (!isValidUuid(req.params.id)) return void res.status(400).json({ error: 'Invalid ID.' });
    const [src] = await db.select().from(automationWorkflows).where(eq(automationWorkflows.id, req.params.id)).limit(1);
    if (!src) return void res.status(404).json({ error: 'Source workflow not found.' });

    const srcNodes = await db.select().from(automationNodes).where(eq(automationNodes.workflowId, src.id));
    const srcEdges = await db.select().from(automationConnections).where(eq(automationConnections.workflowId, src.id));

    const slug = `${src.slug}-copy-${crypto.randomBytes(2).toString('hex')}`;
    const [copy] = await db
      .insert(automationWorkflows)
      .values({
        slug,
        name: `${src.name}${src.isTemplate ? '' : ' (Copy)'}`,
        description: src.description,
        category: src.category,
        status: 'draft',
        isTemplate: false,
        isAiPowered: src.isAiPowered,
        triggerEvent: src.triggerEvent,
        tags: src.tags,
      })
      .returning();

    if (srcNodes.length > 0) {
      await db.insert(automationNodes).values(
        srcNodes.map((n) => ({
          workflowId: copy.id,
          nodeKey: n.nodeKey,
          nodeType: n.nodeType,
          category: n.category,
          label: n.label,
          positionX: n.positionX,
          positionY: n.positionY,
          config: n.config,
          isDisabled: n.isDisabled,
        }))
      );
    }
    if (srcEdges.length > 0) {
      await db.insert(automationConnections).values(
        srcEdges.map((e) => ({
          workflowId: copy.id,
          sourceNodeKey: e.sourceNodeKey,
          targetNodeKey: e.targetNodeKey,
          sourceHandle: e.sourceHandle,
          targetHandle: e.targetHandle,
          label: e.label,
        }))
      );
    }

    res.status(201).json({ workflow: copy });
  });

  // Export workflow JSON strictly without secrets
  router.get('/automations/workflows/:id/export', requireOwner, async (req, res) => {
    if (!isValidUuid(req.params.id)) return void res.status(400).json({ error: 'Invalid ID.' });
    const [wf] = await db.select().from(automationWorkflows).where(eq(automationWorkflows.id, req.params.id)).limit(1);
    if (!wf) return void res.status(404).json({ error: 'Workflow not found.' });
    const nodes = await db.select().from(automationNodes).where(eq(automationNodes.workflowId, wf.id));
    const connections = await db.select().from(automationConnections).where(eq(automationConnections.workflowId, wf.id));

    const safePayload = stripSecretsFromWorkflow({
      schemaVersion: '1.0',
      exportedAt: new Date().toISOString(),
      containsSecrets: false,
      workflow: {
        name: wf.name,
        description: wf.description,
        category: wf.category,
        triggerEvent: wf.triggerEvent,
        isAiPowered: wf.isAiPowered,
        tags: wf.tags,
      },
      nodes: nodes.map((n) => ({
        nodeKey: n.nodeKey,
        nodeType: n.nodeType,
        category: n.category,
        label: n.label,
        positionX: n.positionX,
        positionY: n.positionY,
        config: n.config,
        connectedAccountId: n.connectedAccountId,
        isDisabled: n.isDisabled,
      })),
      connections: connections.map((c) => ({
        sourceNodeKey: c.sourceNodeKey,
        targetNodeKey: c.targetNodeKey,
        sourceHandle: c.sourceHandle,
        targetHandle: c.targetHandle,
        label: c.label,
      })),
    });

    res.json(safePayload);
  });

  // Import workflow JSON safely (validates DAG & strips secrets)
  router.post('/automations/workflows/import', requireOwner, async (req, res) => {
    try {
      const cleaned = stripSecretsFromWorkflow((req.body || {}) as Record<string, unknown>);
      const meta = (cleaned.workflow || {}) as Record<string, unknown>;
      const rawNodes = Array.isArray(cleaned.nodes) ? cleaned.nodes : [];
      const rawEdges = Array.isArray(cleaned.connections) ? cleaned.connections : [];

      const name = String(meta.name || '').trim();
      const cat = String(meta.category || 'lead_generation');
      const allowedCats = ['lead_generation', 'client_management', 'portfolio_content', 'communication', 'ai_portfolio'];
      if (!name || !allowedCats.includes(cat)) {
        return void res.status(400).json({ error: 'Import JSON must contain a valid workflow name and category.' });
      }
      const typedNodes = rawNodes as Array<Record<string, unknown>>;
      const typedEdges = rawEdges as Array<Record<string, unknown>>;
      const check = validateAndSortWorkflowGraph(
        typedNodes.map((n) => ({ nodeKey: String(n.nodeKey || ''), nodeType: String(n.nodeType || ''), category: String(n.category || 'data') })),
        typedEdges.map((e) => ({ sourceNodeKey: String(e.sourceNodeKey || ''), targetNodeKey: String(e.targetNodeKey || '') }))
      );
      if (!check.valid) return void res.status(400).json({ error: `Invalid imported workflow: ${check.errors.join(' ')}` });

      const slug = `${name.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 48)}-imp-${crypto.randomBytes(2).toString('hex')}`;
      const [created] = await db
        .insert(automationWorkflows)
        .values({
          slug,
          name,
          description: String(meta.description || ''),
          category: cat,
          status: 'draft',
          isTemplate: false,
          isAiPowered: Boolean(meta.isAiPowered),
          triggerEvent: String(meta.triggerEvent || 'manual'),
          tags: Array.isArray(meta.tags) ? meta.tags.map(String) : ['imported'],
        })
        .returning();

      await db.insert(automationNodes).values(
        typedNodes.map((n, idx) => ({
          workflowId: created.id,
          nodeKey: String(n.nodeKey),
          nodeType: String(n.nodeType),
          category: String(n.category || 'data'),
          label: String(n.label || n.nodeType),
          positionX: Number(n.positionX ?? 120 + idx * 240),
          positionY: Number(n.positionY ?? 180),
          config: (n.config && typeof n.config === 'object' ? n.config : {}) as Record<string, unknown>,
          connectedAccountId: null, // Must re-bind connected accounts locally
          isDisabled: Boolean(n.isDisabled),
        }))
      );
      if (typedEdges.length > 0) {
        await db.insert(automationConnections).values(
          typedEdges.map((e) => ({
            workflowId: created.id,
            sourceNodeKey: String(e.sourceNodeKey),
            targetNodeKey: String(e.targetNodeKey),
            sourceHandle: String(e.sourceHandle || 'default'),
            targetHandle: String(e.targetHandle || 'default'),
            label: String(e.label || ''),
          }))
        );
      }

      res.status(201).json({ workflow: created, note: 'Imported safely as draft without embedded secrets.' });
    } catch (err) {
      console.error('[Automations] import error:', err);
      res.status(400).json({ error: 'Invalid workflow JSON format.' });
    }
  });

  // Soft delete workflow
  router.delete('/automations/workflows/:id', requireOwner, async (req, res) => {
    if (!isValidUuid(req.params.id)) return void res.status(400).json({ error: 'Invalid ID.' });
    await db.update(automationWorkflows).set({ deletedAt: new Date(), status: 'paused' }).where(eq(automationWorkflows.id, req.params.id));
    res.json({ ok: true });
  });

  // Manual test run
  router.post('/automations/workflows/:id/run', requireOwner, async (req, res) => {
    if (!isValidUuid(req.params.id)) return void res.status(400).json({ error: 'Invalid ID.' });
    try {
      const payload = (req.body?.payload && typeof req.body.payload === 'object' ? req.body.payload : {}) as Record<string, unknown>;
      const result = await executeWorkflow({
        workflowId: req.params.id,
        triggerSource: 'manual',
        payload,
        triggeredBy: 'owner-test-run',
      });
      res.json(result);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Execution failed.' });
    }
  });

  // ── EXECUTION MONITOR & QUEUE HEALTH ──
  router.get('/executions', requireOwner, async (req, res) => {
    const status = typeof req.query.status === 'string' ? req.query.status.trim() : '';
    const rows = await db
      .select({
        id: automationExecutions.id,
        workflowId: automationExecutions.workflowId,
        workflowName: automationWorkflows.name,
        triggerSource: automationExecutions.triggerSource,
        status: automationExecutions.status,
        outputSummary: automationExecutions.outputSummary,
        errorMessage: automationExecutions.errorMessage,
        durationMs: automationExecutions.durationMs,
        triggeredBy: automationExecutions.triggeredBy,
        createdAt: automationExecutions.createdAt,
        finishedAt: automationExecutions.finishedAt,
      })
      .from(automationExecutions)
      .leftJoin(automationWorkflows, eq(automationWorkflows.id, automationExecutions.workflowId))
      .where(status && status !== 'all' ? eq(automationExecutions.status, status) : undefined)
      .orderBy(desc(automationExecutions.createdAt))
      .limit(100);

    const queue = await db
      .select()
      .from(automationJobQueue)
      .orderBy(desc(automationJobQueue.createdAt))
      .limit(50);

    const events = await db
      .select()
      .from(automationEvents)
      .orderBy(desc(automationEvents.createdAt))
      .limit(40);

    res.json({ executions: rows, queue, events, worker: getWorkerHealth() });
  });

  router.get('/executions/:id/steps', requireOwner, async (req, res) => {
    if (!isValidUuid(req.params.id)) return void res.status(400).json({ error: 'Invalid ID.' });
    const steps = await db
      .select()
      .from(automationExecutionSteps)
      .where(eq(automationExecutionSteps.executionId, req.params.id))
      .orderBy(asc(automationExecutionSteps.stepOrder));
    res.json({ steps });
  });

  router.post('/executions/:id/retry', requireOwner, async (req, res) => {
    if (!isValidUuid(req.params.id)) return void res.status(400).json({ error: 'Invalid ID.' });
    const [exec] = await db.select().from(automationExecutions).where(eq(automationExecutions.id, req.params.id)).limit(1);
    if (!exec) return void res.status(404).json({ error: 'Execution not found.' });
    const result = await executeWorkflow({
      workflowId: exec.workflowId,
      triggerSource: 'retry',
      payload: (exec.inputPayload || {}) as Record<string, unknown>,
      triggeredBy: 'owner-retry',
    });
    res.json(result);
  });

  router.post('/executions/:id/cancel', requireOwner, async (req, res) => {
    if (!isValidUuid(req.params.id)) return void res.status(400).json({ error: 'Invalid ID.' });
    const [updated] = await db
      .update(automationExecutions)
      .set({ status: 'cancelled', finishedAt: new Date() })
      .where(eq(automationExecutions.id, req.params.id))
      .returning({ id: automationExecutions.id, status: automationExecutions.status });
    res.json({ execution: updated });
  });

  router.post('/executions/queue/:jobId/retry', requireOwner, async (req, res) => {
    if (!isValidUuid(req.params.jobId)) return void res.status(400).json({ error: 'Invalid job ID.' });
    await db
      .update(automationJobQueue)
      .set({ status: 'pending', attempts: 0, availableAt: new Date(), lastError: '', updatedAt: new Date() })
      .where(eq(automationJobQueue.id, req.params.jobId));
    const processed = await processNextAutomationJob();
    res.json({ ok: true, processed });
  });

  router.post('/executions/queue/flush', requireOwner, async (_req, res) => {
    const processed = await processNextAutomationJob();
    res.json({ ok: true, processed });
  });

  // ── AI AGENTS ──
  router.get('/ai-agents', requireOwner, async (_req, res) => {
    const agents = await db.select().from(aiAgents).orderBy(asc(aiAgents.createdAt));
    const perms = await db.select().from(aiAgentToolPermissions);
    const byAgent = new Map<string, typeof perms>();
    for (const p of perms) {
      const list = byAgent.get(p.agentId) || [];
      list.push(p);
      byAgent.set(p.agentId, list);
    }
    res.json({
      agents: agents.map((a) => ({
        ...a,
        tools: byAgent.get(a.id) || [],
      })),
    });
  });

  router.patch('/ai-agents/:id', requireOwner, async (req, res) => {
    if (!isValidUuid(req.params.id)) return void res.status(400).json({ error: 'Invalid agent ID.' });
    const [existing] = await db.select().from(aiAgents).where(eq(aiAgents.id, req.params.id)).limit(1);
    if (!existing) return void res.status(404).json({ error: 'AI agent not found.' });

    const [updated] = await db
      .update(aiAgents)
      .set({
        name: typeof req.body?.name === 'string' ? req.body.name.trim().slice(0, 120) : existing.name,
        description: typeof req.body?.description === 'string' ? req.body.description.slice(0, 600) : existing.description,
        model: typeof req.body?.model === 'string' ? req.body.model.trim() : existing.model,
        systemInstructions: typeof req.body?.systemInstructions === 'string' ? req.body.systemInstructions.slice(0, 4000) : existing.systemInstructions,
        memoryEnabled: typeof req.body?.memoryEnabled === 'boolean' ? req.body.memoryEnabled : existing.memoryEnabled,
        requireApprovalHighImpact:
          typeof req.body?.requireApprovalHighImpact === 'boolean'
            ? req.body.requireApprovalHighImpact
            : existing.requireApprovalHighImpact,
        isEnabled: typeof req.body?.isEnabled === 'boolean' ? req.body.isEnabled : existing.isEnabled,
        updatedAt: new Date(),
      })
      .where(eq(aiAgents.id, existing.id))
      .returning();

    res.json({ agent: updated });
  });

  router.post('/ai-agents/:id/run', requireOwner, async (req, res) => {
    if (!isValidUuid(req.params.id)) return void res.status(400).json({ error: 'Invalid agent ID.' });
    const prompt = String(req.body?.prompt || '').trim();
    if (!prompt) return void res.status(400).json({ error: 'Prompt is required.' });

    const [agent] = await db.select().from(aiAgents).where(eq(aiAgents.id, req.params.id)).limit(1);
    if (!agent) return void res.status(404).json({ error: 'Agent not found.' });

    const apiKey = process.env.GEMINI_API_KEY?.trim();
    if (!apiKey) {
      return void res.status(503).json({ error: 'GEMINI_API_KEY is not configured on the server.' });
    }

    // Gather grounded read-only CRM snapshot
    const [leadCount] = await db.select({ count: sql<number>`count(*)::int` }).from(leads).where(isNull(leads.deletedAt));
    const [taskCount] = await db.select({ count: sql<number>`count(*)::int` }).from(tasks).where(isNull(tasks.deletedAt));
    const [projCount] = await db.select({ count: sql<number>`count(*)::int` }).from(projects).where(isNull(projects.deletedAt));

    try {
      const ai = new GoogleGenAI({ apiKey });
      const interaction = await ai.interactions.create({
        model: agent.model || 'gemini-helium',
        input: [
          `System Role: ${agent.systemInstructions}`,
          `Live CRM Snapshot: ${leadCount?.count || 0} leads, ${taskCount?.count || 0} tasks, ${projCount?.count || 0} projects.`,
          `User Request: ${prompt.slice(0, 2000)}`,
        ].join('\n\n'),
        store: false,
      });

      const reply = (interaction.output_text || '').trim();
      await db
        .update(aiAgents)
        .set({ runCount: sql`${aiAgents.runCount} + 1`, lastRunAt: new Date(), lastError: '', updatedAt: new Date() })
        .where(eq(aiAgents.id, agent.id));

      res.json({ ok: true, model: agent.model, reply, approvalBoundary: agent.requireApprovalHighImpact });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Agent execution error';
      await db.update(aiAgents).set({ lastError: msg, updatedAt: new Date() }).where(eq(aiAgents.id, agent.id));
      res.status(502).json({ error: msg });
    }
  });

  // ── API & WEBHOOK MANAGER ──
  router.get('/webhooks', requireOwner, async (_req, res) => {
    const rows = await db
      .select({
        id: integrationWebhookSubscriptions.id,
        integrationId: integrationWebhookSubscriptions.integrationId,
        direction: integrationWebhookSubscriptions.direction,
        name: integrationWebhookSubscriptions.name,
        endpointUrl: integrationWebhookSubscriptions.endpointUrl,
        webhookToken: integrationWebhookSubscriptions.webhookToken,
        httpMethod: integrationWebhookSubscriptions.httpMethod,
        events: integrationWebhookSubscriptions.events,
        timeoutMs: integrationWebhookSubscriptions.timeoutMs,
        maxRetries: integrationWebhookSubscriptions.maxRetries,
        isActive: integrationWebhookSubscriptions.isActive,
        lastTriggeredAt: integrationWebhookSubscriptions.lastTriggeredAt,
        lastStatusCode: integrationWebhookSubscriptions.lastStatusCode,
        lastResponseSummary: integrationWebhookSubscriptions.lastResponseSummary,
        createdAt: integrationWebhookSubscriptions.createdAt,
        hasSecret: sql<boolean>`length(coalesce(${integrationWebhookSubscriptions.secretCiphertext}, '')) > 0`,
      })
      .from(integrationWebhookSubscriptions)
      .orderBy(desc(integrationWebhookSubscriptions.createdAt));

    res.json({ webhooks: rows });
  });

  const webhookSchema = z.object({
    name: z.string().min(2).max(120),
    integrationId: z.string().min(2).max(60).optional(),
    direction: z.enum(['incoming', 'outgoing']),
    endpointUrl: z.string().max(500).optional(),
    httpMethod: z.enum(['POST', 'PUT', 'PATCH', 'GET']).optional(),
    events: z.array(z.string()).optional(),
    timeoutMs: z.number().int().min(1000).max(30000).optional(),
    maxRetries: z.number().int().min(0).max(5).optional(),
    signingSecret: z.string().max(200).optional(),
    isActive: z.boolean().optional(),
  });

  router.post('/webhooks', requireOwner, async (req, res) => {
    const parsed = webhookSchema.safeParse(req.body);
    if (!parsed.success) return void res.status(400).json({ error: 'Invalid webhook payload.' });

    if (parsed.data.direction === 'outgoing') {
      const check = isSafeOutboundWebhookUrl(parsed.data.endpointUrl || '');
      if (!check.ok) return void res.status(400).json({ error: check.error });
    }

    const token = `wh_${crypto.randomBytes(16).toString('hex')}`;
    const secretBlob = parsed.data.signingSecret?.trim()
      ? encryptSecretObject({ signingSecret: parsed.data.signingSecret.trim() })
      : null;

    const [created] = await db
      .insert(integrationWebhookSubscriptions)
      .values({
        integrationId: parsed.data.integrationId || 'google_gemini',
        direction: parsed.data.direction,
        name: parsed.data.name.trim(),
        endpointUrl: parsed.data.endpointUrl || '',
        webhookToken: token,
        httpMethod: parsed.data.httpMethod || 'POST',
        events: parsed.data.events || ['lead.created'],
        timeoutMs: parsed.data.timeoutMs || 10000,
        maxRetries: parsed.data.maxRetries ?? 3,
        secretCiphertext: secretBlob?.ciphertext || '',
        secretIv: secretBlob?.iv || '',
        secretAuthTag: secretBlob?.authTag || '',
        isActive: parsed.data.isActive !== false,
      })
      .returning({
        id: integrationWebhookSubscriptions.id,
        name: integrationWebhookSubscriptions.name,
        direction: integrationWebhookSubscriptions.direction,
        webhookToken: integrationWebhookSubscriptions.webhookToken,
        endpointUrl: integrationWebhookSubscriptions.endpointUrl,
        events: integrationWebhookSubscriptions.events,
        isActive: integrationWebhookSubscriptions.isActive,
      });

    res.status(201).json({
      webhook: created,
      incomingPath: parsed.data.direction === 'incoming' ? `/api/webhooks/in/${created.webhookToken}` : undefined,
    });
  });

  router.post('/webhooks/:id/test', requireOwner, async (req, res) => {
    if (!isValidUuid(req.params.id)) return void res.status(400).json({ error: 'Invalid ID.' });
    const [wh] = await db
      .select()
      .from(integrationWebhookSubscriptions)
      .where(eq(integrationWebhookSubscriptions.id, req.params.id))
      .limit(1);
    if (!wh) return void res.status(404).json({ error: 'Webhook not found.' });

    if (wh.direction === 'incoming') {
      const evt = await publishAutomationEvent({
        eventName: (Array.isArray(wh.events) && wh.events[0]) || 'webhook.test',
        sourceModule: 'webhook_test',
        entityType: 'webhook',
        entityId: wh.id,
        payload: { test: true, webhookName: wh.name, sentAt: new Date().toISOString() },
      });
      await db
        .update(integrationWebhookSubscriptions)
        .set({ lastTriggeredAt: new Date(), lastStatusCode: 202, lastResponseSummary: `Test event queued (${evt.queuedJobs})` })
        .where(eq(integrationWebhookSubscriptions.id, wh.id));
      res.json({ ok: true, mode: 'incoming_event', ...evt });
      return;
    }

    const safe = isSafeOutboundWebhookUrl(wh.endpointUrl || '');
    if (!safe.ok) return void res.status(400).json({ error: safe.error });

    const body = JSON.stringify({ event: 'webhook.test', name: wh.name, sentAt: new Date().toISOString() });
    const ts = String(Math.floor(Date.now() / 1000));
    const headers: Record<string, string> = { 'Content-Type': 'application/json', 'X-Webhook-Timestamp': ts };
    if (wh.secretCiphertext && wh.secretIv && wh.secretAuthTag) {
      const dec = decryptSecretObject({ ciphertext: wh.secretCiphertext, iv: wh.secretIv, authTag: wh.secretAuthTag });
      if (dec.signingSecret) {
        headers['X-Webhook-Signature'] = `sha256=${signWebhookPayload(String(dec.signingSecret), ts, body)}`;
      }
    }

    try {
      const r = await fetch(safe.url, { method: wh.httpMethod || 'POST', headers, body, signal: AbortSignal.timeout(wh.timeoutMs || 10000) });
      const text = await r.text().catch(() => '');
      await db
        .update(integrationWebhookSubscriptions)
        .set({
          lastTriggeredAt: new Date(),
          lastStatusCode: r.status,
          lastResponseSummary: redactSecrets(text).slice(0, 300),
          updatedAt: new Date(),
        })
        .where(eq(integrationWebhookSubscriptions.id, wh.id));
      res.json({ ok: r.ok, statusCode: r.status, responsePreview: text.slice(0, 400) });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Outbound webhook failed';
      await db
        .update(integrationWebhookSubscriptions)
        .set({ lastTriggeredAt: new Date(), lastStatusCode: 0, lastResponseSummary: msg.slice(0, 300) })
        .where(eq(integrationWebhookSubscriptions.id, wh.id));
      res.status(502).json({ ok: false, error: msg });
    }
  });

  router.delete('/webhooks/:id', requireOwner, async (req, res) => {
    if (!isValidUuid(req.params.id)) return void res.status(400).json({ error: 'Invalid ID.' });
    await db.delete(integrationWebhookSubscriptions).where(eq(integrationWebhookSubscriptions.id, req.params.id));
    res.json({ ok: true });
  });

  return router;
}

import { eq, and } from 'drizzle-orm';
import { db } from '../db/index.ts';
import {
  activityLogs,
  automationWorkflows,
  leads,
  leadNotes,
  notifications,
  services,
  webhookEvents,
  portfolioSettings,
} from '../db/schema.ts';
import {
  generateEntityCode,
  isSafeOutboundWebhookUrl,
  signWebhookPayload,
  slugifyText,
} from './crmHelpers.ts';
import type { CmsStore } from './cmsStore.ts';
import { scoreLeadIntake } from './leadScoring.ts';
import { runLeadAutomationPipeline } from './leadPipeline.ts';

export async function logCrmActivity(input: {
  actor: string;
  action: string;
  module: string;
  targetType?: string;
  targetId?: string;
  detail?: string;
  metadata?: Record<string, unknown>;
  ipAddress?: string;
}): Promise<void> {
  try {
    await db.insert(activityLogs).values({
      actor: (input.actor || 'admin').slice(0, 80),
      action: input.action.slice(0, 80),
      module: input.module.slice(0, 60),
      targetType: (input.targetType || '').slice(0, 60),
      targetId: (input.targetId || '').slice(0, 120),
      detail: (input.detail || '').slice(0, 500),
      metadata: input.metadata ?? {},
      ipAddress: (input.ipAddress || '').slice(0, 80),
    });
  } catch (err) {
    console.error('Failed to write activity log:', err);
  }
}

export async function createNotification(input: {
  kind: 'info' | 'lead' | 'task' | 'invoice' | 'webhook' | 'security';
  title: string;
  body?: string;
  entityType?: string;
  entityId?: string;
}): Promise<void> {
  try {
    await db.insert(notifications).values({
      kind: input.kind,
      title: input.title.slice(0, 160),
      body: (input.body || '').slice(0, 500),
      entityType: (input.entityType || '').slice(0, 60),
      entityId: (input.entityId || '').slice(0, 120),
    });
  } catch (err) {
    console.error('Failed to create notification:', err);
  }
}

const INITIAL_SERVICE_CATEGORIES = [
  { title: 'AI Automations', category: 'AI Automations', icon: 'Workflow', tagline: 'End-to-end automated business workflows' },
  { title: 'AI Agents', category: 'AI Agents', icon: 'Bot', tagline: 'Autonomous chat, support, and voice agents' },
  { title: 'n8n Development', category: 'n8n Development', icon: 'GitBranch', tagline: 'Custom self-hosted n8n workflow orchestration' },
  { title: 'Backend Development', category: 'Backend Development', icon: 'Server', tagline: 'APIs, webhooks, databases, and scalable integrations' },
  { title: 'Website Development', category: 'Website Development', icon: 'Globe', tagline: 'Modern, responsive, high-performance web applications' },
  { title: 'SaaS Development', category: 'SaaS Development', icon: 'Layers', tagline: 'MVP to production multi-workflow software products' },
  { title: 'Business Systems', category: 'Business Systems', icon: 'Briefcase', tagline: 'CRMs, internal portals, and operational dashboards' },
  { title: 'Problem Solving', category: 'Problem Solving', icon: 'Sparkles', tagline: 'Technical architecture audits and automation roadmaps' },
];

const INITIAL_WORKFLOW_BLUEPRINTS = [
  {
    name: 'New Lead Capture -> CRM & Alerts',
    category: 'lead_capture',
    triggerEvent: 'lead.created',
    description: 'Triggered when a new lead arrives from the portfolio contact form or API. Connect your n8n webhook URL to notify Telegram/Email/Sheets.',
  },
  {
    name: 'AI Lead Qualification Flow',
    category: 'lead_qualification',
    triggerEvent: 'lead.qualified',
    description: 'Sends qualified lead context to an n8n AI Agent node for enrichment and draft follow-up generation.',
  },
  {
    name: 'Client Onboarding Automation',
    category: 'client_onboarding',
    triggerEvent: 'client.created',
    description: 'Creates workspace folders, welcome draft email, and onboarding tasks when a lead converts to a client.',
  },
  {
    name: 'Invoice & Follow-up Reminder',
    category: 'billing',
    triggerEvent: 'invoice.created',
    description: 'Sends draft invoice reminders or logs pending payment verification tasks.',
  },
  {
    name: 'Content Draft Publisher',
    category: 'content',
    triggerEvent: 'content.approved',
    description: 'Publishes owner-approved blog or LinkedIn drafts via n8n social connectors.',
  },
];

let seededOnce = false;

export async function ensureNonDestructiveSeed(store: CmsStore): Promise<void> {
  if (seededOnce) return;
  seededOnce = true;

  try {
    // 1. Seed portfolio_settings row ONLY if missing (never overwrite existing content!)
    const existingPortfolio = await db
      .select({ id: portfolioSettings.id })
      .from(portfolioSettings)
      .where(eq(portfolioSettings.id, 'primary'));

    if (existingPortfolio.length === 0) {
      const currentContent = store.getContent();
      const publishedContent = store.getPublishedContent();
      await db
        .insert(portfolioSettings)
        .values({
          id: 'primary',
          draftContent: currentContent as unknown as Record<string, unknown>,
          publishedContent: publishedContent as unknown as Record<string, unknown>,
          draftVersion: 1,
          publishedVersion: 1,
          lastPublishedAt: new Date(),
          updatedBy: 'initial_import',
        })
        .onConflictDoNothing();
    }

    // 2. Seed initial service categories ONLY if services table is empty
    const existingServices = await db.select({ id: services.id }).from(services).limit(1);
    if (existingServices.length === 0) {
      await db
        .insert(services)
        .values(
          INITIAL_SERVICE_CATEGORIES.map((s, idx) => ({
            slug: slugifyText(s.title),
            title: s.title,
            category: s.category,
            tagline: s.tagline,
            description: s.tagline,
            icon: s.icon,
            features: [],
            isPublished: false, // stay unpublished until owner fills details & publishes
            displayOrder: idx,
          }))
        )
        .onConflictDoNothing();
    }

    // 3. Seed integration-ready n8n workflow blueprints ONLY if table is empty (all disabled & pending_config!)
    const existingWorkflows = await db
      .select({ id: automationWorkflows.id })
      .from(automationWorkflows)
      .limit(1);
    if (existingWorkflows.length === 0) {
      await db.insert(automationWorkflows).values(
        INITIAL_WORKFLOW_BLUEPRINTS.map((w) => ({
          name: w.name,
          category: w.category,
          description: w.description,
          triggerEvent: w.triggerEvent,
          webhookUrl: '',
          httpMethod: 'POST',
          authType: 'none',
          isEnabled: false,
          connectionStatus: 'pending_config',
          samplePayload: { event: w.triggerEvent, source: 'abhinav-crm', timestamp: new Date().toISOString() },
        }))
      );
    }

    // 4. Sync any existing JSON inquiries into PostgreSQL leads ONLY if not already imported
    const existingInquiries = store.getInquiries();
    for (const inq of existingInquiries) {
      const leadCode = `INQ-${inq.id.replace(/[^a-zA-Z0-9]/g, '').slice(-8).toUpperCase()}`;
      const found = await db
        .select({ id: leads.id })
        .from(leads)
        .where(eq(leads.leadCode, leadCode))
        .limit(1);
      if (found.length === 0) {
        const intakeQual = scoreLeadIntake({
          fullName: inq.name,
          email: inq.email,
          phone: inq.phone || '',
          companyName: inq.company || '',
          budgetRange: inq.budget || '',
          requiredService: inq.subject,
          projectDescription: inq.message,
          aiImpactScore: inq.aiImpactScore,
          aiReady: inq.aiReady,
          aiTrack: inq.aiTrack,
        });
        await db
          .insert(leads)
          .values({
            leadCode,
            fullName: inq.name,
            email: inq.email,
            phone: inq.phone || '',
            companyName: inq.company || '',
            requiredService: inq.subject,
            budgetRange: inq.budget || '',
            projectDescription: inq.message,
            source: 'portfolio_contact',
            status: inq.status === 'archived' ? 'lost' : inq.status === 'replied' ? 'contacted' : 'new',
            priority: intakeQual.estimatedPriority,
            notes: inq.notes || (inq.budget ? `Budget: ${inq.budget}\nRecommended Action: ${intakeQual.suggestedNextAction}` : `Recommended Action: ${intakeQual.suggestedNextAction}`),
            aiQualification: intakeQual,
          })
          .onConflictDoNothing();
      }
    }
  } catch (err) {
    console.error('Non-destructive seed warning:', err);
    seededOnce = false;
  }
}

export async function bridgePublicInquiryToLead(input: {
  inquiryId: string;
  name: string;
  email: string;
  phone?: string;
  company?: string;
  budget?: string;
  subject: string;
  message: string;
  aiTrack?: string;
  aiImpactScore?: number;
  aiReady?: boolean;
}): Promise<void> {
  try {
    await runLeadAutomationPipeline(
      {
        inquiryId: input.inquiryId,
        name: input.name,
        email: input.email,
        phone: input.phone,
        company: input.company,
        budget: input.budget,
        subject: input.subject,
        message: input.message,
        source: 'portfolio_contact',
        aiTrack: input.aiTrack,
        aiImpactScore: input.aiImpactScore,
        aiReady: input.aiReady,
      },
      {
        actor: 'portfolio-form',
        triggerSource: 'portfolio_contact',
        useGeminiIfConfigured: true,
        idempotencyKey: `inq_${input.inquiryId}`,
      }
    );
  } catch (err) {
    console.error('Failed to bridge public inquiry through 16-step lead pipeline:', err);
  }
}

export interface WebhookDispatchResult {
  eventId: string;
  status: 'success' | 'failed';
  statusCode: number | null;
  durationMs: number;
  responseBody: string;
  errorMessage: string;
}

export async function executeOutboundWebhook(params: {
  workflowId?: string | null;
  eventType: string;
  webhookUrl: string;
  httpMethod?: string;
  headers?: Record<string, string>;
  queryParams?: Record<string, string>;
  authType?: string;
  authSecretEnvName?: string;
  timeoutMs?: number;
  payload: Record<string, unknown>;
  idempotencyKey?: string;
}): Promise<WebhookDispatchResult> {
  const safeCheck = isSafeOutboundWebhookUrl(params.webhookUrl);
  const started = Date.now();
  const method = (params.httpMethod || 'POST').toUpperCase();
  const idemKey = params.idempotencyKey || `wh_${generateEntityCode('EV')}`;

  if (!safeCheck.ok) {
    const [evt] = await db
      .insert(webhookEvents)
      .values({
        direction: 'outbound',
        workflowId: params.workflowId || null,
        eventType: params.eventType,
        endpoint: params.webhookUrl,
        httpMethod: method,
        idempotencyKey: idemKey,
        status: 'failed',
        statusCode: null,
        attemptCount: 1,
        requestPayload: params.payload,
        errorMessage: safeCheck.error,
        durationMs: Date.now() - started,
      })
      .returning();
    return {
      eventId: evt?.id ?? '',
      status: 'failed',
      statusCode: null,
      durationMs: Date.now() - started,
      responseBody: '',
      errorMessage: safeCheck.error,
    };
  }

  let targetUrl = safeCheck.url;
  if (params.queryParams && Object.keys(params.queryParams).length > 0) {
    const u = new URL(targetUrl);
    for (const [k, v] of Object.entries(params.queryParams)) {
      if (k.trim()) u.searchParams.set(k.trim(), String(v));
    }
    targetUrl = u.toString();
  }

  const reqHeaders: Record<string, string> = {
    'Content-Type': 'application/json',
    'User-Agent': 'Abhinav-CRM-Webhook/1.0',
    'X-Webhook-Event': params.eventType,
    'X-Idempotency-Key': idemKey,
  };
  if (params.headers) {
    for (const [k, v] of Object.entries(params.headers)) {
      const lower = k.toLowerCase();
      if (k.trim() && lower !== 'host' && lower !== 'content-length') {
        reqHeaders[k.trim()] = String(v);
      }
    }
  }

  const bodyStr = JSON.stringify(params.payload ?? {});
  const envSecretName = (params.authSecretEnvName || '').trim();
  const resolvedSecret =
    envSecretName && /^[A-Z0-9_]+$/.test(envSecretName) ? process.env[envSecretName] : '';
  const tsSec = String(Math.floor(Date.now() / 1000));

  if (params.authType === 'bearer_env' && resolvedSecret) {
    reqHeaders['Authorization'] = `Bearer ${resolvedSecret}`;
  } else if (params.authType === 'header_env' && resolvedSecret) {
    reqHeaders['X-Webhook-Secret'] = resolvedSecret;
  } else if (params.authType === 'hmac_env' && (resolvedSecret || process.env.N8N_WEBHOOK_SECRET)) {
    const signingKey = resolvedSecret || process.env.N8N_WEBHOOK_SECRET || '';
    reqHeaders['X-Webhook-Timestamp'] = tsSec;
    reqHeaders['X-Webhook-Signature'] = `sha256=${signWebhookPayload(signingKey, tsSec, bodyStr)}`;
  }

  const timeout = Math.max(1000, Math.min(20000, Number(params.timeoutMs) || 8000));

  let statusCode: number | null = null;
  let responseBody = '';
  let errorMessage = '';
  let ok = false;

  try {
    const res = await fetch(targetUrl, {
      method,
      headers: reqHeaders,
      body: method === 'GET' || method === 'HEAD' ? undefined : bodyStr,
      redirect: 'manual',
      signal: AbortSignal.timeout(timeout),
    });
    statusCode = res.status;
    responseBody = (await res.text().catch(() => '')).slice(0, 2000);
    ok = res.ok;
    if (!ok) {
      errorMessage = `Remote endpoint responded with HTTP ${res.status}`;
    }
  } catch (err) {
    errorMessage = err instanceof Error ? err.message : 'Outbound webhook request failed.';
  }

  const durationMs = Date.now() - started;
  const [evt] = await db
    .insert(webhookEvents)
    .values({
      direction: 'outbound',
      workflowId: params.workflowId || null,
      eventType: params.eventType,
      endpoint: targetUrl,
      httpMethod: method,
      idempotencyKey: idemKey,
      status: ok ? 'success' : 'failed',
      statusCode,
      attemptCount: 1,
      requestPayload: params.payload,
      responseBody,
      errorMessage,
      durationMs,
    })
    .returning();

  if (params.workflowId) {
    await db
      .update(automationWorkflows)
      .set({
        lastTriggeredAt: new Date(),
        lastStatusCode: statusCode,
        lastError: errorMessage,
        connectionStatus: ok ? 'connected' : 'error',
        updatedAt: new Date(),
      })
      .where(eq(automationWorkflows.id, params.workflowId));
  }

  if (!ok) {
    await createNotification({
      kind: 'webhook',
      title: `Webhook failed: ${params.eventType}`,
      body: errorMessage,
      entityType: 'webhook_event',
      entityId: evt?.id ?? '',
    });
  }

  return {
    eventId: evt?.id ?? '',
    status: ok ? 'success' : 'failed',
    statusCode,
    durationMs,
    responseBody,
    errorMessage,
  };
}

export async function dispatchTriggerWebhooks(
  triggerEvent: string,
  payload: Record<string, unknown>
): Promise<void> {
  try {
    const workflows = await db
      .select()
      .from(automationWorkflows)
      .where(
        and(
          eq(automationWorkflows.triggerEvent, triggerEvent),
          eq(automationWorkflows.isEnabled, true)
        )
      );

    for (const wf of workflows) {
      if (!wf.webhookUrl?.trim()) continue;
      await executeOutboundWebhook({
        workflowId: wf.id,
        eventType: triggerEvent,
        webhookUrl: wf.webhookUrl,
        httpMethod: wf.httpMethod,
        headers: wf.headers,
        queryParams: wf.queryParams,
        authType: wf.authType,
        authSecretEnvName: wf.authSecretEnvName ?? '',
        timeoutMs: wf.timeoutMs,
        payload,
      });
    }
  } catch (err) {
    console.error('Failed to dispatch trigger webhooks:', err);
  }
}

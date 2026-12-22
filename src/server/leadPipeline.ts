import { GoogleGenAI } from '@google/genai';
import { and, eq, isNull, sql } from 'drizzle-orm';
import { db } from '../db/index.ts';
import {
  automationWorkflows,
  leadNotes,
  leads,
  tasks,
  webhookEvents,
} from '../db/schema.ts';
import { generateEntityCode } from './crmHelpers.ts';
import {
  createNotification,
  executeOutboundWebhook,
  logCrmActivity,
} from './crmService.ts';
import {
  dedupeLeadBatch,
  normalizeLeadPayload,
  parseStructuredAiQualification,
  routeByLeadTemperature,
  scoreLeadIntake,
  validateLeadPipelineFields,
  type PipelineStepTrace,
  type RawLeadPipelineInput,
  type StructuredAiQualification,
} from './leadScoring.ts';

export interface LeadPipelineOptions {
  actor?: string;
  triggerSource?: 'portfolio_contact' | 'webhook' | 'test_runner';
  idempotencyKey?: string | null;
  skipOutboundWebhooks?: boolean;
  useGeminiIfConfigured?: boolean;
}

export interface LeadPipelineResult {
  ok: boolean;
  httpStatus: number;
  error?: string;
  validationErrors?: string[];
  duplicate: boolean;
  action: 'created' | 'updated_duplicate' | 'rejected_invalid' | 'error';
  lead?: typeof leads.$inferSelect;
  followUpTask?: typeof tasks.$inferSelect | null;
  qualification?: StructuredAiQualification | null;
  temperature?: 'hot' | 'warm' | 'cold';
  outboundDeliveries: Array<{ workflowName: string; status: string; statusCode: number | null; errorMessage?: string }>;
  trace: PipelineStepTrace[];
  executionId: string;
}

const AI_QUALIFICATION_JSON_SCHEMA = {
  type: 'object',
  properties: {
    summary: { type: 'string', description: 'Concise 1-2 sentence summary of what the lead needs.' },
    category: { type: 'string', description: 'Primary service category, e.g. n8n Automation, AI Agent, SaaS, Backend.' },
    requestedServices: { type: 'array', items: { type: 'string' }, description: 'Requested services list.' },
    estimatedPriority: { type: 'string', enum: ['low', 'medium', 'high', 'urgent'] },
    suggestedNextAction: { type: 'string', description: 'Concrete recommended next step for the owner.' },
    impactScore: { type: 'number', description: 'Lead fit and urgency score from 0 to 100.' },
    temperature: { type: 'string', enum: ['hot', 'warm', 'cold'] },
    ready: { type: 'boolean', description: 'True if lead appears ready for outreach.' },
    reasoning: { type: 'string', description: 'Brief explanation of the score and temperature.' },
  },
  required: ['summary', 'suggestedNextAction', 'impactScore', 'temperature', 'estimatedPriority', 'ready'],
};

async function runGeminiQualification(input: {
  fullName: string;
  companyName: string;
  budgetRange: string;
  requiredService: string;
  projectDescription: string;
}): Promise<{ ok: true; rawText: string } | { ok: false; skipped?: boolean; error: string }> {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    return { ok: false, skipped: true, error: 'GEMINI_API_KEY is not configured in server secrets.' };
  }
  try {
    const ai = new GoogleGenAI({
      apiKey,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });
    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      store: false,
      system_instruction:
        'You are a CRM lead qualification analyst. Classify inbound leads strictly from the provided fields. Return valid JSON only matching the requested schema. Never invent client budgets or commitments.',
      input: [
        `Name: ${input.fullName}`,
        `Company: ${input.companyName || 'Not provided'}`,
        `Budget: ${input.budgetRange || 'Not provided'}`,
        `Service Interest: ${input.requiredService || 'Not provided'}`,
        `Message: ${input.projectDescription || 'Not provided'}`,
      ].join('\n'),
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: AI_QUALIFICATION_JSON_SCHEMA,
      },
      generation_config: {
        thinking_level: 'low',
      },
    });
    const rawText = interaction.output_text?.trim() || '';
    if (!rawText) {
      return { ok: false, error: 'Gemini returned an empty response.' };
    }
    return { ok: true, rawText };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Gemini qualification request failed.',
    };
  }
}

export async function runLeadAutomationPipeline(
  rawBody: RawLeadPipelineInput | RawLeadPipelineInput[],
  options: LeadPipelineOptions = {}
): Promise<LeadPipelineResult> {
  const executionId = `exec_${generateEntityCode('LP')}`;
  const actor = options.actor || options.triggerSource || 'webhook';
  const triggerSource = options.triggerSource || 'webhook';
  const trace: PipelineStepTrace[] = [];
  const outboundDeliveries: LeadPipelineResult['outboundDeliveries'] = [];

  const pushStep = (step: PipelineStepTrace) => trace.push(step);

  // 01. Webhook (Lead Trigger)
  const s1Start = Date.now();
  const rawItems = Array.isArray(rawBody) ? rawBody : [rawBody ?? {}];
  pushStep({
    step: '01',
    id: 'webhook_trigger',
    name: 'Webhook (Lead Trigger)',
    nodeType: 'trigger',
    status: 'passed',
    durationMs: Date.now() - s1Start,
    summary: `Received ${rawItems.length} payload item(s) via ${triggerSource}.`,
    data: { executionId, triggerSource, count: rawItems.length },
  });

  // 02. Edit Fields (Normalize Data)
  const s2Start = Date.now();
  const normalizedBatch = rawItems.map((item) =>
    normalizeLeadPayload({
      source: triggerSource === 'portfolio_contact' ? 'portfolio_contact' : 'n8n_webhook',
      ...(item || {}),
    })
  );
  const firstNormalized = normalizedBatch[0];
  pushStep({
    step: '02',
    id: 'normalize_data',
    name: 'Edit Fields (Normalize Data)',
    nodeType: 'transform',
    status: 'passed',
    durationMs: Date.now() - s2Start,
    summary: `Normalized email "${firstNormalized?.email || '—'}", phone, company, service, and dedupe key.`,
    data: firstNormalized
      ? {
          fullName: firstNormalized.fullName,
          email: firstNormalized.email,
          companyName: firstNormalized.companyName,
          requiredService: firstNormalized.requiredService,
          budgetRange: firstNormalized.budgetRange,
          source: firstNormalized.source,
        }
      : undefined,
  });

  // 03. IF (Validate Required Fields)
  const s3Start = Date.now();
  const validation = firstNormalized
    ? validateLeadPipelineFields(firstNormalized)
    : { ok: false as const, errors: ['Empty webhook payload.'] };

  if (!validation.ok) {
    pushStep({
      step: '03',
      id: 'validate_fields',
      name: 'IF (Validate Required Fields)',
      nodeType: 'if',
      status: 'branch_no',
      durationMs: Date.now() - s3Start,
      summary: `Validation failed: ${validation.errors.join(' ')}`,
      data: { errors: validation.errors },
    });
    pushStep({
      step: '03b',
      id: 'respond_error',
      name: 'Respond Error',
      nodeType: 'respond',
      status: 'failed',
      durationMs: 1,
      summary: 'Returned HTTP 400 validation error to caller.',
    });
    try {
      await db.insert(webhookEvents).values({
        direction: 'inbound',
        eventType: 'pipeline.lead.validation_failed',
        endpoint: '/api/v1/webhooks/lead-pipeline',
        httpMethod: 'POST',
        idempotencyKey: options.idempotencyKey || `${executionId}`,
        status: 'failed',
        statusCode: 400,
        attemptCount: 1,
        requestPayload: { input: rawItems[0] ?? {} },
        responseBody: JSON.stringify({ errors: validation.errors, trace }),
        errorMessage: validation.errors.join(' '),
      });
    } catch {
      // ignore if DB unavailable
    }
    return {
      ok: false,
      httpStatus: 400,
      error: validation.errors.join(' '),
      validationErrors: validation.errors,
      duplicate: false,
      action: 'rejected_invalid',
      outboundDeliveries,
      trace,
      executionId,
    };
  }

  pushStep({
    step: '03',
    id: 'validate_fields',
    name: 'IF (Validate Required Fields)',
    nodeType: 'if',
    status: 'branch_yes',
    durationMs: Date.now() - s3Start,
    summary: 'Required fields verified (name, email, phone format, service/message).',
  });

  // 04. Remove Duplicates (in-batch dedupe)
  const s4Start = Date.now();
  const { unique, removedCount } = dedupeLeadBatch(normalizedBatch);
  const candidate = unique[0] ?? firstNormalized;
  pushStep({
    step: '04',
    id: 'remove_duplicates',
    name: 'Remove Duplicates',
    nodeType: 'dedupe',
    status: 'passed',
    durationMs: Date.now() - s4Start,
    summary:
      removedCount > 0
        ? `Removed ${removedCount} duplicate item(s) using key "${candidate.dedupeKey}".`
        : `No batch duplicates found. Key: "${candidate.dedupeKey}".`,
    data: { dedupeKey: candidate.dedupeKey, removedCount },
  });

  // 05. PostgreSQL (Check Lead)
  const s5Start = Date.now();
  let existingLead: typeof leads.$inferSelect | undefined;
  try {
    const found = await db
      .select()
      .from(leads)
      .where(and(isNull(leads.deletedAt), sql`lower(${leads.email}) = ${candidate.email}`))
      .limit(1);
    existingLead = found[0];
    pushStep({
      step: '05',
      id: 'pg_check_lead',
      name: 'PostgreSQL (Check Lead)',
      nodeType: 'postgres',
      status: 'passed',
      durationMs: Date.now() - s5Start,
      summary: existingLead
        ? `Found existing lead ${existingLead.leadCode} (${existingLead.fullName}).`
        : `No existing lead found for ${candidate.email}.`,
      data: { matchedLeadId: existingLead?.id || null, matchedLeadCode: existingLead?.leadCode || null },
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Database lookup failed.';
    pushStep({
      step: '05',
      id: 'pg_check_lead',
      name: 'PostgreSQL (Check Lead)',
      nodeType: 'postgres',
      status: 'failed',
      durationMs: Date.now() - s5Start,
      summary: message,
    });
    return {
      ok: false,
      httpStatus: 500,
      error: message,
      duplicate: false,
      action: 'error',
      outboundDeliveries,
      trace,
      executionId,
    };
  }

  // 06. IF (Duplicate?)
  const s6Start = Date.now();
  if (existingLead) {
    pushStep({
      step: '06',
      id: 'if_duplicate',
      name: 'IF (Duplicate?)',
      nodeType: 'if',
      status: 'branch_yes',
      durationMs: Date.now() - s6Start,
      summary: `Duplicate email matched ${existingLead.leadCode}. Routing to Update/Log.`,
    });

    const mergedTags = Array.from(new Set([...(existingLead.tags || []), ...candidate.tags]));
    const updatedNotes = [
      existingLead.notes || '',
      `[Repeat Inquiry ${new Date().toISOString().slice(0, 10)}] ${candidate.requiredService || 'Follow-up'}: ${candidate.projectDescription || candidate.notes || 'No extra message.'}`,
    ]
      .filter(Boolean)
      .join('\n');

    const [updated] = await db
      .update(leads)
      .set({
        phone: existingLead.phone || candidate.phone,
        companyName: existingLead.companyName || candidate.companyName,
        budgetRange: existingLead.budgetRange || candidate.budgetRange,
        requiredService: existingLead.requiredService || candidate.requiredService,
        tags: mergedTags,
        notes: updatedNotes.slice(0, 4000),
        updatedAt: new Date(),
      })
      .where(eq(leads.id, existingLead.id))
      .returning();

    await db.insert(leadNotes).values({
      leadId: existingLead.id,
      author: actor,
      kind: 'merge',
      body: `Duplicate webhook submission merged automatically from ${candidate.source}. Message: ${candidate.projectDescription || '—'}`,
    });

    await logCrmActivity({
      actor,
      action: 'LEAD_DUPLICATE_UPDATED',
      module: 'leads',
      targetType: 'lead',
      targetId: existingLead.id,
      detail: `Repeat submission for ${existingLead.leadCode} (${existingLead.email}) merged without creating a duplicate.`,
    });

    await db.insert(webhookEvents).values({
      direction: 'inbound',
      eventType: 'pipeline.lead.duplicate_updated',
      endpoint: '/api/v1/webhooks/lead-pipeline',
      httpMethod: 'POST',
      idempotencyKey: options.idempotencyKey || `${executionId}`,
      status: 'success',
      statusCode: 200,
      attemptCount: 1,
      requestPayload: { email: candidate.email, source: candidate.source },
      responseBody: JSON.stringify({ duplicate: true, leadCode: existingLead.leadCode, trace }),
    });

    pushStep({
      step: '06b',
      id: 'update_log_duplicate',
      name: 'Update / Log Duplicate',
      nodeType: 'action',
      status: 'passed',
      durationMs: 4,
      summary: `Updated missing fields & logged repeat note on ${existingLead.leadCode}.`,
    });

    pushStep({
      step: '16',
      id: 'respond_webhook',
      name: 'Respond to Webhook',
      nodeType: 'respond',
      status: 'passed',
      durationMs: 1,
      summary: 'Responded HTTP 200 with duplicate merge summary.',
    });

    return {
      ok: true,
      httpStatus: 200,
      duplicate: true,
      action: 'updated_duplicate',
      lead: updated ?? existingLead,
      followUpTask: null,
      qualification: (updated?.aiQualification ?? existingLead.aiQualification) as StructuredAiQualification | null,
      temperature: ((updated?.aiQualification?.temperature ?? existingLead.aiQualification?.temperature) || 'warm') as 'hot' | 'warm' | 'cold',
      outboundDeliveries,
      trace,
      executionId,
    };
  }

  pushStep({
    step: '06',
    id: 'if_duplicate',
    name: 'IF (Duplicate?)',
    nodeType: 'if',
    status: 'branch_no',
    durationMs: Date.now() - s6Start,
    summary: 'Fresh lead confirmed. Proceeding to AI qualification.',
  });

  // 07. Google Gemini (AI Qualification)
  const s7Start = Date.now();
  let qualification: StructuredAiQualification | null = null;
  let geminiRawText = '';

  if (options.useGeminiIfConfigured !== false) {
    const geminiRes = await runGeminiQualification({
      fullName: candidate.fullName,
      companyName: candidate.companyName,
      budgetRange: candidate.budgetRange,
      requiredService: candidate.requiredService,
      projectDescription: candidate.projectDescription,
    });
    if (geminiRes.ok) {
      geminiRawText = geminiRes.rawText;
      pushStep({
        step: '07',
        id: 'google_gemini',
        name: 'Google Gemini (AI Qualification)',
        nodeType: 'ai',
        status: 'passed',
        durationMs: Date.now() - s7Start,
        summary: 'Generated live qualification JSON using Gemini (gemini-helium).',
      });
    } else {
      pushStep({
        step: '07',
        id: 'google_gemini',
        name: 'Google Gemini (AI Qualification)',
        nodeType: 'ai',
        status: 'skipped',
        durationMs: Date.now() - s7Start,
        summary: geminiRes.skipped
          ? 'Pending GEMINI_API_KEY secret — using deterministic intake scoring.'
          : `Gemini unavailable (${geminiRes.error}) — using deterministic intake scoring.`,
      });
    }
  } else {
    pushStep({
      step: '07',
      id: 'google_gemini',
      name: 'Google Gemini (AI Qualification)',
      nodeType: 'ai',
      status: 'skipped',
      durationMs: Date.now() - s7Start,
      summary: 'Skipped live Gemini call by request — using deterministic intake scoring.',
    });
  }

  // 08. Structured Output Parser
  const s8Start = Date.now();
  if (geminiRawText) {
    const parsedAi = parseStructuredAiQualification(geminiRawText);
    if (parsedAi.ok) {
      qualification = parsedAi.data;
      pushStep({
        step: '08',
        id: 'structured_parser',
        name: 'Structured Output Parser',
        nodeType: 'parser',
        status: 'passed',
        durationMs: Date.now() - s8Start,
        summary: `Validated schema: score ${qualification.impactScore}/100, temp=${qualification.temperature}.`,
      });
    } else {
      qualification = scoreLeadIntake(candidate);
      pushStep({
        step: '08',
        id: 'structured_parser',
        name: 'Structured Output Parser',
        nodeType: 'parser',
        status: 'failed',
        durationMs: Date.now() - s8Start,
        summary: `Schema parse fallback (${parsedAi.error}). Applied rule-based score ${qualification.impactScore}/100.`,
      });
    }
  } else {
    qualification = scoreLeadIntake(candidate);
    pushStep({
      step: '08',
      id: 'structured_parser',
      name: 'Structured Output Parser',
      nodeType: 'parser',
      status: 'passed',
      durationMs: Date.now() - s8Start,
      summary: `Structured baseline record ready: score ${qualification.impactScore}/100 (${qualification.scoringSource}).`,
    });
  }

  // 09. Edit Fields (AI Results)
  const s9Start = Date.now();
  const baseNotes = [
    candidate.notes,
    candidate.budgetRange ? `Budget: ${candidate.budgetRange}` : '',
    `Recommended Action: ${qualification.suggestedNextAction}`,
  ]
    .filter(Boolean)
    .join('\n');
  pushStep({
    step: '09',
    id: 'edit_ai_results',
    name: 'Edit Fields (AI Results)',
    nodeType: 'transform',
    status: 'passed',
    durationMs: Date.now() - s9Start,
    summary: `Mapped score (${qualification.impactScore}), temperature (${qualification.temperature}), and recommended action.`,
    data: {
      impactScore: qualification.impactScore,
      temperature: qualification.temperature,
      estimatedPriority: qualification.estimatedPriority,
      suggestedNextAction: qualification.suggestedNextAction,
      scoringSource: qualification.scoringSource,
    },
  });

  // 10. Switch (Hot/Warm/Cold)
  const s10Start = Date.now();
  const route = routeByLeadTemperature(qualification.temperature);
  const nextFollowUpAt = new Date(Date.now() + route.followUpHours * 60 * 60 * 1000);
  const finalTags = Array.from(
    new Set([
      ...candidate.tags,
      route.crmTag,
      ...(candidate.aiTrack ? [candidate.aiTrack] : []),
    ])
  ).slice(0, 15);
  pushStep({
    step: '10',
    id: 'switch_temperature',
    name: 'Switch (Hot/Warm/Cold)',
    nodeType: 'switch',
    status: 'passed',
    durationMs: Date.now() - s10Start,
    summary: `Routed as ${route.label} -> priority=${route.priority}, follow-up in ${route.followUpHours}h.`,
    data: { branch: route.temperature, priority: route.priority, followUpHours: route.followUpHours },
  });

  // 11. PostgreSQL (Save Lead)
  const s11Start = Date.now();
  const leadCode = candidate.inquiryId
    ? `INQ-${candidate.inquiryId.replace(/[^a-zA-Z0-9]/g, '').slice(-8).toUpperCase()}`
    : generateEntityCode('LD');

  let savedLead: typeof leads.$inferSelect;
  try {
    const [inserted] = await db
      .insert(leads)
      .values({
        leadCode,
        fullName: candidate.fullName,
        email: candidate.email,
        phone: candidate.phone,
        companyName: candidate.companyName,
        website: candidate.website,
        industry: candidate.industry,
        requiredService: candidate.requiredService,
        budgetRange: candidate.budgetRange,
        projectDescription: candidate.projectDescription,
        source: candidate.source,
        priority: route.priority,
        status: 'new',
        tags: finalTags,
        notes: baseNotes.slice(0, 4000),
        aiQualification: qualification,
        nextFollowUpAt,
      })
      .returning();

    savedLead = inserted;
    await db.insert(leadNotes).values({
      leadId: savedLead.id,
      author: actor,
      kind: qualification.scoringSource === 'gemini_ai' ? 'ai_qualification' : 'note',
      body: [
        `Captured via ${candidate.source} (${route.label}, score ${qualification.impactScore}/100).`,
        candidate.companyName ? `Company: ${candidate.companyName}` : '',
        candidate.phone ? `Phone: ${candidate.phone}` : '',
        candidate.budgetRange ? `Budget: ${candidate.budgetRange}` : '',
        `Recommended Action: ${qualification.suggestedNextAction}`,
      ]
        .filter(Boolean)
        .join('\n'),
    });

    pushStep({
      step: '11',
      id: 'pg_save_lead',
      name: 'PostgreSQL (Save Lead)',
      nodeType: 'postgres',
      status: 'passed',
      durationMs: Date.now() - s11Start,
      summary: `Saved lead ${savedLead.leadCode} with all 12 CRM fields.`,
      data: { leadId: savedLead.id, leadCode: savedLead.leadCode },
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to save lead in PostgreSQL.';
    pushStep({
      step: '11',
      id: 'pg_save_lead',
      name: 'PostgreSQL (Save Lead)',
      nodeType: 'postgres',
      status: 'failed',
      durationMs: Date.now() - s11Start,
      summary: message,
    });
    return {
      ok: false,
      httpStatus: 500,
      error: message,
      duplicate: false,
      action: 'error',
      outboundDeliveries,
      trace,
      executionId,
    };
  }

  // 12. HTTP Request (CRM API / Configured outbound n8n webhooks)
  const s12Start = Date.now();
  let outboundFailed = false;
  let outboundError = '';

  if (!options.skipOutboundWebhooks) {
    try {
      const enabledWorkflows = await db
        .select()
        .from(automationWorkflows)
        .where(
          and(
            eq(automationWorkflows.triggerEvent, 'lead.created'),
            eq(automationWorkflows.isEnabled, true)
          )
        );

      const configured = enabledWorkflows.filter((w) => Boolean(w.webhookUrl?.trim()));
      for (const wf of configured) {
        const res = await executeOutboundWebhook({
          workflowId: wf.id,
          eventType: 'lead.created',
          webhookUrl: wf.webhookUrl || '',
          httpMethod: wf.httpMethod,
          headers: wf.headers,
          queryParams: wf.queryParams,
          authType: wf.authType,
          authSecretEnvName: wf.authSecretEnvName ?? '',
          timeoutMs: wf.timeoutMs,
          payload: {
            event: 'lead.created',
            executionId,
            temperature: route.temperature,
            lead: savedLead,
            qualification,
            timestamp: new Date().toISOString(),
          },
        });
        outboundDeliveries.push({
          workflowName: wf.name,
          status: res.status,
          statusCode: res.statusCode,
          errorMessage: res.errorMessage || undefined,
        });
        if (res.status === 'failed') {
          outboundFailed = true;
          outboundError = res.errorMessage || `HTTP ${res.statusCode}`;
        }
      }

      pushStep({
        step: '12',
        id: 'http_crm_api',
        name: 'HTTP Request (CRM API)',
        nodeType: 'http',
        status: outboundFailed ? 'failed' : configured.length > 0 ? 'passed' : 'skipped',
        durationMs: Date.now() - s12Start,
        summary:
          configured.length === 0
            ? 'CRM lead persisted internally (no external n8n webhook URL enabled yet).'
            : outboundFailed
              ? `Delivered to ${configured.length} webhook(s) with error: ${outboundError}`
              : `Successfully delivered lead payload to ${configured.length} webhook(s).`,
        data: { deliveries: outboundDeliveries },
      });
    } catch (err) {
      outboundFailed = true;
      outboundError = err instanceof Error ? err.message : 'Outbound webhook dispatch error.';
      pushStep({
        step: '12',
        id: 'http_crm_api',
        name: 'HTTP Request (CRM API)',
        nodeType: 'http',
        status: 'failed',
        durationMs: Date.now() - s12Start,
        summary: outboundError,
      });
    }
  } else {
    pushStep({
      step: '12',
      id: 'http_crm_api',
      name: 'HTTP Request (CRM API)',
      nodeType: 'http',
      status: 'skipped',
      durationMs: Date.now() - s12Start,
      summary: 'Outbound webhook skipped for dry test mode.',
    });
  }

  // 13. IF (Success?)
  let followUpTask: typeof tasks.$inferSelect | null = null;
  if (outboundFailed) {
    pushStep({
      step: '13',
      id: 'if_success',
      name: 'IF (Success?)',
      nodeType: 'if',
      status: 'branch_no',
      durationMs: 1,
      summary: 'Outbound webhook reported failure. Routing to Error Log.',
    });

    // 15. Error Log
    const s15Start = Date.now();
    await createNotification({
      kind: 'webhook',
      title: `Pipeline webhook error: ${savedLead.leadCode}`,
      body: outboundError,
      entityType: 'lead',
      entityId: savedLead.id,
    });
    await logCrmActivity({
      actor,
      action: 'LEAD_PIPELINE_WEBHOOK_ERROR',
      module: 'n8n',
      targetType: 'lead',
      targetId: savedLead.id,
      detail: `Step 12 failed for ${savedLead.leadCode}: ${outboundError}`,
    });
    pushStep({
      step: '15',
      id: 'error_log',
      name: 'Error Log',
      nodeType: 'error',
      status: 'passed',
      durationMs: Date.now() - s15Start,
      summary: `Logged failure notification and audit trail entry (${outboundError}).`,
    });
  } else {
    pushStep({
      step: '13',
      id: 'if_success',
      name: 'IF (Success?)',
      nodeType: 'if',
      status: 'branch_yes',
      durationMs: 1,
      summary: 'CRM persistence and webhook checks succeeded.',
    });

    // 14. Create Follow-up
    const s14Start = Date.now();
    if (route.shouldCreateFollowUpTask) {
      const [createdTask] = await db
        .insert(tasks)
        .values({
          title: `${route.taskTitlePrefix}: ${savedLead.fullName}`,
          description: [
            `Lead: ${savedLead.leadCode} (${savedLead.email})`,
            savedLead.companyName ? `Company: ${savedLead.companyName}` : '',
            savedLead.requiredService ? `Service: ${savedLead.requiredService}` : '',
            savedLead.budgetRange ? `Budget: ${savedLead.budgetRange}` : '',
            `Action: ${qualification.suggestedNextAction}`,
          ]
            .filter(Boolean)
            .join('\n'),
          status: 'todo',
          priority: route.priority,
          dueDate: nextFollowUpAt,
          leadId: savedLead.id,
        })
        .returning();
      followUpTask = createdTask ?? null;
      pushStep({
        step: '14',
        id: 'create_followup',
        name: 'Create Follow-up',
        nodeType: 'task',
        status: 'passed',
        durationMs: Date.now() - s14Start,
        summary: `Created follow-up task due in ${route.followUpHours}h for ${route.label}.`,
        data: { taskId: followUpTask?.id || null },
      });
    } else {
      pushStep({
        step: '14',
        id: 'create_followup',
        name: 'Create Follow-up',
        nodeType: 'task',
        status: 'skipped',
        durationMs: Date.now() - s14Start,
        summary: 'Cold Lead: no urgent task created (next review date stored on lead).',
      });
    }
  }

  // Always notify owner + log activity + inbound webhook event record
  await createNotification({
    kind: 'lead',
    title: `${route.label}: ${savedLead.fullName} (${qualification.impactScore}/100)`,
    body: [savedLead.requiredService, savedLead.companyName, savedLead.budgetRange].filter(Boolean).join(' · '),
    entityType: 'lead',
    entityId: savedLead.id,
  });

  await logCrmActivity({
    actor,
    action: 'LEAD_CAPTURED',
    module: 'leads',
    targetType: 'lead',
    targetId: savedLead.id,
    detail: `16-step pipeline captured ${savedLead.fullName} as ${route.label} (${qualification.impactScore}/100).`,
  });

  // 16. Respond to Webhook
  pushStep({
    step: '16',
    id: 'respond_webhook',
    name: 'Respond to Webhook',
    nodeType: 'respond',
    status: 'passed',
    durationMs: 1,
    summary: `Completed execution ${executionId} (${outboundFailed ? 'partial_error' : 'success'}).`,
  });

  try {
    await db.insert(webhookEvents).values({
      direction: 'inbound',
      eventType: outboundFailed ? 'pipeline.lead.partial_error' : 'pipeline.lead.completed',
      endpoint: '/api/v1/webhooks/lead-pipeline',
      httpMethod: 'POST',
      idempotencyKey: options.idempotencyKey || `${executionId}`,
      status: outboundFailed ? 'failed' : 'success',
      statusCode: outboundFailed ? 207 : 201,
      attemptCount: 1,
      requestPayload: {
        name: candidate.fullName,
        email: candidate.email,
        company: candidate.companyName,
        service: candidate.requiredService,
        budget: candidate.budgetRange,
        source: candidate.source,
      },
      responseBody: JSON.stringify({
        executionId,
        leadCode: savedLead.leadCode,
        temperature: route.temperature,
        score: qualification.impactScore,
        followUpTaskId: followUpTask?.id || null,
        trace,
      }),
      errorMessage: outboundFailed ? outboundError : '',
      durationMs: trace.reduce((sum, s) => sum + s.durationMs, 0),
    });
  } catch {
    // non-fatal log error
  }

  return {
    ok: true,
    httpStatus: 201,
    duplicate: false,
    action: 'created',
    lead: savedLead,
    followUpTask,
    qualification,
    temperature: route.temperature,
    outboundDeliveries,
    trace,
    executionId,
  };
}

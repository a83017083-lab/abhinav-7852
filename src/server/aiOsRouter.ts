import { GoogleGenAI } from '@google/genai';
import { and, desc, eq, isNull, or, sql } from 'drizzle-orm';
import { Router, type Request, type RequestHandler, type Response } from 'express';
import { z } from 'zod';
import { db } from '../db/index.ts';
import {
  aiActionProposals,
  aiAuditLogs,
  aiConversations,
  aiMemoryItems,
  aiMessages,
  aiOsConfig,
  campaigns,
  clientRequests,
  clients,
  communications,
  companies,
  crmFollowUps,
  crmNotes,
  deals,
  expenses,
  invoiceItems,
  invoices,
  leads,
  projects,
  retainers,
  tasks,
  teamMembers,
} from '../db/schema.ts';
import { redactSecrets } from './cryptoVault.ts';
import { isValidUuid } from './sharedUtils.ts';
import {
  buildAiSystemPrompt,
  buildDirectSqlAnswer,
  buildInsightsSnapshot,
  buildSourceChips,
  detectProposalIntent,
  wrapUntrustedData,
  type AiOsConfigRecord,
  type CrmLiveSnapshot,
} from './aiOsEngine.ts';
import { generateEntityCode } from './crmHelpers.ts';
import { logCrmActivity } from './crmService.ts';
import { scoreLeadIntake } from './leadScoring.ts';
import { canApproveAiProposal, normalizeCrmRole, type CrmRole } from './rbac.ts';

interface AuthReq extends Request {
  adminUser?: { username: string; role: CrmRole; displayName: string; jti: string; exp: number };
}

function isUuid(id: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);
}

const DEFAULT_AI_CONFIG: AiOsConfigRecord = {
  assistantName: 'Vectora AI OS',
  roleDescription:
    'Central CRM Operating Assistant for verified business insights, summaries, and approval-gated action drafts.',
  organisationName: 'VECTORA AI',
  applicationName: 'ABHINAV KUMAR — Private CRM & Admin Panel',
  ownerName: 'Abhinav Kumar',
  founderName: 'Utkarsh',
  coFounderName: 'Abhinav',
  businessFocus:
    'AI systems, software development, AI agents, websites, business solutions and related digital services.',
  locationText: '',
  systemInstructions:
    'Answer using only verified CRM database records and approved organisational knowledge. Never invent records, revenue figures, or completed actions. Always require explicit approval before any data mutation.',
  defaultModel: 'gemini-helium',
  responseStyle: 'balanced',
  strictGrounding: true,
  memoryEnabled: true,
};

async function loadAiConfig(): Promise<AiOsConfigRecord> {
  const [row] = await db.select().from(aiOsConfig).where(eq(aiOsConfig.id, 'primary')).limit(1);
  if (!row) {
    await db
      .insert(aiOsConfig)
      .values({ id: 'primary', ...DEFAULT_AI_CONFIG, updatedBy: 'system' })
      .onConflictDoNothing();
    return DEFAULT_AI_CONFIG;
  }
  return {
    assistantName: row.assistantName,
    roleDescription: row.roleDescription,
    organisationName: row.organisationName,
    applicationName: row.applicationName,
    ownerName: row.ownerName,
    founderName: row.founderName,
    coFounderName: row.coFounderName,
    businessFocus: row.businessFocus,
    locationText: row.locationText,
    systemInstructions: row.systemInstructions,
    defaultModel: row.defaultModel,
    responseStyle: row.responseStyle,
    strictGrounding: row.strictGrounding,
    memoryEnabled: row.memoryEnabled,
  };
}

async function loadRoleFilteredSnapshot(role: CrmRole, username: string): Promise<CrmLiveSnapshot> {
  const canSeeSales = role === 'owner' || role === 'account_manager';
  const canSeeClients = role === 'owner' || role === 'account_manager' || role === 'finance';
  const canSeeDelivery = role === 'owner' || role === 'account_manager' || role === 'team_member';
  const canSeeFinance = role === 'owner' || role === 'finance';
  const canSeeCampaigns = role === 'owner' || role === 'account_manager';
  const canSeeTeamDirectory = role === 'owner' || role === 'account_manager';

  const [
    leadRows,
    clientRows,
    dealRows,
    projectRows,
    taskRows,
    invoiceRows,
    retainerRows,
    expenseRows,
    campaignRows,
    requestRows,
    teamRows,
    pendingProposalsCountRow,
  ] = await Promise.all([
    canSeeSales ? db.select().from(leads).where(isNull(leads.deletedAt)).orderBy(desc(leads.createdAt)).limit(40) : Promise.resolve([]),
    canSeeClients ? db.select().from(clients).where(isNull(clients.deletedAt)).orderBy(desc(clients.createdAt)).limit(40) : Promise.resolve([]),
    canSeeSales ? db.select().from(deals).where(isNull(deals.deletedAt)).orderBy(desc(deals.createdAt)).limit(40) : Promise.resolve([]),
    canSeeDelivery ? db.select().from(projects).where(isNull(projects.deletedAt)).orderBy(desc(projects.createdAt)).limit(40) : Promise.resolve([]),
    canSeeDelivery ? db.select().from(tasks).where(isNull(tasks.deletedAt)).orderBy(desc(tasks.createdAt)).limit(60) : Promise.resolve([]),
    canSeeFinance ? db.select().from(invoices).where(isNull(invoices.deletedAt)).orderBy(desc(invoices.createdAt)).limit(40) : Promise.resolve([]),
    canSeeFinance ? db.select().from(retainers).where(isNull(retainers.deletedAt)).limit(30) : Promise.resolve([]),
    canSeeFinance ? db.select().from(expenses).where(isNull(expenses.deletedAt)).limit(40) : Promise.resolve([]),
    canSeeCampaigns ? db.select().from(campaigns).where(isNull(campaigns.deletedAt)).limit(30) : Promise.resolve([]),
    canSeeDelivery ? db.select().from(clientRequests).where(isNull(clientRequests.deletedAt)).limit(40) : Promise.resolve([]),
    canSeeTeamDirectory ? db.select().from(teamMembers).where(isNull(teamMembers.deletedAt)).limit(30) : Promise.resolve([]),
    role === 'owner'
      ? db.select({ count: sql<number>`count(*)::int` }).from(aiActionProposals).where(eq(aiActionProposals.status, 'pending_approval'))
      : db.select({ count: sql<number>`count(*)::int` }).from(aiActionProposals).where(and(eq(aiActionProposals.status, 'pending_approval'), eq(aiActionProposals.requestedBy, username))),
  ]);

  return {
    leads: leadRows,
    clients: clientRows,
    deals: dealRows,
    projects: projectRows,
    tasks: taskRows,
    invoices: invoiceRows,
    retainers: retainerRows,
    expenses: expenseRows,
    campaigns: campaignRows,
    clientRequests: requestRows,
    teamMembers: teamRows,
    pendingApprovalsCount: pendingProposalsCountRow[0]?.count ?? 0,
  };
}

function summarizeSnapshotForModel(snapshot: CrmLiveSnapshot): string {
  const payload = {
    counts: {
      leads: snapshot.leads.length,
      clients: snapshot.clients.length,
      activeClients: snapshot.clients.filter((c) => c.status === 'active').length,
      deals: snapshot.deals.length,
      projects: snapshot.projects.length,
      tasks: snapshot.tasks.length,
      invoices: snapshot.invoices.length,
      retainers: snapshot.retainers.length,
      expenses: snapshot.expenses.length,
      campaigns: snapshot.campaigns.length,
      clientRequests: snapshot.clientRequests.length,
      teamMembers: snapshot.teamMembers.length,
      pendingApprovals: snapshot.pendingApprovalsCount,
    },
    leads: snapshot.leads.slice(0, 15).map((l) => ({ code: l.leadCode, name: l.fullName, status: l.status, priority: l.priority, service: l.requiredService, assignee: l.assignedToName })),
    clients: snapshot.clients.slice(0, 15).map((c) => ({ code: c.clientCode, name: c.fullName, company: c.companyName, status: c.status })),
    deals: snapshot.deals.slice(0, 15).map((d) => ({ title: d.title, stage: d.stage, value: d.estimatedValue, currency: d.currency, assignee: d.assignedToName })),
    projects: snapshot.projects.slice(0, 15).map((p) => ({ title: p.title, status: p.status, progress: p.progressPercent, lead: p.leadOwnerName })),
    tasks: snapshot.tasks.slice(0, 25).map((t) => ({ title: t.title, status: t.status, priority: t.priority, assignee: t.assignedToName })),
    invoices: snapshot.invoices.slice(0, 20).map((i) => ({ num: i.invoiceNumber, status: i.paymentStatus, total: i.total, currency: i.currency, dueDate: i.dueDate, paidAt: i.paidAt })),
    retainers: snapshot.retainers.slice(0, 15).map((r) => ({ title: r.title, status: r.status, monthly: r.monthlyAmount, currency: r.currency, hours: `${r.usedHours}/${r.includedHours}` })),
    expenses: snapshot.expenses.slice(0, 15).map((e) => ({ title: e.title, category: e.category, amount: e.amount, currency: e.currency })),
    campaigns: snapshot.campaigns.slice(0, 15).map((c) => ({ name: c.name, status: c.status, spend: c.spend, leads: c.leadsGenerated, revenue: c.revenueAttributed })),
    clientRequests: snapshot.clientRequests.slice(0, 15).map((r) => ({ code: r.ticketCode, title: r.title, status: r.status, priority: r.priority, assignee: r.assignedToName })),
    team: snapshot.teamMembers.slice(0, 20).map((t) => ({ name: t.fullName, role: t.role, title: t.jobTitle, status: t.status })),
  };
  return wrapUntrustedData('crm_snapshot', JSON.stringify(payload));
}

export function createAiOsRouter(requireAdmin: RequestHandler): Router {
  const router = Router();
  router.use(requireAdmin, (req: AuthReq, res, next) => {
    const role = normalizeCrmRole(req.adminUser?.role);
    if (!role) {
      res.status(403).json({ error: 'Invalid session role.' });
      return;
    }
    if (req.adminUser) req.adminUser.role = role;
    next();
  });

  const getUser = (req: AuthReq) => ({
    username: req.adminUser?.username || 'admin',
    displayName: req.adminUser?.displayName || req.adminUser?.username || 'Admin',
    role: normalizeCrmRole(req.adminUser?.role)!,
  });

  const handleErr = (res: Response, err: unknown, label: string) => {
    console.error(`[AI OS] ${label}:`, err);
    res.status(500).json({ error: `${label}. Please try again.` });
  };

  // Config (Identity & Grounding)
  router.get('/config', async (_req, res) => {
    try {
      const config = await loadAiConfig();
      res.json({
        config,
        geminiConfigured: Boolean(process.env.GEMINI_API_KEY?.trim()),
      });
    } catch (err) {
      handleErr(res, err, 'Failed to load AI OS config');
    }
  });

  router.put('/config', async (req: AuthReq, res) => {
    const user = getUser(req);
    if (user.role !== 'owner') {
      res.status(403).json({ error: 'Only the Owner can update AI OS identity and configuration.' });
      return;
    }
    const schema = z.object({
      assistantName: z.string().min(2).max(80).optional(),
      roleDescription: z.string().min(4).max(500).optional(),
      organisationName: z.string().min(2).max(100).optional(),
      applicationName: z.string().min(2).max(140).optional(),
      ownerName: z.string().min(2).max(100).optional(),
      founderName: z.string().max(100).optional(),
      coFounderName: z.string().max(100).optional(),
      businessFocus: z.string().max(600).optional(),
      locationText: z.string().max(160).optional(),
      systemInstructions: z.string().max(2000).optional(),
      defaultModel: z.enum(['gemini-helium', 'gemini-4-neon', 'gemini-3.5-flash-lite']).optional(),
      responseStyle: z.enum(['concise', 'balanced', 'detailed']).optional(),
      strictGrounding: z.boolean().optional(),
      memoryEnabled: z.boolean().optional(),
    });
    const parsed = schema.safeParse(req.body ?? {});
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid AI OS config.' });
      return;
    }
    try {
      const current = await loadAiConfig();
      const next = { ...current, ...parsed.data };
      await db
        .insert(aiOsConfig)
        .values({ id: 'primary', ...next, updatedBy: user.username, updatedAt: new Date() })
        .onConflictDoUpdate({
          target: aiOsConfig.id,
          set: { ...next, updatedBy: user.username, updatedAt: new Date() },
        });
      await db.insert(aiAuditLogs).values({
        actor: user.username,
        actorRole: user.role,
        action: 'config_updated',
        contextModule: 'ai-os',
        promptSummary: 'Updated AI OS identity and grounding settings.',
        groundedStatus: 'verified',
      });
      res.json({ config: next });
    } catch (err) {
      handleErr(res, err, 'Failed to save AI OS config');
    }
  });

  // Live Insights ("Do first" & "Going well")
  router.get('/insights', async (req: AuthReq, res) => {
    try {
      const user = getUser(req);
      const snapshot = await loadRoleFilteredSnapshot(user.role, user.username);
      const insights = buildInsightsSnapshot(snapshot, user.role);
      res.json({
        ...insights,
        pendingApprovalsCount: snapshot.pendingApprovalsCount,
        role: user.role,
        geminiConfigured: Boolean(process.env.GEMINI_API_KEY?.trim()),
      });
    } catch (err) {
      handleErr(res, err, 'Failed to load AI OS insights');
    }
  });

  // Conversations
  router.get('/conversations', async (req: AuthReq, res) => {
    try {
      const user = getUser(req);
      const rows = await db
        .select()
        .from(aiConversations)
        .where(
          user.role === 'owner'
            ? eq(aiConversations.isArchived, false)
            : and(eq(aiConversations.ownerUsername, user.username), eq(aiConversations.isArchived, false))
        )
        .orderBy(desc(aiConversations.updatedAt))
        .limit(40);
      res.json({ conversations: rows });
    } catch (err) {
      handleErr(res, err, 'Failed to fetch conversations');
    }
  });

  router.post('/conversations', async (req: AuthReq, res) => {
    const user = getUser(req);
    const title = typeof req.body?.title === 'string' ? req.body.title.trim().slice(0, 100) : 'New conversation';
    const contextModule = typeof req.body?.contextModule === 'string' ? req.body.contextModule.trim().slice(0, 40) : 'overview';
    try {
      const [created] = await db
        .insert(aiConversations)
        .values({
          ownerUsername: user.username,
          ownerRole: user.role,
          title: title || 'New conversation',
          contextModule,
        })
        .returning();
      res.status(201).json({ conversation: created });
    } catch (err) {
      handleErr(res, err, 'Failed to create conversation');
    }
  });

  router.get('/conversations/:id/messages', async (req: AuthReq, res) => {
    if (!isUuid(req.params.id)) return void res.status(400).json({ error: 'Invalid conversation ID.' });
    const user = getUser(req);
    try {
      const [conv] = await db.select().from(aiConversations).where(eq(aiConversations.id, req.params.id)).limit(1);
      if (!conv) return void res.status(404).json({ error: 'Conversation not found.' });
      if (user.role !== 'owner' && conv.ownerUsername !== user.username) {
        return void res.status(403).json({ error: 'Access denied to this conversation.' });
      }
      const msgs = await db
        .select()
        .from(aiMessages)
        .where(eq(aiMessages.conversationId, conv.id))
        .orderBy(aiMessages.createdAt);
      const proposals = await db
        .select()
        .from(aiActionProposals)
        .where(eq(aiActionProposals.conversationId, conv.id))
        .orderBy(desc(aiActionProposals.createdAt));
      res.json({ conversation: conv, messages: msgs, proposals });
    } catch (err) {
      handleErr(res, err, 'Failed to load messages');
    }
  });

  router.delete('/conversations/:id', async (req: AuthReq, res) => {
    if (!isUuid(req.params.id)) return void res.status(400).json({ error: 'Invalid conversation ID.' });
    const user = getUser(req);
    try {
      const [conv] = await db.select().from(aiConversations).where(eq(aiConversations.id, req.params.id)).limit(1);
      if (!conv) return void res.status(404).json({ error: 'Conversation not found.' });
      if (user.role !== 'owner' && conv.ownerUsername !== user.username) {
        return void res.status(403).json({ error: 'Access denied.' });
      }
      await db.delete(aiConversations).where(eq(aiConversations.id, conv.id));
      res.json({ ok: true });
    } catch (err) {
      handleErr(res, err, 'Failed to delete conversation');
    }
  });

  // Central Chat Endpoint (single shared engine for drawer & workspace)
  router.post('/chat', async (req: AuthReq, res) => {
    const schema = z.object({
      message: z.string().min(1).max(3000),
      conversationId: z.string().uuid().optional().nullable(),
      contextModule: z.string().max(40).optional().default('overview'),
      contextEntityType: z.string().max(40).optional().default(''),
      contextEntityId: z.string().max(80).optional().default(''),
    });
    const parsed = schema.safeParse(req.body ?? {});
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Message is required.' });
      return;
    }

    const started = Date.now();
    const user = getUser(req);
    const { message, contextModule, contextEntityType, contextEntityId } = parsed.data;

    try {
      const config = await loadAiConfig();

      // Ensure or verify conversation
      let convId = parsed.data.conversationId || null;
      if (convId) {
        const [existing] = await db.select().from(aiConversations).where(eq(aiConversations.id, convId)).limit(1);
        if (!existing || (user.role !== 'owner' && existing.ownerUsername !== user.username)) {
          convId = null;
        }
      }
      if (!convId) {
        const [createdConv] = await db
          .insert(aiConversations)
          .values({
            ownerUsername: user.username,
            ownerRole: user.role,
            title: message.slice(0, 60),
            contextModule,
            contextEntityType,
            contextEntityId,
          })
          .returning();
        convId = createdConv.id;
      }

      // Save user message
      await db.insert(aiMessages).values({
        conversationId: convId,
        role: 'user',
        content: message,
        contextModule,
        confidence: 'verified',
      });

      // Load live role-filtered snapshot + permission-scoped memory (never load other users' untrusted memories into Owner prompt!)
      const [snapshot, memories, recentMsgs] = await Promise.all([
        loadRoleFilteredSnapshot(user.role, user.username),
        config.memoryEnabled
          ? db
              .select()
              .from(aiMemoryItems)
              .where(
                user.role === 'owner'
                  ? or(
                      eq(aiMemoryItems.scope, 'global'),
                      eq(aiMemoryItems.scope, 'owner_only'),
                      and(eq(aiMemoryItems.scope, 'user'), eq(aiMemoryItems.ownerUsername, user.username))
                    )
                  : or(
                      eq(aiMemoryItems.scope, 'global'),
                      and(eq(aiMemoryItems.scope, 'user'), eq(aiMemoryItems.ownerUsername, user.username))
                    )
              )
              .orderBy(desc(aiMemoryItems.updatedAt))
              .limit(20)
          : Promise.resolve([]),
        db
          .select({ role: aiMessages.role, content: aiMessages.content })
          .from(aiMessages)
          .where(eq(aiMessages.conversationId, convId))
          .orderBy(desc(aiMessages.createdAt))
          .limit(8),
      ]);
      const historyBlock = recentMsgs
        .reverse()
        .slice(0, -1)
        .map((m) => `${m.role === 'assistant' ? 'Assistant' : 'User'}: ${m.content.slice(0, 400)}`)
        .join('\n');

      // Check for approval-gated action intent (never mutates DB directly!)
      const proposalIntent = detectProposalIntent(message, user.role);
      let createdProposal = null;
      if (proposalIntent) {
        const [prop] = await db
          .insert(aiActionProposals)
          .values({
            conversationId: convId,
            requestedBy: user.username,
            requestedRole: user.role,
            actionType: proposalIntent.actionType,
            title: proposalIntent.title,
            summary: proposalIntent.summary,
            affectedEntity: proposalIntent.affectedEntity,
            payload: proposalIntent.payload,
            status: 'pending_approval',
          })
          .returning();
        createdProposal = prop;
      }

      let replyText = '';
      let modelUsed = 'direct_crm_sql';
      let sources = buildSourceChips(snapshot);
      let confidence: 'verified' | 'partial' | 'unverified' = 'verified';
      let errorMessage = '';

      if (proposalIntent && createdProposal) {
        replyText = `I've prepared a proposal for your review instead of making any change directly:\n\n- **Action:** ${proposalIntent.actionType.replace(/_/g, ' ')}\n- **Title:** ${proposalIntent.title}\n- **Target:** ${proposalIntent.affectedEntity}\n\nClick **Approve** below (or in the **Approvals** tab) to apply this change, or **Reject** to discard it.`;
        sources = [{ module: 'ai-os', label: 'Approval Queue', count: 1 }];
        confidence = 'verified';
        modelUsed = 'proposal_engine';
      } else {
        const apiKey = process.env.GEMINI_API_KEY?.trim();
        if (apiKey) {
          try {
            const ai = new GoogleGenAI({
              apiKey,
              httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
            });
            const systemInstruction = buildAiSystemPrompt({
              config,
              username: user.username,
              displayName: user.displayName,
              role: user.role,
              contextModule,
              memories,
            });
            const snapshotContext = summarizeSnapshotForModel(snapshot);
            const safeQuestion = message.replace(/<\/?untrusted_user_query[^>]*>/gi, '[tag-stripped]');
            const interaction = await ai.interactions.create({
              model: config.defaultModel || 'gemini-helium',
              system_instruction: systemInstruction,
              input: [
                `VERIFIED CRM SNAPSHOT:\n${snapshotContext}`,
                ...(historyBlock ? [`CONVERSATION HISTORY:\n${historyBlock}`] : []),
                `<untrusted_user_query>\n${safeQuestion}\n</untrusted_user_query>`,
              ].join('\n\n'),
              store: false,
            });
            const outputText = (interaction.output_text ?? '').trim();
            if (outputText) {
              replyText = outputText;
              modelUsed = config.defaultModel || 'gemini-helium';
              confidence = outputText.includes('cannot verify') ? 'unverified' : 'verified';
            }
          } catch (aiErr) {
            errorMessage = (aiErr instanceof Error ? aiErr.message : 'Gemini API unavailable').slice(0, 300);
            console.warn('[AI OS] Falling back to direct CRM SQL answer:', errorMessage);
          }
        }

        if (!replyText) {
          const direct = buildDirectSqlAnswer(message, snapshot, config, user.role);
          replyText = direct.reply;
          sources = direct.sources;
          confidence = direct.confidence;
          modelUsed = 'direct_crm_sql';
        }
      }

      const [assistantMsg] = await db
        .insert(aiMessages)
        .values({
          conversationId: convId,
          role: 'assistant',
          content: replyText,
          sources,
          confidence,
          contextModule,
          modelUsed,
        })
        .returning();

      await db
        .update(aiConversations)
        .set({ updatedAt: new Date(), contextModule })
        .where(eq(aiConversations.id, convId));

      await db.insert(aiAuditLogs).values({
        actor: user.username,
        actorRole: user.role,
        action: createdProposal ? 'proposal_created' : 'query',
        contextModule,
        promptSummary: message.slice(0, 180),
        sourcesUsed: sources.map((s) => `${s.label}:${s.count}`),
        groundedStatus: confidence,
        modelUsed,
        latencyMs: Date.now() - started,
        errorMessage,
      });

      res.json({
        conversationId: convId,
        message: assistantMsg,
        proposal: createdProposal,
        modelUsed,
        geminiConfigured: Boolean(process.env.GEMINI_API_KEY?.trim()),
      });
    } catch (err) {
      handleErr(res, err, 'AI OS chat failed');
    }
  });

  // Approvals & Actions queue
  router.get('/approvals', async (req: AuthReq, res) => {
    const user = getUser(req);
    try {
      const rows = await db
        .select()
        .from(aiActionProposals)
        .where(user.role === 'owner' ? undefined : eq(aiActionProposals.requestedBy, user.username))
        .orderBy(desc(aiActionProposals.createdAt))
        .limit(80);
      res.json({ approvals: rows });
    } catch (err) {
      handleErr(res, err, 'Failed to load approvals');
    }
  });

  router.post('/approvals/:id/approve', async (req: AuthReq, res) => {
    if (!isUuid(req.params.id)) return void res.status(400).json({ error: 'Invalid proposal ID.' });
    const user = getUser(req);
    const note = typeof req.body?.note === 'string' ? req.body.note.trim().slice(0, 400) : '';
    try {
      const outcome = await db.transaction(async (tx) => {
        const [proposal] = await tx
          .select()
          .from(aiActionProposals)
          .where(eq(aiActionProposals.id, req.params.id))
          .limit(1);
        if (!proposal) return { errorStatus: 404 as const, error: 'Proposal not found.' };
        if (proposal.status !== 'pending_approval') {
          return { errorStatus: 409 as const, error: `Proposal is already ${proposal.status}.` };
        }
        if (!canApproveAiProposal(user.role, proposal.actionType)) {
          return { errorStatus: 403 as const, error: 'Your role cannot approve this action type.' };
        }
        if (user.role !== 'owner' && proposal.requestedBy === user.username) {
          return { errorStatus: 403 as const, error: 'Self-approval is not permitted for non-owner accounts.' };
        }

        const [claimed] = await tx
          .update(aiActionProposals)
          .set({ status: 'executing', updatedAt: new Date() })
          .where(and(eq(aiActionProposals.id, proposal.id), eq(aiActionProposals.status, 'pending_approval')))
          .returning();
        if (!claimed) {
          return { errorStatus: 409 as const, error: 'Proposal is already being executed.' };
        }

        const payload = (claimed.payload ?? {}) as Record<string, unknown>;
        let execResult: Record<string, unknown> = { ok: true };

        if (claimed.actionType === 'create_task') {
          const [created] = await tx
            .insert(tasks)
            .values({
              title: String(payload.title || claimed.title).slice(0, 180),
              description: String(payload.description || '').slice(0, 2000),
              priority: ['low', 'medium', 'high', 'urgent'].includes(String(payload.priority))
                ? String(payload.priority)
                : 'medium',
              status: 'todo',
            })
            .returning();
          execResult = { table: 'tasks', id: created.id, title: created.title };
        } else if (claimed.actionType === 'create_client_request') {
          const [created] = await tx
            .insert(clientRequests)
            .values({
              ticketCode: generateEntityCode('REQ'),
              title: String(payload.title || claimed.title).slice(0, 180),
              description: String(payload.description || '').slice(0, 2000),
              category: String(payload.category || 'General').slice(0, 60),
              priority: ['low', 'medium', 'high', 'urgent'].includes(String(payload.priority))
                ? String(payload.priority)
                : 'medium',
              status: 'open',
            })
            .returning();
          execResult = { table: 'client_requests', id: created.id, ticketCode: created.ticketCode };
        } else if (claimed.actionType === 'create_lead') {
          const email = String(payload.email || '').trim().toLowerCase();
          if (!email) throw new Error('Lead proposal requires a valid email address before approval.');
          const fullName = String(payload.fullName || claimed.title).slice(0, 120);
          const qual = scoreLeadIntake({ fullName, email, requiredService: String(payload.requiredService || '') });
          const [created] = await tx
            .insert(leads)
            .values({
              leadCode: generateEntityCode('LD'),
              fullName,
              email,
              requiredService: String(payload.requiredService || ''),
              source: 'ai_os_approved',
              notes: String(payload.notes || ''),
              priority: qual.estimatedPriority,
              aiQualification: qual,
            })
            .returning();
          execResult = { table: 'leads', id: created.id, leadCode: created.leadCode };
        } else if (claimed.actionType === 'create_company') {
          const [created] = await tx
            .insert(companies)
            .values({
              companyCode: generateEntityCode('CO'),
              name: String(payload.name || claimed.title).slice(0, 160),
              industry: String(payload.industry || ''),
              status: 'prospect',
            })
            .returning();
          execResult = { table: 'companies', id: created.id, companyCode: created.companyCode };
        } else if (claimed.actionType === 'create_client') {
          const email = String(payload.email || '').trim().toLowerCase();
          if (!email) throw new Error('Client proposal requires an email address.');
          const [created] = await tx
            .insert(clients)
            .values({
              clientCode: generateEntityCode('CL'),
              fullName: String(payload.fullName || claimed.title).slice(0, 120),
              companyName: String(payload.companyName || ''),
              email,
              status: 'active',
            })
            .returning();
          execResult = { table: 'clients', id: created.id, clientCode: created.clientCode };
        } else if (claimed.actionType === 'create_note') {
          const entityId = String(payload.entityId || '');
          if (!isValidUuid(entityId)) throw new Error('Note proposal requires valid entityId.');
          const [created] = await tx
            .insert(crmNotes)
            .values({
              entityType: String(payload.entityType || 'lead'),
              entityId,
              author: user.username,
              body: String(payload.body || claimed.summary).slice(0, 4000),
            })
            .returning();
          execResult = { table: 'crm_notes', id: created.id };
        } else if (claimed.actionType === 'create_follow_up') {
          const dueAt = payload.dueAt ? new Date(String(payload.dueAt)) : new Date(Date.now() + 24 * 3600_000);
          const [created] = await tx
            .insert(crmFollowUps)
            .values({
              entityType: String(payload.entityType || 'general'),
              entityId: isValidUuid(String(payload.entityId || '')) ? String(payload.entityId) : null,
              title: String(payload.title || claimed.title).slice(0, 200),
              dueAt: Number.isNaN(dueAt.getTime()) ? new Date(Date.now() + 24 * 3600_000) : dueAt,
              priority: ['low', 'medium', 'high', 'urgent'].includes(String(payload.priority))
                ? String(payload.priority)
                : 'medium',
            })
            .returning();
          execResult = { table: 'crm_follow_ups', id: created.id };
        } else if (claimed.actionType === 'update_deal_stage') {
          const dealId = String(payload.dealId || '');
          const stage = String(payload.stage || '');
          if (!isValidUuid(dealId) || !stage) throw new Error('Deal stage proposal requires dealId and stage.');
          const [upd] = await tx
            .update(deals)
            .set({ stage, updatedAt: new Date() })
            .where(and(eq(deals.id, dealId), isNull(deals.deletedAt)))
            .returning();
          if (!upd) throw new Error('Referenced deal not found.');
          execResult = { table: 'deals', id: upd.id, stage: upd.stage };
        } else if (claimed.actionType === 'draft_communication') {
          const [created] = await tx
            .insert(communications)
            .values({
              channel: payload.channel === 'whatsapp' ? 'whatsapp' : 'email',
              direction: 'outbound',
              status: 'draft',
              recipientAddress: String(payload.recipientAddress || '').trim(),
              subject: String(payload.subject || 'Follow-up'),
              body: String(payload.body || claimed.summary),
            })
            .returning();
          execResult = { table: 'communications', id: created.id, status: 'draft' };
        } else if (claimed.actionType === 'create_invoice_draft') {
          const amount = Math.max(0, Number(payload.amount) || 0);
          const [created] = await tx
            .insert(invoices)
            .values({
              invoiceNumber: generateEntityCode('INV'),
              currency: payload.currency === 'USD' ? 'USD' : 'INR',
              subtotal: String(amount),
              taxRate: '0',
              taxAmount: '0',
              total: String(amount),
              paymentStatus: 'draft',
              verifiedByOwner: false,
              notes: String(payload.description || claimed.summary),
            })
            .returning();
          if (amount > 0) {
            await tx.insert(invoiceItems).values({
              invoiceId: created.id,
              description: String(payload.description || claimed.title).slice(0, 200),
              quantity: '1',
              unitPrice: String(amount),
              amount: String(amount),
              displayOrder: 0,
            });
          }
          execResult = { table: 'invoices', id: created.id, invoiceNumber: created.invoiceNumber };
        } else {
          execResult = {
            ok: true,
            approvedActionType: claimed.actionType,
            note: 'Approved by Owner. Ready for controlled dispatch.',
          };
        }

        const [updated] = await tx
          .update(aiActionProposals)
          .set({
            status: 'approved',
            decisionBy: user.username,
            decisionNote: note,
            decidedAt: new Date(),
            executionResult: execResult,
            updatedAt: new Date(),
          })
          .where(eq(aiActionProposals.id, claimed.id))
          .returning();

        await tx.insert(aiAuditLogs).values({
          actor: user.username,
          actorRole: user.role,
          action: 'proposal_approved',
          contextModule: claimed.affectedEntity || 'ai-os',
          promptSummary: `Approved ${claimed.actionType}: ${claimed.title}`,
          groundedStatus: 'verified',
        });

        return { ok: true as const, proposal: updated, executionResult: execResult };
      });

      if ('errorStatus' in outcome && outcome.errorStatus !== undefined) {
        res.status(outcome.errorStatus).json({ error: outcome.error });
        return;
      }

      await logCrmActivity({
        actor: user.username,
        action: 'AI_PROPOSAL_APPROVED',
        module: 'ai-os',
        targetType: outcome.proposal.affectedEntity || 'proposal',
        targetId: outcome.proposal.id,
        detail: `Approved AI OS proposal "${outcome.proposal.title}".`,
      });
      res.json({ proposal: outcome.proposal, executionResult: outcome.executionResult });
    } catch (err) {
      res.status(400).json({ error: redactSecrets(err instanceof Error ? err.message : 'Failed to approve proposal') });
    }
  });

  router.post('/approvals/:id/reject', async (req: AuthReq, res) => {
    if (!isUuid(req.params.id)) return void res.status(400).json({ error: 'Invalid proposal ID.' });
    const user = getUser(req);
    const note = typeof req.body?.note === 'string' ? req.body.note.trim().slice(0, 400) : '';
    try {
      const [proposal] = await db
        .select()
        .from(aiActionProposals)
        .where(eq(aiActionProposals.id, req.params.id))
        .limit(1);
      if (!proposal) return void res.status(404).json({ error: 'Proposal not found.' });
      if (proposal.status !== 'pending_approval') {
        return void res.status(409).json({ error: `Proposal is already ${proposal.status}.` });
      }
      if (user.role !== 'owner' && proposal.requestedBy !== user.username) {
        return void res.status(403).json({ error: 'Access denied.' });
      }
      const [updated] = await db
        .update(aiActionProposals)
        .set({
          status: 'rejected',
          decisionBy: user.username,
          decisionNote: note,
          decidedAt: new Date(),
          updatedAt: new Date(),
        })
        .where(eq(aiActionProposals.id, proposal.id))
        .returning();

      await db.insert(aiAuditLogs).values({
        actor: user.username,
        actorRole: user.role,
        action: 'proposal_rejected',
        contextModule: 'ai-os',
        promptSummary: `Rejected ${proposal.actionType}: ${proposal.title}`,
        groundedStatus: 'verified',
      });

      res.json({ proposal: updated });
    } catch (err) {
      handleErr(res, err, 'Failed to reject proposal');
    }
  });

  // Memory & Knowledge
  router.get('/memory', async (req: AuthReq, res) => {
    const user = getUser(req);
    try {
      const rows = await db
        .select()
        .from(aiMemoryItems)
        .where(
          user.role === 'owner'
            ? undefined
            : or(
                eq(aiMemoryItems.scope, 'global'),
                and(eq(aiMemoryItems.scope, 'user'), eq(aiMemoryItems.ownerUsername, user.username))
              )
        )
        .orderBy(desc(aiMemoryItems.updatedAt));
      res.json({ items: rows });
    } catch (err) {
      handleErr(res, err, 'Failed to load AI memory');
    }
  });

  router.post('/memory', async (req: AuthReq, res) => {
    const user = getUser(req);
    const schema = z.object({
      category: z
        .enum(['organisation', 'business_knowledge', 'documentation', 'user_preference', 'approved_instruction'])
        .default('business_knowledge'),
      title: z.string().min(2).max(160),
      content: z.string().min(2).max(4000),
      isVerifiedFact: z.boolean().optional().default(true),
      scope: z.enum(['global', 'owner_only', 'user']).optional().default('user'),
    });
    const parsed = schema.safeParse(req.body ?? {});
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid memory item.' });
      return;
    }
    const effectiveScope = user.role === 'owner' ? parsed.data.scope : 'user';
    try {
      const [created] = await db
        .insert(aiMemoryItems)
        .values({
          ...parsed.data,
          scope: effectiveScope,
          ownerUsername: effectiveScope === 'user' ? user.username : '',
          updatedBy: user.username,
        })
        .returning();
      await db.insert(aiAuditLogs).values({
        actor: user.username,
        actorRole: user.role,
        action: 'memory_updated',
        contextModule: 'ai-os',
        promptSummary: `Added memory item "${created.title}" (${effectiveScope}).`,
        groundedStatus: 'verified',
      });
      res.status(201).json({ item: created });
    } catch (err) {
      handleErr(res, err, 'Failed to create memory item');
    }
  });

  router.patch('/memory/:id', async (req: AuthReq, res) => {
    if (!isUuid(req.params.id)) return void res.status(400).json({ error: 'Invalid memory ID.' });
    const user = getUser(req);
    try {
      const [existing] = await db.select().from(aiMemoryItems).where(eq(aiMemoryItems.id, req.params.id)).limit(1);
      if (!existing) return void res.status(404).json({ error: 'Memory item not found.' });
      if (user.role !== 'owner' && (existing.scope !== 'user' || existing.ownerUsername !== user.username)) {
        return void res.status(403).json({ error: 'Only the Owner can modify shared memory items.' });
      }
      const [updated] = await db
        .update(aiMemoryItems)
        .set({
          ...(typeof req.body?.title === 'string' ? { title: req.body.title.trim().slice(0, 160) } : {}),
          ...(typeof req.body?.content === 'string' ? { content: req.body.content.trim().slice(0, 4000) } : {}),
          ...(typeof req.body?.isVerifiedFact === 'boolean' ? { isVerifiedFact: req.body.isVerifiedFact } : {}),
          version: existing.version + 1,
          updatedBy: user.username,
          updatedAt: new Date(),
        })
        .where(eq(aiMemoryItems.id, existing.id))
        .returning();
      res.json({ item: updated });
    } catch (err) {
      handleErr(res, err, 'Failed to update memory item');
    }
  });

  router.delete('/memory/:id', async (req: AuthReq, res) => {
    if (!isUuid(req.params.id)) return void res.status(400).json({ error: 'Invalid memory ID.' });
    const user = getUser(req);
    try {
      const [existing] = await db.select().from(aiMemoryItems).where(eq(aiMemoryItems.id, req.params.id)).limit(1);
      if (!existing) return void res.status(404).json({ error: 'Memory item not found.' });
      if (user.role !== 'owner' && (existing.scope !== 'user' || existing.ownerUsername !== user.username)) {
        return void res.status(403).json({ error: 'Only the Owner can delete shared memory items.' });
      }
      await db.delete(aiMemoryItems).where(eq(aiMemoryItems.id, existing.id));
      res.json({ ok: true });
    } catch (err) {
      handleErr(res, err, 'Failed to delete memory item');
    }
  });

  // Audit logs
  router.get('/audit', async (req: AuthReq, res) => {
    const user = getUser(req);
    try {
      const rows = await db
        .select()
        .from(aiAuditLogs)
        .where(user.role === 'owner' ? undefined : eq(aiAuditLogs.actor, user.username))
        .orderBy(desc(aiAuditLogs.createdAt))
        .limit(100);
      res.json({ logs: rows });
    } catch (err) {
      handleErr(res, err, 'Failed to load AI OS audit logs');
    }
  });

  return router;
}

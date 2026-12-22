import fs from 'node:fs';
import path from 'node:path';
import { GoogleGenAI } from '@google/genai';
import { and, desc, eq, ilike, isNull, or, sql } from 'drizzle-orm';
import type { NextFunction, Request, RequestHandler, Response } from 'express';
import { Router } from 'express';
import { z } from 'zod';
import {
  buildActivityHeatmap,
  buildCumulativeSeries,
  buildDistribution,
  buildSparkline,
  buildTimeSeries,
  computeDelta,
  isInRange,
  resolveDateRange,
  rowsToCsv,
  sanitizePreferences,
  type AdminPreferencesPayload,
} from './analyticsHelpers.ts';
import { db } from '../db/index.ts';
import {
  activityLogs,
  apiKeys,
  automationWorkflows,
  clients,
  communications,
  contacts,
  contentDrafts,
  deals,
  documents,
  emailTemplates,
  experiences,
  invoices,
  invoiceItems,
  knowledgeBase,
  leadNotes,
  leads,
  meetings,
  notifications,
  portfolioSettings,
  projectMilestones,
  projects,
  proposals,
  services,
  skills,
  tasks,
  testimonials,
  webhookEvents,
} from '../db/schema.ts';
import {
  buildIntegrationStatusSnapshot,
  calculateInvoiceTotals,
  DEAL_STAGES,
  generateApiKey,
  generateEntityCode,
  hashApiKey,
  INVOICE_STATUSES,
  isSafeOutboundWebhookUrl,
  LEAD_STAGES,
  leadsToCsv,
  maskSecretValue,
  parseLeadsCsv,
  PRIORITIES,
  PROJECT_STATUSES,
  PROPOSAL_STATUSES,
  slugifyText,
  verifyWebhookSignature,
} from './crmHelpers.ts';
import type { CmsStore } from './cmsStore.ts';
import {
  createNotification,
  dispatchTriggerWebhooks,
  ensureNonDestructiveSeed,
  executeOutboundWebhook,
  logCrmActivity,
} from './crmService.ts';
import { buildOpenApiSpec } from './openApiSpec.ts';
import {
  buildN8nLeadPipelineBlueprint,
  computeLeadTemperature,
  scoreLeadIntake,
} from './leadScoring.ts';
import { runLeadAutomationPipeline } from './leadPipeline.ts';
import type { SiteContent } from '../data/siteContent.ts';

interface AuthContextRequest extends Request {
  adminUser?: { username: string; jti: string; exp: number };
  apiKeyRecord?: { id: string; name: string; scopes: string[] };
}

function dbErr(res: Response, err: unknown, label: string): void {
  console.error(`[API v1] ${label}:`, err);
  res.status(500).json({ error: `${label}. Please try again.` });
}

function isValidUuid(id: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);
}

function actorName(req: AuthContextRequest): string {
  if (req.adminUser?.username) return req.adminUser.username;
  if (req.apiKeyRecord?.name) return `api_key:${req.apiKeyRecord.name}`;
  return 'system';
}

function getIp(req: Request): string {
  const fwd = req.headers['x-forwarded-for'];
  if (typeof fwd === 'string' && fwd.trim()) return fwd.split(',')[0].trim();
  return req.socket.remoteAddress || 'unknown';
}

const optionalDate = z
  .string()
  .optional()
  .nullable()
  .transform((v) => {
    if (!v || !v.trim()) return null;
    const d = new Date(v);
    return Number.isNaN(d.getTime()) ? null : d;
  });

export function createCrmV1Router(deps: {
  store: CmsStore;
  verifySessionToken: (req: Request) => { username: string; jti: string; exp: number } | null;
}): Router {
  const router = Router();
  const { store, verifySessionToken } = deps;

  // Lazy non-destructive seed on first /api/v1 request
  router.use((_req, _res, next) => {
    void ensureNonDestructiveSeed(store);
    next();
  });

  // Public OpenAPI spec (no secrets inside)
  router.get('/openapi.json', (req, res) => {
    const origin = `${req.protocol}://${req.get('host') || 'localhost:3000'}`;
    res.json(buildOpenApiSpec(origin));
  });

  // Auth helpers: Owner session OR scoped API key
  const resolveApiKey = async (req: Request) => {
    const rawHeader =
      (typeof req.headers['x-api-key'] === 'string' && req.headers['x-api-key']) ||
      (typeof req.headers.authorization === 'string' &&
      req.headers.authorization.startsWith('Bearer ak_')
        ? req.headers.authorization.slice(7).trim()
        : '');
    if (!rawHeader) return null;
    const keyHash = hashApiKey(rawHeader);
    const [row] = await db
      .select()
      .from(apiKeys)
      .where(and(eq(apiKeys.keyHash, keyHash), isNull(apiKeys.revokedAt)))
      .limit(1);
    if (!row) return null;
    if (row.expiresAt && row.expiresAt.getTime() < Date.now()) return null;
    await db.update(apiKeys).set({ lastUsedAt: new Date() }).where(eq(apiKeys.id, row.id));
    return { id: row.id, name: row.name, scopes: row.scopes };
  };

  const requireAdmin: RequestHandler = (req: AuthContextRequest, res: Response, next: NextFunction) => {
    const session = verifySessionToken(req);
    if (!session) {
      res.status(401).json({ error: 'Admin authentication required.' });
      return;
    }
    const isMutating = !['GET', 'HEAD', 'OPTIONS'].includes(req.method.toUpperCase());
    const usedBearer =
      typeof req.headers.authorization === 'string' &&
      req.headers.authorization.startsWith('Bearer ') &&
      !req.headers.authorization.startsWith('Bearer ak_');
    if (isMutating && !usedBearer && req.headers['x-requested-with'] !== 'XMLHttpRequest') {
      res.status(403).json({ error: 'Missing required CSRF protection header.' });
      return;
    }
    req.adminUser = session;
    next();
  };

  const requireAdminOrApiKey = (requiredScope: string): RequestHandler => {
    return async (req: AuthContextRequest, res: Response, next: NextFunction) => {
      const session = verifySessionToken(req);
      if (session) {
        req.adminUser = session;
        next();
        return;
      }
      try {
        const keyRec = await resolveApiKey(req);
        if (keyRec && (keyRec.scopes.includes('*') || keyRec.scopes.includes(requiredScope))) {
          req.apiKeyRecord = keyRec;
          next();
          return;
        }
      } catch (err) {
        console.error('API key auth check failed:', err);
      }
      // Also support HMAC webhook secret verification if N8N_WEBHOOK_SECRET is set
      const whSecret = process.env.N8N_WEBHOOK_SECRET?.trim();
      const ts = typeof req.headers['x-webhook-timestamp'] === 'string' ? req.headers['x-webhook-timestamp'] : '';
      const sig = typeof req.headers['x-webhook-signature'] === 'string' ? req.headers['x-webhook-signature'] : '';
      if (whSecret && ts && sig) {
        const rawBody = JSON.stringify(req.body ?? {});
        if (verifyWebhookSignature(whSecret, ts, rawBody, sig)) {
          req.apiKeyRecord = { id: 'hmac', name: 'webhook-hmac', scopes: ['webhooks:write'] };
          next();
          return;
        }
      }
      res.status(401).json({ error: 'Valid admin session, scoped X-API-Key, or webhook HMAC signature required.' });
    };
  };

  // ===========================================================================
  // 1. DASHBOARD OVERVIEW (100% real database aggregates)
  // ===========================================================================
  router.get('/dashboard', requireAdmin, async (_req, res) => {
    try {
      const now = new Date();
      const [
        allLeads,
        allClients,
        allProjects,
        allDeals,
        allProposals,
        allInvoices,
        allMeetings,
        allTasks,
        recentActivity,
        recentComms,
        workflows,
        recentWebhookEvents,
        unreadNotifs,
      ] = await Promise.all([
        db.select().from(leads).where(isNull(leads.deletedAt)).orderBy(desc(leads.createdAt)),
        db.select().from(clients).where(isNull(clients.deletedAt)),
        db.select().from(projects).where(isNull(projects.deletedAt)),
        db.select().from(deals).where(isNull(deals.deletedAt)),
        db.select().from(proposals).where(isNull(proposals.deletedAt)),
        db.select().from(invoices).where(isNull(invoices.deletedAt)),
        db.select().from(meetings).orderBy(desc(meetings.scheduledAt)).limit(20),
        db.select().from(tasks).where(isNull(tasks.deletedAt)),
        db.select().from(activityLogs).orderBy(desc(activityLogs.createdAt)).limit(12),
        db.select().from(communications).orderBy(desc(communications.createdAt)).limit(8),
        db.select().from(automationWorkflows).orderBy(desc(automationWorkflows.updatedAt)),
        db.select().from(webhookEvents).orderBy(desc(webhookEvents.createdAt)).limit(10),
        db.select({ count: sql<number>`count(*)::int` }).from(notifications).where(eq(notifications.isRead, false)),
      ]);

      const pipelineCounts: Record<string, number> = {};
      for (const stage of LEAD_STAGES) pipelineCounts[stage] = 0;
      for (const l of allLeads) {
        pipelineCounts[l.status] = (pipelineCounts[l.status] ?? 0) + 1;
      }

      const activeClients = allClients.filter((c) => c.status === 'active').length;
      const activeProjects = allProjects.filter((p) => ['planning', 'in_progress', 'review'].includes(p.status)).length;
      const pendingProposals = allProposals.filter((p) => ['draft', 'review', 'sent'].includes(p.status)).length;
      const pendingInvoices = allInvoices.filter((i) => ['sent', 'pending_verification', 'overdue'].includes(i.paymentStatus)).length;
      const upcomingMeetings = allMeetings.filter((m) => m.status === 'scheduled' && m.scheduledAt >= now).length;
      const pendingTasks = allTasks.filter((t) => t.status !== 'completed' && t.status !== 'cancelled').length;
      const totalPipelineValue = allDeals
        .filter((d) => !['lost'].includes(d.stage))
        .reduce((acc, d) => acc + Number(d.estimatedValue || 0), 0);

      res.json({
        stats: {
          totalLeads: allLeads.length,
          newLeads: allLeads.filter((l) => l.status === 'new').length,
          qualifiedLeads: allLeads.filter((l) => l.status === 'qualified').length,
          activeClients,
          totalClients: allClients.length,
          totalProjects: allProjects.length,
          activeProjects,
          pendingProposals,
          pendingInvoices,
          upcomingMeetings,
          pendingTasks,
          totalDeals: allDeals.length,
          totalPipelineValue,
          unreadNotifications: unreadNotifs[0]?.count ?? 0,
        },
        pipelineCounts,
        recentInquiries: allLeads.slice(0, 6),
        recentActivities: recentActivity,
        latestCommunications: recentComms,
        workflows: workflows.map((w) => ({
          id: w.id,
          name: w.name,
          triggerEvent: w.triggerEvent,
          isEnabled: w.isEnabled,
          connectionStatus: w.connectionStatus,
          lastTriggeredAt: w.lastTriggeredAt,
          lastStatusCode: w.lastStatusCode,
        })),
        recentWebhookEvents,
        integrations: buildIntegrationStatusSnapshot(),
      });
    } catch (err) {
      dbErr(res, err, 'Failed to load dashboard overview');
    }
  });

  // ===========================================================================
  // 1B. ADVANCED ANALYTICS (16 real-data KPIs + all chart series)
  // ===========================================================================
  router.get('/analytics', requireAdmin, async (req, res) => {
    try {
      const preset = typeof req.query.preset === 'string' ? req.query.preset : '30d';
      const from = typeof req.query.from === 'string' ? req.query.from : null;
      const to = typeof req.query.to === 'string' ? req.query.to : null;
      const range = resolveDateRange(preset, from, to);

      const [
        allLeads,
        allClients,
        allDeals,
        allProjects,
        allTasks,
        allMeetings,
        allInvoices,
        allLogs,
        allWebhookEvents,
      ] = await Promise.all([
        db.select().from(leads).where(isNull(leads.deletedAt)),
        db.select().from(clients).where(isNull(clients.deletedAt)),
        db.select().from(deals).where(isNull(deals.deletedAt)),
        db.select().from(projects).where(isNull(projects.deletedAt)),
        db.select().from(tasks).where(isNull(tasks.deletedAt)),
        db.select().from(meetings),
        db.select().from(invoices).where(isNull(invoices.deletedAt)),
        db.select().from(activityLogs).orderBy(desc(activityLogs.createdAt)).limit(1000),
        db.select().from(webhookEvents).orderBy(desc(webhookEvents.createdAt)).limit(500),
      ]);

      const inCur = (d: Date | string | null | undefined) => isInRange(d, range.start, range.end);
      const inPrev = (d: Date | string | null | undefined) => isInRange(d, range.prevStart, range.prevEnd);

      const curLeads = allLeads.filter((l) => inCur(l.createdAt));
      const prevLeads = allLeads.filter((l) => inPrev(l.createdAt));
      const curNewLeads = curLeads.filter((l) => l.status === 'new').length;
      const prevNewLeads = prevLeads.filter((l) => l.status === 'new').length;
      const curQualified = curLeads.filter((l) => ['qualified', 'discovery', 'proposal_sent', 'negotiation', 'won'].includes(l.status)).length;
      const prevQualified = prevLeads.filter((l) => ['qualified', 'discovery', 'proposal_sent', 'negotiation', 'won'].includes(l.status)).length;
      const curConverted = curLeads.filter((l) => Boolean(l.convertedClientId) || l.status === 'won').length;
      const prevConverted = prevLeads.filter((l) => Boolean(l.convertedClientId) || l.status === 'won').length;

      const curClients = allClients.filter((c) => inCur(c.createdAt));
      const prevClients = allClients.filter((c) => inPrev(c.createdAt));
      const activeClientsNow = allClients.filter((c) => c.status === 'active').length;
      const activeClientsPrev = allClients.filter((c) => c.status === 'active' && c.createdAt <= range.prevEnd).length;

      const curDeals = allDeals.filter((d) => inCur(d.createdAt));
      const prevDeals = allDeals.filter((d) => inPrev(d.createdAt));
      const curWonDeals = curDeals.filter((d) => d.stage === 'won').length;
      const prevWonDeals = prevDeals.filter((d) => d.stage === 'won').length;
      const curLostDeals = curDeals.filter((d) => d.stage === 'lost').length;
      const prevLostDeals = prevDeals.filter((d) => d.stage === 'lost').length;

      const curConvRate = curLeads.length > 0 ? Math.round((curConverted / curLeads.length) * 1000) / 10 : 0;
      const prevConvRate = prevLeads.length > 0 ? Math.round((prevConverted / prevLeads.length) * 1000) / 10 : 0;

      const isPaid = (inv: (typeof allInvoices)[number]) => inv.paymentStatus === 'paid';
      const isPending = (inv: (typeof allInvoices)[number]) =>
        ['sent', 'pending_verification', 'overdue'].includes(inv.paymentStatus);
      const revDate = (inv: (typeof allInvoices)[number]) => inv.paidAt || inv.issueDate || inv.createdAt;

      const curRevenue = allInvoices
        .filter((inv) => isPaid(inv) && inCur(revDate(inv)))
        .reduce((s, inv) => s + Number(inv.total || 0), 0);
      const prevRevenue = allInvoices
        .filter((inv) => isPaid(inv) && inPrev(revDate(inv)))
        .reduce((s, inv) => s + Number(inv.total || 0), 0);

      const curPendingPayments = allInvoices
        .filter((inv) => isPending(inv))
        .reduce((s, inv) => s + Number(inv.total || 0), 0);
      const prevPendingPayments = allInvoices
        .filter((inv) => isPending(inv) && inv.createdAt <= range.prevEnd)
        .reduce((s, inv) => s + Number(inv.total || 0), 0);

      const activeProjectsNow = allProjects.filter((p) => ['planning', 'in_progress', 'review'].includes(p.status)).length;
      const activeProjectsPrev = allProjects.filter(
        (p) => ['planning', 'in_progress', 'review'].includes(p.status) && p.createdAt <= range.prevEnd
      ).length;
      const curCompletedProjects = allProjects.filter((p) => p.status === 'completed' && inCur(p.updatedAt)).length;
      const prevCompletedProjects = allProjects.filter((p) => p.status === 'completed' && inPrev(p.updatedAt)).length;

      const pendingTasksNow = allTasks.filter((t) => t.status !== 'completed' && t.status !== 'cancelled').length;
      const pendingTasksPrev = allTasks.filter(
        (t) => t.status !== 'completed' && t.status !== 'cancelled' && t.createdAt <= range.prevEnd
      ).length;

      const now = new Date();
      const upcomingMeetingsNow = allMeetings.filter((m) => m.status === 'scheduled' && m.scheduledAt >= now).length;
      const meetingsInPrev = allMeetings.filter((m) => m.status === 'scheduled' && inPrev(m.scheduledAt)).length;

      // Time series
      const leadsOverTime = buildTimeSeries(allLeads, (l) => l.createdAt, () => 1, range);
      const leadGrowth = buildCumulativeSeries(leadsOverTime);
      const revenueOverTime = buildTimeSeries(
        allInvoices.filter(isPaid),
        revDate,
        (inv) => Number(inv.total || 0),
        range
      );
      const revenueGrowth = buildCumulativeSeries(revenueOverTime);
      const clientGrowthSeries = buildTimeSeries(allClients, (c) => c.createdAt, () => 1, range);
      const cumulativeClientGrowth = buildCumulativeSeries(clientGrowthSeries);
      const dealsWonOverTime = buildTimeSeries(
        allDeals.filter((d) => d.stage === 'won'),
        (d) => d.updatedAt || d.createdAt,
        () => 1,
        range
      );
      const dealsCreatedOverTime = buildTimeSeries(allDeals, (d) => d.createdAt, () => 1, range);
      const projectsCompletedOverTime = buildTimeSeries(
        allProjects.filter((p) => p.status === 'completed'),
        (p) => p.updatedAt || p.createdAt,
        () => 1,
        range
      );
      const tasksCompletedOverTime = buildTimeSeries(
        allTasks.filter((t) => t.status === 'completed'),
        (t) => t.completedAt || t.updatedAt,
        () => 1,
        range
      );
      const activityTimestamps = [
        ...allLogs.map((a) => a.createdAt),
        ...allLeads.map((l) => l.createdAt),
        ...allTasks.map((t) => t.createdAt),
        ...allDeals.map((d) => d.createdAt),
      ];
      const activityOverTime = buildTimeSeries(
        activityTimestamps.map((at) => ({ at })),
        (x) => x.at,
        () => 1,
        range
      );

      // Distributions (scoped to selected range where time-bound, else full active records for status snapshots)
      const leadsForDist = curLeads.length > 0 ? curLeads : allLeads;
      const dealsForDist = curDeals.length > 0 ? curDeals : allDeals;
      const leadsBySource = buildDistribution(leadsForDist, (l) => (l.source || 'manual').replace(/_/g, ' '));
      const leadsByStatus = LEAD_STAGES.map((stage) => ({
        label: stage.replace(/_/g, ' '),
        key: stage,
        count: leadsForDist.filter((l) => l.status === stage).length,
        value: leadsForDist.filter((l) => l.status === stage).length,
      }));
      const dealsByStage = DEAL_STAGES.map((stage) => {
        const subset = dealsForDist.filter((d) => d.stage === stage);
        return {
          label: stage.replace(/_/g, ' '),
          key: stage,
          count: subset.length,
          value: Math.round(subset.reduce((s, d) => s + Number(d.estimatedValue || 0), 0) * 100) / 100,
        };
      });
      const projectsByStatus = PROJECT_STATUSES.map((st) => ({
        label: st.replace(/_/g, ' '),
        key: st,
        count: allProjects.filter((p) => p.status === st).length,
        value: allProjects.filter((p) => p.status === st).length,
      }));
      const clientCategories = buildDistribution(allClients, (c) => c.industry || 'General');
      const revenueByService = buildDistribution(
        allDeals.filter((d) => d.stage === 'won'),
        (d) => d.serviceType || 'Consulting',
        (d) => Number(d.estimatedValue || 0)
      );
      const performanceByService = buildDistribution(
        allLeads,
        (l) => l.requiredService || 'General Inquiry',
        () => 1
      );

      // Monthly revenue (last 6 months or year)
      const monthlyRevenueMap = new Map<string, { paid: number; pending: number }>();
      const monthCursor = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 5, 1));
      for (let i = 0; i < 6; i++) {
        const mk = `${monthCursor.getUTCFullYear()}-${String(monthCursor.getUTCMonth() + 1).padStart(2, '0')}`;
        monthlyRevenueMap.set(mk, { paid: 0, pending: 0 });
        monthCursor.setUTCMonth(monthCursor.getUTCMonth() + 1, 1);
      }
      for (const inv of allInvoices) {
        const dt = new Date(revDate(inv));
        const mk = `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}`;
        const slot = monthlyRevenueMap.get(mk);
        if (!slot) continue;
        if (isPaid(inv)) slot.paid += Number(inv.total || 0);
        else if (isPending(inv)) slot.pending += Number(inv.total || 0);
      }
      const revenueByMonth = Array.from(monthlyRevenueMap.entries()).map(([key, vals]) => {
        const [y, m] = key.split('-').map(Number);
        const label = new Date(Date.UTC(y, (m || 1) - 1, 1)).toLocaleDateString('en-US', {
          month: 'short',
          timeZone: 'UTC',
        });
        return {
          key,
          label,
          paid: Math.round(vals.paid * 100) / 100,
          pending: Math.round(vals.pending * 100) / 100,
        };
      });

      const tasksBreakdown = {
        completed: allTasks.filter((t) => t.status === 'completed').length,
        inProgress: allTasks.filter((t) => t.status === 'in_progress').length,
        todo: allTasks.filter((t) => t.status === 'todo').length,
        cancelled: allTasks.filter((t) => t.status === 'cancelled').length,
      };

      const funnel = [
        { stage: 'Total Leads', count: allLeads.length },
        {
          stage: 'Contacted',
          count: allLeads.filter((l) =>
            ['contacted', 'qualified', 'discovery', 'proposal_sent', 'negotiation', 'won'].includes(l.status)
          ).length,
        },
        {
          stage: 'Qualified',
          count: allLeads.filter((l) =>
            ['qualified', 'discovery', 'proposal_sent', 'negotiation', 'won'].includes(l.status)
          ).length,
        },
        {
          stage: 'Proposal Sent',
          count: allLeads.filter((l) => ['proposal_sent', 'negotiation', 'won'].includes(l.status)).length,
        },
        {
          stage: 'Won / Converted',
          count: allLeads.filter((l) => l.status === 'won' || Boolean(l.convertedClientId)).length,
        },
      ];

      const heatmap = buildActivityHeatmap(activityTimestamps, now, 91);
      const calendarActivity = buildActivityHeatmap(activityTimestamps, now, 35);

      const totalWebhookSuccess = allWebhookEvents.filter((w) => w.status === 'success').length;
      const totalWebhookFailed = allWebhookEvents.filter((w) => w.status === 'failed').length;
      const totalProjectsDonePct =
        allProjects.length > 0
          ? Math.round(
              allProjects.reduce((sum, p) => sum + Number(p.progressPercent || 0), 0) / allProjects.length
            )
          : 0;

      res.json({
        range: {
          preset: range.preset,
          label: range.label,
          from: range.start.toISOString(),
          to: range.end.toISOString(),
          bucketUnit: range.bucketUnit,
          days: range.days,
        },
        hasAnyData:
          allLeads.length +
            allClients.length +
            allDeals.length +
            allProjects.length +
            allTasks.length +
            allInvoices.length >
          0,
        kpis: {
          totalLeads: computeDelta(allLeads.length, allLeads.filter((l) => l.createdAt <= range.prevEnd).length, buildSparkline(leadsOverTime)),
          newLeads: computeDelta(curNewLeads, prevNewLeads, buildSparkline(leadsOverTime)),
          qualifiedLeads: computeDelta(curQualified, prevQualified, buildSparkline(leadsOverTime)),
          convertedLeads: computeDelta(curConverted, prevConverted, buildSparkline(dealsWonOverTime)),
          totalClients: computeDelta(allClients.length, allClients.filter((c) => c.createdAt <= range.prevEnd).length, buildSparkline(clientGrowthSeries)),
          activeClients: computeDelta(activeClientsNow, activeClientsPrev, buildSparkline(cumulativeClientGrowth)),
          totalDeals: computeDelta(curDeals.length, prevDeals.length, buildSparkline(dealsCreatedOverTime)),
          wonDeals: computeDelta(curWonDeals, prevWonDeals, buildSparkline(dealsWonOverTime)),
          lostDeals: computeDelta(curLostDeals, prevLostDeals, buildSparkline(dealsCreatedOverTime)),
          conversionRate: computeDelta(curConvRate, prevConvRate, buildSparkline(dealsWonOverTime)),
          totalRevenue: computeDelta(Math.round(curRevenue * 100) / 100, Math.round(prevRevenue * 100) / 100, buildSparkline(revenueOverTime)),
          pendingPayments: computeDelta(Math.round(curPendingPayments * 100) / 100, Math.round(prevPendingPayments * 100) / 100, buildSparkline(revenueOverTime)),
          activeProjects: computeDelta(activeProjectsNow, activeProjectsPrev, buildSparkline(projectsCompletedOverTime)),
          completedProjects: computeDelta(curCompletedProjects, prevCompletedProjects, buildSparkline(projectsCompletedOverTime)),
          pendingTasks: computeDelta(pendingTasksNow, pendingTasksPrev, buildSparkline(tasksCompletedOverTime)),
          upcomingMeetings: computeDelta(upcomingMeetingsNow, meetingsInPrev, buildSparkline(activityOverTime)),
        },
        totals: {
          leadsInRange: curLeads.length,
          clientsInRange: curClients.length,
          totalPipelineValue: Math.round(
            allDeals.filter((d) => d.stage !== 'lost').reduce((s, d) => s + Number(d.estimatedValue || 0), 0) * 100
          ) / 100,
          avgProjectProgress: totalProjectsDonePct,
          webhookSuccess: totalWebhookSuccess,
          webhookFailed: totalWebhookFailed,
        },
        charts: {
          leadsOverTime,
          leadGrowth,
          revenueOverTime,
          revenueGrowth,
          clientGrowth: clientGrowthSeries,
          cumulativeClientGrowth,
          dealsWonOverTime,
          dealsCreatedOverTime,
          projectsCompletedOverTime,
          activityOverTime,
          leadsBySource,
          leadsByStatus,
          dealsByStage,
          projectsByStatus,
          clientCategories,
          revenueByService,
          performanceByService,
          revenueByMonth,
          tasksBreakdown,
          funnel,
          heatmap,
          calendarActivity,
        },
        currency: 'INR',
      });
    } catch (err) {
      dbErr(res, err, 'Failed to compute analytics');
    }
  });

  // ===========================================================================
  // 1C. REPORTS & EXPORT CENTER (Real DB reports + CSV formula-safe export)
  // ===========================================================================
  router.get('/reports/:type', requireAdmin, async (req, res) => {
    const reportType = String(req.params.type || '').toLowerCase();
    const format = req.query.format === 'csv' ? 'csv' : 'json';
    const preset = typeof req.query.preset === 'string' ? req.query.preset : '90d';
    const from = typeof req.query.from === 'string' ? req.query.from : null;
    const to = typeof req.query.to === 'string' ? req.query.to : null;
    const range = resolveDateRange(preset, from, to);

    const inRange = (d: Date | string | null | undefined) =>
      preset === 'all' ? true : isInRange(d, range.start, range.end);

    try {
      let title = 'Report';
      let columns: Array<{ key: string; label: string }> = [];
      let rows: Array<Record<string, unknown>> = [];
      let summary: Array<{ label: string; value: string | number }> = [];

      if (reportType === 'leads') {
        title = 'Leads Report';
        const data = (await db.select().from(leads).where(isNull(leads.deletedAt)).orderBy(desc(leads.createdAt))).filter((r) => inRange(r.createdAt));
        columns = [
          { key: 'leadCode', label: 'Lead ID' },
          { key: 'fullName', label: 'Name' },
          { key: 'email', label: 'Email' },
          { key: 'companyName', label: 'Company' },
          { key: 'requiredService', label: 'Service' },
          { key: 'source', label: 'Source' },
          { key: 'priority', label: 'Priority' },
          { key: 'status', label: 'Stage' },
          { key: 'createdAt', label: 'Created' },
        ];
        rows = data as unknown as Array<Record<string, unknown>>;
        summary = [
          { label: 'Total Leads', value: data.length },
          { label: 'Qualified+', value: data.filter((l) => ['qualified', 'discovery', 'proposal_sent', 'negotiation', 'won'].includes(l.status)).length },
          { label: 'Won', value: data.filter((l) => l.status === 'won').length },
        ];
      } else if (reportType === 'sales') {
        title = 'Sales & Deals Report';
        const data = (await db.select().from(deals).where(isNull(deals.deletedAt)).orderBy(desc(deals.createdAt))).filter((r) => inRange(r.createdAt));
        columns = [
          { key: 'title', label: 'Deal' },
          { key: 'serviceType', label: 'Service' },
          { key: 'stage', label: 'Stage' },
          { key: 'currency', label: 'Currency' },
          { key: 'estimatedValue', label: 'Value' },
          { key: 'probability', label: 'Probability %' },
          { key: 'expectedCloseDate', label: 'Expected Close' },
        ];
        rows = data as unknown as Array<Record<string, unknown>>;
        const totalVal = data.reduce((s, d) => s + Number(d.estimatedValue || 0), 0);
        summary = [
          { label: 'Deals', value: data.length },
          { label: 'Won', value: data.filter((d) => d.stage === 'won').length },
          { label: 'Pipeline Value', value: Math.round(totalVal * 100) / 100 },
        ];
      } else if (reportType === 'revenue') {
        title = 'Revenue Report';
        const data = (await db.select().from(invoices).where(isNull(invoices.deletedAt)).orderBy(desc(invoices.issueDate))).filter((r) => inRange(r.paidAt || r.issueDate));
        columns = [
          { key: 'invoiceNumber', label: 'Invoice #' },
          { key: 'paymentStatus', label: 'Status' },
          { key: 'currency', label: 'Currency' },
          { key: 'subtotal', label: 'Subtotal' },
          { key: 'taxAmount', label: 'Tax' },
          { key: 'total', label: 'Total' },
          { key: 'paidAt', label: 'Paid Date' },
        ];
        rows = data as unknown as Array<Record<string, unknown>>;
        const paid = data.filter((i) => i.paymentStatus === 'paid').reduce((s, i) => s + Number(i.total || 0), 0);
        const pending = data.filter((i) => ['sent', 'pending_verification', 'overdue'].includes(i.paymentStatus)).reduce((s, i) => s + Number(i.total || 0), 0);
        summary = [
          { label: 'Invoices', value: data.length },
          { label: 'Collected', value: Math.round(paid * 100) / 100 },
          { label: 'Pending', value: Math.round(pending * 100) / 100 },
        ];
      } else if (reportType === 'clients') {
        title = 'Clients Report';
        const data = (await db.select().from(clients).where(isNull(clients.deletedAt)).orderBy(desc(clients.createdAt))).filter((r) => inRange(r.createdAt));
        columns = [
          { key: 'clientCode', label: 'Client ID' },
          { key: 'fullName', label: 'Name' },
          { key: 'companyName', label: 'Company' },
          { key: 'email', label: 'Email' },
          { key: 'industry', label: 'Industry' },
          { key: 'status', label: 'Status' },
          { key: 'createdAt', label: 'Created' },
        ];
        rows = data as unknown as Array<Record<string, unknown>>;
        summary = [
          { label: 'Total Clients', value: data.length },
          { label: 'Active', value: data.filter((c) => c.status === 'active').length },
        ];
      } else if (reportType === 'projects') {
        title = 'Projects Report';
        const data = (await db.select().from(projects).where(isNull(projects.deletedAt)).orderBy(desc(projects.createdAt))).filter((r) => inRange(r.createdAt));
        columns = [
          { key: 'title', label: 'Project' },
          { key: 'category', label: 'Category' },
          { key: 'status', label: 'Status' },
          { key: 'priority', label: 'Priority' },
          { key: 'progressPercent', label: 'Progress %' },
          { key: 'budget', label: 'Budget' },
          { key: 'deadline', label: 'Deadline' },
        ];
        rows = data as unknown as Array<Record<string, unknown>>;
        summary = [
          { label: 'Projects', value: data.length },
          { label: 'Active', value: data.filter((p) => ['planning', 'in_progress', 'review'].includes(p.status)).length },
          { label: 'Completed', value: data.filter((p) => p.status === 'completed').length },
        ];
      } else if (reportType === 'tasks') {
        title = 'Tasks Report';
        const data = (await db.select().from(tasks).where(isNull(tasks.deletedAt)).orderBy(desc(tasks.createdAt))).filter((r) => inRange(r.createdAt));
        columns = [
          { key: 'title', label: 'Task' },
          { key: 'status', label: 'Status' },
          { key: 'priority', label: 'Priority' },
          { key: 'dueDate', label: 'Due Date' },
          { key: 'completedAt', label: 'Completed At' },
        ];
        rows = data as unknown as Array<Record<string, unknown>>;
        summary = [
          { label: 'Tasks', value: data.length },
          { label: 'Completed', value: data.filter((t) => t.status === 'completed').length },
          { label: 'Open', value: data.filter((t) => t.status !== 'completed' && t.status !== 'cancelled').length },
        ];
      } else if (reportType === 'invoices') {
        title = 'Invoices & Billing Report';
        const data = (await db.select().from(invoices).where(isNull(invoices.deletedAt)).orderBy(desc(invoices.issueDate))).filter((r) => inRange(r.issueDate));
        columns = [
          { key: 'invoiceNumber', label: 'Invoice #' },
          { key: 'paymentStatus', label: 'Payment Status' },
          { key: 'paymentMethod', label: 'Method' },
          { key: 'currency', label: 'Currency' },
          { key: 'total', label: 'Total' },
          { key: 'issueDate', label: 'Issued' },
          { key: 'dueDate', label: 'Due' },
        ];
        rows = data as unknown as Array<Record<string, unknown>>;
        summary = [
          { label: 'Total Invoices', value: data.length },
          { label: 'Paid', value: data.filter((i) => i.paymentStatus === 'paid').length },
          { label: 'Overdue', value: data.filter((i) => i.paymentStatus === 'overdue').length },
        ];
      } else if (reportType === 'automation') {
        title = 'Automation & Webhooks Report';
        const data = (await db.select().from(webhookEvents).orderBy(desc(webhookEvents.createdAt)).limit(500)).filter((r) => inRange(r.createdAt));
        columns = [
          { key: 'eventType', label: 'Event' },
          { key: 'direction', label: 'Direction' },
          { key: 'httpMethod', label: 'Method' },
          { key: 'status', label: 'Status' },
          { key: 'statusCode', label: 'HTTP Code' },
          { key: 'durationMs', label: 'Duration (ms)' },
          { key: 'createdAt', label: 'Timestamp' },
        ];
        rows = data as unknown as Array<Record<string, unknown>>;
        summary = [
          { label: 'Events', value: data.length },
          { label: 'Success', value: data.filter((w) => w.status === 'success').length },
          { label: 'Failed', value: data.filter((w) => w.status === 'failed').length },
        ];
      } else {
        res.status(400).json({ error: 'Unknown report type.' });
        return;
      }

      if (format === 'csv') {
        const csv = rowsToCsv(columns, rows);
        res.setHeader('Content-Type', 'text/csv; charset=utf-8');
        res.setHeader(
          'Content-Disposition',
          `attachment; filename="crm-${reportType}-report-${new Date().toISOString().slice(0, 10)}.csv"`
        );
        res.send(csv);
        return;
      }

      res.json({
        type: reportType,
        title,
        range: { preset: range.preset, label: preset === 'all' ? 'All time' : range.label, from: range.start.toISOString(), to: range.end.toISOString() },
        summary,
        columns,
        rows,
        generatedAt: new Date().toISOString(),
      });
    } catch (err) {
      dbErr(res, err, 'Failed to generate report');
    }
  });

  // ===========================================================================
  // 2. GLOBAL SEARCH (10 entities, category filter, pagination, match totals)
  // ===========================================================================
  router.get('/search', requireAdmin, async (req, res) => {
    const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    const limit = Math.max(1, Math.min(25, Number(req.query.limit) || 6));
    const offset = Math.max(0, Number(req.query.offset) || 0);
    const requestedTypesRaw = typeof req.query.types === 'string' ? req.query.types.trim() : '';
    const requestedTypes = requestedTypesRaw
      ? new Set(requestedTypesRaw.split(',').map((s) => s.trim().toLowerCase()).filter(Boolean))
      : null;
    const want = (type: string) => !requestedTypes || requestedTypes.has(type);

    const empty = {
      leads: [],
      clients: [],
      contacts: [],
      deals: [],
      projects: [],
      tasks: [],
      meetings: [],
      invoices: [],
      proposals: [],
      communications: [],
      totals: {
        leads: 0,
        clients: 0,
        contacts: 0,
        deals: 0,
        projects: 0,
        tasks: 0,
        meetings: 0,
        invoices: 0,
        proposals: 0,
        communications: 0,
      },
    };
    if (q.length < 2) {
      res.json(empty);
      return;
    }
    const pattern = `%${q}%`;
    try {
      const [
        lRows,
        cRows,
        ctRows,
        dRows,
        pRows,
        tRows,
        mRows,
        iRows,
        prRows,
        cmRows,
      ] = await Promise.all([
        want('leads')
          ? db
              .select({ id: leads.id, code: leads.leadCode, title: leads.fullName, subtitle: leads.email, phone: leads.phone, status: leads.status })
              .from(leads)
              .where(
                and(
                  isNull(leads.deletedAt),
                  or(
                    ilike(leads.fullName, pattern),
                    ilike(leads.email, pattern),
                    ilike(leads.phone, pattern),
                    ilike(leads.companyName, pattern),
                    ilike(leads.leadCode, pattern)
                  )
                )
              )
              .limit(limit)
              .offset(offset)
          : Promise.resolve([]),
        want('clients')
          ? db
              .select({ id: clients.id, code: clients.clientCode, title: clients.fullName, subtitle: clients.companyName, phone: clients.phone, status: clients.status })
              .from(clients)
              .where(
                and(
                  isNull(clients.deletedAt),
                  or(
                    ilike(clients.fullName, pattern),
                    ilike(clients.email, pattern),
                    ilike(clients.phone, pattern),
                    ilike(clients.companyName, pattern),
                    ilike(clients.clientCode, pattern)
                  )
                )
              )
              .limit(limit)
              .offset(offset)
          : Promise.resolve([]),
        want('contacts')
          ? db
              .select({ id: contacts.id, title: contacts.fullName, subtitle: contacts.email, phone: contacts.phone, status: contacts.roleTitle })
              .from(contacts)
              .where(
                and(
                  isNull(contacts.deletedAt),
                  or(
                    ilike(contacts.fullName, pattern),
                    ilike(contacts.email, pattern),
                    ilike(contacts.phone, pattern),
                    ilike(contacts.companyName, pattern)
                  )
                )
              )
              .limit(limit)
              .offset(offset)
          : Promise.resolve([]),
        want('deals')
          ? db
              .select({ id: deals.id, title: deals.title, subtitle: deals.serviceType, status: deals.stage, value: deals.estimatedValue })
              .from(deals)
              .where(and(isNull(deals.deletedAt), or(ilike(deals.title, pattern), ilike(deals.serviceType, pattern))))
              .limit(limit)
              .offset(offset)
          : Promise.resolve([]),
        want('projects')
          ? db
              .select({ id: projects.id, title: projects.title, subtitle: projects.category, status: projects.status })
              .from(projects)
              .where(and(isNull(projects.deletedAt), or(ilike(projects.title, pattern), ilike(projects.description, pattern), ilike(projects.category, pattern))))
              .limit(limit)
              .offset(offset)
          : Promise.resolve([]),
        want('tasks')
          ? db
              .select({ id: tasks.id, title: tasks.title, subtitle: tasks.priority, status: tasks.status })
              .from(tasks)
              .where(and(isNull(tasks.deletedAt), or(ilike(tasks.title, pattern), ilike(tasks.description, pattern))))
              .limit(limit)
              .offset(offset)
          : Promise.resolve([]),
        want('meetings')
          ? db
              .select({ id: meetings.id, title: meetings.title, subtitle: meetings.location, status: meetings.status })
              .from(meetings)
              .where(or(ilike(meetings.title, pattern), ilike(meetings.notes, pattern), ilike(meetings.location, pattern)))
              .limit(limit)
              .offset(offset)
          : Promise.resolve([]),
        want('invoices')
          ? db
              .select({ id: invoices.id, code: invoices.invoiceNumber, title: invoices.invoiceNumber, subtitle: invoices.paymentMethod, status: invoices.paymentStatus, value: invoices.total })
              .from(invoices)
              .where(and(isNull(invoices.deletedAt), or(ilike(invoices.invoiceNumber, pattern), ilike(invoices.paymentReference, pattern), ilike(invoices.notes, pattern))))
              .limit(limit)
              .offset(offset)
          : Promise.resolve([]),
        want('proposals')
          ? db
              .select({ id: proposals.id, code: proposals.proposalNumber, title: proposals.title, subtitle: proposals.proposalNumber, status: proposals.status, value: proposals.totalAmount })
              .from(proposals)
              .where(and(isNull(proposals.deletedAt), or(ilike(proposals.title, pattern), ilike(proposals.proposalNumber, pattern), ilike(proposals.scope, pattern))))
              .limit(limit)
              .offset(offset)
          : Promise.resolve([]),
        want('communications')
          ? db
              .select({ id: communications.id, title: communications.subject, subtitle: communications.recipientAddress, status: communications.status })
              .from(communications)
              .where(or(ilike(communications.subject, pattern), ilike(communications.recipientName, pattern), ilike(communications.recipientAddress, pattern), ilike(communications.body, pattern)))
              .limit(limit)
              .offset(offset)
          : Promise.resolve([]),
      ]);

      res.json({
        leads: lRows,
        clients: cRows,
        contacts: ctRows,
        deals: dRows,
        projects: pRows,
        tasks: tRows,
        meetings: mRows,
        invoices: iRows,
        proposals: prRows,
        communications: cmRows,
        totals: {
          leads: lRows.length,
          clients: cRows.length,
          contacts: ctRows.length,
          deals: dRows.length,
          projects: pRows.length,
          tasks: tRows.length,
          meetings: mRows.length,
          invoices: iRows.length,
          proposals: prRows.length,
          communications: cmRows.length,
        },
      });
    } catch (err) {
      dbErr(res, err, 'Global search failed');
    }
  });

  // ===========================================================================
  // 3. LEADS CRM (PRIORITY #1 — CRUD, Kanban, Bulk, CSV, Merge, Convert, AI)
  // ===========================================================================
  const leadSchema = z.object({
    fullName: z.string().min(2).max(120),
    email: z.string().email().max(160),
    phone: z.string().max(40).optional().default(''),
    companyName: z.string().max(120).optional().default(''),
    website: z.string().max(240).optional().default(''),
    industry: z.string().max(80).optional().default(''),
    requiredService: z.string().max(120).optional().default(''),
    budgetRange: z.string().max(80).optional().default(''),
    projectDescription: z.string().max(4000).optional().default(''),
    source: z.string().max(60).optional().default('manual'),
    priority: z.enum(PRIORITIES).optional().default('medium'),
    status: z.enum(LEAD_STAGES).optional().default('new'),
    tags: z.array(z.string().max(40)).max(20).optional().default([]),
    notes: z.string().max(4000).optional().default(''),
    lastContactedAt: optionalDate,
    nextFollowUpAt: optionalDate,
  });

  router.get('/leads', requireAdmin, async (req, res) => {
    try {
      const statusFilter = typeof req.query.status === 'string' ? req.query.status.trim() : '';
      const priorityFilter = typeof req.query.priority === 'string' ? req.query.priority.trim() : '';
      const sourceFilter = typeof req.query.source === 'string' ? req.query.source.trim() : '';
      const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';

      const conds = [isNull(leads.deletedAt)];
      if (statusFilter && statusFilter !== 'all') conds.push(eq(leads.status, statusFilter));
      if (priorityFilter && priorityFilter !== 'all') conds.push(eq(leads.priority, priorityFilter));
      if (sourceFilter && sourceFilter !== 'all') conds.push(eq(leads.source, sourceFilter));
      if (q) {
        const p = `%${q}%`;
        conds.push(
          or(
            ilike(leads.fullName, p),
            ilike(leads.email, p),
            ilike(leads.companyName, p),
            ilike(leads.requiredService, p),
            ilike(leads.leadCode, p)
          )!
        );
      }

      const rows = await db
        .select()
        .from(leads)
        .where(and(...conds))
        .orderBy(desc(leads.createdAt));

      res.json({ leads: rows });
    } catch (err) {
      dbErr(res, err, 'Failed to fetch leads');
    }
  });

  router.get('/leads/export', requireAdmin, async (_req, res) => {
    try {
      const rows = await db
        .select()
        .from(leads)
        .where(isNull(leads.deletedAt))
        .orderBy(desc(leads.createdAt));
      const csv = leadsToCsv(rows as unknown as Array<Record<string, unknown>>);
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="leads-${new Date().toISOString().slice(0, 10)}.csv"`);
      res.send(csv);
    } catch (err) {
      dbErr(res, err, 'Failed to export leads CSV');
    }
  });

  router.post('/leads/import', requireAdmin, async (req: AuthContextRequest, res) => {
    const csvText = typeof req.body?.csvText === 'string' ? req.body.csvText : '';
    if (!csvText.trim()) {
      res.status(400).json({ error: 'CSV content is required.' });
      return;
    }
    const parsed = parseLeadsCsv(csvText);
    if (parsed.rows.length === 0) {
      res.status(400).json({ error: parsed.errors[0] || 'No valid rows found in CSV.', errors: parsed.errors });
      return;
    }
    try {
      const inserted = [];
      for (const row of parsed.rows) {
        const [created] = await db
          .insert(leads)
          .values({
            leadCode: generateEntityCode('LD'),
            fullName: row.fullName,
            email: row.email,
            phone: row.phone || '',
            companyName: row.companyName || '',
            website: row.website || '',
            industry: row.industry || '',
            requiredService: row.requiredService || '',
            budgetRange: row.budgetRange || '',
            projectDescription: row.projectDescription || '',
            source: row.source || 'csv_import',
            priority: row.priority || 'medium',
            status: row.status || 'new',
            tags: row.tags || [],
            notes: row.notes || '',
          })
          .returning();
        if (created) inserted.push(created);
      }
      await logCrmActivity({
        actor: actorName(req),
        action: 'LEADS_IMPORTED',
        module: 'leads',
        detail: `Imported ${inserted.length} lead(s) via CSV.`,
        ipAddress: getIp(req),
      });
      res.status(201).json({ importedCount: inserted.length, errors: parsed.errors, leads: inserted });
    } catch (err) {
      dbErr(res, err, 'CSV import failed');
    }
  });

  router.post('/leads/bulk-update', requireAdmin, async (req: AuthContextRequest, res) => {
    const schema = z.object({
      ids: z.array(z.string().uuid()).min(1).max(200),
      status: z.enum(LEAD_STAGES).optional(),
      priority: z.enum(PRIORITIES).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid bulk update payload.' });
      return;
    }
    try {
      let updatedCount = 0;
      for (const id of parsed.data.ids) {
        const patch: Record<string, unknown> = { updatedAt: new Date() };
        if (parsed.data.status) patch.status = parsed.data.status;
        if (parsed.data.priority) patch.priority = parsed.data.priority;
        const rows = await db
          .update(leads)
          .set(patch)
          .where(and(eq(leads.id, id), isNull(leads.deletedAt)))
          .returning({ id: leads.id });
        if (rows[0]) updatedCount++;
      }
      await logCrmActivity({
        actor: actorName(req),
        action: 'LEADS_BULK_UPDATED',
        module: 'leads',
        detail: `Updated ${updatedCount} lead(s).`,
        ipAddress: getIp(req),
      });
      res.json({ ok: true, updatedCount });
    } catch (err) {
      dbErr(res, err, 'Bulk update failed');
    }
  });

  router.get('/leads/:id', requireAdmin, async (req, res) => {
    if (!isValidUuid(req.params.id)) {
      res.status(400).json({ error: 'Invalid lead ID.' });
      return;
    }
    try {
      const [lead] = await db
        .select()
        .from(leads)
        .where(and(eq(leads.id, req.params.id), isNull(leads.deletedAt)))
        .limit(1);
      if (!lead) {
        res.status(404).json({ error: 'Lead not found.' });
        return;
      }
      const [notes, relatedDeals, relatedTasks, relatedMeetings, relatedComms] = await Promise.all([
        db.select().from(leadNotes).where(eq(leadNotes.leadId, lead.id)).orderBy(desc(leadNotes.createdAt)),
        db.select().from(deals).where(and(eq(deals.leadId, lead.id), isNull(deals.deletedAt))),
        db.select().from(tasks).where(and(eq(tasks.leadId, lead.id), isNull(tasks.deletedAt))),
        db.select().from(meetings).where(eq(meetings.leadId, lead.id)),
        db.select().from(communications).where(eq(communications.leadId, lead.id)).orderBy(desc(communications.createdAt)),
      ]);
      res.json({ lead, history: notes, deals: relatedDeals, tasks: relatedTasks, meetings: relatedMeetings, communications: relatedComms });
    } catch (err) {
      dbErr(res, err, 'Failed to fetch lead detail');
    }
  });

  router.post('/leads', requireAdmin, async (req: AuthContextRequest, res) => {
    const parsed = leadSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid lead data.' });
      return;
    }
    try {
      const baselineQual = scoreLeadIntake({
        fullName: parsed.data.fullName,
        email: parsed.data.email,
        phone: parsed.data.phone,
        companyName: parsed.data.companyName,
        budgetRange: parsed.data.budgetRange,
        requiredService: parsed.data.requiredService,
        projectDescription: parsed.data.projectDescription,
      });
      const [created] = await db
        .insert(leads)
        .values({
          leadCode: generateEntityCode('LD'),
          ...parsed.data,
          aiQualification: baselineQual,
        })
        .returning();
      await db.insert(leadNotes).values({
        leadId: created.id,
        author: actorName(req),
        kind: 'note',
        body: `Lead created manually (${created.source}). Baseline temperature: ${baselineQual.temperature.toUpperCase()} (${baselineQual.impactScore}/100).`,
      });
      await logCrmActivity({
        actor: actorName(req),
        action: 'LEAD_CREATED',
        module: 'leads',
        targetType: 'lead',
        targetId: created.id,
        detail: `Created lead ${created.fullName} (${created.leadCode}).`,
        ipAddress: getIp(req),
      });
      void dispatchTriggerWebhooks('lead.created', { event: 'lead.created', lead: created });
      res.status(201).json({ lead: created });
    } catch (err) {
      dbErr(res, err, 'Failed to create lead');
    }
  });

  router.patch('/leads/:id', requireAdmin, async (req: AuthContextRequest, res) => {
    if (!isValidUuid(req.params.id)) {
      res.status(400).json({ error: 'Invalid lead ID.' });
      return;
    }
    const parsed = leadSchema.partial().extend({
      aiQualification: z
        .object({
          summary: z.string().optional(),
          category: z.string().optional(),
          requestedServices: z.array(z.string()).optional(),
          estimatedPriority: z.string().optional(),
          suggestedNextAction: z.string().optional(),
          impactScore: z.number().optional(),
          temperature: z.enum(['hot', 'warm', 'cold']).optional(),
          scoringSource: z.enum(['gemini_ai', 'rule_based']).optional(),
          reasoning: z.string().optional(),
          ready: z.boolean().optional(),
          evaluatedAt: z.string().optional(),
          reviewedByOwner: z.boolean().optional(),
        })
        .nullable()
        .optional(),
    }).safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid update payload.' });
      return;
    }
    try {
      const [prev] = await db.select().from(leads).where(eq(leads.id, req.params.id)).limit(1);
      if (!prev || prev.deletedAt) {
        res.status(404).json({ error: 'Lead not found.' });
        return;
      }
      const [updated] = await db
        .update(leads)
        .set({ ...parsed.data, updatedAt: new Date() })
        .where(eq(leads.id, req.params.id))
        .returning();

      if (parsed.data.status && parsed.data.status !== prev.status) {
        await db.insert(leadNotes).values({
          leadId: updated.id,
          author: actorName(req),
          kind: 'status_change',
          body: `Stage moved from "${prev.status}" to "${parsed.data.status}".`,
        });
        if (parsed.data.status === 'qualified') {
          void dispatchTriggerWebhooks('lead.qualified', { event: 'lead.qualified', lead: updated });
        }
      }
      await logCrmActivity({
        actor: actorName(req),
        action: 'LEAD_UPDATED',
        module: 'leads',
        targetType: 'lead',
        targetId: updated.id,
        detail: `Updated lead ${updated.fullName}.`,
        ipAddress: getIp(req),
      });
      res.json({ lead: updated });
    } catch (err) {
      dbErr(res, err, 'Failed to update lead');
    }
  });

  router.post('/leads/:id/notes', requireAdmin, async (req: AuthContextRequest, res) => {
    if (!isValidUuid(req.params.id)) {
      res.status(400).json({ error: 'Invalid lead ID.' });
      return;
    }
    const body = typeof req.body?.body === 'string' ? req.body.body.trim() : '';
    const kind = typeof req.body?.kind === 'string' ? req.body.kind : 'note';
    if (!body) {
      res.status(400).json({ error: 'Note text is required.' });
      return;
    }
    try {
      const [note] = await db
        .insert(leadNotes)
        .values({
          leadId: req.params.id,
          author: actorName(req),
          kind: ['note', 'call', 'email', 'status_change'].includes(kind) ? kind : 'note',
          body: body.slice(0, 3000),
        })
        .returning();
      res.status(201).json({ note });
    } catch (err) {
      dbErr(res, err, 'Failed to add lead note');
    }
  });

  router.post('/leads/:id/merge', requireAdmin, async (req: AuthContextRequest, res) => {
    const targetId = req.params.id;
    const duplicateId = typeof req.body?.duplicateId === 'string' ? req.body.duplicateId : '';
    if (!isValidUuid(targetId) || !isValidUuid(duplicateId) || targetId === duplicateId) {
      res.status(400).json({ error: 'Provide two distinct valid lead IDs to merge.' });
      return;
    }
    try {
      const [primary] = await db.select().from(leads).where(and(eq(leads.id, targetId), isNull(leads.deletedAt))).limit(1);
      const [dup] = await db.select().from(leads).where(and(eq(leads.id, duplicateId), isNull(leads.deletedAt))).limit(1);
      if (!primary || !dup) {
        res.status(404).json({ error: 'One or both leads were not found.' });
        return;
      }
      const mergedTags = Array.from(new Set([...(primary.tags ?? []), ...(dup.tags ?? [])]));
      const mergedNotes = [primary.notes, dup.notes ? `[Merged from ${dup.leadCode}] ${dup.notes}` : '']
        .filter(Boolean)
        .join('\n\n');
      const [updated] = await db
        .update(leads)
        .set({
          phone: primary.phone || dup.phone,
          companyName: primary.companyName || dup.companyName,
          website: primary.website || dup.website,
          industry: primary.industry || dup.industry,
          tags: mergedTags,
          notes: mergedNotes,
          updatedAt: new Date(),
        })
        .where(eq(leads.id, targetId))
        .returning();

      await db
        .update(leads)
        .set({ mergedIntoLeadId: targetId, deletedAt: new Date(), updatedAt: new Date() })
        .where(eq(leads.id, duplicateId));

      await db.insert(leadNotes).values({
        leadId: targetId,
        author: actorName(req),
        kind: 'merge',
        body: `Merged duplicate lead ${dup.leadCode} (${dup.email}) into this record.`,
      });
      await logCrmActivity({
        actor: actorName(req),
        action: 'LEAD_MERGED',
        module: 'leads',
        targetType: 'lead',
        targetId,
        detail: `Merged ${dup.leadCode} into ${primary.leadCode}.`,
        ipAddress: getIp(req),
      });
      res.json({ lead: updated });
    } catch (err) {
      dbErr(res, err, 'Failed to merge leads');
    }
  });

  router.post('/leads/:id/convert-to-client', requireAdmin, async (req: AuthContextRequest, res) => {
    if (!isValidUuid(req.params.id)) {
      res.status(400).json({ error: 'Invalid lead ID.' });
      return;
    }
    try {
      const [lead] = await db
        .select()
        .from(leads)
        .where(and(eq(leads.id, req.params.id), isNull(leads.deletedAt)))
        .limit(1);
      if (!lead) {
        res.status(404).json({ error: 'Lead not found.' });
        return;
      }

      // Prevent duplicate conversion
      if (lead.convertedClientId) {
        const [existingClient] = await db.select().from(clients).where(eq(clients.id, lead.convertedClientId)).limit(1);
        if (existingClient) {
          res.json({ client: existingClient, alreadyConverted: true });
          return;
        }
      }
      const [existingByEmail] = await db
        .select()
        .from(clients)
        .where(and(eq(clients.email, lead.email), isNull(clients.deletedAt)))
        .limit(1);
      if (existingByEmail) {
        await db
          .update(leads)
          .set({ convertedClientId: existingByEmail.id, status: 'won', updatedAt: new Date() })
          .where(eq(leads.id, lead.id));
        res.json({ client: existingByEmail, alreadyConverted: true });
        return;
      }

      const [created] = await db
        .insert(clients)
        .values({
          clientCode: generateEntityCode('CL'),
          sourceLeadId: lead.id,
          fullName: lead.fullName,
          companyName: lead.companyName || '',
          email: lead.email,
          phone: lead.phone || '',
          website: lead.website || '',
          industry: lead.industry || '',
          status: 'active',
          tags: lead.tags ?? [],
          notes: lead.notes || '',
        })
        .returning();

      await db
        .update(leads)
        .set({ convertedClientId: created.id, status: 'won', updatedAt: new Date() })
        .where(eq(leads.id, lead.id));

      await db.insert(leadNotes).values({
        leadId: lead.id,
        author: actorName(req),
        kind: 'status_change',
        body: `Converted lead to Client ${created.clientCode} without duplication.`,
      });
      await logCrmActivity({
        actor: actorName(req),
        action: 'LEAD_CONVERTED_TO_CLIENT',
        module: 'clients',
        targetType: 'client',
        targetId: created.id,
        detail: `Converted lead ${lead.leadCode} to client ${created.clientCode}.`,
        ipAddress: getIp(req),
      });
      void dispatchTriggerWebhooks('client.created', { event: 'client.created', client: created, leadId: lead.id });
      res.status(201).json({ client: created, alreadyConverted: false });
    } catch (err) {
      dbErr(res, err, 'Failed to convert lead to client');
    }
  });

  router.post('/leads/:id/qualify', requireAdmin, async (req: AuthContextRequest, res) => {
    if (!isValidUuid(req.params.id)) {
      res.status(400).json({ error: 'Invalid lead ID.' });
      return;
    }
    const apiKey = process.env.GEMINI_API_KEY?.trim();
    if (!apiKey) {
      res.status(503).json({
        error: 'AI provider is pending configuration. Set GEMINI_API_KEY in server secrets to run AI Lead Qualification.',
        status: 'pending_config',
      });
      return;
    }
    try {
      const [lead] = await db.select().from(leads).where(eq(leads.id, req.params.id)).limit(1);
      if (!lead) {
        res.status(404).json({ error: 'Lead not found.' });
        return;
      }
      const ai = new GoogleGenAI({ apiKey });
      const prompt = `You are a private CRM lead qualification assistant for Abhinav Kumar (AI Product Builder, n8n Developer, Backend Developer).
Analyze this inquiry and return STRICT JSON only with keys: summary (string), category (string), requestedServices (string[]), estimatedPriority ("low"|"medium"|"high"|"urgent"), suggestedNextAction (string), impactScore (number 0-100), ready (boolean).
Never invent commitments, prices, or promises.

Lead:
Name: ${lead.fullName}
Company: ${lead.companyName || 'Not provided'}
Budget: ${lead.budgetRange || 'Not provided'}
Service: ${lead.requiredService || 'Not provided'}
Description: ${lead.projectDescription || 'No description'}`;

      const response = await ai.models.generateContent({
        model: 'gemini-2.5-flash',
        contents: prompt,
        config: { responseMimeType: 'application/json' },
      });
      const text = response.text || '{}';
      const parsedAi = JSON.parse(text) as Record<string, unknown>;
      const impactScore = Math.max(0, Math.min(100, Math.round(Number(parsedAi.impactScore) || 0)));
      const qualification = {
        summary: String(parsedAi.summary || ''),
        category: String(parsedAi.category || ''),
        requestedServices: Array.isArray(parsedAi.requestedServices) ? parsedAi.requestedServices.map(String).slice(0, 6) : [],
        estimatedPriority: String(parsedAi.estimatedPriority || 'medium'),
        suggestedNextAction: String(parsedAi.suggestedNextAction || ''),
        impactScore,
        temperature: computeLeadTemperature(impactScore),
        scoringSource: 'gemini_ai' as const,
        ready: Boolean(parsedAi.ready),
        evaluatedAt: new Date().toISOString(),
        reviewedByOwner: false,
      };

      const [updated] = await db
        .update(leads)
        .set({ aiQualification: qualification, updatedAt: new Date() })
        .where(eq(leads.id, lead.id))
        .returning();

      await db.insert(leadNotes).values({
        leadId: lead.id,
        author: 'ai-qualifier',
        kind: 'ai_qualification',
        body: `AI Qualification draft ready (${qualification.temperature.toUpperCase()}, impact ${qualification.impactScore}/100): ${qualification.summary}`,
      });
      res.json({ lead: updated, qualification });
    } catch (err) {
      dbErr(res, err, 'AI lead qualification failed');
    }
  });

  router.delete('/leads/:id', requireAdmin, async (req: AuthContextRequest, res) => {
    if (!isValidUuid(req.params.id)) {
      res.status(400).json({ error: 'Invalid lead ID.' });
      return;
    }
    try {
      const [deleted] = await db
        .update(leads)
        .set({ deletedAt: new Date(), updatedAt: new Date() })
        .where(and(eq(leads.id, req.params.id), isNull(leads.deletedAt)))
        .returning();
      if (!deleted) {
        res.status(404).json({ error: 'Lead not found.' });
        return;
      }
      await logCrmActivity({
        actor: actorName(req),
        action: 'LEAD_DELETED',
        module: 'leads',
        targetType: 'lead',
        targetId: deleted.id,
        detail: `Archived/deleted lead ${deleted.fullName}.`,
        ipAddress: getIp(req),
      });
      res.json({ ok: true });
    } catch (err) {
      dbErr(res, err, 'Failed to delete lead');
    }
  });

  // ===========================================================================
  // 4. CONTACTS & CLIENTS
  // ===========================================================================
  const clientSchema = z.object({
    fullName: z.string().min(2).max(120),
    companyName: z.string().max(120).optional().default(''),
    email: z.string().email().max(160),
    phone: z.string().max(40).optional().default(''),
    website: z.string().max(240).optional().default(''),
    industry: z.string().max(80).optional().default(''),
    address: z.string().max(300).optional().default(''),
    status: z.enum(['active', 'paused', 'completed', 'archived']).optional().default('active'),
    tags: z.array(z.string()).max(20).optional().default([]),
    notes: z.string().max(4000).optional().default(''),
    nextFollowUpAt: optionalDate,
  });

  router.get('/clients', requireAdmin, async (_req, res) => {
    try {
      const rows = await db.select().from(clients).where(isNull(clients.deletedAt)).orderBy(desc(clients.createdAt));
      res.json({ clients: rows });
    } catch (err) {
      dbErr(res, err, 'Failed to load clients');
    }
  });

  router.get('/clients/:id', requireAdmin, async (req, res) => {
    if (!isValidUuid(req.params.id)) {
      res.status(400).json({ error: 'Invalid client ID.' });
      return;
    }
    try {
      const [client] = await db.select().from(clients).where(and(eq(clients.id, req.params.id), isNull(clients.deletedAt))).limit(1);
      if (!client) {
        res.status(404).json({ error: 'Client not found.' });
        return;
      }
      const [clientProjects, clientProposals, clientInvoices, clientMeetings, clientComms, clientDocs, clientTasks, sourceLead] =
        await Promise.all([
          db.select().from(projects).where(and(eq(projects.clientId, client.id), isNull(projects.deletedAt))),
          db.select().from(proposals).where(and(eq(proposals.clientId, client.id), isNull(proposals.deletedAt))),
          db.select().from(invoices).where(and(eq(invoices.clientId, client.id), isNull(invoices.deletedAt))),
          db.select().from(meetings).where(eq(meetings.clientId, client.id)).orderBy(desc(meetings.scheduledAt)),
          db.select().from(communications).where(eq(communications.clientId, client.id)).orderBy(desc(communications.createdAt)),
          db.select().from(documents).where(and(eq(documents.clientId, client.id), isNull(documents.deletedAt))),
          db.select().from(tasks).where(and(eq(tasks.clientId, client.id), isNull(tasks.deletedAt))),
          client.sourceLeadId ? db.select().from(leads).where(eq(leads.id, client.sourceLeadId)).limit(1) : Promise.resolve([]),
        ]);
      res.json({
        client,
        sourceLead: sourceLead[0] ?? null,
        projects: clientProjects,
        proposals: clientProposals,
        invoices: clientInvoices,
        meetings: clientMeetings,
        communications: clientComms,
        documents: clientDocs,
        tasks: clientTasks,
      });
    } catch (err) {
      dbErr(res, err, 'Failed to load client details');
    }
  });

  router.post('/clients', requireAdmin, async (req: AuthContextRequest, res) => {
    const parsed = clientSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid client payload.' });
      return;
    }
    try {
      const [created] = await db.insert(clients).values({ clientCode: generateEntityCode('CL'), ...parsed.data }).returning();
      await logCrmActivity({
        actor: actorName(req),
        action: 'CLIENT_CREATED',
        module: 'clients',
        targetType: 'client',
        targetId: created.id,
        detail: `Added client ${created.fullName} (${created.clientCode}).`,
        ipAddress: getIp(req),
      });
      void dispatchTriggerWebhooks('client.created', { event: 'client.created', client: created });
      res.status(201).json({ client: created });
    } catch (err) {
      dbErr(res, err, 'Failed to create client');
    }
  });

  router.patch('/clients/:id', requireAdmin, async (req: AuthContextRequest, res) => {
    if (!isValidUuid(req.params.id)) return void res.status(400).json({ error: 'Invalid ID.' });
    const parsed = clientSchema.partial().safeParse(req.body);
    if (!parsed.success) return void res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid payload.' });
    try {
      const [updated] = await db
        .update(clients)
        .set({ ...parsed.data, updatedAt: new Date() })
        .where(and(eq(clients.id, req.params.id), isNull(clients.deletedAt)))
        .returning();
      if (!updated) return void res.status(404).json({ error: 'Client not found.' });
      res.json({ client: updated });
    } catch (err) {
      dbErr(res, err, 'Failed to update client');
    }
  });

  router.delete('/clients/:id', requireAdmin, async (req, res) => {
    if (!isValidUuid(req.params.id)) return void res.status(400).json({ error: 'Invalid ID.' });
    try {
      await db.update(clients).set({ deletedAt: new Date() }).where(eq(clients.id, req.params.id));
      res.json({ ok: true });
    } catch (err) {
      dbErr(res, err, 'Failed to delete client');
    }
  });

  const contactSchema = z.object({
    fullName: z.string().min(2).max(120),
    email: z.string().max(160).optional().default(''),
    phone: z.string().max(40).optional().default(''),
    companyName: z.string().max(120).optional().default(''),
    roleTitle: z.string().max(100).optional().default(''),
    linkedinUrl: z.string().max(240).optional().default(''),
    clientId: z.string().uuid().optional().nullable(),
    leadId: z.string().uuid().optional().nullable(),
    tags: z.array(z.string()).max(20).optional().default([]),
    notes: z.string().max(2000).optional().default(''),
  });

  router.get('/contacts', requireAdmin, async (_req, res) => {
    try {
      const rows = await db.select().from(contacts).where(isNull(contacts.deletedAt)).orderBy(desc(contacts.createdAt));
      res.json({ contacts: rows });
    } catch (err) {
      dbErr(res, err, 'Failed to fetch contacts');
    }
  });
  router.post('/contacts', requireAdmin, async (req, res) => {
    const parsed = contactSchema.safeParse(req.body);
    if (!parsed.success) return void res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid contact.' });
    try {
      const [created] = await db.insert(contacts).values(parsed.data).returning();
      res.status(201).json({ contact: created });
    } catch (err) {
      dbErr(res, err, 'Failed to create contact');
    }
  });
  router.patch('/contacts/:id', requireAdmin, async (req, res) => {
    if (!isValidUuid(req.params.id)) return void res.status(400).json({ error: 'Invalid ID.' });
    const parsed = contactSchema.partial().safeParse(req.body);
    if (!parsed.success) return void res.status(400).json({ error: 'Invalid payload.' });
    try {
      const [updated] = await db.update(contacts).set({ ...parsed.data, updatedAt: new Date() }).where(eq(contacts.id, req.params.id)).returning();
      if (!updated) return void res.status(404).json({ error: 'Contact not found.' });
      res.json({ contact: updated });
    } catch (err) {
      dbErr(res, err, 'Failed to update contact');
    }
  });
  router.delete('/contacts/:id', requireAdmin, async (req, res) => {
    if (!isValidUuid(req.params.id)) return void res.status(400).json({ error: 'Invalid ID.' });
    try {
      await db.update(contacts).set({ deletedAt: new Date() }).where(eq(contacts.id, req.params.id));
      res.json({ ok: true });
    } catch (err) {
      dbErr(res, err, 'Failed to delete contact');
    }
  });

  // ===========================================================================
  // 5. DEALS & SALES PIPELINE
  // ===========================================================================
  const dealSchema = z.object({
    title: z.string().min(2).max(160),
    clientId: z.string().uuid().optional().nullable(),
    leadId: z.string().uuid().optional().nullable(),
    serviceType: z.string().max(100).optional().default(''),
    currency: z.enum(['INR', 'USD']).optional().default('INR'),
    estimatedValue: z.coerce.number().min(0).max(100000000).optional().default(0),
    stage: z.enum(DEAL_STAGES).optional().default('discovery'),
    probability: z.coerce.number().int().min(0).max(100).optional().default(40),
    expectedCloseDate: optionalDate,
    nextAction: z.string().max(240).optional().default(''),
    notes: z.string().max(3000).optional().default(''),
  });

  router.get('/deals', requireAdmin, async (_req, res) => {
    try {
      const rows = await db.select().from(deals).where(isNull(deals.deletedAt)).orderBy(desc(deals.createdAt));
      res.json({ deals: rows });
    } catch (err) {
      dbErr(res, err, 'Failed to load deals');
    }
  });
  router.post('/deals', requireAdmin, async (req: AuthContextRequest, res) => {
    const parsed = dealSchema.safeParse(req.body);
    if (!parsed.success) return void res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid deal.' });
    try {
      const [created] = await db
        .insert(deals)
        .values({ ...parsed.data, estimatedValue: String(parsed.data.estimatedValue) })
        .returning();
      await logCrmActivity({ actor: actorName(req), action: 'DEAL_CREATED', module: 'deals', targetId: created.id, detail: `Created deal "${created.title}".` });
      res.status(201).json({ deal: created });
    } catch (err) {
      dbErr(res, err, 'Failed to create deal');
    }
  });
  router.patch('/deals/:id', requireAdmin, async (req, res) => {
    if (!isValidUuid(req.params.id)) return void res.status(400).json({ error: 'Invalid ID.' });
    const parsed = dealSchema.partial().safeParse(req.body);
    if (!parsed.success) return void res.status(400).json({ error: 'Invalid deal payload.' });
    try {
      const patch: Record<string, unknown> = { ...parsed.data, updatedAt: new Date() };
      if (parsed.data.estimatedValue !== undefined) patch.estimatedValue = String(parsed.data.estimatedValue);
      const [updated] = await db.update(deals).set(patch).where(eq(deals.id, req.params.id)).returning();
      if (!updated) return void res.status(404).json({ error: 'Deal not found.' });
      res.json({ deal: updated });
    } catch (err) {
      dbErr(res, err, 'Failed to update deal');
    }
  });
  router.delete('/deals/:id', requireAdmin, async (req, res) => {
    if (!isValidUuid(req.params.id)) return void res.status(400).json({ error: 'Invalid ID.' });
    try {
      await db.update(deals).set({ deletedAt: new Date() }).where(eq(deals.id, req.params.id));
      res.json({ ok: true });
    } catch (err) {
      dbErr(res, err, 'Failed to delete deal');
    }
  });

  // ===========================================================================
  // 6. PROJECTS & MILESTONES
  // ===========================================================================
  const projectSchema = z.object({
    title: z.string().min(2).max(160),
    category: z.string().max(80).optional().default('AI Automation'),
    description: z.string().max(4000).optional().default(''),
    clientId: z.string().uuid().optional().nullable(),
    budget: z.coerce.number().min(0).max(100000000).optional().default(0),
    currency: z.enum(['INR', 'USD']).optional().default('INR'),
    startDate: optionalDate,
    deadline: optionalDate,
    status: z.enum(PROJECT_STATUSES).optional().default('planning'),
    priority: z.enum(PRIORITIES).optional().default('medium'),
    progressPercent: z.coerce.number().int().min(0).max(100).optional().default(0),
    archived: z.boolean().optional().default(false),
    notes: z.string().max(4000).optional().default(''),
  });

  router.get('/projects', requireAdmin, async (_req, res) => {
    try {
      const rows = await db.select().from(projects).where(isNull(projects.deletedAt)).orderBy(desc(projects.createdAt));
      res.json({ projects: rows });
    } catch (err) {
      dbErr(res, err, 'Failed to load projects');
    }
  });
  router.get('/projects/:id', requireAdmin, async (req, res) => {
    if (!isValidUuid(req.params.id)) return void res.status(400).json({ error: 'Invalid ID.' });
    try {
      const [project] = await db.select().from(projects).where(and(eq(projects.id, req.params.id), isNull(projects.deletedAt))).limit(1);
      if (!project) return void res.status(404).json({ error: 'Project not found.' });
      const [milestones, projTasks, docs] = await Promise.all([
        db.select().from(projectMilestones).where(eq(projectMilestones.projectId, project.id)).orderBy(projectMilestones.displayOrder),
        db.select().from(tasks).where(and(eq(tasks.projectId, project.id), isNull(tasks.deletedAt))),
        db.select().from(documents).where(and(eq(documents.projectId, project.id), isNull(documents.deletedAt))),
      ]);
      res.json({ project, milestones, tasks: projTasks, documents: docs });
    } catch (err) {
      dbErr(res, err, 'Failed to load project');
    }
  });
  router.post('/projects', requireAdmin, async (req: AuthContextRequest, res) => {
    const parsed = projectSchema.safeParse(req.body);
    if (!parsed.success) return void res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid project.' });
    try {
      const [created] = await db
        .insert(projects)
        .values({ ...parsed.data, scope: 'client', budget: String(parsed.data.budget) })
        .returning();
      await logCrmActivity({ actor: actorName(req), action: 'PROJECT_CREATED', module: 'projects', targetId: created.id, detail: `Created project "${created.title}".` });
      res.status(201).json({ project: created });
    } catch (err) {
      dbErr(res, err, 'Failed to create project');
    }
  });
  router.patch('/projects/:id', requireAdmin, async (req, res) => {
    if (!isValidUuid(req.params.id)) return void res.status(400).json({ error: 'Invalid ID.' });
    const parsed = projectSchema.partial().safeParse(req.body);
    if (!parsed.success) return void res.status(400).json({ error: 'Invalid payload.' });
    try {
      const patch: Record<string, unknown> = { ...parsed.data, updatedAt: new Date() };
      if (parsed.data.budget !== undefined) patch.budget = String(parsed.data.budget);
      const [updated] = await db.update(projects).set(patch).where(eq(projects.id, req.params.id)).returning();
      if (!updated) return void res.status(404).json({ error: 'Project not found.' });
      res.json({ project: updated });
    } catch (err) {
      dbErr(res, err, 'Failed to update project');
    }
  });
  router.post('/projects/:id/milestones', requireAdmin, async (req, res) => {
    if (!isValidUuid(req.params.id)) return void res.status(400).json({ error: 'Invalid ID.' });
    const title = typeof req.body?.title === 'string' ? req.body.title.trim() : '';
    if (!title) return void res.status(400).json({ error: 'Milestone title is required.' });
    try {
      const [created] = await db
        .insert(projectMilestones)
        .values({
          projectId: req.params.id,
          title: title.slice(0, 160),
          description: typeof req.body?.description === 'string' ? req.body.description.slice(0, 1000) : '',
          status: ['pending', 'in_progress', 'completed'].includes(req.body?.status) ? req.body.status : 'pending',
          dueDate: req.body?.dueDate ? new Date(req.body.dueDate) : null,
        })
        .returning();
      res.status(201).json({ milestone: created });
    } catch (err) {
      dbErr(res, err, 'Failed to create milestone');
    }
  });
  router.patch('/milestones/:milestoneId', requireAdmin, async (req, res) => {
    if (!isValidUuid(req.params.milestoneId)) return void res.status(400).json({ error: 'Invalid ID.' });
    const status = req.body?.status;
    try {
      const [updated] = await db
        .update(projectMilestones)
        .set({
          ...(typeof req.body?.title === 'string' ? { title: req.body.title.slice(0, 160) } : {}),
          ...(status && ['pending', 'in_progress', 'completed'].includes(status) ? { status } : {}),
          updatedAt: new Date(),
        })
        .where(eq(projectMilestones.id, req.params.milestoneId))
        .returning();
      if (!updated) return void res.status(404).json({ error: 'Milestone not found.' });
      res.json({ milestone: updated });
    } catch (err) {
      dbErr(res, err, 'Failed to update milestone');
    }
  });
  router.delete('/projects/:id', requireAdmin, async (req, res) => {
    if (!isValidUuid(req.params.id)) return void res.status(400).json({ error: 'Invalid ID.' });
    try {
      await db.update(projects).set({ deletedAt: new Date() }).where(eq(projects.id, req.params.id));
      res.json({ ok: true });
    } catch (err) {
      dbErr(res, err, 'Failed to delete project');
    }
  });

  // ===========================================================================
  // 7. SERVICES MANAGEMENT (Synced to public portfolio on publish)
  // ===========================================================================
  const serviceSchema = z.object({
    title: z.string().min(2).max(120),
    category: z.string().max(80).optional().default('AI Automations'),
    tagline: z.string().max(240).optional().default(''),
    description: z.string().max(3000).optional().default(''),
    icon: z.string().max(40).optional().default('Workflow'),
    imageUrl: z.string().max(500).optional().default(''),
    features: z.array(z.string().max(160)).max(20).optional().default([]),
    priceRange: z.string().max(80).optional().default(''),
    turnaround: z.string().max(80).optional().default(''),
    seoTitle: z.string().max(120).optional().default(''),
    seoDescription: z.string().max(260).optional().default(''),
    isPublished: z.boolean().optional().default(false),
    displayOrder: z.coerce.number().int().min(0).max(999).optional().default(0),
  });

  router.get('/services', requireAdmin, async (_req, res) => {
    try {
      const rows = await db.select().from(services).where(isNull(services.deletedAt)).orderBy(services.displayOrder);
      res.json({ services: rows });
    } catch (err) {
      dbErr(res, err, 'Failed to fetch services');
    }
  });
  router.post('/services', requireAdmin, async (req: AuthContextRequest, res) => {
    const parsed = serviceSchema.safeParse(req.body);
    if (!parsed.success) return void res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid service.' });
    try {
      const slug = `${slugifyText(parsed.data.title)}-${Math.random().toString(36).slice(2, 6)}`;
      const [created] = await db.insert(services).values({ slug, ...parsed.data }).returning();
      await logCrmActivity({ actor: actorName(req), action: 'SERVICE_CREATED', module: 'services', targetId: created.id, detail: `Added service "${created.title}".` });
      res.status(201).json({ service: created });
    } catch (err) {
      dbErr(res, err, 'Failed to create service');
    }
  });
  router.patch('/services/:id', requireAdmin, async (req, res) => {
    if (!isValidUuid(req.params.id)) return void res.status(400).json({ error: 'Invalid ID.' });
    const parsed = serviceSchema.partial().safeParse(req.body);
    if (!parsed.success) return void res.status(400).json({ error: 'Invalid payload.' });
    try {
      const [updated] = await db.update(services).set({ ...parsed.data, updatedAt: new Date() }).where(eq(services.id, req.params.id)).returning();
      if (!updated) return void res.status(404).json({ error: 'Service not found.' });
      res.json({ service: updated });
    } catch (err) {
      dbErr(res, err, 'Failed to update service');
    }
  });
  router.delete('/services/:id', requireAdmin, async (req, res) => {
    if (!isValidUuid(req.params.id)) return void res.status(400).json({ error: 'Invalid ID.' });
    try {
      await db.update(services).set({ deletedAt: new Date() }).where(eq(services.id, req.params.id));
      res.json({ ok: true });
    } catch (err) {
      dbErr(res, err, 'Failed to delete service');
    }
  });

  // ===========================================================================
  // 8. TASKS, REMINDERS & MEETINGS
  // ===========================================================================
  const taskSchema = z.object({
    title: z.string().min(2).max(200),
    description: z.string().max(2000).optional().default(''),
    status: z.enum(['todo', 'in_progress', 'completed', 'cancelled']).optional().default('todo'),
    priority: z.enum(PRIORITIES).optional().default('medium'),
    dueDate: optionalDate,
    clientId: z.string().uuid().optional().nullable(),
    projectId: z.string().uuid().optional().nullable(),
    leadId: z.string().uuid().optional().nullable(),
  });

  router.get('/tasks', requireAdmin, async (_req, res) => {
    try {
      const rows = await db.select().from(tasks).where(isNull(tasks.deletedAt)).orderBy(desc(tasks.createdAt));
      res.json({ tasks: rows });
    } catch (err) {
      dbErr(res, err, 'Failed to load tasks');
    }
  });
  router.post('/tasks', requireAdmin, async (req, res) => {
    const parsed = taskSchema.safeParse(req.body);
    if (!parsed.success) return void res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid task.' });
    try {
      const [created] = await db
        .insert(tasks)
        .values({ ...parsed.data, completedAt: parsed.data.status === 'completed' ? new Date() : null })
        .returning();
      res.status(201).json({ task: created });
    } catch (err) {
      dbErr(res, err, 'Failed to create task');
    }
  });
  router.patch('/tasks/:id', requireAdmin, async (req, res) => {
    if (!isValidUuid(req.params.id)) return void res.status(400).json({ error: 'Invalid ID.' });
    const parsed = taskSchema.partial().safeParse(req.body);
    if (!parsed.success) return void res.status(400).json({ error: 'Invalid payload.' });
    try {
      const [updated] = await db
        .update(tasks)
        .set({
          ...parsed.data,
          ...(parsed.data.status ? { completedAt: parsed.data.status === 'completed' ? new Date() : null } : {}),
          updatedAt: new Date(),
        })
        .where(eq(tasks.id, req.params.id))
        .returning();
      if (!updated) return void res.status(404).json({ error: 'Task not found.' });
      res.json({ task: updated });
    } catch (err) {
      dbErr(res, err, 'Failed to update task');
    }
  });
  router.delete('/tasks/:id', requireAdmin, async (req, res) => {
    if (!isValidUuid(req.params.id)) return void res.status(400).json({ error: 'Invalid ID.' });
    try {
      await db.update(tasks).set({ deletedAt: new Date() }).where(eq(tasks.id, req.params.id));
      res.json({ ok: true });
    } catch (err) {
      dbErr(res, err, 'Failed to delete task');
    }
  });

  const meetingSchema = z.object({
    title: z.string().min(2).max(160),
    clientId: z.string().uuid().optional().nullable(),
    leadId: z.string().uuid().optional().nullable(),
    projectId: z.string().uuid().optional().nullable(),
    scheduledAt: z.string().transform((v) => new Date(v)),
    durationMinutes: z.coerce.number().int().min(5).max(480).optional().default(30),
    meetingLink: z.string().max(400).optional().default(''),
    location: z.string().max(120).optional().default('Online'),
    status: z.enum(['scheduled', 'completed', 'cancelled']).optional().default('scheduled'),
    notes: z.string().max(2000).optional().default(''),
    followUpSummary: z.string().max(2000).optional().default(''),
  });

  router.get('/meetings', requireAdmin, async (_req, res) => {
    try {
      const rows = await db.select().from(meetings).orderBy(desc(meetings.scheduledAt));
      res.json({ meetings: rows });
    } catch (err) {
      dbErr(res, err, 'Failed to load meetings');
    }
  });
  router.post('/meetings', requireAdmin, async (req, res) => {
    const parsed = meetingSchema.safeParse(req.body);
    if (!parsed.success || Number.isNaN(parsed.data.scheduledAt.getTime())) {
      return void res.status(400).json({ error: 'Valid title and scheduledAt date are required.' });
    }
    try {
      const [created] = await db.insert(meetings).values(parsed.data).returning();
      res.status(201).json({ meeting: created });
    } catch (err) {
      dbErr(res, err, 'Failed to schedule meeting');
    }
  });
  router.patch('/meetings/:id', requireAdmin, async (req, res) => {
    if (!isValidUuid(req.params.id)) return void res.status(400).json({ error: 'Invalid ID.' });
    const parsed = meetingSchema.partial().safeParse(req.body);
    if (!parsed.success) return void res.status(400).json({ error: 'Invalid payload.' });
    try {
      const [updated] = await db.update(meetings).set({ ...parsed.data, updatedAt: new Date() }).where(eq(meetings.id, req.params.id)).returning();
      if (!updated) return void res.status(404).json({ error: 'Meeting not found.' });
      res.json({ meeting: updated });
    } catch (err) {
      dbErr(res, err, 'Failed to update meeting');
    }
  });
  router.delete('/meetings/:id', requireAdmin, async (req, res) => {
    if (!isValidUuid(req.params.id)) return void res.status(400).json({ error: 'Invalid ID.' });
    try {
      await db.delete(meetings).where(eq(meetings.id, req.params.id));
      res.json({ ok: true });
    } catch (err) {
      dbErr(res, err, 'Failed to delete meeting');
    }
  });

  // ===========================================================================
  // 9. COMMUNICATIONS & TEMPLATES (Honest draft status when disconnected)
  // ===========================================================================
  router.get('/communications', requireAdmin, async (_req, res) => {
    try {
      const [rows, templates] = await Promise.all([
        db.select().from(communications).orderBy(desc(communications.createdAt)),
        db.select().from(emailTemplates).orderBy(desc(emailTemplates.createdAt)),
      ]);
      res.json({ communications: rows, templates });
    } catch (err) {
      dbErr(res, err, 'Failed to load communications');
    }
  });

  router.post('/communications', requireAdmin, async (req: AuthContextRequest, res) => {
    const schema = z.object({
      channel: z.enum(['email', 'whatsapp', 'note', 'call']).default('email'),
      direction: z.enum(['inbound', 'outbound']).default('outbound'),
      recipientName: z.string().max(120).optional().default(''),
      recipientAddress: z.string().min(1).max(200),
      subject: z.string().max(240).optional().default(''),
      body: z.string().min(1).max(8000),
      clientId: z.string().uuid().optional().nullable(),
      leadId: z.string().uuid().optional().nullable(),
      attemptSend: z.boolean().optional().default(false),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) return void res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid message.' });

    // Never pretend an email or WhatsApp message was sent without configured credentials!
    const hasEmailProvider = Boolean(process.env.RESEND_API_KEY?.trim() || process.env.SMTP_HOST?.trim());
    const hasWhatsAppProvider = Boolean(process.env.WHATSAPP_ACCESS_TOKEN?.trim() && process.env.WHATSAPP_PHONE_NUMBER_ID?.trim());

    let status = 'draft';
    let externalProvider = '';
    let errorMessage = '';
    if (parsed.data.channel === 'note' || parsed.data.channel === 'call') {
      status = 'logged';
    } else if (parsed.data.attemptSend) {
      if (parsed.data.channel === 'email' && !hasEmailProvider) {
        status = 'pending_integration';
        errorMessage = 'Saved as draft. SMTP / Resend credentials are not configured yet.';
      } else if (parsed.data.channel === 'whatsapp' && !hasWhatsAppProvider) {
        status = 'pending_integration';
        errorMessage = 'Saved as draft. WhatsApp Business API credentials are not configured yet.';
      } else {
        // Integration configured: record queued pending explicit provider adapter
        status = 'queued';
        externalProvider = parsed.data.channel === 'email' ? 'configured_email_provider' : 'whatsapp_cloud_api';
      }
    }

    try {
      const [created] = await db
        .insert(communications)
        .values({
          channel: parsed.data.channel,
          direction: parsed.data.direction,
          status,
          recipientName: parsed.data.recipientName,
          recipientAddress: parsed.data.recipientAddress,
          subject: parsed.data.subject,
          body: parsed.data.body,
          clientId: parsed.data.clientId || null,
          leadId: parsed.data.leadId || null,
          externalProvider,
          errorMessage,
        })
        .returning();
      await logCrmActivity({ actor: actorName(req), action: 'COMMUNICATION_SAVED', module: 'communications', targetId: created.id, detail: `${created.channel} (${created.status}) to ${created.recipientAddress}.` });
      res.status(201).json({ communication: created, notice: errorMessage || undefined });
    } catch (err) {
      dbErr(res, err, 'Failed to save communication');
    }
  });

  router.post('/templates', requireAdmin, async (req, res) => {
    const schema = z.object({
      name: z.string().min(2).max(120),
      channel: z.enum(['email', 'whatsapp']).default('email'),
      category: z.string().max(60).optional().default('follow_up'),
      subject: z.string().max(240).optional().default(''),
      body: z.string().min(1).max(6000),
      variables: z.array(z.string()).max(20).optional().default([]),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) return void res.status(400).json({ error: 'Invalid template.' });
    try {
      const [created] = await db.insert(emailTemplates).values(parsed.data).returning();
      res.status(201).json({ template: created });
    } catch (err) {
      dbErr(res, err, 'Failed to save template');
    }
  });
  router.delete('/templates/:id', requireAdmin, async (req, res) => {
    if (!isValidUuid(req.params.id)) return void res.status(400).json({ error: 'Invalid ID.' });
    try {
      await db.delete(emailTemplates).where(eq(emailTemplates.id, req.params.id));
      res.json({ ok: true });
    } catch (err) {
      dbErr(res, err, 'Failed to delete template');
    }
  });

  // ===========================================================================
  // 10. PROPOSALS, INVOICES & DOCUMENTS
  // ===========================================================================
  const proposalSchema = z.object({
    title: z.string().min(2).max(180),
    clientId: z.string().uuid().optional().nullable(),
    leadId: z.string().uuid().optional().nullable(),
    projectId: z.string().uuid().optional().nullable(),
    status: z.enum(PROPOSAL_STATUSES).optional().default('draft'),
    currency: z.enum(['INR', 'USD']).optional().default('INR'),
    totalAmount: z.coerce.number().min(0).max(100000000).optional().default(0),
    timeline: z.string().max(160).optional().default(''),
    scope: z.string().max(8000).optional().default(''),
    deliverables: z.array(z.string().max(300)).max(40).optional().default([]),
    terms: z.string().max(6000).optional().default(''),
    validUntil: optionalDate,
  });

  router.get('/proposals', requireAdmin, async (_req, res) => {
    try {
      const rows = await db.select().from(proposals).where(isNull(proposals.deletedAt)).orderBy(desc(proposals.createdAt));
      res.json({ proposals: rows });
    } catch (err) {
      dbErr(res, err, 'Failed to load proposals');
    }
  });
  router.post('/proposals', requireAdmin, async (req: AuthContextRequest, res) => {
    const parsed = proposalSchema.safeParse(req.body);
    if (!parsed.success) return void res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid proposal.' });
    try {
      const [created] = await db
        .insert(proposals)
        .values({
          proposalNumber: generateEntityCode('PR'),
          ...parsed.data,
          totalAmount: String(parsed.data.totalAmount),
          ownerApprovedAt: parsed.data.status === 'approved' ? new Date() : null,
        })
        .returning();
      await logCrmActivity({ actor: actorName(req), action: 'PROPOSAL_CREATED', module: 'proposals', targetId: created.id, detail: `Created proposal ${created.proposalNumber}.` });
      res.status(201).json({ proposal: created });
    } catch (err) {
      dbErr(res, err, 'Failed to create proposal');
    }
  });
  router.patch('/proposals/:id', requireAdmin, async (req, res) => {
    if (!isValidUuid(req.params.id)) return void res.status(400).json({ error: 'Invalid ID.' });
    const parsed = proposalSchema.partial().safeParse(req.body);
    if (!parsed.success) return void res.status(400).json({ error: 'Invalid payload.' });
    try {
      const patch: Record<string, unknown> = { ...parsed.data, updatedAt: new Date() };
      if (parsed.data.totalAmount !== undefined) patch.totalAmount = String(parsed.data.totalAmount);
      if (parsed.data.status === 'approved') patch.ownerApprovedAt = new Date();
      const [updated] = await db.update(proposals).set(patch).where(eq(proposals.id, req.params.id)).returning();
      if (!updated) return void res.status(404).json({ error: 'Proposal not found.' });
      res.json({ proposal: updated });
    } catch (err) {
      dbErr(res, err, 'Failed to update proposal');
    }
  });
  router.delete('/proposals/:id', requireAdmin, async (req, res) => {
    if (!isValidUuid(req.params.id)) return void res.status(400).json({ error: 'Invalid ID.' });
    try {
      await db.update(proposals).set({ deletedAt: new Date() }).where(eq(proposals.id, req.params.id));
      res.json({ ok: true });
    } catch (err) {
      dbErr(res, err, 'Failed to delete proposal');
    }
  });

  const invoiceSchema = z.object({
    clientId: z.string().uuid().optional().nullable(),
    projectId: z.string().uuid().optional().nullable(),
    currency: z.enum(['INR', 'USD']).optional().default('INR'),
    taxRate: z.coerce.number().min(0).max(100).optional().default(0),
    dueDate: optionalDate,
    notes: z.string().max(3000).optional().default(''),
    items: z
      .array(
        z.object({
          description: z.string().min(1).max(240),
          quantity: z.coerce.number().min(0).max(10000),
          unitPrice: z.coerce.number().min(0).max(100000000),
        })
      )
      .min(1)
      .max(50),
  });

  router.get('/invoices', requireAdmin, async (_req, res) => {
    try {
      const invRows = await db.select().from(invoices).where(isNull(invoices.deletedAt)).orderBy(desc(invoices.createdAt));
      const allItems = await db.select().from(invoiceItems).orderBy(invoiceItems.displayOrder);
      const itemsByInv = new Map<string, typeof allItems>();
      for (const it of allItems) {
        const list = itemsByInv.get(it.invoiceId) ?? [];
        list.push(it);
        itemsByInv.set(it.invoiceId, list);
      }
      res.json({ invoices: invRows.map((inv) => ({ ...inv, items: itemsByInv.get(inv.id) ?? [] })) });
    } catch (err) {
      dbErr(res, err, 'Failed to load invoices');
    }
  });

  router.post('/invoices', requireAdmin, async (req: AuthContextRequest, res) => {
    const parsed = invoiceSchema.safeParse(req.body);
    if (!parsed.success) return void res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid invoice.' });
    const calc = calculateInvoiceTotals(parsed.data.items, parsed.data.taxRate);
    try {
      const [created] = await db
        .insert(invoices)
        .values({
          invoiceNumber: generateEntityCode('INV'),
          clientId: parsed.data.clientId || null,
          projectId: parsed.data.projectId || null,
          currency: parsed.data.currency,
          subtotal: String(calc.subtotal),
          taxRate: String(calc.taxRate),
          taxAmount: String(calc.taxAmount),
          total: String(calc.total),
          paymentStatus: 'draft', // Never assume paid!
          verifiedByOwner: false,
          dueDate: parsed.data.dueDate,
          notes: parsed.data.notes,
        })
        .returning();

      const savedItems = await db
        .insert(invoiceItems)
        .values(
          calc.items.map((it, idx) => ({
            invoiceId: created.id,
            description: it.description,
            quantity: String(it.quantity),
            unitPrice: String(it.unitPrice),
            amount: String(it.amount),
            displayOrder: idx,
          }))
        )
        .returning();

      await logCrmActivity({ actor: actorName(req), action: 'INVOICE_CREATED', module: 'invoices', targetId: created.id, detail: `Created invoice ${created.invoiceNumber} (${created.currency} ${calc.total}).` });
      void dispatchTriggerWebhooks('invoice.created', { event: 'invoice.created', invoice: created });
      res.status(201).json({ invoice: { ...created, items: savedItems } });
    } catch (err) {
      dbErr(res, err, 'Failed to create invoice');
    }
  });

  router.patch('/invoices/:id', requireAdmin, async (req: AuthContextRequest, res) => {
    if (!isValidUuid(req.params.id)) return void res.status(400).json({ error: 'Invalid ID.' });
    const schema = z.object({
      paymentStatus: z.enum(INVOICE_STATUSES).optional(),
      paymentMethod: z.string().max(80).optional(),
      paymentReference: z.string().max(160).optional(),
      verifiedByOwner: z.boolean().optional(),
      notes: z.string().max(3000).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) return void res.status(400).json({ error: 'Invalid update.' });
    if (parsed.data.paymentStatus === 'paid' && !parsed.data.verifiedByOwner) {
      res.status(400).json({ error: 'Confirm payment verification explicitly before marking an invoice Paid.' });
      return;
    }
    try {
      const [updated] = await db
        .update(invoices)
        .set({
          ...parsed.data,
          ...(parsed.data.paymentStatus === 'paid' ? { paidAt: new Date() } : {}),
          updatedAt: new Date(),
        })
        .where(eq(invoices.id, req.params.id))
        .returning();
      if (!updated) return void res.status(404).json({ error: 'Invoice not found.' });
      await logCrmActivity({ actor: actorName(req), action: 'INVOICE_UPDATED', module: 'invoices', targetId: updated.id, detail: `Invoice ${updated.invoiceNumber} -> ${updated.paymentStatus}.` });
      res.json({ invoice: updated });
    } catch (err) {
      dbErr(res, err, 'Failed to update invoice');
    }
  });
  router.delete('/invoices/:id', requireAdmin, async (req, res) => {
    if (!isValidUuid(req.params.id)) return void res.status(400).json({ error: 'Invalid ID.' });
    try {
      await db.update(invoices).set({ deletedAt: new Date() }).where(eq(invoices.id, req.params.id));
      res.json({ ok: true });
    } catch (err) {
      dbErr(res, err, 'Failed to delete invoice');
    }
  });

  router.get('/documents', requireAdmin, async (_req, res) => {
    try {
      const rows = await db.select().from(documents).where(isNull(documents.deletedAt)).orderBy(desc(documents.createdAt));
      res.json({ documents: rows });
    } catch (err) {
      dbErr(res, err, 'Failed to load documents');
    }
  });
  router.post('/documents', requireAdmin, async (req, res) => {
    const schema = z.object({
      title: z.string().min(1).max(160),
      folder: z.string().max(80).optional().default('General'),
      fileUrl: z.string().max(600).optional().default(''),
      mimeType: z.string().max(120).optional().default(''),
      sizeBytes: z.coerce.number().int().min(0).optional().default(0),
      clientId: z.string().uuid().optional().nullable(),
      projectId: z.string().uuid().optional().nullable(),
      notes: z.string().max(2000).optional().default(''),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) return void res.status(400).json({ error: 'Invalid document.' });
    try {
      const [created] = await db.insert(documents).values(parsed.data).returning();
      res.status(201).json({ document: created });
    } catch (err) {
      dbErr(res, err, 'Failed to add document');
    }
  });
  router.delete('/documents/:id', requireAdmin, async (req, res) => {
    if (!isValidUuid(req.params.id)) return void res.status(400).json({ error: 'Invalid ID.' });
    try {
      await db.update(documents).set({ deletedAt: new Date() }).where(eq(documents.id, req.params.id));
      res.json({ ok: true });
    } catch (err) {
      dbErr(res, err, 'Failed to delete document');
    }
  });

  // ===========================================================================
  // 11. KNOWLEDGE BASE & CONTENT DRAFTS
  // ===========================================================================
  router.get('/knowledge-base', requireAdmin, async (_req, res) => {
    try {
      const rows = await db.select().from(knowledgeBase).orderBy(desc(knowledgeBase.updatedAt));
      res.json({ entries: rows });
    } catch (err) {
      dbErr(res, err, 'Failed to load knowledge base');
    }
  });
  router.post('/knowledge-base', requireAdmin, async (req, res) => {
    const schema = z.object({
      category: z.enum(['bio', 'skills', 'services', 'projects', 'faq', 'experience', 'policy']).default('faq'),
      title: z.string().min(2).max(180),
      content: z.string().min(1).max(12000),
      tags: z.array(z.string()).max(20).optional().default([]),
      isActive: z.boolean().optional().default(true),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) return void res.status(400).json({ error: 'Invalid knowledge base entry.' });
    try {
      const [created] = await db.insert(knowledgeBase).values(parsed.data).returning();
      res.status(201).json({ entry: created });
    } catch (err) {
      dbErr(res, err, 'Failed to create knowledge base entry');
    }
  });
  router.patch('/knowledge-base/:id', requireAdmin, async (req, res) => {
    if (!isValidUuid(req.params.id)) return void res.status(400).json({ error: 'Invalid ID.' });
    try {
      const [updated] = await db
        .update(knowledgeBase)
        .set({
          ...(typeof req.body?.title === 'string' ? { title: req.body.title.slice(0, 180) } : {}),
          ...(typeof req.body?.content === 'string' ? { content: req.body.content.slice(0, 12000) } : {}),
          ...(typeof req.body?.category === 'string' ? { category: req.body.category } : {}),
          ...(typeof req.body?.isActive === 'boolean' ? { isActive: req.body.isActive } : {}),
          updatedAt: new Date(),
        })
        .where(eq(knowledgeBase.id, req.params.id))
        .returning();
      if (!updated) return void res.status(404).json({ error: 'Entry not found.' });
      res.json({ entry: updated });
    } catch (err) {
      dbErr(res, err, 'Failed to update entry');
    }
  });
  router.delete('/knowledge-base/:id', requireAdmin, async (req, res) => {
    if (!isValidUuid(req.params.id)) return void res.status(400).json({ error: 'Invalid ID.' });
    try {
      await db.delete(knowledgeBase).where(eq(knowledgeBase.id, req.params.id));
      res.json({ ok: true });
    } catch (err) {
      dbErr(res, err, 'Failed to delete entry');
    }
  });

  router.get('/content-drafts', requireAdmin, async (_req, res) => {
    try {
      const rows = await db.select().from(contentDrafts).orderBy(desc(contentDrafts.updatedAt));
      res.json({ drafts: rows });
    } catch (err) {
      dbErr(res, err, 'Failed to load content drafts');
    }
  });
  router.post('/content-drafts', requireAdmin, async (req, res) => {
    const schema = z.object({
      title: z.string().min(2).max(200),
      channel: z.enum(['blog', 'linkedin', 'x', 'instagram', 'youtube', 'newsletter']).default('blog'),
      status: z.enum(['draft', 'review', 'approved', 'scheduled', 'published']).optional().default('draft'),
      summary: z.string().max(500).optional().default(''),
      body: z.string().max(20000).optional().default(''),
      tags: z.array(z.string()).max(20).optional().default([]),
      scheduledFor: optionalDate,
      aiGenerated: z.boolean().optional().default(false),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) return void res.status(400).json({ error: 'Invalid content draft.' });
    try {
      const [created] = await db
        .insert(contentDrafts)
        .values({ ...parsed.data, status: parsed.data.status === 'published' ? 'draft' : parsed.data.status })
        .returning();
      res.status(201).json({ draft: created });
    } catch (err) {
      dbErr(res, err, 'Failed to save draft');
    }
  });
  router.patch('/content-drafts/:id', requireAdmin, async (req, res) => {
    if (!isValidUuid(req.params.id)) return void res.status(400).json({ error: 'Invalid ID.' });
    try {
      const status = req.body?.status;
      const [updated] = await db
        .update(contentDrafts)
        .set({
          ...(typeof req.body?.title === 'string' ? { title: req.body.title.slice(0, 200) } : {}),
          ...(typeof req.body?.body === 'string' ? { body: req.body.body.slice(0, 20000) } : {}),
          ...(typeof req.body?.summary === 'string' ? { summary: req.body.summary.slice(0, 500) } : {}),
          ...(status && ['draft', 'review', 'approved', 'scheduled', 'published'].includes(status)
            ? { status, ...(status === 'approved' ? { ownerApprovedAt: new Date() } : {}) }
            : {}),
          updatedAt: new Date(),
        })
        .where(eq(contentDrafts.id, req.params.id))
        .returning();
      if (!updated) return void res.status(404).json({ error: 'Draft not found.' });
      if (status === 'approved') {
        void dispatchTriggerWebhooks('content.approved', { event: 'content.approved', draft: updated });
      }
      res.json({ draft: updated });
    } catch (err) {
      dbErr(res, err, 'Failed to update draft');
    }
  });
  router.delete('/content-drafts/:id', requireAdmin, async (req, res) => {
    if (!isValidUuid(req.params.id)) return void res.status(400).json({ error: 'Invalid ID.' });
    try {
      await db.delete(contentDrafts).where(eq(contentDrafts.id, req.params.id));
      res.json({ ok: true });
    } catch (err) {
      dbErr(res, err, 'Failed to delete draft');
    }
  });

  // ===========================================================================
  // 12. AI ASSISTANT (Provider-agnostic server-side adapter)
  // ===========================================================================
  router.post('/ai/assistant', requireAdmin, async (req, res) => {
    const prompt = typeof req.body?.prompt === 'string' ? req.body.prompt.trim() : '';
    const mode = typeof req.body?.mode === 'string' ? req.body.mode : 'general';
    if (!prompt || prompt.length < 3) {
      res.status(400).json({ error: 'Enter a prompt of at least 3 characters.' });
      return;
    }
    const apiKey = process.env.GEMINI_API_KEY?.trim();
    if (!apiKey) {
      res.status(503).json({
        error: 'AI provider is pending configuration. Set GEMINI_API_KEY in server environment secrets to enable live AI Assistant replies.',
        status: 'pending_config',
      });
      return;
    }
    try {
      const [kbEntries, activeServices] = await Promise.all([
        db.select().from(knowledgeBase).where(eq(knowledgeBase.isActive, true)).limit(25),
        db.select().from(services).where(isNull(services.deletedAt)).limit(15),
      ]);
      const siteContent = store.getContent();
      const contextBlock = [
        `Owner: ${siteContent.profile.name} — ${siteContent.profile.headline}`,
        `Services: ${activeServices.map((s) => `${s.title} (${s.tagline})`).join('; ')}`,
        `Portfolio Projects: ${siteContent.projects.map((p) => `${p.title}: ${p.shortDescription}`).join(' | ')}`,
        `Knowledge Base: ${kbEntries.map((k) => `[${k.category}] ${k.title}: ${k.content.slice(0, 300)}`).join('\n')}`,
      ].join('\n\n');

      const ai = new GoogleGenAI({ apiKey });
      const response = await ai.models.generateContent({
        model: 'gemini-2.5-flash',
        contents: `You are Abhinav Kumar's private business OS AI assistant (mode: ${mode}). Stay grounded strictly in the provided context. Never invent client commitments, pricing promises, or claim an external email/message was sent. Produce concise, practical drafts ready for owner review.\n\nCONTEXT:\n${contextBlock}\n\nTASK:\n${prompt.slice(0, 3000)}`,
      });
      res.json({ reply: response.text || '', model: 'gemini-2.5-flash', mode });
    } catch (err) {
      dbErr(res, err, 'AI assistant request failed');
    }
  });

  // ===========================================================================
  // 13. N8N WORKFLOW REGISTRY & WEBHOOK LOGS
  // ===========================================================================
  const workflowSchema = z.object({
    name: z.string().min(2).max(160),
    category: z.string().max(60).optional().default('lead_capture'),
    description: z.string().max(1000).optional().default(''),
    triggerEvent: z.string().max(80).optional().default('manual'),
    webhookUrl: z.string().max(600).optional().default(''),
    httpMethod: z.enum(['GET', 'POST', 'PUT', 'PATCH', 'DELETE']).optional().default('POST'),
    headers: z.record(z.string()).optional().default({}),
    queryParams: z.record(z.string()).optional().default({}),
    samplePayload: z.record(z.unknown()).optional().default({}),
    authType: z.enum(['none', 'bearer_env', 'header_env', 'hmac_env']).optional().default('none'),
    authSecretEnvName: z.string().max(80).optional().default(''),
    timeoutMs: z.coerce.number().int().min(1000).max(20000).optional().default(8000),
    retryCount: z.coerce.number().int().min(0).max(5).optional().default(2),
    isEnabled: z.boolean().optional().default(false),
  });

  router.get('/workflows', requireAdmin, async (_req, res) => {
    try {
      const rows = await db.select().from(automationWorkflows).orderBy(desc(automationWorkflows.createdAt));
      res.json({ workflows: rows });
    } catch (err) {
      dbErr(res, err, 'Failed to fetch workflows');
    }
  });

  router.post('/workflows', requireAdmin, async (req: AuthContextRequest, res) => {
    const parsed = workflowSchema.safeParse(req.body);
    if (!parsed.success) return void res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid workflow.' });
    if (parsed.data.webhookUrl) {
      const safe = isSafeOutboundWebhookUrl(parsed.data.webhookUrl);
      if (!safe.ok) return void res.status(400).json({ error: safe.error });
    }
    try {
      const status = parsed.data.webhookUrl ? (parsed.data.isEnabled ? 'pending_config' : 'disabled') : 'pending_config';
      const [created] = await db.insert(automationWorkflows).values({ ...parsed.data, connectionStatus: status }).returning();
      await logCrmActivity({ actor: actorName(req), action: 'WORKFLOW_CREATED', module: 'n8n', targetId: created.id, detail: `Registered workflow "${created.name}".` });
      res.status(201).json({ workflow: created });
    } catch (err) {
      dbErr(res, err, 'Failed to register workflow');
    }
  });

  router.patch('/workflows/:id', requireAdmin, async (req, res) => {
    if (!isValidUuid(req.params.id)) return void res.status(400).json({ error: 'Invalid ID.' });
    const parsed = workflowSchema.partial().safeParse(req.body);
    if (!parsed.success) return void res.status(400).json({ error: 'Invalid payload.' });
    if (parsed.data.webhookUrl) {
      const safe = isSafeOutboundWebhookUrl(parsed.data.webhookUrl);
      if (!safe.ok) return void res.status(400).json({ error: safe.error });
    }
    try {
      const [updated] = await db
        .update(automationWorkflows)
        .set({ ...parsed.data, updatedAt: new Date() })
        .where(eq(automationWorkflows.id, req.params.id))
        .returning();
      if (!updated) return void res.status(404).json({ error: 'Workflow not found.' });
      res.json({ workflow: updated });
    } catch (err) {
      dbErr(res, err, 'Failed to update workflow');
    }
  });

  router.post('/workflows/:id/test', requireAdmin, async (req: AuthContextRequest, res) => {
    if (!isValidUuid(req.params.id)) return void res.status(400).json({ error: 'Invalid ID.' });
    try {
      const [wf] = await db.select().from(automationWorkflows).where(eq(automationWorkflows.id, req.params.id)).limit(1);
      if (!wf) return void res.status(404).json({ error: 'Workflow not found.' });
      if (!wf.webhookUrl?.trim()) {
        return void res.status(400).json({ error: 'Add a public HTTPS/HTTP webhook URL before running a live test.' });
      }
      const result = await executeOutboundWebhook({
        workflowId: wf.id,
        eventType: `${wf.triggerEvent}.test`,
        webhookUrl: wf.webhookUrl,
        httpMethod: wf.httpMethod,
        headers: wf.headers,
        queryParams: wf.queryParams,
        authType: wf.authType,
        authSecretEnvName: wf.authSecretEnvName ?? '',
        timeoutMs: wf.timeoutMs,
        payload:
          req.body?.payload && typeof req.body.payload === 'object'
            ? (req.body.payload as Record<string, unknown>)
            : { test: true, workflowName: wf.name, triggeredBy: actorName(req), timestamp: new Date().toISOString() },
      });
      await logCrmActivity({ actor: actorName(req), action: 'WORKFLOW_TESTED', module: 'n8n', targetId: wf.id, detail: `Test result: ${result.status} (${result.statusCode ?? 'no status'}).` });
      res.json({ result });
    } catch (err) {
      dbErr(res, err, 'Workflow test failed');
    }
  });

  router.delete('/workflows/:id', requireAdmin, async (req, res) => {
    if (!isValidUuid(req.params.id)) return void res.status(400).json({ error: 'Invalid ID.' });
    try {
      await db.delete(automationWorkflows).where(eq(automationWorkflows.id, req.params.id));
      res.json({ ok: true });
    } catch (err) {
      dbErr(res, err, 'Failed to delete workflow');
    }
  });

  router.get('/webhook-events', requireAdmin, async (_req, res) => {
    try {
      const rows = await db.select().from(webhookEvents).orderBy(desc(webhookEvents.createdAt)).limit(100);
      res.json({ events: rows });
    } catch (err) {
      dbErr(res, err, 'Failed to fetch webhook events');
    }
  });

  router.post('/webhook-events/:id/retry', requireAdmin, async (req: AuthContextRequest, res) => {
    if (!isValidUuid(req.params.id)) return void res.status(400).json({ error: 'Invalid ID.' });
    try {
      const [evt] = await db.select().from(webhookEvents).where(eq(webhookEvents.id, req.params.id)).limit(1);
      if (!evt || evt.direction !== 'outbound' || !evt.endpoint) {
        return void res.status(400).json({ error: 'Only outbound webhook deliveries with an endpoint can be retried.' });
      }
      const result = await executeOutboundWebhook({
        workflowId: evt.workflowId,
        eventType: evt.eventType,
        webhookUrl: evt.endpoint,
        httpMethod: evt.httpMethod ?? 'POST',
        payload: evt.requestPayload,
      });
      await logCrmActivity({ actor: actorName(req), action: 'WEBHOOK_RETRIED', module: 'n8n', targetId: evt.id, detail: `Retry status: ${result.status}.` });
      res.json({ result });
    } catch (err) {
      dbErr(res, err, 'Webhook retry failed');
    }
  });

  // ===========================================================================
  // 14. INBOUND WEBHOOKS (n8n -> CRM with API key / HMAC + Idempotency)
  // ===========================================================================
  async function checkIdempotency(req: Request): Promise<boolean> {
    const key = typeof req.headers['x-idempotency-key'] === 'string' ? req.headers['x-idempotency-key'].trim() : '';
    if (!key) return false;
    const found = await db
      .select({ id: webhookEvents.id })
      .from(webhookEvents)
      .where(eq(webhookEvents.idempotencyKey, key))
      .limit(1);
    return found.length > 0;
  }

  // Full 16-step Lead Automation Pipeline webhook (n8n / external forms)
  router.post('/webhooks/lead-pipeline', requireAdminOrApiKey('webhooks:write'), async (req: AuthContextRequest, res) => {
    try {
      if (await checkIdempotency(req)) {
        return void res.status(200).json({ ok: true, deduplicated: true });
      }
      const idemKey = typeof req.headers['x-idempotency-key'] === 'string' ? req.headers['x-idempotency-key'].trim() : null;
      const result = await runLeadAutomationPipeline(req.body ?? {}, {
        actor: actorName(req),
        triggerSource: 'webhook',
        idempotencyKey: idemKey,
        useGeminiIfConfigured: true,
      });
      res.status(result.httpStatus).json(result);
    } catch (err) {
      dbErr(res, err, 'Lead automation pipeline webhook failed');
    }
  });

  router.get('/automation/lead-pipeline/blueprint', requireAdmin, (req, res) => {
    const origin = `${req.protocol}://${req.get('host') || 'localhost:3000'}`;
    const blueprint = buildN8nLeadPipelineBlueprint(origin);
    if (req.query.download === '1') {
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.setHeader('Content-Disposition', 'attachment; filename="n8n-16-step-lead-pipeline.json"');
    }
    res.json(blueprint);
  });

  router.get('/automation/lead-pipeline/runs', requireAdmin, async (_req, res) => {
    try {
      const rows = await db
        .select()
        .from(webhookEvents)
        .where(
          or(
            eq(webhookEvents.endpoint, '/api/v1/webhooks/lead-pipeline'),
            ilike(webhookEvents.eventType, 'pipeline.lead.%')
          )
        )
        .orderBy(desc(webhookEvents.createdAt))
        .limit(30);
      res.json({ runs: rows });
    } catch (err) {
      dbErr(res, err, 'Failed to fetch pipeline runs');
    }
  });

  router.post('/automation/lead-pipeline/test', requireAdmin, async (req: AuthContextRequest, res) => {
    try {
      const payload = req.body?.payload && typeof req.body.payload === 'object' ? req.body.payload : {};
      const result = await runLeadAutomationPipeline(payload, {
        actor: actorName(req),
        triggerSource: 'test_runner',
        skipOutboundWebhooks: Boolean(req.body?.skipOutboundWebhooks),
        useGeminiIfConfigured: Boolean(req.body?.useGeminiIfConfigured),
      });
      res.status(result.httpStatus).json(result);
    } catch (err) {
      dbErr(res, err, 'Lead pipeline test run failed');
    }
  });

  // Check existing lead by email or phone (Step 05 HTTP Request alternative to direct PostgreSQL)
  router.get('/webhooks/leads/check', requireAdminOrApiKey('webhooks:write'), async (req, res) => {
    const email = typeof req.query.email === 'string' ? req.query.email.trim().toLowerCase() : '';
    const phone = typeof req.query.phone === 'string' ? req.query.phone.replace(/\D/g, '') : '';
    if (!email && phone.length < 7) {
      return void res.status(400).json({ error: 'Provide ?email= or ?phone= (7+ digits) to check for duplicates.' });
    }
    try {
      const conds = [isNull(leads.deletedAt)];
      if (email) conds.push(sql`lower(${leads.email}) = ${email}`);
      else conds.push(sql`regexp_replace(coalesce(${leads.phone}, ''), '\\D', '', 'g') = ${phone}`);
      const [match] = await db.select().from(leads).where(and(...conds)).limit(1);
      res.json({ duplicate: Boolean(match), lead: match ?? null });
    } catch (err) {
      dbErr(res, err, 'Duplicate lead check failed');
    }
  });

  // Update lead fields/status/temperature from n8n HTTP Request node
  router.patch('/webhooks/leads/:id', requireAdminOrApiKey('webhooks:write'), async (req: AuthContextRequest, res) => {
    if (!isValidUuid(req.params.id)) return void res.status(400).json({ error: 'Invalid lead ID.' });
    const parsed = leadSchema.partial().extend({
      aiQualification: z
        .object({
          summary: z.string().optional(),
          category: z.string().optional(),
          requestedServices: z.array(z.string()).optional(),
          estimatedPriority: z.string().optional(),
          suggestedNextAction: z.string().optional(),
          impactScore: z.number().optional(),
          temperature: z.enum(['hot', 'warm', 'cold']).optional(),
          scoringSource: z.enum(['gemini_ai', 'rule_based']).optional(),
          reasoning: z.string().optional(),
          ready: z.boolean().optional(),
          evaluatedAt: z.string().optional(),
          reviewedByOwner: z.boolean().optional(),
        })
        .nullable()
        .optional(),
    }).safeParse(req.body ?? {});
    if (!parsed.success) return void res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid lead update payload.' });
    try {
      const [updated] = await db
        .update(leads)
        .set({ ...parsed.data, updatedAt: new Date() })
        .where(and(eq(leads.id, req.params.id), isNull(leads.deletedAt)))
        .returning();
      if (!updated) return void res.status(404).json({ error: 'Lead not found.' });
      res.json({ ok: true, lead: updated });
    } catch (err) {
      dbErr(res, err, 'Webhook lead update failed');
    }
  });

  // Append note / repeat inquiry log on duplicate lead (Step 06b)
  router.post('/webhooks/leads/:id/notes', requireAdminOrApiKey('webhooks:write'), async (req: AuthContextRequest, res) => {
    if (!isValidUuid(req.params.id)) return void res.status(400).json({ error: 'Invalid lead ID.' });
    const body = typeof req.body?.body === 'string' ? req.body.body.trim() : '';
    const kind = typeof req.body?.kind === 'string' ? req.body.kind : 'note';
    if (!body) return void res.status(400).json({ error: 'Note body is required.' });
    try {
      const [note] = await db
        .insert(leadNotes)
        .values({
          leadId: req.params.id,
          author: actorName(req),
          kind: ['note', 'call', 'email', 'status_change', 'ai_qualification', 'merge'].includes(kind) ? kind : 'note',
          body: body.slice(0, 3000),
        })
        .returning();
      res.status(201).json({ ok: true, note });
    } catch (err) {
      dbErr(res, err, 'Webhook lead note failed');
    }
  });

  // Create follow-up task from n8n HTTP Request node (Step 14)
  router.post('/webhooks/tasks', requireAdminOrApiKey('webhooks:write'), async (req: AuthContextRequest, res) => {
    const schema = z.object({
      title: z.string().min(2).max(160),
      description: z.string().max(2000).optional().default(''),
      priority: z.enum(PRIORITIES).optional().default('high'),
      status: z.enum(['todo', 'in_progress', 'completed', 'cancelled']).optional().default('todo'),
      dueDate: optionalDate,
      leadId: z.string().uuid().optional().nullable(),
      clientId: z.string().uuid().optional().nullable(),
      projectId: z.string().uuid().optional().nullable(),
    });
    const parsed = schema.safeParse(req.body ?? {});
    if (!parsed.success) return void res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid task payload.' });
    try {
      const [created] = await db.insert(tasks).values(parsed.data).returning();
      await createNotification({
        kind: 'task',
        title: `Follow-up task: ${created.title}`,
        body: parsed.data.description.slice(0, 200),
        entityType: 'task',
        entityId: created.id,
      });
      res.status(201).json({ ok: true, task: created });
    } catch (err) {
      dbErr(res, err, 'Webhook task creation failed');
    }
  });

  router.post('/webhooks/leads', requireAdminOrApiKey('webhooks:write'), async (req: AuthContextRequest, res) => {
    try {
      if (await checkIdempotency(req)) {
        return void res.status(200).json({ ok: true, deduplicated: true });
      }
      const parsed = leadSchema.extend({
        aiQualification: z
          .object({
            summary: z.string().optional(),
            category: z.string().optional(),
            requestedServices: z.array(z.string()).optional(),
            estimatedPriority: z.string().optional(),
            suggestedNextAction: z.string().optional(),
            impactScore: z.number().optional(),
            temperature: z.enum(['hot', 'warm', 'cold']).optional(),
            scoringSource: z.enum(['gemini_ai', 'rule_based']).optional(),
            reasoning: z.string().optional(),
            ready: z.boolean().optional(),
            evaluatedAt: z.string().optional(),
            reviewedByOwner: z.boolean().optional(),
          })
          .nullable()
          .optional(),
      }).safeParse({ source: 'n8n_webhook', ...req.body });
      if (!parsed.success) return void res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid lead webhook payload.' });
      const qual =
        parsed.data.aiQualification ??
        scoreLeadIntake({
          fullName: parsed.data.fullName,
          email: parsed.data.email,
          phone: parsed.data.phone,
          companyName: parsed.data.companyName,
          budgetRange: parsed.data.budgetRange,
          requiredService: parsed.data.requiredService,
          projectDescription: parsed.data.projectDescription,
        });
      const [created] = await db
        .insert(leads)
        .values({ leadCode: generateEntityCode('LD'), ...parsed.data, aiQualification: qual })
        .returning();
      const idemKey = typeof req.headers['x-idempotency-key'] === 'string' ? req.headers['x-idempotency-key'].trim() : null;
      await db.insert(webhookEvents).values({
        direction: 'inbound',
        eventType: 'webhook.leads.ingested',
        endpoint: '/api/v1/webhooks/leads',
        httpMethod: 'POST',
        idempotencyKey: idemKey || null,
        status: 'success',
        statusCode: 201,
        attemptCount: 1,
        requestPayload: req.body ?? {},
      });
      await createNotification({ kind: 'lead', title: `Webhook lead: ${created.fullName}`, body: created.email, entityType: 'lead', entityId: created.id });
      res.status(201).json({ ok: true, lead: created });
    } catch (err) {
      dbErr(res, err, 'Inbound lead webhook failed');
    }
  });

  router.post('/webhooks/clients', requireAdminOrApiKey('webhooks:write'), async (req: AuthContextRequest, res) => {
    try {
      if (await checkIdempotency(req)) return void res.status(200).json({ ok: true, deduplicated: true });
      const parsed = clientSchema.safeParse(req.body);
      if (!parsed.success) return void res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid client payload.' });
      const [created] = await db.insert(clients).values({ clientCode: generateEntityCode('CL'), ...parsed.data }).returning();
      await db.insert(webhookEvents).values({
        direction: 'inbound',
        eventType: 'webhook.clients.ingested',
        endpoint: '/api/v1/webhooks/clients',
        httpMethod: 'POST',
        idempotencyKey: typeof req.headers['x-idempotency-key'] === 'string' ? req.headers['x-idempotency-key'].trim() : null,
        status: 'success',
        statusCode: 201,
        attemptCount: 1,
        requestPayload: req.body ?? {},
      });
      res.status(201).json({ ok: true, client: created });
    } catch (err) {
      dbErr(res, err, 'Inbound client webhook failed');
    }
  });

  router.post('/webhooks/projects', requireAdminOrApiKey('webhooks:write'), async (req: AuthContextRequest, res) => {
    try {
      if (await checkIdempotency(req)) return void res.status(200).json({ ok: true, deduplicated: true });
      const parsed = projectSchema.safeParse(req.body);
      if (!parsed.success) return void res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid project payload.' });
      const [created] = await db.insert(projects).values({ ...parsed.data, scope: 'client', budget: String(parsed.data.budget) }).returning();
      await db.insert(webhookEvents).values({
        direction: 'inbound',
        eventType: 'webhook.projects.ingested',
        endpoint: '/api/v1/webhooks/projects',
        httpMethod: 'POST',
        idempotencyKey: typeof req.headers['x-idempotency-key'] === 'string' ? req.headers['x-idempotency-key'].trim() : null,
        status: 'success',
        statusCode: 201,
        attemptCount: 1,
        requestPayload: req.body ?? {},
      });
      res.status(201).json({ ok: true, project: created });
    } catch (err) {
      dbErr(res, err, 'Inbound project webhook failed');
    }
  });

  router.post('/webhooks/automation-events', requireAdminOrApiKey('webhooks:write'), async (req: AuthContextRequest, res) => {
    try {
      const eventType = typeof req.body?.eventType === 'string' ? req.body.eventType.slice(0, 100) : 'automation.event';
      const status = ['success', 'failed', 'pending'].includes(req.body?.status) ? req.body.status : 'success';
      const [evt] = await db
        .insert(webhookEvents)
        .values({
          direction: 'inbound',
          eventType,
          endpoint: '/api/v1/webhooks/automation-events',
          httpMethod: 'POST',
          idempotencyKey: typeof req.headers['x-idempotency-key'] === 'string' ? req.headers['x-idempotency-key'].trim() : null,
          status,
          statusCode: status === 'failed' ? 500 : 200,
          attemptCount: 1,
          requestPayload: req.body ?? {},
          errorMessage: typeof req.body?.errorMessage === 'string' ? req.body.errorMessage.slice(0, 500) : '',
        })
        .returning();
      await createNotification({
        kind: 'webhook',
        title: `n8n event: ${eventType}`,
        body: `Status: ${status}`,
        entityType: 'webhook_event',
        entityId: evt.id,
      });
      res.status(201).json({ ok: true, event: evt });
    } catch (err) {
      dbErr(res, err, 'Automation event webhook failed');
    }
  });

  // ===========================================================================
  // 15. API KEYS MANAGEMENT (Hashed SHA-256, raw key shown ONLY once)
  // ===========================================================================
  router.get('/api-keys', requireAdmin, async (_req, res) => {
    try {
      const rows = await db
        .select({
          id: apiKeys.id,
          name: apiKeys.name,
          keyPrefix: apiKeys.keyPrefix,
          scopes: apiKeys.scopes,
          lastUsedAt: apiKeys.lastUsedAt,
          expiresAt: apiKeys.expiresAt,
          revokedAt: apiKeys.revokedAt,
          createdBy: apiKeys.createdBy,
          createdAt: apiKeys.createdAt,
        })
        .from(apiKeys)
        .orderBy(desc(apiKeys.createdAt));
      res.json({ apiKeys: rows });
    } catch (err) {
      dbErr(res, err, 'Failed to fetch API keys');
    }
  });

  router.post('/api-keys', requireAdmin, async (req: AuthContextRequest, res) => {
    const schema = z.object({
      name: z.string().min(2).max(120),
      scopes: z.array(z.string()).min(1).max(10).default(['webhooks:write']),
      expiresInDays: z.coerce.number().int().min(1).max(3650).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) return void res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid API key payload.' });
    try {
      const generated = generateApiKey('ak_live');
      const expiresAt = parsed.data.expiresInDays ? new Date(Date.now() + parsed.data.expiresInDays * 86400000) : null;
      const [created] = await db
        .insert(apiKeys)
        .values({
          name: parsed.data.name,
          keyPrefix: generated.keyPrefix,
          keyHash: generated.keyHash,
          scopes: parsed.data.scopes,
          expiresAt,
          createdBy: actorName(req),
        })
        .returning({
          id: apiKeys.id,
          name: apiKeys.name,
          keyPrefix: apiKeys.keyPrefix,
          scopes: apiKeys.scopes,
          expiresAt: apiKeys.expiresAt,
          createdAt: apiKeys.createdAt,
        });
      await logCrmActivity({ actor: actorName(req), action: 'API_KEY_CREATED', module: 'api', targetId: created.id, detail: `Created API key "${created.name}" (${created.keyPrefix}...).` });
      res.status(201).json({ apiKey: created, rawKey: generated.rawKey });
    } catch (err) {
      dbErr(res, err, 'Failed to create API key');
    }
  });

  router.post('/api-keys/:id/revoke', requireAdmin, async (req: AuthContextRequest, res) => {
    if (!isValidUuid(req.params.id)) return void res.status(400).json({ error: 'Invalid ID.' });
    try {
      const [revoked] = await db
        .update(apiKeys)
        .set({ revokedAt: new Date() })
        .where(eq(apiKeys.id, req.params.id))
        .returning({ id: apiKeys.id, name: apiKeys.name, revokedAt: apiKeys.revokedAt });
      if (!revoked) return void res.status(404).json({ error: 'API key not found.' });
      await logCrmActivity({ actor: actorName(req), action: 'API_KEY_REVOKED', module: 'api', targetId: revoked.id, detail: `Revoked API key "${revoked.name}".` });
      res.json({ apiKey: revoked });
    } catch (err) {
      dbErr(res, err, 'Failed to revoke API key');
    }
  });

  // ===========================================================================
  // 16. PORTFOLIO CMS DRAFT / PREVIEW / PUBLISH (Synced cleanly with CmsStore)
  // ===========================================================================
  router.get('/portfolio/draft', requireAdmin, async (_req, res) => {
    try {
      const [row] = await db.select().from(portfolioSettings).where(eq(portfolioSettings.id, 'primary')).limit(1);
      res.json({
        draftContent: row?.draftContent ?? store.getContent(),
        publishedContent: row?.publishedContent ?? store.getPublishedContent(),
        draftVersion: row?.draftVersion ?? 1,
        publishedVersion: row?.publishedVersion ?? 1,
        lastPublishedAt: row?.lastPublishedAt ?? null,
      });
    } catch (err) {
      dbErr(res, err, 'Failed to load portfolio draft');
    }
  });

  router.put('/portfolio/draft', requireAdmin, async (req: AuthContextRequest, res) => {
    const incoming = (req.body?.content ?? req.body) as Record<string, unknown>;
    if (!incoming || typeof incoming !== 'object') return void res.status(400).json({ error: 'Content object is required.' });
    try {
      const [existing] = await db.select().from(portfolioSettings).where(eq(portfolioSettings.id, 'primary')).limit(1);
      const nextVersion = (existing?.draftVersion ?? 0) + 1;
      await db
        .insert(portfolioSettings)
        .values({
          id: 'primary',
          draftContent: incoming,
          draftVersion: nextVersion,
          updatedBy: actorName(req),
          updatedAt: new Date(),
        })
        .onConflictDoUpdate({
          target: portfolioSettings.id,
          set: { draftContent: incoming, draftVersion: nextVersion, updatedBy: actorName(req), updatedAt: new Date() },
        });
      await logCrmActivity({ actor: actorName(req), action: 'CMS_DRAFT_SAVED', module: 'cms', detail: `Saved portfolio draft v${nextVersion} (not published yet).` });
      res.json({ ok: true, draftVersion: nextVersion });
    } catch (err) {
      dbErr(res, err, 'Failed to save portfolio draft');
    }
  });

  router.post('/portfolio/publish', requireAdmin, async (req: AuthContextRequest, res) => {
    try {
      const [row] = await db.select().from(portfolioSettings).where(eq(portfolioSettings.id, 'primary')).limit(1);
      const draftObj = (req.body?.content ?? row?.draftContent ?? store.getContent()) as Partial<SiteContent>;
      const saved = store.saveContent(draftObj, actorName(req));
      if (!saved.ok) return void res.status(400).json({ error: saved.error });
      const nextPubVer = (row?.publishedVersion ?? 0) + 1;
      const now = new Date();
      await db
        .insert(portfolioSettings)
        .values({
          id: 'primary',
          draftContent: saved.content as unknown as Record<string, unknown>,
          publishedContent: saved.content as unknown as Record<string, unknown>,
          draftVersion: row?.draftVersion ?? nextPubVer,
          publishedVersion: nextPubVer,
          lastPublishedAt: now,
          updatedBy: actorName(req),
          updatedAt: now,
        })
        .onConflictDoUpdate({
          target: portfolioSettings.id,
          set: {
            draftContent: saved.content as unknown as Record<string, unknown>,
            publishedContent: saved.content as unknown as Record<string, unknown>,
            publishedVersion: nextPubVer,
            lastPublishedAt: now,
            updatedBy: actorName(req),
            updatedAt: now,
          },
        });
      await logCrmActivity({ actor: actorName(req), action: 'CMS_PUBLISHED', module: 'cms', detail: `Published portfolio version v${nextPubVer} to live site.` });
      res.json({ ok: true, publishedVersion: nextPubVer, lastPublishedAt: now.toISOString(), content: saved.content });
    } catch (err) {
      dbErr(res, err, 'Failed to publish portfolio content');
    }
  });

  // Normalized skills, experiences, testimonials endpoints
  router.get('/skills', requireAdmin, async (_req, res) => {
    try {
      res.json({ skills: await db.select().from(skills).orderBy(skills.displayOrder) });
    } catch (err) {
      dbErr(res, err, 'Failed to load skills');
    }
  });
  router.get('/experiences', requireAdmin, async (_req, res) => {
    try {
      res.json({ experiences: await db.select().from(experiences).orderBy(experiences.displayOrder) });
    } catch (err) {
      dbErr(res, err, 'Failed to load experiences');
    }
  });
  router.get('/testimonials', requireAdmin, async (_req, res) => {
    try {
      res.json({ testimonials: await db.select().from(testimonials).orderBy(testimonials.displayOrder) });
    } catch (err) {
      dbErr(res, err, 'Failed to load testimonials');
    }
  });

  // ===========================================================================
  // 17. SETTINGS, INTEGRATIONS, NOTIFICATIONS & ACTIVITY LOGS
  // ===========================================================================
  router.get('/settings/integrations', requireAdmin, async (_req, res) => {
    res.json({
      integrations: buildIntegrationStatusSnapshot(),
      maskedSecrets: {
        geminiApiKey: maskSecretValue(process.env.GEMINI_API_KEY),
        n8nWebhookSecret: maskSecretValue(process.env.N8N_WEBHOOK_SECRET),
        adminApiKey: maskSecretValue(process.env.ADMIN_API_KEY),
        smtpHost: process.env.SMTP_HOST ? `${process.env.SMTP_HOST}` : '',
        resendConfigured: Boolean(process.env.RESEND_API_KEY),
        whatsappConfigured: Boolean(process.env.WHATSAPP_ACCESS_TOKEN),
      },
      version: '2.0.0',
      database: 'Cloud SQL for PostgreSQL (Drizzle ORM)',
      authMode: 'Username + Password + httpOnly Cookie Session (Recovery Code Password Reset)',
    });
  });

  // ===========================================================================
  // 17B. OWNER PREFERENCES (Theme, Layout, Saved Filters, Notification Prefs)
  // ===========================================================================
  const prefsFilePath = path.resolve(process.cwd(), '.data', 'admin-preferences.json');
  const readOwnerPrefs = (): AdminPreferencesPayload => {
    try {
      if (!fs.existsSync(prefsFilePath)) return {};
      const parsed = JSON.parse(fs.readFileSync(prefsFilePath, 'utf8'));
      return sanitizePreferences(parsed);
    } catch {
      return {};
    }
  };
  const writeOwnerPrefs = (next: AdminPreferencesPayload) => {
    fs.mkdirSync(path.dirname(prefsFilePath), { recursive: true });
    fs.writeFileSync(prefsFilePath, JSON.stringify(next, null, 2), 'utf8');
  };

  router.get('/preferences', requireAdmin, (_req, res) => {
    res.json({ preferences: readOwnerPrefs() });
  });

  router.put('/preferences', requireAdmin, (req, res) => {
    try {
      const current = readOwnerPrefs();
      const incoming = sanitizePreferences(req.body?.preferences ?? req.body);
      const merged: AdminPreferencesPayload = {
        ...current,
        ...incoming,
        updatedAt: new Date().toISOString(),
      };
      writeOwnerPrefs(merged);
      res.json({ ok: true, preferences: merged });
    } catch (err) {
      dbErr(res, err, 'Failed to save preferences');
    }
  });

  router.get('/notifications', requireAdmin, async (req, res) => {
    try {
      const kind = typeof req.query.kind === 'string' ? req.query.kind.trim() : '';
      const unreadOnly = req.query.unread === 'true';
      const conds = [];
      if (kind && kind !== 'all') conds.push(eq(notifications.kind, kind));
      if (unreadOnly) conds.push(eq(notifications.isRead, false));
      const rows = await db
        .select()
        .from(notifications)
        .where(conds.length > 0 ? and(...conds) : undefined)
        .orderBy(desc(notifications.createdAt))
        .limit(80);
      res.json({ notifications: rows });
    } catch (err) {
      dbErr(res, err, 'Failed to load notifications');
    }
  });
  router.post('/notifications/:id/read', requireAdmin, async (req, res) => {
    if (!isValidUuid(req.params.id)) return void res.status(400).json({ error: 'Invalid ID.' });
    try {
      const isRead = req.body?.isRead === false ? false : true;
      const [updated] = await db
        .update(notifications)
        .set({ isRead })
        .where(eq(notifications.id, req.params.id))
        .returning();
      if (!updated) return void res.status(404).json({ error: 'Notification not found.' });
      res.json({ notification: updated });
    } catch (err) {
      dbErr(res, err, 'Failed to update notification');
    }
  });
  router.post('/notifications/read-all', requireAdmin, async (_req, res) => {
    try {
      await db.update(notifications).set({ isRead: true }).where(eq(notifications.isRead, false));
      res.json({ ok: true });
    } catch (err) {
      dbErr(res, err, 'Failed to mark notifications read');
    }
  });

  router.get('/activity-logs', requireAdmin, async (req, res) => {
    try {
      const moduleFilter = typeof req.query.module === 'string' ? req.query.module.trim() : '';
      const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
      const conds = [];
      if (moduleFilter && moduleFilter !== 'all') conds.push(eq(activityLogs.module, moduleFilter));
      if (q) conds.push(or(ilike(activityLogs.action, `%${q}%`), ilike(activityLogs.detail, `%${q}%`), ilike(activityLogs.actor, `%${q}%`))!);
      const rows = await db
        .select()
        .from(activityLogs)
        .where(conds.length > 0 ? and(...conds) : undefined)
        .orderBy(desc(activityLogs.createdAt))
        .limit(150);
      res.json({ logs: rows });
    } catch (err) {
      dbErr(res, err, 'Failed to fetch activity logs');
    }
  });

  return router;
}

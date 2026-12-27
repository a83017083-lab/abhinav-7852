import crypto from 'node:crypto';
import { and, desc, eq, isNull, sql } from 'drizzle-orm';
import { Router, type NextFunction, type Request, type RequestHandler, type Response } from 'express';
import { z } from 'zod';
import { db } from '../db/index.ts';
import {
  adminUsers,
  campaigns,
  clientRequests,
  expenses,
  projects,
  retainers,
  tasks,
  teamMembers,
} from '../db/schema.ts';
import { hashPassword, validatePasswordStrength, validateUsername } from './adminAuth.ts';
import { generateEntityCode, PRIORITIES } from './crmHelpers.ts';
import { createNotification, logCrmActivity } from './crmService.ts';
import { canAccessModule, CRM_ROLES, normalizeCrmRole, type CrmRole } from './rbac.ts';

interface AuthReq extends Request {
  adminUser?: { username: string; role: CrmRole; displayName: string; jti: string; exp: number };
}

function isUuid(id: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);
}

function dbErr(res: Response, err: unknown, label: string): void {
  console.error(`[CRM Modules] ${label}:`, err);
  res.status(500).json({ error: `${label}. Please try again.` });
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

export function createCrmModulesRouter(requireAdmin: RequestHandler): Router {
  const router = Router();
  router.use(requireAdmin, (req: AuthReq, res: Response, next: NextFunction) => {
    const role = normalizeCrmRole(req.adminUser?.role);
    if (!role) {
      res.status(403).json({ error: 'Invalid session role.' });
      return;
    }
    if (req.adminUser) req.adminUser.role = role;
    next();
  });

  const requireMod = (mod: string): RequestHandler => {
    return (req: AuthReq, res: Response, next: NextFunction) => {
      const role = normalizeCrmRole(req.adminUser?.role);
      if (!role || !canAccessModule(role, mod)) {
        res.status(403).json({ error: `Your role does not have access to ${mod}.` });
        return;
      }
      next();
    };
  };

  const requireOwner: RequestHandler = (req: AuthReq, res: Response, next: NextFunction) => {
    if (normalizeCrmRole(req.adminUser?.role) !== 'owner') {
      res.status(403).json({ error: 'Only the Owner account can perform this action.' });
      return;
    }
    next();
  };

  const actor = (req: AuthReq) => req.adminUser?.username || 'admin';
  const roleOf = (req: AuthReq): CrmRole => normalizeCrmRole(req.adminUser?.role)!;

  // ===========================================================================
  // 1. TEAM DIRECTORY & WORKLOAD
  // ===========================================================================
  const teamMemberSchema = z.object({
    fullName: z.string().min(2).max(120),
    email: z.string().email().max(160),
    phone: z.string().max(40).optional().default(''),
    role: z.enum(['owner', 'account_manager', 'team_member', 'finance']).optional().default('team_member'),
    jobTitle: z.string().max(100).optional().default(''),
    department: z.string().max(80).optional().default('Delivery'),
    status: z.enum(['active', 'inactive', 'on_leave']).optional().default('active'),
    capacityHoursPerWeek: z.coerce.number().int().min(1).max(100).optional().default(40),
    skills: z.array(z.string().max(50)).max(20).optional().default([]),
    notes: z.string().max(2000).optional().default(''),
  });

  // Read-only dropdown list accessible to all roles for assignment UI
  router.get('/team-members/directory', async (_req, res) => {
    try {
      const rows = await db
        .select({
          id: teamMembers.id,
          fullName: teamMembers.fullName,
          role: teamMembers.role,
          jobTitle: teamMembers.jobTitle,
          status: teamMembers.status,
        })
        .from(teamMembers)
        .where(isNull(teamMembers.deletedAt))
        .orderBy(teamMembers.fullName);
      res.json({ members: rows });
    } catch (err) {
      dbErr(res, err, 'Failed to load team directory');
    }
  });

  router.get('/team-members', requireMod('team'), async (_req, res) => {
    try {
      const [members, allTasks, allProjects, allRequests] = await Promise.all([
        db.select().from(teamMembers).where(isNull(teamMembers.deletedAt)).orderBy(desc(teamMembers.createdAt)),
        db.select().from(tasks).where(isNull(tasks.deletedAt)),
        db.select().from(projects).where(isNull(projects.deletedAt)),
        db.select().from(clientRequests).where(isNull(clientRequests.deletedAt)),
      ]);

      const enriched = members.map((m) => {
        const openTasks = allTasks.filter(
          (t) => (t.assignedToId === m.id || t.assignedToName === m.fullName) && !['completed', 'cancelled'].includes(t.status)
        ).length;
        const completedTasks = allTasks.filter(
          (t) => (t.assignedToId === m.id || t.assignedToName === m.fullName) && t.status === 'completed'
        ).length;
        const activeProjects = allProjects.filter(
          (p) =>
            (Array.isArray(p.assignedTeamMemberIds) && p.assignedTeamMemberIds.includes(m.id)) ||
            p.leadOwnerName === m.fullName
        ).length;
        const openRequests = allRequests.filter(
          (r) => r.assignedToId === m.id && !['resolved', 'closed'].includes(r.status)
        ).length;
        return {
          ...m,
          workload: { openTasks, completedTasks, activeProjects, openRequests },
        };
      });

      res.json({ teamMembers: enriched });
    } catch (err) {
      dbErr(res, err, 'Failed to load team members');
    }
  });

  router.post('/team-members', requireOwner, async (req: AuthReq, res) => {
    const parsed = teamMemberSchema.safeParse(req.body ?? {});
    if (!parsed.success) return void res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid team member.' });
    try {
      const [created] = await db.insert(teamMembers).values(parsed.data).returning();
      await logCrmActivity({ actor: actor(req), action: 'TEAM_MEMBER_ADDED', module: 'team', targetId: created.id, detail: `Added team member ${created.fullName} (${created.role}).` });
      res.status(201).json({ teamMember: created });
    } catch (err) {
      dbErr(res, err, 'Failed to add team member');
    }
  });

  router.patch('/team-members/:id', requireOwner, async (req: AuthReq, res) => {
    if (!isUuid(req.params.id)) return void res.status(400).json({ error: 'Invalid ID.' });
    const parsed = teamMemberSchema.partial().safeParse(req.body ?? {});
    if (!parsed.success) return void res.status(400).json({ error: 'Invalid payload.' });
    try {
      const [updated] = await db
        .update(teamMembers)
        .set({ ...parsed.data, updatedAt: new Date() })
        .where(and(eq(teamMembers.id, req.params.id), isNull(teamMembers.deletedAt)))
        .returning();
      if (!updated) return void res.status(404).json({ error: 'Team member not found.' });
      res.json({ teamMember: updated });
    } catch (err) {
      dbErr(res, err, 'Failed to update team member');
    }
  });

  router.delete('/team-members/:id', requireOwner, async (req: AuthReq, res) => {
    if (!isUuid(req.params.id)) return void res.status(400).json({ error: 'Invalid ID.' });
    try {
      await db.update(teamMembers).set({ deletedAt: new Date(), updatedAt: new Date() }).where(eq(teamMembers.id, req.params.id));
      res.json({ ok: true });
    } catch (err) {
      dbErr(res, err, 'Failed to delete team member');
    }
  });

  // Owner-only Team Login Accounts (role-scoped bcryptjs credentials in admin_users)
  router.get('/team/accounts', requireOwner, async (_req, res) => {
    try {
      const rows = await db
        .select({
          id: adminUsers.id,
          username: adminUsers.username,
          email: adminUsers.email,
          displayName: adminUsers.displayName,
          role: adminUsers.role,
          department: adminUsers.department,
          phone: adminUsers.phone,
          isActive: adminUsers.isActive,
          createdAt: adminUsers.createdAt,
        })
        .from(adminUsers)
        .orderBy(desc(adminUsers.createdAt));
      res.json({ accounts: rows });
    } catch (err) {
      dbErr(res, err, 'Failed to load team login accounts');
    }
  });

  router.post('/team/accounts', requireOwner, async (req: AuthReq, res) => {
    const schema = z.object({
      username: z.string().min(3).max(40),
      password: z.string().min(10).max(128),
      displayName: z.string().min(2).max(100),
      email: z.string().email().max(160).optional().or(z.literal('')),
      role: z.enum(['account_manager', 'team_member', 'finance']),
      department: z.string().max(80).optional().default(''),
      phone: z.string().max(40).optional().default(''),
    });
    const parsed = schema.safeParse(req.body ?? {});
    if (!parsed.success) return void res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid account details.' });

    const uErr = validateUsername(parsed.data.username);
    if (uErr) return void res.status(400).json({ error: uErr });
    const pErr = validatePasswordStrength(parsed.data.password);
    if (pErr) return void res.status(400).json({ error: pErr });

    try {
      const envOwner = (process.env.ADMIN_USERNAME || '').trim().toLowerCase();
      if (envOwner && parsed.data.username.trim().toLowerCase() === envOwner) {
        return void res.status(409).json({ error: 'Username collides with primary Owner account.' });
      }
      const [exists] = await db
        .select({ id: adminUsers.id })
        .from(adminUsers)
        .where(sql`lower(${adminUsers.username}) = ${parsed.data.username.toLowerCase()}`)
        .limit(1);
      if (exists) return void res.status(409).json({ error: 'Username already exists.' });

      const [created] = await db
        .insert(adminUsers)
        .values({
          username: parsed.data.username.trim(),
          email: parsed.data.email || null,
          displayName: parsed.data.displayName.trim(),
          role: parsed.data.role,
          department: parsed.data.department,
          phone: parsed.data.phone,
          passwordHash: hashPassword(parsed.data.password),
          totpSecret: 'DISABLED',
          isActive: true,
          tokenVersion: 1,
        })
        .returning({
          id: adminUsers.id,
          username: adminUsers.username,
          email: adminUsers.email,
          displayName: adminUsers.displayName,
          role: adminUsers.role,
          department: adminUsers.department,
          isActive: adminUsers.isActive,
          createdAt: adminUsers.createdAt,
        });

      await logCrmActivity({
        actor: actor(req),
        action: 'TEAM_ACCOUNT_CREATED',
        module: 'team',
        targetId: created.id,
        detail: `Created ${created.role} login account "${created.username}".`,
      });
      res.status(201).json({ account: created });
    } catch (err) {
      dbErr(res, err, 'Failed to create team account');
    }
  });

  router.patch('/team/accounts/:id', requireOwner, async (req: AuthReq, res) => {
    if (!isUuid(req.params.id)) return void res.status(400).json({ error: 'Invalid ID.' });
    try {
      const [existing] = await db.select().from(adminUsers).where(eq(adminUsers.id, req.params.id)).limit(1);
      if (!existing) return void res.status(404).json({ error: 'Account not found.' });
      if (existing.role === 'owner' && req.body?.isActive === false) {
        return void res.status(403).json({ error: 'Cannot disable an Owner account.' });
      }
      const patch: Record<string, unknown> = { updatedAt: new Date() };
      let revokeSessions = false;
      if (typeof req.body?.isActive === 'boolean') {
        patch.isActive = req.body.isActive;
        if (!req.body.isActive) revokeSessions = true;
      }
      if (typeof req.body?.role === 'string' && CRM_ROLES.includes(req.body.role as CrmRole) && req.body.role !== 'owner' && existing.role !== 'owner') {
        patch.role = req.body.role;
        revokeSessions = true;
      }
      if (typeof req.body?.newPassword === 'string' && req.body.newPassword.length > 0) {
        const pErr = validatePasswordStrength(req.body.newPassword);
        if (pErr) return void res.status(400).json({ error: pErr });
        patch.passwordHash = hashPassword(req.body.newPassword);
        revokeSessions = true;
      }
      if (revokeSessions) {
        patch.tokenVersion = (existing.tokenVersion ?? 1) + 1;
      }
      const [updated] = await db
        .update(adminUsers)
        .set(patch)
        .where(eq(adminUsers.id, req.params.id))
        .returning({
          id: adminUsers.id,
          username: adminUsers.username,
          displayName: adminUsers.displayName,
          role: adminUsers.role,
          isActive: adminUsers.isActive,
        });
      await logCrmActivity({
        actor: actor(req),
        action: 'TEAM_ACCOUNT_UPDATED',
        module: 'team',
        targetId: updated.id,
        detail: `Updated team account "${updated.username}"${revokeSessions ? ' (active sessions invalidated)' : ''}.`,
      });
      res.json({ account: updated, sessionsInvalidated: revokeSessions });
    } catch (err) {
      dbErr(res, err, 'Failed to update account');
    }
  });

  // ===========================================================================
  // 2. RETAINERS (Finance Module)
  // ===========================================================================
  const retainerSchema = z.object({
    clientId: z.string().uuid().optional().nullable(),
    title: z.string().min(2).max(160),
    monthlyAmount: z.coerce.number().min(0).max(100000000),
    currency: z.enum(['INR', 'USD']).optional().default('INR'),
    billingCycle: z.enum(['monthly', 'quarterly', 'annual']).optional().default('monthly'),
    status: z.enum(['active', 'renewing', 'paused', 'cancelled']).optional().default('active'),
    startDate: optionalDate,
    renewalDate: optionalDate,
    includedHours: z.coerce.number().int().min(0).max(1000).optional().default(20),
    usedHours: z.coerce.number().int().min(0).max(1000).optional().default(0),
    notes: z.string().max(2000).optional().default(''),
  });

  router.get('/retainers', requireMod('invoices'), async (_req, res) => {
    try {
      const rows = await db.select().from(retainers).where(isNull(retainers.deletedAt)).orderBy(desc(retainers.createdAt));
      res.json({ retainers: rows });
    } catch (err) {
      dbErr(res, err, 'Failed to load retainers');
    }
  });

  router.post('/retainers', requireMod('invoices'), async (req: AuthReq, res) => {
    const parsed = retainerSchema.safeParse(req.body ?? {});
    if (!parsed.success) return void res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid retainer.' });
    try {
      const [created] = await db
        .insert(retainers)
        .values({ ...parsed.data, monthlyAmount: String(parsed.data.monthlyAmount) })
        .returning();
      await logCrmActivity({ actor: actor(req), action: 'RETAINER_CREATED', module: 'invoices', targetId: created.id, detail: `Added retainer "${created.title}".` });
      res.status(201).json({ retainer: created });
    } catch (err) {
      dbErr(res, err, 'Failed to create retainer');
    }
  });

  router.patch('/retainers/:id', requireMod('invoices'), async (req: AuthReq, res) => {
    if (!isUuid(req.params.id)) return void res.status(400).json({ error: 'Invalid ID.' });
    const parsed = retainerSchema.partial().safeParse(req.body ?? {});
    if (!parsed.success) return void res.status(400).json({ error: 'Invalid payload.' });
    try {
      const patch: Record<string, unknown> = { ...parsed.data, updatedAt: new Date() };
      if (parsed.data.monthlyAmount !== undefined) patch.monthlyAmount = String(parsed.data.monthlyAmount);
      const [updated] = await db.update(retainers).set(patch).where(eq(retainers.id, req.params.id)).returning();
      if (!updated) return void res.status(404).json({ error: 'Retainer not found.' });
      res.json({ retainer: updated });
    } catch (err) {
      dbErr(res, err, 'Failed to update retainer');
    }
  });

  router.delete('/retainers/:id', requireMod('invoices'), async (req, res) => {
    if (!isUuid(req.params.id)) return void res.status(400).json({ error: 'Invalid ID.' });
    try {
      await db.update(retainers).set({ deletedAt: new Date() }).where(eq(retainers.id, req.params.id));
      res.json({ ok: true });
    } catch (err) {
      dbErr(res, err, 'Failed to delete retainer');
    }
  });

  // ===========================================================================
  // 3. EXPENSES (Finance Module)
  // ===========================================================================
  const expenseSchema = z.object({
    title: z.string().min(2).max(160),
    category: z.string().max(80).optional().default('Operations'),
    vendor: z.string().max(120).optional().default(''),
    amount: z.coerce.number().min(0).max(100000000),
    currency: z.enum(['INR', 'USD']).optional().default('INR'),
    incurredAt: optionalDate,
    status: z.enum(['recorded', 'approved', 'reimbursed']).optional().default('recorded'),
    notes: z.string().max(2000).optional().default(''),
  });

  router.get('/expenses', requireMod('invoices'), async (_req, res) => {
    try {
      const rows = await db.select().from(expenses).where(isNull(expenses.deletedAt)).orderBy(desc(expenses.incurredAt));
      res.json({ expenses: rows });
    } catch (err) {
      dbErr(res, err, 'Failed to load expenses');
    }
  });

  router.post('/expenses', requireMod('invoices'), async (req: AuthReq, res) => {
    const parsed = expenseSchema.safeParse(req.body ?? {});
    if (!parsed.success) return void res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid expense.' });
    try {
      const [created] = await db
        .insert(expenses)
        .values({
          ...parsed.data,
          amount: String(parsed.data.amount),
          incurredAt: parsed.data.incurredAt ?? new Date(),
        })
        .returning();
      await logCrmActivity({ actor: actor(req), action: 'EXPENSE_RECORDED', module: 'invoices', targetId: created.id, detail: `Recorded expense "${created.title}" (${created.currency} ${parsed.data.amount}).` });
      res.status(201).json({ expense: created });
    } catch (err) {
      dbErr(res, err, 'Failed to record expense');
    }
  });

  router.patch('/expenses/:id', requireMod('invoices'), async (req, res) => {
    if (!isUuid(req.params.id)) return void res.status(400).json({ error: 'Invalid ID.' });
    const parsed = expenseSchema.partial().safeParse(req.body ?? {});
    if (!parsed.success) return void res.status(400).json({ error: 'Invalid payload.' });
    try {
      const patch: Record<string, unknown> = { ...parsed.data, updatedAt: new Date() };
      if (parsed.data.amount !== undefined) patch.amount = String(parsed.data.amount);
      if (parsed.data.incurredAt === null) delete patch.incurredAt;
      const [updated] = await db.update(expenses).set(patch).where(eq(expenses.id, req.params.id)).returning();
      if (!updated) return void res.status(404).json({ error: 'Expense not found.' });
      res.json({ expense: updated });
    } catch (err) {
      dbErr(res, err, 'Failed to update expense');
    }
  });

  router.delete('/expenses/:id', requireMod('invoices'), async (req, res) => {
    if (!isUuid(req.params.id)) return void res.status(400).json({ error: 'Invalid ID.' });
    try {
      await db.update(expenses).set({ deletedAt: new Date() }).where(eq(expenses.id, req.params.id));
      res.json({ ok: true });
    } catch (err) {
      dbErr(res, err, 'Failed to delete expense');
    }
  });

  // ===========================================================================
  // 4. CAMPAIGNS
  // ===========================================================================
  const campaignSchema = z.object({
    clientId: z.string().uuid().optional().nullable(),
    name: z.string().min(2).max(160),
    channel: z.string().max(60).optional().default('Organic'),
    status: z.enum(['planning', 'active', 'paused', 'completed']).optional().default('active'),
    budget: z.coerce.number().min(0).max(100000000).optional().default(0),
    spend: z.coerce.number().min(0).max(100000000).optional().default(0),
    currency: z.enum(['INR', 'USD']).optional().default('INR'),
    leadsGenerated: z.coerce.number().int().min(0).max(1000000).optional().default(0),
    conversions: z.coerce.number().int().min(0).max(1000000).optional().default(0),
    revenueAttributed: z.coerce.number().min(0).max(100000000).optional().default(0),
    startDate: optionalDate,
    endDate: optionalDate,
    notes: z.string().max(2000).optional().default(''),
  });

  router.get('/campaigns', requireMod('campaigns'), async (_req, res) => {
    try {
      const rows = await db.select().from(campaigns).where(isNull(campaigns.deletedAt)).orderBy(desc(campaigns.createdAt));
      res.json({ campaigns: rows });
    } catch (err) {
      dbErr(res, err, 'Failed to load campaigns');
    }
  });

  router.post('/campaigns', requireMod('campaigns'), async (req: AuthReq, res) => {
    const parsed = campaignSchema.safeParse(req.body ?? {});
    if (!parsed.success) return void res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid campaign.' });
    try {
      const [created] = await db
        .insert(campaigns)
        .values({
          ...parsed.data,
          budget: String(parsed.data.budget),
          spend: String(parsed.data.spend),
          revenueAttributed: String(parsed.data.revenueAttributed),
        })
        .returning();
      await logCrmActivity({ actor: actor(req), action: 'CAMPAIGN_CREATED', module: 'campaigns', targetId: created.id, detail: `Created campaign "${created.name}".` });
      res.status(201).json({ campaign: created });
    } catch (err) {
      dbErr(res, err, 'Failed to create campaign');
    }
  });

  router.patch('/campaigns/:id', requireMod('campaigns'), async (req, res) => {
    if (!isUuid(req.params.id)) return void res.status(400).json({ error: 'Invalid ID.' });
    const parsed = campaignSchema.partial().safeParse(req.body ?? {});
    if (!parsed.success) return void res.status(400).json({ error: 'Invalid payload.' });
    try {
      const patch: Record<string, unknown> = { ...parsed.data, updatedAt: new Date() };
      if (parsed.data.budget !== undefined) patch.budget = String(parsed.data.budget);
      if (parsed.data.spend !== undefined) patch.spend = String(parsed.data.spend);
      if (parsed.data.revenueAttributed !== undefined) patch.revenueAttributed = String(parsed.data.revenueAttributed);
      const [updated] = await db.update(campaigns).set(patch).where(eq(campaigns.id, req.params.id)).returning();
      if (!updated) return void res.status(404).json({ error: 'Campaign not found.' });
      res.json({ campaign: updated });
    } catch (err) {
      dbErr(res, err, 'Failed to update campaign');
    }
  });

  router.delete('/campaigns/:id', requireMod('campaigns'), async (req, res) => {
    if (!isUuid(req.params.id)) return void res.status(400).json({ error: 'Invalid ID.' });
    try {
      await db.update(campaigns).set({ deletedAt: new Date() }).where(eq(campaigns.id, req.params.id));
      res.json({ ok: true });
    } catch (err) {
      dbErr(res, err, 'Failed to delete campaign');
    }
  });

  // ===========================================================================
  // 5. CLIENT REQUESTS & COMMENTS
  // ===========================================================================
  const requestSchema = z.object({
    clientId: z.string().uuid().optional().nullable(),
    projectId: z.string().uuid().optional().nullable(),
    title: z.string().min(2).max(180),
    description: z.string().max(4000).optional().default(''),
    category: z.string().max(80).optional().default('General'),
    status: z.enum(['open', 'in_progress', 'waiting_client', 'resolved', 'closed']).optional().default('open'),
    priority: z.enum(PRIORITIES).optional().default('medium'),
    assignedToId: z.string().uuid().optional().nullable(),
    assignedToName: z.string().max(120).optional().default(''),
    dueDate: optionalDate,
  });

  router.get('/client-requests', requireMod('client-requests'), async (_req, res) => {
    try {
      const rows = await db
        .select()
        .from(clientRequests)
        .where(isNull(clientRequests.deletedAt))
        .orderBy(desc(clientRequests.createdAt));
      res.json({ requests: rows });
    } catch (err) {
      dbErr(res, err, 'Failed to load client requests');
    }
  });

  router.post('/client-requests', requireMod('client-requests'), async (req: AuthReq, res) => {
    const parsed = requestSchema.safeParse(req.body ?? {});
    if (!parsed.success) return void res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid request.' });
    try {
      const [created] = await db
        .insert(clientRequests)
        .values({ ticketCode: generateEntityCode('REQ'), ...parsed.data })
        .returning();
      await createNotification({
        kind: 'request',
        title: `Client request: ${created.ticketCode}`,
        body: created.title,
        entityType: 'client_request',
        entityId: created.id,
      });
      await logCrmActivity({ actor: actor(req), action: 'REQUEST_CREATED', module: 'client-requests', targetId: created.id, detail: `Created ticket ${created.ticketCode}: ${created.title}.` });
      res.status(201).json({ request: created });
    } catch (err) {
      dbErr(res, err, 'Failed to create client request');
    }
  });

  router.patch('/client-requests/:id', requireMod('client-requests'), async (req, res) => {
    if (!isUuid(req.params.id)) return void res.status(400).json({ error: 'Invalid ID.' });
    const parsed = requestSchema.partial().safeParse(req.body ?? {});
    if (!parsed.success) return void res.status(400).json({ error: 'Invalid payload.' });
    try {
      const [updated] = await db
        .update(clientRequests)
        .set({ ...parsed.data, updatedAt: new Date() })
        .where(eq(clientRequests.id, req.params.id))
        .returning();
      if (!updated) return void res.status(404).json({ error: 'Client request not found.' });
      res.json({ request: updated });
    } catch (err) {
      dbErr(res, err, 'Failed to update client request');
    }
  });

  router.post('/client-requests/:id/comments', requireMod('client-requests'), async (req: AuthReq, res) => {
    if (!isUuid(req.params.id)) return void res.status(400).json({ error: 'Invalid ID.' });
    const body = typeof req.body?.body === 'string' ? req.body.body.trim() : '';
    if (!body) return void res.status(400).json({ error: 'Comment text is required.' });
    try {
      const [existing] = await db
        .select()
        .from(clientRequests)
        .where(and(eq(clientRequests.id, req.params.id), isNull(clientRequests.deletedAt)))
        .limit(1);
      if (!existing) return void res.status(404).json({ error: 'Client request not found.' });

      const nextComments = [
        ...(Array.isArray(existing.comments) ? existing.comments : []),
        {
          id: crypto.randomUUID(),
          author: req.adminUser?.displayName || actor(req),
          role: roleOf(req),
          body: body.slice(0, 2000),
          createdAt: new Date().toISOString(),
        },
      ];
      const [updated] = await db
        .update(clientRequests)
        .set({ comments: nextComments, updatedAt: new Date() })
        .where(eq(clientRequests.id, existing.id))
        .returning();
      res.status(201).json({ request: updated });
    } catch (err) {
      dbErr(res, err, 'Failed to add comment');
    }
  });

  router.delete('/client-requests/:id', requireMod('client-requests'), async (req, res) => {
    if (!isUuid(req.params.id)) return void res.status(400).json({ error: 'Invalid ID.' });
    try {
      await db.update(clientRequests).set({ deletedAt: new Date() }).where(eq(clientRequests.id, req.params.id));
      res.json({ ok: true });
    } catch (err) {
      dbErr(res, err, 'Failed to delete client request');
    }
  });

  return router;
}

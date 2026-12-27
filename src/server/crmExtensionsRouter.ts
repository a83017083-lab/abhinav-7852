import { Router, type Request, type Response, type NextFunction } from 'express';
import { z } from 'zod';
import { and, asc, desc, eq, ilike, isNull, lte, or, sql } from 'drizzle-orm';
import { db } from '../db/index.ts';
import {
  clients,
  companies,
  contacts,
  crmCustomFieldDefinitions,
  crmCustomFieldValues,
  crmFollowUps,
  crmNotes,
  crmPipelines,
  crmPipelineStages,
  deals,
  externalMcpServers,
  leads,
} from '../db/schema.ts';
import { csvEscapeCell, generateEntityCode } from './crmHelpers.ts';
import { canAccessModule, normalizeCrmRole, type CrmRole } from './rbac.ts';
import { logCrmActivity, createNotification } from './crmService.ts';
import { enforceCsrfOnCookieMutation } from './securityMiddleware.ts';
import {
  asyncHandler,
  escapeLikePattern,
  isSafeHttpUrlStrict,
  isValidUuid,
  parsePaginationQuery,
  parseStrictOptionalDate,
  sendDbError,
} from './sharedUtils.ts';
import { validateOutboundUrlSyntax } from './ssrfGuard.ts';
import { callExternalMcpTool, encryptExternalMcpSecret, pingAndDiscoverExternalMcp } from './mcpClientService.ts';
import { publishAutomationEvent } from './automationEngine.ts';

interface AuthUser {
  username: string;
  role: CrmRole;
  displayName?: string;
  usedBearer?: boolean;
}

interface AuthReq extends Request {
  adminUser?: AuthUser;
}

export function createCrmExtensionsRouter(deps: {
  verifySessionToken: (req: Request) => { username: string; role: string; displayName?: string; usedBearer?: boolean } | null;
}) {
  const router = Router();

  const requireAdmin = (req: AuthReq, res: Response, next: NextFunction) => {
    const sess = deps.verifySessionToken(req);
    if (!sess) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    const role = normalizeCrmRole(sess.role);
    if (!role) {
      res.status(403).json({ error: 'Invalid session role.' });
      return;
    }
    if (!enforceCsrfOnCookieMutation(req, res, Boolean(sess.usedBearer))) return;
    req.adminUser = { username: sess.username, role, displayName: sess.displayName, usedBearer: sess.usedBearer };
    next();
  };

  const requireMod = (mod: string) => (req: AuthReq, res: Response, next: NextFunction) => {
    requireAdmin(req, res, () => {
      if (!req.adminUser || !canAccessModule(req.adminUser.role, mod)) {
        res.status(403).json({ error: `Role "${req.adminUser?.role}" cannot access "${mod}".` });
        return;
      }
      next();
    });
  };

  const requireOwner = (req: AuthReq, res: Response, next: NextFunction) => {
    requireAdmin(req, res, () => {
      if (req.adminUser?.role !== 'owner') {
        res.status(403).json({ error: 'Only the Owner account can perform this action.' });
        return;
      }
      next();
    });
  };

  // =========================================================================
  // 1. COMPANIES CRUD + PAGINATION + CSV EXPORT
  // =========================================================================
  const companySchema = z.object({
    name: z.string().trim().min(1).max(160),
    domain: z.string().trim().max(160).optional().default(''),
    website: z.string().trim().max(240).optional().default('').refine((v) => isSafeHttpUrlStrict(v), 'Unsafe URL'),
    industry: z.string().trim().max(80).optional().default(''),
    size: z.string().trim().max(40).optional().default(''),
    annualRevenue: z.union([z.number(), z.string()]).optional().default(0),
    currency: z.string().trim().min(3).max(8).optional().default('INR'),
    phone: z.string().trim().max(40).optional().default(''),
    email: z.string().trim().max(160).optional().default(''),
    address: z.string().trim().max(400).optional().default(''),
    status: z.enum(['prospect', 'active', 'partner', 'churned', 'archived']).optional().default('prospect'),
    tags: z.array(z.string().trim().max(40)).max(20).optional().default([]),
    notes: z.string().max(4000).optional().default(''),
    ownerName: z.string().trim().max(100).optional().default(''),
  });

  router.get(
    '/companies',
    requireMod('companies'),
    asyncHandler(async (req, res) => {
      const { page, limit, offset, order, q } = parsePaginationQuery(req.query, 50, 200);
      const status = typeof req.query.status === 'string' && req.query.status !== 'all' ? req.query.status : '';
      const industry = typeof req.query.industry === 'string' && req.query.industry !== 'all' ? req.query.industry : '';
      const conds = [isNull(companies.deletedAt)];
      if (status) conds.push(eq(companies.status, status));
      if (industry) conds.push(eq(companies.industry, industry));
      if (q) {
        const pattern = `%${escapeLikePattern(q)}%`;
        conds.push(or(ilike(companies.name, pattern), ilike(companies.domain, pattern), ilike(companies.companyCode, pattern))!);
      }
      const whereClause = and(...conds);
      const [countRow] = await db.select({ count: sql<number>`count(*)::int` }).from(companies).where(whereClause);
      const items = await db
        .select()
        .from(companies)
        .where(whereClause)
        .orderBy(order === 'asc' ? asc(companies.createdAt) : desc(companies.createdAt))
        .limit(limit)
        .offset(offset);
      const total = countRow?.count ?? 0;
      res.json({ companies: items, total, page, limit, totalPages: Math.max(1, Math.ceil(total / limit)) });
    })
  );

  router.get(
    '/companies/export',
    requireMod('companies'),
    asyncHandler(async (_req, res) => {
      const rows = await db
        .select()
        .from(companies)
        .where(isNull(companies.deletedAt))
        .orderBy(desc(companies.createdAt))
        .limit(10000);
      const headers = ['companyCode', 'name', 'domain', 'website', 'industry', 'size', 'annualRevenue', 'currency', 'status', 'email', 'phone'];
      const lines = [
        headers.join(','),
        ...rows.map((r) =>
          [r.companyCode, r.name, r.domain, r.website, r.industry, r.size, r.annualRevenue, r.currency, r.status, r.email, r.phone]
            .map(csvEscapeCell)
            .join(',')
        ),
      ];
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', 'attachment; filename="titan-companies.csv"');
      res.send(lines.join('\n'));
    })
  );

  router.get(
    '/companies/:id',
    requireMod('companies'),
    asyncHandler(async (req, res) => {
      const id = String(req.params.id);
      if (!isValidUuid(id)) {
        res.status(400).json({ error: 'Invalid company ID.' });
        return;
      }
      const [company] = await db.select().from(companies).where(and(eq(companies.id, id), isNull(companies.deletedAt))).limit(1);
      if (!company) {
        res.status(404).json({ error: 'Company not found.' });
        return;
      }
      const [linkedLeads, linkedClients, linkedContacts, linkedDeals, linkedNotes] = await Promise.all([
        db.select().from(leads).where(and(eq(leads.companyId, id), isNull(leads.deletedAt))).limit(50),
        db.select().from(clients).where(and(eq(clients.companyId, id), isNull(clients.deletedAt))).limit(50),
        db.select().from(contacts).where(and(eq(contacts.companyId, id), isNull(contacts.deletedAt))).limit(50),
        db.select().from(deals).where(and(eq(deals.companyId, id), isNull(deals.deletedAt))).limit(50),
        db.select().from(crmNotes).where(and(eq(crmNotes.entityType, 'company'), eq(crmNotes.entityId, id), isNull(crmNotes.deletedAt))).orderBy(desc(crmNotes.createdAt)).limit(50),
      ]);
      res.json({ company, leads: linkedLeads, clients: linkedClients, contacts: linkedContacts, deals: linkedDeals, notes: linkedNotes });
    })
  );

  router.post(
    '/companies',
    requireMod('companies'),
    asyncHandler(async (req: AuthReq, res) => {
      const parsed = companySchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid company data.' });
        return;
      }
      const d = parsed.data;
      const revNum = Number(d.annualRevenue);
      if (!Number.isFinite(revNum) || revNum < 0) {
        res.status(400).json({ error: 'annualRevenue must be a non-negative number.' });
        return;
      }
      try {
        const [created] = await db
          .insert(companies)
          .values({
            companyCode: generateEntityCode('CO'),
            name: d.name,
            domain: d.domain,
            website: d.website,
            industry: d.industry,
            size: d.size,
            annualRevenue: String(Math.round(revNum * 100) / 100),
            currency: d.currency.toUpperCase(),
            phone: d.phone,
            email: d.email,
            address: d.address,
            status: d.status,
            tags: d.tags,
            notes: d.notes,
            ownerName: d.ownerName || req.adminUser?.displayName || req.adminUser?.username || '',
          })
          .returning();
        await logCrmActivity({
          actor: req.adminUser?.username || 'admin',
          action: 'COMPANY_CREATED',
          module: 'companies',
          targetType: 'company',
          targetId: created.id,
          detail: `Created company ${created.name} (${created.companyCode}).`,
        });
        void publishAutomationEvent({
          eventName: 'company.created',
          sourceModule: 'companies',
          entityType: 'company',
          entityId: created.id,
          payload: { companyId: created.id, name: created.name, industry: created.industry, status: created.status },
        }).catch(() => undefined);
        res.status(201).json({ company: created });
      } catch (err) {
        sendDbError(res, err, 'create-company');
      }
    })
  );

  router.patch(
    '/companies/:id',
    requireMod('companies'),
    asyncHandler(async (req: AuthReq, res) => {
      const id = String(req.params.id);
      if (!isValidUuid(id)) {
        res.status(400).json({ error: 'Invalid company ID.' });
        return;
      }
      const parsed = companySchema.partial().safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid update.' });
        return;
      }
      const patch: Record<string, unknown> = { ...parsed.data, updatedAt: new Date() };
      if (parsed.data.annualRevenue !== undefined) {
        const revNum = Number(parsed.data.annualRevenue);
        if (!Number.isFinite(revNum) || revNum < 0) {
          res.status(400).json({ error: 'annualRevenue must be a non-negative number.' });
          return;
        }
        patch.annualRevenue = String(Math.round(revNum * 100) / 100);
      }
      const [updated] = await db
        .update(companies)
        .set(patch)
        .where(and(eq(companies.id, id), isNull(companies.deletedAt)))
        .returning();
      if (!updated) {
        res.status(404).json({ error: 'Company not found.' });
        return;
      }
      await logCrmActivity({
        actor: req.adminUser?.username || 'admin',
        action: 'COMPANY_UPDATED',
        module: 'companies',
        targetType: 'company',
        targetId: id,
        detail: `Updated company ${updated.name}.`,
      });
      res.json({ company: updated });
    })
  );

  router.delete(
    '/companies/:id',
    requireMod('companies'),
    asyncHandler(async (req: AuthReq, res) => {
      const id = String(req.params.id);
      if (!isValidUuid(id)) {
        res.status(400).json({ error: 'Invalid company ID.' });
        return;
      }
      const [deleted] = await db
        .update(companies)
        .set({ deletedAt: new Date(), updatedAt: new Date() })
        .where(and(eq(companies.id, id), isNull(companies.deletedAt)))
        .returning({ id: companies.id, name: companies.name });
      if (!deleted) {
        res.status(404).json({ error: 'Company not found.' });
        return;
      }
      await logCrmActivity({
        actor: req.adminUser?.username || 'admin',
        action: 'COMPANY_DELETED',
        module: 'companies',
        targetType: 'company',
        targetId: id,
        detail: `Soft-deleted company ${deleted.name}.`,
      });
      res.json({ ok: true });
    })
  );

  // =========================================================================
  // 2. CUSTOM FIELDS (Definitions + Entity Values)
  // =========================================================================
  const ENTITY_ENUM = z.enum(['lead', 'contact', 'client', 'company', 'deal', 'task', 'project']);
  const cfDefSchema = z.object({
    entityType: ENTITY_ENUM,
    fieldKey: z.string().trim().regex(/^[a-z][a-z0-9_]{1,48}$/, 'fieldKey must be lowercase snake_case'),
    label: z.string().trim().min(1).max(80),
    fieldType: z.enum(['text', 'number', 'boolean', 'date', 'select', 'url', 'email']).default('text'),
    options: z.array(z.string().trim().max(60)).max(30).optional().default([]),
    required: z.boolean().optional().default(false),
    isActive: z.boolean().optional().default(true),
    displayOrder: z.number().int().min(0).max(999).optional().default(0),
  });

  router.get(
    '/custom-fields/definitions',
    requireAdmin,
    asyncHandler(async (req, res) => {
      const entityType = typeof req.query.entityType === 'string' ? req.query.entityType : '';
      const defs = entityType
        ? await db.select().from(crmCustomFieldDefinitions).where(eq(crmCustomFieldDefinitions.entityType, entityType)).orderBy(asc(crmCustomFieldDefinitions.displayOrder))
        : await db.select().from(crmCustomFieldDefinitions).orderBy(asc(crmCustomFieldDefinitions.entityType), asc(crmCustomFieldDefinitions.displayOrder));
      res.json({ definitions: defs });
    })
  );

  router.post(
    '/custom-fields/definitions',
    requireOwner,
    asyncHandler(async (req: AuthReq, res) => {
      const parsed = cfDefSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid custom field definition.' });
        return;
      }
      try {
        const [created] = await db.insert(crmCustomFieldDefinitions).values(parsed.data).returning();
        await logCrmActivity({
          actor: req.adminUser?.username || 'owner',
          action: 'CUSTOM_FIELD_CREATED',
          module: 'custom-fields',
          targetType: created.entityType,
          targetId: created.id,
          detail: `Created custom field "${created.label}" (${created.fieldKey}) on ${created.entityType}.`,
        });
        res.status(201).json({ definition: created });
      } catch (err) {
        sendDbError(res, err, 'cf-def-create');
      }
    })
  );

  router.delete(
    '/custom-fields/definitions/:id',
    requireOwner,
    asyncHandler(async (req, res) => {
      const id = String(req.params.id);
      if (!isValidUuid(id)) {
        res.status(400).json({ error: 'Invalid definition ID.' });
        return;
      }
      const [del] = await db.delete(crmCustomFieldDefinitions).where(eq(crmCustomFieldDefinitions.id, id)).returning({ id: crmCustomFieldDefinitions.id });
      if (!del) {
        res.status(404).json({ error: 'Definition not found.' });
        return;
      }
      res.json({ ok: true });
    })
  );

  router.get(
    '/custom-fields/values/:entityType/:entityId',
    requireAdmin,
    asyncHandler(async (req, res) => {
      const entityType = String(req.params.entityType);
      const entityId = String(req.params.entityId);
      if (!ENTITY_ENUM.safeParse(entityType).success || !isValidUuid(entityId)) {
        res.status(400).json({ error: 'Invalid entityType or entityId.' });
        return;
      }
      const [defs, vals] = await Promise.all([
        db.select().from(crmCustomFieldDefinitions).where(and(eq(crmCustomFieldDefinitions.entityType, entityType), eq(crmCustomFieldDefinitions.isActive, true))).orderBy(asc(crmCustomFieldDefinitions.displayOrder)),
        db.select().from(crmCustomFieldValues).where(and(eq(crmCustomFieldValues.entityType, entityType), eq(crmCustomFieldValues.entityId, entityId))),
      ]);
      const valMap = new Map(vals.map((v) => [v.definitionId, v.value]));
      res.json({
        fields: defs.map((d) => ({ ...d, value: valMap.has(d.id) ? valMap.get(d.id) : null })),
      });
    })
  );

  router.put(
    '/custom-fields/values/:entityType/:entityId',
    requireAdmin,
    asyncHandler(async (req, res) => {
      const entityType = String(req.params.entityType);
      const entityId = String(req.params.entityId);
      if (!ENTITY_ENUM.safeParse(entityType).success || !isValidUuid(entityId)) {
        res.status(400).json({ error: 'Invalid entityType or entityId.' });
        return;
      }
      const values = (req.body as { values?: Record<string, unknown> })?.values;
      if (!values || typeof values !== 'object' || Array.isArray(values)) {
        res.status(400).json({ error: 'Expected { values: { fieldKey: value } }.' });
        return;
      }
      const defs = await db.select().from(crmCustomFieldDefinitions).where(eq(crmCustomFieldDefinitions.entityType, entityType));
      const defByKey = new Map(defs.map((d) => [d.fieldKey, d]));

      await db.transaction(async (tx) => {
        for (const [k, rawVal] of Object.entries(values)) {
          const def = defByKey.get(k);
          if (!def) continue;
          if (def.fieldType === 'url' && typeof rawVal === 'string' && rawVal.trim() && !isSafeHttpUrlStrict(rawVal)) {
            throw new Error(`Invalid URL for field "${def.label}".`);
          }
          await tx
            .insert(crmCustomFieldValues)
            .values({ definitionId: def.id, entityType, entityId, value: rawVal, updatedAt: new Date() })
            .onConflictDoUpdate({
              target: [crmCustomFieldValues.definitionId, crmCustomFieldValues.entityId],
              set: { value: rawVal, updatedAt: new Date() },
            });
        }
      });
      res.json({ ok: true });
    })
  );

  // =========================================================================
  // 3. UNIVERSAL NOTES
  // =========================================================================
  const noteSchema = z.object({
    entityType: ENTITY_ENUM,
    entityId: z.string().refine(isValidUuid, 'Invalid entityId'),
    kind: z.enum(['note', 'call', 'email', 'meeting', 'status_change']).optional().default('note'),
    body: z.string().trim().min(1).max(5000),
    pinned: z.boolean().optional().default(false),
  });

  router.get(
    '/notes',
    requireAdmin,
    asyncHandler(async (req, res) => {
      const entityType = String(req.query.entityType || '');
      const entityId = String(req.query.entityId || '');
      const conds = [isNull(crmNotes.deletedAt)];
      if (entityType && ENTITY_ENUM.safeParse(entityType).success) conds.push(eq(crmNotes.entityType, entityType));
      if (entityId && isValidUuid(entityId)) conds.push(eq(crmNotes.entityId, entityId));
      const rows = await db
        .select()
        .from(crmNotes)
        .where(and(...conds))
        .orderBy(desc(crmNotes.pinned), desc(crmNotes.createdAt))
        .limit(100);
      res.json({ notes: rows });
    })
  );

  router.post(
    '/notes',
    requireAdmin,
    asyncHandler(async (req: AuthReq, res) => {
      const parsed = noteSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid note.' });
        return;
      }
      const [created] = await db
        .insert(crmNotes)
        .values({ ...parsed.data, author: req.adminUser?.displayName || req.adminUser?.username || 'admin' })
        .returning();
      res.status(201).json({ note: created });
    })
  );

  router.patch(
    '/notes/:id',
    requireAdmin,
    asyncHandler(async (req, res) => {
      const id = String(req.params.id);
      if (!isValidUuid(id)) {
        res.status(400).json({ error: 'Invalid note ID.' });
        return;
      }
      const parsed = z.object({ body: z.string().trim().min(1).max(5000).optional(), pinned: z.boolean().optional() }).safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Invalid update payload.' });
        return;
      }
      const [updated] = await db
        .update(crmNotes)
        .set({ ...parsed.data, updatedAt: new Date() })
        .where(and(eq(crmNotes.id, id), isNull(crmNotes.deletedAt)))
        .returning();
      if (!updated) {
        res.status(404).json({ error: 'Note not found.' });
        return;
      }
      res.json({ note: updated });
    })
  );

  router.delete(
    '/notes/:id',
    requireAdmin,
    asyncHandler(async (req, res) => {
      const id = String(req.params.id);
      if (!isValidUuid(id)) {
        res.status(400).json({ error: 'Invalid note ID.' });
        return;
      }
      const [deleted] = await db
        .update(crmNotes)
        .set({ deletedAt: new Date(), updatedAt: new Date() })
        .where(and(eq(crmNotes.id, id), isNull(crmNotes.deletedAt)))
        .returning({ id: crmNotes.id });
      if (!deleted) {
        res.status(404).json({ error: 'Note not found.' });
        return;
      }
      res.json({ ok: true });
    })
  );

  // =========================================================================
  // 4. FOLLOW-UPS & REMINDERS
  // =========================================================================
  const followUpSchema = z.object({
    entityType: z.enum(['lead', 'contact', 'client', 'company', 'deal', 'project', 'general']).default('general'),
    entityId: z.string().optional().nullable(),
    title: z.string().trim().min(1).max(200),
    notes: z.string().max(2000).optional().default(''),
    dueAt: z.string().min(1),
    remindAt: z.string().optional().nullable(),
    priority: z.enum(['low', 'medium', 'high', 'urgent']).optional().default('medium'),
    status: z.enum(['pending', 'completed', 'snoozed', 'cancelled']).optional().default('pending'),
    assignedToName: z.string().trim().max(100).optional().default(''),
  });

  router.get(
    '/follow-ups',
    requireMod('follow-ups'),
    asyncHandler(async (req, res) => {
      const filter = typeof req.query.filter === 'string' ? req.query.filter : 'all';
      const now = new Date();
      const endOfToday = new Date(now);
      endOfToday.setHours(23, 59, 59, 999);

      const conds = [isNull(crmFollowUps.deletedAt)];
      if (filter === 'overdue') {
        conds.push(eq(crmFollowUps.status, 'pending'), lte(crmFollowUps.dueAt, now));
      } else if (filter === 'today') {
        conds.push(eq(crmFollowUps.status, 'pending'), lte(crmFollowUps.dueAt, endOfToday));
      } else if (filter === 'pending') {
        conds.push(eq(crmFollowUps.status, 'pending'));
      } else if (filter === 'completed') {
        conds.push(eq(crmFollowUps.status, 'completed'));
      }
      const rows = await db
        .select()
        .from(crmFollowUps)
        .where(and(...conds))
        .orderBy(asc(crmFollowUps.dueAt))
        .limit(200);
      res.json({ followUps: rows });
    })
  );

  router.post(
    '/follow-ups',
    requireMod('follow-ups'),
    asyncHandler(async (req: AuthReq, res) => {
      const parsed = followUpSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid follow-up payload.' });
        return;
      }
      const dueRes = parseStrictOptionalDate(parsed.data.dueAt);
      const remRes = parseStrictOptionalDate(parsed.data.remindAt);
      if (!dueRes.ok || !dueRes.value) {
        res.status(400).json({ error: 'Valid dueAt date is required.' });
        return;
      }
      if (!remRes.ok) {
        res.status(400).json({ error: 'Invalid remindAt date.' });
        return;
      }
      const entityId = parsed.data.entityId && isValidUuid(parsed.data.entityId) ? parsed.data.entityId : null;
      const [created] = await db
        .insert(crmFollowUps)
        .values({
          entityType: parsed.data.entityType,
          entityId,
          title: parsed.data.title,
          notes: parsed.data.notes,
          dueAt: dueRes.value,
          remindAt: remRes.value,
          priority: parsed.data.priority,
          status: parsed.data.status,
          assignedToName: parsed.data.assignedToName || req.adminUser?.displayName || req.adminUser?.username || '',
        })
        .returning();
      await createNotification({
        kind: 'task',
        title: `Follow-up scheduled: ${created.title}`,
        body: `Due ${dueRes.value.toISOString().slice(0, 16).replace('T', ' ')}`,
        entityType: 'follow_up',
        entityId: created.id,
      });
      res.status(201).json({ followUp: created });
    })
  );

  router.patch(
    '/follow-ups/:id',
    requireMod('follow-ups'),
    asyncHandler(async (req, res) => {
      const id = String(req.params.id);
      if (!isValidUuid(id)) {
        res.status(400).json({ error: 'Invalid follow-up ID.' });
        return;
      }
      const parsed = followUpSchema.partial().safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid update.' });
        return;
      }
      const patch: Record<string, unknown> = { updatedAt: new Date() };
      if (parsed.data.title !== undefined) patch.title = parsed.data.title;
      if (parsed.data.notes !== undefined) patch.notes = parsed.data.notes;
      if (parsed.data.priority !== undefined) patch.priority = parsed.data.priority;
      if (parsed.data.assignedToName !== undefined) patch.assignedToName = parsed.data.assignedToName;
      if (parsed.data.status !== undefined) {
        patch.status = parsed.data.status;
        patch.completedAt = parsed.data.status === 'completed' ? new Date() : null;
      }
      if (parsed.data.dueAt !== undefined) {
        const dRes = parseStrictOptionalDate(parsed.data.dueAt);
        if (!dRes.ok || !dRes.value) {
          res.status(400).json({ error: 'Invalid dueAt date.' });
          return;
        }
        patch.dueAt = dRes.value;
      }
      const [updated] = await db
        .update(crmFollowUps)
        .set(patch)
        .where(and(eq(crmFollowUps.id, id), isNull(crmFollowUps.deletedAt)))
        .returning();
      if (!updated) {
        res.status(404).json({ error: 'Follow-up not found.' });
        return;
      }
      res.json({ followUp: updated });
    })
  );

  router.delete(
    '/follow-ups/:id',
    requireMod('follow-ups'),
    asyncHandler(async (req, res) => {
      const id = String(req.params.id);
      if (!isValidUuid(id)) {
        res.status(400).json({ error: 'Invalid follow-up ID.' });
        return;
      }
      const [deleted] = await db
        .update(crmFollowUps)
        .set({ deletedAt: new Date(), updatedAt: new Date() })
        .where(and(eq(crmFollowUps.id, id), isNull(crmFollowUps.deletedAt)))
        .returning({ id: crmFollowUps.id });
      if (!deleted) {
        res.status(404).json({ error: 'Follow-up not found.' });
        return;
      }
      res.json({ ok: true });
    })
  );

  // =========================================================================
  // 5. CUSTOMIZABLE PIPELINES & STAGES
  // =========================================================================
  async function ensureDefaultPipelines() {
    const existing = await db.select().from(crmPipelines).limit(1);
    if (existing.length > 0) return;
    const [dealPipe] = await db
      .insert(crmPipelines)
      .values({ slug: 'default-sales', name: 'Sales Pipeline', entityType: 'deal', isDefault: true })
      .onConflictDoNothing()
      .returning();
    if (dealPipe) {
      await db
        .insert(crmPipelineStages)
        .values([
          { pipelineId: dealPipe.id, stageKey: 'discovery', label: 'Discovery', color: '#6366f1', probability: 20, displayOrder: 0 },
          { pipelineId: dealPipe.id, stageKey: 'qualified', label: 'Qualified', color: '#3b82f6', probability: 40, displayOrder: 1 },
          { pipelineId: dealPipe.id, stageKey: 'proposal', label: 'Proposal', color: '#f59e0b', probability: 65, displayOrder: 2 },
          { pipelineId: dealPipe.id, stageKey: 'negotiation', label: 'Negotiation', color: '#ec4899', probability: 85, displayOrder: 3 },
          { pipelineId: dealPipe.id, stageKey: 'won', label: 'Won', color: '#10b981', probability: 100, displayOrder: 4, isWon: true },
          { pipelineId: dealPipe.id, stageKey: 'lost', label: 'Lost', color: '#64748b', probability: 0, displayOrder: 5, isLost: true },
        ])
        .onConflictDoNothing();
    }
  }

  router.get(
    '/pipelines',
    requireAdmin,
    asyncHandler(async (_req, res) => {
      await ensureDefaultPipelines();
      const [pipes, stages] = await Promise.all([
        db.select().from(crmPipelines).orderBy(asc(crmPipelines.createdAt)),
        db.select().from(crmPipelineStages).orderBy(asc(crmPipelineStages.displayOrder)),
      ]);
      res.json({
        pipelines: pipes.map((p) => ({
          ...p,
          stages: stages.filter((s) => s.pipelineId === p.id),
        })),
      });
    })
  );

  // =========================================================================
  // 6. EXTERNAL MCP SERVER CLIENT CONNECTIONS (Owner Only)
  // =========================================================================
  const extMcpSchema = z.object({
    name: z.string().trim().min(2).max(100),
    endpointUrl: z.string().trim().min(8).max(400),
    authType: z.enum(['none', 'bearer', 'api_key']).default('none'),
    token: z.string().max(500).optional().default(''),
    isEnabled: z.boolean().optional().default(true),
  });

  router.get(
    '/mcp/external-servers',
    requireOwner,
    asyncHandler(async (_req, res) => {
      const rows = await db
        .select({
          id: externalMcpServers.id,
          name: externalMcpServers.name,
          endpointUrl: externalMcpServers.endpointUrl,
          transport: externalMcpServers.transport,
          authType: externalMcpServers.authType,
          maskedPreview: externalMcpServers.maskedPreview,
          status: externalMcpServers.status,
          cachedTools: externalMcpServers.cachedTools,
          isEnabled: externalMcpServers.isEnabled,
          lastPingAt: externalMcpServers.lastPingAt,
          lastError: externalMcpServers.lastError,
          createdAt: externalMcpServers.createdAt,
        })
        .from(externalMcpServers)
        .orderBy(desc(externalMcpServers.createdAt));
      res.json({ servers: rows });
    })
  );

  router.post(
    '/mcp/external-servers',
    requireOwner,
    asyncHandler(async (req: AuthReq, res) => {
      const parsed = extMcpSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid external MCP server.' });
        return;
      }
      const urlCheck = validateOutboundUrlSyntax(parsed.data.endpointUrl);
      if (!urlCheck.ok) {
        res.status(400).json({ error: urlCheck.error });
        return;
      }
      let enc = { ciphertext: '', iv: '', authTag: '', maskedPreview: '' };
      if (parsed.data.authType !== 'none' && parsed.data.token.trim()) {
        enc = encryptExternalMcpSecret(parsed.data.token);
      }
      const [created] = await db
        .insert(externalMcpServers)
        .values({
          name: parsed.data.name,
          endpointUrl: urlCheck.url,
          authType: parsed.data.authType,
          secretCiphertext: enc.ciphertext,
          secretIv: enc.iv,
          secretAuthTag: enc.authTag,
          maskedPreview: enc.maskedPreview,
          isEnabled: parsed.data.isEnabled,
          createdBy: req.adminUser?.username || 'owner',
        })
        .returning({
          id: externalMcpServers.id,
          name: externalMcpServers.name,
          endpointUrl: externalMcpServers.endpointUrl,
          authType: externalMcpServers.authType,
          maskedPreview: externalMcpServers.maskedPreview,
          status: externalMcpServers.status,
          cachedTools: externalMcpServers.cachedTools,
          isEnabled: externalMcpServers.isEnabled,
        });
      res.status(201).json({ server: created });
    })
  );

  router.post(
    '/mcp/external-servers/:id/ping',
    requireOwner,
    asyncHandler(async (req, res) => {
      const id = String(req.params.id);
      if (!isValidUuid(id)) {
        res.status(400).json({ error: 'Invalid server ID.' });
        return;
      }
      const result = await pingAndDiscoverExternalMcp(id);
      res.status(result.ok ? 200 : 502).json(result);
    })
  );

  router.post(
    '/mcp/external-servers/:id/call',
    requireOwner,
    asyncHandler(async (req, res) => {
      const id = String(req.params.id);
      if (!isValidUuid(id)) {
        res.status(400).json({ error: 'Invalid server ID.' });
        return;
      }
      const toolName = String((req.body as { toolName?: string })?.toolName || '').trim();
      const args = ((req.body as { arguments?: Record<string, unknown> })?.arguments || {}) as Record<string, unknown>;
      if (!toolName) {
        res.status(400).json({ error: 'toolName is required.' });
        return;
      }
      const result = await callExternalMcpTool(id, toolName, args);
      res.status(result.ok ? 200 : 502).json(result);
    })
  );

  router.delete(
    '/mcp/external-servers/:id',
    requireOwner,
    asyncHandler(async (req, res) => {
      const id = String(req.params.id);
      if (!isValidUuid(id)) {
        res.status(400).json({ error: 'Invalid server ID.' });
        return;
      }
      await db.delete(externalMcpServers).where(eq(externalMcpServers.id, id));
      res.json({ ok: true });
    })
  );

  return router;
}

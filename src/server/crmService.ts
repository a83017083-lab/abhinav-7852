import { eq, and, isNull, sql } from 'drizzle-orm';
import { db, isSqlConfigured } from '../db/index.ts';
import {
  activityLogs,
  leads,
  leadNotes,
  notifications,
  services,
  portfolioSettings,
  aiOsConfig,
} from '../db/schema.ts';
import { generateEntityCode, slugifyText } from './crmHelpers.ts';
import type { CmsStore } from './cmsStore.ts';
import {
  normalizeLeadPayload,
  routeByLeadTemperature,
  scoreLeadIntake,
  validateLeadPipelineFields,
} from './leadScoring.ts';
import { publishAutomationEvent } from './automationEngine.ts';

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
  kind: 'info' | 'lead' | 'task' | 'invoice' | 'security' | 'request' | 'ai';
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
  { title: 'AI Systems', category: 'AI Systems', icon: 'Cpu', tagline: 'End-to-end applied AI systems tailored to business operations' },
  { title: 'AI Agents', category: 'AI Agents', icon: 'Bot', tagline: 'Autonomous chat, support, and voice agents with human oversight' },
  { title: 'Software Development', category: 'Software Development', icon: 'Code2', tagline: 'Custom full-stack products, APIs, and internal tools' },
  { title: 'Backend Development', category: 'Backend Development', icon: 'Server', tagline: 'Reliable REST APIs, databases, and cloud infrastructure' },
  { title: 'Website Development', category: 'Website Development', icon: 'Globe', tagline: 'Modern, responsive, high-performance web applications' },
  { title: 'SaaS Development', category: 'SaaS Development', icon: 'Layers', tagline: 'MVP to production multi-role software platforms' },
  { title: 'Business Systems', category: 'Business Systems', icon: 'Briefcase', tagline: 'CRMs, client portals, and operational dashboards' },
  { title: 'Technical Advisory', category: 'Technical Advisory', icon: 'Sparkles', tagline: 'Architecture audits and digital product roadmaps' },
];

let seededOnce = false;

export async function ensureNonDestructiveSeed(store: CmsStore): Promise<void> {
  if (seededOnce || !isSqlConfigured()) return;
  seededOnce = true;

  try {
    // 1. Seed portfolio_settings row ONLY if missing (never overwrite existing content)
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
            isPublished: false,
            displayOrder: idx,
          }))
        )
        .onConflictDoNothing();
    }

    // 3. Seed default AI OS identity configuration ONLY if missing
    await db
      .insert(aiOsConfig)
      .values({
        id: 'primary',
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
        updatedBy: 'system',
      })
      .onConflictDoNothing();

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
            notes:
              inq.notes ||
              (inq.budget
                ? `Budget: ${inq.budget}\nRecommended Action: ${intakeQual.suggestedNextAction}`
                : `Recommended Action: ${intakeQual.suggestedNextAction}`),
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
  if (!isSqlConfigured()) {
    return;
  }
  try {
    const normalized = normalizeLeadPayload({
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
    });

    const validation = validateLeadPipelineFields(normalized);
    if (!validation.ok) {
      return;
    }

    // Deduplicate by email against active leads
    const [existing] = await db
      .select()
      .from(leads)
      .where(and(sql`lower(${leads.email}) = ${normalized.email}`, isNull(leads.deletedAt)))
      .limit(1);

    if (existing) {
      await db.insert(leadNotes).values({
        leadId: existing.id,
        author: 'portfolio-form',
        kind: 'note',
        body: `Repeat inquiry received (${normalized.requiredService || 'General'}): ${normalized.projectDescription.slice(0, 600)}`,
      });
      await db
        .update(leads)
        .set({ updatedAt: new Date() })
        .where(eq(leads.id, existing.id));
      await createNotification({
        kind: 'lead',
        title: `Repeat inquiry: ${existing.fullName}`,
        body: `${existing.email} submitted another message via the portfolio form.`,
        entityType: 'lead',
        entityId: existing.id,
      });
      return;
    }

    const qualification = scoreLeadIntake({
      fullName: normalized.fullName,
      email: normalized.email,
      phone: normalized.phone,
      companyName: normalized.companyName,
      budgetRange: normalized.budgetRange,
      requiredService: normalized.requiredService,
      projectDescription: normalized.projectDescription,
      aiImpactScore: normalized.aiImpactScore,
      aiReady: normalized.aiReady,
      aiTrack: normalized.aiTrack,
    });

    const route = routeByLeadTemperature(qualification.temperature);
    const leadCode = input.inquiryId
      ? `INQ-${input.inquiryId.replace(/[^a-zA-Z0-9]/g, '').slice(-8).toUpperCase()}`
      : generateEntityCode('LD');

    const [created] = await db
      .insert(leads)
      .values({
        leadCode,
        fullName: normalized.fullName,
        email: normalized.email,
        phone: normalized.phone,
        companyName: normalized.companyName,
        requiredService: normalized.requiredService,
        budgetRange: normalized.budgetRange,
        projectDescription: normalized.projectDescription,
        source: 'portfolio_contact',
        status: 'new',
        priority: qualification.estimatedPriority,
        tags: [route.crmTag],
        notes: [
          normalized.budgetRange ? `Budget: ${normalized.budgetRange}` : '',
          `Recommended Action: ${qualification.suggestedNextAction}`,
        ]
          .filter(Boolean)
          .join('\n'),
        aiQualification: qualification,
      })
      .returning();

    if (created) {
      await db.insert(leadNotes).values({
        leadId: created.id,
        author: 'portfolio-form',
        kind: 'note',
        body: `New inquiry captured from portfolio contact form. Baseline classification: ${route.label} (${qualification.impactScore}/100).`,
      });
      await createNotification({
        kind: 'lead',
        title: `New ${route.label}: ${created.fullName}`,
        body: `${created.requiredService || 'Project inquiry'} • ${created.email}`,
        entityType: 'lead',
        entityId: created.id,
      });
      await logCrmActivity({
        actor: 'portfolio-form',
        action: 'LEAD_CAPTURED',
        module: 'leads',
        targetType: 'lead',
        targetId: created.id,
        detail: `Captured lead ${created.fullName} (${created.leadCode}) from portfolio form.`,
      });

      // Publish persistent event to Native Automation Engine (never fails lead capture!)
      try {
        await publishAutomationEvent({
          eventName: 'lead.created',
          sourceModule: 'portfolio_contact',
          entityType: 'lead',
          entityId: created.id,
          idempotencyKey: `lead.created:${input.inquiryId || created.id}`,
          payload: {
            leadId: created.id,
            leadCode: created.leadCode,
            fullName: created.fullName,
            email: created.email,
            phone: created.phone || '',
            companyName: created.companyName || '',
            requiredService: created.requiredService || '',
            budgetRange: created.budgetRange || '',
            projectDescription: created.projectDescription || '',
            source: 'portfolio_contact',
            aiImpactScore: normalized.aiImpactScore,
            aiReady: normalized.aiReady,
            aiTrack: normalized.aiTrack,
          },
        });
      } catch (autoErr) {
        console.error('[AutomationOutbox] Non-fatal event publish failure:', autoErr);
      }
    }
  } catch (err) {
    console.error('Failed to save public inquiry to CRM leads:', err);
  }
}

function buildLeadCodeFromInquiryId(inquiryId: string): string {
  return `INQ-${inquiryId.replace(/[^a-zA-Z0-9]/g, '').slice(-8).toUpperCase()}`;
}

export async function syncPortfolioContentToDb(
  content: unknown,
  actor = 'admin'
): Promise<void> {
  if (!isSqlConfigured() || !content || typeof content !== 'object') return;
  try {
    const [existing] = await db
      .select({
        draftVersion: portfolioSettings.draftVersion,
        publishedVersion: portfolioSettings.publishedVersion,
      })
      .from(portfolioSettings)
      .where(eq(portfolioSettings.id, 'primary'))
      .limit(1);

    const now = new Date();
    const nextDraft = (existing?.draftVersion ?? 0) + 1;
    const nextPub = (existing?.publishedVersion ?? 0) + 1;
    const payload = content as Record<string, unknown>;

    await db
      .insert(portfolioSettings)
      .values({
        id: 'primary',
        draftContent: payload,
        publishedContent: payload,
        draftVersion: nextDraft,
        publishedVersion: nextPub,
        lastPublishedAt: now,
        updatedBy: actor,
        updatedAt: now,
      })
      .onConflictDoUpdate({
        target: portfolioSettings.id,
        set: {
          draftContent: payload,
          publishedContent: payload,
          draftVersion: nextDraft,
          publishedVersion: nextPub,
          lastPublishedAt: now,
          updatedBy: actor,
          updatedAt: now,
        },
      });
  } catch (err) {
    console.error('Failed to sync portfolio content to PostgreSQL:', err);
  }
}

export async function syncInquiryUpdateToLead(input: {
  inquiryId: string;
  status?: 'new' | 'reviewed' | 'replied' | 'archived';
  notes?: string;
}): Promise<void> {
  if (!isSqlConfigured()) return;
  try {
    const leadCode = buildLeadCodeFromInquiryId(input.inquiryId);
    const patch: Record<string, unknown> = { updatedAt: new Date() };
    if (input.status === 'archived') patch.status = 'lost';
    else if (input.status === 'replied') patch.status = 'contacted';
    else if (input.status === 'reviewed') patch.status = 'qualified';
    else if (input.status === 'new') patch.status = 'new';
    if (typeof input.notes === 'string') {
      patch.notes = input.notes.slice(0, 1000);
    }
    await db
      .update(leads)
      .set(patch)
      .where(and(eq(leads.leadCode, leadCode), isNull(leads.deletedAt)));
  } catch (err) {
    console.error('Failed to sync inquiry update to PostgreSQL leads:', err);
  }
}

export async function syncInquiryDeleteToLead(inquiryId: string): Promise<void> {
  if (!isSqlConfigured()) return;
  try {
    const leadCode = buildLeadCodeFromInquiryId(inquiryId);
    await db
      .update(leads)
      .set({ deletedAt: new Date(), updatedAt: new Date() })
      .where(and(eq(leads.leadCode, leadCode), isNull(leads.deletedAt)));
  } catch (err) {
    console.error('Failed to soft-delete synced lead in PostgreSQL:', err);
  }
}

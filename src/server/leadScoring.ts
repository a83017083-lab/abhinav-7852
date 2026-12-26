import { z } from 'zod';

export type LeadTemperature = 'hot' | 'warm' | 'cold';
export type LeadPriority = 'low' | 'medium' | 'high' | 'urgent';

export interface RawLeadPipelineInput {
  fullName?: unknown;
  name?: unknown;
  email?: unknown;
  phone?: unknown;
  companyName?: unknown;
  company?: unknown;
  website?: unknown;
  industry?: unknown;
  requiredService?: unknown;
  service?: unknown;
  subject?: unknown;
  budgetRange?: unknown;
  budget?: unknown;
  projectDescription?: unknown;
  message?: unknown;
  source?: unknown;
  notes?: unknown;
  tags?: unknown;
  aiTrack?: unknown;
  aiImpactScore?: unknown;
  aiReady?: unknown;
  inquiryId?: unknown;
}

export interface NormalizedLeadInput {
  fullName: string;
  email: string;
  phone: string;
  companyName: string;
  website: string;
  industry: string;
  requiredService: string;
  budgetRange: string;
  projectDescription: string;
  source: string;
  notes: string;
  tags: string[];
  aiTrack?: string;
  aiImpactScore?: number;
  aiReady?: boolean;
  inquiryId?: string;
  dedupeKey: string;
}

export interface StructuredAiQualification {
  summary: string;
  category: string;
  requestedServices: string[];
  estimatedPriority: LeadPriority;
  suggestedNextAction: string;
  impactScore: number;
  temperature: LeadTemperature;
  ready: boolean;
  evaluatedAt: string;
  reviewedByOwner: boolean;
  scoringSource: 'gemini_ai' | 'rule_based';
  reasoning?: string;
}

export interface TemperatureSwitchRoute {
  temperature: LeadTemperature;
  label: 'Hot Lead' | 'Warm Lead' | 'Cold Lead';
  priority: LeadPriority;
  followUpHours: number;
  shouldCreateFollowUpTask: boolean;
  taskTitlePrefix: string;
  defaultNextAction: string;
  crmTag: string;
}

export interface PipelineStepTrace {
  step: string;
  id: string;
  name: string;
  nodeType: string;
  status: 'passed' | 'skipped' | 'branch_yes' | 'branch_no' | 'failed';
  durationMs: number;
  summary: string;
  data?: Record<string, unknown>;
}

const VALID_PRIORITIES: LeadPriority[] = ['low', 'medium', 'high', 'urgent'];

const structuredAiSchema = z.object({
  summary: z.string().min(1).max(600),
  category: z.string().min(1).max(120).optional().default('General Inquiry'),
  requestedServices: z.array(z.string().max(100)).max(8).optional().default([]),
  estimatedPriority: z.enum(['low', 'medium', 'high', 'urgent']).optional().default('medium'),
  suggestedNextAction: z.string().min(1).max(400),
  impactScore: z.coerce.number().min(0).max(100),
  temperature: z.enum(['hot', 'warm', 'cold']).optional(),
  ready: z.boolean().optional().default(true),
  reasoning: z.string().max(400).optional(),
});

function str(val: unknown, maxLen: number): string {
  if (typeof val !== 'string') return '';
  return val.replace(/\s+/g, ' ').trim().slice(0, maxLen);
}

function cleanPhone(val: unknown): string {
  const raw = str(val, 40);
  if (!raw) return '';
  return raw.replace(/[^\d+\s().-]/g, '').trim().slice(0, 32);
}

function cleanUrl(val: unknown): string {
  const raw = str(val, 240);
  if (!raw) return '';
  if (/^https?:\/\//i.test(raw)) return raw;
  return '';
}

export function computeLeadTemperature(score: number): LeadTemperature {
  const clamped = Math.max(0, Math.min(100, Math.round(Number(score) || 0)));
  if (clamped >= 75) return 'hot';
  if (clamped >= 45) return 'warm';
  return 'cold';
}

export function normalizeLeadPayload(raw: RawLeadPipelineInput): NormalizedLeadInput {
  const fullName = str(raw.fullName ?? raw.name, 120);
  const email = str(raw.email, 160).toLowerCase();
  const phone = cleanPhone(raw.phone);
  const companyName = str(raw.companyName ?? raw.company, 120);
  const website = cleanUrl(raw.website);
  const industry = str(raw.industry, 80);
  const requiredService = str(raw.requiredService ?? raw.service ?? raw.subject, 120);
  const budgetRange = str(raw.budgetRange ?? raw.budget, 80);
  const projectDescription = typeof (raw.projectDescription ?? raw.message) === 'string'
    ? String(raw.projectDescription ?? raw.message).trim().slice(0, 2000)
    : '';
  const source = str(raw.source, 60).toLowerCase().replace(/[^a-z0-9_.-]/g, '_') || 'webhook';
  const notes = typeof raw.notes === 'string' ? raw.notes.trim().slice(0, 2000) : '';
  const tags = Array.isArray(raw.tags)
    ? Array.from(new Set(raw.tags.map((t) => str(t, 40)).filter(Boolean))).slice(0, 12)
    : typeof raw.tags === 'string'
      ? Array.from(new Set(raw.tags.split(',').map((t) => t.trim().slice(0, 40)).filter(Boolean))).slice(0, 12)
      : [];

  const phoneDigits = phone.replace(/\D/g, '');
  const dedupeKey = email || (phoneDigits.length >= 7 ? `phone:${phoneDigits}` : '');

  return {
    fullName,
    email,
    phone,
    companyName,
    website,
    industry,
    requiredService,
    budgetRange,
    projectDescription,
    source,
    notes,
    tags,
    aiTrack: typeof raw.aiTrack === 'string' && raw.aiTrack.trim() ? str(raw.aiTrack, 80) : undefined,
    aiImpactScore:
      typeof raw.aiImpactScore === 'number' && Number.isFinite(raw.aiImpactScore)
        ? Math.max(0, Math.min(100, Math.round(raw.aiImpactScore)))
        : undefined,
    aiReady: typeof raw.aiReady === 'boolean' ? raw.aiReady : undefined,
    inquiryId: typeof raw.inquiryId === 'string' && raw.inquiryId.trim() ? str(raw.inquiryId, 120) : undefined,
    dedupeKey,
  };
}

export function validateLeadPipelineFields(
  input: NormalizedLeadInput
): { ok: true; errors: [] } | { ok: false; errors: string[] } {
  const errors: string[] = [];
  if (input.fullName.length < 2) {
    errors.push('Client name is required (at least 2 characters).');
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(input.email)) {
    errors.push('A valid email address is required.');
  }
  if (input.phone) {
    const digits = input.phone.replace(/\D/g, '').length;
    if (digits < 7 || digits > 15) {
      errors.push('Phone number must contain between 7 and 15 digits.');
    }
  }
  if (input.requiredService.length < 2 && input.projectDescription.length < 10) {
    errors.push('Provide either a service requirement or a project description (10+ characters).');
  }
  return errors.length === 0 ? { ok: true, errors: [] } : { ok: false, errors };
}

export function dedupeLeadBatch<T extends { dedupeKey: string }>(
  items: T[]
): { unique: T[]; removedCount: number } {
  const seen = new Set<string>();
  const unique: T[] = [];
  let removedCount = 0;
  for (const item of items) {
    const key = item.dedupeKey;
    if (key && seen.has(key)) {
      removedCount++;
      continue;
    }
    if (key) seen.add(key);
    unique.push(item);
  }
  return { unique, removedCount };
}

function detectBudgetScore(budgetText: string): number {
  if (!budgetText) return 0;
  const lower = budgetText.toLowerCase();
  if (/enterprise|retainer|₹\s*2l|₹\s*3l|₹\s*5l|2,00,000|5,00,000|\$\s*5k|\$\s*10k|\$\s*15k|\$\s*20k|10000|20000/i.test(lower)) {
    return 24;
  }
  if (/₹\s*1l|₹\s*75|1,00,000|75,000|50k|\$\s*2k|\$\s*3k|\$\s*4k|3000|5000/i.test(lower)) {
    return 18;
  }
  if (/₹\s*25|₹\s*30|₹\s*40|25,000|30,000|\$\s*1k|\$\s*1,000|1000|1500/i.test(lower)) {
    return 12;
  }
  const numericMatches = lower.replace(/,/g, '').match(/\d+/g);
  if (numericMatches) {
    const maxNum = Math.max(...numericMatches.map((n) => Number(n) || 0));
    if (maxNum >= 100000) return 22;
    if (maxNum >= 50000) return 16;
    if (maxNum >= 15000) return 10;
  }
  return 6;
}

export function scoreLeadIntake(input: {
  fullName: string;
  email: string;
  phone?: string;
  companyName?: string;
  budgetRange?: string;
  requiredService?: string;
  projectDescription?: string;
  aiImpactScore?: number;
  aiReady?: boolean;
  aiTrack?: string;
}): StructuredAiQualification {
  const serviceText = (input.requiredService || '').trim();
  const descText = (input.projectDescription || '').trim();
  const combined = `${serviceText} ${descText}`.toLowerCase();

  let score: number;
  if (typeof input.aiImpactScore === 'number' && Number.isFinite(input.aiImpactScore)) {
    score = Math.max(0, Math.min(100, Math.round(input.aiImpactScore)));
  } else {
    score = 22;
    if (input.phone && input.phone.replace(/\D/g, '').length >= 7) score += 10;
    if (input.companyName && input.companyName.trim().length >= 2) score += 10;
    score += detectBudgetScore(input.budgetRange || '');
    if (descText.length >= 160) score += 12;
    else if (descText.length >= 60) score += 8;
    else if (descText.length >= 20) score += 4;
    if (/n8n|automation|ai agent|crm|saas|backend|api|workflow|webhook|whatsapp/i.test(combined)) {
      score += 12;
    }
    if (/urgent|asap|immediately|this week|today|launch soon|ready to start|go live/i.test(combined)) {
      score += 14;
    }
    score = Math.max(0, Math.min(100, score));
  }

  const temperature = computeLeadTemperature(score);
  const route = routeByLeadTemperature(temperature);
  const summaryParts = [
    serviceText ? `Interested in ${serviceText}` : 'General project inquiry',
    input.companyName ? `for ${input.companyName}` : '',
    input.budgetRange ? `(budget: ${input.budgetRange})` : '',
  ].filter(Boolean);

  return {
    summary: `${summaryParts.join(' ')}. Baseline score ${score}/100 classified as ${route.label}.`,
    category: input.aiTrack || serviceText || 'General Inquiry',
    requestedServices: serviceText ? [serviceText] : [],
    estimatedPriority: route.priority,
    suggestedNextAction: route.defaultNextAction,
    impactScore: score,
    temperature,
    ready: input.aiReady ?? score >= 45,
    evaluatedAt: new Date().toISOString(),
    reviewedByOwner: false,
    scoringSource: 'rule_based',
  };
}

export function parseStructuredAiQualification(
  rawText: string
): { ok: true; data: StructuredAiQualification } | { ok: false; error: string } {
  const cleaned = rawText
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();

  let json: unknown;
  try {
    json = JSON.parse(cleaned);
  } catch {
    return { ok: false, error: 'Model response was not valid JSON.' };
  }

  const parsed = structuredAiSchema.safeParse(json);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message || 'Structured qualification output failed validation.',
    };
  }

  const impactScore = Math.max(0, Math.min(100, Math.round(parsed.data.impactScore)));
  const temperature = parsed.data.temperature ?? computeLeadTemperature(impactScore);
  const estimatedPriority: LeadPriority = VALID_PRIORITIES.includes(parsed.data.estimatedPriority)
    ? parsed.data.estimatedPriority
    : routeByLeadTemperature(temperature).priority;

  return {
    ok: true,
    data: {
      summary: parsed.data.summary,
      category: parsed.data.category,
      requestedServices: parsed.data.requestedServices,
      estimatedPriority,
      suggestedNextAction: parsed.data.suggestedNextAction,
      impactScore,
      temperature,
      ready: parsed.data.ready,
      evaluatedAt: new Date().toISOString(),
      reviewedByOwner: false,
      scoringSource: 'gemini_ai',
      reasoning: parsed.data.reasoning,
    },
  };
}

export function routeByLeadTemperature(temperature: LeadTemperature): TemperatureSwitchRoute {
  switch (temperature) {
    case 'hot':
      return {
        temperature: 'hot',
        label: 'Hot Lead',
        priority: 'urgent',
        followUpHours: 4,
        shouldCreateFollowUpTask: true,
        taskTitlePrefix: '[HOT] Priority follow-up call',
        defaultNextAction: 'Call or message within 4 hours and send discovery slot.',
        crmTag: 'hot-lead',
      };
    case 'warm':
      return {
        temperature: 'warm',
        label: 'Warm Lead',
        priority: 'high',
        followUpHours: 24,
        shouldCreateFollowUpTask: true,
        taskTitlePrefix: '[WARM] Send qualification reply',
        defaultNextAction: 'Send tailored email reply with 2 clarifying questions within 24 hours.',
        crmTag: 'warm-lead',
      };
    default:
      return {
        temperature: 'cold',
        label: 'Cold Lead',
        priority: 'low',
        followUpHours: 72,
        shouldCreateFollowUpTask: false,
        taskTitlePrefix: '[COLD] Nurture follow-up',
        defaultNextAction: 'Add to nurture sequence and review in 3 days.',
        crmTag: 'cold-lead',
      };
  }
}


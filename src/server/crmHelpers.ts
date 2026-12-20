import crypto from 'node:crypto';
import net from 'node:net';

export const LEAD_STAGES = [
  'new',
  'contacted',
  'qualified',
  'discovery',
  'proposal_sent',
  'negotiation',
  'won',
  'lost',
  'on_hold',
] as const;
export type LeadStage = (typeof LEAD_STAGES)[number];

export const LEAD_STAGE_LABELS: Record<LeadStage, string> = {
  new: 'New',
  contacted: 'Contacted',
  qualified: 'Qualified',
  discovery: 'Discovery',
  proposal_sent: 'Proposal Sent',
  negotiation: 'Negotiation',
  won: 'Won',
  lost: 'Lost',
  on_hold: 'On Hold',
};

export const DEAL_STAGES = [
  'discovery',
  'qualified',
  'proposal',
  'negotiation',
  'won',
  'lost',
] as const;
export type DealStage = (typeof DEAL_STAGES)[number];

export const PROJECT_STATUSES = [
  'planning',
  'in_progress',
  'review',
  'completed',
  'on_hold',
  'cancelled',
] as const;
export type ProjectStatus = (typeof PROJECT_STATUSES)[number];

export const PRIORITIES = ['low', 'medium', 'high', 'urgent'] as const;
export type Priority = (typeof PRIORITIES)[number];

export const INVOICE_STATUSES = [
  'draft',
  'sent',
  'pending_verification',
  'paid',
  'overdue',
  'void',
] as const;
export type InvoiceStatus = (typeof INVOICE_STATUSES)[number];

export const PROPOSAL_STATUSES = [
  'draft',
  'review',
  'approved',
  'sent',
  'accepted',
  'declined',
] as const;
export type ProposalStatus = (typeof PROPOSAL_STATUSES)[number];

export function generateEntityCode(prefix: string): string {
  const now = new Date();
  const y = String(now.getUTCFullYear()).slice(-2);
  const m = String(now.getUTCMonth() + 1).padStart(2, '0');
  const rand = crypto.randomBytes(3).toString('hex').toUpperCase();
  return `${prefix}-${y}${m}-${rand}`;
}

export function slugifyText(raw: string): string {
  return raw
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64);
}

export interface InvoiceLineInput {
  description: string;
  quantity: number;
  unitPrice: number;
}

export interface ComputedInvoiceTotals {
  items: Array<{
    description: string;
    quantity: number;
    unitPrice: number;
    amount: number;
  }>;
  subtotal: number;
  taxRate: number;
  taxAmount: number;
  total: number;
}

function roundMoney(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

export function calculateInvoiceTotals(
  rawItems: InvoiceLineInput[],
  rawTaxRate = 0
): ComputedInvoiceTotals {
  const taxRate = Number.isFinite(rawTaxRate) ? Math.max(0, Math.min(100, roundMoney(rawTaxRate))) : 0;
  const items = rawItems.map((item) => {
    const quantity = Number.isFinite(item.quantity) ? Math.max(0, roundMoney(item.quantity)) : 0;
    const unitPrice = Number.isFinite(item.unitPrice) ? Math.max(0, roundMoney(item.unitPrice)) : 0;
    return {
      description: String(item.description || '').trim(),
      quantity,
      unitPrice,
      amount: roundMoney(quantity * unitPrice),
    };
  });
  const subtotal = roundMoney(items.reduce((sum, item) => sum + item.amount, 0));
  const taxAmount = roundMoney((subtotal * taxRate) / 100);
  const total = roundMoney(subtotal + taxAmount);
  return { items, subtotal, taxRate, taxAmount, total };
}

export function generateApiKey(prefix = 'ak_live'): {
  rawKey: string;
  keyPrefix: string;
  keyHash: string;
} {
  const secretPart = crypto.randomBytes(24).toString('base64url');
  const rawKey = `${prefix}_${secretPart}`;
  return {
    rawKey,
    keyPrefix: rawKey.slice(0, 14),
    keyHash: hashApiKey(rawKey),
  };
}

export function hashApiKey(rawKey: string): string {
  return crypto.createHash('sha256').update(rawKey.trim()).digest('hex');
}

export function timingSafeHexEqual(a: string, b: string): boolean {
  if (!a || !b || a.length !== b.length) return false;
  try {
    return crypto.timingSafeEqual(Buffer.from(a, 'utf8'), Buffer.from(b, 'utf8'));
  } catch {
    return false;
  }
}

export function signWebhookPayload(secret: string, timestampSec: string, rawBody: string): string {
  return crypto
    .createHmac('sha256', secret)
    .update(`${timestampSec}.${rawBody}`)
    .digest('hex');
}

export function verifyWebhookSignature(
  secret: string,
  timestampSec: string,
  rawBody: string,
  providedHex: string,
  maxAgeSec = 300,
  nowSec = Math.floor(Date.now() / 1000)
): boolean {
  if (!secret || !timestampSec || !providedHex) return false;
  const ts = Number.parseInt(timestampSec, 10);
  if (!Number.isFinite(ts) || Math.abs(nowSec - ts) > maxAgeSec) return false;
  const cleaned = providedHex.replace(/^sha256=/i, '').trim().toLowerCase();
  const expected = signWebhookPayload(secret, timestampSec, rawBody).toLowerCase();
  return timingSafeHexEqual(expected, cleaned);
}

function isPrivateOrReservedIpv4(ip: string): boolean {
  const parts = ip.split('.').map((p) => Number.parseInt(p, 10));
  if (parts.length !== 4 || parts.some((n) => Number.isNaN(n) || n < 0 || n > 255)) return true;
  const [a, b] = parts;
  if (a === 0 || a === 10 || a === 127) return true;
  if (a === 169 && b === 254) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  if (a === 100 && b >= 64 && b <= 127) return true;
  if (a >= 224) return true;
  return false;
}

function isPrivateOrReservedIpv6(ip: string): boolean {
  const lower = ip.toLowerCase();
  if (lower === '::1' || lower === '::' || lower === '0:0:0:0:0:0:0:1') return true;
  if (lower.startsWith('fc') || lower.startsWith('fd')) return true; // unique local
  if (lower.startsWith('fe80:')) return true; // link-local
  if (lower.startsWith('::ffff:')) {
    return isPrivateOrReservedIpv4(lower.slice(7));
  }
  return false;
}

export function isSafeOutboundWebhookUrl(rawUrl: string): { ok: true; url: string } | { ok: false; error: string } {
  const trimmed = (rawUrl || '').trim();
  if (!trimmed) {
    return { ok: false, error: 'Webhook URL is empty.' };
  }
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { ok: false, error: 'Webhook URL is not a valid URL.' };
  }
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    return { ok: false, error: 'Webhook URL must use http:// or https://.' };
  }
  if (parsed.username || parsed.password) {
    return { ok: false, error: 'Webhook URL must not embed credentials.' };
  }
  const host = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (!host || host === 'localhost' || host.endsWith('.localhost') || host.endsWith('.local') || host.endsWith('.internal')) {
    return { ok: false, error: 'Blocked private or local webhook host.' };
  }
  const ipVersion = net.isIP(host);
  if (ipVersion === 4 && isPrivateOrReservedIpv4(host)) {
    return { ok: false, error: 'Blocked private IPv4 webhook target.' };
  }
  if (ipVersion === 6 && isPrivateOrReservedIpv6(host)) {
    return { ok: false, error: 'Blocked private IPv6 webhook target.' };
  }
  return { ok: true, url: parsed.toString() };
}

export function maskSecretValue(value: string | undefined | null): string {
  const trimmed = (value || '').trim();
  if (!trimmed) return '';
  if (trimmed.length <= 6) return '••••••';
  return `${trimmed.slice(0, 3)}••••${trimmed.slice(-3)}`;
}

export function csvEscapeCell(value: unknown): string {
  let str = value === null || value === undefined ? '' : String(value);
  // Protect spreadsheet users from CSV formula injection
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export interface LeadCsvRow {
  fullName: string;
  email: string;
  phone?: string;
  companyName?: string;
  website?: string;
  industry?: string;
  requiredService?: string;
  budgetRange?: string;
  projectDescription?: string;
  source?: string;
  priority?: Priority;
  status?: LeadStage;
  tags?: string[];
  notes?: string;
}

const CSV_COLUMNS = [
  'fullName',
  'email',
  'phone',
  'companyName',
  'website',
  'industry',
  'requiredService',
  'budgetRange',
  'projectDescription',
  'source',
  'priority',
  'status',
  'tags',
  'notes',
] as const;

export function leadsToCsv(rows: Array<Record<string, unknown>>): string {
  const header = CSV_COLUMNS.join(',');
  const lines = rows.map((row) =>
    CSV_COLUMNS.map((col) => {
      const val = row[col];
      if (col === 'tags' && Array.isArray(val)) return csvEscapeCell(val.join('; '));
      return csvEscapeCell(val);
    }).join(',')
  );
  return [header, ...lines].join('\n');
}

function parseCsvLine(line: string): string[] {
  const cells: string[] = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (inQuotes) {
      if (ch === '"' && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cur += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      cells.push(cur);
      cur = '';
    } else {
      cur += ch;
    }
  }
  cells.push(cur);
  return cells;
}

export function parseLeadsCsv(csvText: string): { rows: LeadCsvRow[]; errors: string[] } {
  const errors: string[] = [];
  const rawLines = csvText
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .split('\n')
    .filter((l) => l.trim().length > 0);
  if (rawLines.length < 2) {
    return { rows: [], errors: ['CSV must include a header row and at least one data row.'] };
  }
  const headers = parseCsvLine(rawLines[0]).map((h) => h.trim().toLowerCase().replace(/[^a-z0-9]/g, ''));
  const findCol = (...names: string[]) => headers.findIndex((h) => names.includes(h));

  const idxName = findCol('fullname', 'name', 'contactname');
  const idxEmail = findCol('email', 'emailaddress');
  const idxPhone = findCol('phone', 'phonenumber', 'mobile');
  const idxCompany = findCol('companyname', 'company', 'organization');
  const idxWebsite = findCol('website', 'url');
  const idxIndustry = findCol('industry', 'sector');
  const idxService = findCol('requiredservice', 'service', 'services');
  const idxBudget = findCol('budgetrange', 'budget');
  const idxDesc = findCol('projectdescription', 'description', 'message', 'brief');
  const idxSource = findCol('source', 'leadsource');
  const idxPriority = findCol('priority');
  const idxStatus = findCol('status', 'stage');
  const idxTags = findCol('tags');
  const idxNotes = findCol('notes');

  if (idxName === -1 || idxEmail === -1) {
    return { rows: [], errors: ['CSV must include "fullName" (or "name") and "email" columns.'] };
  }

  const rows: LeadCsvRow[] = [];
  for (let i = 1; i < rawLines.length && rows.length < 500; i++) {
    const cols = parseCsvLine(rawLines[i]);
    const get = (idx: number) => (idx >= 0 ? (cols[idx] || '').trim() : '');
    const fullName = get(idxName).replace(/^'/, '');
    const email = get(idxEmail).replace(/^'/, '');
    if (!fullName || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      errors.push(`Row ${i + 1}: missing valid name or email.`);
      continue;
    }
    const rawPriority = get(idxPriority).toLowerCase() as Priority;
    const rawStatus = get(idxStatus).toLowerCase().replace(/\s+/g, '_') as LeadStage;
    rows.push({
      fullName: fullName.slice(0, 120),
      email: email.slice(0, 160),
      phone: get(idxPhone).slice(0, 40),
      companyName: get(idxCompany).slice(0, 120),
      website: get(idxWebsite).slice(0, 240),
      industry: get(idxIndustry).slice(0, 80),
      requiredService: get(idxService).slice(0, 120),
      budgetRange: get(idxBudget).slice(0, 80),
      projectDescription: get(idxDesc).slice(0, 2000),
      source: get(idxSource).slice(0, 60) || 'csv_import',
      priority: PRIORITIES.includes(rawPriority) ? rawPriority : 'medium',
      status: LEAD_STAGES.includes(rawStatus) ? rawStatus : 'new',
      tags: get(idxTags)
        ? get(idxTags)
            .split(/[;|]/)
            .map((t) => t.trim())
            .filter(Boolean)
            .slice(0, 12)
        : [],
      notes: get(idxNotes).slice(0, 2000),
    });
  }
  return { rows, errors };
}

export function buildIntegrationStatusSnapshot(env: Record<string, string | undefined> = process.env) {
  const hasEnv = (...names: string[]) => names.some((n) => Boolean(env[n]?.trim()));
  return [
    {
      key: 'postgres',
      label: 'PostgreSQL Database (Cloud SQL)',
      category: 'database',
      isConfigured: hasEnv('SQL_HOST') && hasEnv('SQL_DB_NAME') && hasEnv('SQL_USER'),
      status: hasEnv('SQL_HOST') && hasEnv('SQL_DB_NAME') ? 'connected' : 'pending_config',
      envVarsRequired: ['SQL_HOST', 'SQL_DB_NAME', 'SQL_USER', 'SQL_PASSWORD'],
      note: 'Managed Cloud SQL PostgreSQL instance (also compatible with Supabase PostgreSQL migrations).',
    },
    {
      key: 'gemini_ai',
      label: 'AI Assistant & Lead Qualification',
      category: 'ai',
      isConfigured: hasEnv('GEMINI_API_KEY'),
      status: hasEnv('GEMINI_API_KEY') ? 'connected' : 'pending_config',
      envVarsRequired: ['GEMINI_API_KEY'],
      note: hasEnv('GEMINI_API_KEY')
        ? 'Server-side AI qualification & drafting enabled via GEMINI_API_KEY.'
        : 'Add GEMINI_API_KEY in server secrets to enable live AI responses.',
    },
    {
      key: 'n8n_webhooks',
      label: 'n8n Automation Webhooks',
      category: 'automation',
      isConfigured: hasEnv('N8N_WEBHOOK_BASE_URL', 'N8N_WEBHOOK_SECRET'),
      status: hasEnv('N8N_WEBHOOK_BASE_URL') ? 'connected' : 'pending_config',
      envVarsRequired: ['N8N_WEBHOOK_BASE_URL', 'N8N_WEBHOOK_SECRET'],
      note: 'Configure individual workflow endpoints in n8n Integrations; outbound webhooks require HTTPS/public hosts.',
    },
    {
      key: 'smtp_email',
      label: 'Transactional Email (SMTP / Resend)',
      category: 'communication',
      isConfigured: hasEnv('RESEND_API_KEY', 'SMTP_HOST'),
      status: hasEnv('RESEND_API_KEY', 'SMTP_HOST') ? 'connected' : 'pending_config',
      envVarsRequired: ['SMTP_HOST', 'SMTP_PORT', 'SMTP_USER', 'SMTP_PASS', 'RESEND_API_KEY'],
      note: 'Without SMTP/Resend credentials, emails are saved safely as drafts in Communication Center.',
    },
    {
      key: 'whatsapp',
      label: 'WhatsApp Business API',
      category: 'communication',
      isConfigured: hasEnv('WHATSAPP_ACCESS_TOKEN') && hasEnv('WHATSAPP_PHONE_NUMBER_ID'),
      status:
        hasEnv('WHATSAPP_ACCESS_TOKEN') && hasEnv('WHATSAPP_PHONE_NUMBER_ID')
          ? 'connected'
          : 'pending_config',
      envVarsRequired: ['WHATSAPP_ACCESS_TOKEN', 'WHATSAPP_PHONE_NUMBER_ID'],
      note: 'Without WhatsApp Business credentials, messages remain drafts until connected.',
    },
    {
      key: 'payments',
      label: 'Payment Gateway (Razorpay / Stripe)',
      category: 'billing',
      isConfigured: hasEnv('RAZORPAY_KEY_ID', 'STRIPE_SECRET_KEY'),
      status: hasEnv('RAZORPAY_KEY_ID', 'STRIPE_SECRET_KEY') ? 'connected' : 'pending_config',
      envVarsRequired: ['RAZORPAY_KEY_ID', 'RAZORPAY_KEY_SECRET', 'STRIPE_SECRET_KEY'],
      note: 'Invoices never mark themselves paid automatically without verified payment confirmation.',
    },
    {
      key: 'object_storage',
      label: 'Cloud Object Storage (Media/Docs)',
      category: 'storage',
      isConfigured: hasEnv('STORAGE_BUCKET', 'SUPABASE_URL'),
      status: hasEnv('STORAGE_BUCKET', 'SUPABASE_URL') ? 'connected' : 'pending_config',
      envVarsRequired: ['STORAGE_BUCKET', 'STORAGE_ENDPOINT'],
      note: 'Image uploads currently use the built-in verified media store (/api/media/*).',
    },
  ];
}

export type AdminModuleId =
  | 'overview'
  | 'analytics'
  | 'portfolio-cms'
  | 'leads'
  | 'contacts'
  | 'clients'
  | 'deals'
  | 'projects'
  | 'services'
  | 'communications'
  | 'ai-assistant'
  | 'automation'
  | 'n8n'
  | 'api'
  | 'content'
  | 'proposals'
  | 'invoices'
  | 'tasks'
  | 'knowledge-base'
  | 'media'
  | 'reports'
  | 'settings'
  | 'activity-logs';

export interface NavItemDef {
  id: AdminModuleId;
  label: string;
  group: 'Workspace' | 'CRM & Sales' | 'Delivery' | 'AI & Automation' | 'System';
}

export const ADMIN_NAV_ITEMS: NavItemDef[] = [
  { id: 'overview', label: 'Overview', group: 'Workspace' },
  { id: 'analytics', label: 'Analytics Studio', group: 'Workspace' },
  { id: 'portfolio-cms', label: 'Portfolio CMS', group: 'Workspace' },
  { id: 'leads', label: 'Lead Management', group: 'CRM & Sales' },
  { id: 'contacts', label: 'Contacts', group: 'CRM & Sales' },
  { id: 'clients', label: 'Clients', group: 'CRM & Sales' },
  { id: 'deals', label: 'Deals & Pipeline', group: 'CRM & Sales' },
  { id: 'projects', label: 'Projects', group: 'Delivery' },
  { id: 'services', label: 'Services', group: 'Delivery' },
  { id: 'proposals', label: 'Proposals & Documents', group: 'Delivery' },
  { id: 'invoices', label: 'Invoices & Payments', group: 'Delivery' },
  { id: 'tasks', label: 'Tasks & Reminders', group: 'Delivery' },
  { id: 'communications', label: 'Communication Center', group: 'AI & Automation' },
  { id: 'ai-assistant', label: 'AI Assistant', group: 'AI & Automation' },
  { id: 'automation', label: 'Automation Center', group: 'AI & Automation' },
  { id: 'n8n', label: 'n8n Integrations', group: 'AI & Automation' },
  { id: 'api', label: 'API Management', group: 'AI & Automation' },
  { id: 'content', label: 'Content Management', group: 'AI & Automation' },
  { id: 'knowledge-base', label: 'Knowledge Base', group: 'AI & Automation' },
  { id: 'media', label: 'Files & Media', group: 'System' },
  { id: 'reports', label: 'Reports & Exports', group: 'System' },
  { id: 'settings', label: 'Settings', group: 'System' },
  { id: 'activity-logs', label: 'Activity Logs', group: 'System' },
];

export const LEAD_STAGES = [
  { id: 'new', label: 'New', color: '#2563EB' },
  { id: 'contacted', label: 'Contacted', color: '#0EA5E9' },
  { id: 'qualified', label: 'Qualified', color: '#7C3AED' },
  { id: 'discovery', label: 'Discovery', color: '#8B5CF6' },
  { id: 'proposal_sent', label: 'Proposal Sent', color: '#D97706' },
  { id: 'negotiation', label: 'Negotiation', color: '#EA580C' },
  { id: 'won', label: 'Won', color: '#059669' },
  { id: 'lost', label: 'Lost', color: '#DC2626' },
  { id: 'on_hold', label: 'On Hold', color: '#64748B' },
] as const;

export const DEAL_STAGES = [
  { id: 'discovery', label: 'Discovery' },
  { id: 'qualified', label: 'Qualified' },
  { id: 'proposal', label: 'Proposal' },
  { id: 'negotiation', label: 'Negotiation' },
  { id: 'won', label: 'Won' },
  { id: 'lost', label: 'Lost' },
] as const;

export interface LeadRecord {
  id: string;
  leadCode: string;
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
  priority: 'low' | 'medium' | 'high' | 'urgent';
  status: string;
  tags: string[];
  notes: string;
  aiQualification?: {
    summary?: string;
    category?: string;
    requestedServices?: string[];
    estimatedPriority?: string;
    suggestedNextAction?: string;
    impactScore?: number;
    temperature?: 'hot' | 'warm' | 'cold';
    scoringSource?: 'gemini_ai' | 'rule_based';
    reasoning?: string;
    ready?: boolean;
    evaluatedAt?: string;
    reviewedByOwner?: boolean;
  } | null;
  convertedClientId?: string | null;
  lastContactedAt?: string | null;
  nextFollowUpAt?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface LeadNoteRecord {
  id: string;
  leadId: string;
  author: string;
  kind: string;
  body: string;
  createdAt: string;
}

export interface ClientRecord {
  id: string;
  clientCode: string;
  sourceLeadId?: string | null;
  fullName: string;
  companyName: string;
  email: string;
  phone: string;
  website: string;
  industry: string;
  address: string;
  status: 'active' | 'paused' | 'completed' | 'archived';
  tags: string[];
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export interface ContactRecord {
  id: string;
  clientId?: string | null;
  leadId?: string | null;
  fullName: string;
  email: string;
  phone: string;
  companyName: string;
  roleTitle: string;
  linkedinUrl: string;
  tags: string[];
  notes: string;
  createdAt: string;
}

export interface DealRecord {
  id: string;
  title: string;
  clientId?: string | null;
  leadId?: string | null;
  serviceType: string;
  currency: 'INR' | 'USD';
  estimatedValue: string;
  stage: string;
  probability: number;
  expectedCloseDate?: string | null;
  nextAction: string;
  notes: string;
  createdAt: string;
}

export interface CrmProjectRecord {
  id: string;
  clientId?: string | null;
  title: string;
  category: string;
  description: string;
  budget: string;
  currency: 'INR' | 'USD';
  startDate?: string | null;
  deadline?: string | null;
  status: string;
  priority: string;
  progressPercent: number;
  archived: boolean;
  notes: string;
  createdAt: string;
}

export interface MilestoneRecord {
  id: string;
  projectId: string;
  title: string;
  description: string;
  dueDate?: string | null;
  status: 'pending' | 'in_progress' | 'completed';
}

export interface ServiceRecord {
  id: string;
  slug: string;
  title: string;
  category: string;
  tagline: string;
  description: string;
  icon: string;
  features: string[];
  priceRange: string;
  turnaround: string;
  seoTitle: string;
  seoDescription: string;
  isPublished: boolean;
  displayOrder: number;
}

export interface TaskRecord {
  id: string;
  title: string;
  description: string;
  status: 'todo' | 'in_progress' | 'completed' | 'cancelled';
  priority: 'low' | 'medium' | 'high' | 'urgent';
  dueDate?: string | null;
  clientId?: string | null;
  projectId?: string | null;
  leadId?: string | null;
  createdAt: string;
}

export interface MeetingRecord {
  id: string;
  title: string;
  scheduledAt: string;
  durationMinutes: number;
  meetingLink: string;
  location: string;
  status: 'scheduled' | 'completed' | 'cancelled';
  notes: string;
  clientId?: string | null;
  leadId?: string | null;
}

export interface CommunicationRecord {
  id: string;
  channel: 'email' | 'whatsapp' | 'note' | 'call';
  direction: 'inbound' | 'outbound';
  status: string;
  recipientName: string;
  recipientAddress: string;
  subject: string;
  body: string;
  errorMessage: string;
  createdAt: string;
}

export interface EmailTemplateRecord {
  id: string;
  name: string;
  channel: 'email' | 'whatsapp';
  category: string;
  subject: string;
  body: string;
}

export interface ProposalRecord {
  id: string;
  proposalNumber: string;
  title: string;
  clientId?: string | null;
  status: string;
  currency: 'INR' | 'USD';
  totalAmount: string;
  timeline: string;
  scope: string;
  deliverables: string[];
  terms: string;
  validUntil?: string | null;
  createdAt: string;
}

export interface InvoiceItemRecord {
  id?: string;
  description: string;
  quantity: string | number;
  unitPrice: string | number;
  amount?: string | number;
}

export interface InvoiceRecord {
  id: string;
  invoiceNumber: string;
  clientId?: string | null;
  currency: 'INR' | 'USD';
  subtotal: string;
  taxRate: string;
  taxAmount: string;
  total: string;
  paymentStatus: string;
  paymentMethod: string;
  paymentReference: string;
  verifiedByOwner: boolean;
  issueDate: string;
  dueDate?: string | null;
  notes: string;
  items: InvoiceItemRecord[];
}

export interface DocumentRecord {
  id: string;
  title: string;
  folder: string;
  fileUrl: string;
  mimeType: string;
  notes: string;
  clientId?: string | null;
  projectId?: string | null;
  createdAt: string;
}

export interface KnowledgeBaseRecord {
  id: string;
  category: string;
  title: string;
  content: string;
  tags: string[];
  isActive: boolean;
  updatedAt: string;
}

export interface ContentDraftRecord {
  id: string;
  title: string;
  channel: string;
  status: string;
  summary: string;
  body: string;
  tags: string[];
  scheduledFor?: string | null;
  aiGenerated: boolean;
  updatedAt: string;
}

export interface WorkflowRecord {
  id: string;
  name: string;
  category: string;
  description: string;
  triggerEvent: string;
  webhookUrl: string;
  httpMethod: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  headers: Record<string, string>;
  queryParams: Record<string, string>;
  authType: 'none' | 'bearer_env' | 'header_env' | 'hmac_env';
  authSecretEnvName: string;
  timeoutMs: number;
  retryCount: number;
  isEnabled: boolean;
  connectionStatus: string;
  lastTriggeredAt?: string | null;
  lastStatusCode?: number | null;
  lastError?: string;
}

export interface WebhookEventRecord {
  id: string;
  direction: string;
  eventType: string;
  endpoint: string;
  httpMethod: string;
  status: string;
  statusCode?: number | null;
  attemptCount: number;
  durationMs?: number | null;
  errorMessage: string;
  responseBody: string;
  createdAt: string;
}

export interface ApiKeyRecord {
  id: string;
  name: string;
  keyPrefix: string;
  scopes: string[];
  lastUsedAt?: string | null;
  expiresAt?: string | null;
  revokedAt?: string | null;
  createdAt: string;
}

export interface IntegrationStatusItem {
  key: string;
  label: string;
  category: string;
  isConfigured: boolean;
  status: string;
  envVarsRequired: string[];
  note: string;
}

export interface ActivityLogItem {
  id: string;
  actor: string;
  action: string;
  module: string;
  targetType: string;
  targetId: string;
  detail: string;
  ipAddress: string;
  createdAt: string;
}

export interface NotificationItem {
  id: string;
  kind: string;
  title: string;
  body: string;
  entityType: string;
  entityId: string;
  isRead: boolean;
  createdAt: string;
}

export interface DashboardOverviewData {
  stats: {
    totalLeads: number;
    newLeads: number;
    qualifiedLeads: number;
    activeClients: number;
    totalClients: number;
    totalProjects: number;
    activeProjects: number;
    pendingProposals: number;
    pendingInvoices: number;
    upcomingMeetings: number;
    pendingTasks: number;
    totalDeals: number;
    totalPipelineValue: number;
    unreadNotifications: number;
  };
  pipelineCounts: Record<string, number>;
  recentInquiries: LeadRecord[];
  recentActivities: ActivityLogItem[];
  latestCommunications: CommunicationRecord[];
  workflows: Array<{
    id: string;
    name: string;
    triggerEvent: string;
    isEnabled: boolean;
    connectionStatus: string;
    lastTriggeredAt?: string | null;
    lastStatusCode?: number | null;
  }>;
  recentWebhookEvents: WebhookEventRecord[];
  integrations: IntegrationStatusItem[];
}

export function formatMoney(amount: number | string, currency: 'INR' | 'USD' = 'INR'): string {
  const num = Number(amount) || 0;
  return new Intl.NumberFormat(currency === 'INR' ? 'en-IN' : 'en-US', {
    style: 'currency',
    currency,
    maximumFractionDigits: num % 1 === 0 ? 0 : 2,
  }).format(num);
}

export function formatShortDate(iso?: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
}

export function statusColorClass(status: string): string {
  switch (status) {
    case 'connected':
    case 'success':
    case 'won':
    case 'paid':
    case 'active':
    case 'completed':
    case 'approved':
    case 'published':
      return 'text-emerald-700 dark:text-emerald-400';
    case 'error':
    case 'failed':
    case 'lost':
    case 'overdue':
    case 'cancelled':
    case 'declined':
    case 'urgent':
      return 'text-rose-700 dark:text-rose-400';
    case 'pending_config':
    case 'pending_verification':
    case 'pending_integration':
    case 'on_hold':
    case 'negotiation':
    case 'proposal_sent':
    case 'review':
      return 'text-amber-700 dark:text-amber-400';
    case 'qualified':
    case 'discovery':
      return 'text-violet-700 dark:text-violet-400';
    default:
      return 'text-[var(--ink-secondary)]';
  }
}

export type LeadTemperature = 'hot' | 'warm' | 'cold';

export function getLeadTemperature(lead: LeadRecord): LeadTemperature {
  const explicit = lead.aiQualification?.temperature;
  if (explicit === 'hot' || explicit === 'warm' || explicit === 'cold') return explicit;
  const score = lead.aiQualification?.impactScore;
  if (typeof score === 'number' && Number.isFinite(score)) {
    if (score >= 75) return 'hot';
    if (score >= 45) return 'warm';
    return 'cold';
  }
  if (lead.priority === 'urgent' || lead.priority === 'high') return 'hot';
  if (lead.priority === 'low') return 'cold';
  return 'warm';
}

export function leadTemperatureMeta(temp: LeadTemperature): {
  label: 'Hot Lead' | 'Warm Lead' | 'Cold Lead';
  shortLabel: 'Hot' | 'Warm' | 'Cold';
  textClass: string;
  badgeClass: string;
  dotColor: string;
} {
  switch (temp) {
    case 'hot':
      return {
        label: 'Hot Lead',
        shortLabel: 'Hot',
        textClass: 'text-rose-700 dark:text-rose-400',
        badgeClass: 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/40 dark:text-rose-300 dark:border-rose-800',
        dotColor: '#DC2626',
      };
    case 'warm':
      return {
        label: 'Warm Lead',
        shortLabel: 'Warm',
        textClass: 'text-amber-700 dark:text-amber-400',
        badgeClass: 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800',
        dotColor: '#D97706',
      };
    default:
      return {
        label: 'Cold Lead',
        shortLabel: 'Cold',
        textClass: 'text-sky-700 dark:text-sky-400',
        badgeClass: 'bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-950/40 dark:text-sky-300 dark:border-sky-800',
        dotColor: '#0284C7',
      };
  }
}


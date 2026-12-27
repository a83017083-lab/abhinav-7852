export type CrmRole = 'owner' | 'account_manager' | 'team_member' | 'finance';

export const ROLE_LABELS: Record<CrmRole, string> = {
  owner: 'Owner',
  account_manager: 'Account Manager',
  team_member: 'Team Member',
  finance: 'Finance',
};

export type AdminModuleId =
  | 'overview'
  | 'analytics'
  | 'ai-os'
  | 'portfolio-cms'
  | 'leads'
  | 'companies'
  | 'contacts'
  | 'clients'
  | 'deals'
  | 'follow-ups'
  | 'custom-fields'
  | 'projects'
  | 'services'
  | 'proposals'
  | 'invoices'
  | 'tasks'
  | 'client-requests'
  | 'campaigns'
  | 'team'
  | 'communications'
  | 'content'
  | 'knowledge-base'
  | 'media'
  | 'reports'
  | 'integrations-hub'
  | 'automation-center'
  | 'ai-agents'
  | 'mcp-server'
  | 'api-webhooks'
  | 'execution-monitor'
  | 'settings'
  | 'activity-logs';

export type NavGroupId =
  | 'Workspace'
  | 'CRM & Sales'
  | 'Delivery'
  | 'AI & Intelligence'
  | 'Integrations Hub'
  | 'Automation'
  | 'System';

export interface NavItemDef {
  id: AdminModuleId;
  label: string;
  group: NavGroupId;
}

export const ADMIN_NAV_ITEMS: NavItemDef[] = [
  { id: 'overview', label: 'Overview', group: 'Workspace' },
  { id: 'analytics', label: 'Analytics Studio', group: 'Workspace' },
  { id: 'ai-os', label: 'AI Operating System', group: 'AI & Intelligence' },
  { id: 'portfolio-cms', label: 'Portfolio CMS', group: 'Workspace' },
  { id: 'leads', label: 'Lead Management', group: 'CRM & Sales' },
  { id: 'companies', label: 'Companies', group: 'CRM & Sales' },
  { id: 'contacts', label: 'Contacts', group: 'CRM & Sales' },
  { id: 'clients', label: 'Clients', group: 'CRM & Sales' },
  { id: 'deals', label: 'Deals & Pipeline', group: 'CRM & Sales' },
  { id: 'follow-ups', label: 'Follow-ups & Reminders', group: 'CRM & Sales' },
  { id: 'campaigns', label: 'Campaigns', group: 'CRM & Sales' },
  { id: 'projects', label: 'Projects', group: 'Delivery' },
  { id: 'services', label: 'Services', group: 'Delivery' },
  { id: 'proposals', label: 'Proposals & Documents', group: 'Delivery' },
  { id: 'invoices', label: 'Finance & Invoices', group: 'Delivery' },
  { id: 'tasks', label: 'Tasks & Meetings', group: 'Delivery' },
  { id: 'client-requests', label: 'Client Requests', group: 'Delivery' },
  { id: 'integrations-hub', label: 'Integrations Hub', group: 'Integrations Hub' },
  { id: 'automation-center', label: 'Automation Center', group: 'Automation' },
  { id: 'ai-agents', label: 'AI Agents', group: 'Automation' },
  { id: 'mcp-server', label: 'MCP Server', group: 'Automation' },
  { id: 'api-webhooks', label: 'API & Webhook Manager', group: 'Automation' },
  { id: 'execution-monitor', label: 'Execution Monitor', group: 'Automation' },
  { id: 'team', label: 'Team Management', group: 'System' },
  { id: 'communications', label: 'Communication Center', group: 'AI & Intelligence' },
  { id: 'content', label: 'Content Management', group: 'AI & Intelligence' },
  { id: 'knowledge-base', label: 'Knowledge Base', group: 'AI & Intelligence' },
  { id: 'custom-fields', label: 'Custom Fields', group: 'System' },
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
  assignedToId?: string | null;
  assignedToName?: string;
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
  assignedToId?: string | null;
  assignedToName?: string;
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
  assignedTeamMemberIds?: string[];
  leadOwnerName?: string;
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

export interface TaskCommentRecord {
  id: string;
  author: string;
  body: string;
  createdAt: string;
}

export interface TaskRecord {
  id: string;
  title: string;
  description: string;
  status: 'todo' | 'in_progress' | 'completed' | 'cancelled';
  priority: 'low' | 'medium' | 'high' | 'urgent';
  dueDate?: string | null;
  assignedToId?: string | null;
  assignedToName?: string;
  comments?: TaskCommentRecord[];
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

export interface TeamDirectoryItem {
  id: string;
  fullName: string;
  role: CrmRole;
  jobTitle: string;
  status: string;
}

export interface TeamMemberRecord {
  id: string;
  fullName: string;
  email: string;
  phone: string;
  role: CrmRole;
  jobTitle: string;
  department: string;
  status: 'active' | 'inactive' | 'on_leave';
  capacityHoursPerWeek: number;
  skills: string[];
  notes: string;
  workload?: {
    openTasks: number;
    completedTasks: number;
    activeProjects: number;
    openRequests: number;
  };
  createdAt: string;
}

export interface TeamAccountRecord {
  id: string;
  username: string;
  email?: string | null;
  displayName: string;
  role: CrmRole;
  department: string;
  phone?: string;
  isActive: boolean;
  createdAt: string;
}

export interface RetainerRecord {
  id: string;
  clientId?: string | null;
  title: string;
  monthlyAmount: string;
  currency: 'INR' | 'USD';
  billingCycle: 'monthly' | 'quarterly' | 'annual';
  status: 'active' | 'renewing' | 'paused' | 'cancelled';
  startDate?: string | null;
  renewalDate?: string | null;
  includedHours: number;
  usedHours: number;
  notes: string;
  createdAt: string;
}

export interface ExpenseRecord {
  id: string;
  title: string;
  category: string;
  vendor: string;
  amount: string;
  currency: 'INR' | 'USD';
  incurredAt: string;
  status: 'recorded' | 'approved' | 'reimbursed';
  notes: string;
  createdAt: string;
}

export interface CampaignRecord {
  id: string;
  clientId?: string | null;
  name: string;
  channel: string;
  status: 'planning' | 'active' | 'paused' | 'completed';
  budget: string;
  spend: string;
  currency: 'INR' | 'USD';
  leadsGenerated: number;
  conversions: number;
  revenueAttributed: string;
  startDate?: string | null;
  endDate?: string | null;
  notes: string;
  createdAt: string;
}

export interface ClientRequestComment {
  id: string;
  author: string;
  role: string;
  body: string;
  createdAt: string;
}

export interface ClientRequestRecord {
  id: string;
  ticketCode: string;
  clientId?: string | null;
  projectId?: string | null;
  title: string;
  description: string;
  category: string;
  status: 'open' | 'in_progress' | 'waiting_client' | 'resolved' | 'closed';
  priority: 'low' | 'medium' | 'high' | 'urgent';
  assignedToId?: string | null;
  assignedToName: string;
  dueDate?: string | null;
  comments: ClientRequestComment[];
  createdAt: string;
}

export interface AiOsConfig {
  assistantName: string;
  roleDescription: string;
  organisationName: string;
  applicationName: string;
  ownerName: string;
  founderName: string;
  coFounderName: string;
  businessFocus: string;
  locationText: string;
  systemInstructions: string;
  defaultModel: 'gemini-helium' | 'gemini-4-neon' | 'gemini-3.5-flash-lite';
  responseStyle: 'concise' | 'balanced' | 'detailed';
  strictGrounding: boolean;
  memoryEnabled: boolean;
}

export interface AiConversation {
  id: string;
  ownerUsername: string;
  ownerRole: CrmRole;
  title: string;
  contextModule: string;
  createdAt: string;
  updatedAt: string;
}

export interface AiSourceChip {
  module: string;
  label: string;
  count: number;
}

export interface AiMessage {
  id: string;
  conversationId: string;
  role: 'user' | 'assistant';
  content: string;
  sources: AiSourceChip[];
  confidence: 'verified' | 'partial' | 'unverified';
  contextModule: string;
  modelUsed: string;
  createdAt: string;
}

export interface AiActionProposal {
  id: string;
  conversationId?: string | null;
  requestedBy: string;
  requestedRole: CrmRole;
  actionType: string;
  title: string;
  summary: string;
  affectedEntity: string;
  payload: Record<string, unknown>;
  status: 'pending_approval' | 'approved' | 'rejected';
  decisionBy?: string | null;
  decisionNote?: string | null;
  decidedAt?: string | null;
  executionResult?: Record<string, unknown> | null;
  createdAt: string;
}

export interface AiMemoryItem {
  id: string;
  category: 'organisation' | 'business_knowledge' | 'documentation' | 'user_preference' | 'approved_instruction';
  title: string;
  content: string;
  isVerifiedFact: boolean;
  scope: 'global' | 'owner_only' | 'user';
  ownerUsername: string;
  version: number;
  updatedBy: string;
  updatedAt: string;
}

export interface AiAuditLog {
  id: string;
  actor: string;
  actorRole: string;
  action: string;
  contextModule: string;
  promptSummary: string;
  sourcesUsed: string[];
  groundedStatus: string;
  modelUsed: string;
  latencyMs: number;
  errorMessage: string;
  createdAt: string;
}

export interface AiInsightsPayload {
  doFirst: Array<{ title: string; detail: string; module: AdminModuleId; severity: 'urgent' | 'high' | 'medium' }>;
  goingWell: Array<{ title: string; detail: string; module: AdminModuleId }>;
  pendingApprovalsCount: number;
  role: CrmRole;
  geminiConfigured: boolean;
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
  role?: CrmRole;
  stats: {
    totalLeads: number;
    newLeads: number;
    qualifiedLeads: number;
    activeClients: number;
    totalClients: number;
    totalProjects: number;
    activeProjects: number;
    completedProjects?: number;
    pendingProposals: number;
    pendingInvoices: number;
    overdueInvoices?: number;
    monthlyRevenue?: number;
    monthlyExpenses?: number;
    retainerMrr?: number;
    upcomingMeetings: number;
    pendingTasks: number;
    totalDeals: number;
    totalPipelineValue: number;
    openClientRequests?: number;
    activeCampaigns?: number;
    teamMembersCount?: number;
    pendingApprovals?: number;
    unreadNotifications: number;
  };
  pipelineCounts: Record<string, number>;
  recentInquiries: LeadRecord[];
  recentActivities: ActivityLogItem[];
  latestCommunications: CommunicationRecord[];
  pendingProposals?: AiActionProposal[];
  teamWorkload?: Array<{
    id: string;
    fullName: string;
    role: string;
    jobTitle: string;
    openTasks: number;
    activeProjects: number;
  }>;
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


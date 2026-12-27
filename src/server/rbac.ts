export type CrmRole = 'owner' | 'account_manager' | 'team_member' | 'finance';

export const CRM_ROLES: CrmRole[] = ['owner', 'account_manager', 'team_member', 'finance'];

export const ROLE_LABELS: Record<CrmRole, string> = {
  owner: 'Owner',
  account_manager: 'Account Manager',
  team_member: 'Team Member',
  finance: 'Finance',
};

export const ROLE_DESCRIPTIONS: Record<CrmRole, string> = {
  owner: 'Full visibility across clients, sales, delivery, finance, team accounts, AI OS config, and security.',
  account_manager: 'Manages leads, companies, deals, proposals, clients, projects, campaigns, follow-ups, and client requests.',
  team_member: 'Works on assigned projects, tasks, follow-ups, deadlines, client requests, and campaigns.',
  finance: 'Manages invoices, payments, overdue follow-ups, retainers, expenses, and financial reports.',
};

const ALL_MODULES = [
  'overview',
  'analytics',
  'ai-os',
  'portfolio-cms',
  'leads',
  'companies',
  'contacts',
  'clients',
  'deals',
  'follow-ups',
  'custom-fields',
  'projects',
  'services',
  'proposals',
  'invoices',
  'tasks',
  'client-requests',
  'campaigns',
  'team',
  'communications',
  'content',
  'knowledge-base',
  'media',
  'reports',
  'integrations-hub',
  'automation-center',
  'ai-agents',
  'mcp-server',
  'api-webhooks',
  'execution-monitor',
  'settings',
  'activity-logs',
] as const;

export type RbacModuleId = (typeof ALL_MODULES)[number];

export const ROLE_MODULES: Record<CrmRole, ReadonlySet<string>> = {
  owner: new Set(ALL_MODULES),
  account_manager: new Set([
    'overview',
    'analytics',
    'ai-os',
    'leads',
    'companies',
    'contacts',
    'clients',
    'deals',
    'follow-ups',
    'projects',
    'services',
    'proposals',
    'tasks',
    'client-requests',
    'campaigns',
    'communications',
    'content',
    'knowledge-base',
    'reports',
  ]),
  team_member: new Set([
    'overview',
    'ai-os',
    'follow-ups',
    'projects',
    'tasks',
    'client-requests',
    'campaigns',
    'communications',
    'knowledge-base',
    'media',
  ]),
  finance: new Set([
    'overview',
    'analytics',
    'ai-os',
    'companies',
    'clients',
    'follow-ups',
    'proposals',
    'invoices',
    'reports',
  ]),
};

/**
 * Strict fail-closed role normalization. Returns null for unknown/missing roles
 * so callers MUST reject or handle explicitly instead of escalating to 'owner'.
 */
export function normalizeCrmRole(raw: unknown): CrmRole | null {
  if (raw === 'owner' || raw === 'account_manager' || raw === 'team_member' || raw === 'finance') {
    return raw;
  }
  return null;
}

export function isValidCrmRole(raw: unknown): raw is CrmRole {
  return normalizeCrmRole(raw) !== null;
}

export function canAccessModule(role: CrmRole, moduleId: string): boolean {
  return ROLE_MODULES[role]?.has(moduleId) ?? false;
}

export function getAllowedModules(role: CrmRole): string[] {
  return Array.from(ROLE_MODULES[role] ?? []);
}

export function canPerformAiAction(role: CrmRole, actionType: string): boolean {
  if (role === 'owner') return true;
  if (role === 'account_manager') {
    return new Set([
      'create_lead',
      'create_company',
      'create_client',
      'create_task',
      'create_follow_up',
      'update_deal_stage',
      'create_client_request',
      'draft_communication',
      'create_note',
    ]).has(actionType);
  }
  if (role === 'team_member') {
    return new Set(['create_task', 'create_follow_up', 'create_client_request', 'create_note']).has(actionType);
  }
  if (role === 'finance') {
    return new Set(['create_invoice_draft', 'create_follow_up', 'draft_communication', 'create_note']).has(actionType);
  }
  return false;
}

/**
 * High-impact or cross-module mutations strictly require Owner approval
 * (or Finance non-self approval for invoice drafts? Keeping Owner-only for
 * maximum safety prevents self-approval abuse).
 */
export function canApproveAiProposal(role: CrmRole, actionType: string): boolean {
  if (role === 'owner') return true;
  if (actionType === 'create_note' || actionType === 'create_follow_up' || actionType === 'create_task') {
    return role === 'account_manager';
  }
  return false;
}

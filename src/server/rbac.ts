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
  account_manager: 'Manages leads, deals, proposals, clients, projects, campaigns, and client requests.',
  team_member: 'Works on assigned projects, tasks, deadlines, client requests, and campaigns.',
  finance: 'Manages invoices, payments, overdue follow-ups, retainers, expenses, and financial reports.',
};

const ALL_MODULES = [
  'overview',
  'analytics',
  'ai-os',
  'portfolio-cms',
  'leads',
  'contacts',
  'clients',
  'deals',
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
    'contacts',
    'clients',
    'deals',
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
    'clients',
    'proposals',
    'invoices',
    'reports',
  ]),
};

export function normalizeCrmRole(raw: unknown): CrmRole {
  if (raw === 'owner' || raw === 'account_manager' || raw === 'team_member' || raw === 'finance') {
    return raw;
  }
  return 'owner';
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
      'create_client',
      'create_task',
      'update_deal_stage',
      'create_client_request',
      'draft_communication',
      'create_note',
    ]).has(actionType);
  }
  if (role === 'team_member') {
    return new Set(['create_task', 'create_client_request', 'create_note']).has(actionType);
  }
  if (role === 'finance') {
    return new Set(['create_invoice_draft', 'draft_communication', 'create_note']).has(actionType);
  }
  return false;
}

export function canApproveAiProposal(role: CrmRole, actionType: string): boolean {
  if (role === 'owner') return true;
  if (actionType === 'create_invoice_draft') return role === 'finance';
  if (actionType === 'create_client' || actionType === 'update_deal_stage') {
    return role === 'account_manager';
  }
  return false;
}

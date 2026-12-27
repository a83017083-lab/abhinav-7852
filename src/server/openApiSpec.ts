export function buildOpenApiSpec(baseUrl: string) {
  return {
    openapi: '3.1.0',
    info: {
      title: 'PROJECT TITAN OS — AI Operating System & Personal CRM API',
      version: '2.1.0',
      description:
        'Enterprise versioned REST API powering the public portfolio, multi-role Personal CRM & Admin Console (Owner, Account Manager, Team Member, Finance), Central AI Operating System, Built-in Automation Engine (no n8n), Integration Hub, MCP Server & External MCP Client, and Automated Backups.',
    },
    servers: [{ url: baseUrl || '/', description: 'Shared Titan OS Backend API' }],
    components: {
      securitySchemes: {
        AdminSessionCookie: {
          type: 'apiKey',
          in: 'cookie',
          name: 'admin_session',
          description: 'HttpOnly session issued after Username + Password login. Mutations require X-Requested-With: XMLHttpRequest.',
        },
        BearerAuth: {
          type: 'http',
          scheme: 'bearer',
          description: 'Session bearer token or scoped MCP/API key.',
        },
      },
    },
    security: [{ AdminSessionCookie: [] }, { BearerAuth: [] }],
    paths: {
      '/api/health': {
        get: { summary: 'Live health, DB latency, pool stats, and uptime check', tags: ['System'], security: [], responses: { '200': { description: 'Healthy status payload.' } } },
      },
      '/api/v1/dashboard': {
        get: { summary: 'Role-aware SQL-aggregated CRM & business health dashboard summary with currency grouping', tags: ['Dashboard'], responses: { '200': { description: 'KPIs, pipeline breakdown, recent records, pending AI approvals.' } } },
      },
      '/api/v1/analytics': {
        get: { summary: 'Advanced analytics KPIs, trends, deltas, distributions, and activity heatmap', tags: ['Dashboard'], responses: { '200': { description: 'Analytics payload.' } } },
      },
      '/api/v1/search': {
        get: { summary: 'Global RBAC-filtered search across 17 entities with escaped LIKE and real SQL COUNT(*) totals', tags: ['Search'], responses: { '200': { description: 'Matches and totals.' } } },
      },
      '/api/v1/leads': {
        get: { summary: 'Paginated leads list (?page=&limit=&q=&status=&priority=&source=)', tags: ['Leads'], responses: { '200': { description: 'Paginated leads.' } } },
        post: { summary: 'Create lead with baseline scoring and lead.created event', tags: ['Leads'], responses: { '201': { description: 'Created lead.' } } },
      },
      '/api/v1/leads/import': {
        post: { summary: 'Transactional RFC-4180 CSV lead import with deduplication & scoring', tags: ['Leads'], responses: { '201': { description: 'Import counts and inserted rows.' } } },
      },
      '/api/v1/leads/export': {
        get: { summary: 'Export leads CSV (formula-injection escaped)', tags: ['Leads'], responses: { '200': { description: 'text/csv download.' } } },
      },
      '/api/v1/leads/{id}/merge': {
        post: { summary: 'Transactional lead merge reassigning notes, deals, tasks, meetings, comms, contacts', tags: ['Leads'], responses: { '200': { description: 'Merged lead.' } } },
      },
      '/api/v1/leads/{id}/convert-to-client': {
        post: { summary: 'Transactional case-insensitive lead conversion to client', tags: ['Leads'], responses: { '200': { description: 'Created or linked client.' } } },
      },
      '/api/v1/leads/{id}/qualify': {
        post: { summary: 'XML-delimited, Zod-validated AI lead qualification', tags: ['Leads', 'AI OS'], responses: { '200': { description: 'Qualification draft.' } } },
      },
      '/api/v1/companies': {
        get: { summary: 'Paginated companies list with search', tags: ['Companies'], responses: { '200': { description: 'Paginated companies.' } } },
        post: { summary: 'Create company account', tags: ['Companies'], responses: { '201': { description: 'Created company.' } } },
      },
      '/api/v1/companies/export': {
        get: { summary: 'Export companies CSV', tags: ['Companies'], responses: { '200': { description: 'CSV file.' } } },
      },
      '/api/v1/companies/{id}': {
        get: { summary: 'Company detail with linked contacts, clients, deals, leads', tags: ['Companies'], responses: { '200': { description: 'Company 360 view.' } } },
        patch: { summary: 'Update company', tags: ['Companies'], responses: { '200': { description: 'Updated company.' } } },
        delete: { summary: 'Soft-delete company', tags: ['Companies'], responses: { '200': { description: 'Deleted.' } } },
      },
      '/api/v1/custom-fields': {
        get: { summary: 'List custom field definitions', tags: ['Custom Fields'], responses: { '200': { description: 'Definitions.' } } },
        post: { summary: 'Create custom field definition (Owner)', tags: ['Custom Fields'], responses: { '201': { description: 'Created definition.' } } },
      },
      '/api/v1/custom-fields/values/{entityType}/{entityId}': {
        get: { summary: 'Read custom field values for a CRM entity', tags: ['Custom Fields'], responses: { '200': { description: 'Values map.' } } },
        put: { summary: 'Upsert custom field values for a CRM entity', tags: ['Custom Fields'], responses: { '200': { description: 'Saved values.' } } },
      },
      '/api/v1/notes': {
        get: { summary: 'List universal CRM notes (?entityType=&entityId=)', tags: ['Notes'], responses: { '200': { description: 'Notes list.' } } },
        post: { summary: 'Create note', tags: ['Notes'], responses: { '201': { description: 'Created note.' } } },
      },
      '/api/v1/follow-ups': {
        get: { summary: 'List follow-ups & reminders (?status=&entityType=)', tags: ['Follow-ups'], responses: { '200': { description: 'Follow-ups list.' } } },
        post: { summary: 'Schedule follow-up reminder', tags: ['Follow-ups'], responses: { '201': { description: 'Created follow-up.' } } },
      },
      '/api/v1/pipelines': {
        get: { summary: 'List customizable deal pipelines & stages', tags: ['Deals'], responses: { '200': { description: 'Pipelines with stages.' } } },
      },
      '/api/v1/clients': {
        get: { summary: 'Paginated clients list', tags: ['Clients'], responses: { '200': { description: 'Clients list.' } } },
        post: { summary: 'Create client', tags: ['Clients'], responses: { '201': { description: 'Created client.' } } },
      },
      '/api/v1/contacts': {
        get: { summary: 'Paginated contacts list', tags: ['Contacts'], responses: { '200': { description: 'Contacts list.' } } },
        post: { summary: 'Create contact', tags: ['Contacts'], responses: { '201': { description: 'Created contact.' } } },
      },
      '/api/v1/deals': {
        get: { summary: 'Paginated deals & sales pipeline', tags: ['Deals'], responses: { '200': { description: 'Deals list.' } } },
        post: { summary: 'Create deal (emits deal.created)', tags: ['Deals'], responses: { '201': { description: 'Created deal.' } } },
      },
      '/api/v1/projects': {
        get: { summary: 'Paginated projects list', tags: ['Projects'], responses: { '200': { description: 'Projects list.' } } },
        post: { summary: 'Create project', tags: ['Projects'], responses: { '201': { description: 'Created project.' } } },
      },
      '/api/v1/tasks': {
        get: { summary: 'Paginated tasks list', tags: ['Tasks'], responses: { '200': { description: 'Tasks list.' } } },
        post: { summary: 'Create task (emits task.created)', tags: ['Tasks'], responses: { '201': { description: 'Created task.' } } },
      },
      '/api/v1/tasks/{id}/comments': {
        post: { summary: 'Atomically append a JSONB comment to a task', tags: ['Tasks'], responses: { '201': { description: 'Updated task.' } } },
      },
      '/api/v1/meetings': {
        get: { summary: 'List meetings & discovery calls', tags: ['Meetings'], responses: { '200': { description: 'Meetings list.' } } },
        post: { summary: 'Schedule meeting with strict date & URL validation', tags: ['Meetings'], responses: { '201': { description: 'Created meeting.' } } },
      },
      '/api/v1/proposals': {
        get: { summary: 'Paginated proposals list', tags: ['Proposals'], responses: { '200': { description: 'Proposals list.' } } },
        post: { summary: 'Create proposal draft (Owner-only approval)', tags: ['Proposals'], responses: { '201': { description: 'Created proposal.' } } },
      },
      '/api/v1/invoices': {
        get: { summary: 'Paginated invoices (active items only)', tags: ['Finance'], responses: { '200': { description: 'Invoices list.' } } },
        post: { summary: 'Transactional invoice creation with server-calculated tax & totals', tags: ['Finance'], responses: { '201': { description: 'Created invoice.' } } },
      },
      '/api/v1/invoices/{id}': {
        patch: { summary: 'State-machine invoice update (Owner-only Paid verification)', tags: ['Finance'], responses: { '200': { description: 'Updated invoice.' } } },
      },
      '/api/v1/retainers': {
        get: { summary: 'List client retainers & hours', tags: ['Finance'], responses: { '200': { description: 'Retainers list.' } } },
        post: { summary: 'Create client retainer', tags: ['Finance'], responses: { '201': { description: 'Created retainer.' } } },
      },
      '/api/v1/expenses': {
        get: { summary: 'List business expenses', tags: ['Finance'], responses: { '200': { description: 'Expenses list.' } } },
        post: { summary: 'Record business expense', tags: ['Finance'], responses: { '201': { description: 'Created expense.' } } },
      },
      '/api/v1/campaigns': {
        get: { summary: 'List marketing campaigns & ROI metrics', tags: ['Campaigns'], responses: { '200': { description: 'Campaigns list.' } } },
      },
      '/api/v1/client-requests': {
        get: { summary: 'List client requests & support tickets', tags: ['Client Requests'], responses: { '200': { description: 'Client requests list.' } } },
      },
      '/api/v1/team/accounts': {
        get: { summary: 'Owner-only: list team login accounts', tags: ['Team'], responses: { '200': { description: 'Team login accounts.' } } },
        post: { summary: 'Owner-only: create role-scoped team login account', tags: ['Team'], responses: { '201': { description: 'Created account.' } } },
      },
      '/api/v1/ai-os/chat': {
        post: { summary: 'Ask Central AI OS using live role-filtered CRM data & history', tags: ['AI OS'], responses: { '200': { description: 'Grounded reply, sources, proposals.' } } },
      },
      '/api/v1/ai-os/approvals/{id}/approve': {
        post: { summary: 'Atomically approve & execute AI proposal (CAS transaction)', tags: ['AI OS'], responses: { '200': { description: 'Execution result.' } } },
      },
      '/api/v1/automations/overview': {
        get: { summary: 'Automation engine metrics, queue depth, worker heartbeat, avg duration', tags: ['Automation'], responses: { '200': { description: 'Overview stats.' } } },
      },
      '/api/v1/automations/workflows': {
        get: { summary: 'List internal workflows (no n8n)', tags: ['Automation'], responses: { '200': { description: 'Workflows list.' } } },
        post: { summary: 'Create workflow', tags: ['Automation'], responses: { '201': { description: 'Created workflow.' } } },
      },
      '/api/v1/automations/workflows/{id}/pause': {
        post: { summary: 'Pause workflow execution', tags: ['Automation'], responses: { '200': { description: 'Paused workflow.' } } },
      },
      '/api/v1/automations/workflows/{id}/resume': {
        post: { summary: 'Resume workflow execution', tags: ['Automation'], responses: { '200': { description: 'Active workflow.' } } },
      },
      '/api/v1/automations/workflows/{id}/versions': {
        get: { summary: 'List immutable workflow version snapshots', tags: ['Automation'], responses: { '200': { description: 'Version snapshots.' } } },
      },
      '/api/v1/automations/workflows/{id}/versions/{version}/rollback': {
        post: { summary: 'Rollback workflow graph to a prior snapshot', tags: ['Automation'], responses: { '200': { description: 'Restored workflow.' } } },
      },
      '/api/v1/automations/schedules': {
        get: { summary: 'List cron workflow schedules', tags: ['Automation'], responses: { '200': { description: 'Schedules.' } } },
        post: { summary: 'Create cron workflow schedule', tags: ['Automation'], responses: { '201': { description: 'Created schedule.' } } },
      },
      '/api/v1/automations/ai-agents/{id}/tools': {
        patch: { summary: 'Update AI agent allowed tools list', tags: ['Automation', 'AI OS'], responses: { '200': { description: 'Updated agent.' } } },
      },
      '/api/webhooks/in/{token}': {
        post: { summary: 'Public signed webhook trigger (raw-body HMAC + rate limit)', tags: ['Webhooks'], security: [], responses: { '202': { description: 'Enqueued automation run.' } } },
      },
      '/api/v1/integrations/catalog': {
        get: { summary: 'Integration Hub catalog with live connection statuses', tags: ['Integrations'], responses: { '200': { description: 'Catalog.' } } },
      },
      '/api/v1/integrations/health-check': {
        post: { summary: 'Probe all connected integration accounts & refresh statuses', tags: ['Integrations'], responses: { '200': { description: 'Health check report.' } } },
      },
      '/api/v1/mcp/external-servers': {
        get: { summary: 'List configured external MCP servers', tags: ['MCP'], responses: { '200': { description: 'External MCP servers.' } } },
        post: { summary: 'Register external MCP server (encrypted token, SSRF guarded)', tags: ['MCP'], responses: { '201': { description: 'Created server.' } } },
      },
      '/mcp': {
        post: { summary: 'Streamable HTTP MCP JSON-RPC 2.0 endpoint (fail-closed allowedTools + approval gating)', tags: ['MCP'], responses: { '200': { description: 'JSON-RPC 2.0 response.' } } },
      },
      '/api/v1/backups/create-db-backup': {
        post: { summary: 'Create secret-redacted PostgreSQL JSON snapshot logged in system_backups', tags: ['Backups'], responses: { '201': { description: 'Backup record.' } } },
      },
      '/api/v1/backups/{id}/verify-restore': {
        post: { summary: 'Verify backup SHA-256 checksum & schema integrity (dry-run)', tags: ['Backups'], responses: { '200': { description: 'Verification report.' } } },
      },
      '/api/v1/preferences': {
        get: { summary: 'Load authenticated user dashboard preferences from PostgreSQL', tags: ['System'], responses: { '200': { description: 'Preferences JSON.' } } },
        put: { summary: 'Save authenticated user dashboard preferences', tags: ['System'], responses: { '200': { description: 'Merged preferences.' } } },
      },
      '/api/v1/activity-logs': {
        get: { summary: 'Searchable audit trail across logins, CMS, CRM, AI OS, automation, backups', tags: ['System'], responses: { '200': { description: 'Audit logs.' } } },
      },
      '/api/v1/openapi.json': {
        get: { summary: 'OpenAPI 3.1 specification JSON', tags: ['Docs'], security: [], responses: { '200': { description: 'OpenAPI JSON.' } } },
      },
    },
  };
}

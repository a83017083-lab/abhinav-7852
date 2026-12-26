export function buildOpenApiSpec(baseUrl: string) {
  return {
    openapi: '3.1.0',
    info: {
      title: 'ABHINAV KUMAR — Private CRM & Admin Panel API',
      version: '2.0.0',
      description:
        'Versioned REST API powering the public portfolio, multi-role Private CRM & Admin Panel (Owner, Account Manager, Team Member, Finance), and Central AI Operating System. Protected by role-scoped httpOnly sessions.',
    },
    servers: [{ url: baseUrl || '/', description: 'Shared Backend API' }],
    components: {
      securitySchemes: {
        AdminSessionCookie: {
          type: 'apiKey',
          in: 'cookie',
          name: 'admin_session',
          description: 'Session issued after Username + Password login.',
        },
        BearerAuth: {
          type: 'http',
          scheme: 'bearer',
          description: 'Session bearer token.',
        },
      },
    },
    security: [{ AdminSessionCookie: [] }, { BearerAuth: [] }],
    paths: {
      '/api/v1/dashboard': {
        get: {
          summary: 'Role-aware CRM & business health dashboard summary',
          tags: ['Dashboard'],
          responses: { '200': { description: 'KPIs, pipeline breakdown, recent records, pending AI approvals.' } },
        },
      },
      '/api/v1/leads': {
        get: { summary: 'List leads with search, status, priority, and source filters', tags: ['Leads'], responses: { '200': { description: 'Array of leads.' } } },
        post: { summary: 'Create a new lead record', tags: ['Leads'], responses: { '201': { description: 'Created lead.' } } },
      },
      '/api/v1/leads/{id}/convert-to-client': {
        post: { summary: 'Convert a lead into a client without duplication', tags: ['Leads'], responses: { '200': { description: 'Created or linked client.' } } },
      },
      '/api/v1/leads/{id}/qualify': {
        post: { summary: 'Run reviewable AI lead qualification summary', tags: ['Leads', 'AI OS'], responses: { '200': { description: 'Editable AI qualification draft.' } } },
      },
      '/api/v1/clients': {
        get: { summary: 'List clients', tags: ['Clients'], responses: { '200': { description: 'Clients list.' } } },
        post: { summary: 'Create client', tags: ['Clients'], responses: { '201': { description: 'Created client.' } } },
      },
      '/api/v1/contacts': {
        get: { summary: 'List contacts', tags: ['Contacts'], responses: { '200': { description: 'Contacts list.' } } },
        post: { summary: 'Create contact', tags: ['Contacts'], responses: { '201': { description: 'Created contact.' } } },
      },
      '/api/v1/deals': {
        get: { summary: 'List deals & sales pipeline', tags: ['Deals'], responses: { '200': { description: 'Deals list.' } } },
        post: { summary: 'Create deal', tags: ['Deals'], responses: { '201': { description: 'Created deal.' } } },
      },
      '/api/v1/projects': {
        get: { summary: 'List projects', tags: ['Projects'], responses: { '200': { description: 'Projects list.' } } },
        post: { summary: 'Create project', tags: ['Projects'], responses: { '201': { description: 'Created project.' } } },
      },
      '/api/v1/tasks': {
        get: { summary: 'List tasks & assignments', tags: ['Tasks'], responses: { '200': { description: 'Tasks list.' } } },
        post: { summary: 'Create task', tags: ['Tasks'], responses: { '201': { description: 'Created task.' } } },
      },
      '/api/v1/tasks/{id}/comments': {
        post: { summary: 'Append an internal comment to a task', tags: ['Tasks'], responses: { '201': { description: 'Updated task comments.' } } },
      },
      '/api/v1/meetings': {
        get: { summary: 'List meetings & discovery calls', tags: ['Meetings'], responses: { '200': { description: 'Meetings list.' } } },
        post: { summary: 'Schedule meeting or discovery call', tags: ['Meetings'], responses: { '201': { description: 'Created meeting.' } } },
      },
      '/api/v1/proposals': {
        get: { summary: 'List proposals', tags: ['Proposals'], responses: { '200': { description: 'Proposals list.' } } },
        post: { summary: 'Create proposal draft', tags: ['Proposals'], responses: { '201': { description: 'Created proposal.' } } },
      },
      '/api/v1/invoices': {
        get: { summary: 'List invoices & payment statuses', tags: ['Finance'], responses: { '200': { description: 'Invoices list.' } } },
        post: { summary: 'Create invoice with auto-calculated tax and totals', tags: ['Finance'], responses: { '201': { description: 'Created invoice.' } } },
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
        post: { summary: 'Create campaign', tags: ['Campaigns'], responses: { '201': { description: 'Created campaign.' } } },
      },
      '/api/v1/client-requests': {
        get: { summary: 'List client requests & support tickets', tags: ['Client Requests'], responses: { '200': { description: 'Client requests list.' } } },
        post: { summary: 'Create client request ticket', tags: ['Client Requests'], responses: { '201': { description: 'Created ticket.' } } },
      },
      '/api/v1/team-members': {
        get: { summary: 'List team directory & workload metrics', tags: ['Team'], responses: { '200': { description: 'Team directory.' } } },
        post: { summary: 'Add team member profile', tags: ['Team'], responses: { '201': { description: 'Created team member.' } } },
      },
      '/api/v1/team/accounts': {
        get: { summary: 'Owner-only: list team login accounts', tags: ['Team'], responses: { '200': { description: 'Team login accounts.' } } },
        post: { summary: 'Owner-only: create role-scoped team login account', tags: ['Team'], responses: { '201': { description: 'Created account.' } } },
      },
      '/api/v1/ai-os/config': {
        get: { summary: 'Get Central AI OS identity & grounding configuration', tags: ['AI OS'], responses: { '200': { description: 'AI OS config.' } } },
        put: { summary: 'Owner-only: update Central AI OS identity & settings', tags: ['AI OS'], responses: { '200': { description: 'Updated config.' } } },
      },
      '/api/v1/ai-os/chat': {
        post: { summary: 'Ask the Central AI Operating System using live role-authorized CRM data', tags: ['AI OS'], responses: { '200': { description: 'Verified answer, sources, and any approval-gated proposal.' } } },
      },
      '/api/v1/ai-os/approvals': {
        get: { summary: 'List pending and historical AI action proposals', tags: ['AI OS'], responses: { '200': { description: 'Approvals queue.' } } },
      },
      '/api/v1/ai-os/approvals/{id}/approve': {
        post: { summary: 'Approve and execute a proposed CRM mutation', tags: ['AI OS'], responses: { '200': { description: 'Execution result.' } } },
      },
      '/api/v1/ai-os/approvals/{id}/reject': {
        post: { summary: 'Reject a proposed CRM mutation', tags: ['AI OS'], responses: { '200': { description: 'Rejected proposal.' } } },
      },
      '/api/v1/ai-os/memory': {
        get: { summary: 'List permission-scoped AI OS memory & organisational knowledge', tags: ['AI OS'], responses: { '200': { description: 'Memory items.' } } },
      },
      '/api/v1/ai-os/audit': {
        get: { summary: 'List AI OS query, proposal, and approval audit logs', tags: ['AI OS'], responses: { '200': { description: 'Audit logs.' } } },
      },
      '/api/v1/ai-os/insights': {
        get: { summary: 'Live role-aware Do First & Going Well summary derived from SQL', tags: ['AI OS'], responses: { '200': { description: 'Insights summary.' } } },
      },
      '/api/v1/activity-logs': {
        get: { summary: 'Searchable audit trail across logins, CMS, CRM, AI OS, and settings', tags: ['System'], responses: { '200': { description: 'Activity logs.' } } },
      },
      '/api/v1/settings/integrations': {
        get: { summary: 'View masked integration configuration statuses', tags: ['Settings'], responses: { '200': { description: 'Integration statuses.' } } },
      },
      '/api/v1/openapi.json': {
        get: { summary: 'OpenAPI 3.1 specification JSON', tags: ['Docs'], security: [], responses: { '200': { description: 'OpenAPI JSON.' } } },
      },
    },
  };
}

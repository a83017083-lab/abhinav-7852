export function buildOpenApiSpec(baseUrl: string) {
  return {
    openapi: '3.1.0',
    info: {
      title: 'Abhinav Kumar — Private CRM & Portfolio API',
      version: '1.0.0',
      description:
        'Versioned REST API connecting the public portfolio, private Admin Panel OS, and n8n automation workflows. Protected by single-owner Username + Password httpOnly session or scoped SHA-256 API keys.',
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
        ApiKeyAuth: {
          type: 'apiKey',
          in: 'header',
          name: 'X-API-Key',
          description: 'Scoped API key generated in Admin Panel -> API Management (hashed with SHA-256).',
        },
        BearerAuth: {
          type: 'http',
          scheme: 'bearer',
          description: 'Session bearer token or scoped API key (ak_live_...).',
        },
      },
    },
    security: [{ AdminSessionCookie: [] }, { ApiKeyAuth: [] }, { BearerAuth: [] }],
    paths: {
      '/api/v1/dashboard': {
        get: {
          summary: 'Get real-time CRM & CMS dashboard summary',
          tags: ['Dashboard'],
          responses: { '200': { description: 'Counts, pipeline breakdown, recent records, integration statuses.' } },
        },
      },
      '/api/v1/leads': {
        get: {
          summary: 'List leads with search, status, priority, and source filters',
          tags: ['Leads'],
          parameters: [
            { name: 'status', in: 'query', schema: { type: 'string' } },
            { name: 'priority', in: 'query', schema: { type: 'string' } },
            { name: 'q', in: 'query', schema: { type: 'string' } },
          ],
          responses: { '200': { description: 'Array of leads.' } },
        },
        post: {
          summary: 'Create a new lead record',
          tags: ['Leads'],
          responses: { '201': { description: 'Created lead.' } },
        },
      },
      '/api/v1/leads/{id}/convert-to-client': {
        post: {
          summary: 'Convert a qualified or won lead into a client without duplicating',
          tags: ['Leads'],
          responses: { '200': { description: 'Created or linked client.' } },
        },
      },
      '/api/v1/leads/{id}/qualify': {
        post: {
          summary: 'Run reviewable AI lead qualification summary (requires GEMINI_API_KEY)',
          tags: ['Leads', 'AI'],
          responses: { '200': { description: 'Editable AI qualification draft.' } },
        },
      },
      '/api/v1/leads/export': {
        get: { summary: 'Export leads as RFC 4180 CSV', tags: ['Leads'], responses: { '200': { description: 'CSV file.' } } },
      },
      '/api/v1/leads/import': {
        post: { summary: 'Import leads from CSV text', tags: ['Leads'], responses: { '200': { description: 'Import counts and errors.' } } },
      },
      '/api/v1/clients': {
        get: { summary: 'List clients', tags: ['Clients'], responses: { '200': { description: 'Clients list.' } } },
        post: { summary: 'Create client', tags: ['Clients'], responses: { '201': { description: 'Created client.' } } },
      },
      '/api/v1/clients/{id}': {
        get: { summary: 'Client detail with linked leads, projects, proposals, invoices, tasks, meetings, comms', tags: ['Clients'], responses: { '200': { description: 'Client profile & timeline.' } } },
      },
      '/api/v1/contacts': {
        get: { summary: 'List contacts', tags: ['Contacts'], responses: { '200': { description: 'Contacts list.' } } },
        post: { summary: 'Create contact', tags: ['Contacts'], responses: { '201': { description: 'Created contact.' } } },
      },
      '/api/v1/deals': {
        get: { summary: 'List deals & pipeline', tags: ['Deals'], responses: { '200': { description: 'Deals list.' } } },
        post: { summary: 'Create deal', tags: ['Deals'], responses: { '201': { description: 'Created deal.' } } },
      },
      '/api/v1/projects': {
        get: { summary: 'List projects', tags: ['Projects'], responses: { '200': { description: 'Projects list.' } } },
        post: { summary: 'Create project', tags: ['Projects'], responses: { '201': { description: 'Created project.' } } },
      },
      '/api/v1/services': {
        get: { summary: 'List professional services', tags: ['Services'], responses: { '200': { description: 'Services list.' } } },
        post: { summary: 'Create service (syncs to portfolio when published)', tags: ['Services'], responses: { '201': { description: 'Created service.' } } },
      },
      '/api/v1/tasks': {
        get: { summary: 'List tasks & reminders', tags: ['Tasks'], responses: { '200': { description: 'Tasks list.' } } },
        post: { summary: 'Create task', tags: ['Tasks'], responses: { '201': { description: 'Created task.' } } },
      },
      '/api/v1/meetings': {
        get: { summary: 'List meetings', tags: ['Meetings'], responses: { '200': { description: 'Meetings list.' } } },
        post: { summary: 'Schedule meeting', tags: ['Meetings'], responses: { '201': { description: 'Created meeting.' } } },
      },
      '/api/v1/communications': {
        get: { summary: 'List email/WhatsApp drafts & history', tags: ['Communications'], responses: { '200': { description: 'Communications list.' } } },
        post: { summary: 'Save email/WhatsApp draft or send when provider is configured', tags: ['Communications'], responses: { '201': { description: 'Communication entry.' } } },
      },
      '/api/v1/proposals': {
        get: { summary: 'List proposals', tags: ['Proposals'], responses: { '200': { description: 'Proposals list.' } } },
        post: { summary: 'Create proposal draft', tags: ['Proposals'], responses: { '201': { description: 'Created proposal.' } } },
      },
      '/api/v1/invoices': {
        get: { summary: 'List invoices & payment statuses', tags: ['Invoices'], responses: { '200': { description: 'Invoices list.' } } },
        post: { summary: 'Create invoice with auto-calculated tax and totals', tags: ['Invoices'], responses: { '201': { description: 'Created invoice.' } } },
      },
      '/api/v1/documents': {
        get: { summary: 'List documents & folders', tags: ['Documents'], responses: { '200': { description: 'Documents list.' } } },
        post: { summary: 'Create document record', tags: ['Documents'], responses: { '201': { description: 'Created document.' } } },
      },
      '/api/v1/knowledge-base': {
        get: { summary: 'List AI knowledge base entries', tags: ['Knowledge Base'], responses: { '200': { description: 'KB entries.' } } },
        post: { summary: 'Create KB entry', tags: ['Knowledge Base'], responses: { '201': { description: 'Created KB entry.' } } },
      },
      '/api/v1/content-drafts': {
        get: { summary: 'List blog & social content drafts', tags: ['Content'], responses: { '200': { description: 'Content drafts.' } } },
        post: { summary: 'Create content draft', tags: ['Content'], responses: { '201': { description: 'Created draft.' } } },
      },
      '/api/v1/workflows': {
        get: { summary: 'List n8n workflow registry', tags: ['n8n'], responses: { '200': { description: 'Workflows list.' } } },
        post: { summary: 'Register n8n webhook workflow', tags: ['n8n'], responses: { '201': { description: 'Created workflow.' } } },
      },
      '/api/v1/workflows/{id}/test': {
        post: { summary: 'Send a live test payload to an n8n workflow webhook (SSRF-protected)', tags: ['n8n'], responses: { '200': { description: 'Webhook delivery result.' } } },
      },
      '/api/v1/webhook-events': {
        get: { summary: 'List webhook delivery & error logs', tags: ['n8n'], responses: { '200': { description: 'Webhook event logs.' } } },
      },
      '/api/v1/webhook-events/{id}/retry': {
        post: { summary: 'Manually retry a failed outbound webhook delivery', tags: ['n8n'], responses: { '200': { description: 'Retry result.' } } },
      },
      '/api/v1/api-keys': {
        get: { summary: 'List API key metadata (never returns raw keys)', tags: ['API Keys'], responses: { '200': { description: 'API key metadata.' } } },
        post: { summary: 'Create a scoped API key (raw key shown ONCE)', tags: ['API Keys'], responses: { '201': { description: 'Created API key.' } } },
      },
      '/api/v1/webhooks/lead-pipeline': {
        post: {
          summary: '16-step Lead Automation Pipeline webhook (Normalize -> Validate -> Dedupe -> PG Check -> Gemini AI -> Structured Parser -> Hot/Warm/Cold Switch -> Save -> CRM API -> Follow-up/Error Log -> Respond)',
          tags: ['Webhooks', 'n8n'],
          responses: {
            '201': { description: 'Fresh lead qualified, saved, and routed with full 16-step trace.' },
            '200': { description: 'Duplicate lead updated/logged cleanly or idempotent replay acknowledged.' },
            '400': { description: 'Validation error returned at step 03.' },
          },
        },
      },
      '/api/v1/automation/lead-pipeline/blueprint': {
        get: {
          summary: 'Download import-ready n8n workflow JSON matching all 16 lead pipeline steps',
          tags: ['n8n'],
          responses: { '200': { description: 'n8n workflow JSON.' } },
        },
      },
      '/api/v1/automation/lead-pipeline/runs': {
        get: {
          summary: 'List recent 16-step pipeline execution traces',
          tags: ['n8n'],
          responses: { '200': { description: 'Recent execution runs.' } },
        },
      },
      '/api/v1/webhooks/leads/check': {
        get: {
          summary: 'Step 05 — Check if a lead already exists by email or phone (returns duplicate boolean + lead)',
          tags: ['Webhooks', 'n8n'],
          parameters: [
            { name: 'email', in: 'query', schema: { type: 'string' } },
            { name: 'phone', in: 'query', schema: { type: 'string' } },
          ],
          responses: { '200': { description: 'Duplicate check result.' } },
        },
      },
      '/api/v1/webhooks/leads/{id}': {
        patch: {
          summary: 'Update lead status, priority, notes, or AI score/temperature via n8n HTTP Request node',
          tags: ['Webhooks', 'n8n'],
          responses: { '200': { description: 'Updated lead.' } },
        },
      },
      '/api/v1/webhooks/leads/{id}/notes': {
        post: {
          summary: 'Step 06b — Append repeat inquiry or automation note to an existing lead',
          tags: ['Webhooks', 'n8n'],
          responses: { '201': { description: 'Note created.' } },
        },
      },
      '/api/v1/webhooks/tasks': {
        post: {
          summary: 'Step 14 — Create a follow-up task linked to a lead from n8n',
          tags: ['Webhooks', 'n8n'],
          responses: { '201': { description: 'Follow-up task created.' } },
        },
      },
      '/api/v1/webhooks/leads': {
        post: {
          summary: 'Inbound n8n webhook: capture or update a lead (supports X-Idempotency-Key & X-Webhook-Signature)',
          tags: ['Webhooks'],
          responses: { '201': { description: 'Lead ingested.' }, '200': { description: 'Duplicate idempotency key acknowledged.' } },
        },
      },
      '/api/v1/webhooks/clients': {
        post: { summary: 'Inbound n8n webhook: create/update client record', tags: ['Webhooks'], responses: { '201': { description: 'Client ingested.' } } },
      },
      '/api/v1/webhooks/projects': {
        post: { summary: 'Inbound n8n webhook: create/update project progress', tags: ['Webhooks'], responses: { '201': { description: 'Project updated.' } } },
      },
      '/api/v1/webhooks/automation-events': {
        post: { summary: 'Inbound n8n webhook: log workflow execution event & notification', tags: ['Webhooks'], responses: { '201': { description: 'Event logged.' } } },
      },
      '/api/v1/portfolio/draft': {
        get: { summary: 'Read current draft SiteContent snapshot', tags: ['Portfolio CMS'], responses: { '200': { description: 'Draft snapshot.' } } },
        put: { summary: 'Save draft SiteContent changes without publishing', tags: ['Portfolio CMS'], responses: { '200': { description: 'Updated draft.' } } },
      },
      '/api/v1/portfolio/publish': {
        post: { summary: 'Publish current draft SiteContent to the live public portfolio', tags: ['Portfolio CMS'], responses: { '200': { description: 'Published timestamp & version.' } } },
      },
      '/api/v1/ai/assistant': {
        post: { summary: 'Query private AI assistant using portfolio & knowledge base context', tags: ['AI'], responses: { '200': { description: 'Assistant reply.' } } },
      },
      '/api/v1/activity-logs': {
        get: { summary: 'Searchable audit trail across logins, CMS, CRM, API, webhooks, settings', tags: ['System'], responses: { '200': { description: 'Activity log entries.' } } },
      },
      '/api/v1/notifications': {
        get: { summary: 'List in-app notifications', tags: ['System'], responses: { '200': { description: 'Notifications list.' } } },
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

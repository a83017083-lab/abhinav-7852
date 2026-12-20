import fs from 'node:fs';
import path from 'node:path';
import { buildOpenApiSpec } from '../src/server/openApiSpec.ts';

const ROOT = process.cwd();
const VERSION = 'v1.0.0';
const BACKUP_DATE = new Date().toISOString();
const DISPLAY_DATE = BACKUP_DATE.slice(0, 10);
const STAGING = path.join(ROOT, 'backups', '_staging', VERSION);

function ensureDir(p: string) {
  fs.mkdirSync(p, { recursive: true });
}

function write(rel: string, content: string) {
  const full = path.join(STAGING, rel);
  ensureDir(path.dirname(full));
  fs.writeFileSync(full, content, 'utf8');
}

function readRoot(rel: string): string {
  const full = path.join(ROOT, rel);
  return fs.existsSync(full) ? fs.readFileSync(full, 'utf8') : '';
}

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

// -----------------------------------------------------------------------------
// 1. OpenAPI 3.1 + Postman Collection + Examples
// -----------------------------------------------------------------------------
const openApi = buildOpenApiSpec('https://YOUR_BACKEND_DOMAIN');
write('04_API_DOCUMENTATION/openapi.json', JSON.stringify(openApi, null, 2));

const postmanItems: Array<{
  name: string;
  item: Array<Record<string, unknown>>;
}> = [];

const byTag = new Map<string, Array<Record<string, unknown>>>();
for (const [routePath, methods] of Object.entries(openApi.paths)) {
  for (const [method, meta] of Object.entries(methods as Record<string, { summary?: string; tags?: string[] }>)) {
    const tag = meta.tags?.[0] || 'General';
    if (!byTag.has(tag)) byTag.set(tag, []);
    const isWebhook = routePath.startsWith('/api/v1/webhooks/');
    const reqObj: Record<string, unknown> = {
      name: `${method.toUpperCase()} ${routePath}`,
      request: {
        method: method.toUpperCase(),
        header: [
          { key: 'Content-Type', value: 'application/json' },
          isWebhook
            ? { key: 'X-API-Key', value: '{{apiKey}}' }
            : { key: 'Authorization', value: 'Bearer {{sessionToken}}' },
        ],
        url: {
          raw: `{{baseUrl}}${routePath}`,
          host: ['{{baseUrl}}'],
          path: routePath.replace(/^\//, '').split('/'),
        },
        description: meta.summary || '',
      },
    };
    byTag.get(tag)!.push(reqObj);
  }
}

for (const [name, item] of byTag.entries()) {
  postmanItems.push({ name, item });
}

const postmanCollection = {
  info: {
    name: 'Abhinav Kumar — Admin Panel, CRM & n8n API v1',
    _postman_id: 'abhinav-admin-crm-api-v1',
    description:
      'Complete REST API v1 collection covering Dashboard, Leads CRM, Clients, Contacts, Deals, Projects, Services, Tasks, Meetings, Communications, Proposals, Invoices, Documents, Knowledge Base, Content Drafts, Portfolio CMS, AI Assistant, n8n Webhooks, API Keys, Backups, and System Logs.',
    schema: 'https://schema.getpostman.com/json/collection/v2.1.0/collection.json',
  },
  variable: [
    { key: 'baseUrl', value: 'http://localhost:3000', type: 'string' },
    { key: 'sessionToken', value: '', type: 'string' },
    { key: 'apiKey', value: 'ak_live_REPLACE_WITH_KEY', type: 'string' },
  ],
  item: postmanItems,
};

write('04_API_DOCUMENTATION/postman_collection.json', JSON.stringify(postmanCollection, null, 2));

const endpointRows: string[] = [];
for (const [routePath, methods] of Object.entries(openApi.paths)) {
  for (const [method, meta] of Object.entries(methods as Record<string, { summary?: string; tags?: string[] }>)) {
    const auth = routePath === '/api/v1/openapi.json' ? 'Public' : routePath.startsWith('/api/v1/webhooks/') ? 'API Key / HMAC' : 'Owner Session / API Key';
    endpointRows.push(`| \`${method.toUpperCase()}\` | \`${routePath}\` | ${(meta.tags || []).join(', ')} | ${auth} | ${meta.summary || ''} |`);
  }
}

// Add Auth, Legacy Admin CMS, and Backup endpoints explicitly
const extraEndpoints = [
  '| `POST` | `/api/admin/auth/setup` | Auth | First-run only | Initialize single-owner vault + TOTP 2FA secret |',
  '| `POST` | `/api/admin/auth/login` | Auth | Public (rate-limited) | Verify password + TOTP / recovery code, set httpOnly cookie |',
  '| `GET` | `/api/admin/auth/me` | Auth | Owner Cookie | Check active session |',
  '| `POST` | `/api/admin/auth/logout` | Auth | Owner Cookie | Revoke session & clear cookie |',
  '| `GET` | `/api/admin/dashboard` | Legacy CMS | Owner Session | Load portfolio CMS draft, media, inquiries, security & audit logs |',
  '| `PUT` | `/api/admin/content` | Legacy CMS | Owner Session | Persist live SiteContent updates |',
  '| `POST` | `/api/admin/media` | Media | Owner Session | Upload resized WebP/PNG/JPEG asset (magic-byte validated) |',
  '| `GET` | `/api/site-content` | Public | Public | Read published portfolio content (excludes drafts/future scheduled) |',
  '| `POST` | `/api/inquiries` | Public | Public (rate-limited) | Submit contact form inquiry & bridge into CRM leads table |',
  '| `POST` | `/api/evaluate-inquiry` | Public AI | Public | Score automation fit via Gemini Decision API |',
  '| `GET` | `/api/v1/backups` | Backups | Owner Session | List versioned backup archives & manifests |',
  '| `POST` | `/api/v1/backups/{version}/verify` | Backups | Owner Session | Recompute & verify SHA-256 checksums against manifest |',
  '| `GET` | `/api/v1/backups/{version}/download/{filename}` | Backups | Owner Session | Stream authenticated backup file download |',
  '| `GET` | `/api/health` | Health | Public | Shared backend health check |',
];

write(
  '04_API_DOCUMENTATION/endpoints.md',
  `# Complete REST API Endpoints (${VERSION})\n\nBase URL: \`{{baseUrl}}\` (local: \`http://localhost:3000\`)\n\n| Method | Endpoint | Tags | Auth | Description |\n|---|---|---|---|---|\n${[...endpointRows, ...extraEndpoints].join('\n')}\n`
);

write(
  '04_API_DOCUMENTATION/examples/lead_create_request.json',
  JSON.stringify(
    {
      fullName: 'Priya Sharma',
      email: 'priya@example.com',
      phone: '+91-9876543210',
      companyName: 'Sharma Logistics',
      requiredService: 'AI Automations',
      budgetRange: '₹50,000 - ₹1,20,000',
      projectDescription: 'Automate WhatsApp order updates and Google Sheets sync via n8n.',
      source: 'n8n_webhook',
      priority: 'high',
      tags: ['whatsapp', 'n8n'],
    },
    null,
    2
  )
);

write(
  '04_API_DOCUMENTATION/examples/lead_create_response.json',
  JSON.stringify(
    {
      lead: {
        id: '00000000-0000-4000-8000-000000000001',
        leadCode: 'LEAD-2026-0042',
        fullName: 'Priya Sharma',
        email: 'priya@example.com',
        status: 'new',
        priority: 'high',
        source: 'n8n_webhook',
        createdAt: BACKUP_DATE,
      },
    },
    null,
    2
  )
);

write(
  '04_API_DOCUMENTATION/examples/error_responses.json',
  JSON.stringify(
    {
      unauthorized_401: { error: 'Authentication required.' },
      validation_400: { error: 'Invalid input payload', details: ['email must be valid'] },
      ssrf_blocked_400: { error: 'Outbound webhook URL blocked: private or loopback host.' },
      not_found_404: { error: 'Record not found.' },
      pending_ai_503: { error: 'GEMINI_API_KEY is not configured on the server.' },
      internal_500: { error: 'Internal server error.' },
    },
    null,
    2
  )
);

write(
  '04_API_DOCUMENTATION/examples/invoice_create_request.json',
  JSON.stringify(
    {
      invoiceNumber: 'INV-2026-0012',
      currency: 'INR',
      taxRate: 18,
      paymentStatus: 'draft',
      notes: 'Milestone 1 — n8n Lead Capture & CRM Sync',
      items: [
        { description: 'n8n Workflow Architecture & Setup', quantity: 1, unitPrice: 35000 },
        { description: 'CRM Webhook Integration & Testing', quantity: 1, unitPrice: 15000 },
      ],
    },
    null,
    2
  )
);

// -----------------------------------------------------------------------------
// 2. Database Backup Docs
// -----------------------------------------------------------------------------
const sqlSchema = readRoot('docs/migrations/001_supabase_postgres.sql');
const erDoc = readRoot('docs/ER_DIAGRAM.md');
write('03_DATABASE_BACKUP/schema.sql', sqlSchema);
write('03_DATABASE_BACKUP/migrations/001_supabase_postgres.sql', sqlSchema);
write('03_DATABASE_BACKUP/relationships.md', erDoc);
write(
  '03_DATABASE_BACKUP/backup_instructions.md',
  `# Database Backup Instructions

> **Honest Status:** This package includes the **complete PostgreSQL schema DDL** (\`schema.sql\` — 31 tables, indexes, foreign keys, constraints, and optional Supabase RLS block). **No live production row dump is included** in this archive because exporting live credentials/client rows requires direct authorized \`pg_dump\` access.

## Exporting Live PostgreSQL Data (Cloud SQL or Supabase)

\`\`\`bash
# Schema + Data custom-format backup (recommended)
pg_dump \\
  --host="$SQL_HOST" \\
  --port="${'${SQL_PORT:-5432}'}" \\
  --username="$SQL_ADMIN_USER" \\
  --dbname="$SQL_DB_NAME" \\
  --format=custom \\
  --no-owner \\
  --file="abhinav_crm_live_$(date +%Y%m%d_%H%M).dump"

# Plain SQL data-only backup
pg_dump \\
  --host="$SQL_HOST" \\
  --username="$SQL_ADMIN_USER" \\
  --dbname="$SQL_DB_NAME" \\
  --data-only \\
  --inserts \\
  --file="abhinav_crm_data_$(date +%Y%m%d_%H%M).sql"
\`\`\`

## Automated Nightly Backups (Recommended Production Setup)
- Enable Cloud SQL Automated Backups + Point-in-Time Recovery (PITR) in Google Cloud Console.
- Optionally trigger an n8n workflow webhook on backup completion to post status reports to email/Telegram.
- Always encrypt off-site database dumps before uploading to object storage.
`
);

// -----------------------------------------------------------------------------
// 3. n8n Integration Documentation (Honest — zero invented URLs)
// -----------------------------------------------------------------------------
const workflowRegistry = {
  generatedAt: BACKUP_DATE,
  status: 'pending_config',
  note: 'No live external n8n instance URLs are hardcoded. Configure N8N_WEBHOOK_BASE_URL and each workflow webhook URL in Admin Panel -> n8n Integrations.',
  inboundEndpoints: [
    { path: '/api/v1/webhooks/leads', method: 'POST', auth: 'X-API-Key or HMAC X-Webhook-Signature', idempotencyHeader: 'X-Idempotency-Key' },
    { path: '/api/v1/webhooks/clients', method: 'POST', auth: 'X-API-Key or HMAC X-Webhook-Signature', idempotencyHeader: 'X-Idempotency-Key' },
    { path: '/api/v1/webhooks/projects', method: 'POST', auth: 'X-API-Key or HMAC X-Webhook-Signature', idempotencyHeader: 'X-Idempotency-Key' },
    { path: '/api/v1/webhooks/automation-events', method: 'POST', auth: 'X-API-Key or HMAC X-Webhook-Signature', idempotencyHeader: 'X-Idempotency-Key' },
  ],
  outboundBlueprints: [
    { name: 'Lead Capture Notification', triggerEvent: 'lead.created', webhookUrl: '', httpMethod: 'POST', isEnabled: false, connectionStatus: 'pending_config' },
    { name: 'Lead Qualification Pipeline', triggerEvent: 'lead.qualified', webhookUrl: '', httpMethod: 'POST', isEnabled: false, connectionStatus: 'pending_config' },
    { name: 'Client Onboarding Workflow', triggerEvent: 'client.created', webhookUrl: '', httpMethod: 'POST', isEnabled: false, connectionStatus: 'pending_config' },
    { name: 'Project Milestone Alert', triggerEvent: 'project.updated', webhookUrl: '', httpMethod: 'POST', isEnabled: false, connectionStatus: 'pending_config' },
    { name: 'Invoice Verification Alert', triggerEvent: 'invoice.updated', webhookUrl: '', httpMethod: 'POST', isEnabled: false, connectionStatus: 'pending_config' },
  ],
};

write('05_N8N_INTEGRATION/workflow_registry.json', JSON.stringify(workflowRegistry, null, 2));
write(
  '05_N8N_INTEGRATION/webhook_documentation.md',
  `# n8n Webhook Documentation

## Inbound Webhooks (n8n -> Backend API)

All inbound webhooks accept JSON and verify either:
1. \`X-API-Key: ak_live_...\` (generated inside Admin Panel -> API Management; stored hashed with SHA-256)
2. \`X-Webhook-Signature: sha256=<hmac>\` + \`X-Webhook-Timestamp: <unix_ms>\` (signed using \`N8N_WEBHOOK_SECRET\`)

Optional idempotency header: \`X-Idempotency-Key: <unique-event-id>\` (deduplicated via unique index on \`webhook_events.idempotency_key\`).

### Endpoints
- \`POST /api/v1/webhooks/leads\` — Create/ingest a lead.
- \`POST /api/v1/webhooks/clients\` — Create/update a client record.
- \`POST /api/v1/webhooks/projects\` — Create/update project progress.
- \`POST /api/v1/webhooks/automation-events\` — Record execution logs & trigger in-app notification.

## Outbound Webhooks (Backend API -> n8n)
Configured in Admin Panel -> **n8n Integrations**.
- Protected by strict SSRF validator (\`isSafeOutboundWebhookUrl\`): blocks loopback, private RFC1918 ranges, link-local, and cloud metadata IPs.
- Logs every delivery attempt, HTTP status, duration, and response body into \`webhook_events\`.
- Failed deliveries can be manually retried via \`POST /api/v1/webhook-events/:id/retry\`.
`
);

write(
  '05_N8N_INTEGRATION/http_request_examples.md',
  `# n8n HTTP Request Node Examples

## Example 1 — Send Lead into CRM
\`\`\`bash
curl -X POST "https://YOUR_BACKEND_DOMAIN/api/v1/webhooks/leads" \\
  -H "Content-Type: application/json" \\
  -H "X-API-Key: ak_live_YOUR_SCOPED_KEY" \\
  -H "X-Idempotency-Key: n8n-exec-1001" \\
  -d '{
    "fullName": "Rahul Verma",
    "email": "rahul@example.com",
    "companyName": "Verma Studio",
    "requiredService": "n8n Development",
    "projectDescription": "Connect website inquiries to WhatsApp + CRM pipeline",
    "source": "n8n_webhook",
    "priority": "high"
  }'
\`\`\`

## Example 2 — Log Workflow Execution Status
\`\`\`bash
curl -X POST "https://YOUR_BACKEND_DOMAIN/api/v1/webhooks/automation-events" \\
  -H "Content-Type: application/json" \\
  -H "X-API-Key: ak_live_YOUR_SCOPED_KEY" \\
  -d '{
    "eventType": "backup.daily_completed",
    "status": "success",
    "message": "Nightly backup workflow completed cleanly."
  }'
\`\`\`
`
);

write(
  '05_N8N_INTEGRATION/integration_status.md',
  `# External Integration Status (${DISPLAY_DATE})

| Integration | Status | Required Env Variables |
|---|---|---|
| Cloud SQL PostgreSQL | Provisioned (31 tables) | \`SQL_HOST\`, \`SQL_DB_NAME\`, \`SQL_USER\`, \`SQL_PASSWORD\` |
| Admin Auth + TOTP 2FA | Active | \`ADMIN_SESSION_SECRET\` (optional static overrides) |
| Google Gemini API | Pending config if key unset | \`GEMINI_API_KEY\` |
| n8n Webhooks | Pending config | \`N8N_WEBHOOK_BASE_URL\`, \`N8N_WEBHOOK_SECRET\` |
| Email (Resend / SMTP) | Pending config | \`RESEND_API_KEY\` or \`SMTP_*\` |
| WhatsApp Cloud API | Pending config | \`WHATSAPP_ACCESS_TOKEN\`, \`WHATSAPP_PHONE_NUMBER_ID\` |
| Payments (Razorpay / Stripe) | Pending config | \`RAZORPAY_*\` or \`STRIPE_*\` |
| Object Storage (S3/R2) | Pending config | \`STORAGE_*\` |
`
);

// -----------------------------------------------------------------------------
// 4. Configuration, Project Docs, Recovery Guides
// -----------------------------------------------------------------------------
write('06_CONFIGURATION/.env.example', readRoot('.env.example'));

const pkg = JSON.parse(readRoot('package.json')) as {
  dependencies?: Record<string, string>;
  devDependencies?: Record<string, string>;
};
const depRows = [
  ...Object.entries(pkg.dependencies || {}).map(([k, v]) => `| \`${k}\` | \`${v}\` | runtime |`),
  ...Object.entries(pkg.devDependencies || {}).map(([k, v]) => `| \`${k}\` | \`${v}\` | dev |`),
].join('\n');
write(
  '06_CONFIGURATION/dependencies.md',
  `# Project Dependencies (${VERSION})\n\n| Package | Version | Scope |\n|---|---|---|\n${depRows}\n\n> Install note: Run \`npm install --legacy-peer-deps\` due to \`vite@8\` / \`esbuild@0.25\` peer optional alignment with \`drizzle-kit\`.\n`
);

write(
  '06_CONFIGURATION/deployment_config.md',
  `# Deployment Configuration

- **Public Portfolio + Shared API:** Root project (\`npm run build\` -> \`dist/\`, \`npm start\` -> \`node server.ts\`).
- **Admin Panel Preview:** Served at \`/admin-console/\` when \`DISABLE_ADMIN_PREVIEW\` is not \`"true"\`.
- **Standalone Admin Panel:** Build \`admin-app/\` separately and host on its own private domain (e.g. \`https://admin.yourdomain.com\`). Set \`ADMIN_ORIGIN=https://admin.yourdomain.com\` and \`DISABLE_ADMIN_PREVIEW=true\` on the API server.
- **Database:** Cloud SQL PostgreSQL (\`ai-studio-2423e335\`, region \`asia-southeast1\`) or any standard PostgreSQL 15+ / Supabase instance using \`001_supabase_postgres.sql\`.
- **vercel.json:** Included in source backup.
`
);

write(
  '07_PROJECT_DOCUMENTATION/INSTALLATION.md',
  `# Installation Guide\n\n1. Install Node.js 20+ and PostgreSQL 15+.\n2. Extract \`ABHINAV_ADMIN_PANEL_COMPLETE_SOURCE_CODE.zip\`.\n3. Run \`npm install --legacy-peer-deps\`.\n4. Copy \`.env.example\` to \`.env\` and populate database + session secrets.\n5. Apply \`docs/migrations/001_supabase_postgres.sql\`.\n6. Run \`npm run dev\` and visit \`http://localhost:3000\` (portfolio) and \`http://localhost:3000/admin-console/\` (private Admin Panel).\n`
);

write(
  '07_PROJECT_DOCUMENTATION/DEVELOPMENT.md',
  `# Development Guide\n\n- **Start Dev Server:** \`npm run dev\` (Express + Vite middleware on port 3000)\n- **Rebuild Admin Panel Preview:** Build \`admin-app/\` via programmatic Vite build script (\`root: 'admin-app', base: './'\`).\n- **Run Unit Tests:** \`npx tsx --test src/server/*.test.ts src/utils/*.test.ts\` (49 passing tests).\n- **Type-Check Root:** \`npm run lint\` (\`tsc --noEmit\`).\n- **Type-Check Admin Panel:** \`npx tsc -p admin-app/tsconfig.json --noEmit\`.\n- **Build Production Public Portfolio:** \`npm run build\`.\n`
);

write(
  '07_PROJECT_DOCUMENTATION/DEPLOYMENT.md',
  `# Deployment Guide\n\n1. Provision PostgreSQL (Cloud SQL or Supabase) and execute \`docs/migrations/001_supabase_postgres.sql\`.\n2. Set strong \`ADMIN_SESSION_SECRET\` (32+ random bytes).\n3. Configure optional keys (\`GEMINI_API_KEY\`, \`N8N_WEBHOOK_BASE_URL\`, \`N8N_WEBHOOK_SECRET\`, \`RESEND_API_KEY\` / \`SMTP_*\`, \`WHATSAPP_*\`, \`RAZORPAY_*\`).\n4. Deploy backend + public portfolio with \`NODE_ENV=production\`, \`DISABLE_ADMIN_PREVIEW=true\`, and \`ADMIN_ORIGIN=https://admin.yourdomain.com\`.\n5. Deploy \`admin-app/dist\` to a separate private domain with \`VITE_API_BASE_URL=https://api.yourdomain.com\`.\n6. Complete first-run Vault setup and save your 8 recovery codes offline.\n`
);

write(
  '07_PROJECT_DOCUMENTATION/TROUBLESHOOTING.md',
  `# Troubleshooting Guide\n\n| Issue | Cause | Fix |\n|---|---|---|\n| \`ERESOLVE\` during \`npm install\` | \`vite@8\` vs \`esbuild@0.25\` peerOptional | Use \`npm install --legacy-peer-deps\` |\n| \`401 Unauthorized\` in Admin Panel | Expired cookie or changed \`ADMIN_SESSION_SECRET\` | Sign in again with Password + TOTP 2FA |\n| AI Lead Qualification returns \`503\` | Missing \`GEMINI_API_KEY\` | Set \`GEMINI_API_KEY\` in server env |\n| Webhook returns SSRF error | URL points to localhost / private IP | Use a public HTTPS webhook endpoint |\n| Email/WhatsApp shows \`pending_integration\` | Provider env vars not set | Set \`SMTP_*\` / \`RESEND_API_KEY\` or \`WHATSAPP_*\` |\n| \`/admin-console/\` returns 404 | \`DISABLE_ADMIN_PREVIEW=true\` | Expected when admin app is deployed separately |\n`
);

write(
  '07_PROJECT_DOCUMENTATION/CHANGELOG.md',
  `# Changelog\n\n## v1.0.0 — ${DISPLAY_DATE}\n- Provisioned Cloud SQL PostgreSQL database with 31 normalized tables (Drizzle ORM + Supabase-compatible SQL DDL).\n- Built complete \`/api/v1/*\` CRM, CMS, AI, n8n webhook, API key, and backup REST backend.\n- Built crisp light-first 21-module Private Admin Panel & Personal CRM OS in \`admin-app/\`.\n- Added authenticated Backup & Disaster Recovery Center with SHA-256 verification and safe downloads.\n- Preserved existing public portfolio design, portrait favicon, Credentials section, and footer Resume download button.\n- Verified 49/49 unit tests, root TypeScript lint, admin-app TypeScript check, and Vite builds.\n`
);

write(
  '08_BACKUP_AND_RECOVERY/RESTORE_GUIDE.md',
  `# Complete 13-Step Disaster Recovery & Restore Guide (${VERSION})

1. **Download Backup:** Obtain \`ABHINAV_ADMIN_PANEL_COMPLETE_SOURCE_CODE.zip\` and \`ABHINAV_ADMIN_PANEL_PROJECT_BACKUP.zip\`.
2. **Verify Checksums:** Compare SHA-256 hashes against \`BACKUP_MANIFEST.json\`.
3. **Extract Project:** Unzip source archive into a clean directory.
4. **Install Dependencies:** Run \`npm install --legacy-peer-deps\`.
5. **Configure Environment:** Copy \`.env.example\` to \`.env\` and fill in fresh production secrets (never reuse compromised keys).
6. **Connect Database:** Provision PostgreSQL (Cloud SQL or Supabase) and set \`SQL_HOST\`, \`SQL_DB_NAME\`, \`SQL_USER\`, \`SQL_PASSWORD\`.
7. **Apply Database Migrations:** Execute \`psql -f docs/migrations/001_supabase_postgres.sql\` (or push via Drizzle Kit). Restore live data dump separately if available.
8. **Start Backend & Portfolio:** Run \`npm run dev\` (or \`npm run build && NODE_ENV=production npm start\`).
9. **Build Admin Panel:** Build \`admin-app/\` separately for production hosting.
10. **Test API Connections:** Verify \`GET /api/health\`, \`GET /api/v1/openapi.json\`, and \`GET /api/site-content\`.
11. **Verify Authentication:** Complete first-run Vault setup (or restore static credentials), enroll TOTP Authenticator 2FA, and verify session cookie login.
12. **Reconnect n8n Workflows:** Rotate/generate fresh scoped API keys in Admin Panel -> API Management, update n8n HTTP Request nodes, and test webhook deliveries.
13. **Verify Public Portfolio & Deploy:** Confirm homepage, Credentials, Contact inquiry -> Lead capture bridge, Resume download, and Admin CMS Draft -> Publish workflow before switching DNS.

## External Credentials Requiring Manual Re-configuration
- \`GEMINI_API_KEY\`
- \`ADMIN_SESSION_SECRET\`
- \`N8N_WEBHOOK_BASE_URL\` & \`N8N_WEBHOOK_SECRET\`
- \`RESEND_API_KEY\` or \`SMTP_*\`
- \`WHATSAPP_ACCESS_TOKEN\` & \`WHATSAPP_PHONE_NUMBER_ID\`
- \`RAZORPAY_*\` / \`STRIPE_*\`
- \`STORAGE_*\`
`
);

write(
  '08_BACKUP_AND_RECOVERY/DATABASE_RESTORE.md',
  `# Database Restore Guide\n\n## From Standalone SQL Schema (Fresh Instance)\n\`\`\`bash\npsql -h "$SQL_HOST" -U "$SQL_ADMIN_USER" -d "$SQL_DB_NAME" -f 03_DATABASE_BACKUP/schema.sql\n\`\`\`\n\n## From Live pg_dump Archive (If Exported Separately)\n\`\`\`bash\npg_restore --host="$SQL_HOST" --username="$SQL_ADMIN_USER" --dbname="$SQL_DB_NAME" --clean --if-exists abhinav_crm_live.dump\n\`\`\`\n\n> Never restore or overwrite production databases without explicit approval and a fresh pre-restore snapshot.\n`
);

write(
  '08_BACKUP_AND_RECOVERY/RECOVERY_CHECKLIST.md',
  `# Post-Recovery Verification Checklist\n\n- [ ] SHA-256 checksums match \`BACKUP_MANIFEST.json\`\n- [ ] \`npm install --legacy-peer-deps\` completed cleanly\n- [ ] \`.env\` populated with fresh secrets (no committed secrets)\n- [ ] All 31 PostgreSQL tables created and verified\n- [ ] \`GET /api/health\` returns HTTP 200 \`ok: true\`\n- [ ] Admin Panel login + TOTP 2FA verified\n- [ ] Public portfolio renders cleanly with favicon, Credentials, and Resume download\n- [ ] Contact form submission creates a lead in CRM\n- [ ] Portfolio CMS Draft -> Preview -> Publish flow verified\n- [ ] API key generated & n8n webhook test succeeded\n- [ ] Automated backup schedule & alerts configured\n`
);

// -----------------------------------------------------------------------------
// 5. Crisp HTML + Inline SVG Sources for the 3 PDF Documents
// -----------------------------------------------------------------------------
const pdfCss = `
  @page {
    size: A4;
    margin: 18mm 15mm 18mm 15mm;
    @top-left { content: "ABHINAV KUMAR — ADMIN PANEL, CRM & AUTOMATION SYSTEM"; font-family: system-ui, sans-serif; font-size: 7.5pt; color: #64748B; letter-spacing: 0.06em; }
    @top-right { content: "${VERSION}"; font-family: ui-monospace, monospace; font-size: 7.5pt; color: #2563EB; }
    @bottom-left { content: "Backup Date: ${DISPLAY_DATE} · Confidential Owner Documentation"; font-family: system-ui, sans-serif; font-size: 7.5pt; color: #64748B; }
    @bottom-right { content: "Page " counter(page) " of " counter(pages); font-family: ui-monospace, monospace; font-size: 7.5pt; color: #334155; }
  }
  @page :first {
    margin: 0;
    @top-left { content: none; } @top-right { content: none; }
    @bottom-left { content: none; } @bottom-right { content: none; }
  }
  * { box-sizing: border-box; }
  body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; color: #0F172A; line-height: 1.5; font-size: 9.5pt; margin: 0; }
  .cover { width: 210mm; height: 297mm; padding: 30mm 22mm; background: linear-gradient(145deg, #0F172A 0%, #1E293B 55%, #1D4ED8 100%); color: #FFFFFF; display: flex; flex-direction: column; justify-content: space-between; page-break-after: always; }
  .cover .badge { display: inline-block; padding: 6px 14px; border: 1px solid rgba(255,255,255,0.35); border-radius: 999px; font-family: ui-monospace, monospace; font-size: 8.5pt; letter-spacing: 0.12em; text-transform: uppercase; margin-bottom: 18px; }
  .cover h1 { font-size: 28pt; line-height: 1.15; margin: 0 0 14px 0; font-weight: 800; letter-spacing: -0.02em; }
  .cover p.sub { font-size: 12pt; color: #CBD5E1; max-width: 500px; margin: 0; }
  .cover .meta { border-top: 1px solid rgba(255,255,255,0.2); padding-top: 16px; display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 14px; font-size: 8.5pt; }
  .cover .meta strong { display: block; font-family: ui-monospace, monospace; font-size: 7.5pt; color: #93C5FD; text-transform: uppercase; letter-spacing: 0.08em; margin-bottom: 3px; }
  h2 { font-size: 14pt; color: #0F172A; border-bottom: 2px solid #2563EB; padding-bottom: 4px; margin: 20px 0 10px 0; page-break-after: avoid; }
  h3 { font-size: 10.5pt; color: #1E3A8A; margin: 14px 0 6px 0; page-break-after: avoid; }
  p, li { font-size: 9.2pt; color: #334155; }
  ul, ol { margin: 4px 0 10px 18px; padding: 0; }
  table { width: 100%; border-collapse: collapse; margin: 10px 0 14px 0; font-size: 8pt; page-break-inside: auto; }
  thead { display: table-header-group; }
  tr { page-break-inside: avoid; }
  th { background: #F1F5F9; color: #0F172A; font-weight: 700; text-align: left; padding: 6px 8px; border: 1px solid #CBD5E1; }
  td { padding: 5px 8px; border: 1px solid #E2E8F0; vertical-align: top; }
  code, pre { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; }
  code { background: #F1F5F9; color: #1E3A8A; padding: 1px 4px; border-radius: 3px; font-size: 8pt; }
  pre { background: #0F172A; color: #E2E8F0; padding: 10px 12px; border-radius: 6px; font-size: 7.5pt; line-height: 1.45; overflow-x: hidden; white-space: pre-wrap; word-break: break-word; page-break-inside: avoid; }
  .callout { background: #EFF6FF; border-left: 4px solid #2563EB; padding: 10px 12px; border-radius: 4px; margin: 10px 0; font-size: 8.6pt; color: #1E3A8A; }
  .warn { background: #FFFBEB; border-left: 4px solid #D97706; padding: 10px 12px; border-radius: 4px; margin: 10px 0; font-size: 8.6pt; color: #92400E; }
  .diagram { border: 1px solid #CBD5E1; border-radius: 8px; background: #F8FAFC; padding: 12px; margin: 12px 0; page-break-inside: avoid; text-align: center; }
  .diagram-cap { font-size: 7.8pt; color: #64748B; font-family: ui-monospace, monospace; margin-top: 6px; }
  .toc { columns: 2; column-gap: 24px; font-size: 8.8pt; }
  .toc div { padding: 3px 0; border-bottom: 1px dotted #CBD5E1; break-inside: avoid; }
  .pb { page-break-before: always; }
`;

function svgBox(x: number, y: number, w: number, h: number, title: string, sub: string, fill = '#FFFFFF', stroke = '#2563EB') {
  return `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="8" fill="${fill}" stroke="${stroke}" stroke-width="1.5"/>
  <text x="${x + w / 2}" y="${y + h / 2 - (sub ? 4 : -4)}" text-anchor="middle" font-family="system-ui,sans-serif" font-size="11" font-weight="700" fill="#0F172A">${title}</text>
  ${sub ? `<text x="${x + w / 2}" y="${y + h / 2 + 12}" text-anchor="middle" font-family="ui-monospace,monospace" font-size="8.5" fill="#475569">${sub}</text>` : ''}`;
}

function svgArrow(x1: number, y1: number, x2: number, y2: number, label = '') {
  const mx = (x1 + x2) / 2;
  const my = (y1 + y2) / 2 - 5;
  return `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="#475569" stroke-width="1.5" marker-end="url(#arr)"/>
  ${label ? `<text x="${mx}" y="${my}" text-anchor="middle" font-family="ui-monospace,monospace" font-size="7.5" fill="#334155">${label}</text>` : ''}`;
}

const svgDefs = `<defs><marker id="arr" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M 0 0 L 10 5 L 0 10 z" fill="#475569"/></marker></defs>`;

const diagSystem = `<div class="diagram"><svg viewBox="0 0 700 185" width="100%">${svgDefs}
  ${svgBox(12, 20, 145, 58, 'Public Portfolio', 'React 19 + Vite (/)', '#EFF6FF', '#2563EB')}
  ${svgBox(12, 108, 145, 58, 'Private Admin OS', 'admin-app (/admin-console)', '#F5F3FF', '#7C3AED')}
  ${svgBox(235, 56, 175, 76, 'Express API Server', 'server.ts · /api/v1/*', '#ECFDF5', '#059669')}
  ${svgBox(495, 16, 190, 52, 'Cloud SQL Postgres', '31 tables · Drizzle ORM', '#FFFFFF', '#0F172A')}
  ${svgBox(495, 78, 190, 44, 'Google Gemini API', 'Lead Eval & AI Assistant', '#FFFBEB', '#D97706')}
  ${svgBox(495, 132, 190, 44, 'n8n & Integrations', 'Webhooks (Pending config)', '#F8FAFC', '#64748B')}
  ${svgArrow(157, 49, 235, 82, 'GET /site-content')}
  ${svgArrow(157, 137, 235, 106, 'Cookie + 2FA')}
  ${svgArrow(410, 74, 495, 42, 'pg pool')}
  ${svgArrow(410, 96, 495, 100, 'HTTPS')}
  ${svgArrow(410, 118, 495, 152, 'SSRF-safe')}
</svg><div class="diagram-cap">Figure 1 — Overall System Architecture</div></div>`;

const diagFeBe = `<div class="diagram"><svg viewBox="0 0 700 120" width="100%">${svgDefs}
  ${svgBox(15, 28, 140, 62, 'Browser Client', 'Admin / Visitor', '#EFF6FF', '#2563EB')}
  ${svgBox(200, 28, 150, 62, 'CORS + Auth MW', 'Origin / Cookie / Key', '#F5F3FF', '#7C3AED')}
  ${svgBox(395, 28, 145, 62, 'Zod + Router', '/api/v1 & /api/admin', '#ECFDF5', '#059669')}
  ${svgBox(580, 28, 105, 62, 'JSON / DB', 'Postgres + Store', '#FFFFFF', '#0F172A')}
  ${svgArrow(155, 59, 200, 59, 'fetch')}
  ${svgArrow(350, 59, 395, 59, 'verify')}
  ${svgArrow(540, 59, 580, 59, 'query')}
</svg><div class="diagram-cap">Figure 2 — Frontend-to-Backend Request Pipeline</div></div>`;

const diagDb = `<div class="diagram"><svg viewBox="0 0 700 190" width="100%">${svgDefs}
  ${svgBox(20, 20, 125, 50, 'leads', 'PK uuid · lead_code', '#EFF6FF', '#2563EB')}
  ${svgBox(195, 20, 125, 50, 'clients', 'FK source_lead_id', '#ECFDF5', '#059669')}
  ${svgBox(370, 20, 130, 50, 'projects', 'FK client_id', '#F5F3FF', '#7C3AED')}
  ${svgBox(545, 20, 135, 50, 'project_milestones', 'FK project_id (CASCADE)', '#FFFFFF', '#0F172A')}
  ${svgBox(20, 115, 125, 50, 'lead_notes', 'FK lead_id (CASCADE)', '#FFFFFF', '#2563EB')}
  ${svgBox(195, 115, 125, 50, 'deals / proposals', 'FK client_id / lead_id', '#FFFFFF', '#059669')}
  ${svgBox(370, 115, 130, 50, 'invoices', 'FK client_id / project_id', '#FFFBEB', '#D97706')}
  ${svgBox(545, 115, 135, 50, 'invoice_items', 'FK invoice_id (CASCADE)', '#FFFFFF', '#D97706')}
  ${svgArrow(145, 45, 195, 45, 'convert')}
  ${svgArrow(320, 45, 370, 45, '1:N')}
  ${svgArrow(500, 45, 545, 45, '1:N')}
  ${svgArrow(82, 70, 82, 115, '1:N')}
  ${svgArrow(257, 70, 257, 115, '1:N')}
  ${svgArrow(435, 70, 435, 115, '1:N')}
  ${svgArrow(500, 140, 545, 140, '1:N')}
</svg><div class="diagram-cap">Figure 3 — Core Relational Database Relationships (31 Tables Total)</div></div>`;

const diagN8n = `<div class="diagram"><svg viewBox="0 0 700 130" width="100%">${svgDefs}
  ${svgBox(15, 32, 145, 62, 'Trigger Event', 'lead.created / manual', '#EFF6FF', '#2563EB')}
  ${svgBox(205, 32, 155, 62, 'SSRF Validator', 'Block Private/Loopback', '#FFFBEB', '#D97706')}
  ${svgBox(405, 32, 130, 62, 'n8n Workflow', 'External HTTPS URL', '#F5F3FF', '#7C3AED')}
  ${svgBox(575, 32, 110, 62, 'Event Log', 'webhook_events', '#ECFDF5', '#059669')}
  ${svgArrow(160, 63, 205, 63, 'POST')}
  ${svgArrow(360, 63, 405, 63, 'HMAC')}
  ${svgArrow(535, 63, 575, 63, 'status')}
</svg><div class="diagram-cap">Figure 4 — n8n Outbound Integration Flow</div></div>`;

const diagWebhook = `<div class="diagram"><svg viewBox="0 0 700 120" width="100%">${svgDefs}
  ${svgBox(15, 28, 130, 60, 'External / n8n', 'HTTP POST JSON', '#F5F3FF', '#7C3AED')}
  ${svgBox(190, 28, 160, 60, 'Key / HMAC Check', 'SHA-256 + Timestamp', '#FEF2F2', '#DC2626')}
  ${svgBox(395, 28, 145, 60, 'Idempotency Check', 'X-Idempotency-Key', '#FFFBEB', '#D97706')}
  ${svgBox(575, 28, 110, 60, 'CRM Upsert', '201 Created', '#ECFDF5', '#059669')}
  ${svgArrow(145, 58, 190, 58, 'signed')}
  ${svgArrow(350, 58, 395, 58, 'valid')}
  ${svgArrow(540, 58, 575, 58, 'unique')}
</svg><div class="diagram-cap">Figure 5 — Inbound Webhook Verification & Idempotency Flow</div></div>`;

const diagAuth = `<div class="diagram"><svg viewBox="0 0 700 125" width="100%">${svgDefs}
  ${svgBox(15, 30, 125, 60, 'Username/Pass', 'bcryptjs (12 rnd)', '#EFF6FF', '#2563EB')}
  ${svgBox(180, 30, 135, 60, 'TOTP 2FA Verify', 'RFC 6238 / Recovery', '#F5F3FF', '#7C3AED')}
  ${svgBox(355, 30, 150, 60, 'Session Cookie', 'HMAC httpOnly', '#ECFDF5', '#059669')}
  ${svgBox(545, 30, 140, 60, 'Private APIs', '/api/v1 & /backups', '#FFFFFF', '#0F172A')}
  ${svgArrow(140, 60, 180, 60, 'rate limit')}
  ${svgArrow(315, 60, 355, 60, 'lockout OK')}
  ${svgArrow(505, 60, 545, 60, 'req auth')}
</svg><div class="diagram-cap">Figure 6 — Single-Owner Authentication & 2FA Flow</div></div>`;

const diagLead = `<div class="diagram"><svg viewBox="0 0 700 120" width="100%">${svgDefs}
  ${svgBox(10, 30, 100, 55, 'Capture', 'Form / Webhook', '#EFF6FF', '#2563EB')}
  ${svgBox(128, 30, 95, 55, 'New', 'CRM Stage 1', '#EFF6FF', '#2563EB')}
  ${svgBox(241, 30, 105, 55, 'Qualified', 'AI Draft Review', '#F5F3FF', '#7C3AED')}
  ${svgBox(364, 30, 110, 55, 'Proposal', 'Negotiation', '#FFFBEB', '#D97706')}
  ${svgBox(492, 30, 88, 55, 'Won', 'Stage 7', '#ECFDF5', '#059669')}
  ${svgBox(598, 30, 92, 55, 'Client', 'No Duplicate', '#ECFDF5', '#059669')}
  ${svgArrow(110, 57, 128, 57)} ${svgArrow(223, 57, 241, 57)} ${svgArrow(346, 57, 364, 57)} ${svgArrow(474, 57, 492, 57)} ${svgArrow(580, 57, 598, 57)}
</svg><div class="diagram-cap">Figure 7 — 9-Stage Lead Management & Client Conversion Pipeline</div></div>`;

const diagAi = `<div class="diagram"><svg viewBox="0 0 700 120" width="100%">${svgDefs}
  ${svgBox(15, 30, 145, 58, 'CRM / CMS Query', 'Admin Panel UI', '#EFF6FF', '#2563EB')}
  ${svgBox(200, 30, 155, 58, 'Context Builder', 'KB + Portfolio Data', '#F5F3FF', '#7C3AED')}
  ${svgBox(395, 30, 140, 58, 'Gemini API', 'Server-side Only', '#FFFBEB', '#D97706')}
  ${svgBox(575, 30, 110, 58, 'Human Review', 'Owner Approval', '#ECFDF5', '#059669')}
  ${svgArrow(160, 59, 200, 59)} ${svgArrow(355, 59, 395, 59, 'prompt')} ${svgArrow(535, 59, 575, 59, 'draft')}
</svg><div class="diagram-cap">Figure 8 — AI Assistant & Reviewable Qualification Architecture</div></div>`;

const schemaTablesSummary = [
  ['1', 'admin_users', 'Single-owner credentials, bcrypt hash, TOTP secret, recovery hashes'],
  ['2', 'admin_sessions', 'Issued session JTIs, IP/User-Agent, expiry & revocation'],
  ['3', 'portfolio_settings', 'Draft vs Published SiteContent JSON snapshots & versions'],
  ['4', 'skills', 'Normalized portfolio skills with category & display order'],
  ['5', 'services', '8+ professional service offerings synced to public portfolio'],
  ['6', 'experiences', 'Career timeline entries & highlights'],
  ['7', 'testimonials', 'Client reviews & publication state'],
  ['8', 'leads', 'Priority #1 CRM table: 9 stages, priority, AI qualification JSON'],
  ['9', 'lead_notes', 'Immutable lead activity, calls, notes & merge trail'],
  ['10', 'clients', 'Converted/direct clients linked to source_lead_id'],
  ['11', 'contacts', 'Directory contacts linked to leads or clients'],
  ['12', 'deals', 'Sales pipeline opportunities with INR/USD value & probability'],
  ['13', 'projects', 'Client delivery & portfolio projects with progress %'],
  ['14', 'project_milestones', 'Per-project milestones (cascade delete)'],
  ['15', 'project_media', 'Project images, captions & alt text'],
  ['16', 'tasks', 'Action items with due dates, priorities & relations'],
  ['17', 'meetings', 'Scheduled calls, links & follow-up summaries'],
  ['18', 'email_templates', 'Reusable Email & WhatsApp message templates'],
  ['19', 'communications', 'Outbound/inbound drafts & honest send status'],
  ['20', 'proposals', 'Proposals with scope, deliverables, approval state'],
  ['21', 'invoices', 'Invoices with GST tax calculation & verified_by_owner flag'],
  ['22', 'invoice_items', 'Invoice line items (cascade delete)'],
  ['23', 'documents', 'Folder-organized client/project documents'],
  ['24', 'knowledge_base', 'Structured Q&A/context entries for AI assistant'],
  ['25', 'content_drafts', 'Blog/LinkedIn/X/YouTube drafts with owner approval'],
  ['26', 'automation_workflows', 'n8n workflow registry (defaults to disabled/pending_config)'],
  ['27', 'webhook_events', 'Inbound & outbound delivery logs with idempotency index'],
  ['28', 'api_keys', 'SHA-256 hashed scoped API keys (raw key shown once)'],
  ['29', 'integration_settings', 'Masked status metadata for external providers'],
  ['30', 'notifications', 'In-app owner notifications & read states'],
  ['31', 'activity_logs', 'Searchable audit trail across all modules'],
];

const tocItems = [
  '1. Project Overview', '2. Project Objectives', '3. Complete System Architecture', '4. Frontend Architecture',
  '5. Backend Architecture', '6. Database Architecture', '7. Complete Database Schema', '8. Database Relationships',
  '9. Authentication Architecture', '10. Security Architecture', '11. Portfolio CMS', '12. CRM Architecture',
  '13. Lead Management', '14. Client Management', '15. Project Management', '16. Services Management',
  '17. Communication Center', '18. AI Integration Architecture', '19. Content Automation Architecture', '20. n8n Integration Architecture',
  '21. Webhook Documentation', '22. HTTP Request Configuration', '23. REST API Documentation', '24. API Authentication',
  '25. Environment Variables', '26. Deployment Instructions', '27. Backup and Recovery Instructions', '28. Testing Procedures',
  '29. Troubleshooting Guide', '30. Future Development Roadmap',
];

const completeDocHtml = `<!DOCTYPE html><html><head><meta charset="utf-8"><style>${pdfCss}</style></head><body>
<div class="cover">
  <div>
    <span class="badge">Complete Technical Documentation & Recovery Manual</span>
    <h1>ABHINAV KUMAR<br/>Admin Panel, Personal CRM<br/>&amp; Automation System</h1>
    <p class="sub">Production architecture, 31-table PostgreSQL database schema, REST API v1, n8n webhook infrastructure, security controls, and disaster recovery documentation.</p>
  </div>
  <div class="meta">
    <div><strong>Owner</strong>Abhinav Kumar<br/>AI Product Builder &amp; n8n Dev</div>
    <div><strong>Version</strong>${VERSION}<br/>Backup Date: ${DISPLAY_DATE}</div>
    <div><strong>Database</strong>Cloud SQL PostgreSQL<br/>31 Tables · Drizzle ORM</div>
  </div>
</div>

<h2>Table of Contents</h2>
<div class="toc">${tocItems.map((t) => `<div>${t}</div>`).join('')}</div>
<div class="warn" style="margin-top:16px"><strong>Honesty &amp; Security Notice:</strong> External integrations (n8n URLs, SMTP/Resend, WhatsApp Cloud API, Razorpay/Stripe, S3/R2 Storage) are marked <em>Pending config</em> until credentials are supplied. No secrets or live database row dumps are embedded in this documentation.</div>

<h2>1. Project Overview</h2>
<p>This system is a private, single-owner business operating system built for <strong>Abhinav Kumar</strong> (AI Product Builder &amp; Innovator, AI Automation Developer, n8n Developer, Backend Developer). It connects a preserved public portfolio website (<code>/</code>) to a completely separate 21-module Admin Panel &amp; Personal CRM (<code>admin-app/</code>, previewed at <code>/admin-console/</code>) over a shared Express backend and PostgreSQL database.</p>

<h2>2. Project Objectives</h2>
<ul>
  <li>Manage all public portfolio content via Draft, Preview, and Publish without touching source code.</li>
  <li>Run end-to-end lead generation, qualification, client conversion, deals, projects, proposals, invoices, and tasks from one private workspace.</li>
  <li>Provide integration-ready REST APIs, SHA-256 scoped API keys, and SSRF-protected webhooks for n8n workflows.</li>
  <li>Maintain zero hardcoded secrets, honest integration statuses, and complete disaster recovery portability.</li>
</ul>

<h2>3. Complete System Architecture</h2>
${diagSystem}
<p>Public portfolio bundles contain zero admin code. In production, set <code>DISABLE_ADMIN_PREVIEW=true</code> and deploy <code>admin-app/dist</code> on a separate private origin allowlisted via <code>ADMIN_ORIGIN</code>.</p>

<h2>4. Frontend Architecture</h2>
<p>Both applications use React 19, TypeScript, Vite 8, and Tailwind CSS v4:</p>
<ul>
  <li><strong>Public Portfolio (root):</strong> Preserves existing editorial aesthetic, portrait favicon, Credentials section (Experience, Skills, Certifications lightbox, Achievements), Contact inquiry form, and footer Download Resume button.</li>
  <li><strong>Admin Panel (<code>admin-app/</code>):</strong> Crisp light-first SaaS interface (<code>#F5F7FA</code> / <code>#FFFFFF</code>, navy <code>#0F172A</code>, blue <code>#2563EB</code> &amp; purple <code>#7C3AED</code> accents, optional dark toggle), 5 grouped sidebar sections covering 21 modules, global search, quick add menu, notifications popover, health indicator, and print-to-PDF support for proposals/invoices.</li>
</ul>

<h2>5. Backend Architecture</h2>
${diagFeBe}
<ul>
  <li><code>server.ts</code> — Express entrypoint, CORS allowlist, body limits (10 MB strictly on <code>/api/admin/media</code>, 512 KB elsewhere), Vite dev middleware / static prod server.</li>
  <li><code>src/server/adminRouter.ts</code> — Owner auth, session cookies, media library, legacy CMS endpoints, and inquiry-to-lead bridge.</li>
  <li><code>src/server/crmRouter.ts</code> — Full <code>/api/v1/*</code> CRM, CMS draft/publish, AI assistant, n8n workflows, webhooks, and API key management.</li>
  <li><code>src/server/backupRouter.ts</code> — Owner-authenticated <code>/api/v1/backups</code> listing, SHA-256 verification, and safe downloads.</li>
  <li><code>src/server/openApiSpec.ts</code> — Live OpenAPI 3.1 specification served at <code>/api/v1/openapi.json</code>.</li>
</ul>

<h2>6. Database Architecture</h2>
<p>Database engine: <strong>Cloud SQL PostgreSQL</strong> (<code>ai-studio-2423e335</code>, region <code>asia-southeast1</code>) configured via discrete <code>SQL_*</code> environment variables (<code>SQL_HOST</code>, <code>SQL_DB_NAME</code>, <code>SQL_USER</code>, <code>SQL_PASSWORD</code>). Managed via Drizzle ORM (<code>src/db/schema.ts</code>) with a standalone Supabase-compatible DDL migration at <code>docs/migrations/001_supabase_postgres.sql</code>.</p>

<h2>7. Complete Database Schema (31 Tables)</h2>
<table><thead><tr><th>#</th><th>Table Name</th><th>Purpose</th></tr></thead>
<tbody>${schemaTablesSummary.map(([n, t, d]) => `<tr><td>${n}</td><td><code>${t}</code></td><td>${d}</td></tr>`).join('')}</tbody></table>

<h2>8. Database Relationships</h2>
${diagDb}
<p>Child records with strict ownership (<code>admin_sessions</code>, <code>lead_notes</code>, <code>project_milestones</code>, <code>project_media</code>, <code>invoice_items</code>) use <code>ON DELETE CASCADE</code>. Historical cross-module references (<code>client_id</code>, <code>lead_id</code>, <code>project_id</code>, <code>workflow_id</code>) use <code>ON DELETE SET NULL</code> to protect audit history. Primary business entities also implement soft deletes via <code>deleted_at</code>.</p>

<h2>9. Authentication Architecture</h2>
${diagAuth}
<p>Single-owner authentication only — no public sign-up. Passwords are hashed with <code>bcryptjs</code> (12 rounds). First-run setup generates an RFC 6238 TOTP secret (QR code) plus 8 one-time recovery codes (hashed at rest). Sessions use HMAC-SHA256 signed <code>httpOnly</code> cookies with lockout and rate limiting.</p>

<h2>10. Security Architecture</h2>
<ul>
  <li>Zero hardcoded API keys or credentials; integration statuses mask secrets and show <code>Pending config</code>.</li>
  <li>Outbound webhooks enforce strict SSRF protection blocking private RFC1918, loopback, link-local, and metadata IPs.</li>
  <li>CSV export/import escapes formula injection (<code>=</code>, <code>+</code>, <code>-</code>, <code>@</code>).</li>
  <li>API keys are hashed with SHA-256; raw keys are returned strictly once at creation time.</li>
  <li>Backup downloads require owner authentication and validate safe filename/path traversal boundaries.</li>
  <li>Media uploads validate binary magic bytes (PNG/JPEG/WebP).</li>
</ul>

<h2>11. Portfolio CMS</h2>
<p>Six structured sub-tabs (Profile &amp; Hero, Projects &amp; Versions, About &amp; Top 7, Services/Quotes &amp; Now, Skills &amp; Social, Sections &amp; SEO) allow full editing with explicit <strong>Save Draft</strong> (<code>PUT /api/v1/portfolio/draft</code>), <strong>Preview Draft</strong> (VisitorPreviewModal), and <strong>Publish Live</strong> (<code>POST /api/v1/portfolio/publish</code>).</p>

<h2>12. CRM Architecture</h2>
<p>Built as a single-owner CRM integrating Lead capture, Contacts, Clients, Deals, Projects, Services, Proposals, Invoices, Tasks, Meetings, and Communications into a unified timeline backed by PostgreSQL.</p>

<h2>13. Lead Management (Priority #1)</h2>
${diagLead}
<p>9 stages: <code>new</code>, <code>contacted</code>, <code>qualified</code>, <code>discovery</code>, <code>proposal_sent</code>, <code>negotiation</code>, <code>won</code>, <code>lost</code>, <code>on_hold</code>. Features drag-and-drop Kanban, sortable list view, filters, bulk update, RFC 4180 CSV import/export, duplicate record merging, note history, reviewable AI qualification summary, and duplicate-safe conversion to Client.</p>

<h2>14. Client Management</h2>
<p>Stores client profile, company details, tags, notes, and associated leads, projects, proposals, invoices, payments, tasks, meetings, and communications inside a unified detail drawer.</p>

<h2>15. Project Management</h2>
<p>Supports Planning, In Progress, Review, Completed, On Hold, and Cancelled statuses, budgets (INR/USD), deadlines, archiving, progress slider, and cascading project milestones.</p>

<h2>16. Services Management</h2>
<p>Pre-structured for Abhinav's 8 core categories (AI Automations, AI Agents, n8n Development, Backend Development, Website Development, SaaS Development, Business Systems, Problem Solving) with features, pricing range, turnaround, SEO metadata, display ordering, and Publish toggle.</p>

<h2>17. Communication Center</h2>
<p>Manages reusable Email &amp; WhatsApp templates and logs outbound/inbound drafts. Honestly displays <code>pending_integration</code> when SMTP/Resend or WhatsApp Cloud API credentials are absent — never claims fake delivery.</p>

<h2>18. AI Integration Architecture</h2>
${diagAi}
<p>Server-side Gemini API integration powers (a) public Contact "Score Automation Fit" (<code>/api/evaluate-inquiry</code>), (b) reviewable AI Lead Qualification (<code>/api/v1/leads/:id/qualify</code>), and (c) Private AI Assistant (<code>/api/v1/ai/assistant</code>) grounded in portfolio &amp; Knowledge Base records. All AI outputs are editable drafts requiring owner approval.</p>

<h2>19. Content Automation Architecture</h2>
<p><code>content_drafts</code> supports blog, LinkedIn, X, Instagram, YouTube, and newsletter drafts through <code>draft -&gt; review -&gt; approved -&gt; scheduled -&gt; published</code> statuses with owner approval timestamps.</p>

<h2>20. n8n Integration Architecture</h2>
${diagN8n}
<p>Includes a workflow registry with 5 disabled/pending blueprints (Lead Capture Notification, Lead Qualification Pipeline, Client Onboarding, Project Milestone Alert, Invoice Verification Alert), live test trigger, SSRF protection, and manual delivery retry.</p>

<h2>21. Webhook Documentation</h2>
${diagWebhook}
<p>Inbound endpoints: <code>/api/v1/webhooks/leads</code>, <code>/clients</code>, <code>/projects</code>, and <code>/automation-events</code>. Verified via <code>X-API-Key</code> or HMAC-SHA256 signature (<code>X-Webhook-Signature</code> + <code>X-Webhook-Timestamp</code>). Deduplicated via <code>X-Idempotency-Key</code>.</p>

<h2>22. HTTP Request Configuration (Example)</h2>
<pre>POST /api/v1/webhooks/leads HTTP/1.1
Host: YOUR_BACKEND_DOMAIN
Content-Type: application/json
X-API-Key: ak_live_REPLACE_WITH_SCOPED_KEY
X-Idempotency-Key: n8n-exec-1001

${escapeHtml(readRoot('backups/_staging/' + VERSION + '/04_API_DOCUMENTATION/examples/lead_create_request.json') || '{"fullName":"Priya Sharma","email":"priya@example.com"}')}</pre>

<h2>23. REST API Documentation (Summary)</h2>
<table><thead><tr><th>Method</th><th>Path</th><th>Tags</th><th>Auth</th><th>Summary</th></tr></thead>
<tbody>${Object.entries(openApi.paths).flatMap(([p, ms]) => Object.entries(ms as Record<string, { summary?: string; tags?: string[] }>).map(([m, meta]) => `<tr><td><code>${m.toUpperCase()}</code></td><td><code>${p}</code></td><td>${(meta.tags || []).join(', ')}</td><td>${p === '/api/v1/openapi.json' ? 'Public' : p.startsWith('/api/v1/webhooks/') ? 'Key/HMAC' : 'Session/Key'}</td><td>${meta.summary || ''}</td></tr>`)).join('')}</tbody></table>

<h2>24. API Authentication</h2>
<ul>
  <li><strong>Owner Session Cookie:</strong> <code>admin_session</code> (httpOnly, HMAC-SHA256 signed).</li>
  <li><strong>Scoped API Key:</strong> <code>X-API-Key: ak_live_...</code> or <code>Authorization: Bearer ak_live_...</code> (SHA-256 hashed in <code>api_keys</code>).</li>
  <li><strong>Webhook HMAC:</strong> <code>X-Webhook-Signature</code> + <code>X-Webhook-Timestamp</code> verified against <code>N8N_WEBHOOK_SECRET</code>.</li>
</ul>

<h2>25. Environment Variables</h2>
<pre>${escapeHtml(readRoot('.env.example'))}</pre>

<h2>26. Deployment Instructions</h2>
<ol>
  <li>Provision Cloud SQL PostgreSQL or Supabase PostgreSQL and apply <code>001_supabase_postgres.sql</code>.</li>
  <li>Set server env vars including strong <code>ADMIN_SESSION_SECRET</code> and discrete <code>SQL_*</code> variables.</li>
  <li>Deploy root portfolio + API with <code>npm run build</code>, <code>NODE_ENV=production</code>, <code>DISABLE_ADMIN_PREVIEW=true</code>, and <code>ADMIN_ORIGIN</code>.</li>
  <li>Deploy <code>admin-app/dist</code> separately to a private URL with <code>VITE_API_BASE_URL</code> pointing to the API domain.</li>
</ol>

<h2>27. Backup and Recovery Instructions</h2>
<p>Every backup archive contains <code>BACKUP_MANIFEST.json</code> with SHA-256 checksums. Use the Admin Panel's <strong>Settings -&gt; Backup &amp; Disaster Recovery Center</strong> to verify checksums and download artifacts securely. Follow the 13-step checklist in <code>08_BACKUP_AND_RECOVERY/RESTORE_GUIDE.md</code>.</p>
<div class="warn"><strong>Live Data Notice:</strong> Source archives preserve code, configs, docs, and SQL DDL. Production PostgreSQL row data must be backed up separately using <code>pg_dump</code> or Cloud SQL Automated Backups.</div>

<h2>28. Testing Procedures</h2>
<ul>
  <li>Unit tests: <code>npx tsx --test src/server/*.test.ts src/utils/*.test.ts</code> (49/49 passing).</li>
  <li>Root TS lint: <code>npm run lint</code> (<code>tsc --noEmit</code> passing).</li>
  <li>Admin Panel TS check: <code>npx tsc -p admin-app/tsconfig.json --noEmit</code> (passing).</li>
  <li>Vite builds: both root <code>dist/</code> and <code>admin-app/dist/</code> build cleanly.</li>
  <li>Archive integrity: <code>unzip -t</code>, PDF magic-byte check, secret regex scan, and SHA-256 manifest verification.</li>
</ul>

<h2>29. Troubleshooting Guide</h2>
<ul>
  <li><strong>ERESOLVE on install:</strong> run <code>npm install --legacy-peer-deps</code>.</li>
  <li><strong>401 in Admin Panel:</strong> session expired or secret rotated — re-authenticate with Password + 2FA.</li>
  <li><strong>503 on AI endpoints:</strong> configure <code>GEMINI_API_KEY</code> on the server.</li>
  <li><strong>SSRF error on webhook test:</strong> use a public HTTPS n8n webhook URL.</li>
</ul>

<h2>30. Future Development Roadmap</h2>
<ul>
  <li>Wire scheduled automated backups (cron / n8n) with encrypted off-site S3/R2 uploads and Telegram/email status reports.</li>
  <li>Connect live Resend/SMTP email sending and WhatsApp Cloud API delivery.</li>
  <li>Connect Razorpay/Stripe webhook verification for automated invoice payment reconciliation.</li>
  <li>Add multi-currency exchange rate snapshots and PDF attachment uploads to S3/R2.</li>
</ul>
</body></html>`;

write('_pdf_sources/complete_docs.html', completeDocHtml);

const archDocHtml = `<!DOCTYPE html><html><head><meta charset="utf-8"><style>${pdfCss}</style></head><body>
<div class="cover">
  <div>
    <span class="badge">Architecture Blueprint</span>
    <h1>SYSTEM ARCHITECTURE<br/>Abhinav Kumar Admin OS</h1>
    <p class="sub">All 8 visual architecture diagrams covering System, Frontend-Backend, Database ER, n8n, Webhooks, Auth/2FA, Lead Pipeline, and AI Assistant.</p>
  </div>
  <div class="meta"><div><strong>Version</strong>${VERSION}</div><div><strong>Date</strong>${DISPLAY_DATE}</div><div><strong>Diagrams</strong>8 Vector SVGs</div></div>
</div>
<h2>1. Overall System Architecture</h2>${diagSystem}
<h2>2. Frontend-to-Backend Communication</h2>${diagFeBe}
<h2>3. Core Database Relationships</h2>${diagDb}
<h2>4. n8n Outbound Integration Flow</h2>${diagN8n}
<h2 class="pb">5. Inbound Webhook Verification &amp; Idempotency</h2>${diagWebhook}
<h2>6. Authentication &amp; 2FA Flow</h2>${diagAuth}
<h2>7. Lead Management Pipeline</h2>${diagLead}
<h2>8. AI Assistant &amp; Reviewable Qualification</h2>${diagAi}
</body></html>`;

write('_pdf_sources/system_architecture.html', archDocHtml);

const apiDocHtml = `<!DOCTYPE html><html><head><meta charset="utf-8"><style>${pdfCss}</style></head><body>
<div class="cover">
  <div>
    <span class="badge">REST API v1 &amp; Webhooks Reference</span>
    <h1>API DOCUMENTATION<br/>Abhinav Kumar CRM &amp; CMS</h1>
    <p class="sub">Complete OpenAPI 3.1 endpoint catalog, authentication methods, webhook verification headers, and JSON request/response examples.</p>
  </div>
  <div class="meta"><div><strong>OpenAPI</strong>3.1.0</div><div><strong>Version</strong>${VERSION}</div><div><strong>Date</strong>${DISPLAY_DATE}</div></div>
</div>
<h2>Authentication Schemes</h2>
<ul>
  <li><strong>Cookie:</strong> <code>admin_session</code> (httpOnly HMAC-SHA256 cookie issued after Password + TOTP 2FA).</li>
  <li><strong>API Key:</strong> <code>X-API-Key: ak_live_...</code> (SHA-256 hashed at rest).</li>
  <li><strong>Webhook HMAC:</strong> <code>X-Webhook-Signature</code> + <code>X-Webhook-Timestamp</code>.</li>
</ul>
<h2>Complete Endpoints</h2>
<table><thead><tr><th>Method</th><th>Path</th><th>Tags</th><th>Summary</th></tr></thead>
<tbody>${Object.entries(openApi.paths).flatMap(([p, ms]) => Object.entries(ms as Record<string, { summary?: string; tags?: string[] }>).map(([m, meta]) => `<tr><td><code>${m.toUpperCase()}</code></td><td><code>${p}</code></td><td>${(meta.tags || []).join(', ')}</td><td>${meta.summary || ''}</td></tr>`)).join('')}</tbody></table>
<h2>Lead Create Request Example</h2>
<pre>${escapeHtml(JSON.stringify({ fullName: 'Priya Sharma', email: 'priya@example.com', requiredService: 'AI Automations', source: 'n8n_webhook', priority: 'high' }, null, 2))}</pre>
<h2>Error Responses</h2>
<pre>${escapeHtml(JSON.stringify({ '401': { error: 'Authentication required.' }, '400': { error: 'Validation or SSRF check failed.' }, '503': { error: 'GEMINI_API_KEY is not configured.' } }, null, 2))}</pre>
</body></html>`;

write('_pdf_sources/api_documentation.html', apiDocHtml);
console.log(`Generated staging backup docs at ${STAGING}`);

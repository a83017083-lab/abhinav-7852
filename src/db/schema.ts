import {
  boolean,
  index,
  integer,
  jsonb,
  numeric,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';

// =============================================================================
// 1. AUTH & SESSIONS (Single-owner private CRM; optional Firebase UID link)
// =============================================================================
export const adminUsers = pgTable('admin_users', {
  id: uuid('id').defaultRandom().primaryKey(),
  username: text('username').notNull().unique(),
  email: text('email'),
  displayName: text('display_name').notNull().default('Abhinav Kumar'),
  role: text('role').notNull().default('owner'),
  firebaseUid: text('firebase_uid').unique(),
  passwordHash: text('password_hash').notNull(),
  totpSecret: text('totp_secret').notNull(),
  lastUsedTotpStep: integer('last_used_totp_step'),
  recoveryCodeHashes: jsonb('recovery_code_hashes').$type<string[]>().notNull().default([]),
  bio: text('bio').default(''),
  title: text('title').default('AI Product Builder & Automation Developer'),
  avatarUrl: text('avatar_url').default(''),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
});

export const adminSessions = pgTable(
  'admin_sessions',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    jti: text('jti').notNull().unique(),
    adminUserId: uuid('admin_user_id').references(() => adminUsers.id, { onDelete: 'cascade' }),
    username: text('username').notNull(),
    ipAddress: text('ip_address').default(''),
    userAgent: text('user_agent').default(''),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    revokedAt: timestamp('revoked_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('admin_sessions_jti_idx').on(t.jti), index('admin_sessions_expires_idx').on(t.expiresAt)]
);

// =============================================================================
// 2. PORTFOLIO CMS (Draft / Preview / Publish Snapshots + Normalized Tables)
// =============================================================================
export const portfolioSettings = pgTable('portfolio_settings', {
  id: text('id').primaryKey(), // 'primary'
  draftContent: jsonb('draft_content').$type<Record<string, unknown>>().notNull(),
  publishedContent: jsonb('published_content').$type<Record<string, unknown>>(),
  draftVersion: integer('draft_version').notNull().default(1),
  publishedVersion: integer('published_version').notNull().default(1),
  lastPublishedAt: timestamp('last_published_at', { withTimezone: true }),
  updatedBy: text('updated_by').default('system'),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
});

export const skills = pgTable(
  'skills',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    name: text('name').notNull(),
    category: text('category').notNull(),
    proficiencyLabel: text('proficiency_label').notNull().default('Proficient'),
    context: text('context').default(''),
    displayOrder: integer('display_order').notNull().default(0),
    isPublished: boolean('is_published').notNull().default(true),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('skills_category_idx').on(t.category), index('skills_order_idx').on(t.displayOrder)]
);

export const services = pgTable(
  'services',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    slug: text('slug').notNull().unique(),
    title: text('title').notNull(),
    category: text('category').notNull().default('AI Automations'),
    tagline: text('tagline').default(''),
    description: text('description').default(''),
    icon: text('icon').default('Workflow'),
    imageUrl: text('image_url').default(''),
    features: jsonb('features').$type<string[]>().notNull().default([]),
    priceRange: text('price_range').default(''),
    turnaround: text('turnaround').default(''),
    seoTitle: text('seo_title').default(''),
    seoDescription: text('seo_description').default(''),
    isPublished: boolean('is_published').notNull().default(true),
    displayOrder: integer('display_order').notNull().default(0),
    deletedAt: timestamp('deleted_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('services_published_order_idx').on(t.isPublished, t.displayOrder)]
);

export const experiences = pgTable('experiences', {
  id: uuid('id').defaultRandom().primaryKey(),
  role: text('role').notNull(),
  company: text('company').notNull(),
  dateRange: text('date_range').notNull(),
  summary: text('summary').default(''),
  highlights: jsonb('highlights').$type<string[]>().notNull().default([]),
  displayOrder: integer('display_order').notNull().default(0),
  isPublished: boolean('is_published').notNull().default(true),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
});

export const testimonials = pgTable('testimonials', {
  id: uuid('id').defaultRandom().primaryKey(),
  name: text('name').notNull(),
  role: text('role').default(''),
  company: text('company').default(''),
  quote: text('quote').notNull(),
  rating: integer('rating').default(5),
  isPublished: boolean('is_published').notNull().default(false),
  displayOrder: integer('display_order').notNull().default(0),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
});

// =============================================================================
// 3. CRM: LEADS, CONTACTS, CLIENTS, DEALS
// =============================================================================
export const leads = pgTable(
  'leads',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    leadCode: text('lead_code').notNull().unique(),
    fullName: text('full_name').notNull(),
    email: text('email').notNull(),
    phone: text('phone').default(''),
    companyName: text('company_name').default(''),
    website: text('website').default(''),
    industry: text('industry').default(''),
    requiredService: text('required_service').default(''),
    budgetRange: text('budget_range').default(''),
    projectDescription: text('project_description').default(''),
    source: text('source').notNull().default('portfolio_contact'),
    priority: text('priority').notNull().default('medium'), // low | medium | high | urgent
    status: text('status').notNull().default('new'), // new | contacted | qualified | discovery | proposal_sent | negotiation | won | lost | on_hold
    tags: jsonb('tags').$type<string[]>().notNull().default([]),
    notes: text('notes').default(''),
    aiQualification: jsonb('ai_qualification').$type<{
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
    } | null>(),
    convertedClientId: uuid('converted_client_id'),
    mergedIntoLeadId: uuid('merged_into_lead_id'),
    lastContactedAt: timestamp('last_contacted_at', { withTimezone: true }),
    nextFollowUpAt: timestamp('next_follow_up_at', { withTimezone: true }),
    deletedAt: timestamp('deleted_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index('leads_status_idx').on(t.status),
    index('leads_email_idx').on(t.email),
    index('leads_priority_idx').on(t.priority),
    index('leads_created_idx').on(t.createdAt),
    index('leads_followup_idx').on(t.nextFollowUpAt),
  ]
);

export const leadNotes = pgTable(
  'lead_notes',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    leadId: uuid('lead_id')
      .notNull()
      .references(() => leads.id, { onDelete: 'cascade' }),
    author: text('author').notNull().default('Abhinav'),
    kind: text('kind').notNull().default('note'), // note | status_change | call | email | ai_qualification | merge
    body: text('body').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('lead_notes_lead_idx').on(t.leadId)]
);

export const clients = pgTable(
  'clients',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    clientCode: text('client_code').notNull().unique(),
    sourceLeadId: uuid('source_lead_id').references(() => leads.id, { onDelete: 'set null' }),
    fullName: text('full_name').notNull(),
    companyName: text('company_name').default(''),
    email: text('email').notNull(),
    phone: text('phone').default(''),
    website: text('website').default(''),
    industry: text('industry').default(''),
    address: text('address').default(''),
    status: text('status').notNull().default('active'), // active | paused | completed | archived
    tags: jsonb('tags').$type<string[]>().notNull().default([]),
    notes: text('notes').default(''),
    nextFollowUpAt: timestamp('next_follow_up_at', { withTimezone: true }),
    deletedAt: timestamp('deleted_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('clients_email_idx').on(t.email), index('clients_status_idx').on(t.status)]
);

export const contacts = pgTable(
  'contacts',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    clientId: uuid('client_id').references(() => clients.id, { onDelete: 'set null' }),
    leadId: uuid('lead_id').references(() => leads.id, { onDelete: 'set null' }),
    fullName: text('full_name').notNull(),
    email: text('email').default(''),
    phone: text('phone').default(''),
    companyName: text('company_name').default(''),
    roleTitle: text('role_title').default(''),
    linkedinUrl: text('linkedin_url').default(''),
    tags: jsonb('tags').$type<string[]>().notNull().default([]),
    notes: text('notes').default(''),
    deletedAt: timestamp('deleted_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('contacts_client_idx').on(t.clientId), index('contacts_email_idx').on(t.email)]
);

export const deals = pgTable(
  'deals',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    title: text('title').notNull(),
    clientId: uuid('client_id').references(() => clients.id, { onDelete: 'set null' }),
    leadId: uuid('lead_id').references(() => leads.id, { onDelete: 'set null' }),
    serviceType: text('service_type').default(''),
    currency: text('currency').notNull().default('INR'),
    estimatedValue: numeric('estimated_value', { precision: 12, scale: 2 }).notNull().default('0'),
    stage: text('stage').notNull().default('discovery'), // discovery | qualified | proposal | negotiation | won | lost
    probability: integer('probability').notNull().default(40),
    expectedCloseDate: timestamp('expected_close_date', { withTimezone: true }),
    nextAction: text('next_action').default(''),
    notes: text('notes').default(''),
    deletedAt: timestamp('deleted_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('deals_stage_idx').on(t.stage), index('deals_client_idx').on(t.clientId)]
);

// =============================================================================
// 4. PROJECTS, MILESTONES, MEDIA, TASKS, MEETINGS
// =============================================================================
export const projects = pgTable(
  'projects',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    slug: text('slug').unique(),
    scope: text('scope').notNull().default('client'), // client | portfolio
    clientId: uuid('client_id').references(() => clients.id, { onDelete: 'set null' }),
    title: text('title').notNull(),
    category: text('category').notNull().default('AI Automation'),
    description: text('description').default(''),
    budget: numeric('budget', { precision: 12, scale: 2 }).notNull().default('0'),
    currency: text('currency').notNull().default('INR'),
    startDate: timestamp('start_date', { withTimezone: true }),
    deadline: timestamp('deadline', { withTimezone: true }),
    status: text('status').notNull().default('planning'), // planning | in_progress | review | completed | on_hold | cancelled
    priority: text('priority').notNull().default('medium'),
    progressPercent: integer('progress_percent').notNull().default(0),
    isPublished: boolean('is_published').notNull().default(false),
    archived: boolean('archived').notNull().default(false),
    notes: text('notes').default(''),
    deletedAt: timestamp('deleted_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('projects_status_idx').on(t.status), index('projects_client_idx').on(t.clientId)]
);

export const projectMilestones = pgTable(
  'project_milestones',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    projectId: uuid('project_id')
      .notNull()
      .references(() => projects.id, { onDelete: 'cascade' }),
    title: text('title').notNull(),
    description: text('description').default(''),
    dueDate: timestamp('due_date', { withTimezone: true }),
    status: text('status').notNull().default('pending'), // pending | in_progress | completed
    displayOrder: integer('display_order').notNull().default(0),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('project_milestones_project_idx').on(t.projectId)]
);

export const projectMedia = pgTable(
  'project_media',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    projectId: uuid('project_id')
      .notNull()
      .references(() => projects.id, { onDelete: 'cascade' }),
    url: text('url').notNull(),
    caption: text('caption').default(''),
    alt: text('alt').default(''),
    displayOrder: integer('display_order').notNull().default(0),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('project_media_project_idx').on(t.projectId)]
);

export const tasks = pgTable(
  'tasks',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    title: text('title').notNull(),
    description: text('description').default(''),
    status: text('status').notNull().default('todo'), // todo | in_progress | completed | cancelled
    priority: text('priority').notNull().default('medium'), // low | medium | high | urgent
    dueDate: timestamp('due_date', { withTimezone: true }),
    clientId: uuid('client_id').references(() => clients.id, { onDelete: 'set null' }),
    projectId: uuid('project_id').references(() => projects.id, { onDelete: 'set null' }),
    leadId: uuid('lead_id').references(() => leads.id, { onDelete: 'set null' }),
    completedAt: timestamp('completed_at', { withTimezone: true }),
    deletedAt: timestamp('deleted_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index('tasks_status_due_idx').on(t.status, t.dueDate),
    index('tasks_project_idx').on(t.projectId),
    index('tasks_client_idx').on(t.clientId),
  ]
);

export const meetings = pgTable(
  'meetings',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    title: text('title').notNull(),
    clientId: uuid('client_id').references(() => clients.id, { onDelete: 'set null' }),
    leadId: uuid('lead_id').references(() => leads.id, { onDelete: 'set null' }),
    projectId: uuid('project_id').references(() => projects.id, { onDelete: 'set null' }),
    scheduledAt: timestamp('scheduled_at', { withTimezone: true }).notNull(),
    durationMinutes: integer('duration_minutes').notNull().default(30),
    meetingLink: text('meeting_link').default(''),
    location: text('location').default('Online'),
    status: text('status').notNull().default('scheduled'), // scheduled | completed | cancelled
    notes: text('notes').default(''),
    followUpSummary: text('follow_up_summary').default(''),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('meetings_scheduled_idx').on(t.scheduledAt)]
);

// =============================================================================
// 5. COMMUNICATIONS & TEMPLATES
// =============================================================================
export const emailTemplates = pgTable('email_templates', {
  id: uuid('id').defaultRandom().primaryKey(),
  name: text('name').notNull(),
  channel: text('channel').notNull().default('email'), // email | whatsapp
  category: text('category').default('follow_up'),
  subject: text('subject').default(''),
  body: text('body').notNull(),
  variables: jsonb('variables').$type<string[]>().notNull().default([]),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
});

export const communications = pgTable(
  'communications',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    channel: text('channel').notNull().default('email'), // email | whatsapp | note | call
    direction: text('direction').notNull().default('outbound'), // inbound | outbound
    status: text('status').notNull().default('draft'), // draft | queued | pending_integration | sent | logged | failed
    recipientName: text('recipient_name').default(''),
    recipientAddress: text('recipient_address').notNull(),
    subject: text('subject').default(''),
    body: text('body').notNull(),
    clientId: uuid('client_id').references(() => clients.id, { onDelete: 'set null' }),
    leadId: uuid('lead_id').references(() => leads.id, { onDelete: 'set null' }),
    templateId: uuid('template_id').references(() => emailTemplates.id, { onDelete: 'set null' }),
    externalProvider: text('external_provider').default(''),
    externalMessageId: text('external_message_id').default(''),
    errorMessage: text('error_message').default(''),
    sentAt: timestamp('sent_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('communications_channel_idx').on(t.channel), index('communications_client_idx').on(t.clientId)]
);

// =============================================================================
// 6. PROPOSALS, INVOICES, DOCUMENTS
// =============================================================================
export const proposals = pgTable(
  'proposals',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    proposalNumber: text('proposal_number').notNull().unique(),
    title: text('title').notNull(),
    clientId: uuid('client_id').references(() => clients.id, { onDelete: 'set null' }),
    leadId: uuid('lead_id').references(() => leads.id, { onDelete: 'set null' }),
    projectId: uuid('project_id').references(() => projects.id, { onDelete: 'set null' }),
    status: text('status').notNull().default('draft'), // draft | review | approved | sent | accepted | declined
    currency: text('currency').notNull().default('INR'),
    totalAmount: numeric('total_amount', { precision: 12, scale: 2 }).notNull().default('0'),
    timeline: text('timeline').default(''),
    scope: text('scope').default(''),
    deliverables: jsonb('deliverables').$type<string[]>().notNull().default([]),
    terms: text('terms').default(''),
    validUntil: timestamp('valid_until', { withTimezone: true }),
    ownerApprovedAt: timestamp('owner_approved_at', { withTimezone: true }),
    deletedAt: timestamp('deleted_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('proposals_status_idx').on(t.status), index('proposals_client_idx').on(t.clientId)]
);

export const invoices = pgTable(
  'invoices',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    invoiceNumber: text('invoice_number').notNull().unique(),
    clientId: uuid('client_id').references(() => clients.id, { onDelete: 'set null' }),
    projectId: uuid('project_id').references(() => projects.id, { onDelete: 'set null' }),
    currency: text('currency').notNull().default('INR'),
    subtotal: numeric('subtotal', { precision: 12, scale: 2 }).notNull().default('0'),
    taxRate: numeric('tax_rate', { precision: 5, scale: 2 }).notNull().default('0'),
    taxAmount: numeric('tax_amount', { precision: 12, scale: 2 }).notNull().default('0'),
    total: numeric('total', { precision: 12, scale: 2 }).notNull().default('0'),
    paymentStatus: text('payment_status').notNull().default('draft'), // draft | sent | pending_verification | paid | overdue | void
    paymentMethod: text('payment_method').default(''),
    paymentReference: text('payment_reference').default(''),
    verifiedByOwner: boolean('verified_by_owner').notNull().default(false),
    issueDate: timestamp('issue_date', { withTimezone: true }).defaultNow().notNull(),
    dueDate: timestamp('due_date', { withTimezone: true }),
    paidAt: timestamp('paid_at', { withTimezone: true }),
    notes: text('notes').default(''),
    deletedAt: timestamp('deleted_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('invoices_status_idx').on(t.paymentStatus), index('invoices_client_idx').on(t.clientId)]
);

export const invoiceItems = pgTable(
  'invoice_items',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    invoiceId: uuid('invoice_id')
      .notNull()
      .references(() => invoices.id, { onDelete: 'cascade' }),
    description: text('description').notNull(),
    quantity: numeric('quantity', { precision: 10, scale: 2 }).notNull().default('1'),
    unitPrice: numeric('unit_price', { precision: 12, scale: 2 }).notNull().default('0'),
    amount: numeric('amount', { precision: 12, scale: 2 }).notNull().default('0'),
    displayOrder: integer('display_order').notNull().default(0),
  },
  (t) => [index('invoice_items_invoice_idx').on(t.invoiceId)]
);

export const documents = pgTable(
  'documents',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    title: text('title').notNull(),
    folder: text('folder').notNull().default('General'),
    fileUrl: text('file_url').default(''),
    mimeType: text('mime_type').default(''),
    sizeBytes: integer('size_bytes').default(0),
    clientId: uuid('client_id').references(() => clients.id, { onDelete: 'set null' }),
    projectId: uuid('project_id').references(() => projects.id, { onDelete: 'set null' }),
    notes: text('notes').default(''),
    deletedAt: timestamp('deleted_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('documents_folder_idx').on(t.folder), index('documents_client_idx').on(t.clientId)]
);

// =============================================================================
// 7. KNOWLEDGE BASE & CONTENT DRAFTS (Owner-approved publishing)
// =============================================================================
export const knowledgeBase = pgTable(
  'knowledge_base',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    category: text('category').notNull().default('faq'), // bio | skills | services | projects | faq | experience | policy
    title: text('title').notNull(),
    content: text('content').notNull(),
    tags: jsonb('tags').$type<string[]>().notNull().default([]),
    isActive: boolean('is_active').notNull().default(true),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('kb_category_idx').on(t.category)]
);

export const contentDrafts = pgTable(
  'content_drafts',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    title: text('title').notNull(),
    channel: text('channel').notNull().default('blog'), // blog | linkedin | x | instagram | youtube | newsletter
    status: text('status').notNull().default('draft'), // draft | review | approved | scheduled | published
    body: text('body').notNull().default(''),
    summary: text('summary').default(''),
    tags: jsonb('tags').$type<string[]>().notNull().default([]),
    scheduledFor: timestamp('scheduled_for', { withTimezone: true }),
    aiGenerated: boolean('ai_generated').notNull().default(false),
    ownerApprovedAt: timestamp('owner_approved_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('content_drafts_status_idx').on(t.status), index('content_drafts_channel_idx').on(t.channel)]
);

// =============================================================================
// 8. N8N AUTOMATION WORKFLOWS, WEBHOOKS, API KEYS & INTEGRATIONS
// =============================================================================
export const automationWorkflows = pgTable(
  'automation_workflows',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    name: text('name').notNull(),
    category: text('category').notNull().default('lead_capture'),
    description: text('description').default(''),
    triggerEvent: text('trigger_event').notNull().default('manual'),
    webhookUrl: text('webhook_url').default(''),
    httpMethod: text('http_method').notNull().default('POST'), // GET | POST | PUT | PATCH | DELETE
    headers: jsonb('headers').$type<Record<string, string>>().notNull().default({}),
    queryParams: jsonb('query_params').$type<Record<string, string>>().notNull().default({}),
    samplePayload: jsonb('sample_payload').$type<Record<string, unknown>>().notNull().default({}),
    authType: text('auth_type').notNull().default('none'), // none | bearer_env | header_env | hmac_env
    authSecretEnvName: text('auth_secret_env_name').default(''),
    timeoutMs: integer('timeout_ms').notNull().default(8000),
    retryCount: integer('retry_count').notNull().default(2),
    isEnabled: boolean('is_enabled').notNull().default(false),
    connectionStatus: text('connection_status').notNull().default('pending_config'), // pending_config | connected | error | disabled
    lastTriggeredAt: timestamp('last_triggered_at', { withTimezone: true }),
    lastStatusCode: integer('last_status_code'),
    lastError: text('last_error').default(''),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('workflows_trigger_idx').on(t.triggerEvent)]
);

export const webhookEvents = pgTable(
  'webhook_events',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    direction: text('direction').notNull().default('outbound'), // inbound | outbound
    workflowId: uuid('workflow_id').references(() => automationWorkflows.id, { onDelete: 'set null' }),
    eventType: text('event_type').notNull(),
    endpoint: text('endpoint').default(''),
    httpMethod: text('http_method').default('POST'),
    idempotencyKey: text('idempotency_key'),
    status: text('status').notNull().default('pending'), // pending | success | failed | retrying
    statusCode: integer('status_code'),
    attemptCount: integer('attempt_count').notNull().default(0),
    requestPayload: jsonb('request_payload').$type<Record<string, unknown>>().notNull().default({}),
    responseBody: text('response_body').default(''),
    errorMessage: text('error_message').default(''),
    durationMs: integer('duration_ms'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex('webhook_events_idempotency_uidx').on(t.idempotencyKey),
    index('webhook_events_status_idx').on(t.status),
    index('webhook_events_created_idx').on(t.createdAt),
  ]
);

export const apiKeys = pgTable(
  'api_keys',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    name: text('name').notNull(),
    keyPrefix: text('key_prefix').notNull(),
    keyHash: text('key_hash').notNull().unique(),
    scopes: jsonb('scopes').$type<string[]>().notNull().default(['webhooks:write']),
    lastUsedAt: timestamp('last_used_at', { withTimezone: true }),
    expiresAt: timestamp('expires_at', { withTimezone: true }),
    revokedAt: timestamp('revoked_at', { withTimezone: true }),
    createdBy: text('created_by').default('admin'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('api_keys_hash_idx').on(t.keyHash)]
);

export const integrationSettings = pgTable('integration_settings', {
  key: text('key').primaryKey(), // e.g., 'n8n', 'smtp', 'whatsapp', 'gemini', 'storage', 'payments'
  label: text('label').notNull(),
  category: text('category').notNull().default('automation'),
  isConfigured: boolean('is_configured').notNull().default(false),
  status: text('status').notNull().default('pending_config'), // pending_config | connected | error | disabled
  envVarsRequired: jsonb('env_vars_required').$type<string[]>().notNull().default([]),
  config: jsonb('config').$type<Record<string, unknown>>().notNull().default({}),
  lastCheckedAt: timestamp('last_checked_at', { withTimezone: true }),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
});

// =============================================================================
// 9. NOTIFICATIONS & ACTIVITY LOGS
// =============================================================================
export const notifications = pgTable(
  'notifications',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    kind: text('kind').notNull().default('info'), // info | lead | task | invoice | webhook | security
    title: text('title').notNull(),
    body: text('body').default(''),
    entityType: text('entity_type').default(''),
    entityId: text('entity_id').default(''),
    isRead: boolean('is_read').notNull().default(false),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('notifications_unread_idx').on(t.isRead, t.createdAt)]
);

export const activityLogs = pgTable(
  'activity_logs',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    actor: text('actor').notNull().default('admin'),
    action: text('action').notNull(),
    module: text('module').notNull().default('system'),
    targetType: text('target_type').default(''),
    targetId: text('target_id').default(''),
    detail: text('detail').default(''),
    metadata: jsonb('metadata').$type<Record<string, unknown>>().notNull().default({}),
    ipAddress: text('ip_address').default(''),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index('activity_logs_module_idx').on(t.module),
    index('activity_logs_created_idx').on(t.createdAt),
    index('activity_logs_action_idx').on(t.action),
  ]
);

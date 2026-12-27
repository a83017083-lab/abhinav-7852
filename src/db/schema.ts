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
  title: text('title').default('AI Product Builder'),
  department: text('department').default(''),
  phone: text('phone').default(''),
  isActive: boolean('is_active').notNull().default(true),
  tokenVersion: integer('token_version').notNull().default(1),
  permissions: jsonb('permissions').$type<string[]>().notNull().default([]),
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
    role: text('role').notNull().default('owner'),
    tokenVersion: integer('token_version').notNull().default(1),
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
    companyId: uuid('company_id').references(() => companies.id, { onDelete: 'set null' }),
    assignedToId: uuid('assigned_to_id'),
    assignedToName: text('assigned_to_name').default(''),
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
    companyId: uuid('company_id').references(() => companies.id, { onDelete: 'set null' }),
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
    companyId: uuid('company_id').references(() => companies.id, { onDelete: 'set null' }),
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
    companyId: uuid('company_id').references(() => companies.id, { onDelete: 'set null' }),
    serviceType: text('service_type').default(''),
    currency: text('currency').notNull().default('INR'),
    estimatedValue: numeric('estimated_value', { precision: 12, scale: 2 }).notNull().default('0'),
    stage: text('stage').notNull().default('discovery'), // discovery | qualified | proposal | negotiation | won | lost
    probability: integer('probability').notNull().default(40),
    expectedCloseDate: timestamp('expected_close_date', { withTimezone: true }),
    nextAction: text('next_action').default(''),
    assignedToId: uuid('assigned_to_id'),
    assignedToName: text('assigned_to_name').default(''),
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
    assignedTeamMemberIds: jsonb('assigned_team_member_ids').$type<string[]>().notNull().default([]),
    leadOwnerName: text('lead_owner_name').default(''),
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
    assignedToId: uuid('assigned_to_id'),
    assignedToName: text('assigned_to_name').default(''),
    comments: jsonb('comments')
      .$type<Array<{ id: string; author: string; body: string; createdAt: string }>>()
      .notNull()
      .default([]),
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
// 8. API KEYS & INTEGRATION SETTINGS (Automation & webhook tables removed)
// =============================================================================
export const apiKeys = pgTable(
  'api_keys',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    name: text('name').notNull(),
    keyPrefix: text('key_prefix').notNull(),
    keyHash: text('key_hash').notNull().unique(),
    scopes: jsonb('scopes').$type<string[]>().notNull().default(['read']),
    lastUsedAt: timestamp('last_used_at', { withTimezone: true }),
    expiresAt: timestamp('expires_at', { withTimezone: true }),
    revokedAt: timestamp('revoked_at', { withTimezone: true }),
    createdBy: text('created_by').default('admin'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('api_keys_hash_idx').on(t.keyHash)]
);

export const integrationSettings = pgTable('integration_settings', {
  key: text('key').primaryKey(),
  label: text('label').notNull(),
  category: text('category').notNull().default('system'),
  isConfigured: boolean('is_configured').notNull().default(false),
  status: text('status').notNull().default('pending_config'),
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

// =============================================================================
// 10. TEAM MANAGEMENT, RETAINERS, EXPENSES, CAMPAIGNS & CLIENT REQUESTS
// =============================================================================
export const teamMembers = pgTable(
  'team_members',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    adminUserId: uuid('admin_user_id').references(() => adminUsers.id, { onDelete: 'set null' }),
    fullName: text('full_name').notNull(),
    email: text('email').notNull(),
    phone: text('phone').default(''),
    role: text('role').notNull().default('team_member'), // owner | account_manager | team_member | finance
    jobTitle: text('job_title').default(''),
    department: text('department').default('Delivery'),
    status: text('status').notNull().default('active'), // active | inactive | on_leave
    capacityHoursPerWeek: integer('capacity_hours_per_week').notNull().default(40),
    skills: jsonb('skills').$type<string[]>().notNull().default([]),
    notes: text('notes').default(''),
    deletedAt: timestamp('deleted_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('team_members_role_idx').on(t.role), index('team_members_email_idx').on(t.email)]
);

export const retainers = pgTable(
  'retainers',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    clientId: uuid('client_id').references(() => clients.id, { onDelete: 'set null' }),
    title: text('title').notNull(),
    monthlyAmount: numeric('monthly_amount', { precision: 12, scale: 2 }).notNull().default('0'),
    currency: text('currency').notNull().default('INR'),
    billingCycle: text('billing_cycle').notNull().default('monthly'), // monthly | quarterly | annual
    status: text('status').notNull().default('active'), // active | renewing | paused | cancelled
    startDate: timestamp('start_date', { withTimezone: true }),
    renewalDate: timestamp('renewal_date', { withTimezone: true }),
    includedHours: integer('included_hours').notNull().default(20),
    usedHours: integer('used_hours').notNull().default(0),
    notes: text('notes').default(''),
    deletedAt: timestamp('deleted_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('retainers_status_idx').on(t.status), index('retainers_client_idx').on(t.clientId)]
);

export const expenses = pgTable(
  'expenses',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    title: text('title').notNull(),
    category: text('category').notNull().default('Operations'),
    vendor: text('vendor').default(''),
    amount: numeric('amount', { precision: 12, scale: 2 }).notNull().default('0'),
    currency: text('currency').notNull().default('INR'),
    incurredAt: timestamp('incurred_at', { withTimezone: true }).defaultNow().notNull(),
    status: text('status').notNull().default('recorded'), // recorded | approved | reimbursed
    notes: text('notes').default(''),
    deletedAt: timestamp('deleted_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('expenses_category_idx').on(t.category), index('expenses_incurred_idx').on(t.incurredAt)]
);

export const campaigns = pgTable(
  'campaigns',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    clientId: uuid('client_id').references(() => clients.id, { onDelete: 'set null' }),
    name: text('name').notNull(),
    channel: text('channel').notNull().default('Organic'),
    status: text('status').notNull().default('active'), // planning | active | paused | completed
    budget: numeric('budget', { precision: 12, scale: 2 }).notNull().default('0'),
    spend: numeric('spend', { precision: 12, scale: 2 }).notNull().default('0'),
    currency: text('currency').notNull().default('INR'),
    leadsGenerated: integer('leads_generated').notNull().default(0),
    conversions: integer('conversions').notNull().default(0),
    revenueAttributed: numeric('revenue_attributed', { precision: 12, scale: 2 }).notNull().default('0'),
    startDate: timestamp('start_date', { withTimezone: true }),
    endDate: timestamp('end_date', { withTimezone: true }),
    notes: text('notes').default(''),
    deletedAt: timestamp('deleted_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('campaigns_status_idx').on(t.status), index('campaigns_client_idx').on(t.clientId)]
);

export const clientRequests = pgTable(
  'client_requests',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    ticketCode: text('ticket_code').notNull().unique(),
    clientId: uuid('client_id').references(() => clients.id, { onDelete: 'set null' }),
    projectId: uuid('project_id').references(() => projects.id, { onDelete: 'set null' }),
    title: text('title').notNull(),
    description: text('description').default(''),
    category: text('category').notNull().default('General'),
    status: text('status').notNull().default('open'), // open | in_progress | waiting_client | resolved | closed
    priority: text('priority').notNull().default('medium'), // low | medium | high | urgent
    assignedToId: uuid('assigned_to_id').references(() => teamMembers.id, { onDelete: 'set null' }),
    assignedToName: text('assigned_to_name').default(''),
    dueDate: timestamp('due_date', { withTimezone: true }),
    comments: jsonb('comments')
      .$type<Array<{ id: string; author: string; role: string; body: string; createdAt: string }>>()
      .notNull()
      .default([]),
    deletedAt: timestamp('deleted_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index('client_requests_status_idx').on(t.status),
    index('client_requests_client_idx').on(t.clientId),
    index('client_requests_priority_idx').on(t.priority),
  ]
);

// =============================================================================
// 11. CENTRAL AI OPERATING SYSTEM (Identity, Memory, Approvals, Audit)
// =============================================================================
export const aiOsConfig = pgTable('ai_os_config', {
  id: text('id').primaryKey(), // 'primary'
  assistantName: text('assistant_name').notNull().default('Vectora AI OS'),
  roleDescription: text('role_description')
    .notNull()
    .default('Central CRM Operating Assistant for verified business insights, summaries, and approval-gated action drafts.'),
  organisationName: text('organisation_name').notNull().default('VECTORA AI'),
  applicationName: text('application_name').notNull().default('ABHINAV KUMAR — Private CRM & Admin Panel'),
  ownerName: text('owner_name').notNull().default('Abhinav Kumar'),
  founderName: text('founder_name').notNull().default('Utkarsh'),
  coFounderName: text('co_founder_name').notNull().default('Abhinav'),
  businessFocus: text('business_focus')
    .notNull()
    .default('AI systems, software development, AI agents, websites, business solutions and related digital services.'),
  locationText: text('location_text').notNull().default(''),
  systemInstructions: text('system_instructions')
    .notNull()
    .default('Answer using only verified CRM database records and approved organisational knowledge. Never invent records, revenue figures, or completed actions. Always require explicit approval before any data mutation.'),
  defaultModel: text('default_model').notNull().default('gemini-helium'),
  responseStyle: text('response_style').notNull().default('balanced'), // concise | balanced | detailed
  strictGrounding: boolean('strict_grounding').notNull().default(true),
  memoryEnabled: boolean('memory_enabled').notNull().default(true),
  updatedBy: text('updated_by').default('system'),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
});

export const aiConversations = pgTable(
  'ai_conversations',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    ownerUsername: text('owner_username').notNull(),
    ownerRole: text('owner_role').notNull().default('owner'),
    title: text('title').notNull().default('New conversation'),
    contextModule: text('context_module').notNull().default('overview'),
    contextEntityType: text('context_entity_type').default(''),
    contextEntityId: text('context_entity_id').default(''),
    isArchived: boolean('is_archived').notNull().default(false),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('ai_conversations_user_idx').on(t.ownerUsername, t.updatedAt)]
);

export const aiMessages = pgTable(
  'ai_messages',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    conversationId: uuid('conversation_id')
      .notNull()
      .references(() => aiConversations.id, { onDelete: 'cascade' }),
    role: text('role').notNull().default('user'), // user | assistant | system
    content: text('content').notNull(),
    sources: jsonb('sources')
      .$type<Array<{ module: string; label: string; count: number }>>()
      .notNull()
      .default([]),
    confidence: text('confidence').notNull().default('verified'), // verified | partial | unverified
    contextModule: text('context_module').default('overview'),
    modelUsed: text('model_used').default(''),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('ai_messages_conv_idx').on(t.conversationId, t.createdAt)]
);

export const aiMemoryItems = pgTable(
  'ai_memory_items',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    category: text('category').notNull().default('business_knowledge'), // organisation | business_knowledge | documentation | user_preference | approved_instruction
    title: text('title').notNull(),
    content: text('content').notNull(),
    isVerifiedFact: boolean('is_verified_fact').notNull().default(true),
    scope: text('scope').notNull().default('global'), // global | owner_only | user
    ownerUsername: text('owner_username').default(''),
    version: integer('version').notNull().default(1),
    updatedBy: text('updated_by').default('owner'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('ai_memory_cat_idx').on(t.category), index('ai_memory_scope_idx').on(t.scope)]
);

export const aiActionProposals = pgTable(
  'ai_action_proposals',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    conversationId: uuid('conversation_id').references(() => aiConversations.id, { onDelete: 'set null' }),
    requestedBy: text('requested_by').notNull(),
    requestedRole: text('requested_role').notNull().default('owner'),
    actionType: text('action_type').notNull(), // create_lead | create_client | create_task | create_invoice_draft | update_deal_stage | create_client_request | draft_communication | create_note
    title: text('title').notNull(),
    summary: text('summary').default(''),
    affectedEntity: text('affected_entity').default(''),
    payload: jsonb('payload').$type<Record<string, unknown>>().notNull().default({}),
    status: text('status').notNull().default('pending_approval'), // pending_approval | approved | rejected
    decisionBy: text('decision_by').default(''),
    decisionNote: text('decision_note').default(''),
    decidedAt: timestamp('decided_at', { withTimezone: true }),
    executionResult: jsonb('execution_result').$type<Record<string, unknown>>().notNull().default({}),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index('ai_proposals_status_idx').on(t.status, t.createdAt),
    index('ai_proposals_user_idx').on(t.requestedBy),
  ]
);

export const aiAuditLogs = pgTable(
  'ai_audit_logs',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    actor: text('actor').notNull(),
    actorRole: text('actor_role').notNull().default('owner'),
    action: text('action').notNull(), // query | proposal_created | proposal_approved | proposal_rejected | config_updated | memory_updated
    contextModule: text('context_module').default('overview'),
    promptSummary: text('prompt_summary').default(''),
    sourcesUsed: jsonb('sources_used').$type<string[]>().notNull().default([]),
    groundedStatus: text('grounded_status').default('verified'), // verified | partial | unverified | error
    modelUsed: text('model_used').default(''),
    latencyMs: integer('latency_ms').default(0),
    errorMessage: text('error_message').default(''),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('ai_audit_actor_idx').on(t.actor), index('ai_audit_created_idx').on(t.createdAt)]
);

// =============================================================================
// 12. INTEGRATIONS HUB & CONNECTED ACCOUNTS (Multi-Account + Encrypted Vault)
// =============================================================================
export const integrations = pgTable(
  'integrations',
  {
    id: text('id').primaryKey(), // e.g. 'gmail', 'google_drive', 'notion', 'github'
    name: text('name').notNull(),
    slug: text('slug').notNull().unique(),
    category: text('category').notNull(), // google_workspace | communication | notes_productivity | developer_tools | meetings_scheduling | business_payments | ai_providers | cloud_storage
    description: text('description').default(''),
    authType: text('auth_type').notNull().default('oauth2'), // oauth2 | api_key | bot_token | webhook | server_env
    capabilities: jsonb('capabilities').$type<string[]>().notNull().default([]),
    defaultScopes: jsonb('default_scopes').$type<string[]>().notNull().default([]),
    docsUrl: text('docs_url').default(''),
    supportsMultiAccount: boolean('supports_multi_account').notNull().default(true),
    isOfficiallySupported: boolean('is_officially_supported').notNull().default(true),
    availabilityNote: text('availability_note').default(''),
    status: text('status').notNull().default('not_connected'), // available | connected | not_connected | permission_required | connection_error | temporarily_unavailable
    isEnabled: boolean('is_enabled').notNull().default(true),
    config: jsonb('config').$type<Record<string, unknown>>().notNull().default({}),
    lastTestedAt: timestamp('last_tested_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('integrations_category_idx').on(t.category), index('integrations_status_idx').on(t.status)]
);

export const connectedAccounts = pgTable(
  'connected_accounts',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    integrationId: text('integration_id')
      .notNull()
      .references(() => integrations.id, { onDelete: 'cascade' }),
    accountName: text('account_name').notNull(),
    accountEmail: text('account_email').default(''),
    externalAccountId: text('external_account_id').default(''),
    status: text('status').notNull().default('not_connected'), // connected | not_connected | permission_required | connection_error | revoked
    grantedScopes: jsonb('granted_scopes').$type<string[]>().notNull().default([]),
    tokenExpiresAt: timestamp('token_expires_at', { withTimezone: true }),
    syncEnabled: boolean('sync_enabled').notNull().default(false),
    syncIntervalMinutes: integer('sync_interval_minutes').notNull().default(30),
    syncSettings: jsonb('sync_settings').$type<Record<string, unknown>>().notNull().default({}),
    lastSyncAt: timestamp('last_sync_at', { withTimezone: true }),
    lastActivityAt: timestamp('last_activity_at', { withTimezone: true }),
    lastError: text('last_error').default(''),
    connectedBy: text('connected_by').default('owner'),
    connectedAt: timestamp('connected_at', { withTimezone: true }),
    revokedAt: timestamp('revoked_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index('connected_accounts_integration_idx').on(t.integrationId),
    index('connected_accounts_status_idx').on(t.status),
  ]
);

export const integrationCredentials = pgTable(
  'integration_credentials',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    connectedAccountId: uuid('connected_account_id')
      .notNull()
      .unique()
      .references(() => connectedAccounts.id, { onDelete: 'cascade' }),
    credentialType: text('credential_type').notNull().default('api_key'), // oauth2_tokens | api_key | bot_token | webhook_secret
    ciphertext: text('ciphertext').notNull(),
    iv: text('iv').notNull(),
    authTag: text('auth_tag').notNull(),
    keyVersion: integer('key_version').notNull().default(1),
    maskedPreview: text('masked_preview').default(''),
    rotatedAt: timestamp('rotated_at', { withTimezone: true }).defaultNow().notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('integration_credentials_account_idx').on(t.connectedAccountId)]
);

export const integrationPermissions = pgTable(
  'integration_permissions',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    connectedAccountId: uuid('connected_account_id')
      .notNull()
      .references(() => connectedAccounts.id, { onDelete: 'cascade' }),
    capability: text('capability').notNull(),
    isAllowed: boolean('is_allowed').notNull().default(true),
    requiresApproval: boolean('requires_approval').notNull().default(false),
    allowedRoles: jsonb('allowed_roles').$type<string[]>().notNull().default(['owner']),
    updatedBy: text('updated_by').default('owner'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [uniqueIndex('integration_permissions_acct_cap_idx').on(t.connectedAccountId, t.capability)]
);

export const integrationSyncLogs = pgTable(
  'integration_sync_logs',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    connectedAccountId: uuid('connected_account_id')
      .notNull()
      .references(() => connectedAccounts.id, { onDelete: 'cascade' }),
    integrationId: text('integration_id').notNull(),
    status: text('status').notNull().default('success'), // success | failed | partial
    recordsProcessed: integer('records_processed').notNull().default(0),
    durationMs: integer('duration_ms').notNull().default(0),
    summary: text('summary').default(''),
    errorMessage: text('error_message').default(''),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('integration_sync_logs_acct_idx').on(t.connectedAccountId, t.createdAt)]
);

export const integrationActivityLogs = pgTable(
  'integration_activity_logs',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    integrationId: text('integration_id').notNull(),
    connectedAccountId: uuid('connected_account_id'),
    actor: text('actor').notNull().default('owner'),
    action: text('action').notNull(),
    status: text('status').notNull().default('info'), // info | success | warning | error
    detail: text('detail').default(''),
    metadata: jsonb('metadata').$type<Record<string, unknown>>().notNull().default({}),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index('integration_activity_integration_idx').on(t.integrationId, t.createdAt),
    index('integration_activity_created_idx').on(t.createdAt),
  ]
);

export const integrationWebhookSubscriptions = pgTable(
  'integration_webhook_subscriptions',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    integrationId: text('integration_id')
      .notNull()
      .references(() => integrations.id, { onDelete: 'cascade' }),
    connectedAccountId: uuid('connected_account_id').references(() => connectedAccounts.id, { onDelete: 'set null' }),
    direction: text('direction').notNull().default('incoming'), // incoming | outgoing
    name: text('name').notNull(),
    endpointUrl: text('endpoint_url').default(''),
    webhookToken: text('webhook_token').notNull().unique(),
    httpMethod: text('http_method').notNull().default('POST'),
    events: jsonb('events').$type<string[]>().notNull().default([]),
    headers: jsonb('headers').$type<Record<string, string>>().notNull().default({}),
    payloadMapping: jsonb('payload_mapping').$type<Record<string, unknown>>().notNull().default({}),
    timeoutMs: integer('timeout_ms').notNull().default(10000),
    maxRetries: integer('max_retries').notNull().default(3),
    secretCiphertext: text('secret_ciphertext').default(''),
    secretIv: text('secret_iv').default(''),
    secretAuthTag: text('secret_auth_tag').default(''),
    isActive: boolean('is_active').notNull().default(false),
    lastTriggeredAt: timestamp('last_triggered_at', { withTimezone: true }),
    lastStatusCode: integer('last_status_code'),
    lastResponseSummary: text('last_response_summary').default(''),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('integration_webhooks_integration_idx').on(t.integrationId)]
);

// =============================================================================
// 13. NATIVE AUTOMATION ENGINE, MCP SERVER & AI AGENTS
// =============================================================================
export const automationWorkflows = pgTable(
  'automation_workflows',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    slug: text('slug').notNull().unique(),
    name: text('name').notNull(),
    description: text('description').default(''),
    category: text('category').notNull().default('lead_generation'), // lead_generation | client_management | portfolio_content | communication | ai_portfolio
    status: text('status').notNull().default('draft'), // active | inactive | draft
    isTemplate: boolean('is_template').notNull().default(false),
    isAiPowered: boolean('is_ai_powered').notNull().default(false),
    triggerEvent: text('trigger_event').notNull().default('manual'),
    version: integer('version').notNull().default(1),
    tags: jsonb('tags').$type<string[]>().notNull().default([]),
    settings: jsonb('settings').$type<Record<string, unknown>>().notNull().default({}),
    lastRunAt: timestamp('last_run_at', { withTimezone: true }),
    lastRunStatus: text('last_run_status').default(''),
    runCount: integer('run_count').notNull().default(0),
    successCount: integer('success_count').notNull().default(0),
    failureCount: integer('failure_count').notNull().default(0),
    createdBy: text('created_by').default('owner'),
    deletedAt: timestamp('deleted_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index('automation_workflows_category_idx').on(t.category),
    index('automation_workflows_status_idx').on(t.status),
    index('automation_workflows_trigger_idx').on(t.triggerEvent),
  ]
);

export const automationNodes = pgTable(
  'automation_nodes',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    workflowId: uuid('workflow_id')
      .notNull()
      .references(() => automationWorkflows.id, { onDelete: 'cascade' }),
    nodeKey: text('node_key').notNull(),
    nodeType: text('node_type').notNull(),
    category: text('category').notNull(), // triggers | data | ai | database | communication | integrations | control
    label: text('label').notNull(),
    positionX: integer('position_x').notNull().default(100),
    positionY: integer('position_y').notNull().default(100),
    config: jsonb('config').$type<Record<string, unknown>>().notNull().default({}),
    connectedAccountId: uuid('connected_account_id'),
    isDisabled: boolean('is_disabled').notNull().default(false),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex('automation_nodes_wf_key_idx').on(t.workflowId, t.nodeKey),
    index('automation_nodes_wf_idx').on(t.workflowId),
  ]
);

export const automationConnections = pgTable(
  'automation_connections',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    workflowId: uuid('workflow_id')
      .notNull()
      .references(() => automationWorkflows.id, { onDelete: 'cascade' }),
    sourceNodeKey: text('source_node_key').notNull(),
    targetNodeKey: text('target_node_key').notNull(),
    sourceHandle: text('source_handle').notNull().default('default'),
    targetHandle: text('target_handle').notNull().default('default'),
    label: text('label').default(''),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('automation_connections_wf_idx').on(t.workflowId)]
);

export const automationTriggers = pgTable(
  'automation_triggers',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    workflowId: uuid('workflow_id')
      .notNull()
      .references(() => automationWorkflows.id, { onDelete: 'cascade' }),
    triggerType: text('trigger_type').notNull(),
    eventName: text('event_name').notNull(),
    filterConfig: jsonb('filter_config').$type<Record<string, unknown>>().notNull().default({}),
    isActive: boolean('is_active').notNull().default(true),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('automation_triggers_event_idx').on(t.eventName, t.isActive)]
);

export const automationEvents = pgTable(
  'automation_events',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    eventKey: text('event_key').notNull().unique(),
    eventName: text('event_name').notNull(),
    sourceModule: text('source_module').notNull().default('crm'),
    entityType: text('entity_type').default(''),
    entityId: text('entity_id').default(''),
    payload: jsonb('payload').$type<Record<string, unknown>>().notNull().default({}),
    status: text('status').notNull().default('pending'), // pending | dispatched | processed | failed
    errorMessage: text('error_message').default(''),
    processedAt: timestamp('processed_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('automation_events_status_idx').on(t.status, t.createdAt), index('automation_events_name_idx').on(t.eventName)]
);

export const automationExecutions = pgTable(
  'automation_executions',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    workflowId: uuid('workflow_id')
      .notNull()
      .references(() => automationWorkflows.id, { onDelete: 'cascade' }),
    eventId: uuid('event_id'),
    triggerSource: text('trigger_source').notNull().default('event'), // event | manual | test | schedule | webhook | subworkflow
    idempotencyKey: text('idempotency_key').unique(),
    status: text('status').notNull().default('pending'), // pending | running | success | failed | cancelled | dead_letter
    workflowVersion: integer('workflow_version').notNull().default(1),
    inputPayload: jsonb('input_payload').$type<Record<string, unknown>>().notNull().default({}),
    outputSummary: jsonb('output_summary').$type<Record<string, unknown>>().notNull().default({}),
    errorMessage: text('error_message').default(''),
    durationMs: integer('duration_ms').notNull().default(0),
    startedAt: timestamp('started_at', { withTimezone: true }),
    finishedAt: timestamp('finished_at', { withTimezone: true }),
    triggeredBy: text('triggered_by').default('system'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index('automation_executions_wf_idx').on(t.workflowId, t.createdAt),
    index('automation_executions_status_idx').on(t.status, t.createdAt),
  ]
);

export const automationExecutionSteps = pgTable(
  'automation_execution_steps',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    executionId: uuid('execution_id')
      .notNull()
      .references(() => automationExecutions.id, { onDelete: 'cascade' }),
    nodeKey: text('node_key').notNull(),
    nodeLabel: text('node_label').notNull(),
    nodeType: text('node_type').notNull(),
    stepOrder: integer('step_order').notNull().default(0),
    status: text('status').notNull().default('pending'), // pending | running | success | failed | skipped
    inputData: jsonb('input_data').$type<Record<string, unknown>>().notNull().default({}),
    outputData: jsonb('output_data').$type<Record<string, unknown>>().notNull().default({}),
    errorMessage: text('error_message').default(''),
    durationMs: integer('duration_ms').notNull().default(0),
    attempt: integer('attempt').notNull().default(1),
    startedAt: timestamp('started_at', { withTimezone: true }).defaultNow().notNull(),
    finishedAt: timestamp('finished_at', { withTimezone: true }),
  },
  (t) => [index('automation_steps_exec_idx').on(t.executionId, t.stepOrder)]
);

export const automationJobQueue = pgTable(
  'automation_job_queue',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    jobType: text('job_type').notNull().default('run_workflow'), // run_workflow | retry_execution | run_schedule | send_webhook
    workflowId: uuid('workflow_id'),
    eventId: uuid('event_id'),
    executionId: uuid('execution_id'),
    idempotencyKey: text('idempotency_key').unique(),
    payload: jsonb('payload').$type<Record<string, unknown>>().notNull().default({}),
    status: text('status').notNull().default('pending'), // pending | processing | completed | failed | dead_letter | cancelled
    attempts: integer('attempts').notNull().default(0),
    maxAttempts: integer('max_attempts').notNull().default(3),
    availableAt: timestamp('available_at', { withTimezone: true }).defaultNow().notNull(),
    lockedAt: timestamp('locked_at', { withTimezone: true }),
    lockedBy: text('locked_by').default(''),
    lastError: text('last_error').default(''),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('automation_jobs_status_avail_idx').on(t.status, t.availableAt)]
);

export const automationSchedules = pgTable(
  'automation_schedules',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    workflowId: uuid('workflow_id')
      .notNull()
      .references(() => automationWorkflows.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    intervalMinutes: integer('interval_minutes').notNull().default(60),
    cronExpression: text('cron_expression').default(''),
    timezone: text('timezone').notNull().default('Asia/Kolkata'),
    isActive: boolean('is_active').notNull().default(false),
    nextRunAt: timestamp('next_run_at', { withTimezone: true }),
    lastRunAt: timestamp('last_run_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('automation_schedules_due_idx').on(t.isActive, t.nextRunAt)]
);

export const automationCredentials = pgTable('automation_credentials', {
  id: uuid('id').defaultRandom().primaryKey(),
  name: text('name').notNull(),
  provider: text('provider').notNull(),
  ciphertext: text('ciphertext').notNull(),
  iv: text('iv').notNull(),
  authTag: text('auth_tag').notNull(),
  keyVersion: integer('key_version').notNull().default(1),
  maskedPreview: text('masked_preview').default(''),
  createdBy: text('created_by').default('owner'),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
});

export const mcpServers = pgTable('mcp_servers', {
  id: text('id').primaryKey(), // 'primary'
  name: text('name').notNull().default('Vectora CRM MCP Server'),
  version: text('version').notNull().default('1.0.0'),
  protocolVersion: text('protocol_version').notNull().default('2025-03-26'),
  endpointPath: text('endpoint_path').notNull().default('/api/v1/mcp/rpc'),
  authMethod: text('auth_method').notNull().default('bearer_token'),
  isEnabled: boolean('is_enabled').notNull().default(true),
  rateLimitPerMinute: integer('rate_limit_per_minute').notNull().default(60),
  requireApprovalForWrites: boolean('require_approval_for_writes').notNull().default(true),
  updatedBy: text('updated_by').default('owner'),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
});

export const mcpClients = pgTable(
  'mcp_clients',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    name: text('name').notNull(),
    description: text('description').default(''),
    tokenPrefix: text('token_prefix').notNull(),
    tokenHash: text('token_hash').notNull().unique(),
    status: text('status').notNull().default('pending'), // pending | approved | revoked
    allowedTools: jsonb('allowed_tools').$type<string[]>().notNull().default([]),
    allowedResources: jsonb('allowed_resources').$type<string[]>().notNull().default(['crm://schema', 'crm://services']),
    allowedAccountIds: jsonb('allowed_account_ids').$type<string[]>().notNull().default([]),
    rateLimitPerMinute: integer('rate_limit_per_minute').notNull().default(60),
    expiresAt: timestamp('expires_at', { withTimezone: true }),
    lastUsedAt: timestamp('last_used_at', { withTimezone: true }),
    approvedAt: timestamp('approved_at', { withTimezone: true }),
    revokedAt: timestamp('revoked_at', { withTimezone: true }),
    createdBy: text('created_by').default('owner'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('mcp_clients_hash_idx').on(t.tokenHash), index('mcp_clients_status_idx').on(t.status)]
);

export const mcpTools = pgTable(
  'mcp_tools',
  {
    name: text('name').primaryKey(),
    displayName: text('display_name').notNull(),
    category: text('category').notNull(), // leads | clients | tasks | projects | automations | integrations
    integrationId: text('integration_id'),
    description: text('description').notNull(),
    inputSchema: jsonb('input_schema').$type<Record<string, unknown>>().notNull().default({}),
    isWriteAction: boolean('is_write_action').notNull().default(false),
    requiresApproval: boolean('requires_approval').notNull().default(false),
    isEnabled: boolean('is_enabled').notNull().default(true),
    callCount: integer('call_count').notNull().default(0),
    lastCalledAt: timestamp('last_called_at', { withTimezone: true }),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('mcp_tools_category_idx').on(t.category)]
);

export const mcpExecutionLogs = pgTable(
  'mcp_execution_logs',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    clientId: uuid('client_id'),
    clientName: text('client_name').default('unknown'),
    method: text('method').notNull(),
    toolName: text('tool_name').default(''),
    status: text('status').notNull().default('success'), // success | denied | pending_approval | error
    inputSummary: jsonb('input_summary').$type<Record<string, unknown>>().notNull().default({}),
    outputSummary: text('output_summary').default(''),
    errorMessage: text('error_message').default(''),
    durationMs: integer('duration_ms').notNull().default(0),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('mcp_logs_created_idx').on(t.createdAt), index('mcp_logs_tool_idx').on(t.toolName)]
);

export const aiAgents = pgTable(
  'ai_agents',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    slug: text('slug').notNull().unique(),
    name: text('name').notNull(),
    description: text('description').default(''),
    purpose: text('purpose').default(''),
    model: text('model').notNull().default('gemini-helium'),
    systemInstructions: text('system_instructions').notNull().default(''),
    mcpClientId: uuid('mcp_client_id'),
    memoryEnabled: boolean('memory_enabled').notNull().default(true),
    knowledgeSources: jsonb('knowledge_sources').$type<string[]>().notNull().default(['knowledge_base', 'crm_snapshot']),
    requireApprovalHighImpact: boolean('require_approval_high_impact').notNull().default(true),
    isEnabled: boolean('is_enabled').notNull().default(true),
    runCount: integer('run_count').notNull().default(0),
    lastRunAt: timestamp('last_run_at', { withTimezone: true }),
    lastError: text('last_error').default(''),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('ai_agents_enabled_idx').on(t.isEnabled)]
);

export const aiAgentToolPermissions = pgTable(
  'ai_agent_tool_permissions',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    agentId: uuid('agent_id')
      .notNull()
      .references(() => aiAgents.id, { onDelete: 'cascade' }),
    toolName: text('tool_name').notNull(),
    isAllowed: boolean('is_allowed').notNull().default(true),
    requiresApproval: boolean('requires_approval').notNull().default(false),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [uniqueIndex('ai_agent_tool_unique_idx').on(t.agentId, t.toolName)]
);

// =============================================================================
// 14. PROJECT TITAN OS EXTENSIONS
// Companies, Custom Fields, Universal Notes, Follow-ups, Customizable Pipelines,
// Workflow Versioning, External MCP Clients, Persistent Security & Backups
// =============================================================================
export const companies = pgTable(
  'companies',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    companyCode: text('company_code').notNull().unique(),
    name: text('name').notNull(),
    domain: text('domain').default(''),
    website: text('website').default(''),
    industry: text('industry').default(''),
    size: text('size').default(''),
    annualRevenue: numeric('annual_revenue', { precision: 14, scale: 2 }).notNull().default('0'),
    currency: text('currency').notNull().default('INR'),
    phone: text('phone').default(''),
    email: text('email').default(''),
    address: text('address').default(''),
    status: text('status').notNull().default('prospect'),
    tags: jsonb('tags').$type<string[]>().notNull().default([]),
    notes: text('notes').default(''),
    ownerName: text('owner_name').default(''),
    deletedAt: timestamp('deleted_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index('companies_name_idx').on(t.name),
    index('companies_status_idx').on(t.status),
    index('companies_industry_idx').on(t.industry),
  ]
);

export const crmCustomFieldDefinitions = pgTable(
  'crm_custom_field_definitions',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    entityType: text('entity_type').notNull(),
    fieldKey: text('field_key').notNull(),
    label: text('label').notNull(),
    fieldType: text('field_type').notNull().default('text'),
    options: jsonb('options').$type<string[]>().notNull().default([]),
    required: boolean('required').notNull().default(false),
    isActive: boolean('is_active').notNull().default(true),
    displayOrder: integer('display_order').notNull().default(0),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [uniqueIndex('crm_cf_def_entity_key_idx').on(t.entityType, t.fieldKey)]
);

export const crmCustomFieldValues = pgTable(
  'crm_custom_field_values',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    definitionId: uuid('definition_id')
      .notNull()
      .references(() => crmCustomFieldDefinitions.id, { onDelete: 'cascade' }),
    entityType: text('entity_type').notNull(),
    entityId: uuid('entity_id').notNull(),
    value: jsonb('value').$type<unknown>(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex('crm_cf_val_unique_idx').on(t.definitionId, t.entityId),
    index('crm_cf_val_entity_idx').on(t.entityType, t.entityId),
  ]
);

export const crmNotes = pgTable(
  'crm_notes',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    entityType: text('entity_type').notNull(),
    entityId: uuid('entity_id').notNull(),
    author: text('author').notNull().default('admin'),
    kind: text('kind').notNull().default('note'),
    body: text('body').notNull(),
    pinned: boolean('pinned').notNull().default(false),
    deletedAt: timestamp('deleted_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('crm_notes_entity_idx').on(t.entityType, t.entityId, t.createdAt)]
);

export const crmFollowUps = pgTable(
  'crm_follow_ups',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    entityType: text('entity_type').notNull(),
    entityId: uuid('entity_id'),
    title: text('title').notNull(),
    notes: text('notes').default(''),
    dueAt: timestamp('due_at', { withTimezone: true }).notNull(),
    remindAt: timestamp('remind_at', { withTimezone: true }),
    priority: text('priority').notNull().default('medium'),
    status: text('status').notNull().default('pending'),
    assignedToId: uuid('assigned_to_id'),
    assignedToName: text('assigned_to_name').default(''),
    completedAt: timestamp('completed_at', { withTimezone: true }),
    deletedAt: timestamp('deleted_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index('crm_follow_ups_status_due_idx').on(t.status, t.dueAt),
    index('crm_follow_ups_entity_idx').on(t.entityType, t.entityId),
  ]
);

export const crmPipelines = pgTable('crm_pipelines', {
  id: uuid('id').defaultRandom().primaryKey(),
  slug: text('slug').notNull().unique(),
  name: text('name').notNull(),
  entityType: text('entity_type').notNull().default('deal'),
  isDefault: boolean('is_default').notNull().default(false),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
});

export const crmPipelineStages = pgTable(
  'crm_pipeline_stages',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    pipelineId: uuid('pipeline_id')
      .notNull()
      .references(() => crmPipelines.id, { onDelete: 'cascade' }),
    stageKey: text('stage_key').notNull(),
    label: text('label').notNull(),
    color: text('color').notNull().default('#3b82f6'),
    probability: integer('probability').notNull().default(25),
    displayOrder: integer('display_order').notNull().default(0),
    isWon: boolean('is_won').notNull().default(false),
    isLost: boolean('is_lost').notNull().default(false),
  },
  (t) => [uniqueIndex('crm_pipeline_stages_unique_idx').on(t.pipelineId, t.stageKey)]
);

export const automationWorkflowVersions = pgTable(
  'automation_workflow_versions',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    workflowId: uuid('workflow_id')
      .notNull()
      .references(() => automationWorkflows.id, { onDelete: 'cascade' }),
    version: integer('version').notNull(),
    snapshot: jsonb('snapshot').$type<Record<string, unknown>>().notNull(),
    changeSummary: text('change_summary').default(''),
    createdBy: text('created_by').default('owner'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [uniqueIndex('automation_wf_versions_unique_idx').on(t.workflowId, t.version)]
);

export const externalMcpServers = pgTable(
  'external_mcp_servers',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    name: text('name').notNull(),
    endpointUrl: text('endpoint_url').notNull(),
    transport: text('transport').notNull().default('streamable_http'),
    authType: text('auth_type').notNull().default('none'),
    secretCiphertext: text('secret_ciphertext').default(''),
    secretIv: text('secret_iv').default(''),
    secretAuthTag: text('secret_auth_tag').default(''),
    maskedPreview: text('masked_preview').default(''),
    status: text('status').notNull().default('not_connected'),
    cachedTools: jsonb('cached_tools').$type<Array<Record<string, unknown>>>().notNull().default([]),
    isEnabled: boolean('is_enabled').notNull().default(true),
    lastPingAt: timestamp('last_ping_at', { withTimezone: true }),
    lastError: text('last_error').default(''),
    createdBy: text('created_by').default('owner'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('external_mcp_servers_status_idx').on(t.status)]
);

export const oauthPendingStates = pgTable(
  'oauth_pending_states',
  {
    stateHash: text('state_hash').primaryKey(),
    nonceHash: text('nonce_hash').notNull(),
    provider: text('provider').notNull(),
    accountName: text('account_name').default(''),
    initiatedBy: text('initiated_by').default(''),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('oauth_pending_states_exp_idx').on(t.expiresAt)]
);

export const authRateLimits = pgTable('auth_rate_limits', {
  key: text('key').primaryKey(),
  attempts: integer('attempts').notNull().default(0),
  windowStart: timestamp('window_start', { withTimezone: true }).defaultNow().notNull(),
  lockedUntil: timestamp('locked_until', { withTimezone: true }),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
});

export const userPreferences = pgTable('user_preferences', {
  username: text('username').primaryKey(),
  preferences: jsonb('preferences').$type<Record<string, unknown>>().notNull().default({}),
  dashboardLayout: jsonb('dashboard_layout').$type<Record<string, unknown>>().notNull().default({}),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
});

export const systemBackups = pgTable(
  'system_backups',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    version: text('version').notNull(),
    backupType: text('backup_type').notNull().default('database_snapshot'),
    fileName: text('file_name').notNull(),
    filePath: text('file_path').notNull(),
    sizeBytes: integer('size_bytes').notNull().default(0),
    sha256: text('sha256').notNull(),
    tablesCount: integer('tables_count').notNull().default(0),
    rowsCount: integer('rows_count').notNull().default(0),
    status: text('status').notNull().default('verified'),
    createdBy: text('created_by').default('owner'),
    verifiedAt: timestamp('verified_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('system_backups_created_idx').on(t.createdAt)]
);

export const schemaMigrations = pgTable('schema_migrations', {
  version: text('version').primaryKey(),
  checksum: text('checksum').notNull(),
  appliedAt: timestamp('applied_at', { withTimezone: true }).defaultNow().notNull(),
});




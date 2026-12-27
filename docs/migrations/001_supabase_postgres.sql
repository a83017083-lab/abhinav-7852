-- =============================================================================
-- ABHINAV KUMAR — PRIVATE ADMIN PANEL, PERSONAL CRM & NATIVE AUTOMATION OS
-- Standalone PostgreSQL Schema (Cloud SQL, Supabase, Neon Compatible)
-- Source of Truth: src/db/schema.ts (Drizzle ORM) | Tables: 63
-- Fully idempotent: safe for fresh databases and existing v1.0.0 upgrades.
-- =============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- Table: admin_users
CREATE TABLE IF NOT EXISTS admin_users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  username TEXT NOT NULL UNIQUE,
  email TEXT,
  display_name TEXT DEFAULT 'Abhinav Kumar' NOT NULL,
  role TEXT DEFAULT 'owner' NOT NULL,
  firebase_uid TEXT UNIQUE,
  password_hash TEXT NOT NULL,
  totp_secret TEXT NOT NULL,
  last_used_totp_step INTEGER,
  recovery_code_hashes JSONB DEFAULT '[]'::jsonb NOT NULL,
  bio TEXT DEFAULT '',
  title TEXT DEFAULT 'AI Product Builder',
  department TEXT DEFAULT '',
  phone TEXT DEFAULT '',
  is_active BOOLEAN DEFAULT true NOT NULL,
  permissions JSONB DEFAULT '[]'::jsonb NOT NULL,
  avatar_url TEXT DEFAULT '',
  created_at TIMESTAMPTZ DEFAULT now() NOT NULL,
  updated_at TIMESTAMPTZ DEFAULT now() NOT NULL
);

-- Table: admin_sessions
CREATE TABLE IF NOT EXISTS admin_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  jti TEXT NOT NULL UNIQUE,
  admin_user_id UUID REFERENCES admin_users(id) ON DELETE CASCADE,
  username TEXT NOT NULL,
  ip_address TEXT DEFAULT '',
  user_agent TEXT DEFAULT '',
  expires_at TIMESTAMPTZ NOT NULL,
  revoked_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT now() NOT NULL
);
CREATE INDEX IF NOT EXISTS admin_sessions_jti_idx ON admin_sessions (jti);
CREATE INDEX IF NOT EXISTS admin_sessions_expires_idx ON admin_sessions (expires_at);

-- Table: portfolio_settings
CREATE TABLE IF NOT EXISTS portfolio_settings (
  id TEXT PRIMARY KEY,
  draft_content JSONB NOT NULL,
  published_content JSONB,
  draft_version INTEGER DEFAULT 1 NOT NULL,
  published_version INTEGER DEFAULT 1 NOT NULL,
  last_published_at TIMESTAMPTZ,
  updated_by TEXT DEFAULT 'system',
  created_at TIMESTAMPTZ DEFAULT now() NOT NULL,
  updated_at TIMESTAMPTZ DEFAULT now() NOT NULL
);

-- Table: skills
CREATE TABLE IF NOT EXISTS skills (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  category TEXT NOT NULL,
  proficiency_label TEXT DEFAULT 'Proficient' NOT NULL,
  context TEXT DEFAULT '',
  display_order INTEGER DEFAULT 0 NOT NULL,
  is_published BOOLEAN DEFAULT true NOT NULL,
  created_at TIMESTAMPTZ DEFAULT now() NOT NULL,
  updated_at TIMESTAMPTZ DEFAULT now() NOT NULL
);
CREATE INDEX IF NOT EXISTS skills_category_idx ON skills (category);
CREATE INDEX IF NOT EXISTS skills_order_idx ON skills (display_order);

-- Table: services
CREATE TABLE IF NOT EXISTS services (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  slug TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL,
  category TEXT DEFAULT 'AI Automations' NOT NULL,
  tagline TEXT DEFAULT '',
  description TEXT DEFAULT '',
  icon TEXT DEFAULT 'Workflow',
  image_url TEXT DEFAULT '',
  features JSONB DEFAULT '[]'::jsonb NOT NULL,
  price_range TEXT DEFAULT '',
  turnaround TEXT DEFAULT '',
  seo_title TEXT DEFAULT '',
  seo_description TEXT DEFAULT '',
  is_published BOOLEAN DEFAULT true NOT NULL,
  display_order INTEGER DEFAULT 0 NOT NULL,
  deleted_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT now() NOT NULL,
  updated_at TIMESTAMPTZ DEFAULT now() NOT NULL
);
CREATE INDEX IF NOT EXISTS services_published_order_idx ON services (is_published, display_order);

-- Table: experiences
CREATE TABLE IF NOT EXISTS experiences (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  role TEXT NOT NULL,
  company TEXT NOT NULL,
  date_range TEXT NOT NULL,
  summary TEXT DEFAULT '',
  highlights JSONB DEFAULT '[]'::jsonb NOT NULL,
  display_order INTEGER DEFAULT 0 NOT NULL,
  is_published BOOLEAN DEFAULT true NOT NULL,
  created_at TIMESTAMPTZ DEFAULT now() NOT NULL,
  updated_at TIMESTAMPTZ DEFAULT now() NOT NULL
);

-- Table: testimonials
CREATE TABLE IF NOT EXISTS testimonials (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  role TEXT DEFAULT '',
  company TEXT DEFAULT '',
  quote TEXT NOT NULL,
  rating INTEGER DEFAULT 5,
  is_published BOOLEAN DEFAULT false NOT NULL,
  display_order INTEGER DEFAULT 0 NOT NULL,
  created_at TIMESTAMPTZ DEFAULT now() NOT NULL,
  updated_at TIMESTAMPTZ DEFAULT now() NOT NULL
);

-- Table: leads
CREATE TABLE IF NOT EXISTS leads (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  lead_code TEXT NOT NULL UNIQUE,
  full_name TEXT NOT NULL,
  email TEXT NOT NULL,
  phone TEXT DEFAULT '',
  company_name TEXT DEFAULT '',
  website TEXT DEFAULT '',
  industry TEXT DEFAULT '',
  required_service TEXT DEFAULT '',
  budget_range TEXT DEFAULT '',
  project_description TEXT DEFAULT '',
  source TEXT DEFAULT 'portfolio_contact' NOT NULL,
  priority TEXT DEFAULT 'medium' NOT NULL,
  status TEXT DEFAULT 'new' NOT NULL,
  tags JSONB DEFAULT '[]'::jsonb NOT NULL,
  notes TEXT DEFAULT '',
  ai_qualification JSONB,
  converted_client_id UUID,
  merged_into_lead_id UUID,
  assigned_to_id UUID,
  assigned_to_name TEXT DEFAULT '',
  last_contacted_at TIMESTAMPTZ,
  next_follow_up_at TIMESTAMPTZ,
  deleted_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT now() NOT NULL,
  updated_at TIMESTAMPTZ DEFAULT now() NOT NULL
);
CREATE INDEX IF NOT EXISTS leads_status_idx ON leads (status);
CREATE INDEX IF NOT EXISTS leads_email_idx ON leads (email);
CREATE INDEX IF NOT EXISTS leads_priority_idx ON leads (priority);
CREATE INDEX IF NOT EXISTS leads_created_idx ON leads (created_at);
CREATE INDEX IF NOT EXISTS leads_followup_idx ON leads (next_follow_up_at);

-- Table: lead_notes
CREATE TABLE IF NOT EXISTS lead_notes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  lead_id UUID NOT NULL REFERENCES leads(id) ON DELETE CASCADE,
  author TEXT DEFAULT 'Abhinav' NOT NULL,
  kind TEXT DEFAULT 'note' NOT NULL,
  body TEXT NOT NULL,
  created_at TIMESTAMPTZ DEFAULT now() NOT NULL
);
CREATE INDEX IF NOT EXISTS lead_notes_lead_idx ON lead_notes (lead_id);

-- Table: clients
CREATE TABLE IF NOT EXISTS clients (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  client_code TEXT NOT NULL UNIQUE,
  source_lead_id UUID REFERENCES leads(id) ON DELETE SET NULL,
  full_name TEXT NOT NULL,
  company_name TEXT DEFAULT '',
  email TEXT NOT NULL,
  phone TEXT DEFAULT '',
  website TEXT DEFAULT '',
  industry TEXT DEFAULT '',
  address TEXT DEFAULT '',
  status TEXT DEFAULT 'active' NOT NULL,
  tags JSONB DEFAULT '[]'::jsonb NOT NULL,
  notes TEXT DEFAULT '',
  next_follow_up_at TIMESTAMPTZ,
  deleted_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT now() NOT NULL,
  updated_at TIMESTAMPTZ DEFAULT now() NOT NULL
);
CREATE INDEX IF NOT EXISTS clients_email_idx ON clients (email);
CREATE INDEX IF NOT EXISTS clients_status_idx ON clients (status);

-- Table: contacts
CREATE TABLE IF NOT EXISTS contacts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  client_id UUID REFERENCES clients(id) ON DELETE SET NULL,
  lead_id UUID REFERENCES leads(id) ON DELETE SET NULL,
  full_name TEXT NOT NULL,
  email TEXT DEFAULT '',
  phone TEXT DEFAULT '',
  company_name TEXT DEFAULT '',
  role_title TEXT DEFAULT '',
  linkedin_url TEXT DEFAULT '',
  tags JSONB DEFAULT '[]'::jsonb NOT NULL,
  notes TEXT DEFAULT '',
  deleted_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT now() NOT NULL,
  updated_at TIMESTAMPTZ DEFAULT now() NOT NULL
);
CREATE INDEX IF NOT EXISTS contacts_client_idx ON contacts (client_id);
CREATE INDEX IF NOT EXISTS contacts_email_idx ON contacts (email);

-- Table: deals
CREATE TABLE IF NOT EXISTS deals (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL,
  client_id UUID REFERENCES clients(id) ON DELETE SET NULL,
  lead_id UUID REFERENCES leads(id) ON DELETE SET NULL,
  service_type TEXT DEFAULT '',
  currency TEXT DEFAULT 'INR' NOT NULL,
  estimated_value NUMERIC(12, 2) DEFAULT '0' NOT NULL,
  stage TEXT DEFAULT 'discovery' NOT NULL,
  probability INTEGER DEFAULT 40 NOT NULL,
  expected_close_date TIMESTAMPTZ,
  next_action TEXT DEFAULT '',
  assigned_to_id UUID,
  assigned_to_name TEXT DEFAULT '',
  notes TEXT DEFAULT '',
  deleted_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT now() NOT NULL,
  updated_at TIMESTAMPTZ DEFAULT now() NOT NULL
);
CREATE INDEX IF NOT EXISTS deals_stage_idx ON deals (stage);
CREATE INDEX IF NOT EXISTS deals_client_idx ON deals (client_id);

-- Table: projects
CREATE TABLE IF NOT EXISTS projects (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  slug TEXT UNIQUE,
  scope TEXT DEFAULT 'client' NOT NULL,
  client_id UUID REFERENCES clients(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  category TEXT DEFAULT 'AI Automation' NOT NULL,
  description TEXT DEFAULT '',
  budget NUMERIC(12, 2) DEFAULT '0' NOT NULL,
  currency TEXT DEFAULT 'INR' NOT NULL,
  start_date TIMESTAMPTZ,
  deadline TIMESTAMPTZ,
  status TEXT DEFAULT 'planning' NOT NULL,
  priority TEXT DEFAULT 'medium' NOT NULL,
  progress_percent INTEGER DEFAULT 0 NOT NULL,
  is_published BOOLEAN DEFAULT false NOT NULL,
  archived BOOLEAN DEFAULT false NOT NULL,
  assigned_team_member_ids JSONB DEFAULT '[]'::jsonb NOT NULL,
  lead_owner_name TEXT DEFAULT '',
  notes TEXT DEFAULT '',
  deleted_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT now() NOT NULL,
  updated_at TIMESTAMPTZ DEFAULT now() NOT NULL
);
CREATE INDEX IF NOT EXISTS projects_status_idx ON projects (status);
CREATE INDEX IF NOT EXISTS projects_client_idx ON projects (client_id);

-- Table: project_milestones
CREATE TABLE IF NOT EXISTS project_milestones (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  description TEXT DEFAULT '',
  due_date TIMESTAMPTZ,
  status TEXT DEFAULT 'pending' NOT NULL,
  display_order INTEGER DEFAULT 0 NOT NULL,
  created_at TIMESTAMPTZ DEFAULT now() NOT NULL,
  updated_at TIMESTAMPTZ DEFAULT now() NOT NULL
);
CREATE INDEX IF NOT EXISTS project_milestones_project_idx ON project_milestones (project_id);

-- Table: project_media
CREATE TABLE IF NOT EXISTS project_media (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  url TEXT NOT NULL,
  caption TEXT DEFAULT '',
  alt TEXT DEFAULT '',
  display_order INTEGER DEFAULT 0 NOT NULL,
  created_at TIMESTAMPTZ DEFAULT now() NOT NULL
);
CREATE INDEX IF NOT EXISTS project_media_project_idx ON project_media (project_id);

-- Table: tasks
CREATE TABLE IF NOT EXISTS tasks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL,
  description TEXT DEFAULT '',
  status TEXT DEFAULT 'todo' NOT NULL,
  priority TEXT DEFAULT 'medium' NOT NULL,
  due_date TIMESTAMPTZ,
  client_id UUID REFERENCES clients(id) ON DELETE SET NULL,
  project_id UUID REFERENCES projects(id) ON DELETE SET NULL,
  lead_id UUID REFERENCES leads(id) ON DELETE SET NULL,
  assigned_to_id UUID,
  assigned_to_name TEXT DEFAULT '',
  comments JSONB DEFAULT '[]'::jsonb NOT NULL,
  completed_at TIMESTAMPTZ,
  deleted_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT now() NOT NULL,
  updated_at TIMESTAMPTZ DEFAULT now() NOT NULL
);
CREATE INDEX IF NOT EXISTS tasks_status_due_idx ON tasks (status, due_date);
CREATE INDEX IF NOT EXISTS tasks_project_idx ON tasks (project_id);
CREATE INDEX IF NOT EXISTS tasks_client_idx ON tasks (client_id);

-- Table: meetings
CREATE TABLE IF NOT EXISTS meetings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL,
  client_id UUID REFERENCES clients(id) ON DELETE SET NULL,
  lead_id UUID REFERENCES leads(id) ON DELETE SET NULL,
  project_id UUID REFERENCES projects(id) ON DELETE SET NULL,
  scheduled_at TIMESTAMPTZ NOT NULL,
  duration_minutes INTEGER DEFAULT 30 NOT NULL,
  meeting_link TEXT DEFAULT '',
  location TEXT DEFAULT 'Online',
  status TEXT DEFAULT 'scheduled' NOT NULL,
  notes TEXT DEFAULT '',
  follow_up_summary TEXT DEFAULT '',
  created_at TIMESTAMPTZ DEFAULT now() NOT NULL,
  updated_at TIMESTAMPTZ DEFAULT now() NOT NULL
);
CREATE INDEX IF NOT EXISTS meetings_scheduled_idx ON meetings (scheduled_at);

-- Table: email_templates
CREATE TABLE IF NOT EXISTS email_templates (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  channel TEXT DEFAULT 'email' NOT NULL,
  category TEXT DEFAULT 'follow_up',
  subject TEXT DEFAULT '',
  body TEXT NOT NULL,
  variables JSONB DEFAULT '[]'::jsonb NOT NULL,
  created_at TIMESTAMPTZ DEFAULT now() NOT NULL,
  updated_at TIMESTAMPTZ DEFAULT now() NOT NULL
);

-- Table: communications
CREATE TABLE IF NOT EXISTS communications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  channel TEXT DEFAULT 'email' NOT NULL,
  direction TEXT DEFAULT 'outbound' NOT NULL,
  status TEXT DEFAULT 'draft' NOT NULL,
  recipient_name TEXT DEFAULT '',
  recipient_address TEXT NOT NULL,
  subject TEXT DEFAULT '',
  body TEXT NOT NULL,
  client_id UUID REFERENCES clients(id) ON DELETE SET NULL,
  lead_id UUID REFERENCES leads(id) ON DELETE SET NULL,
  template_id UUID REFERENCES email_templates(id) ON DELETE SET NULL,
  external_provider TEXT DEFAULT '',
  external_message_id TEXT DEFAULT '',
  error_message TEXT DEFAULT '',
  sent_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT now() NOT NULL,
  updated_at TIMESTAMPTZ DEFAULT now() NOT NULL
);
CREATE INDEX IF NOT EXISTS communications_channel_idx ON communications (channel);
CREATE INDEX IF NOT EXISTS communications_client_idx ON communications (client_id);

-- Table: proposals
CREATE TABLE IF NOT EXISTS proposals (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  proposal_number TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL,
  client_id UUID REFERENCES clients(id) ON DELETE SET NULL,
  lead_id UUID REFERENCES leads(id) ON DELETE SET NULL,
  project_id UUID REFERENCES projects(id) ON DELETE SET NULL,
  status TEXT DEFAULT 'draft' NOT NULL,
  currency TEXT DEFAULT 'INR' NOT NULL,
  total_amount NUMERIC(12, 2) DEFAULT '0' NOT NULL,
  timeline TEXT DEFAULT '',
  scope TEXT DEFAULT '',
  deliverables JSONB DEFAULT '[]'::jsonb NOT NULL,
  terms TEXT DEFAULT '',
  valid_until TIMESTAMPTZ,
  owner_approved_at TIMESTAMPTZ,
  deleted_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT now() NOT NULL,
  updated_at TIMESTAMPTZ DEFAULT now() NOT NULL
);
CREATE INDEX IF NOT EXISTS proposals_status_idx ON proposals (status);
CREATE INDEX IF NOT EXISTS proposals_client_idx ON proposals (client_id);

-- Table: invoices
CREATE TABLE IF NOT EXISTS invoices (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  invoice_number TEXT NOT NULL UNIQUE,
  client_id UUID REFERENCES clients(id) ON DELETE SET NULL,
  project_id UUID REFERENCES projects(id) ON DELETE SET NULL,
  currency TEXT DEFAULT 'INR' NOT NULL,
  subtotal NUMERIC(12, 2) DEFAULT '0' NOT NULL,
  tax_rate NUMERIC(5, 2) DEFAULT '0' NOT NULL,
  tax_amount NUMERIC(12, 2) DEFAULT '0' NOT NULL,
  total NUMERIC(12, 2) DEFAULT '0' NOT NULL,
  payment_status TEXT DEFAULT 'draft' NOT NULL,
  payment_method TEXT DEFAULT '',
  payment_reference TEXT DEFAULT '',
  verified_by_owner BOOLEAN DEFAULT false NOT NULL,
  issue_date TIMESTAMPTZ DEFAULT now() NOT NULL,
  due_date TIMESTAMPTZ,
  paid_at TIMESTAMPTZ,
  notes TEXT DEFAULT '',
  deleted_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT now() NOT NULL,
  updated_at TIMESTAMPTZ DEFAULT now() NOT NULL
);
CREATE INDEX IF NOT EXISTS invoices_status_idx ON invoices (payment_status);
CREATE INDEX IF NOT EXISTS invoices_client_idx ON invoices (client_id);

-- Table: invoice_items
CREATE TABLE IF NOT EXISTS invoice_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  invoice_id UUID NOT NULL REFERENCES invoices(id) ON DELETE CASCADE,
  description TEXT NOT NULL,
  quantity NUMERIC(10, 2) DEFAULT '1' NOT NULL,
  unit_price NUMERIC(12, 2) DEFAULT '0' NOT NULL,
  amount NUMERIC(12, 2) DEFAULT '0' NOT NULL,
  display_order INTEGER DEFAULT 0 NOT NULL
);
CREATE INDEX IF NOT EXISTS invoice_items_invoice_idx ON invoice_items (invoice_id);

-- Table: documents
CREATE TABLE IF NOT EXISTS documents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL,
  folder TEXT DEFAULT 'General' NOT NULL,
  file_url TEXT DEFAULT '',
  mime_type TEXT DEFAULT '',
  size_bytes INTEGER DEFAULT 0,
  client_id UUID REFERENCES clients(id) ON DELETE SET NULL,
  project_id UUID REFERENCES projects(id) ON DELETE SET NULL,
  notes TEXT DEFAULT '',
  deleted_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT now() NOT NULL,
  updated_at TIMESTAMPTZ DEFAULT now() NOT NULL
);
CREATE INDEX IF NOT EXISTS documents_folder_idx ON documents (folder);
CREATE INDEX IF NOT EXISTS documents_client_idx ON documents (client_id);

-- Table: knowledge_base
CREATE TABLE IF NOT EXISTS knowledge_base (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  category TEXT DEFAULT 'faq' NOT NULL,
  title TEXT NOT NULL,
  content TEXT NOT NULL,
  tags JSONB DEFAULT '[]'::jsonb NOT NULL,
  is_active BOOLEAN DEFAULT true NOT NULL,
  created_at TIMESTAMPTZ DEFAULT now() NOT NULL,
  updated_at TIMESTAMPTZ DEFAULT now() NOT NULL
);
CREATE INDEX IF NOT EXISTS kb_category_idx ON knowledge_base (category);

-- Table: content_drafts
CREATE TABLE IF NOT EXISTS content_drafts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL,
  channel TEXT DEFAULT 'blog' NOT NULL,
  status TEXT DEFAULT 'draft' NOT NULL,
  body TEXT DEFAULT '' NOT NULL,
  summary TEXT DEFAULT '',
  tags JSONB DEFAULT '[]'::jsonb NOT NULL,
  scheduled_for TIMESTAMPTZ,
  ai_generated BOOLEAN DEFAULT false NOT NULL,
  owner_approved_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT now() NOT NULL,
  updated_at TIMESTAMPTZ DEFAULT now() NOT NULL
);
CREATE INDEX IF NOT EXISTS content_drafts_status_idx ON content_drafts (status);
CREATE INDEX IF NOT EXISTS content_drafts_channel_idx ON content_drafts (channel);

-- Table: api_keys
CREATE TABLE IF NOT EXISTS api_keys (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  key_prefix TEXT NOT NULL,
  key_hash TEXT NOT NULL UNIQUE,
  scopes JSONB DEFAULT '["read"]'::jsonb NOT NULL,
  last_used_at TIMESTAMPTZ,
  expires_at TIMESTAMPTZ,
  revoked_at TIMESTAMPTZ,
  created_by TEXT DEFAULT 'admin',
  created_at TIMESTAMPTZ DEFAULT now() NOT NULL
);
CREATE INDEX IF NOT EXISTS api_keys_hash_idx ON api_keys (key_hash);

-- Table: integration_settings
CREATE TABLE IF NOT EXISTS integration_settings (
  key TEXT PRIMARY KEY,
  label TEXT NOT NULL,
  category TEXT DEFAULT 'system' NOT NULL,
  is_configured BOOLEAN DEFAULT false NOT NULL,
  status TEXT DEFAULT 'pending_config' NOT NULL,
  env_vars_required JSONB DEFAULT '[]'::jsonb NOT NULL,
  config JSONB DEFAULT '{}'::jsonb NOT NULL,
  last_checked_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ DEFAULT now() NOT NULL
);

-- Table: notifications
CREATE TABLE IF NOT EXISTS notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  kind TEXT DEFAULT 'info' NOT NULL,
  title TEXT NOT NULL,
  body TEXT DEFAULT '',
  entity_type TEXT DEFAULT '',
  entity_id TEXT DEFAULT '',
  is_read BOOLEAN DEFAULT false NOT NULL,
  created_at TIMESTAMPTZ DEFAULT now() NOT NULL
);
CREATE INDEX IF NOT EXISTS notifications_unread_idx ON notifications (is_read, created_at);

-- Table: activity_logs
CREATE TABLE IF NOT EXISTS activity_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  actor TEXT DEFAULT 'admin' NOT NULL,
  action TEXT NOT NULL,
  module TEXT DEFAULT 'system' NOT NULL,
  target_type TEXT DEFAULT '',
  target_id TEXT DEFAULT '',
  detail TEXT DEFAULT '',
  metadata JSONB DEFAULT '{}'::jsonb NOT NULL,
  ip_address TEXT DEFAULT '',
  created_at TIMESTAMPTZ DEFAULT now() NOT NULL
);
CREATE INDEX IF NOT EXISTS activity_logs_module_idx ON activity_logs (module);
CREATE INDEX IF NOT EXISTS activity_logs_created_idx ON activity_logs (created_at);
CREATE INDEX IF NOT EXISTS activity_logs_action_idx ON activity_logs (action);

-- Table: team_members
CREATE TABLE IF NOT EXISTS team_members (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  admin_user_id UUID REFERENCES admin_users(id) ON DELETE SET NULL,
  full_name TEXT NOT NULL,
  email TEXT NOT NULL,
  phone TEXT DEFAULT '',
  role TEXT DEFAULT 'team_member' NOT NULL,
  job_title TEXT DEFAULT '',
  department TEXT DEFAULT 'Delivery',
  status TEXT DEFAULT 'active' NOT NULL,
  capacity_hours_per_week INTEGER DEFAULT 40 NOT NULL,
  skills JSONB DEFAULT '[]'::jsonb NOT NULL,
  notes TEXT DEFAULT '',
  deleted_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT now() NOT NULL,
  updated_at TIMESTAMPTZ DEFAULT now() NOT NULL
);
CREATE INDEX IF NOT EXISTS team_members_role_idx ON team_members (role);
CREATE INDEX IF NOT EXISTS team_members_email_idx ON team_members (email);

-- Table: retainers
CREATE TABLE IF NOT EXISTS retainers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  client_id UUID REFERENCES clients(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  monthly_amount NUMERIC(12, 2) DEFAULT '0' NOT NULL,
  currency TEXT DEFAULT 'INR' NOT NULL,
  billing_cycle TEXT DEFAULT 'monthly' NOT NULL,
  status TEXT DEFAULT 'active' NOT NULL,
  start_date TIMESTAMPTZ,
  renewal_date TIMESTAMPTZ,
  included_hours INTEGER DEFAULT 20 NOT NULL,
  used_hours INTEGER DEFAULT 0 NOT NULL,
  notes TEXT DEFAULT '',
  deleted_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT now() NOT NULL,
  updated_at TIMESTAMPTZ DEFAULT now() NOT NULL
);
CREATE INDEX IF NOT EXISTS retainers_status_idx ON retainers (status);
CREATE INDEX IF NOT EXISTS retainers_client_idx ON retainers (client_id);

-- Table: expenses
CREATE TABLE IF NOT EXISTS expenses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL,
  category TEXT DEFAULT 'Operations' NOT NULL,
  vendor TEXT DEFAULT '',
  amount NUMERIC(12, 2) DEFAULT '0' NOT NULL,
  currency TEXT DEFAULT 'INR' NOT NULL,
  incurred_at TIMESTAMPTZ DEFAULT now() NOT NULL,
  status TEXT DEFAULT 'recorded' NOT NULL,
  notes TEXT DEFAULT '',
  deleted_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT now() NOT NULL,
  updated_at TIMESTAMPTZ DEFAULT now() NOT NULL
);
CREATE INDEX IF NOT EXISTS expenses_category_idx ON expenses (category);
CREATE INDEX IF NOT EXISTS expenses_incurred_idx ON expenses (incurred_at);

-- Table: campaigns
CREATE TABLE IF NOT EXISTS campaigns (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  client_id UUID REFERENCES clients(id) ON DELETE SET NULL,
  name TEXT NOT NULL,
  channel TEXT DEFAULT 'Organic' NOT NULL,
  status TEXT DEFAULT 'active' NOT NULL,
  budget NUMERIC(12, 2) DEFAULT '0' NOT NULL,
  spend NUMERIC(12, 2) DEFAULT '0' NOT NULL,
  currency TEXT DEFAULT 'INR' NOT NULL,
  leads_generated INTEGER DEFAULT 0 NOT NULL,
  conversions INTEGER DEFAULT 0 NOT NULL,
  revenue_attributed NUMERIC(12, 2) DEFAULT '0' NOT NULL,
  start_date TIMESTAMPTZ,
  end_date TIMESTAMPTZ,
  notes TEXT DEFAULT '',
  deleted_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT now() NOT NULL,
  updated_at TIMESTAMPTZ DEFAULT now() NOT NULL
);
CREATE INDEX IF NOT EXISTS campaigns_status_idx ON campaigns (status);
CREATE INDEX IF NOT EXISTS campaigns_client_idx ON campaigns (client_id);

-- Table: client_requests
CREATE TABLE IF NOT EXISTS client_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  ticket_code TEXT NOT NULL UNIQUE,
  client_id UUID REFERENCES clients(id) ON DELETE SET NULL,
  project_id UUID REFERENCES projects(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  description TEXT DEFAULT '',
  category TEXT DEFAULT 'General' NOT NULL,
  status TEXT DEFAULT 'open' NOT NULL,
  priority TEXT DEFAULT 'medium' NOT NULL,
  assigned_to_id UUID REFERENCES team_members(id) ON DELETE SET NULL,
  assigned_to_name TEXT DEFAULT '',
  due_date TIMESTAMPTZ,
  comments JSONB DEFAULT '[]'::jsonb NOT NULL,
  deleted_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT now() NOT NULL,
  updated_at TIMESTAMPTZ DEFAULT now() NOT NULL
);
CREATE INDEX IF NOT EXISTS client_requests_status_idx ON client_requests (status);
CREATE INDEX IF NOT EXISTS client_requests_client_idx ON client_requests (client_id);
CREATE INDEX IF NOT EXISTS client_requests_priority_idx ON client_requests (priority);

-- Table: ai_os_config
CREATE TABLE IF NOT EXISTS ai_os_config (
  id TEXT PRIMARY KEY,
  assistant_name TEXT DEFAULT 'Vectora AI OS' NOT NULL,
  role_description TEXT DEFAULT 'Central CRM Operating Assistant for verified business insights, summaries, and approval-gated action drafts.' NOT NULL,
  organisation_name TEXT DEFAULT 'VECTORA AI' NOT NULL,
  application_name TEXT DEFAULT 'ABHINAV KUMAR — Private CRM & Admin Panel' NOT NULL,
  owner_name TEXT DEFAULT 'Abhinav Kumar' NOT NULL,
  founder_name TEXT DEFAULT 'Utkarsh' NOT NULL,
  co_founder_name TEXT DEFAULT 'Abhinav' NOT NULL,
  business_focus TEXT DEFAULT 'AI systems, software development, AI agents, websites, business solutions and related digital services.' NOT NULL,
  location_text TEXT DEFAULT '' NOT NULL,
  system_instructions TEXT DEFAULT 'Answer using only verified CRM database records and approved organisational knowledge. Never invent records, revenue figures, or completed actions. Always require explicit approval before any data mutation.' NOT NULL,
  default_model TEXT DEFAULT 'gemini-helium' NOT NULL,
  response_style TEXT DEFAULT 'balanced' NOT NULL,
  strict_grounding BOOLEAN DEFAULT true NOT NULL,
  memory_enabled BOOLEAN DEFAULT true NOT NULL,
  updated_by TEXT DEFAULT 'system',
  updated_at TIMESTAMPTZ DEFAULT now() NOT NULL
);

-- Table: ai_conversations
CREATE TABLE IF NOT EXISTS ai_conversations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_username TEXT NOT NULL,
  owner_role TEXT DEFAULT 'owner' NOT NULL,
  title TEXT DEFAULT 'New conversation' NOT NULL,
  context_module TEXT DEFAULT 'overview' NOT NULL,
  context_entity_type TEXT DEFAULT '',
  context_entity_id TEXT DEFAULT '',
  is_archived BOOLEAN DEFAULT false NOT NULL,
  created_at TIMESTAMPTZ DEFAULT now() NOT NULL,
  updated_at TIMESTAMPTZ DEFAULT now() NOT NULL
);
CREATE INDEX IF NOT EXISTS ai_conversations_user_idx ON ai_conversations (owner_username, updated_at);

-- Table: ai_messages
CREATE TABLE IF NOT EXISTS ai_messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id UUID NOT NULL REFERENCES ai_conversations(id) ON DELETE CASCADE,
  role TEXT DEFAULT 'user' NOT NULL,
  content TEXT NOT NULL,
  sources JSONB DEFAULT '[]'::jsonb NOT NULL,
  confidence TEXT DEFAULT 'verified' NOT NULL,
  context_module TEXT DEFAULT 'overview',
  model_used TEXT DEFAULT '',
  created_at TIMESTAMPTZ DEFAULT now() NOT NULL
);
CREATE INDEX IF NOT EXISTS ai_messages_conv_idx ON ai_messages (conversation_id, created_at);

-- Table: ai_memory_items
CREATE TABLE IF NOT EXISTS ai_memory_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  category TEXT DEFAULT 'business_knowledge' NOT NULL,
  title TEXT NOT NULL,
  content TEXT NOT NULL,
  is_verified_fact BOOLEAN DEFAULT true NOT NULL,
  scope TEXT DEFAULT 'global' NOT NULL,
  owner_username TEXT DEFAULT '',
  version INTEGER DEFAULT 1 NOT NULL,
  updated_by TEXT DEFAULT 'owner',
  created_at TIMESTAMPTZ DEFAULT now() NOT NULL,
  updated_at TIMESTAMPTZ DEFAULT now() NOT NULL
);
CREATE INDEX IF NOT EXISTS ai_memory_cat_idx ON ai_memory_items (category);
CREATE INDEX IF NOT EXISTS ai_memory_scope_idx ON ai_memory_items (scope);

-- Table: ai_action_proposals
CREATE TABLE IF NOT EXISTS ai_action_proposals (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id UUID REFERENCES ai_conversations(id) ON DELETE SET NULL,
  requested_by TEXT NOT NULL,
  requested_role TEXT DEFAULT 'owner' NOT NULL,
  action_type TEXT NOT NULL,
  title TEXT NOT NULL,
  summary TEXT DEFAULT '',
  affected_entity TEXT DEFAULT '',
  payload JSONB DEFAULT '{}'::jsonb NOT NULL,
  status TEXT DEFAULT 'pending_approval' NOT NULL,
  decision_by TEXT DEFAULT '',
  decision_note TEXT DEFAULT '',
  decided_at TIMESTAMPTZ,
  execution_result JSONB DEFAULT '{}'::jsonb NOT NULL,
  created_at TIMESTAMPTZ DEFAULT now() NOT NULL,
  updated_at TIMESTAMPTZ DEFAULT now() NOT NULL
);
CREATE INDEX IF NOT EXISTS ai_proposals_status_idx ON ai_action_proposals (status, created_at);
CREATE INDEX IF NOT EXISTS ai_proposals_user_idx ON ai_action_proposals (requested_by);

-- Table: ai_audit_logs
CREATE TABLE IF NOT EXISTS ai_audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  actor TEXT NOT NULL,
  actor_role TEXT DEFAULT 'owner' NOT NULL,
  action TEXT NOT NULL,
  context_module TEXT DEFAULT 'overview',
  prompt_summary TEXT DEFAULT '',
  sources_used JSONB DEFAULT '[]'::jsonb NOT NULL,
  grounded_status TEXT DEFAULT 'verified',
  model_used TEXT DEFAULT '',
  latency_ms INTEGER DEFAULT 0,
  error_message TEXT DEFAULT '',
  created_at TIMESTAMPTZ DEFAULT now() NOT NULL
);
CREATE INDEX IF NOT EXISTS ai_audit_actor_idx ON ai_audit_logs (actor);
CREATE INDEX IF NOT EXISTS ai_audit_created_idx ON ai_audit_logs (created_at);

-- Table: integrations
CREATE TABLE IF NOT EXISTS integrations (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  category TEXT NOT NULL,
  description TEXT DEFAULT '',
  auth_type TEXT DEFAULT 'oauth2' NOT NULL,
  capabilities JSONB DEFAULT '[]'::jsonb NOT NULL,
  default_scopes JSONB DEFAULT '[]'::jsonb NOT NULL,
  docs_url TEXT DEFAULT '',
  supports_multi_account BOOLEAN DEFAULT true NOT NULL,
  is_officially_supported BOOLEAN DEFAULT true NOT NULL,
  availability_note TEXT DEFAULT '',
  status TEXT DEFAULT 'not_connected' NOT NULL,
  is_enabled BOOLEAN DEFAULT true NOT NULL,
  config JSONB DEFAULT '{}'::jsonb NOT NULL,
  last_tested_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT now() NOT NULL,
  updated_at TIMESTAMPTZ DEFAULT now() NOT NULL
);
CREATE INDEX IF NOT EXISTS integrations_category_idx ON integrations (category);
CREATE INDEX IF NOT EXISTS integrations_status_idx ON integrations (status);

-- Table: connected_accounts
CREATE TABLE IF NOT EXISTS connected_accounts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  integration_id TEXT NOT NULL REFERENCES integrations(id) ON DELETE CASCADE,
  account_name TEXT NOT NULL,
  account_email TEXT DEFAULT '',
  external_account_id TEXT DEFAULT '',
  status TEXT DEFAULT 'not_connected' NOT NULL,
  granted_scopes JSONB DEFAULT '[]'::jsonb NOT NULL,
  token_expires_at TIMESTAMPTZ,
  sync_enabled BOOLEAN DEFAULT false NOT NULL,
  sync_interval_minutes INTEGER DEFAULT 30 NOT NULL,
  sync_settings JSONB DEFAULT '{}'::jsonb NOT NULL,
  last_sync_at TIMESTAMPTZ,
  last_activity_at TIMESTAMPTZ,
  last_error TEXT DEFAULT '',
  connected_by TEXT DEFAULT 'owner',
  connected_at TIMESTAMPTZ,
  revoked_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT now() NOT NULL,
  updated_at TIMESTAMPTZ DEFAULT now() NOT NULL
);
CREATE INDEX IF NOT EXISTS connected_accounts_integration_idx ON connected_accounts (integration_id);
CREATE INDEX IF NOT EXISTS connected_accounts_status_idx ON connected_accounts (status);

-- Table: integration_credentials
CREATE TABLE IF NOT EXISTS integration_credentials (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  connected_account_id UUID NOT NULL UNIQUE REFERENCES connected_accounts(id) ON DELETE CASCADE,
  credential_type TEXT DEFAULT 'api_key' NOT NULL,
  ciphertext TEXT NOT NULL,
  iv TEXT NOT NULL,
  auth_tag TEXT NOT NULL,
  key_version INTEGER DEFAULT 1 NOT NULL,
  masked_preview TEXT DEFAULT '',
  rotated_at TIMESTAMPTZ DEFAULT now() NOT NULL,
  created_at TIMESTAMPTZ DEFAULT now() NOT NULL,
  updated_at TIMESTAMPTZ DEFAULT now() NOT NULL
);
CREATE INDEX IF NOT EXISTS integration_credentials_account_idx ON integration_credentials (connected_account_id);

-- Table: integration_permissions
CREATE TABLE IF NOT EXISTS integration_permissions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  connected_account_id UUID NOT NULL REFERENCES connected_accounts(id) ON DELETE CASCADE,
  capability TEXT NOT NULL,
  is_allowed BOOLEAN DEFAULT true NOT NULL,
  requires_approval BOOLEAN DEFAULT false NOT NULL,
  allowed_roles JSONB DEFAULT '["owner"]'::jsonb NOT NULL,
  updated_by TEXT DEFAULT 'owner',
  created_at TIMESTAMPTZ DEFAULT now() NOT NULL,
  updated_at TIMESTAMPTZ DEFAULT now() NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS integration_permissions_acct_cap_idx ON integration_permissions (connected_account_id, capability);

-- Table: integration_sync_logs
CREATE TABLE IF NOT EXISTS integration_sync_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  connected_account_id UUID NOT NULL REFERENCES connected_accounts(id) ON DELETE CASCADE,
  integration_id TEXT NOT NULL,
  status TEXT DEFAULT 'success' NOT NULL,
  records_processed INTEGER DEFAULT 0 NOT NULL,
  duration_ms INTEGER DEFAULT 0 NOT NULL,
  summary TEXT DEFAULT '',
  error_message TEXT DEFAULT '',
  created_at TIMESTAMPTZ DEFAULT now() NOT NULL
);
CREATE INDEX IF NOT EXISTS integration_sync_logs_acct_idx ON integration_sync_logs (connected_account_id, created_at);

-- Table: integration_activity_logs
CREATE TABLE IF NOT EXISTS integration_activity_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  integration_id TEXT NOT NULL,
  connected_account_id UUID,
  actor TEXT DEFAULT 'owner' NOT NULL,
  action TEXT NOT NULL,
  status TEXT DEFAULT 'info' NOT NULL,
  detail TEXT DEFAULT '',
  metadata JSONB DEFAULT '{}'::jsonb NOT NULL,
  created_at TIMESTAMPTZ DEFAULT now() NOT NULL
);
CREATE INDEX IF NOT EXISTS integration_activity_integration_idx ON integration_activity_logs (integration_id, created_at);
CREATE INDEX IF NOT EXISTS integration_activity_created_idx ON integration_activity_logs (created_at);

-- Table: integration_webhook_subscriptions
CREATE TABLE IF NOT EXISTS integration_webhook_subscriptions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  integration_id TEXT NOT NULL REFERENCES integrations(id) ON DELETE CASCADE,
  connected_account_id UUID REFERENCES connected_accounts(id) ON DELETE SET NULL,
  direction TEXT DEFAULT 'incoming' NOT NULL,
  name TEXT NOT NULL,
  endpoint_url TEXT DEFAULT '',
  webhook_token TEXT NOT NULL UNIQUE,
  http_method TEXT DEFAULT 'POST' NOT NULL,
  events JSONB DEFAULT '[]'::jsonb NOT NULL,
  headers JSONB DEFAULT '{}'::jsonb NOT NULL,
  payload_mapping JSONB DEFAULT '{}'::jsonb NOT NULL,
  timeout_ms INTEGER DEFAULT 10000 NOT NULL,
  max_retries INTEGER DEFAULT 3 NOT NULL,
  secret_ciphertext TEXT DEFAULT '',
  secret_iv TEXT DEFAULT '',
  secret_auth_tag TEXT DEFAULT '',
  is_active BOOLEAN DEFAULT false NOT NULL,
  last_triggered_at TIMESTAMPTZ,
  last_status_code INTEGER,
  last_response_summary TEXT DEFAULT '',
  created_at TIMESTAMPTZ DEFAULT now() NOT NULL,
  updated_at TIMESTAMPTZ DEFAULT now() NOT NULL
);
CREATE INDEX IF NOT EXISTS integration_webhooks_integration_idx ON integration_webhook_subscriptions (integration_id);

-- Table: automation_workflows
CREATE TABLE IF NOT EXISTS automation_workflows (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  slug TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  description TEXT DEFAULT '',
  category TEXT DEFAULT 'lead_generation' NOT NULL,
  status TEXT DEFAULT 'draft' NOT NULL,
  is_template BOOLEAN DEFAULT false NOT NULL,
  is_ai_powered BOOLEAN DEFAULT false NOT NULL,
  trigger_event TEXT DEFAULT 'manual' NOT NULL,
  version INTEGER DEFAULT 1 NOT NULL,
  tags JSONB DEFAULT '[]'::jsonb NOT NULL,
  settings JSONB DEFAULT '{}'::jsonb NOT NULL,
  last_run_at TIMESTAMPTZ,
  last_run_status TEXT DEFAULT '',
  run_count INTEGER DEFAULT 0 NOT NULL,
  success_count INTEGER DEFAULT 0 NOT NULL,
  failure_count INTEGER DEFAULT 0 NOT NULL,
  created_by TEXT DEFAULT 'owner',
  deleted_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT now() NOT NULL,
  updated_at TIMESTAMPTZ DEFAULT now() NOT NULL
);
CREATE INDEX IF NOT EXISTS automation_workflows_category_idx ON automation_workflows (category);
CREATE INDEX IF NOT EXISTS automation_workflows_status_idx ON automation_workflows (status);
CREATE INDEX IF NOT EXISTS automation_workflows_trigger_idx ON automation_workflows (trigger_event);

-- Table: automation_nodes
CREATE TABLE IF NOT EXISTS automation_nodes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  workflow_id UUID NOT NULL REFERENCES automation_workflows(id) ON DELETE CASCADE,
  node_key TEXT NOT NULL,
  node_type TEXT NOT NULL,
  category TEXT NOT NULL,
  label TEXT NOT NULL,
  position_x INTEGER DEFAULT 100 NOT NULL,
  position_y INTEGER DEFAULT 100 NOT NULL,
  config JSONB DEFAULT '{}'::jsonb NOT NULL,
  connected_account_id UUID,
  is_disabled BOOLEAN DEFAULT false NOT NULL,
  created_at TIMESTAMPTZ DEFAULT now() NOT NULL,
  updated_at TIMESTAMPTZ DEFAULT now() NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS automation_nodes_wf_key_idx ON automation_nodes (workflow_id, node_key);
CREATE INDEX IF NOT EXISTS automation_nodes_wf_idx ON automation_nodes (workflow_id);

-- Table: automation_connections
CREATE TABLE IF NOT EXISTS automation_connections (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  workflow_id UUID NOT NULL REFERENCES automation_workflows(id) ON DELETE CASCADE,
  source_node_key TEXT NOT NULL,
  target_node_key TEXT NOT NULL,
  source_handle TEXT DEFAULT 'default' NOT NULL,
  target_handle TEXT DEFAULT 'default' NOT NULL,
  label TEXT DEFAULT '',
  created_at TIMESTAMPTZ DEFAULT now() NOT NULL
);
CREATE INDEX IF NOT EXISTS automation_connections_wf_idx ON automation_connections (workflow_id);

-- Table: automation_triggers
CREATE TABLE IF NOT EXISTS automation_triggers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  workflow_id UUID NOT NULL REFERENCES automation_workflows(id) ON DELETE CASCADE,
  trigger_type TEXT NOT NULL,
  event_name TEXT NOT NULL,
  filter_config JSONB DEFAULT '{}'::jsonb NOT NULL,
  is_active BOOLEAN DEFAULT true NOT NULL,
  created_at TIMESTAMPTZ DEFAULT now() NOT NULL,
  updated_at TIMESTAMPTZ DEFAULT now() NOT NULL
);
CREATE INDEX IF NOT EXISTS automation_triggers_event_idx ON automation_triggers (event_name, is_active);

-- Table: automation_events
CREATE TABLE IF NOT EXISTS automation_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_key TEXT NOT NULL UNIQUE,
  event_name TEXT NOT NULL,
  source_module TEXT DEFAULT 'crm' NOT NULL,
  entity_type TEXT DEFAULT '',
  entity_id TEXT DEFAULT '',
  payload JSONB DEFAULT '{}'::jsonb NOT NULL,
  status TEXT DEFAULT 'pending' NOT NULL,
  error_message TEXT DEFAULT '',
  processed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT now() NOT NULL
);
CREATE INDEX IF NOT EXISTS automation_events_status_idx ON automation_events (status, created_at);
CREATE INDEX IF NOT EXISTS automation_events_name_idx ON automation_events (event_name);

-- Table: automation_executions
CREATE TABLE IF NOT EXISTS automation_executions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  workflow_id UUID NOT NULL REFERENCES automation_workflows(id) ON DELETE CASCADE,
  event_id UUID,
  trigger_source TEXT DEFAULT 'event' NOT NULL,
  idempotency_key TEXT UNIQUE,
  status TEXT DEFAULT 'pending' NOT NULL,
  input_payload JSONB DEFAULT '{}'::jsonb NOT NULL,
  output_summary JSONB DEFAULT '{}'::jsonb NOT NULL,
  error_message TEXT DEFAULT '',
  duration_ms INTEGER DEFAULT 0 NOT NULL,
  started_at TIMESTAMPTZ,
  finished_at TIMESTAMPTZ,
  triggered_by TEXT DEFAULT 'system',
  created_at TIMESTAMPTZ DEFAULT now() NOT NULL
);
CREATE INDEX IF NOT EXISTS automation_executions_wf_idx ON automation_executions (workflow_id, created_at);
CREATE INDEX IF NOT EXISTS automation_executions_status_idx ON automation_executions (status, created_at);

-- Table: automation_execution_steps
CREATE TABLE IF NOT EXISTS automation_execution_steps (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  execution_id UUID NOT NULL REFERENCES automation_executions(id) ON DELETE CASCADE,
  node_key TEXT NOT NULL,
  node_label TEXT NOT NULL,
  node_type TEXT NOT NULL,
  step_order INTEGER DEFAULT 0 NOT NULL,
  status TEXT DEFAULT 'pending' NOT NULL,
  input_data JSONB DEFAULT '{}'::jsonb NOT NULL,
  output_data JSONB DEFAULT '{}'::jsonb NOT NULL,
  error_message TEXT DEFAULT '',
  duration_ms INTEGER DEFAULT 0 NOT NULL,
  attempt INTEGER DEFAULT 1 NOT NULL,
  started_at TIMESTAMPTZ DEFAULT now() NOT NULL,
  finished_at TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS automation_steps_exec_idx ON automation_execution_steps (execution_id, step_order);

-- Table: automation_job_queue
CREATE TABLE IF NOT EXISTS automation_job_queue (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  job_type TEXT DEFAULT 'run_workflow' NOT NULL,
  workflow_id UUID,
  event_id UUID,
  execution_id UUID,
  idempotency_key TEXT UNIQUE,
  payload JSONB DEFAULT '{}'::jsonb NOT NULL,
  status TEXT DEFAULT 'pending' NOT NULL,
  attempts INTEGER DEFAULT 0 NOT NULL,
  max_attempts INTEGER DEFAULT 3 NOT NULL,
  available_at TIMESTAMPTZ DEFAULT now() NOT NULL,
  locked_at TIMESTAMPTZ,
  locked_by TEXT DEFAULT '',
  last_error TEXT DEFAULT '',
  created_at TIMESTAMPTZ DEFAULT now() NOT NULL,
  updated_at TIMESTAMPTZ DEFAULT now() NOT NULL
);
CREATE INDEX IF NOT EXISTS automation_jobs_status_avail_idx ON automation_job_queue (status, available_at);

-- Table: automation_schedules
CREATE TABLE IF NOT EXISTS automation_schedules (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  workflow_id UUID NOT NULL REFERENCES automation_workflows(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  interval_minutes INTEGER DEFAULT 60 NOT NULL,
  cron_expression TEXT DEFAULT '',
  timezone TEXT DEFAULT 'Asia/Kolkata' NOT NULL,
  is_active BOOLEAN DEFAULT false NOT NULL,
  next_run_at TIMESTAMPTZ,
  last_run_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT now() NOT NULL,
  updated_at TIMESTAMPTZ DEFAULT now() NOT NULL
);
CREATE INDEX IF NOT EXISTS automation_schedules_due_idx ON automation_schedules (is_active, next_run_at);

-- Table: automation_credentials
CREATE TABLE IF NOT EXISTS automation_credentials (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  provider TEXT NOT NULL,
  ciphertext TEXT NOT NULL,
  iv TEXT NOT NULL,
  auth_tag TEXT NOT NULL,
  key_version INTEGER DEFAULT 1 NOT NULL,
  masked_preview TEXT DEFAULT '',
  created_by TEXT DEFAULT 'owner',
  created_at TIMESTAMPTZ DEFAULT now() NOT NULL,
  updated_at TIMESTAMPTZ DEFAULT now() NOT NULL
);

-- Table: mcp_servers
CREATE TABLE IF NOT EXISTS mcp_servers (
  id TEXT PRIMARY KEY,
  name TEXT DEFAULT 'Vectora CRM MCP Server' NOT NULL,
  version TEXT DEFAULT '1.0.0' NOT NULL,
  protocol_version TEXT DEFAULT '2025-03-26' NOT NULL,
  endpoint_path TEXT DEFAULT '/api/v1/mcp/rpc' NOT NULL,
  auth_method TEXT DEFAULT 'bearer_token' NOT NULL,
  is_enabled BOOLEAN DEFAULT true NOT NULL,
  rate_limit_per_minute INTEGER DEFAULT 60 NOT NULL,
  require_approval_for_writes BOOLEAN DEFAULT true NOT NULL,
  updated_by TEXT DEFAULT 'owner',
  created_at TIMESTAMPTZ DEFAULT now() NOT NULL,
  updated_at TIMESTAMPTZ DEFAULT now() NOT NULL
);

-- Table: mcp_clients
CREATE TABLE IF NOT EXISTS mcp_clients (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  description TEXT DEFAULT '',
  token_prefix TEXT NOT NULL,
  token_hash TEXT NOT NULL UNIQUE,
  status TEXT DEFAULT 'pending' NOT NULL,
  allowed_tools JSONB DEFAULT '[]'::jsonb NOT NULL,
  allowed_resources JSONB DEFAULT '["crm://schema", "crm://services"]'::jsonb NOT NULL,
  allowed_account_ids JSONB DEFAULT '[]'::jsonb NOT NULL,
  rate_limit_per_minute INTEGER DEFAULT 60 NOT NULL,
  last_used_at TIMESTAMPTZ,
  approved_at TIMESTAMPTZ,
  revoked_at TIMESTAMPTZ,
  created_by TEXT DEFAULT 'owner',
  created_at TIMESTAMPTZ DEFAULT now() NOT NULL,
  updated_at TIMESTAMPTZ DEFAULT now() NOT NULL
);
CREATE INDEX IF NOT EXISTS mcp_clients_hash_idx ON mcp_clients (token_hash);
CREATE INDEX IF NOT EXISTS mcp_clients_status_idx ON mcp_clients (status);

-- Table: mcp_tools
CREATE TABLE IF NOT EXISTS mcp_tools (
  name TEXT PRIMARY KEY,
  display_name TEXT NOT NULL,
  category TEXT NOT NULL,
  integration_id TEXT,
  description TEXT NOT NULL,
  input_schema JSONB DEFAULT '{}'::jsonb NOT NULL,
  is_write_action BOOLEAN DEFAULT false NOT NULL,
  requires_approval BOOLEAN DEFAULT false NOT NULL,
  is_enabled BOOLEAN DEFAULT true NOT NULL,
  call_count INTEGER DEFAULT 0 NOT NULL,
  last_called_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ DEFAULT now() NOT NULL
);
CREATE INDEX IF NOT EXISTS mcp_tools_category_idx ON mcp_tools (category);

-- Table: mcp_execution_logs
CREATE TABLE IF NOT EXISTS mcp_execution_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  client_id UUID,
  client_name TEXT DEFAULT 'unknown',
  method TEXT NOT NULL,
  tool_name TEXT DEFAULT '',
  status TEXT DEFAULT 'success' NOT NULL,
  input_summary JSONB DEFAULT '{}'::jsonb NOT NULL,
  output_summary TEXT DEFAULT '',
  error_message TEXT DEFAULT '',
  duration_ms INTEGER DEFAULT 0 NOT NULL,
  created_at TIMESTAMPTZ DEFAULT now() NOT NULL
);
CREATE INDEX IF NOT EXISTS mcp_logs_created_idx ON mcp_execution_logs (created_at);
CREATE INDEX IF NOT EXISTS mcp_logs_tool_idx ON mcp_execution_logs (tool_name);

-- Table: ai_agents
CREATE TABLE IF NOT EXISTS ai_agents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  slug TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  description TEXT DEFAULT '',
  purpose TEXT DEFAULT '',
  model TEXT DEFAULT 'gemini-helium' NOT NULL,
  system_instructions TEXT DEFAULT '' NOT NULL,
  mcp_client_id UUID,
  memory_enabled BOOLEAN DEFAULT true NOT NULL,
  knowledge_sources JSONB DEFAULT '["knowledge_base", "crm_snapshot"]'::jsonb NOT NULL,
  require_approval_high_impact BOOLEAN DEFAULT true NOT NULL,
  is_enabled BOOLEAN DEFAULT true NOT NULL,
  run_count INTEGER DEFAULT 0 NOT NULL,
  last_run_at TIMESTAMPTZ,
  last_error TEXT DEFAULT '',
  created_at TIMESTAMPTZ DEFAULT now() NOT NULL,
  updated_at TIMESTAMPTZ DEFAULT now() NOT NULL
);
CREATE INDEX IF NOT EXISTS ai_agents_enabled_idx ON ai_agents (is_enabled);

-- Table: ai_agent_tool_permissions
CREATE TABLE IF NOT EXISTS ai_agent_tool_permissions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  agent_id UUID NOT NULL REFERENCES ai_agents(id) ON DELETE CASCADE,
  tool_name TEXT NOT NULL,
  is_allowed BOOLEAN DEFAULT true NOT NULL,
  requires_approval BOOLEAN DEFAULT false NOT NULL,
  created_at TIMESTAMPTZ DEFAULT now() NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS ai_agent_tool_unique_idx ON ai_agent_tool_permissions (agent_id, tool_name);

-- -----------------------------------------------------------------------------
-- Schema drift alignment for existing v1.0.0 databases
-- -----------------------------------------------------------------------------

-- Ensure columns on admin_users
ALTER TABLE admin_users ADD COLUMN IF NOT EXISTS id UUID DEFAULT gen_random_uuid();
ALTER TABLE admin_users ADD COLUMN IF NOT EXISTS username TEXT UNIQUE;
ALTER TABLE admin_users ADD COLUMN IF NOT EXISTS email TEXT;
ALTER TABLE admin_users ADD COLUMN IF NOT EXISTS display_name TEXT DEFAULT 'Abhinav Kumar' NOT NULL;
ALTER TABLE admin_users ADD COLUMN IF NOT EXISTS role TEXT DEFAULT 'owner' NOT NULL;
ALTER TABLE admin_users ADD COLUMN IF NOT EXISTS firebase_uid TEXT UNIQUE;
ALTER TABLE admin_users ADD COLUMN IF NOT EXISTS password_hash TEXT;
ALTER TABLE admin_users ADD COLUMN IF NOT EXISTS totp_secret TEXT;
ALTER TABLE admin_users ADD COLUMN IF NOT EXISTS last_used_totp_step INTEGER;
ALTER TABLE admin_users ADD COLUMN IF NOT EXISTS recovery_code_hashes JSONB DEFAULT '[]'::jsonb NOT NULL;
ALTER TABLE admin_users ADD COLUMN IF NOT EXISTS bio TEXT DEFAULT '';
ALTER TABLE admin_users ADD COLUMN IF NOT EXISTS title TEXT DEFAULT 'AI Product Builder';
ALTER TABLE admin_users ADD COLUMN IF NOT EXISTS department TEXT DEFAULT '';
ALTER TABLE admin_users ADD COLUMN IF NOT EXISTS phone TEXT DEFAULT '';
ALTER TABLE admin_users ADD COLUMN IF NOT EXISTS is_active BOOLEAN DEFAULT true NOT NULL;
ALTER TABLE admin_users ADD COLUMN IF NOT EXISTS permissions JSONB DEFAULT '[]'::jsonb NOT NULL;
ALTER TABLE admin_users ADD COLUMN IF NOT EXISTS avatar_url TEXT DEFAULT '';
ALTER TABLE admin_users ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ DEFAULT now() NOT NULL;
ALTER TABLE admin_users ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ DEFAULT now() NOT NULL;

-- Ensure columns on leads
ALTER TABLE leads ADD COLUMN IF NOT EXISTS id UUID DEFAULT gen_random_uuid();
ALTER TABLE leads ADD COLUMN IF NOT EXISTS lead_code TEXT UNIQUE;
ALTER TABLE leads ADD COLUMN IF NOT EXISTS full_name TEXT;
ALTER TABLE leads ADD COLUMN IF NOT EXISTS email TEXT;
ALTER TABLE leads ADD COLUMN IF NOT EXISTS phone TEXT DEFAULT '';
ALTER TABLE leads ADD COLUMN IF NOT EXISTS company_name TEXT DEFAULT '';
ALTER TABLE leads ADD COLUMN IF NOT EXISTS website TEXT DEFAULT '';
ALTER TABLE leads ADD COLUMN IF NOT EXISTS industry TEXT DEFAULT '';
ALTER TABLE leads ADD COLUMN IF NOT EXISTS required_service TEXT DEFAULT '';
ALTER TABLE leads ADD COLUMN IF NOT EXISTS budget_range TEXT DEFAULT '';
ALTER TABLE leads ADD COLUMN IF NOT EXISTS project_description TEXT DEFAULT '';
ALTER TABLE leads ADD COLUMN IF NOT EXISTS source TEXT DEFAULT 'portfolio_contact' NOT NULL;
ALTER TABLE leads ADD COLUMN IF NOT EXISTS priority TEXT DEFAULT 'medium' NOT NULL;
ALTER TABLE leads ADD COLUMN IF NOT EXISTS status TEXT DEFAULT 'new' NOT NULL;
ALTER TABLE leads ADD COLUMN IF NOT EXISTS tags JSONB DEFAULT '[]'::jsonb NOT NULL;
ALTER TABLE leads ADD COLUMN IF NOT EXISTS notes TEXT DEFAULT '';
ALTER TABLE leads ADD COLUMN IF NOT EXISTS ai_qualification JSONB;
ALTER TABLE leads ADD COLUMN IF NOT EXISTS converted_client_id UUID;
ALTER TABLE leads ADD COLUMN IF NOT EXISTS merged_into_lead_id UUID;
ALTER TABLE leads ADD COLUMN IF NOT EXISTS assigned_to_id UUID;
ALTER TABLE leads ADD COLUMN IF NOT EXISTS assigned_to_name TEXT DEFAULT '';
ALTER TABLE leads ADD COLUMN IF NOT EXISTS last_contacted_at TIMESTAMPTZ;
ALTER TABLE leads ADD COLUMN IF NOT EXISTS next_follow_up_at TIMESTAMPTZ;
ALTER TABLE leads ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ;
ALTER TABLE leads ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ DEFAULT now() NOT NULL;
ALTER TABLE leads ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ DEFAULT now() NOT NULL;

CREATE INDEX IF NOT EXISTS leads_status_idx ON leads (status);

CREATE INDEX IF NOT EXISTS leads_email_idx ON leads (email);

CREATE INDEX IF NOT EXISTS leads_priority_idx ON leads (priority);

CREATE INDEX IF NOT EXISTS leads_created_idx ON leads (created_at);

CREATE INDEX IF NOT EXISTS leads_followup_idx ON leads (next_follow_up_at);

-- Ensure columns on deals
ALTER TABLE deals ADD COLUMN IF NOT EXISTS id UUID DEFAULT gen_random_uuid();
ALTER TABLE deals ADD COLUMN IF NOT EXISTS title TEXT;
ALTER TABLE deals ADD COLUMN IF NOT EXISTS client_id UUID REFERENCES clients(id) ON DELETE SET NULL;
ALTER TABLE deals ADD COLUMN IF NOT EXISTS lead_id UUID REFERENCES leads(id) ON DELETE SET NULL;
ALTER TABLE deals ADD COLUMN IF NOT EXISTS service_type TEXT DEFAULT '';
ALTER TABLE deals ADD COLUMN IF NOT EXISTS currency TEXT DEFAULT 'INR' NOT NULL;
ALTER TABLE deals ADD COLUMN IF NOT EXISTS estimated_value NUMERIC(12, 2) DEFAULT '0' NOT NULL;
ALTER TABLE deals ADD COLUMN IF NOT EXISTS stage TEXT DEFAULT 'discovery' NOT NULL;
ALTER TABLE deals ADD COLUMN IF NOT EXISTS probability INTEGER DEFAULT 40 NOT NULL;
ALTER TABLE deals ADD COLUMN IF NOT EXISTS expected_close_date TIMESTAMPTZ;
ALTER TABLE deals ADD COLUMN IF NOT EXISTS next_action TEXT DEFAULT '';
ALTER TABLE deals ADD COLUMN IF NOT EXISTS assigned_to_id UUID;
ALTER TABLE deals ADD COLUMN IF NOT EXISTS assigned_to_name TEXT DEFAULT '';
ALTER TABLE deals ADD COLUMN IF NOT EXISTS notes TEXT DEFAULT '';
ALTER TABLE deals ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ;
ALTER TABLE deals ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ DEFAULT now() NOT NULL;
ALTER TABLE deals ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ DEFAULT now() NOT NULL;

CREATE INDEX IF NOT EXISTS deals_stage_idx ON deals (stage);

CREATE INDEX IF NOT EXISTS deals_client_idx ON deals (client_id);

-- Ensure columns on projects
ALTER TABLE projects ADD COLUMN IF NOT EXISTS id UUID DEFAULT gen_random_uuid();
ALTER TABLE projects ADD COLUMN IF NOT EXISTS slug TEXT UNIQUE;
ALTER TABLE projects ADD COLUMN IF NOT EXISTS scope TEXT DEFAULT 'client' NOT NULL;
ALTER TABLE projects ADD COLUMN IF NOT EXISTS client_id UUID REFERENCES clients(id) ON DELETE SET NULL;
ALTER TABLE projects ADD COLUMN IF NOT EXISTS title TEXT;
ALTER TABLE projects ADD COLUMN IF NOT EXISTS category TEXT DEFAULT 'AI Automation' NOT NULL;
ALTER TABLE projects ADD COLUMN IF NOT EXISTS description TEXT DEFAULT '';
ALTER TABLE projects ADD COLUMN IF NOT EXISTS budget NUMERIC(12, 2) DEFAULT '0' NOT NULL;
ALTER TABLE projects ADD COLUMN IF NOT EXISTS currency TEXT DEFAULT 'INR' NOT NULL;
ALTER TABLE projects ADD COLUMN IF NOT EXISTS start_date TIMESTAMPTZ;
ALTER TABLE projects ADD COLUMN IF NOT EXISTS deadline TIMESTAMPTZ;
ALTER TABLE projects ADD COLUMN IF NOT EXISTS status TEXT DEFAULT 'planning' NOT NULL;
ALTER TABLE projects ADD COLUMN IF NOT EXISTS priority TEXT DEFAULT 'medium' NOT NULL;
ALTER TABLE projects ADD COLUMN IF NOT EXISTS progress_percent INTEGER DEFAULT 0 NOT NULL;
ALTER TABLE projects ADD COLUMN IF NOT EXISTS is_published BOOLEAN DEFAULT false NOT NULL;
ALTER TABLE projects ADD COLUMN IF NOT EXISTS archived BOOLEAN DEFAULT false NOT NULL;
ALTER TABLE projects ADD COLUMN IF NOT EXISTS assigned_team_member_ids JSONB DEFAULT '[]'::jsonb NOT NULL;
ALTER TABLE projects ADD COLUMN IF NOT EXISTS lead_owner_name TEXT DEFAULT '';
ALTER TABLE projects ADD COLUMN IF NOT EXISTS notes TEXT DEFAULT '';
ALTER TABLE projects ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ;
ALTER TABLE projects ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ DEFAULT now() NOT NULL;
ALTER TABLE projects ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ DEFAULT now() NOT NULL;

CREATE INDEX IF NOT EXISTS projects_status_idx ON projects (status);

CREATE INDEX IF NOT EXISTS projects_client_idx ON projects (client_id);

-- Ensure columns on tasks
ALTER TABLE tasks ADD COLUMN IF NOT EXISTS id UUID DEFAULT gen_random_uuid();
ALTER TABLE tasks ADD COLUMN IF NOT EXISTS title TEXT;
ALTER TABLE tasks ADD COLUMN IF NOT EXISTS description TEXT DEFAULT '';
ALTER TABLE tasks ADD COLUMN IF NOT EXISTS status TEXT DEFAULT 'todo' NOT NULL;
ALTER TABLE tasks ADD COLUMN IF NOT EXISTS priority TEXT DEFAULT 'medium' NOT NULL;
ALTER TABLE tasks ADD COLUMN IF NOT EXISTS due_date TIMESTAMPTZ;
ALTER TABLE tasks ADD COLUMN IF NOT EXISTS client_id UUID REFERENCES clients(id) ON DELETE SET NULL;
ALTER TABLE tasks ADD COLUMN IF NOT EXISTS project_id UUID REFERENCES projects(id) ON DELETE SET NULL;
ALTER TABLE tasks ADD COLUMN IF NOT EXISTS lead_id UUID REFERENCES leads(id) ON DELETE SET NULL;
ALTER TABLE tasks ADD COLUMN IF NOT EXISTS assigned_to_id UUID;
ALTER TABLE tasks ADD COLUMN IF NOT EXISTS assigned_to_name TEXT DEFAULT '';
ALTER TABLE tasks ADD COLUMN IF NOT EXISTS comments JSONB DEFAULT '[]'::jsonb NOT NULL;
ALTER TABLE tasks ADD COLUMN IF NOT EXISTS completed_at TIMESTAMPTZ;
ALTER TABLE tasks ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ;
ALTER TABLE tasks ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ DEFAULT now() NOT NULL;
ALTER TABLE tasks ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ DEFAULT now() NOT NULL;

CREATE INDEX IF NOT EXISTS tasks_status_due_idx ON tasks (status, due_date);

CREATE INDEX IF NOT EXISTS tasks_project_idx ON tasks (project_id);

CREATE INDEX IF NOT EXISTS tasks_client_idx ON tasks (client_id);

-- Ensure columns on automation_workflows
ALTER TABLE automation_workflows ADD COLUMN IF NOT EXISTS id UUID DEFAULT gen_random_uuid();
ALTER TABLE automation_workflows ADD COLUMN IF NOT EXISTS slug TEXT UNIQUE;
ALTER TABLE automation_workflows ADD COLUMN IF NOT EXISTS name TEXT;
ALTER TABLE automation_workflows ADD COLUMN IF NOT EXISTS description TEXT DEFAULT '';
ALTER TABLE automation_workflows ADD COLUMN IF NOT EXISTS category TEXT DEFAULT 'lead_generation' NOT NULL;
ALTER TABLE automation_workflows ADD COLUMN IF NOT EXISTS status TEXT DEFAULT 'draft' NOT NULL;
ALTER TABLE automation_workflows ADD COLUMN IF NOT EXISTS is_template BOOLEAN DEFAULT false NOT NULL;
ALTER TABLE automation_workflows ADD COLUMN IF NOT EXISTS is_ai_powered BOOLEAN DEFAULT false NOT NULL;
ALTER TABLE automation_workflows ADD COLUMN IF NOT EXISTS trigger_event TEXT DEFAULT 'manual' NOT NULL;
ALTER TABLE automation_workflows ADD COLUMN IF NOT EXISTS version INTEGER DEFAULT 1 NOT NULL;
ALTER TABLE automation_workflows ADD COLUMN IF NOT EXISTS tags JSONB DEFAULT '[]'::jsonb NOT NULL;
ALTER TABLE automation_workflows ADD COLUMN IF NOT EXISTS settings JSONB DEFAULT '{}'::jsonb NOT NULL;
ALTER TABLE automation_workflows ADD COLUMN IF NOT EXISTS last_run_at TIMESTAMPTZ;
ALTER TABLE automation_workflows ADD COLUMN IF NOT EXISTS last_run_status TEXT DEFAULT '';
ALTER TABLE automation_workflows ADD COLUMN IF NOT EXISTS run_count INTEGER DEFAULT 0 NOT NULL;
ALTER TABLE automation_workflows ADD COLUMN IF NOT EXISTS success_count INTEGER DEFAULT 0 NOT NULL;
ALTER TABLE automation_workflows ADD COLUMN IF NOT EXISTS failure_count INTEGER DEFAULT 0 NOT NULL;
ALTER TABLE automation_workflows ADD COLUMN IF NOT EXISTS created_by TEXT DEFAULT 'owner';
ALTER TABLE automation_workflows ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ;
ALTER TABLE automation_workflows ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ DEFAULT now() NOT NULL;
ALTER TABLE automation_workflows ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ DEFAULT now() NOT NULL;

CREATE INDEX IF NOT EXISTS automation_workflows_category_idx ON automation_workflows (category);

CREATE INDEX IF NOT EXISTS automation_workflows_status_idx ON automation_workflows (status);

CREATE INDEX IF NOT EXISTS automation_workflows_trigger_idx ON automation_workflows (trigger_event);

-- =============================================================================
-- OPTIONAL SUPABASE RLS HARDENING
-- If deploying on Supabase with PostgREST enabled, uncomment below to lock all
-- 63 private tables down from browser anon/authenticated roles by default.
-- =============================================================================
/*
DO $$
DECLARE tbl TEXT;
BEGIN
  FOREACH tbl IN ARRAY ARRAY[
    'admin_users', 'admin_sessions', 'portfolio_settings', 'skills',
    'services', 'experiences', 'testimonials', 'leads',
    'lead_notes', 'clients', 'contacts', 'deals',
    'projects', 'project_milestones', 'project_media', 'tasks',
    'meetings', 'email_templates', 'communications', 'proposals',
    'invoices', 'invoice_items', 'documents', 'knowledge_base',
    'content_drafts', 'api_keys', 'integration_settings', 'notifications',
    'activity_logs', 'team_members', 'retainers', 'expenses',
    'campaigns', 'client_requests', 'ai_os_config', 'ai_conversations',
    'ai_messages', 'ai_memory_items', 'ai_action_proposals', 'ai_audit_logs',
    'integrations', 'connected_accounts', 'integration_credentials', 'integration_permissions',
    'integration_sync_logs', 'integration_activity_logs', 'integration_webhook_subscriptions', 'automation_workflows',
    'automation_nodes', 'automation_connections', 'automation_triggers', 'automation_events',
    'automation_executions', 'automation_execution_steps', 'automation_job_queue', 'automation_schedules',
    'automation_credentials', 'mcp_servers', 'mcp_clients', 'mcp_tools',
    'mcp_execution_logs', 'ai_agents', 'ai_agent_tool_permissions'
  ] LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY;', tbl);
  END LOOP;
END $$;

CREATE POLICY "public_read_published_services" ON public.services
  FOR SELECT USING (is_published = true AND deleted_at IS NULL);
CREATE POLICY "public_read_published_skills" ON public.skills
  FOR SELECT USING (is_published = true);
CREATE POLICY "public_read_published_experiences" ON public.experiences
  FOR SELECT USING (is_published = true);
CREATE POLICY "public_read_published_testimonials" ON public.testimonials
  FOR SELECT USING (is_published = true);
*/

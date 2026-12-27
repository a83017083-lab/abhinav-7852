-- =============================================================================
-- PROJECT TITAN OS — UNIFIED POSTGRESQL 16 MIGRATION (v2.0.0)
-- Upgrades cleanly from 001_supabase_postgres.sql OR runs on a fresh database.
-- Non-destructive & idempotent (IF NOT EXISTS / ADD COLUMN IF NOT EXISTS).
-- =============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";
CREATE EXTENSION IF NOT EXISTS "pg_trgm";

-- -----------------------------------------------------------------------------
-- 1. SCHEMA MIGRATIONS TRACKER
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS schema_migrations (
  version TEXT PRIMARY KEY,
  checksum TEXT NOT NULL,
  applied_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- -----------------------------------------------------------------------------
-- 2. AUTH & SESSIONS HARDENING
-- -----------------------------------------------------------------------------
ALTER TABLE admin_users ADD COLUMN IF NOT EXISTS department TEXT DEFAULT '';
ALTER TABLE admin_users ADD COLUMN IF NOT EXISTS phone TEXT DEFAULT '';
ALTER TABLE admin_users ADD COLUMN IF NOT EXISTS is_active BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE admin_users ADD COLUMN IF NOT EXISTS token_version INTEGER NOT NULL DEFAULT 1;
ALTER TABLE admin_users ADD COLUMN IF NOT EXISTS permissions JSONB NOT NULL DEFAULT '[]'::jsonb;

ALTER TABLE admin_sessions ADD COLUMN IF NOT EXISTS role TEXT NOT NULL DEFAULT 'owner';
ALTER TABLE admin_sessions ADD COLUMN IF NOT EXISTS token_version INTEGER NOT NULL DEFAULT 1;

CREATE TABLE IF NOT EXISTS auth_rate_limits (
  key TEXT PRIMARY KEY,
  attempts INTEGER NOT NULL DEFAULT 0,
  window_start TIMESTAMPTZ NOT NULL DEFAULT now(),
  locked_until TIMESTAMPTZ,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS user_preferences (
  username TEXT PRIMARY KEY,
  preferences JSONB NOT NULL DEFAULT '{}'::jsonb,
  dashboard_layout JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- -----------------------------------------------------------------------------
-- 3. COMPANIES (NEW TITAN OS CRM ENTITY) & RELATIONSHIP COLUMNS
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS companies (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_code TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  domain TEXT DEFAULT '',
  website TEXT DEFAULT '',
  industry TEXT DEFAULT '',
  size TEXT DEFAULT '',
  annual_revenue NUMERIC(14, 2) NOT NULL DEFAULT 0,
  currency TEXT NOT NULL DEFAULT 'INR',
  phone TEXT DEFAULT '',
  email TEXT DEFAULT '',
  address TEXT DEFAULT '',
  status TEXT NOT NULL DEFAULT 'prospect',
  tags JSONB NOT NULL DEFAULT '[]'::jsonb,
  notes TEXT DEFAULT '',
  owner_name TEXT DEFAULT '',
  deleted_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS companies_name_idx ON companies (name);
CREATE INDEX IF NOT EXISTS companies_status_idx ON companies (status);
CREATE INDEX IF NOT EXISTS companies_industry_idx ON companies (industry);
CREATE INDEX IF NOT EXISTS companies_active_idx ON companies (created_at DESC) WHERE deleted_at IS NULL;

ALTER TABLE leads ADD COLUMN IF NOT EXISTS company_id UUID REFERENCES companies(id) ON DELETE SET NULL;
ALTER TABLE leads ADD COLUMN IF NOT EXISTS assigned_to_id UUID;
ALTER TABLE leads ADD COLUMN IF NOT EXISTS assigned_to_name TEXT DEFAULT '';

ALTER TABLE clients ADD COLUMN IF NOT EXISTS company_id UUID REFERENCES companies(id) ON DELETE SET NULL;
ALTER TABLE contacts ADD COLUMN IF NOT EXISTS company_id UUID REFERENCES companies(id) ON DELETE SET NULL;

ALTER TABLE deals ADD COLUMN IF NOT EXISTS company_id UUID REFERENCES companies(id) ON DELETE SET NULL;
ALTER TABLE deals ADD COLUMN IF NOT EXISTS assigned_to_id UUID;
ALTER TABLE deals ADD COLUMN IF NOT EXISTS assigned_to_name TEXT DEFAULT '';

ALTER TABLE projects ADD COLUMN IF NOT EXISTS assigned_team_member_ids JSONB NOT NULL DEFAULT '[]'::jsonb;
ALTER TABLE projects ADD COLUMN IF NOT EXISTS lead_owner_name TEXT DEFAULT '';

ALTER TABLE tasks ADD COLUMN IF NOT EXISTS assigned_to_id UUID;
ALTER TABLE tasks ADD COLUMN IF NOT EXISTS assigned_to_name TEXT DEFAULT '';
ALTER TABLE tasks ADD COLUMN IF NOT EXISTS comments JSONB NOT NULL DEFAULT '[]'::jsonb;

-- -----------------------------------------------------------------------------
-- 4. TEAM, RETAINERS, EXPENSES, CAMPAIGNS, CLIENT REQUESTS
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS team_members (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  admin_user_id UUID REFERENCES admin_users(id) ON DELETE SET NULL,
  full_name TEXT NOT NULL,
  email TEXT NOT NULL,
  phone TEXT DEFAULT '',
  role TEXT NOT NULL DEFAULT 'team_member',
  job_title TEXT DEFAULT '',
  department TEXT DEFAULT 'Delivery',
  status TEXT NOT NULL DEFAULT 'active',
  capacity_hours_per_week INTEGER NOT NULL DEFAULT 40,
  skills JSONB NOT NULL DEFAULT '[]'::jsonb,
  notes TEXT DEFAULT '',
  deleted_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS team_members_role_idx ON team_members (role);
CREATE INDEX IF NOT EXISTS team_members_email_idx ON team_members (email);

CREATE TABLE IF NOT EXISTS retainers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  client_id UUID REFERENCES clients(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  monthly_amount NUMERIC(12, 2) NOT NULL DEFAULT 0,
  currency TEXT NOT NULL DEFAULT 'INR',
  billing_cycle TEXT NOT NULL DEFAULT 'monthly',
  status TEXT NOT NULL DEFAULT 'active',
  start_date TIMESTAMPTZ,
  renewal_date TIMESTAMPTZ,
  included_hours INTEGER NOT NULL DEFAULT 20,
  used_hours INTEGER NOT NULL DEFAULT 0,
  notes TEXT DEFAULT '',
  deleted_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS retainers_status_idx ON retainers (status);
CREATE INDEX IF NOT EXISTS retainers_client_idx ON retainers (client_id);

CREATE TABLE IF NOT EXISTS expenses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'Operations',
  vendor TEXT DEFAULT '',
  amount NUMERIC(12, 2) NOT NULL DEFAULT 0,
  currency TEXT NOT NULL DEFAULT 'INR',
  incurred_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  status TEXT NOT NULL DEFAULT 'recorded',
  notes TEXT DEFAULT '',
  deleted_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS expenses_category_idx ON expenses (category);
CREATE INDEX IF NOT EXISTS expenses_incurred_idx ON expenses (incurred_at);

CREATE TABLE IF NOT EXISTS campaigns (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  client_id UUID REFERENCES clients(id) ON DELETE SET NULL,
  name TEXT NOT NULL,
  channel TEXT NOT NULL DEFAULT 'Organic',
  status TEXT NOT NULL DEFAULT 'active',
  budget NUMERIC(12, 2) NOT NULL DEFAULT 0,
  spend NUMERIC(12, 2) NOT NULL DEFAULT 0,
  currency TEXT NOT NULL DEFAULT 'INR',
  leads_generated INTEGER NOT NULL DEFAULT 0,
  conversions INTEGER NOT NULL DEFAULT 0,
  revenue_attributed NUMERIC(12, 2) NOT NULL DEFAULT 0,
  start_date TIMESTAMPTZ,
  end_date TIMESTAMPTZ,
  notes TEXT DEFAULT '',
  deleted_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS campaigns_status_idx ON campaigns (status);
CREATE INDEX IF NOT EXISTS campaigns_client_idx ON campaigns (client_id);

CREATE TABLE IF NOT EXISTS client_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  ticket_code TEXT NOT NULL UNIQUE,
  client_id UUID REFERENCES clients(id) ON DELETE SET NULL,
  project_id UUID REFERENCES projects(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  description TEXT DEFAULT '',
  category TEXT NOT NULL DEFAULT 'General',
  status TEXT NOT NULL DEFAULT 'open',
  priority TEXT NOT NULL DEFAULT 'medium',
  assigned_to_id UUID REFERENCES team_members(id) ON DELETE SET NULL,
  assigned_to_name TEXT DEFAULT '',
  due_date TIMESTAMPTZ,
  comments JSONB NOT NULL DEFAULT '[]'::jsonb,
  deleted_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS client_requests_status_idx ON client_requests (status);
CREATE INDEX IF NOT EXISTS client_requests_client_idx ON client_requests (client_id);
CREATE INDEX IF NOT EXISTS client_requests_priority_idx ON client_requests (priority);

-- -----------------------------------------------------------------------------
-- 5. TITAN OS CRM EXTENSIONS: CUSTOM FIELDS, NOTES, FOLLOW-UPS, PIPELINES
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS crm_custom_field_definitions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  entity_type TEXT NOT NULL,
  field_key TEXT NOT NULL,
  label TEXT NOT NULL,
  field_type TEXT NOT NULL DEFAULT 'text',
  options JSONB NOT NULL DEFAULT '[]'::jsonb,
  required BOOLEAN NOT NULL DEFAULT false,
  is_active BOOLEAN NOT NULL DEFAULT true,
  display_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS crm_cf_def_entity_key_idx ON crm_custom_field_definitions (entity_type, field_key);

CREATE TABLE IF NOT EXISTS crm_custom_field_values (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  definition_id UUID NOT NULL REFERENCES crm_custom_field_definitions(id) ON DELETE CASCADE,
  entity_type TEXT NOT NULL,
  entity_id UUID NOT NULL,
  value JSONB,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS crm_cf_val_unique_idx ON crm_custom_field_values (definition_id, entity_id);
CREATE INDEX IF NOT EXISTS crm_cf_val_entity_idx ON crm_custom_field_values (entity_type, entity_id);

CREATE TABLE IF NOT EXISTS crm_notes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  entity_type TEXT NOT NULL,
  entity_id UUID NOT NULL,
  author TEXT NOT NULL DEFAULT 'admin',
  kind TEXT NOT NULL DEFAULT 'note',
  body TEXT NOT NULL,
  pinned BOOLEAN NOT NULL DEFAULT false,
  deleted_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS crm_notes_entity_idx ON crm_notes (entity_type, entity_id, created_at);

CREATE TABLE IF NOT EXISTS crm_follow_ups (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  entity_type TEXT NOT NULL,
  entity_id UUID,
  title TEXT NOT NULL,
  notes TEXT DEFAULT '',
  due_at TIMESTAMPTZ NOT NULL,
  remind_at TIMESTAMPTZ,
  priority TEXT NOT NULL DEFAULT 'medium',
  status TEXT NOT NULL DEFAULT 'pending',
  assigned_to_id UUID,
  assigned_to_name TEXT DEFAULT '',
  completed_at TIMESTAMPTZ,
  deleted_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS crm_follow_ups_status_due_idx ON crm_follow_ups (status, due_at);
CREATE INDEX IF NOT EXISTS crm_follow_ups_entity_idx ON crm_follow_ups (entity_type, entity_id);

CREATE TABLE IF NOT EXISTS crm_pipelines (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  slug TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  entity_type TEXT NOT NULL DEFAULT 'deal',
  is_default BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS crm_pipeline_stages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  pipeline_id UUID NOT NULL REFERENCES crm_pipelines(id) ON DELETE CASCADE,
  stage_key TEXT NOT NULL,
  label TEXT NOT NULL,
  color TEXT NOT NULL DEFAULT '#3b82f6',
  probability INTEGER NOT NULL DEFAULT 25,
  display_order INTEGER NOT NULL DEFAULT 0,
  is_won BOOLEAN NOT NULL DEFAULT false,
  is_lost BOOLEAN NOT NULL DEFAULT false
);
CREATE UNIQUE INDEX IF NOT EXISTS crm_pipeline_stages_unique_idx ON crm_pipeline_stages (pipeline_id, stage_key);

-- -----------------------------------------------------------------------------
-- 6. CENTRAL AI OPERATING SYSTEM
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS ai_os_config (
  id TEXT PRIMARY KEY,
  assistant_name TEXT NOT NULL DEFAULT 'Vectora AI OS',
  role_description TEXT NOT NULL DEFAULT 'Central CRM Operating Assistant for verified business insights, summaries, and approval-gated action drafts.',
  organisation_name TEXT NOT NULL DEFAULT 'VECTORA AI',
  application_name TEXT NOT NULL DEFAULT 'ABHINAV KUMAR — Private CRM & Admin Panel',
  owner_name TEXT NOT NULL DEFAULT 'Abhinav Kumar',
  founder_name TEXT NOT NULL DEFAULT 'Utkarsh',
  co_founder_name TEXT NOT NULL DEFAULT 'Abhinav',
  business_focus TEXT NOT NULL DEFAULT 'AI systems, software development, AI agents, websites, business solutions and related digital services.',
  location_text TEXT NOT NULL DEFAULT '',
  system_instructions TEXT NOT NULL DEFAULT 'Answer using only verified CRM database records and approved organisational knowledge. Never invent records, revenue figures, or completed actions. Always require explicit approval before any data mutation.',
  default_model TEXT NOT NULL DEFAULT 'gemini-helium',
  response_style TEXT NOT NULL DEFAULT 'balanced',
  strict_grounding BOOLEAN NOT NULL DEFAULT true,
  memory_enabled BOOLEAN NOT NULL DEFAULT true,
  updated_by TEXT DEFAULT 'system',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS ai_conversations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_username TEXT NOT NULL,
  owner_role TEXT NOT NULL DEFAULT 'owner',
  title TEXT NOT NULL DEFAULT 'New conversation',
  context_module TEXT NOT NULL DEFAULT 'overview',
  context_entity_type TEXT DEFAULT '',
  context_entity_id TEXT DEFAULT '',
  is_archived BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS ai_conversations_user_idx ON ai_conversations (owner_username, updated_at);

CREATE TABLE IF NOT EXISTS ai_messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id UUID NOT NULL REFERENCES ai_conversations(id) ON DELETE CASCADE,
  role TEXT NOT NULL DEFAULT 'user',
  content TEXT NOT NULL,
  sources JSONB NOT NULL DEFAULT '[]'::jsonb,
  confidence TEXT NOT NULL DEFAULT 'verified',
  context_module TEXT DEFAULT 'overview',
  model_used TEXT DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS ai_messages_conv_idx ON ai_messages (conversation_id, created_at);

CREATE TABLE IF NOT EXISTS ai_memory_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  category TEXT NOT NULL DEFAULT 'business_knowledge',
  title TEXT NOT NULL,
  content TEXT NOT NULL,
  is_verified_fact BOOLEAN NOT NULL DEFAULT true,
  scope TEXT NOT NULL DEFAULT 'global',
  owner_username TEXT DEFAULT '',
  version INTEGER NOT NULL DEFAULT 1,
  updated_by TEXT DEFAULT 'owner',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS ai_memory_cat_idx ON ai_memory_items (category);
CREATE INDEX IF NOT EXISTS ai_memory_scope_idx ON ai_memory_items (scope);

CREATE TABLE IF NOT EXISTS ai_action_proposals (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id UUID REFERENCES ai_conversations(id) ON DELETE SET NULL,
  requested_by TEXT NOT NULL,
  requested_role TEXT NOT NULL DEFAULT 'owner',
  action_type TEXT NOT NULL,
  title TEXT NOT NULL,
  summary TEXT DEFAULT '',
  affected_entity TEXT DEFAULT '',
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  status TEXT NOT NULL DEFAULT 'pending_approval',
  decision_by TEXT DEFAULT '',
  decision_note TEXT DEFAULT '',
  decided_at TIMESTAMPTZ,
  execution_result JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS ai_proposals_status_idx ON ai_action_proposals (status, created_at);
CREATE INDEX IF NOT EXISTS ai_proposals_user_idx ON ai_action_proposals (requested_by);

CREATE TABLE IF NOT EXISTS ai_audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  actor TEXT NOT NULL,
  actor_role TEXT NOT NULL DEFAULT 'owner',
  action TEXT NOT NULL,
  context_module TEXT DEFAULT 'overview',
  prompt_summary TEXT DEFAULT '',
  sources_used JSONB NOT NULL DEFAULT '[]'::jsonb,
  grounded_status TEXT DEFAULT 'verified',
  model_used TEXT DEFAULT '',
  latency_ms INTEGER DEFAULT 0,
  error_message TEXT DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS ai_audit_actor_idx ON ai_audit_logs (actor);
CREATE INDEX IF NOT EXISTS ai_audit_created_idx ON ai_audit_logs (created_at);

-- -----------------------------------------------------------------------------
-- 7. INTEGRATIONS HUB & CONNECTED ACCOUNTS
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS integrations (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  category TEXT NOT NULL,
  description TEXT DEFAULT '',
  auth_type TEXT NOT NULL DEFAULT 'oauth2',
  capabilities JSONB NOT NULL DEFAULT '[]'::jsonb,
  default_scopes JSONB NOT NULL DEFAULT '[]'::jsonb,
  docs_url TEXT DEFAULT '',
  supports_multi_account BOOLEAN NOT NULL DEFAULT true,
  is_officially_supported BOOLEAN NOT NULL DEFAULT true,
  availability_note TEXT DEFAULT '',
  status TEXT NOT NULL DEFAULT 'not_connected',
  is_enabled BOOLEAN NOT NULL DEFAULT true,
  config JSONB NOT NULL DEFAULT '{}'::jsonb,
  last_tested_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS integrations_category_idx ON integrations (category);
CREATE INDEX IF NOT EXISTS integrations_status_idx ON integrations (status);

CREATE TABLE IF NOT EXISTS connected_accounts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  integration_id TEXT NOT NULL REFERENCES integrations(id) ON DELETE CASCADE,
  account_name TEXT NOT NULL,
  account_email TEXT DEFAULT '',
  external_account_id TEXT DEFAULT '',
  status TEXT NOT NULL DEFAULT 'not_connected',
  granted_scopes JSONB NOT NULL DEFAULT '[]'::jsonb,
  token_expires_at TIMESTAMPTZ,
  sync_enabled BOOLEAN NOT NULL DEFAULT false,
  sync_interval_minutes INTEGER NOT NULL DEFAULT 30,
  sync_settings JSONB NOT NULL DEFAULT '{}'::jsonb,
  last_sync_at TIMESTAMPTZ,
  last_activity_at TIMESTAMPTZ,
  last_error TEXT DEFAULT '',
  connected_by TEXT DEFAULT 'owner',
  connected_at TIMESTAMPTZ,
  revoked_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS connected_accounts_integration_idx ON connected_accounts (integration_id);
CREATE INDEX IF NOT EXISTS connected_accounts_status_idx ON connected_accounts (status);
CREATE UNIQUE INDEX IF NOT EXISTS connected_accounts_email_uidx ON connected_accounts (integration_id, lower(account_email)) WHERE account_email <> '';

CREATE TABLE IF NOT EXISTS integration_credentials (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  connected_account_id UUID NOT NULL UNIQUE REFERENCES connected_accounts(id) ON DELETE CASCADE,
  credential_type TEXT NOT NULL DEFAULT 'api_key',
  ciphertext TEXT NOT NULL,
  iv TEXT NOT NULL,
  auth_tag TEXT NOT NULL,
  key_version INTEGER NOT NULL DEFAULT 1,
  masked_preview TEXT DEFAULT '',
  rotated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS integration_credentials_account_idx ON integration_credentials (connected_account_id);

CREATE TABLE IF NOT EXISTS integration_permissions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  connected_account_id UUID NOT NULL REFERENCES connected_accounts(id) ON DELETE CASCADE,
  capability TEXT NOT NULL,
  is_allowed BOOLEAN NOT NULL DEFAULT true,
  requires_approval BOOLEAN NOT NULL DEFAULT false,
  allowed_roles JSONB NOT NULL DEFAULT '["owner"]'::jsonb,
  updated_by TEXT DEFAULT 'owner',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS integration_permissions_acct_cap_idx ON integration_permissions (connected_account_id, capability);

CREATE TABLE IF NOT EXISTS integration_sync_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  connected_account_id UUID NOT NULL REFERENCES connected_accounts(id) ON DELETE CASCADE,
  integration_id TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'success',
  records_processed INTEGER NOT NULL DEFAULT 0,
  duration_ms INTEGER NOT NULL DEFAULT 0,
  summary TEXT DEFAULT '',
  error_message TEXT DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS integration_sync_logs_acct_idx ON integration_sync_logs (connected_account_id, created_at);

CREATE TABLE IF NOT EXISTS integration_activity_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  integration_id TEXT NOT NULL,
  connected_account_id UUID,
  actor TEXT NOT NULL DEFAULT 'owner',
  action TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'info',
  detail TEXT DEFAULT '',
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS integration_activity_integration_idx ON integration_activity_logs (integration_id, created_at);
CREATE INDEX IF NOT EXISTS integration_activity_created_idx ON integration_activity_logs (created_at);

CREATE TABLE IF NOT EXISTS integration_webhook_subscriptions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  integration_id TEXT NOT NULL REFERENCES integrations(id) ON DELETE CASCADE,
  connected_account_id UUID REFERENCES connected_accounts(id) ON DELETE SET NULL,
  direction TEXT NOT NULL DEFAULT 'incoming',
  name TEXT NOT NULL,
  endpoint_url TEXT DEFAULT '',
  webhook_token TEXT NOT NULL UNIQUE,
  http_method TEXT NOT NULL DEFAULT 'POST',
  events JSONB NOT NULL DEFAULT '[]'::jsonb,
  headers JSONB NOT NULL DEFAULT '{}'::jsonb,
  payload_mapping JSONB NOT NULL DEFAULT '{}'::jsonb,
  timeout_ms INTEGER NOT NULL DEFAULT 10000,
  max_retries INTEGER NOT NULL DEFAULT 3,
  secret_ciphertext TEXT DEFAULT '',
  secret_iv TEXT DEFAULT '',
  secret_auth_tag TEXT DEFAULT '',
  is_active BOOLEAN NOT NULL DEFAULT false,
  last_triggered_at TIMESTAMPTZ,
  last_status_code INTEGER,
  last_response_summary TEXT DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS integration_webhooks_integration_idx ON integration_webhook_subscriptions (integration_id);

CREATE TABLE IF NOT EXISTS oauth_pending_states (
  state_hash TEXT PRIMARY KEY,
  nonce_hash TEXT NOT NULL,
  provider TEXT NOT NULL,
  account_name TEXT DEFAULT '',
  initiated_by TEXT DEFAULT '',
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS oauth_pending_states_exp_idx ON oauth_pending_states (expires_at);

-- -----------------------------------------------------------------------------
-- 8. NATIVE AUTOMATION ENGINE v2 (Upgrades v1 automation_workflows cleanly)
-- -----------------------------------------------------------------------------
ALTER TABLE automation_workflows ADD COLUMN IF NOT EXISTS slug TEXT;
UPDATE automation_workflows SET slug = 'wf-' || substr(id::text, 1, 8) WHERE slug IS NULL;
ALTER TABLE automation_workflows ALTER COLUMN slug SET NOT NULL;
DO $$ BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'automation_workflows_slug_unique'
  ) THEN
    ALTER TABLE automation_workflows ADD CONSTRAINT automation_workflows_slug_unique UNIQUE (slug);
  END IF;
END $$;
ALTER TABLE automation_workflows ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'draft';
ALTER TABLE automation_workflows ADD COLUMN IF NOT EXISTS is_template BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE automation_workflows ADD COLUMN IF NOT EXISTS is_ai_powered BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE automation_workflows ADD COLUMN IF NOT EXISTS version INTEGER NOT NULL DEFAULT 1;
ALTER TABLE automation_workflows ADD COLUMN IF NOT EXISTS tags JSONB NOT NULL DEFAULT '[]'::jsonb;
ALTER TABLE automation_workflows ADD COLUMN IF NOT EXISTS settings JSONB NOT NULL DEFAULT '{}'::jsonb;
ALTER TABLE automation_workflows ADD COLUMN IF NOT EXISTS last_run_at TIMESTAMPTZ;
ALTER TABLE automation_workflows ADD COLUMN IF NOT EXISTS last_run_status TEXT DEFAULT '';
ALTER TABLE automation_workflows ADD COLUMN IF NOT EXISTS run_count INTEGER NOT NULL DEFAULT 0;
ALTER TABLE automation_workflows ADD COLUMN IF NOT EXISTS success_count INTEGER NOT NULL DEFAULT 0;
ALTER TABLE automation_workflows ADD COLUMN IF NOT EXISTS failure_count INTEGER NOT NULL DEFAULT 0;
ALTER TABLE automation_workflows ADD COLUMN IF NOT EXISTS created_by TEXT DEFAULT 'owner';
ALTER TABLE automation_workflows ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ;
CREATE INDEX IF NOT EXISTS automation_workflows_category_idx ON automation_workflows (category);
CREATE INDEX IF NOT EXISTS automation_workflows_status_idx ON automation_workflows (status);
CREATE INDEX IF NOT EXISTS automation_workflows_trigger_idx ON automation_workflows (trigger_event);

CREATE TABLE IF NOT EXISTS automation_nodes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  workflow_id UUID NOT NULL REFERENCES automation_workflows(id) ON DELETE CASCADE,
  node_key TEXT NOT NULL,
  node_type TEXT NOT NULL,
  category TEXT NOT NULL,
  label TEXT NOT NULL,
  position_x INTEGER NOT NULL DEFAULT 100,
  position_y INTEGER NOT NULL DEFAULT 100,
  config JSONB NOT NULL DEFAULT '{}'::jsonb,
  connected_account_id UUID,
  is_disabled BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS automation_nodes_wf_key_idx ON automation_nodes (workflow_id, node_key);
CREATE INDEX IF NOT EXISTS automation_nodes_wf_idx ON automation_nodes (workflow_id);

CREATE TABLE IF NOT EXISTS automation_connections (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  workflow_id UUID NOT NULL REFERENCES automation_workflows(id) ON DELETE CASCADE,
  source_node_key TEXT NOT NULL,
  target_node_key TEXT NOT NULL,
  source_handle TEXT NOT NULL DEFAULT 'default',
  target_handle TEXT NOT NULL DEFAULT 'default',
  label TEXT DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS automation_connections_wf_idx ON automation_connections (workflow_id);

CREATE TABLE IF NOT EXISTS automation_triggers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  workflow_id UUID NOT NULL REFERENCES automation_workflows(id) ON DELETE CASCADE,
  trigger_type TEXT NOT NULL,
  event_name TEXT NOT NULL,
  filter_config JSONB NOT NULL DEFAULT '{}'::jsonb,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS automation_triggers_event_idx ON automation_triggers (event_name, is_active);

CREATE TABLE IF NOT EXISTS automation_workflow_versions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  workflow_id UUID NOT NULL REFERENCES automation_workflows(id) ON DELETE CASCADE,
  version INTEGER NOT NULL,
  snapshot JSONB NOT NULL,
  change_summary TEXT DEFAULT '',
  created_by TEXT DEFAULT 'owner',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS automation_wf_versions_unique_idx ON automation_workflow_versions (workflow_id, version);

CREATE TABLE IF NOT EXISTS automation_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_key TEXT NOT NULL UNIQUE,
  event_name TEXT NOT NULL,
  source_module TEXT NOT NULL DEFAULT 'crm',
  entity_type TEXT DEFAULT '',
  entity_id TEXT DEFAULT '',
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  status TEXT NOT NULL DEFAULT 'pending',
  error_message TEXT DEFAULT '',
  processed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS automation_events_status_idx ON automation_events (status, created_at);
CREATE INDEX IF NOT EXISTS automation_events_name_idx ON automation_events (event_name);

CREATE TABLE IF NOT EXISTS automation_executions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  workflow_id UUID NOT NULL REFERENCES automation_workflows(id) ON DELETE CASCADE,
  event_id UUID,
  trigger_source TEXT NOT NULL DEFAULT 'event',
  idempotency_key TEXT UNIQUE,
  status TEXT NOT NULL DEFAULT 'pending',
  workflow_version INTEGER NOT NULL DEFAULT 1,
  input_payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  output_summary JSONB NOT NULL DEFAULT '{}'::jsonb,
  error_message TEXT DEFAULT '',
  duration_ms INTEGER NOT NULL DEFAULT 0,
  started_at TIMESTAMPTZ,
  finished_at TIMESTAMPTZ,
  triggered_by TEXT DEFAULT 'system',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE automation_executions ADD COLUMN IF NOT EXISTS workflow_version INTEGER NOT NULL DEFAULT 1;
CREATE INDEX IF NOT EXISTS automation_executions_wf_idx ON automation_executions (workflow_id, created_at);
CREATE INDEX IF NOT EXISTS automation_executions_status_idx ON automation_executions (status, created_at);

CREATE TABLE IF NOT EXISTS automation_execution_steps (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  execution_id UUID NOT NULL REFERENCES automation_executions(id) ON DELETE CASCADE,
  node_key TEXT NOT NULL,
  node_label TEXT NOT NULL,
  node_type TEXT NOT NULL,
  step_order INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'pending',
  input_data JSONB NOT NULL DEFAULT '{}'::jsonb,
  output_data JSONB NOT NULL DEFAULT '{}'::jsonb,
  error_message TEXT DEFAULT '',
  duration_ms INTEGER NOT NULL DEFAULT 0,
  attempt INTEGER NOT NULL DEFAULT 1,
  started_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  finished_at TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS automation_steps_exec_idx ON automation_execution_steps (execution_id, step_order);

CREATE TABLE IF NOT EXISTS automation_job_queue (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  job_type TEXT NOT NULL DEFAULT 'run_workflow',
  workflow_id UUID,
  event_id UUID,
  execution_id UUID,
  idempotency_key TEXT UNIQUE,
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  status TEXT NOT NULL DEFAULT 'pending',
  attempts INTEGER NOT NULL DEFAULT 0,
  max_attempts INTEGER NOT NULL DEFAULT 3,
  available_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  locked_at TIMESTAMPTZ,
  locked_by TEXT DEFAULT '',
  last_error TEXT DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS automation_jobs_status_avail_idx ON automation_job_queue (status, available_at);
CREATE INDEX IF NOT EXISTS automation_jobs_locked_idx ON automation_job_queue (locked_at) WHERE status = 'processing';

CREATE TABLE IF NOT EXISTS automation_schedules (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  workflow_id UUID NOT NULL REFERENCES automation_workflows(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  interval_minutes INTEGER NOT NULL DEFAULT 60,
  cron_expression TEXT DEFAULT '',
  timezone TEXT NOT NULL DEFAULT 'Asia/Kolkata',
  is_active BOOLEAN NOT NULL DEFAULT false,
  next_run_at TIMESTAMPTZ,
  last_run_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS automation_schedules_due_idx ON automation_schedules (is_active, next_run_at);

CREATE TABLE IF NOT EXISTS automation_credentials (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  provider TEXT NOT NULL,
  ciphertext TEXT NOT NULL,
  iv TEXT NOT NULL,
  auth_tag TEXT NOT NULL,
  key_version INTEGER NOT NULL DEFAULT 1,
  masked_preview TEXT DEFAULT '',
  created_by TEXT DEFAULT 'owner',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- -----------------------------------------------------------------------------
-- 9. MCP SERVER, EXTERNAL MCP SERVERS & AI AGENTS
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS mcp_servers (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL DEFAULT 'Vectora CRM MCP Server',
  version TEXT NOT NULL DEFAULT '1.0.0',
  protocol_version TEXT NOT NULL DEFAULT '2025-03-26',
  endpoint_path TEXT NOT NULL DEFAULT '/api/v1/mcp/rpc',
  auth_method TEXT NOT NULL DEFAULT 'bearer_token',
  is_enabled BOOLEAN NOT NULL DEFAULT true,
  rate_limit_per_minute INTEGER NOT NULL DEFAULT 60,
  require_approval_for_writes BOOLEAN NOT NULL DEFAULT true,
  updated_by TEXT DEFAULT 'owner',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS mcp_clients (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  description TEXT DEFAULT '',
  token_prefix TEXT NOT NULL,
  token_hash TEXT NOT NULL UNIQUE,
  status TEXT NOT NULL DEFAULT 'pending',
  allowed_tools JSONB NOT NULL DEFAULT '[]'::jsonb,
  allowed_resources JSONB NOT NULL DEFAULT '["crm://schema","crm://services"]'::jsonb,
  allowed_account_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
  rate_limit_per_minute INTEGER NOT NULL DEFAULT 60,
  expires_at TIMESTAMPTZ,
  last_used_at TIMESTAMPTZ,
  approved_at TIMESTAMPTZ,
  revoked_at TIMESTAMPTZ,
  created_by TEXT DEFAULT 'owner',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE mcp_clients ADD COLUMN IF NOT EXISTS expires_at TIMESTAMPTZ;
CREATE INDEX IF NOT EXISTS mcp_clients_hash_idx ON mcp_clients (token_hash);
CREATE INDEX IF NOT EXISTS mcp_clients_status_idx ON mcp_clients (status);

CREATE TABLE IF NOT EXISTS mcp_tools (
  name TEXT PRIMARY KEY,
  display_name TEXT NOT NULL,
  category TEXT NOT NULL,
  integration_id TEXT,
  description TEXT NOT NULL,
  input_schema JSONB NOT NULL DEFAULT '{}'::jsonb,
  is_write_action BOOLEAN NOT NULL DEFAULT false,
  requires_approval BOOLEAN NOT NULL DEFAULT false,
  is_enabled BOOLEAN NOT NULL DEFAULT true,
  call_count INTEGER NOT NULL DEFAULT 0,
  last_called_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS mcp_tools_category_idx ON mcp_tools (category);

CREATE TABLE IF NOT EXISTS mcp_execution_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  client_id UUID,
  client_name TEXT DEFAULT 'unknown',
  method TEXT NOT NULL,
  tool_name TEXT DEFAULT '',
  status TEXT NOT NULL DEFAULT 'success',
  input_summary JSONB NOT NULL DEFAULT '{}'::jsonb,
  output_summary TEXT DEFAULT '',
  error_message TEXT DEFAULT '',
  duration_ms INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS mcp_logs_created_idx ON mcp_execution_logs (created_at);
CREATE INDEX IF NOT EXISTS mcp_logs_tool_idx ON mcp_execution_logs (tool_name);

CREATE TABLE IF NOT EXISTS external_mcp_servers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  endpoint_url TEXT NOT NULL,
  transport TEXT NOT NULL DEFAULT 'streamable_http',
  auth_type TEXT NOT NULL DEFAULT 'none',
  secret_ciphertext TEXT DEFAULT '',
  secret_iv TEXT DEFAULT '',
  secret_auth_tag TEXT DEFAULT '',
  masked_preview TEXT DEFAULT '',
  status TEXT NOT NULL DEFAULT 'not_connected',
  cached_tools JSONB NOT NULL DEFAULT '[]'::jsonb,
  is_enabled BOOLEAN NOT NULL DEFAULT true,
  last_ping_at TIMESTAMPTZ,
  last_error TEXT DEFAULT '',
  created_by TEXT DEFAULT 'owner',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS external_mcp_servers_status_idx ON external_mcp_servers (status);

CREATE TABLE IF NOT EXISTS ai_agents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  slug TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  description TEXT DEFAULT '',
  purpose TEXT DEFAULT '',
  model TEXT NOT NULL DEFAULT 'gemini-helium',
  system_instructions TEXT NOT NULL DEFAULT '',
  mcp_client_id UUID,
  memory_enabled BOOLEAN NOT NULL DEFAULT true,
  knowledge_sources JSONB NOT NULL DEFAULT '["knowledge_base","crm_snapshot"]'::jsonb,
  require_approval_high_impact BOOLEAN NOT NULL DEFAULT true,
  is_enabled BOOLEAN NOT NULL DEFAULT true,
  run_count INTEGER NOT NULL DEFAULT 0,
  last_run_at TIMESTAMPTZ,
  last_error TEXT DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS ai_agents_enabled_idx ON ai_agents (is_enabled);

CREATE TABLE IF NOT EXISTS ai_agent_tool_permissions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  agent_id UUID NOT NULL REFERENCES ai_agents(id) ON DELETE CASCADE,
  tool_name TEXT NOT NULL,
  is_allowed BOOLEAN NOT NULL DEFAULT true,
  requires_approval BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS ai_agent_tool_unique_idx ON ai_agent_tool_permissions (agent_id, tool_name);

-- -----------------------------------------------------------------------------
-- 10. SYSTEM BACKUPS REGISTRY
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS system_backups (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  version TEXT NOT NULL,
  backup_type TEXT NOT NULL DEFAULT 'database_snapshot',
  file_name TEXT NOT NULL,
  file_path TEXT NOT NULL,
  size_bytes INTEGER NOT NULL DEFAULT 0,
  sha256 TEXT NOT NULL,
  tables_count INTEGER NOT NULL DEFAULT 0,
  rows_count INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'verified',
  created_by TEXT DEFAULT 'owner',
  verified_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS system_backups_created_idx ON system_backups (created_at);

-- -----------------------------------------------------------------------------
-- 11. HIGH-SCALE PERFORMANCE INDEXES (10,000+ CRM RECORD BENCHMARK READY)
-- -----------------------------------------------------------------------------
CREATE INDEX IF NOT EXISTS leads_active_created_idx ON leads (created_at DESC) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS leads_name_trgm_idx ON leads USING gin (full_name gin_trgm_ops);
CREATE INDEX IF NOT EXISTS leads_email_trgm_idx ON leads USING gin (email gin_trgm_ops);
CREATE INDEX IF NOT EXISTS leads_company_trgm_idx ON leads USING gin (company_name gin_trgm_ops);
CREATE INDEX IF NOT EXISTS clients_active_created_idx ON clients (created_at DESC) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS clients_name_trgm_idx ON clients USING gin (full_name gin_trgm_ops);
CREATE INDEX IF NOT EXISTS contacts_active_created_idx ON contacts (created_at DESC) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS contacts_name_trgm_idx ON contacts USING gin (full_name gin_trgm_ops);
CREATE INDEX IF NOT EXISTS companies_name_trgm_idx ON companies USING gin (name gin_trgm_ops);
CREATE INDEX IF NOT EXISTS deals_active_stage_idx ON deals (stage, created_at DESC) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS deals_lead_idx ON deals (lead_id);
CREATE INDEX IF NOT EXISTS tasks_active_status_idx ON tasks (status, due_date) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS tasks_lead_idx ON tasks (lead_id);
CREATE INDEX IF NOT EXISTS meetings_lead_idx ON meetings (lead_id);
CREATE INDEX IF NOT EXISTS meetings_client_idx ON meetings (client_id);
CREATE INDEX IF NOT EXISTS comms_lead_idx ON communications (lead_id);
CREATE INDEX IF NOT EXISTS projects_active_status_idx ON projects (status, created_at DESC) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS invoices_active_status_idx ON invoices (payment_status, due_date) WHERE deleted_at IS NULL;

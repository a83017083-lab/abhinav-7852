# Project Titan OS — Database Schema Documentation

**Engine:** PostgreSQL 16 (with `pg_trgm` extension for fast substring/fuzzy search)  
**ORM:** Drizzle ORM (`src/db/schema.ts`)  
**Migrations:** `docs/migrations/001_supabase_postgres.sql`, `docs/migrations/002_titan_os_schema.sql` executed idempotently by [`src/db/migrate.ts`](../src/db/migrate.ts).  
**Total Base Tables:** 78 tables verified live against PostgreSQL 16.16.

## Core Domains & Key Tables

### 1. Personal CRM Core
| Table | Key Columns & Purpose |
| --- | --- |
| `leads` | `id`, `lead_code` (unique), `full_name`, `email`, `phone`, `company_name`, `company_id` (FK -> `companies`), `status`, `source`, `priority`, `ai_qualification` (JSONB: `impactScore`, `temperature`, `summary`, `scoringSource`), `converted_client_id`, `merged_into_lead_id`, `deleted_at` (soft delete). Indexed on status/priority/created_at + trigram search support. |
| `companies` | `id`, `company_code` (unique), `name`, `domain`, `website`, `industry`, `size`, `annual_revenue`, `currency`, `email`, `phone`, `address`, `status`, `tags`, `notes`, `deleted_at`. |
| `contacts` | People linked to clients/companies (`company_id`, `client_id`, `full_name`, `email`, `phone`, `role_title`, `deleted_at`). |
| `clients` | Converted or direct clients (`client_code`, `full_name`, `company_name`, `company_id`, `status`, `billing_currency`, `deleted_at`). |
| `deals` | Sales pipeline opportunities (`deal_code`, `title`, `value`, `currency`, `stage`, `probability`, `company_id`, `client_id`, `lead_id`, `expected_close_date`, `deleted_at`). |
| `crm_custom_field_definitions` | Dynamic typed custom fields (`entity_type`, `field_key`, `label`, `field_type` enum, `options`, `required`, `is_active`, `display_order`). Unique `(entity_type, field_key)`. |
| `crm_custom_field_values` | Values per entity (`definition_id` FK cascade, `entity_type`, `entity_id`, `value` JSONB). Unique `(definition_id, entity_id)`. |
| `crm_notes` | Universal pinned/markdown notes (`entity_type`, `entity_id`, `body`, `pinned`, `author`, `deleted_at`). |
| `crm_follow_ups` | Follow-ups & reminders (`entity_type`, `entity_id`, `title`, `notes`, `priority`, `due_at`, `remind_at`, `status`, `completed_at`, `deleted_at`). |

### 2. Delivery, Finance & Operations
- `projects`, `services`, `tasks` (atomic JSONB `comments` append), `meetings`, `client_requests`, `team_members` (`capacity_hours_per_week`).
- `proposals`, `documents`, `invoices` (state machine + active-only `invoice_items`), `expenses`, `retainers`, `payments`.
- `campaigns`, `communications`, `knowledge_base_articles`, `content_drafts`, `notifications`.

### 3. Auth, Preferences, Security & Portfolio CMS
- `admin_users` / `crm_users`, `admin_sessions`, `activity_logs` / `audit_logs`, `sign_in_logs`.
- `user_preferences` (DB-backed theme, `dashboardLayout.hiddenOverviewWidgets`, saved filters — replaces legacy flat JSON file).
- `portfolio_settings` (`draft_content`, `published_content`, `draft_version`, `published_version`, `last_published_at`).
- `system_backups` (`version`, `backup_type`, `file_name`, `file_path`, `size_bytes`, `sha256`, `tables_count`, `rows_count`, `status`, `verified_at`, `created_by`).

### 4. AI Operating System & MCP
- `ai_conversations`, `ai_messages`, `ai_memories`, `ai_agents`, `ai_agent_tool_permissions`.
- `ai_action_proposals` (atomic compare-and-swap approval lock preventing TOCTOU double-execution: `status`: `pending_approval` -> `approved` | `rejected`, `decided_by`, `decided_at`, `decision_note`, `execution_result`).
- `mcp_servers`, `mcp_clients` (`token_hash`, `allowed_tools`, `auto_approve`), `mcp_tools`, `mcp_execution_logs`.
- `external_mcp_servers` (connected outbound MCP servers with encrypted auth headers).

### 5. Built-In Automation Engine (No n8n)
- `automation_workflows` (`slug`, `category`, `status`, `is_template`, `trigger_event`, `version`, `run_count`, `success_count`, `failure_count`, `deleted_at`).
- `automation_nodes` (`node_key`, `node_type`, `category`, `position_x`, `position_y`, `config`, `is_disabled`).
- `automation_connections` (`source_node_key`, `target_node_key`, `source_handle`, `target_handle`, `label`).
- `automation_workflow_versions` (immutable JSON snapshots for version history & rollback).
- `automation_triggers`, `automation_schedules` (cron expressions evaluated in target TZ, e.g., `Asia/Kolkata`).
- `automation_events`, `automation_executions`, `automation_execution_steps`.
- `automation_job_queue` (PostgreSQL `FOR UPDATE SKIP LOCKED` atomic worker queue, `idempotency_key` unique, `attempts`, `max_attempts`, `available_at`, `locked_at`, `status`: `pending` | `processing` | `completed` | `failed` | `dead_letter` | `cancelled`).

### 6. Integration Hub & OAuth Security
- `integration_accounts`, `integration_credentials` (AES-256-GCM ciphertext, IV, authTag, `key_version` — zero plaintext secrets).
- `integration_permissions`, `integration_activity_logs`, `integration_webhook_subscriptions`.
- `oauth_pending_states` (DB-persisted single-use CSRF `state_hash` + cookie `nonce_hash`, SHA-256 hex).

## Migration Safety & Soft Deletes
- Migrations are strictly **additive & idempotent** (`CREATE TABLE IF NOT EXISTS`, `CREATE INDEX IF NOT EXISTS`). Verified twice in CI against PostgreSQL 16.
- Critical CRM entities use `deleted_at` soft deletes so records can be audited or recovered without destructive `DROP`/`DELETE`.

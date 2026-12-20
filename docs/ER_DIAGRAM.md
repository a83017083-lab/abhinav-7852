# Database Entity-Relationship Diagram

Database: **PostgreSQL** (Cloud SQL `ai-studio-2423e335`, region `asia-southeast1`)  
Schema source of truth: `src/db/schema.ts` (31 tables, Drizzle ORM)  
Standalone DDL: `docs/migrations/001_supabase_postgres.sql`

```mermaid
erDiagram
    admin_users ||--o{ admin_sessions : "has"
    leads ||--o{ lead_notes : "has"
    leads ||--o{ clients : "converts_to"
    leads ||--o{ contacts : "references"
    leads ||--o{ deals : "feeds"
    leads ||--o{ tasks : "links"
    leads ||--o{ meetings : "schedules"
    leads ||--o{ communications : "logs"
    leads ||--o{ proposals : "drafts"

    clients ||--o{ contacts : "has"
    clients ||--o{ deals : "owns"
    clients ||--o{ projects : "commissions"
    clients ||--o{ tasks : "links"
    clients ||--o{ meetings : "attends"
    clients ||--o{ communications : "receives"
    clients ||--o{ proposals : "receives"
    clients ||--o{ invoices : "billed"
    clients ||--o{ documents : "owns"

    projects ||--o{ project_milestones : "tracks"
    projects ||--o{ project_media : "stores"
    projects ||--o{ tasks : "contains"
    projects ||--o{ meetings : "discusses"
    projects ||--o{ proposals : "links"
    projects ||--o{ invoices : "bills"
    projects ||--o{ documents : "attaches"

    email_templates ||--o{ communications : "renders"
    invoices ||--o{ invoice_items : "contains"
    automation_workflows ||--o{ webhook_events : "emits"

    portfolio_settings {
        text id PK
        jsonb draft_content
        jsonb published_content
        int draft_version
        int published_version
    }
    admin_users {
        uuid id PK
        text username UK
        text password_hash
        text totp_secret
    }
    leads {
        uuid id PK
        text lead_code UK
        text email
        text status
        text priority
        jsonb ai_qualification
    }
    clients {
        uuid id PK
        text client_code UK
        uuid source_lead_id FK
        text status
    }
    projects {
        uuid id PK
        text slug UK
        uuid client_id FK
        text status
        int progress_percent
    }
    invoices {
        uuid id PK
        text invoice_number UK
        uuid client_id FK
        numeric total
        text payment_status
        boolean verified_by_owner
    }
    automation_workflows {
        uuid id PK
        text name
        text trigger_event
        text webhook_url
        text connection_status
        boolean is_enabled
    }
    webhook_events {
        uuid id PK
        uuid workflow_id FK
        text idempotency_key UK
        text status
    }
    api_keys {
        uuid id PK
        text key_prefix
        text key_hash UK
        jsonb scopes
    }
```

## Foreign Key Cascade Rules

| Child Table | Column | Parent Table | `ON DELETE` |
|---|---|---|---|
| `admin_sessions` | `admin_user_id` | `admin_users` | `CASCADE` |
| `lead_notes` | `lead_id` | `leads` | `CASCADE` |
| `clients` | `source_lead_id` | `leads` | `SET NULL` |
| `contacts` | `client_id` / `lead_id` | `clients` / `leads` | `SET NULL` |
| `deals` | `client_id` / `lead_id` | `clients` / `leads` | `SET NULL` |
| `projects` | `client_id` | `clients` | `SET NULL` |
| `project_milestones` | `project_id` | `projects` | `CASCADE` |
| `project_media` | `project_id` | `projects` | `CASCADE` |
| `tasks` | `client_id` / `project_id` / `lead_id` | `clients` / `projects` / `leads` | `SET NULL` |
| `meetings` | `client_id` / `lead_id` / `project_id` | `clients` / `leads` / `projects` | `SET NULL` |
| `communications` | `client_id` / `lead_id` / `template_id` | `clients` / `leads` / `email_templates` | `SET NULL` |
| `proposals` | `client_id` / `lead_id` / `project_id` | `clients` / `leads` / `projects` | `SET NULL` |
| `invoices` | `client_id` / `project_id` | `clients` / `projects` | `SET NULL` |
| `invoice_items` | `invoice_id` | `invoices` | `CASCADE` |
| `documents` | `client_id` / `project_id` | `clients` / `projects` | `SET NULL` |
| `webhook_events` | `workflow_id` | `automation_workflows` | `SET NULL` |

## Soft Deletes
Primary business tables (`leads`, `clients`, `contacts`, `deals`, `projects`, `tasks`, `proposals`, `invoices`, `documents`, `services`) include a nullable `deleted_at TIMESTAMPTZ` column so accidental deletions preserve history and foreign-key integrity.

# Project Titan OS — System Architecture & Audit Blueprint

**Repository:** `a83017083-lab/abhinav-7852`  
**Backup Reference:** Git tag `pre-titan-os-backup` / branch `backup/pre-titan-os` (`df0bb96`)  
**Target Branch:** `feat/titan-os`  
**Date:** 2026-12-27

---

## 1. Executive Summary

Project Titan OS transforms the existing Abhinav Kumar Portfolio + Private Admin Console + Personal CRM + Native Automation Platform into a hardened, scalable, PostgreSQL-backed AI Operating System with:

- **Unified PostgreSQL 16 Schema (v2.0)**: Closes the 33-table drift between `src/db/schema.ts` and `docs/migrations/001_supabase_postgres.sql`, adds `companies`, `crm_custom_field_definitions`, `crm_custom_field_values`, `crm_notes`, `crm_follow_ups`, `crm_pipelines`, `crm_pipeline_stages`, `automation_workflow_versions`, `external_mcp_servers`, `oauth_pending_states`, `auth_rate_limits`, `user_preferences`, `system_backups`, and `schema_migrations`, plus `pg_trgm` trigram and composite indexes for 10,000+ record scale.
- **Zero-Trust Security & Fail-Closed RBAC**: Eliminates fail-open role elevation, enforces module RBAC on `/api/admin/*` and `/api/v1/*`, persists revocable sessions with `token_version` in `admin_sessions`, uses `req.ip` + per-account rate limiting/lockout, enforces CSRF consistently, blocks SSRF including DNS rebinding and transition IPv6 ranges, hardens secret redaction & separated AES-256-GCM vault keys, and eliminates MCP client-controlled approval bypasses and AI cross-user memory injection.
- **Real Central AI Operating System**: Multi-turn context, entity loading, strict SQL aggregations (accurate at 10,000+ records, currency-grouped), tool-calling loop, external MCP server client connections, approval-gated atomic transaction execution across all CRM action types, and full execution audit trails.
- **Internal Automation Engine v2**: True `if_condition` / `switch` edge branching, bounded `loop` (`for_each`) execution, isolated JS sandbox (`vm` + worker thread with hard timeout & memory limit), configurable `http_request` with SSRF/retry/headers/body, real multi-provider AI nodes, generic `db_action` CRUD, real Gmail/Calendar/GitHub/Notion API connectors using decrypted vault tokens, `mcp_tool` invocation, `error_handler` boundaries, cron scheduling with timezone support, atomic workflow versioning & rollback, pause/resume/cancel controls, and **`FOR UPDATE SKIP LOCKED`** high-concurrency job queue worker with stale-lock recovery.
- **GitHub CI/CD & Container Deployment**: Production `Dockerfile`, `docker-compose.yml` (App + PostgreSQL 16 + Backup runner), GitHub Actions CI/CD workflow (`.github/workflows/titan-ci-cd.yml` running migrations, lint, typecheck, tests, builds, and publishing to GHCR), and updated Vercel configs.

---

## 2. High-Level Component Architecture

```mermaid
flowchart TD
    subgraph Clients["Frontend Applications"]
        PUB["Public Portfolio SPA (Vite + React 19)"]
        ADM["Titan OS Admin Console (admin-app / React 19)"]
        EXT["External MCP Clients / Webhooks"]
    end

    subgraph Edge["Express API & Security Middleware (server.ts)"]
        SEC["Security Headers, Request ID, CORS, Rate Limit, Raw-Body HMAC"]
        AUTH["Auth & Session Layer (bcrypt async + admin_sessions + tokenVersion + RBAC)"]
        SSRF["DNS-Verified SSRF Guard & Secret Redactor"]
    end

    subgraph Core["Backend Domain Services (src/server/)"]
        CRM["CRM Core & Extensions (Leads, Companies, Contacts, Clients, Deals, Notes, Follow-ups, Custom Fields, Pipelines)"]
        AI["Central AI OS (Tool Calling, Strict SQL Aggregates, Scoped Memory, Atomic Approvals)"]
        AUTO["Automation Engine v2 (DAG Branching, Loops, JS Sandbox, Cron, Versioning, SKIP LOCKED Queue)"]
        INT["Integrations Hub & Connectors (Gmail, Calendar, Drive, GitHub, Notion, OpenAI, Anthropic, Gemini, REST, Webhooks)"]
        MCP["MCP Server (Hardened) & External MCP Client Manager"]
        BKP["Backup & Disaster Recovery Service (Checksum, Symlink-Safe, DB Export/Verify)"]
    end

    subgraph Data["Persistence Layer"]
        PG["PostgreSQL 16 (Drizzle ORM + Versioned Migrations + pg_trgm Indexes)"]
        FS["Protected Media & Backup Storage"]
    end

    PUB --> SEC
    ADM --> SEC
    EXT --> SEC
    SEC --> AUTH
    AUTH --> CRM
    AUTH --> AI
    AUTH --> AUTO
    AUTH --> INT
    AUTH --> MCP
    AUTH --> BKP
    AUTO --> SSRF
    INT --> SSRF
    MCP --> SSRF
    CRM --> PG
    AI --> PG
    AUTO --> PG
    INT --> PG
    MCP --> PG
    BKP --> PG
    BKP --> FS
```

---

## 3. Data & Control Flows

### 3.1 Authentication, Session & RBAC Flow
1. Login validates credentials asynchronously via `bcryptjs`, checking per-IP (`req.ip`) and per-username lockout backed by `auth_rate_limits`. Dummy hash check prevents team username enumeration.
2. Successful login inserts a row into `admin_sessions` with `jti`, `admin_user_id`, `token_version`, `ip_address`, `user_agent`, and `expires_at`, and sets an HMAC-signed `httpOnly` cookie (`admin_session`).
3. Every protected request verifies HMAC signature, checks `admin_sessions` (not revoked/expired), verifies `admin_users.is_active === true` and `token_version` match, and enforces `normalizeCrmRole()` (fail-closed: `null` -> `403`).
4. Disabling a user, changing role, or resetting password increments `token_version` and revokes all active rows in `admin_sessions`.

### 3.2 AI OS Approval-Gated Execution Flow
1. User sends a message with `conversationId`, `contextModule`, and optional `contextEntityType`/`contextEntityId`.
2. Backend loads **role-scoped** SQL aggregations (`COUNT`/`SUM` grouped by currency), recent conversation turns, authorized memories (never mixing untrusted non-owner `user`-scoped items into Owner system prompt), and optional tool calls.
3. Read queries execute directly via verified SQL/MCP read tools; write intents generate a row in `ai_action_proposals` (`status: 'pending_approval'`).
4. Approval executes inside `db.transaction()` using an atomic compare-and-swap (`UPDATE ... SET status = 'executing' WHERE id = $1 AND status = 'pending_approval' RETURNING *`), preventing TOCTOU double execution and self-approval.

### 3.3 Automation Engine v2 Concurrent Execution Flow
1. Events publish idempotently into `automation_events` and enqueue rows in `automation_job_queue` referencing active non-template workflows (plus matching outgoing webhooks).
2. The worker claims batches atomically using PostgreSQL `FOR UPDATE SKIP LOCKED`, increments `attempts` in SQL, and recovers stale locks older than 2 minutes.
3. Each workflow executes node-by-node honoring `if_condition` / `switch` edge handles (`true`/`false`/case), bounded `loop` iterations, isolated JS sandbox (`vm` + `worker_threads` with hard timeout/memory cap), `error_handler` boundaries, mid-run cancellation checks, and secret redaction on step logs.
4. Failures apply exponential backoff up to `maxAttempts`, moving exhausted jobs to `dead_letter` (with manual replay support).

---

## 4. Baseline Audit Summary (Pre-Titan OS)

Key findings identified during Phase 1 Deep Codebase Intelligence:
- **Critical Security**: Fail-open `normalizeCrmRole()`; missing RBAC checks on `/api/admin/*`; MCP client-controlled `_approved` bypass & fail-open empty `allowedTools`; cross-user AI memory prompt injection; spoofable `X-Forwarded-For` rate limits; Bearer/CSRF mismatch; `verifiedByOwner` / `ownerApprovedAt` body-field bypasses; SSRF missing DNS/transition-IPv6 checks; unrevokable in-memory sessions; ephemeral/reused encryption keys; Google `tokeninfo` missing `aud` validation & raw query string token.
- **Schema & Persistence**: `001_supabase_postgres.sql` missing 33 tables & incompatible with `automation_workflows`; zero `db.transaction()` calls; flat-file CMS split-brain; no pagination across CRM list routes; pool saturation (`max: 10` vs 18 concurrent dashboard queries).
- **Broken/Missing Features**: Stubbed `connected_app_action`, `mcp_tool`, and 7 MCP integration tools; non-branching `if_condition`/`switch`; no loops, JS sandbox, workflow version history/rollback, cron parser, `companies`, `custom_fields`, universal `notes`, `follow_ups`, `pipelines`, external MCP clients, or real-time system health.
- **Frontend**: `onToast` swallowing error severity; `App.tsx` losing CMS drafts on reload; `WorkflowCanvasEditor` JSON edit wipe & failed-step icon bug; unauthenticated `apiBaseUrl` localStorage hijack risk; hardcoded currency labels & `gemini-helium-deep`; missing Companies/Custom Fields/Follow-Ups UIs and customizable dashboard widgets.

---

## 5. Preservation Guarantees

All existing working modules are preserved:
- Public portfolio design, animations, resume button, credentials, `ProjectCoverflowSlider`, `TrainWindowJourney`, `SystemsAndNotesSection`, `ClientEstimatorSection`, live GitHub stats, `/api/evaluate-inquiry` Gemini Decision 1 integration.
- Private Admin Panel cookie-based auth, Leads 9-stage Kanban/List/AI scoring/merge/CSV, Analytics Studio & SVG `Charts`, Reports Center, Portfolio CMS & Media Library & Visitor Preview, Theme Center (9 presets), Integrations Hub catalog & OAuth popup flow, MCP Server registry, Client Requests, Team Directory, Proposals/Invoices/Retainers/Expenses, and Backup Center v1.0.0 archives.

---

## 6. Deployment Topology

- **Local / Self-Hosted**: `docker compose up --build` (Express API + served portfolio + `/admin-console/` + PostgreSQL 16 + automated daily backup container).
- **GitHub CI/CD**: `.github/workflows/titan-ci-cd.yml` runs migrations, lint, typecheck, full tests against a live PostgreSQL 16 service container, production builds, and publishes container images to GHCR on `main`.
- **Split Cloud / Vercel**: Root portfolio (`vercel.json`) + standalone `admin-app/` (`admin-app/vercel.json`) connected to the Dockerized Express backend + Cloud SQL / Supabase PostgreSQL with `DISABLE_ADMIN_PREVIEW=true` and `ADMIN_ORIGIN` set.

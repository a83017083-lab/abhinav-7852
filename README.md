# Abhinav Kumar — Portfolio, Private Admin Panel, Personal CRM & Native Automation OS

A production-grade, single-owner business operating system connecting:
1. **Public Portfolio Website** (root Vite + React 19 SPA)
2. **Private Admin Panel & Personal CRM** (`admin-app/` — separate React + Tailwind application served at `/admin-console/` in preview or hosted on its own private domain in production)
3. **Shared Express Backend & REST API v1** (`server.ts`, `src/server/*`)
4. **PostgreSQL Database** (Cloud SQL `ai-studio-2423e335`, 31 normalized tables via Drizzle ORM + standalone Supabase-compatible SQL migration)

---

## Architecture Summary

- **Public Frontend:** `/` — preserves Abhinav Kumar's design, animations, Resume download footer button, Credentials (Experience, Skills, Certifications, Achievements), and Contact form.
- **Private Admin Console:** `/admin-console/` (set `DISABLE_ADMIN_PREVIEW=true` when hosting `admin-app/dist` on a separate origin such as `https://admin.yourdomain.com`).
- **Authentication:** Username + Password (`bcryptjs` 12 rounds) + RFC 6238 TOTP 2FA + 8 one-time recovery codes + lockout + rate limiting + HMAC-signed `httpOnly` session cookies. No public sign-up.
- **API v1, MCP & Webhooks:** `/api/v1/*` with OpenAPI 3.1 (`/api/v1/openapi.json`), Streamable HTTP MCP Server (`/api/v1/mcp/rpc`, `/mcp`), SHA-256 hashed scoped API keys (`ak_live_...`, `mcp_live_...`), HMAC-SHA256 webhook signatures, idempotency keys, and SSRF validation on outbound HTTP requests.
- **Backups:** Owner-authenticated `/api/v1/backups` endpoint (listing, SHA-256 verification, safe artifact downloads) + `backups/v1.0.0/` packages.

---

## Quick Start (Local Development)

```bash
# 1. Install dependencies (legacy-peer-deps avoids vite 8 / esbuild peer conflict)
npm install --legacy-peer-deps

# 2. Configure environment variables
cp .env.example .env
# Fill in SQL_HOST, SQL_DB_NAME, SQL_USER, SQL_PASSWORD, ADMIN_SESSION_SECRET, GEMINI_API_KEY

# 3. Apply PostgreSQL schema (Drizzle or raw SQL)
psql -h "$SQL_HOST" -U "$SQL_USER" -d "$SQL_DB_NAME" -f docs/migrations/001_supabase_postgres.sql

# 4. Run dev server (serves portfolio + API + /admin-console/)
npm run dev
```

---

## Build & Test Commands

```bash
# Unit tests (auth, CMS helpers, CRM helpers, security)
npx tsx --test src/server/*.test.ts src/utils/*.test.ts

# TypeScript check
npm run lint
npx tsc -p admin-app/tsconfig.json --noEmit

# Production build (public portfolio)
npm run build

# Start production server
NODE_ENV=production npm start
```

---

## Separate Production Deployment

1. **Backend + Public Portfolio:** Deploy root app with `npm run build` and `npm start` (on a Node host such as Render, Railway, Fly.io, Cloud Run, or a VPS). Set `DISABLE_ADMIN_PREVIEW=true` and `ADMIN_ORIGIN=https://admin.yourdomain.com`. If deploying the public frontend statically on Vercel (`vercel.json`), set `VITE_API_BASE_URL=https://api.yourdomain.com` pointing to the hosted Express backend (since `/api/*` is excluded from the SPA rewrite).
2. **Private Admin Panel:** `admin-app/` is now self-contained (includes `firebase` and its local `src/lib/firebase-applet-config.json`). Install inside `admin-app/`, set `VITE_API_BASE_URL=https://api.yourdomain.com`, build with `npm run build`, and deploy `admin-app/dist` to its own private URL/project.
3. **Database (Cloud SQL, Supabase, or Neon):** Apply `docs/migrations/001_supabase_postgres.sql` (fresh DB or idempotent full sync for all 63 tables) or `docs/migrations/002_sync_all_63_tables.sql` (upgrade from legacy 31-table v1.0.0 schema). Supports either discrete `SQL_HOST`/`SQL_PORT`/`SQL_DB_NAME`/`SQL_USER`/`SQL_PASSWORD`/`SQL_SSL` variables or a single `DATABASE_URL` URI. Never expose DB credentials in `VITE_*` variables.

---

## Pending External Integrations (Honest Status)

All external integrations display **"Pending config"** inside the Admin Panel until their environment variables/webhook URLs are provided:

| Integration | Required Env Variables |
|---|---|
| Google Gemini AI | `GEMINI_API_KEY` |
| Native Automation Vault | `INTEGRATION_VAULT_KEY` / `AUTOMATION_CREDENTIALS_KEY` |
| Third-Party OAuth Providers | `GITHUB_*`, `NOTION_*`, `SLACK_*`, `DISCORD_*`, `ZOOM_*`, `CALENDLY_*`, `DROPBOX_*`, `ONEDRIVE_*` |
| Email (Resend or SMTP) | `RESEND_API_KEY` or `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM` |
| WhatsApp Cloud API | `WHATSAPP_ACCESS_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_VERIFY_TOKEN` |
| Payments (Razorpay / Stripe) | `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET` or `STRIPE_SECRET_KEY` |
| Object Storage | `STORAGE_ENDPOINT`, `STORAGE_BUCKET`, `STORAGE_ACCESS_KEY_ID`, `STORAGE_SECRET_ACCESS_KEY` |

---

## Backup & Disaster Recovery

Versioned backup archives live in `backups/v1.0.0/` and include:
- `ABHINAV_ADMIN_PANEL_COMPLETE_SOURCE_CODE.zip`
- `ABHINAV_ADMIN_PANEL_PROJECT_BACKUP.zip` (8-folder structured package)
- `ABHINAV_ADMIN_PANEL_COMPLETE_DOCUMENTATION.pdf`, `SYSTEM_ARCHITECTURE.pdf`, `API_DOCUMENTATION.pdf`
- `schema.sql`, `openapi.json`, `postman_collection.json`, `.env.example`, `RESTORE_GUIDE.md`, `BACKUP_MANIFEST.json`, `VERIFICATION_REPORT.md`

See `backups/v1.0.0/RESTORE_GUIDE.md` for full 13-step recovery instructions.

# Complete 13-Step Disaster Recovery & Restore Guide (v1.0.0)

1. **Download Backup:** Obtain `ABHINAV_ADMIN_PANEL_COMPLETE_SOURCE_CODE.zip` and `ABHINAV_ADMIN_PANEL_PROJECT_BACKUP.zip`.
2. **Verify Checksums:** Compare SHA-256 hashes against `BACKUP_MANIFEST.json`.
3. **Extract Project:** Unzip source archive into a clean directory.
4. **Install Dependencies:** Run `npm install --legacy-peer-deps`.
5. **Configure Environment:** Copy `.env.example` to `.env` and fill in fresh production secrets (never reuse compromised keys).
6. **Connect Database:** Provision PostgreSQL (Cloud SQL or Supabase) and set `SQL_HOST`, `SQL_DB_NAME`, `SQL_USER`, `SQL_PASSWORD`.
7. **Apply Database Migrations:** Execute `psql -f docs/migrations/001_supabase_postgres.sql` (or push via Drizzle Kit). Restore live data dump separately if available.
8. **Start Backend & Portfolio:** Run `npm run dev` (or `npm run build && NODE_ENV=production npm start`).
9. **Build Admin Panel:** Build `admin-app/` separately for production hosting.
10. **Test API Connections:** Verify `GET /api/health`, `GET /api/v1/openapi.json`, and `GET /api/site-content`.
11. **Verify Authentication:** Complete first-run Vault setup (or restore static credentials), enroll TOTP Authenticator 2FA, and verify session cookie login.
12. **Reconnect n8n Workflows:** Rotate/generate fresh scoped API keys in Admin Panel -> API Management, update n8n HTTP Request nodes, and test webhook deliveries.
13. **Verify Public Portfolio & Deploy:** Confirm homepage, Credentials, Contact inquiry -> Lead capture bridge, Resume download, and Admin CMS Draft -> Publish workflow before switching DNS.

## External Credentials Requiring Manual Re-configuration
- `GEMINI_API_KEY`
- `ADMIN_SESSION_SECRET`
- `N8N_WEBHOOK_BASE_URL` & `N8N_WEBHOOK_SECRET`
- `RESEND_API_KEY` or `SMTP_*`
- `WHATSAPP_ACCESS_TOKEN` & `WHATSAPP_PHONE_NUMBER_ID`
- `RAZORPAY_*` / `STRIPE_*`
- `STORAGE_*`

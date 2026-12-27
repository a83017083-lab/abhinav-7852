# Project Titan OS — Known Issues & Limitations

Honest inventory of remaining non-blocking items and environment prerequisites as of 2026-12-27:

1. **External OAuth & AI Provider Credentials Required for Live External Calls:**
   - The Integration Hub, AI OS LLM calls, Gmail sending, Google Calendar, GitHub, Slack, and Notion connectors are implemented end-to-end with encrypted AES-256-GCM vault storage, but live external traffic requires configuring `GEMINI_API_KEY`, `OPENAI_API_KEY`, `ANTHROPIC_API_KEY`, and/or OAuth client IDs/secrets in server environment variables. Without keys, AI OS uses deterministic SQL-grounded answers and clearly indicates configuration status instead of inventing data.
2. **Legacy File-Based Fallback for Portfolio CMS / Auth Recovery:**
   - `cmsStore.ts` retains legacy `.data/admin-auth.json` fallback compatibility for single-file setups when PostgreSQL auth records aren't present. Full PostgreSQL deployments should keep backups of both the database and `/app/.data` volume (`docker-compose.yml` mounts both).
3. **Vite Bundle Size Notice (>500 kB chunk warning):**
   - Root (`1.22 MB` / `367 kB gzip`) and `admin-app` (`1.03 MB` / `236 kB gzip`) build cleanly with zero errors, but emit Vite's chunk-size advisory. Route-level `React.lazy()` code-splitting can further shrink initial bundle load in a follow-up pass.
4. **Vite 8 Config Warning:**
   - `vite.config.ts:22` references `__dirname`, triggering a deprecation notice in Vite 8.4.2; replacing with `import.meta.dirname` will silence it.
5. **Schedules UI in `AutomationCenterModule`:**
   - Backend cron scheduler APIs (`/api/v1/automations/schedules`) and timezone-safe `getNextCronRun` (`Asia/Kolkata` +05:30 fixed!) are fully operational and tested; adding a dedicated visual cron schedule manager tab inside `AutomationCenterModule.tsx` is a good UX enhancement.
6. **GIN Trigram Indexes at 100k+ Rows:**
   - `pg_trgm` is installed and 10k-row `ILIKE` search already hits p95 `23.02 ms`. For datasets exceeding 100,000+ rows, add explicit `GIN (... gin_trgm_ops)` indexes on hot text search columns.
7. **Full `pg_restore` End-to-End Automated Test:**
   - Automated tests verify JSON snapshot creation, SHA-256 manifest integrity, and schema table-presence dry-run (`verify-restore`). Automated `docker-compose` `pg_backup` uses `pg_dump -Fc`; periodically test full `pg_restore` into a staging database as part of ops drills.
8. **Code Coverage Instrumentation:**
   - Node 22 native test runner executes all 106 tests cleanly without extra deps; adding `--experimental-test-coverage` reporting in CI is recommended for line/branch % tracking.

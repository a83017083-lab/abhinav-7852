# Project Titan OS — Security Audit Report

**Audit Date:** 2026-12-27  
**Scope:** Full-stack backend (`server.ts`, `src/server/*`, `src/db/*`), public portfolio (`src/*`), Admin Console (`admin-app/src/*`), Automation Engine, JS Sandbox, MCP Server, Integration Hub, and Backups.

## Executive Summary
All critical and high-severity vulnerabilities identified during the deep codebase audit and security test pass have been remediated and covered by automated regression tests (`src/server/titanSecurity.test.ts` and `src/server/titanIntegration.test.ts`). Zero hardcoded secrets or `VITE_ADMIN_API_KEY` exposures remain in the frontend or repository.

## Controls Verified & Findings Fixed

| Category | Vulnerability / Risk Audited | Status | Mitigation Implemented |
| --- | --- | --- | --- |
| **Auth Bypass** | Forged JWT/session tokens, missing role defaulting to `owner` | **Fixed & Tested** | `normalizeCrmRole()` fails closed returning `null` (403); `verifyToken()` rejects forged signatures; `App.tsx` `allowedSet` fails closed to `['overview']` and default role to `team_member`. |
| **Authorization / RBAC** | `finance` role self-approving AI invoice drafts; unauthorized module search suggestions | **Fixed & Tested** | Owner-only approval gate on `create_invoice_draft`, proposals, content drafts, and portfolio publish. `GlobalSearchModal` filters tabs & navigation via `allowedModules`. |
| **TOCTOU Race** | Concurrent approval of the same AI action proposal executing twice | **Fixed & Tested** | Atomic PostgreSQL compare-and-swap (`WHERE id = $1 AND status = 'pending_approval'`) verified by 10-way concurrent race test (strictly 1 winner). |
| **CSRF** | Cookie-authenticated state mutations & Bearer token confusion | **Hardened** | `X-Requested-With: XMLHttpRequest` enforced on cookie-authenticated mutations; `SameSite=Lax`, `HttpOnly`, `Secure` in production. |
| **SQL Injection & LIKE Wildcards** | Raw string interpolation & `%`/`_`/`\` wildcard abuse in search/logs | **Fixed & Tested** | Parameterized Drizzle ORM queries everywhere; `isValidUuid()` rejects `' OR '1'='1`; `escapeLikePattern()` escapes `%`, `_`, `\` on `/search` and `/activity-logs`. |
| **XSS & Open Redirects** | `javascript:`, `data:text/html`, `//evil`, `/\evil` URLs in CMS/CRM/buttons | **Fixed & Tested** | `sanitizeExternalUrl`, `isSafeHttpUrlStrict`, `isSafePublicUrl`, and `assertSafeUrlsInSiteContent` reject unsafe schemes and protocol-relative redirects. |
| **SSRF** | Outbound webhooks/HTTP nodes/GitLab URL targeting internal hosts | **Fixed & Tested** | `ssrfGuard.ts` blocks RFC1918, loopback (`127.0.0.1`, `::1`), cloud metadata (`169.254.169.254`), CGNAT (`100.64.0.0/10`), multicast, IPv4-mapped IPv6 (`::ffff:127.0.0.1`), NAT64 (`64:ff9b::`), and 6to4 (`2002::`). |
| **Workflow Sandbox Isolation** | Arbitrary Node.js code execution (`process`, `require`, `constructor`, infinite loops) | **Fixed & Tested** | `jsSandbox.ts` blocks static escape vectors and runs code in an isolated worker with hard timeout (`while (true) {}` killed within ~285ms). |
| **Secrets & Encryption** | Plaintext tokens in DB, logs, workflow exports, or frontend bundles | **Fixed & Tested** | AES-256-GCM encryption (`cryptoVault.ts`) with IV, authTag tamper detection, and key versioning. `redactSecrets()` scrubs `sk-`, `ghp_`, Bearer tokens. `stripSecretsFromWorkflow()` scrubs exports. Zero `VITE_ADMIN_API_KEY` in `admin-app/src/`. |
| **Prototype Pollution** | Crafted cookie names or preferences JSON containing `__proto__`/`constructor` | **Fixed & Tested** | `parseCookieHeader()` returns `Object.create(null)`; recursive `stripUnsafeKeys()` sanitizes `user_preferences`. |
| **OAuth State CSRF** | In-memory or guessable OAuth callback state | **Fixed** | DB-backed `oauth_pending_states` storing SHA-256 hashes of single-use `state` + cookie `nonce`. |
| **Client Error Logging** | Firebase error helper leaking `uid`, `email`, `tenantId`, provider emails | **Fixed** | Redacted PII/auth metadata in `src/firebase.ts` `handleFirestoreError()` and disabled auto-`testConnection()` read on mount. |
| **Webhook Integrity** | Forged incoming webhook payloads | **Hardened** | Raw request body captured via `express.json({ verify })`; HMAC-SHA256 verification + 60/min per-IP rate limiting. |
| **Backup Verification** | Corrupt or tampered snapshot files | **Fixed & Tested** | SHA-256 checksum manifest (`BACKUP_MANIFEST.json`) + `verifyDatabaseSnapshotRestoreDryRun()` validates format, checksum, and live table presence. |

## Additional Production Bugs Found During Testing
1. **Critical Timezone Bug in `src/server/cronHelper.ts`:** Snapping `cursor.setUTCMinutes(60, 0, 0)` on half-hour timezones like `Asia/Kolkata` (`UTC+05:30`) always landed on `:30` local time, skipping `:00` schedules for 366 days and returning `null` after ~2.2s. Fixed by stepping in target-timezone minutes and caching `Intl.DateTimeFormat` (~14ms).
2. **Critical Branching Bug in `src/server/automationEngine.ts`:** `activateOutgoing()` evaluated `h === edge.label.toLowerCase()` instead of `edge.label.toLowerCase() === chosenHandle`, causing any labeled `if_condition`/`switch` branch (e.g., `sourceHandle: 'false', label: 'false'`) to fire **both** true and false branches. Fixed and verified by live PostgreSQL integration test.
3. **New Module API Contract Mismatches:** Fixed `CompaniesModule.tsx` (`sizeRange` -> `size`), `CustomFieldsModule.tsx` (`/custom-fields/definitions`, `definitions`, `required`), and `FollowUpsModule.tsx` (`?filter=`, `priority`) before live browser launch.

## Remaining Hardening Notes
- See [`docs/KNOWN_ISSUES.md`](./KNOWN_ISSUES.md) for environment-specific items (external OAuth credentials & AI API keys require owner secrets; split-origin deployments should set `ADMIN_ORIGIN` and `APP_BASE_URL` strictly to HTTPS domains).

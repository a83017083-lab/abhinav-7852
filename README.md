# Project Titan OS — AI Operating System, Personal CRM, Automation Engine & Portfolio

A production-grade AI Operating System integrating:
1. **Public Portfolio Website** (`/`, root Vite + React 19 SPA)
2. **Private Admin Console & Personal CRM** (`/admin-console/`, `admin-app/` React + Tailwind)
3. **Central AI Operating System & MCP Server** (SQL-grounded, zero fabricated records, tool calling, atomic CAS approval locks, external MCP servers)
4. **Native Automation Engine (No n8n)** (Visual drag-and-drop workflow builder, branching, loops, isolated JS sandbox, cron scheduler with full timezone support including `Asia/Kolkata`, HMAC webhooks, retries, DLQ, versioning & rollback, PostgreSQL `FOR UPDATE SKIP LOCKED` worker queue)
5. **Integration Hub** (AES-256-GCM encrypted vault, DB-backed SHA-256 OAuth CSRF state, Gmail/Calendar/GitHub/AI providers/webhooks, health check)
6. **PostgreSQL 16 Database** (78 normalized tables + `pg_trgm` extension, idempotent migrations, soft deletes, SHA-256 verified backups)

---

## Quick Start (Docker Compose — Recommended)

```bash
cp .env.example .env
# Fill strong random keys (generate separately with `openssl rand -hex 32`)
docker compose up -d --build
```
- Public Portfolio: `http://localhost:3000/`
- Titan OS Admin / CRM: `http://localhost:3000/admin-console/`
- Health Check: `http://localhost:3000/api/health`
- Automated Daily `pg_dump` Backups: `titan_pg_backups` Docker volume (`BACKUP_RETENTION_DAYS=14`).

## Local Development

```bash
npm install --legacy-peer-deps
npm --prefix admin-app install
cp .env.example .env
npm run db:migrate
npm run dev
```

## Build, Test & Benchmark

```bash
npm run lint                                    # Root TypeScript check
npx tsc -p admin-app/tsconfig.json --noEmit     # Admin Console TypeScript check
npm test                                        # Unit, security, and DB integration tests
npm run benchmark:titan                         # 10,000 CRM records + 100 concurrent workflow runs
npm run build && npm --prefix admin-app run build
```

## GitHub Actions CI/CD
[`.github/workflows/titan-ci-cd.yml`](.github/workflows/titan-ci-cd.yml) automatically tests against a live **PostgreSQL 16** service container (double migration idempotency, both typechecks, full test suite, both Vite builds), publishes Docker images to **GHCR** on `main`, and triggers optional Vercel deploy hooks when secrets are configured.

## Documentation & Final Deliverables
1. [System Architecture](./docs/SYSTEM_ARCHITECTURE.md)
2. [Database Schema (78 Tables)](./docs/DATABASE_SCHEMA.md)
3. [API Documentation](./docs/API_DOCUMENTATION.md) (`GET /api/v1/openapi.json`)
4. [Security Audit Report](./docs/SECURITY_AUDIT_REPORT.md)
5. [Test Coverage Report](./docs/TEST_COVERAGE_REPORT.md)
6. [Performance Benchmark (10k CRM / 100x Concurrent)](./docs/PERFORMANCE_BENCHMARK.md)
7. [Known Issues](./docs/KNOWN_ISSUES.md)
8. [Deployment Guide](./docs/DEPLOYMENT_GUIDE.md)
9. [Environment Variables](./docs/ENV_VARS.md)
10. [Feature Completion Matrix](./docs/FEATURE_COMPLETION_MATRIX.md)

# Project Titan OS — Deployment Guide (GitHub, Docker, Cloud)

This project supports **automated GitHub Actions CI/CD**, **single-command Docker Compose deployment** (with PostgreSQL 16 + automated `pg_dump` backups), and **split Vercel + Container Backend** deployment.

## 1. Automated GitHub CI/CD (`.github/workflows/titan-ci-cd.yml`)
Every push/PR to `main` or `feat/titan-os` automatically:
1. Spins up a live **PostgreSQL 16** service container.
2. Runs `npm install --legacy-peer-deps` and `npm --prefix admin-app install`.
3. Runs TypeScript checks on both **root** (`npm run lint`) and **admin-app** (`npx tsc -p admin-app/tsconfig.json --noEmit`).
4. Runs `npx tsx src/db/migrate.ts` **twice** to prove migration idempotency.
5. Executes the full unit, security, and live DB integration test suite (`npx tsx --test ...`).
6. Builds both Vite production bundles (`dist/` and `admin-app/dist/`).
7. **On push to `main`:**
   - Builds and publishes the production Docker image to **GitHub Container Registry (GHCR)**: `ghcr.io/<owner>/<repo>:latest` and `:sha-<commit>`.
   - Optionally triggers Vercel deploy hooks if `VERCEL_PORTFOLIO_DEPLOY_HOOK` and/or `VERCEL_ADMIN_DEPLOY_HOOK` repository secrets are configured.

## 2. One-Command Docker Compose Deployment (Recommended Self-Hosted)
```bash
# 1. Clone repo from GitHub
git clone https://github.com/a83017083-lab/abhinav-7852.git
cd abhinav-7852

# 2. Create .env from template and fill strong random secrets
cp .env.example .env
# Generate unique 64-hex secrets for:
#   ADMIN_SESSION_SECRET, INTEGRATION_VAULT_KEY, AUTOMATION_CREDENTIALS_KEY, SETUP_TOKEN
openssl rand -hex 32

# 3. Start PostgreSQL 16, run migrations, launch Titan OS + automated daily pg_backup
docker compose up -d --build

# 4. Verify health
curl http://localhost:3000/api/health
```
- **Public Portfolio:** `http://<your-host>:3000/`
- **Titan OS Admin Console / CRM:** `http://<your-host>:3000/admin-console/`
- **Automated Backups:** Stored in the `titan_pg_backups` Docker volume (`titan_<timestamp>.dump`, pruned after `BACKUP_RETENTION_DAYS`, default 14 days).

### Restoring a `pg_dump` Backup
```bash
docker compose exec -T postgres pg_restore -U "$SQL_USER" -d "$SQL_DB_NAME" --clean --if-exists < titan_YYYYMMDDTHHMMSSZ.dump
```

## 3. Deploying from GitHub to Render / Railway / Fly.io / Cloud Run
1. Connect `a83017083-lab/abhinav-7852` (branch `main`) to your container platform.
2. Select **Dockerfile** build mode (root `Dockerfile`, exposed port `3000`).
3. Provision a **PostgreSQL 16** database and attach the discrete environment variables from [`docs/ENV_VARS.md`](./ENV_VARS.md).
4. Set `NODE_ENV=production`, `TRUST_PROXY=true`, `SQL_SSL=true` (if required by managed Postgres), `APP_BASE_URL=https://your-domain.com`, and `ADMIN_ORIGIN=https://your-domain.com`.
5. On startup, the container runs `npx tsx src/db/migrate.ts` idempotently before booting `server.ts`.
6. Open `https://your-domain.com/admin-console/` and initialize the Owner account using your `SETUP_TOKEN`, then clear/rotate `SETUP_TOKEN`.

## 4. Optional Static Hosting on Vercel (Split Frontend)
- Root portfolio uses [`vercel.json`](../vercel.json) (`npm run build` -> `dist/`).
- Admin console uses `admin-app/vercel.json` (set `VITE_API_BASE_URL` to your deployed backend HTTPS URL and set `ADMIN_ORIGIN` on the backend to your Vercel admin URL).
- Add `VERCEL_PORTFOLIO_DEPLOY_HOOK` and `VERCEL_ADMIN_DEPLOY_HOOK` as GitHub repository secrets to auto-trigger Vercel deploys after CI passes on `main`.

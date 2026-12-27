# Project Titan OS — Environment Variables Reference

All runtime secrets are injected strictly via environment variables (or `.env` locally, excluded via `.gitignore`). **No secrets are ever bundled into `dist/` or `admin-app/dist/`.**

| Variable | Required | Default | Description |
| --- | --- | --- | --- |
| `NODE_ENV` | Prod | `development` | Set to `production` to enable `Secure` cookies, strict CORS, and hide stack traces. |
| `PORT` | No | `3000` | Express server listen port. |
| `APP_BASE_URL` | Prod | `http://localhost:3000` | Public backend origin used for OAuth redirect URIs and webhook links. |
| `ADMIN_ORIGIN` | Prod | `http://localhost:3000` | Allowed CORS origin for the Admin Console frontend. |
| `VITE_API_BASE_URL` | Prod (split host) | Same origin | Optional build-time API origin for `admin-app` if hosted separately from the backend. |
| `VITE_PUBLIC_SITE_URL` | No | Same origin | Optional build-time link back to the public portfolio site. |
| `TRUST_PROXY` | Proxy deploys | `false` | Enable only behind a trusted reverse proxy so rate limiting and IP logs use the real client IP. |
| `SQL_HOST` | **Yes** | — | PostgreSQL host (e.g., `127.0.0.1` locally or `postgres` in Docker Compose). |
| `SQL_PORT` | No | `5432` | PostgreSQL port. |
| `SQL_USER` | **Yes** | — | PostgreSQL username. |
| `SQL_PASSWORD` | **Yes** | — | PostgreSQL password. |
| `SQL_DB_NAME` | **Yes** | — | PostgreSQL database name. |
| `SQL_SSL` | Cloud DB | `false` | Enable TLS when connecting to managed cloud PostgreSQL. |
| `ADMIN_SESSION_SECRET` | **Yes** | — | >=32 random chars (generate with `openssl rand -hex 32`) signing admin session tokens. |
| `INTEGRATION_VAULT_KEY` | **Yes** | — | >=32 random chars used to derive AES-256-GCM encryption keys for integration tokens & OAuth secrets. |
| `AUTOMATION_CREDENTIALS_KEY` | **Yes** | — | >=32 random chars encrypting automation node credentials & webhook HMAC secrets. |
| `SETUP_TOKEN` | First boot | — | One-time token required to initialize the first Owner account on `/admin-console/`. Clear or rotate after setup. |
| `ADMIN_USERNAME` / `ADMIN_PASSWORD` | Optional | — | Emergency server-side owner credential bootstrap/rotation (never commit). |
| `GEMINI_API_KEY` | Optional | — | Server-side Google Gemini API key for AI OS / AI Agents / Lead Qualification. |
| `OPENAI_API_KEY` | Optional | — | Server-side OpenAI API key for multi-provider AI Agents. |
| `ANTHROPIC_API_KEY` | Optional | — | Server-side Anthropic API key for multi-provider AI Agents. |
| `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` | Optional | — | OAuth 2.0 credentials for Google Workspace integrations (Gmail, Calendar, Drive, Sheets, Docs, Contacts). |
| `GITHUB_CLIENT_ID` / `GITHUB_CLIENT_SECRET` | Optional | — | OAuth 2.0 credentials for GitHub integration. |
| `SLACK_CLIENT_ID` / `SLACK_CLIENT_SECRET` | Optional | — | OAuth 2.0 credentials for Slack integration. |
| `NOTION_CLIENT_ID` / `NOTION_CLIENT_SECRET` | Optional | — | OAuth 2.0 credentials for Notion integration. |
| `BACKUP_INTERVAL_SECONDS` | Docker | `86400` | Interval between automated `pg_dump` backups in `docker-compose.yml`. |
| `BACKUP_RETENTION_DAYS` | Docker | `14` | Days to retain compressed `.dump` backups before pruning. |

## Generating Strong Keys
```bash
openssl rand -hex 32  # Run separately for each secret key
```
Never reuse the same value across `ADMIN_SESSION_SECRET`, `INTEGRATION_VAULT_KEY`, and `AUTOMATION_CREDENTIALS_KEY`.

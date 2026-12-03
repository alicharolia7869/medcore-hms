# Environment Variables Guide

> 🔒 **Never commit `.env`.** All `.env*` files are gitignored. Set production
> secrets in your host's secret store (Vercel Project → Settings → Environment
> Variables, AWS SSM/Secrets Manager, Docker secrets). The API **refuses to boot**
> if required secrets are missing or weak (`apps/api/src/config/env.ts`).

## Backend (`apps/api`) — required in production

| Variable | Required | Description / Notes |
|---|---|---|
| `NODE_ENV` | ✅ | `production` |
| `DATABASE_URL` | ✅ | **Managed PostgreSQL** pooled connection string. Neon example: `postgresql://USER:PASS@ep-xxx-pooler.REGION.aws.neon.tech/DB?sslmode=require&pgbouncer=true&connect_timeout=15`. Local Docker: `postgresql://medcore:pass@host:5432/medcore?schema=public` |
| `JWT_ACCESS_SECRET` | ✅ | ≥32 chars random. `node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"` |
| `JWT_REFRESH_SECRET` | ✅ | ≥32 chars, **different** from access secret |
| `ENCRYPTION_KEY` | ✅ | Exactly 64 hex chars (32 bytes). `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"` |
| `APP_URL` | ✅ | Public frontend origin, e.g. `https://medcore-hms-dun.vercel.app` |
| `CORS_ORIGINS` | ✅ | Comma-separated allow-list of frontend origins (must include `APP_URL`) |
| `PORT` | ➖ | Default `4000` (ignored by Vercel serverless) |

## Backend — optional

| Variable | Default | Description |
|---|---|---|
| `JWT_ACCESS_TTL` / `JWT_REFRESH_TTL` | `15m` / `7d` | Token lifetimes |
| `REDIS_URL` | *(empty)* | Managed Redis URL. Enables BullMQ jobs |
| `REDIS_ENABLED` | `false` | `true` to use Redis-backed jobs |
| `SMTP_HOST/PORT/SECURE/USER/PASSWORD`, `MAIL_FROM` | console | Transactional email |
| `TWILIO_ACCOUNT_SID/AUTH_TOKEN/FROM_NUMBER` | console | SMS |
| `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET` | *(empty)* | Online payments |
| `RAZORPAY_KEY_ID/KEY_SECRET/WEBHOOK_SECRET` | *(empty)* | Online payments |
| `UPLOAD_DIR` | `./uploads` | File storage dir (use persistent/object storage in prod) |
| `MAX_UPLOAD_MB` | `5` | Upload size cap |
| `SEED_DEMO_PASSWORD` | `Medcore@123` | **Dev only** — change before production seeding |

## Frontend (`apps/web`) — build-time

| Variable | Required | Description |
|---|---|---|
| `NEXT_PUBLIC_API_BASE` | ✅ (prod) | Full API base incl. prefix, e.g. `https://api-phi-ebon-57.vercel.app/api/v1`. **Inlined at build time** — must be set BEFORE `next build` |
| `API_PROXY_TARGET` | ➖ | Optional server rewrite target for same-origin `/api/v1` proxying (Docker) |

> `NEXT_PUBLIC_*` values are embedded into the client bundle. Never put secrets there.

## Local development
Run `npm run setup` to auto-generate a `.env` with strong random secrets and apply
migrations. Embedded PostgreSQL 16 runs on `5433` via `npm run db:up`.

## Vercel setup (this project)
- **Frontend project** `medcore-hms` → `NEXT_PUBLIC_API_BASE` (Production).
- **Backend project** `api` → `NODE_ENV`, `DATABASE_URL`, `JWT_ACCESS_SECRET`,
  `JWT_REFRESH_SECRET`, `ENCRYPTION_KEY`, `APP_URL`, `CORS_ORIGINS` (Production).
  **`DATABASE_URL` must be a reachable managed PostgreSQL URL** — a localhost value
  will crash the serverless function (`FUNCTION_INVOCATION_FAILED`).
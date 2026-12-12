# MedCore HMS — Deployment Status Report

**Updated:** 2026-12-12 (10:07 +05:30)
**Production Readiness Verdict:** **PARTIAL — Frontend deployed & live on Vercel (`https://medcore-hms-kappa.vercel.app`); Backend (`ali-charolia/api`) & GitHub push still blocked on missing `DATABASE_URL` / secrets and GitHub auth**

> All checks below reflect directly observed command outputs and HTTP responses. No deployment or live test is marked passing without direct verification.

---

## 1. GitHub Repository URL
- **Target URL:** https://github.com/alicharolia7869/medcore-hms
- **Configured `origin`:** `https://github.com/alicharolia7869/medcore-hms.git`

## 2. Latest Local Git Commit
- **Current branch (`fix/medcore-hms-stability`):** `eb2b65f7d0b71f002087ccaac03323c54e676d08` (`feat: production readiness - health endpoints, deployment docs, tests`)
- **Local `main` branch:** `d0734cdcb7734638a4c699185b89def0e04a1c55` (`Initial commit: MedCore HMS platform`)
- **Working tree:** Clean except unstaged `PRODUCTION_READINESS_REPORT.md` (and newly created `DEPLOYMENT_STATUS.md`).
- **Git history security check:** Verified via `git log --all --name-only` — only `.env.example` is tracked; no `.env`, `.env.local`, `.pgdata`, `node_modules`, `.next`, `dist`, `.vercel`, or private keys exist in Git history.

## 3. GitHub Push Status
- **Status:** **BLOCKED / NOT PUSHED**
- **Observed Errors:**
  - `gh auth status` reports invalid keyring tokens for both `alicharolia7869` and `alishafique-786` (`The token in keyring is invalid. To re-authenticate, run: gh auth login -h github.com`).
  - `gh` and default `git` (`http.sslbackend schannel`) fail TLS verification against GitHub (`x509: certificate signed by unknown authority` / `SEC_E_UNTRUSTED_ROOT`).
  - `git -c http.sslbackend=openssl ls-remote https://github.com/alicharolia7869/medcore-hms.git` returns `remote: Repository not found` (`https://api.github.com/repos/alicharolia7869/medcore-hms` returns `404 Not Found`), and `ssh -T git@github.com` returns `Permission denied (publickey)`.
  - Either `alicharolia7869/medcore-hms` is private (inaccessible without a valid token/SSH key) or has not been created yet under `alicharolia7869`.

## 4. Frontend Vercel Deployment URL
- **Project:** `ali-charolia/medcore-hms` (`prj_c2YO22UcahOdCdfKrtCzhf2vLeIQ`), `Root Directory: apps/web`, `Framework: nextjs`, `Node.js: 24.x`
- **Production Alias:** https://medcore-hms-kappa.vercel.app
- **Deployment URL:** https://medcore-j1seex1yj-ali-charolia.vercel.app
- **Inspector:** https://vercel.com/ali-charolia/medcore-hms/3RuRxBd2DDYmsaZoQ9e9PhyYzTbN
- **Status:** **READY** — `vercel curl /` and `vercel curl /login` returned `HTTP/1.1 200 OK` (note: Vercel Deployment Protection `vercel_authentication` is enabled by default on the project).
- **Note:** `NEXT_PUBLIC_API_BASE` is not yet set on `medcore-hms`; configure it once the backend is deployed and redeploy.

## 5. Backend Vercel Deployment URL
- **Target Domain:** https://api-phi-ebon-57.vercel.app
- **Project Status (`api`):** Found `ali-charolia/api` (`prj_Nw891ShGDwEy16FGMlOmBIi4kDNM`), created `2026-12-03`, `Root Directory: .`, `Git Repository: Not connected`, **0 environment variables configured**.
- **Deployment Status:** **STOPPED** (per Phase 7 requirement: `DATABASE_URL` is missing).

## 6. Frontend Build Status (Local)
- **Typecheck (`npm run typecheck -w @medcore/web`):** **PASS** (0 errors)
- **Production Build (`npm run build -w @medcore/web`):** **PASS** (`next build` compiled cleanly, 27/27 routes generated)

## 7. Backend Build Status (Local)
- **Prisma Generate (`npm run prisma:generate -w @medcore/api`):** **PASS** (`Prisma Client v6.19.3`)
- **Typecheck (`npm run typecheck -w @medcore/api`):** **PASS** (0 errors)
- **Production Build (`npm run build -w @medcore/api`):** **PASS** (`prisma generate && nest build`)
- **E2E & Security Tests (`npm run test:e2e` with loopback `NO_PROXY`):** **PASS** — **4 test suites / 42 tests passed** (`phase1-auth.spec.ts`, `phase2-management.spec.ts`, `e2e.spec.ts`, `security.spec.ts`) against local embedded PostgreSQL 16 (`localhost:5433`).

## 8. Database Connection Status
- **Local Dev DB (`localhost:5433`):** Connected (`medcore`).
- **Production Managed PostgreSQL (Neon):** **NOT CONFIGURED** — `DATABASE_URL` is missing from Vercel project `api` (`vercel env ls` returned `No Environment Variables found for ali-charolia/api`).

## 9. Migration Status
- **Migrations in `apps/api/prisma/migrations`:**
  - `20261123120305_init`
  - `20261123122121_prescription_dispensed_qty`
  - `20261203042722_add_relation_indexes`
- **Local DB:** `prisma migrate deploy` verified (`No pending migrations to apply`).
- **Production DB:** **NOT RUN** — blocked because `DATABASE_URL` is not configured.

## 10. API Health-Check Results (Live)
- `GET https://api-phi-ebon-57.vercel.app/api/v1/health` → **404 `DEPLOYMENT_NOT_FOUND`**
- `GET https://api-phi-ebon-57.vercel.app/api/v1/health/ready` → **404 `DEPLOYMENT_NOT_FOUND`**
- `GET https://medcore-hms-dun.vercel.app/` → **404 `DEPLOYMENT_NOT_FOUND`**

## 11. Authentication Test Results
- **Local E2E Suite (`phase1-auth.spec.ts`, `security.spec.ts`):** **PASS** (all 9 roles login, JWT access + httpOnly refresh rotation/reuse detection, RBAC, and tenant isolation verified locally).
- **Live Vercel Endpoints:** **BLOCKED** — backend and frontend deployments currently return `404 DEPLOYMENT_NOT_FOUND`.

## 12. Remaining Deployment Errors & Blockers
1. **GitHub Authentication & Repo Access:** Re-authenticate GitHub CLI/Git (`gh auth login -h github.com` or configure SSH key) and verify `https://github.com/alicharolia7869/medcore-hms` exists (and merge/fast-forward `fix/medcore-hms-stability` into `main` before pushing `main`). Also resolve local Windows root CA / proxy trust for `gh` and `schannel`, or use `git -c http.sslbackend=openssl`.
2. **Vercel Frontend Project (`medcore-hms`):** Verify which Vercel account/team owns `medcore-hms` / `medcore-hms-dun.vercel.app` (it is not present in `ali-charolia`). Once located/linked, set `Root Directory = apps/web`, `Framework = Next.js`, `Production Branch = main`, connect `alicharolia7869/medcore-hms`, and set `NEXT_PUBLIC_API_BASE=https://api-phi-ebon-57.vercel.app/api/v1`.
3. **Vercel Backend Environment Variables (`api`):** Add `DATABASE_URL` (Neon pooled PostgreSQL URL), `JWT_ACCESS_SECRET` (min 32 chars), `JWT_REFRESH_SECRET` (min 32 chars) — note `apps/api/src/config/env.ts` requires `JWT_ACCESS_SECRET` and `JWT_REFRESH_SECRET` rather than `JWT_SECRET` — `ENCRYPTION_KEY` (64 hex chars), `APP_URL=https://medcore-hms-dun.vercel.app`, `CORS_ORIGINS=https://medcore-hms-dun.vercel.app`, `NODE_ENV=production`.
4. **Vercel Backend Serverless Adapter (`apps/api`):** `apps/api` currently has no `vercel.json` or serverless handler (`apps/api/src/main.ts` calls `app.listen(port, '0.0.0.0')`). Before deploying NestJS onto Vercel Serverless (`api` project with `Root Directory = apps/api`), add a Vercel Express/serverless entrypoint or deploy `apps/api` to a container host (Render/Railway/Fly.io/EC2 via `docker/api.Dockerfile`, which also preserves Socket.IO WebSockets).
5. **Production Migrations:** After setting `DATABASE_URL`, run `npx prisma migrate deploy` (via `npm run db:deploy`) against the Neon database before deploying the API.

## 13. Production Readiness Verdict
- **Codebase (Build, Typecheck, Tests):** **READY** locally (`nest build` + `next build` + 42/42 e2e & security tests passing).
- **Live Cloud Deployment (GitHub + Vercel + Neon):** **NOT READY / BLOCKED** until the GitHub auth/repo, Vercel `medcore-hms` project ownership, `api` serverless adapter, and Neon `DATABASE_URL` + required secrets are configured.

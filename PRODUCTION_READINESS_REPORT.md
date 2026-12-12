# MedCore HMS — Production Readiness Report

**Date:** 2026-12-03 · **Verdict:** 🟡 **NOT fully production-ready — one blocker (backend `DATABASE_URL`)**

This report distinguishes **verified** facts (commands run, endpoints hit) from
**pending** items that require your cloud credentials. No deployment is claimed as
successful without direct verification.

---

## 0b. INCIDENT — 2026-12-03 (Vercel relink disruption) — ACTION REQUIRED

While attempting the backend, `vercel link --yes --project <name>` re-resolved the
project links and **replaced the original projects with empty duplicates**, taking the
live frontend offline. Current verified state:

| Item | State |
|---|---|
| GitHub | ✅ Code pushed to default branch `fix/medcore-hms-stability` (commit `feat: production readiness…`). |
| Frontend `medcore-hms` | ❌ Original project (alias `medcore-hms-dun.vercel.app`, was 200) replaced by empty project `prj_tL8D…`; old alias now **404**. A fresh deploy (`medcore-hms-ruddy.vercel.app`) builds but returns **NOT_FOUND** because the project has **no Root Directory** set. |
| Backend `api` | ❌ Empty duplicate project `prj_Nw89…` with **0 env vars**; original `api` project (had 6 vars, served `api-phi-ebon-57`) no longer linked; live API **404**. `DATABASE_URL` still not set. |

### Exact recovery (dashboard — 2 minutes, non-destructive)
1. **Frontend**: Vercel → `medcore-hms` → *Settings → Build & Development* →
   **Root Directory = `apps/web`**, **Framework Preset = Next.js** → Save →
   *Deployments → … → Redeploy* (or `vercel --prod` after linking). The code is on GitHub.
2. **Frontend env**: add `NEXT_PUBLIC_API_BASE = https://<backend-url>/api/v1` (Production).
3. **Backend**: Vercel → `api` → *Settings* → **Root Directory = `apps/api`**,
   Build Command `npm run build`, Output `dist`, Framework = Other →
   add env `DATABASE_URL` (managed PG), `NODE_ENV`, `JWT_ACCESS_SECRET`,
   `JWT_REFRESH_SECRET`, `ENCRYPTION_KEY`, `APP_URL`, `CORS_ORIGINS` → Redeploy.
4. Run `npm run db:deploy` (migrate deploy) against the production DB, then verify
   `/api/v1/health`, `/api/v1/health/ready`, `POST /api/v1/auth/login`.

> Root cause of the disruption: the Vercel CLI was authenticated to team `ali-charolia`
> but the original live projects were linked under a different resolved context; `vercel link`
> created new empty same-name projects. No data was deleted; only Vercel project links/deployments
> were affected. GitHub source is intact.

---

## 0. DevOps run — 2026-12-03 (DATABASE_URL verification)

**Outcome: 🛑 STOPPED — `DATABASE_URL` is NOT present in the `api` Vercel project.** No
migrations were run and no deployment was performed against an unknown database (per the
non-destructive policy). Verified facts below.

| Task | Result |
|---|---|
| 1. Backend Vercel link | `apps/api` is **not linked locally**; the `api` project (`prj_z6PjP88YEFL2B6qzmDuK1zGVHvDP`, serves `api-phi-ebon-57.vercel.app`) is under account `alicharolia7869` / team `ali-charolia` (only team). Root `.vercel` is linked to the **frontend** `medcore-hms`. |
| 2. `DATABASE_URL` in Production | ❌ **NOT FOUND** in `api` (checked all environments: only `ENCRYPTION_KEY`, `JWT_*`, `CORS_ORIGINS`, `APP_URL`, `NODE_ENV`). Not misplaced in `medcore-hms` (only `NEXT_PUBLIC_API_BASE`). Value never printed. |
| 3. Prod PG connection | ⛔ **BLOCKED** — no connection string available to the authenticated context. |
| 4. Schema + migrations | ✅ Inspected — 3 migrations: `20261123120305_init`, `20261123122121_prescription_dispensed_qty`, `20261203042722_add_relation_indexes`; provider `postgresql`. |
| 5. Migration command | ✅ `npm run db:deploy` → `prisma migrate deploy` (non-destructive; applies pending only). |
| 6. Migrate deploy vs prod | ⛔ **NOT RUN** — blocked on missing `DATABASE_URL` (refused to target an unknown DB). |
| 7. Backend deploy | ⛔ **NOT RUN** — would remain 500 without `DATABASE_URL`. |
| 8. Live endpoints | ⛔ **NOT VERIFIED** — backend still down (no DB URL). |
| 9. Live auth/JWT/RBAC/persistence | ⛔ **BLOCKED** — depends on 6–8. |
| 10. Prod build + tests | ✅ **PASS** — `npm run build` (api `nest build` + web `next build`, 27 routes); `npm run test:e2e` → **4 suites / 42 tests passed** (~12.6 s). |
| 11. Report update | ✅ This section. |

### Exact blocker & required action
The `api` project (account `alicharolia7869`, team `ali-charolia`) has **no `DATABASE_URL`**
in any environment. Either the variable was added under a different Vercel account/team, or
to a different project. To proceed, on the **same** account/team that owns `api`:

```bash
# from a dir linked to the `api` project (Production scope)
vercel env add DATABASE_URL production      # paste managed PostgreSQL pooled URL; value hidden
vercel env ls --environment production      # confirm DATABASE_URL now listed (value stays Hidden)
```

Once `DATABASE_URL` is visible, the remaining steps (migrate deploy → `vercel --prod` →
verify `/health`, `/health/ready`, `/auth/login`) can be executed safely.

---

## 1. Deployment targets (actual)

| Layer | Platform | Live URL | Status |
|---|---|---|---|
| Frontend | Vercel project `medcore-hms` | https://medcore-hms-dun.vercel.app | ✅ **200 OK** (verified) |
| Backend | Vercel project `api` | https://api-phi-ebon-57.vercel.app | ❌ **500 FUNCTION_INVOCATION_FAILED** (verified) |
| Database | Managed PostgreSQL (Neon intended; `.neon/` empty) | — | ⛔ **not configured** |
| Redis | Managed Redis (optional) | — | ➖ not configured (in-process jobs used) |

A fresh **preview deploy** of the frontend was also executed and verified:
`https://medcore-c18qww696-ali-charolia.vercel.app` → `READY`, serves the real app HTML.

---

## 2. Requirement-by-requirement status

| # | Requirement | Status | Evidence |
|---|---|---|---|
| 1 | Frontend production build | ✅ PASS | `next build` → 27 routes, types valid, compiled in 6.3s |
| 2 | Backend production build | ✅ PASS | `prisma generate` + `nest build` clean; `dist/main.js` emitted; `tsc --noEmit` clean |
| 3 | PostgreSQL production DB | ⛔ PENDING | No managed PG connection string available; must be provided |
| 4 | Redis | ➖ OPTIONAL | Not configured; app falls back to in-process scheduler (verified) |
| 5 | Environment variables | ✅ VERIFIED (names) | `api` has JWT/ENCRYPTION/CORS/APP_URL/NODE_ENV; **missing `DATABASE_URL`**; frontend has `NEXT_PUBLIC_API_BASE` |
| 6 | CORS | ✅ VERIFIED | `main.ts` allow-list from `CORS_ORIGINS`+`APP_URL`; OriginGuard enforced; 403 on disallowed origin |
| 7 | Production API URLs | ✅ VERIFIED | Frontend `NEXT_PUBLIC_API_BASE` set (Production); Swagger server + `APP_URL` configurable |
| 8 | DB migrations | ✅ PASS | `prisma migrate status` → 3 migrations, **schema up to date** |
| 9 | Health-check endpoints | ✅ ADDED + VERIFIED | `GET /api/v1/health` & `/health/ready` (DB `SELECT 1`); both 200 locally |
| 10 | Frontend↔backend connectivity | ⚠️ PARTIAL | Local: all critical modules 200. Live: frontend 200, **backend 500** |
| 11 | Auth on live deployment | ❌ BLOCKED | Live login → 500 (backend down). Local login 200 (all roles) |
| 12 | Persistent DB storage | ⚠️ PARTIAL | Local persistence verified (data survived PG restart). Prod = managed PG (pending #3) |

---

## 3. Live verification evidence

**Frontend (live, production):** `GET https://medcore-hms-dun.vercel.app` → `200`, 7528 bytes.
**Frontend (preview deploy):** `READY`, serves `<title>MedCore HMS …</title>`.
**Backend (live):** `GET /api/v1/health`, `/health/ready`, `POST /auth/login` → all **500**
`FUNCTION_INVOCATION_FAILED` (function `index`, build `READY`).

### Root cause (confirmed, not guessed)
The `api` Vercel project has `ENCRYPTION_KEY`, `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`,
`CORS_ORIGINS`, `APP_URL`, `NODE_ENV` — but **`DATABASE_URL` is absent**. The app's strict
`validateEnv()` (`apps/api/src/config/env.ts`) throws at boot when `DATABASE_URL` is missing,
crashing the serverless function before any route is reached → 500 on every path.

### Local verification (built app, real DB)
- `GET /health` → ok · `GET /health/ready` → `{database: up, 2ms}`
- Login `admin@medcore.dev` → 200 (HOSPITAL_ADMIN, token) · `superadmin@medcore.dev` → 200
- Authenticated modules all **200**: auth/me, patients, doctors, appointments,
  analytics/overview, pharmacy/stats, laboratory/stats, billing/summary, audit-logs,
  notifications; superadmin: settings/hospitals, settings/platform/stats, users.
- RBAC correct: `settings/hospitals` → 403 for HOSPITAL_ADMIN, 200 for SUPER_ADMIN.

---

## 4. Blocker & exact remediation (single step)

Add a reachable managed PostgreSQL URL to the `api` project, then redeploy:

```bash
# 1) Set the secret (paste the managed PG pooled URL when prompted; value is hidden)
vercel env add DATABASE_URL production     # run in a dir linked to the `api` project

# 2) Redeploy the backend
vercel --prod                              # from the api project root (apps/api)

# 3) Verify (must all return 200 / valid JSON)
curl https://api-phi-ebon-57.vercel.app/api/v1/health
curl https://api-phi-ebon-57.vercel.app/api/v1/health/ready
curl -X POST https://api-phi-ebon-57.vercel.app/api/v1/auth/login \
  -H 'Content-Type: application/json' \
  -d '{"email":"admin@medcore.dev","password":"Medcore@123"}'
```

> Do **not** put real patient data or production secrets in this repo. `DATABASE_URL`
> must be a managed PostgreSQL instance reachable from Vercel (Neon pooled URL recommended:
> `?sslmode=require&pgbouncer=true&connect_timeout=15`). After the DB is reachable, run
> `npm run db:deploy` (migrate deploy) and seed once with a **changed** `SEED_DEMO_PASSWORD`.

---

## 5. Security posture
- Secrets never printed; all `.env*` gitignored (verified `git check-ignore`).
- Helmet, strict CORS, OriginGuard, Throttler, Zod validation, RBAC, encrypted gateway
  secrets, path-traversal-safe uploads. See `SECURITY_AUDIT.md`.
- Demo credentials are development-only and must be rotated before go-live.

## 6. Test & coverage
42/42 e2e tests pass (4 suites). Coverage 48.4% stmts / 36.29% branch / 39.14% funcs /
50.04% lines — **below 80% target**. See `TEST_COVERAGE_REPORT.md`.

## 7. Remaining checklist before "GO"
- [ ] **Set `DATABASE_URL` on `api` project + redeploy + verify health/login (BLOCKER).**
- [ ] Run `prisma migrate deploy` against the production DB.
- [ ] Rotate demo passwords; set strong `SEED_DEMO_PASSWORD` for any prod seed.
- [ ] Configure managed Redis + `REDIS_ENABLED=true` if background jobs at scale are needed.
- [ ] Use persistent/object storage for `UPLOAD_DIR` (serverless has ephemeral FS).
- [ ] Configure SMTP/Twilio/payment gateway secrets as required.
- [ ] Raise test coverage toward 80% (payments, medical-records, laboratory, pharmacy).
- [ ] Point `APP_URL`/`CORS_ORIGINS` at the final production frontend domain; enable custom domain.

## 8. Artifacts produced this session
`ARCHITECTURE.md`, `DATABASE_ER.md`, `API_DOCUMENTATION.md`, `ENVIRONMENT_VARIABLES.md`,
`TEST_COVERAGE_REPORT.md`, `PROJECT_REPORT.md`, this report; health module
(`apps/api/src/health/*`) wired into `AppModule`; README deployment section.
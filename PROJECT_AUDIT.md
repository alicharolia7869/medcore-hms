# PROJECT AUDIT — MedCore HMS

**Audit date:** 2026-12-03
**Auditor role:** Senior Full-Stack Software Architect
**Scope:** Read-only inspection of the existing MedCore HMS monorepo. No source code, UI, or files were modified during this audit (the only file created is this report).
**Requirements baseline:** No standalone PRD file was present in the repository. `PROJECT_PLAN.md` + `DEVELOPMENT_PROGRESS.md` + `README.md` were used as the requirements/PRD baseline. Where the docs claim completion, this audit verifies against the actual code and live runtime.

---

## 0. Methodology (what was actually tested vs. inspected)

| Area | Method | Result |
|---|---|---|
| Backend boot + DB connection | Ran e2e suite (boots real Nest app) | ✅ "Database connection established" |
| Auth / login | Live `POST /api/v1/auth/login` | ✅ 200 + JWT (admin) |
| End-to-end behaviour | `npm run test:e2e` | ✅ **15/15 passed** |
| Type safety | `npm run typecheck -w @medcore/api` | ✅ clean |
| Seed / persistence | `npm run db:seed` + direct Prisma query | ✅ 10 users persisted, bcrypt verified |
| Endpoints | Static read of 18 controllers | 156 routes mapped |
| Frontend | Static read of 25 pages + subagent cross-check | 23 wired, 2 partial |
| Deployment | Static read of Dockerfiles / compose / nginx / CI | Multiple gaps found |

> Claims in this report are limited to what was executed or directly read. Nothing is marked "working" without a test or a code path that was read end-to-end.

---

## 1. Existing Architecture

Monorepo (npm workspaces) with three parts:

```
medcore-hms/
├── apps/
│   ├── api/    NestJS 11 + Prisma 6 + PostgreSQL 16 (REST, global prefix api/v1)
│   └── web/    Next.js 15 (App Router) + React 19 + Tailwind + Radix + Recharts
├── packages/
│   └── types/  Shared domain enums/contracts (@medcore/types)
├── docker/     api.Dockerfile, web.Dockerfile, docker-compose.yml, nginx/nginx.conf
├── scripts/    setup.mjs (env bootstrap), db.mjs (embedded Postgres lifecycle)
├── .github/workflows/ci.yml
└── apps/api/test/  e2e.spec.ts + jest-e2e.json
```

- **Pattern:** Backend-first SPA. Every screen calls real REST endpoints; no mock data layer.
- **Tenancy:** Multi-tenant by `hospitalId` on every mutable model; enforced in services + `RolesGuard`.
- **Dev DB:** Embedded PostgreSQL 16.16 on `:5433` (`scripts/db.mjs`). Prod uses Docker Postgres 16 on `:5432`.

---

## 2. Verified Technology Stack

| Layer | Technology (from package.json, verified installed) |
|---|---|
| Frontend | Next.js 15.5.29, React 19.1.1, TypeScript 5.7, Tailwind 3.4, Radix UI, Framer Motion, Recharts 2.15, TanStack Query 5, Zustand 5, React Hook Form 7, Zod 3, Axios, Socket.IO client |
| Backend | NestJS 11, Prisma 6.19, PostgreSQL 16, Passport-JWT, Zod, Helmet, cookie-parser, Throttler, BullMQ 5 + ioredis, pdf-lib, nodemailer, Socket.IO |
| Infra | embedded-postgres 16.16 (dev), Docker Compose, Nginx, GitHub Actions, Vercel (`.vercel` present) |

---

## 3. Database (schema, models, migrations, relationships)

**File:** `apps/api/prisma/schema.prisma` (871 lines). Provider `postgresql`, `DATABASE_URL` from env.

**Models (24):** Hospital, Subscription, User, RefreshToken, Department, Doctor, DoctorSchedule, Address, Patient, Room, Appointment, MedicalRecord, Prescription, PrescriptionItem, Medicine, MedicineBatch, InventoryTransaction, LabTest, LabOrder, LabResult, Invoice, InvoiceItem, Payment, Notification, AuditLog.

**Enums (20+):** Role (9 roles), HospitalStatus, SubscriptionPlan/Status, Gender, BloodGroup, PatientStatus, AppointmentStatus/Type, PrescriptionStatus, LabOrderStatus, LabPriority, InventoryTxnType, InvoiceStatus, InvoiceItemCategory, PaymentMethod, PaymentStatus, NotificationType/Severity, RoomType/Status, AuditAction.

**Relationships (highlights):**
- Hospital 1—* Users, Departments, Doctors, Patients, Appointments, MedicalRecords, Prescriptions, Medicines, Batches, LabTests, LabOrders, Invoices, Payments, Notifications, AuditLogs, Rooms; 1—1 Subscription.
- User 1—1 Doctor / 1—1 Patient; 1—* RefreshTokens, Notifications, AuditLogs.
- Patient 1—* Appointments, MedicalRecords, Prescriptions, LabOrders, Invoices.
- Doctor 1—* DoctorSchedules, Appointments, MedicalRecords, Prescriptions, LabOrders.
- Prescription 1—* PrescriptionItems; Medicine 1—* Batches & InventoryTransactions.
- Invoice 1—* InvoiceItems & Payments.
- Clinical records use soft-delete / void (`isVoided`, `deletedAt`) — never hard-deleted.

**Migrations:** 2 applied — `20261123120305_init` + `20261123122121_prescription_dispensed_qty`. `prisma migrate deploy` reports **no pending migrations**; live DB matches schema (seed + e2e succeed).

**Connectivity & persistence (tested):** Connection established; seed persisted **2 hospitals, 10 users, 5 patients, 5 lab tests, 2 invoices** (+ departments, rooms, doctors, medicines, batches, orders, prescriptions, payments). Data survives across requests and process restarts (embedded PG data dir `.pgdata`).

---

## 4. Authentication, JWT, Refresh Tokens, RBAC

- **Access token:** JWT (HS256), 15m TTL, secret `JWT_ACCESS_SECRET` (env, min 32 chars enforced). Claims: `sub`, `role`, `hospitalId`, `tokenType`.
- **Refresh token:** opaque 48-byte random, stored **hashed (sha256)** in `RefreshToken`, 7d TTL, delivered as `httpOnly` `medcore_rt` cookie. **Rotation + reuse detection** (reused token revokes the whole family).
- **Password hashing:** bcrypt, 12 rounds. Dummy-hash compare to keep timing stable for unknown emails.
- **Guards (global, in `app.module`):** `ThrottlerGuard` → `OriginGuard` → `JwtAuthGuard` → `RolesGuard`. `@Public()` bypasses auth; `@Roles(...)` enforces role.
- **Throttling:** default 180/60s, auth 20/60s; login additionally 10/60s.
- **Env validation:** strict Zod schema (`config/env.ts`) — app refuses to boot with weak/missing secrets.
- **Verified:** login 200 + JWT; e2e covers 401 (no token), 403 (wrong role), refresh rotation, and patient-scope override prevention.

**Assessment:** Production-grade auth. Minor gaps in §12/§14.

---

## 5. API Endpoints (18 controllers, 156 routes)

All under `/api/v1`. Full per-route list was extracted; summary by module:

| Module | Base | Routes | Notes |
|---|---|---|---|
| Auth | /auth | 13 | register, login, refresh, logout, me (GET/PATCH), change-password, forgot/reset, resend/verify email, verify-otp, hospitals/public |
| Users | /users | 7 | list, role-summary, create, update, status, reset-password, delete |
| Hospitals | /hospitals | 11 | public, list, platform stats, detail, create, update, verify/suspend/activate, subscription, delete |
| Departments | /departments | 5 | CRUD |
| Rooms | /rooms | 6 | list, summary, create, update, occupancy, delete |
| Doctors | /doctors | 9 | list, options, me, detail, availability, create, update, schedule, delete |
| Patients | /patients | 8 | list, options, stats, me, detail, create, update, delete |
| Appointments | /appointments | 10 | list, calendar, today, slots, detail, create, update, status, check-in, delete |
| Medical Records | /medical-records | 6 | list, detail, create, update, vitals, void |
| Prescriptions | /prescriptions | 8 | list, pending-count, detail, pdf, create, update, issue, cancel |
| Pharmacy | /pharmacy | 13 | medicines CRUD, options, batches, stock/adjust, **dispense**, transactions, alerts, stats |
| Laboratory | /laboratory | 14 | tests CRUD, orders CRUD, status, collect, results, approve, pdf, stats |
| Billing | /billing | 11 | summary, invoices list/detail/export/pdf, create, from-appointment/lab/prescription, update, cancel |
| Payments | /payments + /webhooks | 10 | gateway status, list/detail/pdf, create, gateway order/verify, refund, stripe/razorpay webhooks |
| Analytics | /analytics | 9 | overview, revenue, appointments, patients, departments, doctors, pharmacy, payments, export |
| Settings | /settings | 8 | get/update, gateways set/clear, platform stats, hospitals list/status/subscription |
| Notifications | /notifications | 5 | list, unread-count, read-all, read one, test |
| Audit | /audit-logs | 1 | list |
| Files | /files | 4 | upload, list, download, delete |

**Swagger:** `/docs`. **Global prefix:** `api/v1`.

---

## 6. Frontend Pages & Dashboards (25 pages)

**Auth (6):** `/login`, `/register`, `/forgot-password`, `/reset-password`, `/verify-email`, `/verify-otp`.
**Root:** `/` (bootstrap redirect).
**App (18):** `/dashboard`, `/patients`, `/patients/[id]`, `/appointments`, `/doctors`, `/departments`, `/medical-records`, `/prescriptions`, `/laboratory`, `/pharmacy`, `/billing`, `/payments`, `/reports`, `/settings`, `/users`, `/hospitals`, `/notifications`, `/profile`.

- **Role dashboards:** `role-dashboards.tsx` renders a distinct dashboard for all 9 roles, all driven by **live API data** (no hardcoded metrics).
- **Nav:** `nav.ts` defines role-specific navigation for all 9 roles.
- **Wiring:** 23/25 pages fully wired to real endpoints; 2 partial (see §10). No static/mock pages.

---

## 7. Completed Features (verified)

- Full auth lifecycle (register/login/refresh/logout/forgot/reset/email-verify/OTP/me/profile) — **tested**.
- Multi-tenant hospital + subscription management; verify/suspend/activate.
- Directory: departments, rooms (with occupancy), users (staff), doctors (+schedules/availability), patients (+detail, options, stats).
- Appointments: booking, conflict detection, slots, calendar endpoint, today summary, check-in, status workflow, cancel.
- EMR: create/update, vitals, void-not-delete.
- Prescriptions: create/issue/cancel, PDF, notifications.
- Pharmacy: medicines, batches, stock adjust, FIFO dispense (backend), transactions, low-stock/expiry alerts, stats.
- Laboratory: catalogue, orders, collect → process → results → approve, PDF, stats.
- Billing: invoices (manual + from appointment/lab/prescription), tax/discount, summary, CSV, PDF, cancel.
- Payments: cash + Stripe/Razorpay (server-side verify + webhooks), refunds, receipt PDF.
- Analytics: role-aware overview + 7 report domains + CSV export.
- Notifications: Socket.IO gateway + REST + optional email/SMS adapters.
- Audit logging on mutations; files (secure upload/download); PDF generation (pdf-lib).
- 9 role dashboards; 15 e2e tests green; API typecheck clean.

---

## 8. Partially Completed Features

| Feature | What's missing | Evidence |
|---|---|---|
| **Pharmacy dispensing (UI)** | Backend `POST /pharmacy/dispense` exists, but the `/pharmacy` page has **no dispense action/button** — only catalogue, batches, stats. | Page read |
| **Doctors pagination** | Table uses `pageSize={100}` and `onPageChange={() => {}}` (no-op). Works only for ≤100 doctors. | Page read |
| **Appointments calendar (UI)** | Backend `/appointments/calendar` exists but the appointments page is list/book/status only; no calendar view is surfaced. | Page read |
| **Settings form coverage** | Only a subset of preference fields (slot minutes, invoice prefix, low-stock, expiry days) is exposed; backend supports more. | Page read |
| **Files list access** | `GET /files` is admin-only; doctors/nurses/patients can download but not list. | Controller read |

---

## 9. Missing Features

- **`docs/` folder** — ER diagram, use-case docs, API guide (listed as open in PROJECT_PLAN). Absent.
- **Production web deployment wiring** — no working path that builds the Next.js app and serves it in Docker (see §14).
- **CI test execution** — CI builds/typechecks but does **not** run the e2e suite; lint is non-blocking (`|| true`).
- **Vercel production deploy** — deferred/not performed (acknowledged in docs).
- **Automated appointment reminders** — job runner exists (in-process) but no seeded reminder schedule is proven.
- **Account lockout / MFA** — not implemented (rate-limit only). Not in PRD baseline, noted for completeness.

---

## 10. Existing Bugs

1. **Docker API image build will fail** — `docker/api.Dockerfile` runs `RUN ... prisma migrate deploy` in the **runtime stage during `docker build`**; no database is reachable at build time → build error. Migrations should run at container **start**, not build.
2. **Docker Compose has no web build** — `docker-compose.yml` defines an `nginx` service that mounts an **empty `web_static` volume** and never builds/serves the Next.js app. `web.Dockerfile` is **not referenced** by compose. Result: `docker compose up` serves an empty site.
3. **Nginx SPA fallback conflicts with Next.js** — `try_files $uri $uri/ /index.html` assumes a static SPA, but the web app is a Next.js server (`next start`). The two deployment models are inconsistent.
4. **`web.Dockerfile` bakes wrong API base** — `NEXT_PUBLIC_API_BASE` is inlined at build time but is never passed as a build ARG; production image would point at `localhost:4000`.
5. **Seed could not load env (RESOLVED in prior task)** — `prisma/seed.ts` now loads `apps/api/.env` via dotenv; `npm run db:seed` works standalone. (Fixed before this audit.)
6. **Doctors pagination no-op** (functional bug, §8).
7. **Pharmacy dispense unreachable from UI** (functional gap, §8).

---

## 11. Database Problems

- **Global unique email** (`User.email @unique`) prevents the same person from belonging to two hospitals; acceptable for now but a multi-tenant design limitation.
- **Loose references** — `createdById`, `performedById`, `registeredById`, `dispensedById`, `approvedById`, `technicianId` are plain strings without FK relations; no referential integrity on those.
- **Dev vs prod DB drift risk** — dev uses embedded PG (5433) while Docker/CI assume 5432; connection strings differ per environment (documented, but error-prone).
- No critical corruption/loss issues found; persistence verified.
- **Recommendation:** add a `createdBy` FK strategy or documented convention; consider composite tenant keys if cross-hospital staff is ever needed.

---

## 12. Security Problems / Observations

**Strengths:** strict env validation; bcrypt(12); JWT 15m + rotating httpOnly refresh with reuse detection; hashed reset/verify tokens; AES-256-GCM encryption of gateway secrets; Helmet; CORS allow-list; global throttling; RBAC on nearly all routes; audit log; soft-delete for clinical data; path-traversal guards on uploads.

**Gaps / risks:**
1. **Notifications controller has no `@Roles()`** — any authenticated user (incl. PATIENT) can call all 5 notification routes (scoped to their own `userId`, so low impact, but inconsistent with the rest).
2. **Public endpoints cast a fake `SUPER_ADMIN`** (`/hospitals/public`, `/auth/hospitals/public`) to reuse list logic — read-only, but a code smell that could leak if reused carelessly.
3. **No account lockout** after repeated failures (only IP throttling).
4. **Helmet CSP disabled** (`contentSecurityPolicy: false`) — acceptable for a JSON API, but should be enabled/documented if the API ever serves HTML.
5. **CORS origin match is exact-string** — fine, but ensure prod `CORS_ORIGINS` and `APP_URL` are set correctly (misconfig = lockout or exposure).
6. **Secrets in `.env`** are gitignored (good); `.env.example` carries placeholders only (good).

---

## 13. API Problems

- `POST /notifications/test` is a **stub** (hardcoded notification) — intentional dev helper, should be gated/removed before prod.
- `POST /auth/verify-otp` **duplicates** `POST /auth/verify-email` (same handler).
- Inconsistent role coverage: notifications (none) vs. everything else (explicit).
- No pagination metadata gaps observed — list endpoints return `{ data, meta }` (confirmed by e2e).
- No API-level idempotency keys on payment creation (webhooks + server verify mitigate).

---

## 14. Deployment Problems

- **Docker Compose is non-functional for the web tier** (empty nginx volume; `web.Dockerfile` unused).
- **API Dockerfile migration timing** breaks `docker build`.
- **No build-time `NEXT_PUBLIC_API_BASE`** for the web image.
- **CI** does not run tests and treats lint as optional.
- **Vercel** config present but prod deploy deferred; API (NestJS) and web (Next.js) must be hosted separately with correct `NEXT_PUBLIC_API_BASE` + `CORS_ORIGINS`.
- **Nginx** rate-limit + WebSocket proxy config is reasonable, but the SPA fallback is wrong for Next.js.

---

## 15. PRD / Requirements Comparison

| PRD / plan claim | Actual state | Verdict |
|---|---|---|
| Next.js 15 + NestJS + Prisma + PG monorepo | Present & boots | ✅ |
| Multi-tenant with `hospitalId` + RBAC | Enforced + e2e-tested | ✅ |
| Auth (JWT + refresh rotation + reuse detection) | Implemented + tested | ✅ |
| Hospitals/Departments/Rooms/Users/Doctors/Patients | Implemented | ✅ |
| Appointments (conflict, calendar, slots, check-in) | Backend complete; **calendar UI not surfaced** | ⚠️ Partial |
| EMR / Prescriptions (PDF, void) | Implemented | ✅ |
| Pharmacy (FIFO dispense, alerts) | Backend complete; **no dispense UI** | ⚠️ Partial |
| Laboratory (order→result→approve, PDF) | Implemented | ✅ |
| Billing + Payments (Stripe/Razorpay, refunds) | Implemented | ✅ |
| Analytics + CSV | Implemented | ✅ |
| Notifications (Socket.IO + email/SMS) | Implemented (adapters optional) | ✅ |
| 9 role dashboards | Implemented, live data | ✅ |
| e2e tests | **15/15 pass** (docs said 12) | ✅ (better) |
| Docker Compose + nginx + CI | Present but **web tier broken**, CI no tests | ⚠️ Partial |
| `docs/` folder (ER, guides) | Missing | ❌ |
| Vercel prod deploy | Deferred | ❌ (acknowledged) |

---

## 16. Recommended Implementation Order (Roadmap)

Prioritized by impact and dependency. **No work starts until you approve.**

**Phase 0 — Stabilize (no UI change)**
1. Fix `docker/api.Dockerfile`: move `prisma migrate deploy` to container **start** (entrypoint), not `docker build`.
2. Fix `docker-compose.yml`: add a `web` service built from `docker/web.Dockerfile` (or switch nginx to proxy to a `next start` container); remove the empty `web_static` approach.
3. Pass `NEXT_PUBLIC_API_BASE` as a build ARG in `web.Dockerfile`; correct nginx fallback for Next.js.
4. Add `|| true`-free lint gate and run e2e in CI.

**Phase 1 — Close functional gaps (small, backend already exists)**
5. Add **pharmacy dispense** action to `/pharmacy` (calls existing `POST /pharmacy/dispense`).
6. Fix **doctors pagination** (real page state or server pagination).
7. Surface **appointment calendar** view (endpoint exists) or hide the unused endpoint.

**Phase 2 — Security hardening**
8. Add `@Roles()` to Notifications controller (or document owner-scope).
9. Gate/remove `/notifications/test`; de-duplicate `verify-otp`/`verify-email`.
10. Add login lockout/backoff policy; document CSP decision.

**Phase 3 — Data integrity**
11. Add FK/ownership convention for `*ById` columns; document global-unique-email decision.
12. Add DB index/constraint review for tenant queries.

**Phase 4 — Docs & release**
13. Create `docs/` (ER diagram, API guide, runbook).
14. Vercel (web) + API hosting setup with correct env; verify prod CORS/secrets.
15. Seed reminder jobs; final prod smoke test.

---

## 17. Overall Verdict

The application is **substantially complete and genuinely functional** — not a scaffold. Backend (156 endpoints), database (24 models, migrations applied), auth/RBAC, and 23/25 frontend pages are production-grade and **verified by 15 passing e2e tests plus live login**. The real gaps are concentrated in **deployment (Docker web tier), two UI features (pharmacy dispense, doctors pagination), one unused calendar endpoint, missing `docs/`, and CI not running tests** — plus minor security/consistency cleanups.

**Audit complete. Awaiting approval before any implementation begins.**
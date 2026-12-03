# MedCore HMS — Hospital Management System

A complete, production-ready, multi-tenant Hospital Management System built with a **Next.js 15 (React 19) frontend**, a **NestJS + Prisma + PostgreSQL** backend, and a real-time notification layer over Socket.IO.

> This is not a demo scaffold. Every button, table, form, chart, and export hits a real backend endpoint with full validation, RBAC, and tenant isolation.

## 🚀 Quick Start

1. Start databases (embedded PostgreSQL 16.16 on port 5433):

   ```bash
   npm run db:start
   ```

2. Install and seed demo data:

   ```bash
   npm run setup        # generates .env files, Prisma client, applies migrations
   npm run db:seed      # seeds 2 hospitals, 10 accounts, departments, patients, invoices
   ```

3. Start the frontend and API:

   ```bash
   npm run dev:web
   npm run dev:api
   ```

4. Open <http://localhost:3000> — log in with demo accounts (see [DEMO_CREDENTIALS.md](DEMO_CREDENTIALS.md)).

5. For production-style packaging:

   ```bash
   docker compose -f docker/docker-compose.yml up --build
   ```

## 🏗️ Architecture

```
medcore-hms/
├── apps/
│   ├── web/        Next.js 15 dashboard (React 19, TypeScript, Tailwind, Radix UI, Recharts)
│   └── api/        NestJS REST API (TypeScript, Prisma, PostgreSQL)
├── packages/
│   └── types/      shared domain contracts (roles, statuses, enums)
├── docker/         production packaging (nginx, postgres, redis, compose)
├── scripts/        setup.mjs (env generation), db.mjs (pg start/stop)
├── test/           e2e tests (supertest + axios)
├── README.md
├── PROJECT_PLAN.md
├── DEVELOPMENT_PROGRESS.md
└── DEMO_CREDENTIALS.md
```

## 🧑‍⚕️ Roles (all 9)

| Role | Dashboard focus |
|---|---|
| `SUPER_ADMIN` | Platform: hospitals, users, global analytics |
| `HOSPITAL_ADMIN` | Hospital: revenue, appointments, stock alerts, settings |
| `DOCTOR` | Appointments, patients, prescriptions, labs, EMR |
| `NURSE` | Vitals, labels, warded patients |
| `RECEPTIONIST` | Patient registration, appointment check-in, invoices |
| `LAB_TECHNICIAN` | Test orders, sample collection, results, report approval |
| `PHARMACIST` | Inventory, FIFO dispensing, expiry alerts, low-stock |
| `ACCOUNTANT` | Revenue, payments, reconciliation, CSVs, audit logs |
| `PATIENT` | Read-only view of their clinical/financial records |

## 📦 Backend Highlights

- **Prisma + PostgreSQL** — `apps/api/prisma/schema.prisma`
- **Multi-tenancy** — every mutable table carries `hospitalId`; services resolve hospital via `resolveHospitalId`/`tenantScope`; cross-hospital access is forbidden (RBAC-tested in `test/e2e.spec.ts`)
- **Security** — bcrypt (12 rounds), JWT access + refresh rotation with reuse detection, per-request token lookup on login, helmet, CORS allow-list, rate limiting (Throttler + OriginGuard), Zod validation on all inputs, encrypted gateway secrets in hospital settings
- **RBAC** — `RolesGuard` on every controller
- **Notifications** — Socket.IO (`notifications` namespace) + email/SMS optional adapters
- **Auditing** — every mutating operation logs to `AuditLog`
- **Soft deletes** — EMR records are never hard-deleted
- **PDFs** — visit captures, lab reports, invoices, receipts (pdf-lib, no network fonts)
- **Billing** — invoices from appointments/lab/prescriptions, tax/discounts, CSV export, Stripe/Razorpay REST verification, webhooks
- **Payments** — cash + online (server-side signature verification + webhooks)
- **Analytics** — role-aware overview, revenue trends, department/doctor/payment charts, CSV exports
- **Tests** — `npm run test:e2e` (12 e2e tests against the live NestJS app)

## 🖥️ Frontend Highlights

- Responsive layouts: fixed collapsible sidebar, top bar, content area
- Navigation per role (9 dashboards)
- Every list endpoint returns `{ data, meta }` pagination; tables include search, filters, sort, CSV/PDF export
- PDF downloads use `Content-Disposition: inline` for browser display

## ▶️ Development Scripts

```bash
npm run setup          # env files, Prisma client, migrations
npm run db:start/stop  # embedded PostgreSQL via db.mjs
npm run db:seed        # demo data
npm run dev:web        # http://localhost:3000
npm run dev:api        # http://localhost:4000 (global prefix api/v1)
npm run build          # web + api production builds
npm run typecheck      # API + web typechecks
npm run test:e2e       # backend e2e tests (uses embedded PG)
```

## 🧪 Testing

```bash
# API
npm run test:e2e --workspace @medcore/api
```

Expected: `Tests: 12 passed`.

## 🚦 Security

- Never use real patient data in the dev database.
- Rotate secrets when deploying; review the `.env.example` defaults.
- API at `http://localhost:4000/api/v1` (see Swagger at `http://localhost:4000/docs`).
- Frontend proxies API calls from the same origin; CORS allows only configured origins.

## 🚀 Production Deployment

| Layer | Target | Notes |
|---|---|---|
| Frontend | **Vercel** (`medcore-hms`) | Set `NEXT_PUBLIC_API_BASE` (build-time) to the API URL |
| Backend | **Vercel** (`api`) / EC2 / Docker | NestJS serverless or container; needs `DATABASE_URL` |
| Database | **Managed PostgreSQL 16** (Neon/RDS/Cloud SQL) | Pooled URL with `sslmode=require` |
| Redis | **Managed Redis 7** (optional) | Enables BullMQ jobs; else in-process |

Health checks: `GET /api/v1/health` (liveness) and `GET /api/v1/health/ready` (DB readiness).
Full variable reference: [ENVIRONMENT_VARIABLES.md](ENVIRONMENT_VARIABLES.md).
Production status & remediation: [PRODUCTION_READINESS_REPORT.md](PRODUCTION_READINESS_REPORT.md).

## 📄 Docs

- [ARCHITECTURE.md](ARCHITECTURE.md) — architecture diagram & component map
- [DATABASE_ER.md](DATABASE_ER.md) — database ER diagram
- [API_DOCUMENTATION.md](API_DOCUMENTATION.md) — REST API reference (Swagger at `/docs`)
- [ENVIRONMENT_VARIABLES.md](ENVIRONMENT_VARIABLES.md) — every env var explained
- [TEST_COVERAGE_REPORT.md](TEST_COVERAGE_REPORT.md) — test & coverage report
- [PROJECT_REPORT.md](PROJECT_REPORT.md) — project delivery report
- [PRODUCTION_READINESS_REPORT.md](PRODUCTION_READINESS_REPORT.md) — go-live checklist
- [DEMO_CREDENTIALS.md](DEMO_CREDENTIALS.md) — dev accounts (do not use in production)
- [SECURITY_AUDIT.md](SECURITY_AUDIT.md) — security control matrix
- [PHASE1_REPORT.md](PHASE1_REPORT.md), [PHASE2_REPORT.md](PHASE2_REPORT.md) — phase reports
- [PROJECT_PLAN.md](PROJECT_PLAN.md) — architecture, decisions, module roadmap
- [DEVELOPMENT_PROGRESS.md](DEVELOPMENT_PROGRESS.md) — live status of implementation
- `apps/api/prisma/schema.prisma` — canonical data model

# MedCore HMS — Project Report

## Overview
MedCore HMS is a multi-tenant, role-based Hospital Management SaaS: a Next.js 15
(React 19) frontend and a NestJS + Prisma + PostgreSQL backend, with real-time
notifications (Socket.IO), background jobs (BullMQ/Redis or in-process), billing with
Stripe/Razorpay verification, and full audit logging.

## Goals vs delivery
| Goal | Status |
|---|---|
| 9 role-based dashboards | ✅ Delivered (`SUPER_ADMIN` … `PATIENT`) |
| Multi-tenancy with isolation | ✅ Every table carries `hospitalId`; enforced in services, RBAC-tested |
| AuthN/AuthZ | ✅ JWT access + rotating refresh (reuse detection), RBAC on every controller |
| Clinical modules (EMR, eRx, labs, pharmacy) | ✅ Delivered with soft-delete EMR, FIFO dispensing |
| Billing & payments | ✅ Invoices, tax/discount, CSV/PDF, gateway verify + webhooks |
| Analytics & exports | ✅ Role-aware overview + revenue/dept/doctor/payment charts, CSV |
| Security hardening | ✅ Helmet, CORS allow-list, OriginGuard, Throttler, Zod, encrypted secrets |
| Tests | ✅ 42 e2e tests passing; coverage ~48% (below 80% target — see report) |
| Production build | ✅ Both `@medcore/api` and `@medcore/web` build cleanly |
| Health checks | ✅ `GET /api/v1/health` + `/health/ready` added |
| Live deployment | ⚠️ Frontend live & healthy; backend live but failing (missing `DATABASE_URL`) |

## Architecture & data
See `ARCHITECTURE.md` and `DATABASE_ER.md`. 20+ models, 3 migrations
(`init`, `prescription_dispensed_qty`, `add_relation_indexes`).

## Quality
- **Builds:** API `nest build` + `prisma generate` clean; Web `next build` 27 routes, types valid.
- **Typecheck:** `@medcore/api` and `@medcore/web` pass.
- **Tests:** 4 suites / 42 tests pass (`npm run test:e2e`).
- **Coverage:** 48.4% stmts / 36.29% branch / 39.14% funcs / 50.04% lines.

## Known gaps
- Test coverage below 80% target (payments, medical-records, laboratory, pharmacy, files, jobs, pdf).
- `prisma` config deprecation warning (Prisma 7 migration path).
- Live backend requires a managed `DATABASE_URL` to start (see readiness report).

## Deliverables index
`README.md`, `ARCHITECTURE.md`, `DATABASE_ER.md`, `API_DOCUMENTATION.md`,
`ENVIRONMENT_VARIABLES.md`, `TEST_COVERAGE_REPORT.md`, `DEMO_CREDENTIALS.md`,
`SECURITY_AUDIT.md`, `PHASE1_REPORT.md`, `PHASE2_REPORT.md`,
`PRODUCTION_READINESS_REPORT.md`.
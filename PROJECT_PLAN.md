# Project Plan — MedCore HMS

## Architecture

```
medcore-hms/
├── apps/web        Next.js 15 frontend (React 19)
├── apps/api        NestJS REST API
├── packages/types  Shared contracts
├── docker/         Production packaging
├── scripts/        setup.mjs, db.mjs
└── test/           e2e tests
```

## Tech Stack

**Frontend**: Next.js 15, React 19, TypeScript, Tailwind CSS (v3.4), Radix UI, Framer Motion, Lucide React, React Hook Form, Zod, TanStack Query, Zustand, Recharts.

**Backend**: NestJS 11, Prisma 6 (PostgreSQL 16), Passport + JWT, Zod validation, NestJSconfig, Helmet, CORS allow-list, Throttler.

**Infra**: Embedded PostgreSQL 16.16 (dev), Redis 7 + BullMQ (prod), Socket.IO, pdf-lib, nodemailer/Twilio (optional), Docker Compose, Nginx, GitHub Actions, Vercel.

## Architecture Decisions

1. **Monorepo, type-shared**: shared enums/status live in `@medcore/types`; the web app transpiles the shared package for type usage.
2. **Multi-tenancy**: every mutable Prisma model carries `hospitalId`; services use `tenantScope`/`resolveHospitalId`; `RolesGuard` + `resolveHospitalId` on every controller enforce isolation. Cross-hospital fetches (non-super-admin) are 403.
3. **Local DB**: no Docker/PostgreSQL installed → `embedded-postgres@16.16.0-beta.19` on port 5433. Docker Compose still provided for production parity.
4. **Env validation**: `scripts/setup.mjs` generates `.env`, `apps/api/.env`, `apps/web/.env.local` with random secrets; both apps validate env strictly on boot.
5. **Auth**: JWT access token (memory + 30s buffer refresh guard) + `medcore_rt` httpOnly refresh cookie (7d) with rotation + reuse detection.
6. **Secrets**: no hardcoded credentials; all secrets come from env; gateway secrets for Stripe/Razorpay encrypted in `hospital.settings` (AES-256-GCM via `ENCRYPTION_KEY`); never logged or exposed via API.
7. **PDFs**: pdf-lib with no network fonts; snapshots cached via `renderCached`.
8. **Backend-first**: every UI action calls real endpoints; exports (CSV) server-side; no fake success messages.

## Module Status (2026-11)

- [x] Scaffold & toolchain
- [x] Prisma schema + migrations (initial + `prescription_dispensed_qty`)
- [x] Infra (Prisma, audit, notifications, files, mail, sms, pdf, pdf)
- [x] Auth (register/login/refresh/logout/forgot/reset/OTP/email-verify/public hospitals/me/profile)
- [x] Hospitals, Departments, Rooms, Users, Doctors, Patients, Appointments (conflict detection, calendar, slots, check-in), Medical Records, Prescriptions, Pharmacy, Laboratory, Billing, Payments (Stripe/Razorpay test mode), Analytics, Settings, Audit, Notifications
- [x] API tests (e2e)

## Open Items

- BullMQ/Redis in-process scheduler is fallback when `REDIS_ENABLED=false`.
- `docs/` folder placeholder — user guide, ER diagram.
- Vercel deployment pipeline (prod deploys deferred).
- Nginx config for production.

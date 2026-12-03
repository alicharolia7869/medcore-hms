# MedCore HMS — Architecture

Multi-tenant, role-based Hospital Management System. Every mutable record is
scoped by `hospitalId`; clinical records are soft-deleted (never hard-deleted).

## High-level topology

```mermaid
flowchart LR
  subgraph Client["Browser"]
    UI["Next.js 15 / React 19<br/>Role dashboards (9 roles)"]
  end

  subgraph Edge["Vercel (Frontend)"]
    WEB["medcore-hms<br/>next start (Node 26)"]
  end

  subgraph Cloud["Hosted Backend (Vercel / EC2 / Docker)"]
    API["NestJS REST API<br/>/api/v1  +  Swagger /docs"]
    IO["Socket.IO<br/>notifications namespace"]
    JOBS["Jobs (BullMQ+Redis<br/>or in-process)"]
  end

  subgraph Data["Managed Data"]
    PG[("Managed PostgreSQL 16")]
    REDIS[("Managed Redis 7<br/>(optional)")]
  end

  UI -->|HTTPS + Bearer| WEB
  WEB -->|NEXT_PUBLIC_API_BASE| API
  UI -. 401 refresh .-> API
  API --> PG
  API --> REDIS
  API --> IO
  API --> JOBS
  JOBS --> REDIS
```

## Component responsibilities

| Layer | Tech | Responsibility |
|---|---|---|
| Frontend | Next.js 15, React 19, Tailwind, Radix UI, Recharts, TanStack Query, Zustand | Role-aware dashboards, tables, forms, charts, CSV/PDF export |
| API | NestJS 11, Prisma 6, Zod, Passport-JWT | REST + realtime, RBAC, validation, tenancy, audit |
| Auth | JWT access (15m) + rotating refresh (7d, httpOnly cookie, reuse detection) | Login, register, refresh, reset, verify |
| Data | PostgreSQL 16 (managed) via Prisma | System of record, multi-tenant |
| Jobs | BullMQ + Redis, or in-process scheduler | Reminders, inventory scan, lab escalation |
| Realtime | Socket.IO | In-app notifications |
| Files | Local disk (`UPLOAD_DIR`) or object storage | Uploads (PDF/PNG/JPG/WEBP, ≤5MB, UUID names) |

## Request lifecycle & cross-cutting guards

Global guards run in order for every request (`app.module.ts`):

1. **ThrottlerGuard** — rate limits (default 180/min, auth 20/min, login 10/min).
2. **OriginGuard** — CSRF defence for cookie-authenticated mutations (allow-list).
3. **JwtAuthGuard** — verifies Bearer token unless route is `@Public()`.
4. **RolesGuard** — enforces `@Roles(...)` RBAC.

Plus: Helmet security headers, strict CORS allow-list, global `AllExceptionsFilter`,
`trust proxy` for correct client IPs behind Vercel/ALB.

## Security controls (summary)

- bcrypt (12 rounds); JWT access + refresh rotation with reuse detection.
- Helmet, strict CORS, OriginGuard, Throttler rate limiting.
- Zod validation on all inputs; encrypted gateway secrets at rest (AES-256-GCM).
- Path-traversal-safe file resolution; MIME allow-list; UUID filenames.
- RBAC on every controller; tenant isolation enforced in services.
- Full audit logging of mutating operations.

See `SECURITY_AUDIT.md` for the detailed control matrix.
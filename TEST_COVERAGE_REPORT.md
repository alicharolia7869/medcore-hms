# Test Coverage Report

Generated: 2026-12-03 · Backend e2e suite with `--coverage`.

## Summary

| Metric | Value |
|---|---|
| Test suites | **4 passed / 4 total** |
| Tests | **42 passed / 42 total** |
| Duration | ~14.5 s |
| Statements | **48.4%** |
| Branches | **36.29%** |
| Functions | **39.14%** |
| Lines | **50.04%** |

## Suites
| File | Focus |
|---|---|
| `test/e2e.spec.ts` | End-to-end CRUD, RBAC, tenancy isolation |
| `test/phase1-auth.spec.ts` | Auth: register/login/refresh/rotation/reuse, RBAC |
| `test/phase2-management.spec.ts` | Management modules (hospitals, users, departments, etc.) |
| `test/security.spec.ts` | IDOR, cross-tenant, rate limit, validation, file safety |

## Coverage by module (highlights)

| Module | Stmts | Notes |
|---|---|---|
| `app.module` / modules (`*.module.ts`) | 100% | Wiring |
| `common/guards` | 90.4% | RBAC, JWT, origin guards |
| `audit` | 86.4% | |
| `auth` | 67.3% | controller 81.5%, service 57.8% |
| `departments` | 55.8% | |
| `doctors` | 65.3% | |
| `hospitals` | 67.4% | |
| `health` | 71.4% | new health endpoints |
| `patients` | ~46% | |
| `pharmacy` | low | service-heavy, needs tests |
| `laboratory` | 33.9% | lowest |
| `medical-records` | 31.5% | lowest |
| `billing` / `payments` | 35.5% / low | payments.service ~16% |
| `files` | 39.1% | |
| `jobs` | 32.4% | background workers |

## How to run
```bash
# Backend e2e + coverage (uses embedded PostgreSQL on :5433)
npm run db:up            # start embedded PG (separate terminal)
npm run test:e2e -w @medcore/api -- --coverage
```

## Gaps & recommendations
- Overall coverage (~48%) is **below the 80% target**. Lowest: `payments`,
  `medical-records`, `laboratory`, `pharmacy`, `files`, `jobs`, `pdf`.
- Priority: add service-level unit tests for billing/payment gateway verification,
  medical-records void/soft-delete, lab result/approval flow, and pharmacy FIFO dispense.
- Add Socket.IO gateway tests and file-upload safety tests.
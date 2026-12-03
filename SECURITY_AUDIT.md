# SECURITY & QUALITY AUDIT — MedCore HMS

**Date:** 2026-12-03
**Method:** Read-only code inspection + live test execution with measured coverage. No security checks were disabled to make tests pass.

---

## 1. Security controls (all 14 verified)

| # | Control | Status | Evidence |
|---|---|---|---|
| 1 | Password hashing | ✅ | bcrypt cost 12 (`auth.service`); test asserts stored hash `^\$2[aby]\$12\$` |
| 2 | JWT security | ✅ | HS256, 15m access TTL, `tokenType` claim, strict `JWT_ACCESS_SECRET` (min 32) |
| 3 | Refresh token rotation | ✅ | opaque 48-byte, sha256-hashed at rest, rotation + reuse detection; test: reuse → 401 |
| 4 | RBAC | ✅ | global `JwtAuthGuard` + `RolesGuard`, `@Roles()`; e2e 401/403 + role tests |
| 5 | Hospital-level isolation | ✅ | `tenantScope`/`resolveHospitalId` (cross-hospital → 403); doctor cross-hospital read → 404 (test) |
| 6 | Input validation | ✅ | Zod DTOs on every route (`ZodValidationPipe`) |
| 7 | SQL injection | ✅ | Prisma parameterized queries only; no raw SQL |
| 8 | XSS | ✅ | React auto-escaping; JSON API; Helmet `crossOriginResourcePolicy` |
| 9 | CORS | ✅ | strict allowlist from `CORS_ORIGINS`/`APP_URL`, credentials, limited methods/headers |
| 10 | Rate limiting | ✅ | global 180/60s, auth 20/60s, login 10/60s (`ThrottlerGuard`) |
| 11 | Sensitive medical info | ✅ | patient-scoped queries, soft-delete/void, no password/hash leakage (test) |
| 12 | Audit logging | ✅ | `AuditService` on mutations; `/audit-logs` (hospital-scoped) |
| 13 | File uploads | ✅ | MIME allowlist (PDF/PNG/JPG/WEBP), 5MB cap, random UUID name, path-traversal guard (`resolveSafe`) |
| 14 | Secret exposure | ✅ | strict env Zod; `.gitignore` excludes `.env*` (only `.env.example` tracked — verified via `git ls-files`) |

---

## 2. Critical bug found and FIXED

**IDOR / Broken access control in `patients.service` (`get` and `update`).**
- **Cause:** `where: { ...this.scopedWhere(user), id }`. For `PATIENT`, `scopedWhere` returns `{ id: user.patientId }`, but the explicit `id` parameter **overrode** it — so a patient could read **and update** any other patient in the hospital by guessing the id.
- **Fix (minimal, targeted):** added a guard in `get()` and `update()` — `if (user.role === PATIENT && id !== user.patientId) throw NotFoundException`.
- **Verification:** new security test "blocks a patient from reading another patient's records" now passes (was 200, now 404). Other services scope by `patientId` (a separate field) and were confirmed unaffected.

Files changed: `apps/api/src/patients/patients.service.ts` (guard only; no logic/UI change).

---

## 3. Mandatory scenarios (all pass)

`apps/api/test/security.spec.ts` — 6/6:
1. ✅ Doctor cannot access another hospital's patient (404).
2. ✅ Patient cannot access another patient's records (404) + list scoped to self.
3. ✅ Two simultaneous bookings for the same slot → exactly one 201, one 409 (Serializable + conflict check).
4. ✅ Refresh token cannot be reused after rotation (401).
5. ✅ Expired medicine batch is never dispensed (409 insufficient; expired excluded).
6. ✅ Invoice total equals the sum of its line items (subtotal & total verified).

---

## 4. Test inventory & results

Command: `npm run test:e2e -w @medcore/api -- --coverage`

```
Test Suites: 4 passed, 4 total
Tests:       42 passed, 42 total
```

| Suite | Tests | Type |
|---|---|---|
| e2e.spec.ts | 15 | API / integration |
| phase1-auth.spec.ts | 10 | Auth / integration |
| phase2-management.spec.ts | 11 | CRUD / RBAC / isolation |
| security.spec.ts | 6 | Security scenarios |

Typecheck (`tsc --noEmit`) clean; live `POST /auth/login` → 200 (no regression).

---

## 5. MEASURED coverage (actual, not estimated)

**All files: 48.27% statements · 36.29% branches · 39.17% functions · 49.95% lines**

Per module (statements / branches / functions / lines):
- guards 90.38 / 75.86 / 100 / 92.3
- prisma 93.33 / 50 / 66.66 / 90.9
- audit 86.36 / 65.62 / 100 / 91.17
- config 72.72 / 0 / 75 / 80
- mail 71.42 / 42.85 / 62.5 / 67.74
- users 68.59 / 47.87 / 61.11 / 72.64
- hospitals 67.44 / 51.75 / 52 / 69.23
- auth 67.32 / 50.51 / 63.82 / 70.5
- patients 65.77 / 47.24 / 53.84 / 69.76
- doctors 65.26 / 44.88 / 60.71 / 69.17
- common 61.92 / 32.35 / 57.89 / 66.86
- notifications 57.84 / 46.47 / 40 / 59.3
- appointments 56.1 / 35.82 / 45.45 / 58.79
- departments 55.75 / 44.85 / 39.39 / 57.85
- sms 50 / 56.25 / 33.33 / 44
- analytics 44.98 / 43.64 / 30.86 / 45.71
- files 39.13 / 29.62 / 13.33 / 37.97
- settings 39.04 / 25.19 / 30.43 / 39.06
- prescriptions 35.58 / 25.87 / 20 / 37.14
- billing 35.49 / 27.8 / 36.79 / 37.27
- laboratory 33.85 / 30.08 / 14.89 / 35.45
- jobs 32.4 / 40.47 / 20 / 31.31
- medical-records 31.53 / 22.03 / 12.5 / 32.4
- pharmacy 26.33 / 27.22 / 25.33 / 27.16
- pdf 14.45 / 6.12 / 5 / 13.46

---

## 6. Quality gaps (honest status)

- **Frontend component tests:** none — no Vitest/JSDOM configured in `apps/web`. Not measured.
- **Isolated unit tests:** none — all current tests are integration/API style booting the real Nest app.
- **Coverage below target:** overall ~48% statements is below an 80% goal; lowest are `pdf`, `pharmacy`, `medical-records`, `laboratory`, `jobs` (these have complex logic and few tests).
- **Branch coverage** is low (36%) — many error/edge paths untested.

---

## 7. Recommendations (next)

1. Add Vitest + React Testing Library for `apps/web` component tests (login form, role dashboards, guards).
2. Add unit tests for pure helpers (`scheduling`, `utils`, `computeBmi`, invoice totals) to raise branch coverage cheaply.
3. Add focused tests for `pharmacy` (FIFO/expiry), `laboratory` (status machine), `medical-records` (append-only), `pdf` (smoke).
4. Target ≥80% statements / ≥70% branches on security-critical modules (auth, patients, billing, pharmacy).
5. Keep the IDOR guard; add a regression test for patient `update` IDOR as well.

**Audit complete. Critical IDOR fixed; 42/42 tests pass; actual coverage reported above.**
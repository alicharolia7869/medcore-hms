# Demo Credentials (Development Only)

> ⚠️ **Development only.** These accounts are seeded by the API seed script. They use the weak default password `Medcore@123`. **Change them before any production deployment.**

> 🔒 **Security policy:** No real patient data is seeded. All seeded records use fictional hospital, doctor, patient, and account data.

## Environment

Local development uses embedded PostgreSQL 16.16 on port `5433` (real PostgreSQL). Redis is optional; BullMQ is disabled unless `REDIS_ENABLED=true`.

## Default Password

```
MEDCORE_SEED_PASSWORD  (default: Medcore@123)
```

## Development Accounts

| Email | Role | Hospital |
|---|---|---|
| superadmin@medcore.dev | SUPER_ADMIN | General Hospital of Midwest (GHM) |
| admin@medcore.dev | HOSPITAL_ADMIN | General Hospital of Midwest (GHM) |
| admin.gvmc@medcore.dev | HOSPITAL_ADMIN | General Hospital of Valley (GHV) |
| doctor@medcore.dev | DOCTOR | General Hospital of Midwest (GHM) |
| nurse@medcore.dev | NURSE | General Hospital of Midwest (GHM) |
| reception@medcore.dev | RECEPTIONIST | General Hospital of Midwest (GHM) |
| lab@medcore.dev | LAB_TECHNICIAN | General Hospital of Midwest (GHM) |
| pharmacy@medcore.dev | PHARMACIST | General Hospital of Midwest (GHM) |
| accounts@medcore.dev | ACCOUNTANT | General Hospital of Midwest (GHM) |
| patient@medcore.dev | PATIENT | General Hospital of Midwest (GHM) |

> patients `Priya Sharma`, `Ashok Patel`, etc. log in with the same password.

## Re-run Seeding

```bash
cd apps/api
npm run db:seed        # prisma seed (idempotent — clears and re-seeds)
```

See [README.md](../README.md) for details.

# API Documentation

- **Base URL:** `https://<host>/api/v1` (local: `http://localhost:4000/api/v1`)
- **Interactive Swagger UI:** `/docs` (e.g. `http://localhost:4000/docs`)
- **Auth:** `POST /auth/login` → `accessToken`; send `Authorization: Bearer <token>`.
  Refresh token is set as an httpOnly cookie; `POST /auth/refresh` rotates it.
- **Pagination:** list endpoints return `{ data, meta }`; query `page`, `pageSize`, `search`.
- **Errors:** `{ statusCode, message, error }` (Zod validation → 400 with `message[]`).

## Health
| Method | Path | Auth | Description |
|---|---|---|---|
| GET | `/health` | Public | Liveness (uptime, version, env) |
| GET | `/health/ready` | Public | Readiness — `SELECT 1` DB probe (200/503) |

## Authentication `/auth`
| Method | Path | Auth | Notes |
|---|---|---|---|
| POST | `/register` | Public | Rate-limited 6/h |
| POST | `/login` | Public | 10/min; sets refresh cookie |
| POST | `/refresh` | Public | Rotates refresh token |
| POST | `/logout` | Public | Revokes refresh token |
| GET/PATCH | `/me` | Bearer | Profile |
| POST | `/change-password` | Bearer | |
| POST | `/forgot-password`, `/reset-password` | Public | |
| POST | `/resend-verification`, `/verify-email`, `/verify-otp` | Public | |
| GET | `/hospitals/public` | Public | |

## Core modules (all require Bearer + RBAC)
| Module | Prefix | Representative endpoints |
|---|---|---|
| Users | `/users` | GET, POST, PATCH `/:id`, `PATCH /:id/status`, POST `/:id/reset-password`, DELETE `/:id`, GET `/role-summary` |
| Hospitals | `/hospitals` | GET, POST, GET `/:id`, PATCH `/:id`, POST `/:id/verify|suspend|activate`, PUT `/:id/subscription`, GET `/stats/platform` |
| Departments / Rooms | `/departments`, `/rooms` | CRUD + `/rooms/summary`, `/rooms/:id/occupancy` |
| Doctors | `/doctors` | CRUD + `/options`, `/me`, `/:id/availability`, PUT `/:id/schedule` |
| Patients | `/patients` | CRUD + `/options`, `/stats`, `/me` (patient self) |
| Appointments | `/appointments` | CRUD + `/calendar`, `/today`, `/slots`, `/:id/status`, `/:id/check-in` |
| Medical Records | `/medical-records` | CRUD + `/:id/vitals`, `/:id/void` (soft) |
| Prescriptions | `/prescriptions` | CRUD + `/pending-count`, `/:id/pdf`, `/:id/issue`, `/:id/cancel` |
| Pharmacy | `/pharmacy` | `/medicines` CRUD, `/batches`, `/stock/adjust`, `/dispense`, `/transactions`, `/alerts`, `/stats` |
| Laboratory | `/laboratory` | `/tests` CRUD, `/orders` CRUD, `/:id/collect|results|approve|status`, `/:id/pdf`, `/stats` |
| Billing | `/billing` | `/invoices` CRUD, `/invoices/export`, `/:id/pdf`, `/from-appointment|from-lab-order|from-prescription`, `/:id/cancel`, `/summary` |
| Payments | `/payments` | CRUD, `/gateway/status`, `/gateway/order`, `/:id/verify`, `/:id/refund`, `/:id/pdf` |
| Webhooks | `/webhooks` | POST `/stripe`, POST `/razorpay` (signature-verified, no Origin) |
| Settings | `/settings` | GET/PATCH, `/gateways` (encrypted), `/platform/stats`, `/hospitals`, `/hospitals/:id/status|subscription` |
| Analytics | `/analytics` | `/overview`, `/revenue`, `/appointments`, `/patients`, `/departments`, `/doctors`, `/pharmacy`, `/payments`, `/export` |
| Notifications | `/notifications` | GET, `/unread-count`, PATCH `/read-all`, PATCH `/:id/read`, POST `/test` |
| Files | `/files` | POST `/upload`, GET, GET `/:hospitalId/:fileName`, DELETE |
| Audit Logs | `/audit-logs` | GET (RBAC) |

## Example — login
```bash
curl -X POST https://api-phi-ebon-57.vercel.app/api/v1/auth/login \
  -H 'Content-Type: application/json' \
  -d '{"email":"admin@medcore.dev","password":"Medcore@123"}'
# → { "user": {...}, "accessToken": "<jwt>" }
```

## Realtime
Socket.IO namespace `/notifications` — clients authenticate with the access token and
receive in-app notifications (appointment reminders, lab results, stock alerts).
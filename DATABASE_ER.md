# MedCore HMS — Database ER Diagram

PostgreSQL 16, modeled with Prisma (`apps/api/prisma/schema.prisma`).
All hospital-scoped tables carry `hospitalId`. Clinical records use soft deletes.

## Entity relationships (core)

```mermaid
erDiagram
  Hospital ||--o{ User : has
  Hospital ||--|| Subscription : has
  Hospital ||--o{ Department : has
  Hospital ||--o{ Doctor : employs
  Hospital ||--o{ Patient : registers
  Hospital ||--o{ Appointment : schedules
  Hospital ||--o{ MedicalRecord : stores
  Hospital ||--o{ Prescription : issues
  Hospital ||--o{ Medicine : stocks
  Hospital ||--o{ LabOrder : orders
  Hospital ||--o{ Invoice : bills
  Hospital ||--o{ Payment : receives
  Hospital ||--o{ Room : owns

  User ||--o{ RefreshToken : has
  User ||--o| Doctor : "is a"
  User ||--o| Patient : "is a"
  User ||--o{ Notification : receives
  User ||--o{ AuditLog : generates

  Department ||--o{ Doctor : contains
  Doctor ||--o{ DoctorSchedule : has
  Doctor ||--o{ Appointment : attends
  Doctor ||--o{ MedicalRecord : authors
  Doctor ||--o{ Prescription : writes
  Doctor ||--o{ LabOrder : orders

  Patient ||--o{ Appointment : books
  Patient ||--o{ MedicalRecord : has
  Patient ||--o{ Prescription : has
  Patient ||--o{ LabOrder : has
  Patient ||--o{ Invoice : owes
  Patient ||--o| Address : lives_at

  Appointment ||--o{ MedicalRecord : produces
  Appointment ||--o{ Prescription : produces
  Appointment ||--o{ LabOrder : produces
  Appointment ||--o{ Invoice : bills

  MedicalRecord ||--o{ Prescription : contains
  Prescription ||--o{ PrescriptionItem : has
  Medicine ||--o{ PrescriptionItem : referenced_by
  Medicine ||--o{ MedicineBatch : has
  Medicine ||--o{ InventoryTransaction : tracks
  MedicineBatch ||--o{ InventoryTransaction : tracks

  LabOrder ||--o{ LabResult : has
  LabTest ||--o{ LabResult : defines

  Invoice ||--o{ InvoiceItem : has
  Invoice ||--o{ Payment : paid_by
```

## Key models & notable fields

| Model | Purpose | Notable fields / constraints |
|---|---|---|
| `Hospital` | Tenant root | `slug`/`code` unique, `status`, `settings` (encrypted JSON) |
| `User` | Identity + auth | `email` unique, `role` (9 roles), `passwordHash`, reset/verify tokens |
| `RefreshToken` | Rotation + reuse detection | `tokenHash` unique, `familyId`, `revokedAt`, `replacedByTokenId` |
| `Doctor` / `Patient` | 1:1 with `User` | `Doctor.departmentId`, `Patient.patientCode` unique per hospital |
| `Appointment` | Scheduling | `status`, `type`, `scheduledAt`, check-in/complete timestamps |
| `MedicalRecord` | EMR (soft delete) | vitals, diagnosis, `isVoided`/`voidedAt`, `attachments[]` |
| `Prescription` / `PrescriptionItem` | eRx + dispensing | `status`, `PrescriptionItem.dispensedQuantity` |
| `Medicine` / `MedicineBatch` / `InventoryTransaction` | Pharmacy + FIFO | batch `expiryDate`, txn `type`/`balance` |
| `LabTest` / `LabOrder` / `LabResult` | Diagnostics | order `status`, result `isAbnormal`, `reportFileUrl` |
| `Invoice` / `InvoiceItem` / `Payment` | Billing | tax/discount, `balanceDue`, gateway refs, refunds |
| `Notification` / `AuditLog` | Ops | severity/type enums, `metadata` JSON, IP/user-agent |

## Enums
`Role`, `HospitalStatus`, `SubscriptionPlan/Status`, `Gender`, `BloodGroup`,
`PatientStatus`, `AppointmentStatus/Type`, `PrescriptionStatus`, `LabOrderStatus`,
`LabPriority`, `InventoryTxnType`, `InvoiceStatus`, `InvoiceItemCategory`,
`PaymentMethod/Status`, `NotificationType/Severity`, `RoomType/Status`, `AuditAction`.

## Indexing
Every `*ById` foreign key is indexed (migration `20261203042722_add_relation_indexes`),
plus composite indexes for common tenant + time / status queries.

## Migrations
`prisma/migrations/`: `init`, `prescription_dispensed_qty`, `add_relation_indexes`.
Apply with `npm run db:deploy` (`prisma migrate deploy`).
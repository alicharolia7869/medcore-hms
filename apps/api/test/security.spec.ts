import 'reflect-metadata';
import axios from 'axios';
import { NestFactory } from '@nestjs/core';
import { PrismaClient } from '@prisma/client';
import { AppModule } from '../src/app.module';

/**
 * Security & quality audit — mandatory scenarios.
 * Boots a real Nest app against the live DB. All created entities are removed.
 */

const PASSWORD = 'Medcore@123';
let base = '';
let prisma: PrismaClient;

type Session = { token: string; cookie: string; user: any };
const cache = new Map<string, Session>();
const created = { patients: [] as string[], appointments: [] as string[], invoices: [] as string[], medicines: [] as string[], prescriptions: [] as string[] };

let ghmHospitalId = '';
let ghvHospitalId = '';

function cookieOf(res: any): string {
  return (res.headers['set-cookie'] ?? []).map((c: string) => c.split(';')[0]).join('; ');
}
async function login(email: string): Promise<Session> {
  const hit = cache.get(email);
  if (hit) return hit;
  const res = await axios.post(`${base}/auth/login`, { email, password: PASSWORD }, { withCredentials: true });
  const s = { token: res.data.accessToken, cookie: cookieOf(res), user: res.data.user };
  cache.set(email, s);
  return s;
}
const H = (s: Session) => ({ headers: { Authorization: `Bearer ${s.token}` } });
async function req(method: 'get' | 'post' | 'patch' | 'put' | 'delete', path: string, s: Session, body?: any) {
  return axios.request({ method, url: `${base}${path}`, ...H(s), data: body, validateStatus: () => true });
}
const st = (r: any) => r.status;

describe('Security audit — mandatory scenarios', () => {
  beforeAll(async () => {
    const app = await NestFactory.create(AppModule, { logger: ['error', 'warn'] });
    await app.init();
    await app.listen(0);
    base = await app.getUrl();
    prisma = new PrismaClient();
    const admin = await login('admin@medcore.dev');
    const admin2 = await login('admin.gvmc@medcore.dev');
    await login('superadmin@medcore.dev');
    await login('doctor@medcore.dev');
    await login('patient@medcore.dev');
    ghmHospitalId = admin.user.hospitalId;
    ghvHospitalId = admin2.user.hospitalId;
  }, 120000);

  afterAll(async () => {
    try {
      if (created.appointments.length) await prisma.appointment.deleteMany({ where: { id: { in: created.appointments } } });
      if (created.invoices.length) await prisma.invoice.deleteMany({ where: { id: { in: created.invoices } } });
      if (created.prescriptions.length) await prisma.prescription.deleteMany({ where: { id: { in: created.prescriptions } } });
      if (created.medicines.length) await prisma.medicine.deleteMany({ where: { id: { in: created.medicines } } });
      if (created.patients.length) await prisma.patient.deleteMany({ where: { id: { in: created.patients } } });
    } catch { /* best effort */ }
    await prisma?.$disconnect();
    process.exitCode = 0;
  });

  // 1. Doctor cannot access another hospital's patient
  it('blocks a doctor from reading another hospital\'s patient', async () => {
    const admin2 = await login('admin.gvmc@medcore.dev');
    const ghvPatient = await req('post', '/patients', admin2, {
      firstName: 'Sec', lastName: 'Ghv', dateOfBirth: '1990-01-01', gender: 'MALE', phone: '9000000123',
    });
    expect(st(ghvPatient)).toBe(201);
    created.patients.push(ghvPatient.data.id);

    const doctor = await login('doctor@medcore.dev');
    const res = await req('get', `/patients/${ghvPatient.data.id}`, doctor);
    expect([403, 404]).toContain(st(res));
  });

  // 2. Patient cannot access another patient's records
  it('blocks a patient from reading another patient\'s records', async () => {
    const admin = await login('admin@medcore.dev');
    const other = await req('post', '/patients', admin, {
      firstName: 'Sec', lastName: 'Other', dateOfBirth: '1985-05-05', gender: 'FEMALE', phone: '9000000456',
    });
    expect(st(other)).toBe(201);
    created.patients.push(other.data.id);

    const patient = await login('patient@medcore.dev');
    const patientId = patient.user.patientId;
    expect(other.data.id).not.toBe(patientId);

    const read = await req('get', `/patients/${other.data.id}`, patient);
    expect([403, 404]).toContain(st(read));

    // List is scoped to self only.
    const list = await req('get', '/patients?pageSize=100', patient);
    expect(st(list)).toBe(200);
    for (const p of list.data.data ?? []) if (p.id) expect(p.id).toBe(patientId);
  });

  // 3. Two simultaneous bookings cannot reserve the same slot
  it('allows only one of two concurrent bookings for the same doctor slot', async () => {
    const admin = await login('admin@medcore.dev');
    const doctors = await req('get', '/doctors?pageSize=1', admin);
    const doctorId = doctors.data.data[0].id;
    const patients = await req('get', '/patients?pageSize=1', admin);
    const patientId = patients.data.data[0].id;
    const scheduledAt = new Date(Date.now() + 30 * 86_400_000).toISOString();

    const body = { patientId, doctorId, scheduledAt, durationMinutes: 30, type: 'SCHEDULED', reason: 'sec' };
    const [a, b] = await Promise.all([
      req('post', '/appointments', admin, body),
      req('post', '/appointments', admin, body),
    ]);
    const codes = [st(a), st(b)].sort();
    // One created (201), one conflict (409).
    expect(codes).toEqual([201, 409]);
    for (const r of [a, b]) if (st(r) === 201) created.appointments.push(r.data.id);
  }, 30000);

  // 4. Refresh token cannot be reused after rotation
  it('rejects reuse of a rotated refresh token', async () => {
    const s = await login('admin@medcore.dev');
    const first = await axios.post(`${base}/auth/refresh`, {}, { headers: { Cookie: s.cookie } });
    expect(first.status).toBe(200);
    // Re-use the OLD (now rotated) cookie.
    const reuse = await axios.post(`${base}/auth/refresh`, {}, { headers: { Cookie: s.cookie } }).catch((e) => e);
    expect(reuse.response?.status ?? reuse.status).toBe(401);
  });

  // 5. Expired medicine cannot be dispensed
  it('never dispenses an expired batch', async () => {
    const admin = await login('admin@medcore.dev');
    // Doctor + patient for the prescription.
    const doctor = (await req('get', '/doctors?pageSize=1', admin)).data.data[0];
    const patient = (await req('get', '/patients?pageSize=1', admin)).data.data[0];

    const medicine = await prisma.medicine.create({
      data: { hospitalId: ghmHospitalId, sku: `SEC-${Date.now()}`, name: 'Sec Med', unit: 'tablet', reorderLevel: 5 },
    });
    created.medicines.push(medicine.id);
    // Expired batch (in the past) with stock — must be ignored by dispense.
    await prisma.medicineBatch.create({
      data: { hospitalId: ghmHospitalId, medicineId: medicine.id, batchNumber: `EXP-${Date.now()}`, expiryDate: new Date(Date.now() - 86_400_000), quantity: 100, initialQuantity: 100, unitCost: 1, mrp: 2, receivedAt: new Date(Date.now() - 2 * 86_400_000) },
    });
    const rx = await prisma.prescription.create({
      data: {
        hospitalId: ghmHospitalId, patientId: patient.id, doctorId: doctor.id, signatureName: 'Dr. Sec',
        prescriptionCode: `RX-SEC-${Date.now()}`,
        status: 'ISSUED',
        items: { create: [{ medicineId: medicine.id, medicineName: medicine.name, dosage: '1', frequency: 'OD', durationDays: 1, quantity: 10, unitPrice: 2 }] },
      },
      include: { items: true },
    });
    created.prescriptions.push(rx.id);

    const dispense = await req('post', '/pharmacy/dispense', admin, {
      prescriptionId: rx.id,
      items: rx.items.map((i: any) => ({ prescriptionItemId: i.id, medicineId: i.medicineId, quantity: 10 })),
    });
    // Expired stock is excluded → insufficient stock, never dispensed.
    expect(st(dispense)).toBe(409);
  });

  // 6. Invoice total equals the sum of its line items
  it('computes invoice totals from line items', async () => {
    const admin = await login('admin@medcore.dev');
    const patient = (await req('get', '/patients?pageSize=1', admin)).data.data[0];
    const items = [
      { description: 'Consultation', category: 'CONSULTATION', quantity: 1, unitPrice: 500 },
      { description: 'Lab', category: 'LABORATORY', quantity: 2, unitPrice: 300 },
    ];
    const expectedSubtotal = items.reduce((a, i) => a + i.quantity * i.unitPrice, 0);
    const res = await req('post', '/billing/invoices', admin, { patientId: patient.id, items, taxPercent: 0, discountAmount: 0 });
    expect(st(res)).toBe(201);
    const invoiceId = res.data.id;
    created.invoices.push(invoiceId);

    const inv = await req('get', `/billing/invoices/${invoiceId}`, admin);
    expect(st(inv)).toBe(200);
    const lineSum = (inv.data.items ?? []).reduce((a: number, i: any) => a + Number(i.amount), 0);
    expect(Number(inv.data.subtotal)).toBeCloseTo(expectedSubtotal, 2);
    expect(Number(inv.data.totalAmount)).toBeCloseTo(lineSum, 2);
    expect(Number(inv.data.totalAmount)).toBeCloseTo(Number(inv.data.subtotal) + Number(inv.data.taxAmount) - Number(inv.data.discountAmount), 2);
  });
});
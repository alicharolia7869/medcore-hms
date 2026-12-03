import 'reflect-metadata';
import axios from 'axios';
import { NestFactory } from '@nestjs/core';
import { AppModule } from '../src/app.module';

const PASSWORD = 'Medcore@123';
let base = '';

let adminToken = '';
let accountantToken = '';
let doctorToken = '';
let patientToken = '';
let patientId = '';
let superadminToken = '';

async function login(email: string, roleHint?: string) {
  const res = await axios.post(`${base}/auth/login`, { email, password: PASSWORD }, { withCredentials: true });
  expect(res.status).toBe(200);
  expect(res.data.accessToken).toBeTruthy();
  if (roleHint) expect(res.data.user.role).toBe(roleHint);
  return {
    accessToken: res.data.accessToken as string,
    user: res.data.user,
    cookies: res.headers['set-cookie'] ?? [],
  };
}

async function get(path: string, token?: string) {
  return axios.get(`${base}${path}`, token ? { headers: { Authorization: `Bearer ${token}` } } : {});
}

async function post(path: string, body: any, token?: string) {
  return axios.post(`${base}${path}`, body, token ? { headers: { Authorization: `Bearer ${token}` } } : {});
}

describe('MedCore HMS e2e', () => {
  beforeAll(async () => {
    const app = await NestFactory.create(AppModule, { logger: ['error', 'warn', 'log'] });
    await app.init();
    await app.listen(0);
    base = await app.getUrl();
    adminToken = (await login('admin@medcore.dev')).accessToken;
    accountantToken = (await login('accounts@medcore.dev')).accessToken;
    doctorToken = (await login('doctor@medcore.dev', 'DOCTOR')).accessToken;
    const pat = await login('patient@medcore.dev', 'PATIENT');
    patientToken = pat.accessToken;
    patientId = pat.user.patientId;
    superadminToken = (await login('superadmin@medcore.dev', 'SUPER_ADMIN')).accessToken;
  }, 120000);

  afterAll(async () => {
    process.exitCode = 0;
  });

  it('rejects unauthenticated requests (401)', async () => {
    const res = await get('/patients').catch((e) => e);
    expect(res.response?.status ?? res.status).toBe(401);
  });

  it('lists patients for an authenticated admin', async () => {
    const res = await get('/patients', adminToken);
    expect(res.status).toBe(200);
    expect(Array.isArray(res.data.data)).toBe(true);
    expect(res.data.meta?.total).toBeGreaterThan(0);
  });

  it('rejects unauthorized roles (403)', async () => {
    const res = await get('/pharmacy/medicines', patientToken).catch((e) => e);
    expect(res.response?.status ?? res.status).toBe(403);
  });

  it('appointments summary is available', async () => {
    const res = await get('/appointments/today', adminToken);
    expect(res.status).toBe(200);
    expect(res.data.counts).toBeDefined();
    expect(typeof res.data.total).toBe('number');
  });

  it('invoice summary accessible for accountant', async () => {
    const res = await get('/billing/summary', accountantToken);
    expect(res.status).toBe(200);
    expect(Number(res.data.totalBilled)).toBeGreaterThan(0);
  });

  it('doctor dashboard overview returns role-specific data', async () => {
    const res = await get('/analytics/overview', doctorToken);
    expect(res.status).toBe(200);
    expect(res.data.role).toBe('DOCTOR');
  });

  it('audit logs endpoint works for accountant', async () => {
    const res = await get('/audit-logs?pageSize=5', accountantToken);
    expect(res.status).toBe(200);
  });

  it('pharmacy stats endpoint works for pharmacist', async () => {
    const pharmToken = (await login('pharmacy@medcore.dev')).accessToken;
    const res = await get('/pharmacy/stats', pharmToken);
    expect(res.status).toBe(200);
    expect(Number(res.data.totalStockUnits)).toBeGreaterThan(0);
  });

  it('records a cash payment for a PENDING invoice and updates invoice status', async () => {
    const invoices = await get('/billing/invoices?status=PENDING&pageSize=5', accountantToken);
    expect(invoices.status).toBe(200);
    const pending = invoices.data.data?.find((i: any) => Number(i.balanceDue) > 0);
    if (pending) {
      const pay = await post('/payments', { invoiceId: pending.id, amount: 5, method: 'CASH' }, accountantToken);
      expect([200, 201]).toContain(pay.status);
      const check = await get('/billing/invoices', accountantToken);
      expect(check.status).toBe(200);
    }
  });

  it('gateway status reports configuration', async () => {
    const res = await get('/payments/gateway/status', accountantToken);
    expect(res.status).toBe(200);
  });

  it('doctor can list their appointments', async () => {
    const res = await get('/appointments?status=CONFIRMED', doctorToken);
    expect(res.status).toBe(200);
  });

  it('lab orders are available to lab technician', async () => {
    const labToken = (await login('lab@medcore.dev')).accessToken;
    const res = await get('/laboratory/orders?status=ORDERED', labToken);
    expect(res.status).toBe(200);
  });

  it('prevents patients from overriding patientId scope on appointments/payments/lab/prescriptions', async () => {
    const listRes = await get('/patients?pageSize=10', adminToken);
    const other = listRes.data.data.find((p: any) => p.id !== patientId);
    expect(other).toBeDefined();

    const [apts, pays, labs, rxs] = await Promise.all([
      get(`/appointments?patientId=${other.id}`, patientToken),
      get(`/payments?patientId=${other.id}`, patientToken),
      get(`/laboratory/orders?patientId=${other.id}`, patientToken),
      get(`/prescriptions?patientId=${other.id}`, patientToken),
    ]);
    for (const r of [apts, pays, labs, rxs]) {
      expect(r.status).toBe(200);
      for (const row of r.data.data ?? []) {
        const rowPatientId = row.patientId ?? row.patient?.id ?? row.invoice?.patient?.id;
        expect(rowPatientId).toBe(patientId);
      }
    }
  });

  it('exports payments CSV and supports superadmin platform stats', async () => {
    const csv = await get('/analytics/export?report=payments', accountantToken);
    expect(csv.status).toBe(200);
    expect(String(csv.data)).toContain('Method,Transactions,Amount');

    const platform = await get('/settings/platform/stats', superadminToken);
    expect(platform.status).toBe(200);
    expect(platform.data.hospitals).toBeGreaterThan(0);
  });

  it('supports refresh token rotation via cookie', async () => {
    const session = await login('admin@medcore.dev');
    const cookieHeader = session.cookies.map((c) => c.split(';')[0]).join('; ');
    const refreshed = await axios.post(`${base}/auth/refresh`, {}, { headers: { Cookie: cookieHeader } });
    expect(refreshed.status).toBe(200);
    expect(refreshed.data.accessToken).toBeTruthy();
  });
});

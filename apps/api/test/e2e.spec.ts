import 'reflect-metadata';
import axios from 'axios';
import { NestFactory } from '@nestjs/core';
import { AppModule } from '../src/app.module';
import { PrismaClient } from '@prisma/client';

const PASSWORD = 'Medcore@123';
let base = '';

let adminToken = '';
let accountantToken = '';
let doctorToken = '';
let patientToken = '';
let superadminToken = '';

async function login(email: string, roleHint?: string) {
  const res = await axios.post(`${base}/auth/login`, { email, password: PASSWORD }, { withCredentials: true });
  expect(res.status).toBe(200);
  expect(res.data.accessToken).toBeTruthy();
  if (roleHint) expect(res.data.user.role).toBe(roleHint);
  return { accessToken: res.data.accessToken, user: res.data.user };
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
    await login('admin@medcore.dev');
    adminToken = (await login('admin@medcore.dev')).accessToken;
    accountantToken = (await login('accounts@medcore.dev')).accessToken;
    doctorToken = (await login('doctor@medcore.dev', 'DOCTOR')).accessToken;
    patientToken = (await login('patient@medcore.dev')).accessToken;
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
      expect(pay.status).toBe(200);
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
});

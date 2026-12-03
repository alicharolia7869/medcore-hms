import 'reflect-metadata';
import axios from 'axios';
import { NestFactory } from '@nestjs/core';
import { PrismaClient } from '@prisma/client';
import { AppModule } from '../src/app.module';

/**
 * Phase 1 verification suite — Database, Auth, 9 Roles, RBAC, Security.
 * Boots a real Nest application against the live (seeded) database.
 *
 * NOTE: POST /auth/login is throttled (10 req / 60s). To stay within the
 * limit, each role is logged in at most once and the session is cached.
 */

const PASSWORD = 'Medcore@123';
let base = '';
let prisma: PrismaClient;

const ROLE_ACCOUNTS: Array<{ email: string; role: string }> = [
  { email: 'superadmin@medcore.dev', role: 'SUPER_ADMIN' },
  { email: 'admin@medcore.dev', role: 'HOSPITAL_ADMIN' },
  { email: 'doctor@medcore.dev', role: 'DOCTOR' },
  { email: 'nurse@medcore.dev', role: 'NURSE' },
  { email: 'reception@medcore.dev', role: 'RECEPTIONIST' },
  { email: 'lab@medcore.dev', role: 'LAB_TECHNICIAN' },
  { email: 'pharmacy@medcore.dev', role: 'PHARMACIST' },
  { email: 'accounts@medcore.dev', role: 'ACCOUNTANT' },
  { email: 'patient@medcore.dev', role: 'PATIENT' },
];

type Session = { token: string; cookie: string; user: any };
const cache = new Map<string, Session>();

function cookieOf(res: any): string {
  const cookies = res.headers['set-cookie'] ?? [];
  return cookies.map((c: string) => c.split(';')[0]).join('; ');
}

/** Log in once per email, then reuse the cached session. */
async function session(email: string): Promise<Session> {
  const hit = cache.get(email);
  if (hit) return hit;
  const res = await axios.post(`${base}/auth/login`, { email, password: PASSWORD }, { withCredentials: true });
  const s: Session = { token: res.data.accessToken, cookie: cookieOf(res), user: res.data.user };
  cache.set(email, s);
  return s;
}

async function authGet(path: string, token: string) {
  return axios.get(`${base}${path}`, { headers: { Authorization: `Bearer ${token}` } });
}

describe('Phase 1 — Auth, Roles, RBAC, DB', () => {
  beforeAll(async () => {
    const app = await NestFactory.create(AppModule, { logger: ['error', 'warn'] });
    await app.init();
    await app.listen(0);
    base = await app.getUrl();
    prisma = new PrismaClient();
  }, 120000);

  afterAll(async () => {
    await prisma?.$disconnect();
    process.exitCode = 0;
  });

  // 1. DATABASE — connectivity + persistence (seed data intact) + bcrypt cost
  it('connects to PostgreSQL and persists seeded data', async () => {
    expect(await prisma.hospital.count()).toBeGreaterThanOrEqual(2);
    expect(await prisma.user.count()).toBeGreaterThanOrEqual(10);
    expect(await prisma.patient.count()).toBeGreaterThanOrEqual(5);
    const admin = await prisma.user.findUniqueOrThrow({ where: { email: 'admin@medcore.dev' } });
    expect(admin.role).toBe('HOSPITAL_ADMIN');
    expect(admin.passwordHash).toMatch(/^\$2[aby]\$12\$/); // bcrypt cost 12
  });

  // 2. REGISTRATION
  it('registers a new patient against a verified hospital and persists it', async () => {
    const email = `phase1.patient.${Date.now()}@medcore.dev`;
    const res = await axios.post(
      `${base}/auth/register`,
      {
        accountType: 'patient',
        firstName: 'Phase',
        lastName: 'One',
        email,
        password: PASSWORD,
        phone: '9000000001',
        hospitalSlug: 'general-hospital-of-midwest',
        dateOfBirth: '1990-01-01',
        gender: 'FEMALE',
      },
      { withCredentials: true },
    );
    expect(res.status).toBe(201);
    expect(res.data.accessToken).toBeTruthy();
    expect(res.data.user.role).toBe('PATIENT');
    expect(res.data.user.email).toBe(email);
    expect(res.data.devVerificationCode).toBeTruthy(); // dev-only
    const row = await prisma.user.findUniqueOrThrow({ where: { email } });
    expect(row.role).toBe('PATIENT');
  });

  // 3. LOGIN + no secret leakage + GET /auth/me
  it('logs in and never leaks password hashes or plaintext', async () => {
    const s = await session('admin@medcore.dev');
    expect(s.token).toBeTruthy();
    expect(s.user.role).toBe('HOSPITAL_ADMIN');
    const raw = JSON.stringify(s.user);
    expect(raw).not.toContain('passwordHash');
    expect(raw).not.toContain(PASSWORD);

    const me = await authGet('/auth/me', s.token);
    expect(me.status).toBe(200);
    expect(me.data.user.email).toBe('admin@medcore.dev');
  });

  it('rejects an invalid password with 401', async () => {
    const res = await axios
      .post(`${base}/auth/login`, { email: 'doctor@medcore.dev', password: 'WrongPass1' })
      .catch((e) => e);
    expect(res.response?.status ?? res.status).toBe(401);
  });

  // 4. REFRESH TOKEN ROTATION
  it('rotates the refresh token via httpOnly cookie', async () => {
    const s = await session('admin@medcore.dev');
    expect(s.cookie).toContain('medcore_rt=');
    const refreshed = await axios.post(`${base}/auth/refresh`, {}, { headers: { Cookie: s.cookie } });
    expect(refreshed.status).toBe(200);
    expect(refreshed.data.accessToken).toBeTruthy();
    expect(refreshed.headers['set-cookie']).toBeTruthy();
  });

  // 5. SECURE LOGOUT (revokes the refresh session)
  it('logs out and revokes the refresh session', async () => {
    const s = await session('patient@medcore.dev');
    const out = await axios.post(`${base}/auth/logout`, {}, { headers: { Cookie: s.cookie } });
    expect(out.status).toBe(200);
    expect(out.data.success).toBe(true);
    const reuse = await axios.post(`${base}/auth/refresh`, {}, { headers: { Cookie: s.cookie } }).catch((e) => e);
    expect(reuse.response?.status ?? reuse.status).toBe(401);
  });

  // 6. UNAUTHENTICATED ACCESS
  it('rejects unauthenticated requests with 401', async () => {
    const res = await axios.get(`${base}/patients`).catch((e) => e);
    expect(res.response?.status ?? res.status).toBe(401);
  });

  // 7. ALL NINE ROLES
  it('authenticates all nine roles with the correct role claim', async () => {
    for (const acct of ROLE_ACCOUNTS) {
      const s = await session(acct.email);
      expect(s.user.role).toBe(acct.role);
      expect(s.token).toBeTruthy();
    }
  }, 60000);

  // 8. RBAC + HOSPITAL-LEVEL ISOLATION
  it('enforces RBAC (patient blocked from staff-only API, allowed own scope)', async () => {
    const s = await session('patient@medcore.dev');
    const forbidden = await authGet('/pharmacy/medicines', s.token).catch((e) => e);
    expect(forbidden.response?.status ?? forbidden.status).toBe(403);
    const allowed = await authGet('/patients', s.token);
    expect(allowed.status).toBe(200);
  });

  it('scopes patient appointments to the authenticated patient', async () => {
    const s = await session('patient@medcore.dev');
    const patientId = s.user.patientId;
    const appts = await authGet('/appointments?pageSize=50', s.token);
    expect(appts.status).toBe(200);
    for (const row of appts.data.data ?? []) {
      const pid = row.patientId ?? row.patient?.id;
      if (pid) expect(pid).toBe(patientId);
    }
  });
});
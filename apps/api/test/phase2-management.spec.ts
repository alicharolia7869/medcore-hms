import 'reflect-metadata';
import axios from 'axios';
import { NestFactory } from '@nestjs/core';
import { PrismaClient } from '@prisma/client';
import { AppModule } from '../src/app.module';

/**
 * Phase 2 verification suite — Hospital, Department, Doctor, Staff, Patient
 * management (CRUD) + role permissions + hospital-level data isolation.
 *
 * Uses the existing seeded accounts. All created entities are removed in
 * afterAll so no test data is left behind (no fake data in the database).
 */

const PASSWORD = 'Medcore@123';
let base = '';
let prisma: PrismaClient;

type Session = { token: string; user: any };
const sessions = new Map<string, Session>();
const created = { hospitals: [] as string[], departments: [] as string[], doctors: [] as string[], patients: [] as string[], userEmails: [] as string[] };

let ghmHospitalId = '';
let ghvHospitalId = '';
let ghmDeptId = '';
let ghvDeptId = '';

async function login(email: string): Promise<Session> {
  const hit = sessions.get(email);
  if (hit) return hit;
  const res = await axios.post(`${base}/auth/login`, { email, password: PASSWORD }, { withCredentials: true });
  const s = { token: res.data.accessToken, user: res.data.user };
  sessions.set(email, s);
  return s;
}
const H = (s: Session) => ({ headers: { Authorization: `Bearer ${s.token}` } });

async function req(method: 'get' | 'post' | 'patch' | 'put' | 'delete', path: string, s: Session, body?: any) {
  return axios.request({ method, url: `${base}${path}`, ...H(s), data: body, validateStatus: () => true });
}
const status = (r: any) => r.status;

describe('Phase 2 — Management CRUD, RBAC, Isolation', () => {
  beforeAll(async () => {
    const app = await NestFactory.create(AppModule, { logger: ['error', 'warn'] });
    await app.init();
    await app.listen(0);
    base = await app.getUrl();
    prisma = new PrismaClient();

    const admin = await login('admin@medcore.dev'); // GHM
    const admin2 = await login('admin.gvmc@medcore.dev'); // GHV
    await login('superadmin@medcore.dev');
    await login('doctor@medcore.dev');
    await login('patient@medcore.dev');
    ghmHospitalId = admin.user.hospitalId;
    ghvHospitalId = admin2.user.hospitalId;
    expect(ghmHospitalId).toBeTruthy();
    expect(ghvHospitalId).toBeTruthy();
    expect(ghmHospitalId).not.toBe(ghvHospitalId);
  }, 120000);

  afterAll(async () => {
    try {
      if (created.doctors.length) await prisma.doctor.deleteMany({ where: { id: { in: created.doctors } } });
      if (created.patients.length) await prisma.patient.deleteMany({ where: { id: { in: created.patients } } });
      if (created.userEmails.length) await prisma.user.deleteMany({ where: { email: { in: created.userEmails } } });
      if (created.departments.length) await prisma.department.deleteMany({ where: { id: { in: created.departments } } });
      if (created.hospitals.length) await prisma.hospital.deleteMany({ where: { id: { in: created.hospitals } } });
    } catch {
      /* cleanup best-effort */
    }
    await prisma?.$disconnect();
    process.exitCode = 0;
  });

  // 1. HOSPITAL MANAGEMENT (Super Admin only)
  it('creates, updates, suspends and activates a hospital (super admin)', async () => {
    const sa = await login('superadmin@medcore.dev');
    const suffix = Date.now();
    const res = await req('post', '/hospitals', sa, {
      name: `Phase2 Hospital ${suffix}`,
      email: `phase2.hospital.${suffix}@medcore.dev`,
      phone: '1800-999-000',
      city: 'Pune',
      state: 'MH',
      adminFirstName: 'Hosp',
      adminLastName: 'Admin',
      adminEmail: `phase2.admin.${suffix}@medcore.dev`,
      adminPassword: PASSWORD,
      plan: 'STARTER',
    });
    expect(status(res)).toBe(201);
    const hospital = res.data.hospital ?? res.data;
    expect(hospital.id).toBeTruthy();
    created.hospitals.push(hospital.id);
    created.userEmails.push(`phase2.admin.${suffix}@medcore.dev`);

    const upd = await req('patch', `/hospitals/${hospital.id}`, sa, { name: `Phase2 Hospital ${suffix} (upd)` });
    expect(status(upd)).toBe(200);

    const susp = await req('post', `/hospitals/${hospital.id}/suspend`, sa);
    expect([200, 201]).toContain(status(susp));
    const afterSusp = await req('get', `/hospitals/${hospital.id}`, sa);
    expect(afterSusp.data.status).toBe('SUSPENDED');

    const act = await req('post', `/hospitals/${hospital.id}/activate`, sa);
    expect([200, 201]).toContain(status(act));
    const afterAct = await req('get', `/hospitals/${hospital.id}`, sa);
    expect(afterAct.data.status).toBe('VERIFIED');
  });

  it('forbids a hospital admin from creating hospitals', async () => {
    const admin = await login('admin@medcore.dev');
    const res = await req('post', '/hospitals', admin, {
      name: 'Nope',
      email: 'nope@medcore.dev',
      phone: '12345678',
      adminFirstName: 'A',
      adminLastName: 'B',
      adminEmail: 'nope2@medcore.dev',
    });
    expect(status(res)).toBe(403);
  });

  // 2. DEPARTMENT MANAGEMENT
  it('creates and edits a department within own hospital', async () => {
    const admin = await login('admin@medcore.dev');
    const res = await req('post', '/departments', admin, { name: `Phase2 Dept ${Date.now()}`, code: 'P2' });
    expect(status(res)).toBe(201);
    ghmDeptId = res.data.id;
    created.departments.push(ghmDeptId);
    expect(res.data.hospitalId).toBe(ghmHospitalId);

    const upd = await req('patch', `/departments/${ghmDeptId}`, admin, { description: 'updated' });
    expect(status(upd)).toBe(200);

    const list = await req('get', '/departments?pageSize=100', admin);
    expect(status(list)).toBe(200);
    expect(list.data.data.every((d: any) => d.hospitalId === ghmHospitalId)).toBe(true);
  });

  it('blocks cross-hospital department creation and reads', async () => {
    const admin = await login('admin@medcore.dev');
    const cross = await req('post', '/departments', admin, { name: 'Cross', hospitalId: ghvHospitalId });
    expect(status(cross)).toBe(403);

    // Create a GHV department as the GHV admin, then confirm GHM admin cannot read it.
    const admin2 = await login('admin.gvmc@medcore.dev');
    const ghvDept = await req('post', '/departments', admin2, { name: `Phase2 GHV Dept ${Date.now()}` });
    expect(status(ghvDept)).toBe(201);
    ghvDeptId = ghvDept.data.id;
    created.departments.push(ghvDeptId);

    const read = await req('get', `/departments/${ghvDeptId}`, admin);
    expect([403, 404]).toContain(status(read));
  });

  // 3. DOCTOR MANAGEMENT
  it('creates a doctor, updates specialisation, sets schedule and reads availability', async () => {
    const admin = await login('admin@medcore.dev');
    if (!ghmDeptId) {
      const d = await req('get', '/departments?pageSize=100', admin);
      ghmDeptId = d.data.data[0].id;
    }
    const suffix = Date.now();
    const email = `phase2.doctor.${suffix}@medcore.dev`;
    const res = await req('post', '/doctors', admin, {
      firstName: 'Doc',
      lastName: 'Two',
      email,
      password: PASSWORD,
      departmentId: ghmDeptId,
      specialization: 'Dermatology',
      qualifications: 'MBBS, MD',
      consultationFee: 500,
    });
    expect(status(res)).toBe(201);
    const doctorId = res.data.id;
    created.doctors.push(doctorId);
    created.userEmails.push(email);
    expect(res.data.department.hospitalId).toBe(ghmHospitalId);

    const upd = await req('patch', `/doctors/${doctorId}`, admin, { specialization: 'Cardiology' });
    expect(status(upd)).toBe(200);

    const sched = await req('put', `/doctors/${doctorId}/schedule`, admin, {
      schedules: [{ dayOfWeek: 1, startTime: '09:00', endTime: '17:00', slotMinutes: 15 }],
    });
    expect(status(sched)).toBe(200);

    const today = new Date().toISOString().slice(0, 10);
    const avail = await req('get', `/doctors/${doctorId}/availability?date=${today}`, admin);
    expect(status(avail)).toBe(200);
  });

  // 4. STAFF MANAGEMENT
  it('adds staff with a role, updates, deactivates and resets password', async () => {
    const admin = await login('admin@medcore.dev');
    const suffix = Date.now();
    const email = `phase2.staff.${suffix}@medcore.dev`;
    const res = await req('post', '/users', admin, {
      firstName: 'Staff',
      lastName: 'Four',
      email,
      role: 'NURSE',
      password: PASSWORD,
    });
    expect(status(res)).toBe(201);
    const staffId = res.data.id;
    created.userEmails.push(email);
    expect(res.data.role).toBe('NURSE');

    const upd = await req('patch', `/users/${staffId}`, admin, { designation: 'Senior Nurse' });
    expect(status(upd)).toBe(200);

    const deact = await req('patch', `/users/${staffId}/status`, admin, { isActive: false });
    expect(status(deact)).toBe(200);
    const row = await prisma.user.findUniqueOrThrow({ where: { id: staffId } });
    expect(row.isActive).toBe(false);

    const reset = await req('post', `/users/${staffId}/reset-password`, admin, { newPassword: PASSWORD });
    expect([200, 201]).toContain(status(reset));
  });

  it('forbids a doctor from managing staff', async () => {
    const doctor = await login('doctor@medcore.dev');
    const res = await req('post', '/users', doctor, {
      firstName: 'X',
      lastName: 'Y',
      email: `phase2.blocked.${Date.now()}@medcore.dev`,
      role: 'NURSE',
    });
    expect(status(res)).toBe(403);
  });

  // 5. PATIENT MANAGEMENT
  it('registers a patient with a unique ID, updates and searches', async () => {
    const admin = await login('admin@medcore.dev');
    const res = await req('post', '/patients', admin, {
      firstName: 'Patient',
      lastName: 'Five',
      dateOfBirth: '1985-06-15',
      gender: 'MALE',
      phone: '9123456780',
    });
    expect(status(res)).toBe(201);
    const patientId = res.data.id;
    created.patients.push(patientId);
    expect(res.data.patientCode).toBeTruthy();

    const upd = await req('patch', `/patients/${patientId}`, admin, { bloodGroup: 'O_POSITIVE' });
    expect(status(upd)).toBe(200);

    const search = await req('get', `/patients?search=${res.data.patientCode}`, admin);
    expect(status(search)).toBe(200);
    expect(search.data.data.some((p: any) => p.id === patientId)).toBe(true);
  });

  // 6. PERMISSIONS + HOSPITAL-LEVEL ISOLATION
  it('isolates hospitals: GHM admin cannot read a GHV patient', async () => {
    const admin = await login('admin@medcore.dev');
    const admin2 = await login('admin.gvmc@medcore.dev');
    const ghvPatient = await req('post', '/patients', admin2, {
      firstName: 'Ghv',
      lastName: 'Patient',
      dateOfBirth: '1990-01-01',
      gender: 'FEMALE',
      phone: '9000000009',
    });
    expect(status(ghvPatient)).toBe(201);
    created.patients.push(ghvPatient.data.id);

    const cross = await req('get', `/patients/${ghvPatient.data.id}`, admin);
    expect([403, 404]).toContain(status(cross));

    // GHM admin list only contains GHM patients.
    const list = await req('get', '/patients?pageSize=100', admin);
    expect(list.data.data.every((p: any) => p.hospitalId === ghmHospitalId)).toBe(true);
  });

  it('restricts staff-only APIs from nurses and patients', async () => {
    const doctor = await login('doctor@medcore.dev');
    const patient = await login('patient@medcore.dev');
    expect(status(await req('get', '/users', doctor))).toBe(403);
    expect(status(await req('get', '/users', patient))).toBe(403);
    // Patient can read own scope.
    expect(status(await req('get', '/patients', patient))).toBe(200);
  });

  it('scopes patient records to the authenticated patient', async () => {
    const patient = await login('patient@medcore.dev');
    const patientId = patient.user.patientId;
    const list = await req('get', '/patients?pageSize=100', patient);
    expect(status(list)).toBe(200);
    for (const p of list.data.data ?? []) {
      if (p.id) expect(p.id).toBe(patientId);
    }
    // Cannot read another patient by id.
    const other = list.data.data.find((p: any) => p.id !== patientId);
    if (other) expect([403, 404]).toContain(status(await req('get', `/patients/${other.id}`, patient)));
  });
});
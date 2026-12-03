import { config as loadEnv } from 'dotenv';
import { resolve } from 'node:path';

// Load apps/api/.env so DATABASE_URL / SEED_DEMO_PASSWORD are available when the
// seed is run directly (ts-node does not auto-load .env, unlike the Prisma CLI).
loadEnv({ path: resolve(__dirname, '../.env') });

import { PrismaClient } from '@prisma/client';
import * as bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

const HOSPITALS = [
  { code: 'GHM', name: 'General Hospital of Midwest', slug: 'general-hospital-of-midwest', email: 'admin@general-hospital-of-midwest.example' },
  { code: 'GHV', name: 'General Hospital of Valley', slug: 'general-hospital-of-valley', email: 'admin@general-hospital-of-valley.example' },
];

const DEFAULT_PASSWORD = process.env.SEED_DEMO_PASSWORD || 'Medcore@123';

function code(prefix: string, length = 6) {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const out = Array.from({ length }, () => chars[Math.floor(Math.random() * chars.length)]).join('');
  return `${prefix}-${out}`;
}

async function hash(value: string) {
  return bcrypt.hash(value, 12);
}

async function seed() {
  // ------------------------------- clear
  const order = [
    'auditLog', 'notification', 'refreshToken', 'payment', 'invoiceItem', 'invoice',
    'labResult', 'labOrder', 'labTest', 'inventoryTransaction', 'medicineBatch', 'medicine',
    'prescription', 'medicalRecord', 'appointment', 'room', 'patient', 'doctor', 'user',
    'subscription', 'hospital',
  ] as const;
  for (const model of order) {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    await (prisma[model as any] as any).deleteMany();
  }

  // ------------------------------- hospitals
  const hospitals = [];
  for (const def of HOSPITALS) {
    const existing = await prisma.hospital.findUnique({ where: { code: def.code } });
    const hospital =
      existing ??
      (await prisma.hospital.create({
        data: {
          name: def.name,
          slug: def.slug,
          code: def.code,
          email: def.email,
          phone: '1800-123-4567',
          line1: 'Near City Hospital Junction',
          city: 'Indore',
          state: 'Madhya Pradesh',
          postalCode: '452001',
          country: 'India',
          website: `https://${def.slug}.medcore.dev`,
          status: 'VERIFIED',
          verifiedAt: new Date(),
        },
      }));
    hospitals.push(hospital);
    await prisma.subscription.create({ data: { hospitalId: hospital.id, plan: 'PROFESSIONAL', status: 'ACTIVE', seats: 20 } });
  }
  const hospital = hospitals[0];
  const hospital2 = hospitals[1];

  // ------------------------------- departments + rooms
  await prisma.department.createMany({
    data: [
      { hospitalId: hospital.id, code: 'CARD', name: 'Cardiology', description: 'Heart care', isActive: true },
      { hospitalId: hospital.id, code: 'PED', name: 'Pediatrics', description: 'Child health', isActive: true },
      { hospitalId: hospital.id, code: 'GEN', name: 'General Medicine', isActive: true },
      { hospitalId: hospital.id, code: 'ORTHO', name: 'Orthopedics', isActive: true },
      { hospitalId: hospital.id, code: 'ER', name: 'Emergency', isActive: true },
      { hospitalId: hospital2.id, code: 'GEN', name: 'General Medicine', isActive: true },
      { hospitalId: hospital2.id, code: 'ER', name: 'Emergency', isActive: true },
    ],
  });
  await prisma.room.createMany({
    data: [
      { hospitalId: hospital.id, roomNumber: 'ICU-101', ward: 'Emergency Ward', type: 'ICU', capacity: 2, status: 'AVAILABLE' },
      { hospitalId: hospital.id, roomNumber: 'WARD-1', ward: 'Main Ward', type: 'GENERAL', capacity: 4, status: 'AVAILABLE' },
      { hospitalId: hospital2.id, roomNumber: 'ICU-201', ward: 'Emergency Ward', type: 'ICU', capacity: 2, status: 'AVAILABLE' },
    ],
  });

  // ------------------------------- users
  await prisma.user.createMany({
    data: [
      { email: 'superadmin@medcore.dev', passwordHash: await hash(DEFAULT_PASSWORD), role: 'SUPER_ADMIN', hospitalId: hospital.id, firstName: 'Sia', lastName: 'Admin' },
      { email: 'admin@medcore.dev', passwordHash: await hash(DEFAULT_PASSWORD), role: 'HOSPITAL_ADMIN', hospitalId: hospital.id, firstName: 'Rohit', lastName: 'Dhanda', emailVerified: true },
      { email: 'admin.gvmc@medcore.dev', passwordHash: await hash(DEFAULT_PASSWORD), role: 'HOSPITAL_ADMIN', hospitalId: hospital2.id, firstName: 'Meena', lastName: 'Gupta', emailVerified: true },
      { email: 'doctor@medcore.dev', passwordHash: await hash(DEFAULT_PASSWORD), role: 'DOCTOR', hospitalId: hospital.id, firstName: 'Dr. Dev', lastName: 'Sharma', emailVerified: true },
      { email: 'nurse@medcore.dev', passwordHash: await hash(DEFAULT_PASSWORD), role: 'NURSE', hospitalId: hospital.id, firstName: 'Aarti', lastName: 'Patel' },
      { email: 'reception@medcore.dev', passwordHash: await hash(DEFAULT_PASSWORD), role: 'RECEPTIONIST', hospitalId: hospital.id, firstName: 'Kumar', lastName: 'Sharma' },
      { email: 'lab@medcore.dev', passwordHash: await hash(DEFAULT_PASSWORD), role: 'LAB_TECHNICIAN', hospitalId: hospital.id, firstName: 'Varsha', lastName: 'Gupta' },
      { email: 'pharmacy@medcore.dev', passwordHash: await hash(DEFAULT_PASSWORD), role: 'PHARMACIST', hospitalId: hospital.id, firstName: 'Abhishek', lastName: 'Joshi' },
      { email: 'accounts@medcore.dev', passwordHash: await hash(DEFAULT_PASSWORD), role: 'ACCOUNTANT', hospitalId: hospital.id, firstName: 'Nirav', lastName: 'Kapoor' },
      { email: 'patient@medcore.dev', passwordHash: await hash(DEFAULT_PASSWORD), role: 'PATIENT', hospitalId: hospital.id, firstName: 'Priya', lastName: 'Sharma' },
    ],
    skipDuplicates: true,
  });

  const [doctorUser] = await prisma.user.findMany({ where: { role: 'DOCTOR', email: 'doctor@medcore.dev', isActive: true }, orderBy: { createdAt: 'asc' } });
  const patientUser = await prisma.user.findFirst({ where: { role: 'PATIENT', email: 'patient@medcore.dev' } });
  const doctor = await prisma.doctor.create({
    data: {
      hospitalId: hospital.id,
      userId: doctorUser.id,
      departmentId: await departmentId(hospital.id, 'CARD'),
      specialization: 'Cardiologist',
      qualifications: 'MBBS, MD (Cardiology)',
      licenseNumber: 'DOC-001',
      experienceYears: 12,
      consultationFee: 1200,
    },
  });

  // ------------------------------- patients
  const patients = await prisma.patient.createMany({
    data: [
      { hospitalId: hospital.id, userId: patientUser?.id ?? null, patientCode: code('HMS-P', 5), firstName: 'Priya', lastName: 'Sharma', dateOfBirth: new Date('1988-02-11'), gender: 'FEMALE', phone: '9876541230', email: 'priya@example.com', bloodGroup: 'B_POSITIVE', notes: 'Patient with hypertension.' },
      { hospitalId: hospital.id, patientCode: code('HMS-P', 5), firstName: 'Ravi', lastName: 'Nair', dateOfBirth: new Date('1994-07-22'), gender: 'MALE', phone: '8790123456', email: 'ravi@example.com', notes: 'Annual checkup patient.' },
      { hospitalId: hospital.id, patientCode: code('HMS-P', 5), firstName: 'Sophie', lastName: 'Mendes', dateOfBirth: new Date('1999-12-01'), gender: 'FEMALE', phone: '9021099999', email: 'sophie@example.com', notes: 'Diabetes follow-up.' },
      { hospitalId: hospital.id, patientCode: code('HMS-P', 5), firstName: 'Ashok', lastName: 'Patel', dateOfBirth: new Date('2003-05-30'), gender: 'MALE', phone: '8767812010', notes: 'Needs parental care.' },
      { hospitalId: hospital.id, patientCode: code('HMS-P', 5), firstName: 'Riya', lastName: 'Desai', dateOfBirth: new Date('1965-03-20'), gender: 'FEMALE', phone: '9888999000', notes: 'Post-surgery follow-up.' },
    ],
  });
  const allPatients = await prisma.patient.findMany({ where: { hospitalId: hospital.id }, orderBy: { createdAt: 'asc' } });

  // ------------------------------- appointments
  await prisma.appointment.createMany({
    data: [
      { hospitalId: hospital.id, patientId: allPatients[0].id, doctorId: doctor.id, departmentId: await departmentId(hospital.id, 'CARD'), scheduledAt: new Date(Date.now() + 24 * 3_600_000), durationMinutes: 30, status: 'PENDING', type: 'SCHEDULED', fee: 800, reason: 'Routine cardiology follow-up' },
      { hospitalId: hospital.id, patientId: allPatients[1].id, doctorId: doctor.id, departmentId: await departmentId(hospital.id, 'CARD'), scheduledAt: new Date(Date.now() + 3 * 24 * 3_600_000), durationMinutes: 20, status: 'CONFIRMED', type: 'SCHEDULED', fee: 500, reason: 'Annual checkup' },
      { hospitalId: hospital.id, patientId: allPatients[2].id, doctorId: doctor.id, departmentId: await departmentId(hospital.id, 'CARD'), scheduledAt: new Date(Date.now() - 3 * 3_600_000), durationMinutes: 15, status: 'COMPLETED', type: 'EMERGENCY', fee: 1200, reason: 'Recurring chest pain episode' },
    ],
  });

  // ------------------------------- medicines + batches
  await prisma.medicine.createMany({
    data: [
      { hospitalId: hospital.id, name: 'Amlodipine', genericName: 'Amlodipine', sku: code('MED', 6), unit: 'tablet', reorderLevel: 30, unitCost: 12, mrp: 24, taxPercent: 5, isActive: true },
      { hospitalId: hospital.id, name: 'Clopidogrel', genericName: 'Clopidogrel', sku: code('MED', 6), unit: 'tablet', reorderLevel: 25, unitCost: 10, mrp: 40, taxPercent: 5, isActive: true },
      { hospitalId: hospital.id, name: 'Atorvastatin', genericName: 'Atorvastatin', sku: code('MED', 6), unit: 'tablet', reorderLevel: 40, unitCost: 8, mrp: 30, taxPercent: 5, isActive: true },
      { hospitalId: hospital2.id, name: 'Paracetamol', genericName: 'Paracetamol', sku: code('MED', 6), unit: 'tablet', reorderLevel: 50, unitCost: 1, mrp: 4, taxPercent: 5, isActive: true },
      { hospitalId: hospital2.id, name: 'Azithromycin', genericName: 'Azithromycin', sku: code('MED', 6), unit: 'tablet', reorderLevel: 20, unitCost: 5, mrp: 15, taxPercent: 5, isActive: true },
    ],
  });
  const meds = await prisma.medicine.findMany({ where: { hospitalId: hospital.id }, select: { id: true, name: true } });
  const meds2 = await prisma.medicine.findMany({ where: { hospitalId: hospital2.id }, select: { id: true, name: true } });
  const byName = new Map([...meds, ...meds2].map((m) => [m.name, m.id]));
  const now = new Date();
  await prisma.medicineBatch.createMany({
    data: [
      { hospitalId: hospital.id, medicineId: byName.get('Amlodipine')!, batchNumber: 'AML-001', quantity: 120, initialQuantity: 120, expiryDate: new Date(now.getTime() + 180 * 86_400_000), unitCost: 12, mrp: 24 },
      { hospitalId: hospital.id, medicineId: byName.get('Clopidogrel')!, batchNumber: 'CLO-001', quantity: 45, initialQuantity: 45, expiryDate: new Date(now.getTime() + 90 * 86_400_000), unitCost: 10, mrp: 40 },
      { hospitalId: hospital.id, medicineId: byName.get('Atorvastatin')!, batchNumber: 'ATR-001', quantity: 300, initialQuantity: 300, expiryDate: new Date(now.getTime() + 240 * 86_400_000), unitCost: 8, mrp: 30 },
      { hospitalId: hospital2.id, medicineId: byName.get('Paracetamol')!, batchNumber: 'PAR-001', quantity: 500, initialQuantity: 500, expiryDate: new Date(now.getTime() + 100 * 86_400_000), unitCost: 1, mrp: 4 },
      { hospitalId: hospital2.id, medicineId: byName.get('Azithromycin')!, batchNumber: 'AZI-001', quantity: 55, initialQuantity: 55, expiryDate: new Date(now.getTime() + 15 * 86_400_000), unitCost: 5, mrp: 15 },
    ],
  });

  // ------------------------------- lab tests + orders
  await prisma.labTest.createMany({
    data: [
      { hospitalId: hospital.id, code: 'TEST-01', name: 'CBC - Complete Blood Count', category: 'Hematology', sampleType: 'Blood', price: 180, turnaroundHours: 12 },
      { hospitalId: hospital.id, code: 'TEST-02', name: 'Blood Glucose', category: 'Biochemistry', sampleType: 'Blood', price: 60, turnaroundHours: 4 },
      { hospitalId: hospital.id, code: 'TEST-03', name: 'Lipid Panel', category: 'Biochemistry', sampleType: 'Blood', price: 220, turnaroundHours: 24 },
      { hospitalId: hospital2.id, code: 'TEST-04', name: 'Urine Routine Microscopy', category: 'Urology', sampleType: 'Urine', price: 85, turnaroundHours: 6 },
      { hospitalId: hospital2.id, code: 'TEST-05', name: 'ECG', category: 'Cardiology', sampleType: 'Blood', price: 320, turnaroundHours: 8 },
    ],
  });
  const labTests = await prisma.labTest.findMany();
  const labOrderRows = await prisma.labOrder.createMany({
    data: [
      { hospitalId: hospital.id, orderCode: code('LAB-C', 6), patientId: allPatients[0].id, doctorId: doctor.id, priority: 'ROUTINE', status: 'PROCESSING' },
      { hospitalId: hospital.id, orderCode: code('LAB-C', 6), patientId: allPatients[2].id, doctorId: doctor.id, priority: 'STAT', status: 'RESULT_READY' },
      { hospitalId: hospital2.id, orderCode: code('LAB-G', 6), patientId: allPatients[3].id, doctorId: doctor.id, priority: 'URGENT', status: 'SAMPLE_COLLECTED' },
    ],
  });
  void labOrderRows;
  const labOrders = await prisma.labOrder.findMany();
  await prisma.labResult.createMany({
    data: [
      { labOrderId: labOrders[0].id, labTestId: labTests[0].id, unit: 'x L', referenceRange: '4.5-11.0 x10^9/L', resultValue: '7.2', isAbnormal: false },
      { labOrderId: labOrders[0].id, labTestId: labTests[2].id, unit: 'mg/dL', referenceRange: '70-99', resultValue: '92', isAbnormal: false },
      { labOrderId: labOrders[1].id, labTestId: labTests[1].id, unit: 'mg/dL', resultValue: '112', isAbnormal: true, remarks: 'Early diabetic range.' },
      { labOrderId: labOrders[2].id, labTestId: labTests[3].id, unit: 'RBC/hpf' },
    ],
  });

  // ------------------------------- prescriptions
  const prescribedItems: Array<{ doctorId: string; patientId: string; prescriptionCode: string; status: any; items: any[] }> = [
    {
      doctorId: doctor.id, patientId: allPatients[0].id, prescriptionCode: code('RX-GHM', 6), status: 'ISSUED',
      items: [
        { medicineName: 'Amlodipine', dosage: '5mg', frequency: 'Once daily', durationDays: 30, quantity: 30, unitPrice: 25 },
        { medicineName: 'Clopidogrel', dosage: '75mg', frequency: 'Once daily', durationDays: 60, quantity: 60, unitPrice: 42 },
      ],
    },
    {
      doctorId: doctor.id, patientId: allPatients[3].id, prescriptionCode: code('RX-GHV', 6), status: 'DRAFT',
      items: [{ medicineName: 'Azithromycin', dosage: '500mg', frequency: 'Twice daily', durationDays: 5, quantity: 5 }],
    },
  ];
  for (const item of prescribedItems) {
    await prisma.prescription.create({
      data: {
        hospitalId: item.status === 'ISSUED' ? hospital.id : hospital2.id,
        patientId: item.patientId,
        doctorId: item.doctorId,
        prescriptionCode: item.prescriptionCode,
        status: item.status,
        signatureName: 'Dr. Dev Sharma',
        items: { create: item.items.map((i) => ({ ...i, medicineId: null })) },
      } as any,
    });
  }

  // ------------------------------- invoices
  await prisma.invoice.createMany({
    data: [
      { hospitalId: hospital.id, invoiceNumber: code('INV-GHM', 7), patientId: allPatients[0].id, status: 'PAID', subtotal: 2000, taxAmount: 100, discountAmount: 50, totalAmount: 2050, paidAmount: 2050, balanceDue: 0, dueDate: new Date(Date.now() - 30 * 86_400_000) },
      { hospitalId: hospital2.id, invoiceNumber: code('INV-GHV', 7), patientId: allPatients[3].id, status: 'PENDING', subtotal: 430, taxAmount: 20, totalAmount: 450, paidAmount: 0, balanceDue: 450, dueDate: new Date(Date.now() + 10 * 86_400_000) },
    ],
  });
  const invoices = await prisma.invoice.findMany();
  await prisma.invoiceItem.createMany({
    data: [
      { invoiceId: invoices[0].id, description: 'Cardiology consultation — Dr. Dev Sharma', category: 'CONSULTATION', quantity: 1, unitPrice: 1200, amount: 1200 },
      { invoiceId: invoices[0].id, description: 'CBC - Complete Blood Count', category: 'LABORATORY', quantity: 1, unitPrice: 180, amount: 180 },
      { invoiceId: invoices[0].id, description: 'Amlodipine 5mg × 30', category: 'PHARMACY', quantity: 30, unitPrice: 25, amount: 750 },
      { invoiceId: invoices[0].id, description: 'Clopidogrel 75mg × 10', category: 'PHARMACY', quantity: 10, unitPrice: 42, amount: 420 },
      { invoiceId: invoices[1].id, description: 'General Medicine consultation', category: 'CONSULTATION', quantity: 1, unitPrice: 500, amount: 500 },
      { invoiceId: invoices[1].id, description: 'Urine routine microscopy', category: 'LABORATORY', quantity: 1, unitPrice: 85, amount: 85 },
      { invoiceId: invoices[1].id, description: 'Azithromycin 500mg × 5', category: 'PHARMACY', quantity: 5, unitPrice: 15, amount: 75 },
      { invoiceId: invoices[1].id, description: 'Administrative fee', category: 'OTHER', quantity: 1, unitPrice: 75, amount: 75 },
    ],
  });
  const firstInvoice = invoices.find((i) => i.status === 'PAID');
  if (firstInvoice) {
    await prisma.payment.create({
      data: {
        hospitalId: firstInvoice.hospitalId,
        invoiceId: firstInvoice.id,
        receiptNumber: code('RCPT-GHM', 5),
        amount: 2050,
        method: 'CASH',
        status: 'SUCCESS',
        paidAt: new Date(),
        verifiedAt: new Date(),
      },
    });
  }

  console.log(`Seeded ${hospitals.length} hospitals, ${patients.count} patients, ${labTests.length} lab tests, ${invoices.length} invoices.`);
  await prisma.$disconnect();
}

async function departmentId(hospitalId: string, code?: string) {
  const dep = await prisma.department.findFirst({ where: { hospitalId, ...(code ? { code } : {}) } });
  if (!dep) throw new Error('Seed dependency missing');
  return dep.id;
}

const shouldSeed = typeof process.argv[1] !== 'undefined' && process.argv[1]!.endsWith('seed.ts');
void (async () => {
  if (shouldSeed) await seed();
})().catch((e) => {
  console.error('Seed failed:', e);
  process.exit(1);
});

export { seed, code };

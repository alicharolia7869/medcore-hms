'use client';

import { useEffect, useState } from 'react';
import { api } from '@/lib/store';
import { usePatientDetail, usePatientOptions, usePatientRecords, usePatientPrescriptions } from '@/lib/api';
import { formatDateShort, calculateAge } from '@/lib/utils';
import { Button, PageTitle, PageDescription, Badge, Card, TableRoot, TableHead, TableHeaderCell, TableBody, TableRow, TableCell, EmptyState, TabsPills } from '@/components/ui/ui';

export default function PatientDetail({ patientId }: { patientId: string }) {
  const { data, isLoading } = usePatientDetail(patientId);
  const { data: patientOptions } = usePatientOptions();
  const [tab, setTab] = useState<'profile' | 'records' | 'prescriptions'>('profile');

  if (isLoading || !data) {
    return (
      <header className="mb-6"><PageTitle>Patient</PageTitle><PageDescription>Loading…</PageDescription></header>
    );
  }

  const patient = data.patient ?? data;
  const address = patient.address;
  const birthDate = new Date(patient.dateOfBirth);
  const age = Math.max(0, new Date().getFullYear() - birthDate.getFullYear() - ((new Date().getMonth() < birthDate.getMonth() || (new Date().getMonth() === birthDate.getMonth() && new Date().getDate() < birthDate.getDate())) ? 1 : 0));

  return (
    <div>
      <header className="mb-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <PageTitle>{patient.firstName} {patient.lastName}</PageTitle>
          <PageDescription>Patient ID: {patient.patientCode} · Age {age} · {patient.gender} · {patient.phone}</PageDescription>
        </div>
      </header>
      <TabsPills
        items={[{ value: 'profile', label: 'Profile' }, { value: 'records', label: 'Medical Records' }, { value: 'prescriptions', label: 'Prescriptions' }]}
        value={tab}
        onValueChange={(v) => setTab(v as typeof tab)}
      />

      {tab === 'profile' ? <ProfileTab patient={patient} address={address} /> : tab === 'records' ? <RecordsTab patientId={patient.id} /> : <PrescriptionsTab patientId={patient.id} />}
    </div>
  );
}

function ProfileTab({ patient, address }: any) {
  const rows: Array<[string, string]> = [
    ['Patient ID', patient.patientCode],
    ['Full name', `${patient.firstName} ${patient.lastName}`],
    ['Gender', patient.gender],
    ['Blood group', patient.bloodGroup],
    ['DOB', formatDateShort(patient.dateOfBirth)],
    ['Marital status', patient.maritalStatus],
    ['Occupation', patient.occupation],
    ['Phone', patient.phone],
    ['Email', patient.email],
    ['Address', [address?.line1, address?.line2, address?.city, address?.state, address?.postalCode, address?.country].filter(Boolean).join(', ') || '-'],
    ['Emergency contact', patient.emergencyContactName ? `${patient.emergencyContactName} (${patient.emergencyContactRelation})` : '-'],
    ['Emergency phone', patient.emergencyContactPhone ?? '-'],
    ['Allergies', patient.allergies?.length ? patient.allergies.join(', ') : 'None'],
    ['Medical history', patient.medicalHistory ?? '-'],
    ['Registered', formatDateShort(patient.createdAt)],
    ['Status', patient.status],
  ];
  return (
    <Card className="p-6">
      <h2 className="mb-4 text-lg font-bold text-primary-900">Patient profile</h2>
      <div className="grid gap-4 sm:grid-cols-3 lg:grid-cols-4">
        {rows.map(([k, v]) => (
          <div key={k}>
            <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{k}</p>
            <p className="mt-1 text-sm font-medium text-foreground">{v}</p>
          </div>
        ))}
      </div>
    </Card>
  );
}

function RecordsTab({ patientId }: { patientId: string }) {
  const { data } = usePatientRecords(patientId);
  if (!data?.data?.length) return <EmptyState title="No medical records" description="No clinical records have been created for this patient." />;
  return (
    <TableRoot>
      <TableHead><tr><TableHeaderCell>Code</TableHeaderCell><TableHeaderCell>Date</TableHeaderCell><TableHeaderCell>Diagnosis</TableHeaderCell><TableHeaderCell>Notes</TableHeaderCell></tr></TableHead>
      <TableBody>
        {(data.data as any[]).map((r: any) => (
          <TableRow key={r.id}>
            <TableCell><code className="text-xs">{r.recordCode}</code></TableCell>
            <TableCell>{formatDateShort(r.createdAt)}</TableCell>
            <TableCell>{r.diagnosis ?? '-'}</TableCell>
            <TableCell>{r.notes ?? r.vitals?.notes ?? '-'}</TableCell>
          </TableRow>
        ))}
      </TableBody>
    </TableRoot>
  );
}

function PrescriptionsTab({ patientId }: { patientId: string }) {
  const { data } = usePatientPrescriptions(patientId);
  if (!data?.data?.length) return <EmptyState title="No prescriptions" description="No prescriptions have been issued for this patient." />;
  return (
    <TableRoot>
      <TableHead><tr><TableHeaderCell>Code</TableHeaderCell><TableHeaderCell>Date</TableHeaderCell><TableHeaderCell>Status</TableHeaderCell><TableHeaderCell>Actions</TableHeaderCell></tr></TableHead>
      <TableBody>
        {(data.data as any[]).map((p: any) => (
          <TableRow key={p.id}>
            <TableCell><code className="text-xs">{p.prescriptionCode}</code></TableCell>
            <TableCell>{formatDateShort(p.issuedAt)}</TableCell>
            <TableCell><Badge variant={p.status === 'DISPENSED' ? 'success' : p.status === 'ISSUED' ? 'info' : 'warning'}>{p.status}</Badge></TableCell>
            <TableCell><Button size="sm" variant="outline" onClick={() => window.location.assign(`/prescriptions`)}>View</Button></TableCell>
          </TableRow>
        ))}
      </TableBody>
    </TableRoot>
  );
}

void api;

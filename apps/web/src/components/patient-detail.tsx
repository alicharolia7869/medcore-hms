'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { api, extractApiError, useAuthStore } from '@/lib/store';
import { usePatientDetail, usePatientRecords, usePatientPrescriptions } from '@/lib/api';
import { formatDateShort, calculateAge } from '@/lib/utils';
import {
  Button, PageTitle, PageDescription, Badge, Card, TableRoot, TableHead,
  TableHeaderCell, TableBody, TableRow, TableCell, EmptyState, TabsPills,
  Dialog, DialogTrigger, DialogContent, DialogBody, DialogTitle, DialogClose,
} from '@/components/ui/ui';

const CAN_EDIT = ['SUPER_ADMIN', 'HOSPITAL_ADMIN', 'RECEPTIONIST', 'NURSE', 'DOCTOR'];

export default function PatientDetail({ patientId }: { patientId: string }) {
  const { user } = useAuthStore();
  const { data, isLoading } = usePatientDetail(patientId);
  const [tab, setTab] = useState<'profile' | 'records' | 'prescriptions'>('profile');

  if (isLoading || !data) {
    return (
      <header className="mb-6"><PageTitle>Patient</PageTitle><PageDescription>Loading…</PageDescription></header>
    );
  }

  const patient = data.patient ?? data;
  const address = patient.address;
  const age = patient.dateOfBirth ? calculateAge(patient.dateOfBirth) : '-';
  const canEdit = user ? CAN_EDIT.includes(user.role) : false;

  return (
    <div>
      <header className="mb-6 flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <PageTitle>{patient.firstName} {patient.lastName}</PageTitle>
          <PageDescription>Patient ID: {patient.patientCode} · Age {age} · {patient.gender} · {patient.phone}</PageDescription>
        </div>
        {canEdit ? <EditPatientDialog patient={patient} /> : null}
      </header>
      <TabsPills
        items={[
          { value: 'profile', label: 'Profile' },
          { value: 'records', label: 'Medical Records' },
          { value: 'prescriptions', label: 'Prescriptions' },
        ]}
        value={tab}
        onValueChange={(v) => setTab(v as typeof tab)}
      />

      {tab === 'profile' ? (
        <ProfileTab patient={patient} address={address} />
      ) : tab === 'records' ? (
        <RecordsTab patientId={patient.id} />
      ) : (
        <PrescriptionsTab patientId={patient.id} />
      )}
    </div>
  );
}

function EditPatientDialog({ patient }: { patient: any }) {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [firstName, setFirstName] = useState(patient.firstName ?? '');
  const [lastName, setLastName] = useState(patient.lastName ?? '');
  const [phone, setPhone] = useState(patient.phone ?? '');
  const [email, setEmail] = useState(patient.email ?? '');
  const [status, setStatus] = useState(patient.status ?? 'ACTIVE');
  const [medicalHistory, setMedicalHistory] = useState(patient.medicalHistory ?? '');
  const [submitting, setSubmitting] = useState(false);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await api.patch(`/patients/${patient.id}`, {
        firstName: firstName.trim(),
        lastName: lastName.trim(),
        phone: phone.trim(),
        email: email.trim() || null,
        status,
        medicalHistory: medicalHistory.trim() || null,
      });
      toast.success('Patient updated.');
      qc.invalidateQueries({ queryKey: ['patient', patient.id] });
      qc.invalidateQueries({ queryKey: ['patients-list'] });
      setOpen(false);
    } catch (err: any) {
      toast.error(extractApiError(err, 'Unable to update patient.'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="outline">Edit patient</Button>
      </DialogTrigger>
      <DialogContent>
        <DialogBody>
          <DialogTitle>Edit patient profile</DialogTitle>
          <form className="grid gap-3 sm:grid-cols-2" onSubmit={save}>
            <label className="grid gap-1">
              <span className="text-xs font-semibold uppercase text-muted-foreground">First name</span>
              <input required value={firstName} onChange={(e) => setFirstName(e.target.value)} className="rounded-xl border border-border px-3 py-2 text-sm" />
            </label>
            <label className="grid gap-1">
              <span className="text-xs font-semibold uppercase text-muted-foreground">Last name</span>
              <input required value={lastName} onChange={(e) => setLastName(e.target.value)} className="rounded-xl border border-border px-3 py-2 text-sm" />
            </label>
            <label className="grid gap-1">
              <span className="text-xs font-semibold uppercase text-muted-foreground">Phone</span>
              <input required value={phone} onChange={(e) => setPhone(e.target.value)} className="rounded-xl border border-border px-3 py-2 text-sm" />
            </label>
            <label className="grid gap-1">
              <span className="text-xs font-semibold uppercase text-muted-foreground">Email</span>
              <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} className="rounded-xl border border-border px-3 py-2 text-sm" />
            </label>
            <label className="grid gap-1 sm:col-span-2">
              <span className="text-xs font-semibold uppercase text-muted-foreground">Status</span>
              <select value={status} onChange={(e) => setStatus(e.target.value)} className="rounded-xl border border-border bg-white px-3 py-2 text-sm">
                <option value="ACTIVE">ACTIVE</option>
                <option value="INACTIVE">INACTIVE</option>
              </select>
            </label>
            <label className="grid gap-1 sm:col-span-2">
              <span className="text-xs font-semibold uppercase text-muted-foreground">Medical history</span>
              <textarea value={medicalHistory} onChange={(e) => setMedicalHistory(e.target.value)} className="rounded-xl border border-border px-3 py-2 text-sm" />
            </label>
            <div className="flex justify-end gap-2 sm:col-span-2">
              <DialogClose asChild><Button variant="outline">Cancel</Button></DialogClose>
              <Button type="submit" loading={submitting}>Save changes</Button>
            </div>
          </form>
        </DialogBody>
      </DialogContent>
    </Dialog>
  );
}

function ProfileTab({ patient, address }: any) {
  const rows: Array<[string, string]> = [
    ['Patient ID', patient.patientCode],
    ['Full name', `${patient.firstName} ${patient.lastName}`],
    ['Gender', patient.gender],
    ['Blood group', patient.bloodGroup ?? '-'],
    ['DOB', formatDateShort(patient.dateOfBirth)],
    ['Marital status', patient.maritalStatus ?? '-'],
    ['Occupation', patient.occupation ?? '-'],
    ['Phone', patient.phone ?? '-'],
    ['Email', patient.email ?? '-'],
    ['Address', [address?.line1, address?.line2, address?.city, address?.state, address?.postalCode, address?.country].filter(Boolean).join(', ') || '-'],
    ['Emergency contact', patient.emergencyContactName ? `${patient.emergencyContactName} (${patient.emergencyContactRelation || ''})` : '-'],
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
    <Card className="overflow-x-auto">
      <TableRoot>
        <TableHead><tr><TableHeaderCell>Code</TableHeaderCell><TableHeaderCell>Date</TableHeaderCell><TableHeaderCell>Diagnosis</TableHeaderCell><TableHeaderCell>Vitals</TableHeaderCell><TableHeaderCell>Notes</TableHeaderCell></tr></TableHead>
        <TableBody>
          {(data.data as any[]).map((r: any) => (
            <TableRow key={r.id}>
              <TableCell><code className="text-xs">{r.recordCode}</code></TableCell>
              <TableCell>{formatDateShort(r.createdAt)}</TableCell>
              <TableCell>{r.diagnosis ?? '-'}</TableCell>
              <TableCell>{r.bloodPressure || r.pulse ? `${r.bloodPressure ?? '-'} / ${r.pulse ?? '-'} bpm` : '-'}</TableCell>
              <TableCell>{r.notes ?? '-'}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </TableRoot>
    </Card>
  );
}

function PrescriptionsTab({ patientId }: { patientId: string }) {
  const router = useRouter();
  const { data } = usePatientPrescriptions(patientId);
  if (!data?.data?.length) return <EmptyState title="No prescriptions" description="No prescriptions have been issued for this patient." />;
  return (
    <Card className="overflow-x-auto">
      <TableRoot>
        <TableHead><tr><TableHeaderCell>Code</TableHeaderCell><TableHeaderCell>Date</TableHeaderCell><TableHeaderCell>Status</TableHeaderCell><TableHeaderCell>Actions</TableHeaderCell></tr></TableHead>
        <TableBody>
          {(data.data as any[]).map((p: any) => (
            <TableRow key={p.id}>
              <TableCell><code className="text-xs">{p.prescriptionCode}</code></TableCell>
              <TableCell>{formatDateShort(p.issuedAt ?? p.createdAt)}</TableCell>
              <TableCell><Badge variant={p.status === 'DISPENSED' ? 'success' : p.status === 'ISSUED' ? 'info' : 'warning'}>{p.status}</Badge></TableCell>
              <TableCell><Button size="sm" variant="outline" onClick={() => router.push('/prescriptions')}>View</Button></TableCell>
            </TableRow>
          ))}
        </TableBody>
      </TableRoot>
    </Card>
  );
}

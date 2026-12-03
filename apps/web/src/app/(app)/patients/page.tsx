'use client';

import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { api, extractApiError, useAuthStore } from '@/lib/store';
import {
  Button, PageTitle, PageDescription, Pagination, Dialog, DialogTrigger,
  DialogContent, DialogBody, DialogTitle, DialogClose, SearchBox, Badge,
} from '@/components/ui/ui';
import { ModuleTable } from '@/components/app/module-table';
import { formatDateShort, calculateAge } from '@/lib/utils';

const COLUMNS = [
  { key: 'patientCode', label: 'Patient Code', width: '9' },
  { key: 'name', label: 'Name', width: '16' },
  { key: 'age', label: 'Age', width: '6', align: 'right' as const },
  { key: 'gender', label: 'Gender', width: '8' },
  { key: 'phone', label: 'Phone', width: '10' },
  { key: 'status', label: 'Status', width: '8' },
  { key: 'lastVisit', label: 'Last visit', width: '10' },
  { key: 'actions', label: 'Actions', width: '10', align: 'right' as const },
];

const CAN_CREATE = ['SUPER_ADMIN', 'HOSPITAL_ADMIN', 'RECEPTIONIST', 'NURSE', 'DOCTOR'];

export default function PatientsPage() {
  const router = useRouter();
  const { user } = useAuthStore();
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);

  const { data } = useQuery({
    queryKey: ['patients-list', search, page],
    queryFn: async () => (await api.get('/patients', { params: { search: search || undefined, page, pageSize: 25 } })).data,
  });

  const rows = useMemo(() => (data?.data as any[] ?? []).map((p: any) => ({
    id: p.id,
    patientCode: p.patientCode,
    name: `${p.firstName} ${p.lastName}`,
    age: p.dateOfBirth ? calculateAge(p.dateOfBirth) : '-',
    gender: p.gender,
    phone: p.phone,
    status: <Badge variant={p.status === 'ACTIVE' ? 'success' : 'warning'}>{p.status}</Badge>,
    lastVisit: formatDateShort(p.updatedAt),
    actions: (
      <Button
        variant="outline"
        size="sm"
        onClick={(e) => {
          e.stopPropagation();
          router.push(`/patients/${p.id}`);
        }}
      >
        View
      </Button>
    ),
  })), [data?.data, router]);

  const canCreate = user ? CAN_CREATE.includes(user.role) : false;

  return (
    <>
      <header className="mb-6 flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <PageTitle>Patients</PageTitle>
          <PageDescription>All registered patients</PageDescription>
        </div>
        {canCreate ? <AddPatientDialog /> : null}
      </header>
      <ModuleTable
        columns={COLUMNS}
        data={rows}
        rowKey={(r: any) => r.id}
        onRowClick={(r: any) => router.push(`/patients/${r.id}`)}
        toolbar={<SearchBox value={search} onChange={(v) => { setSearch(v); setPage(1); }} placeholder="Search patients by name or code…" />}
        footer={<Pagination page={page} pageSize={25} total={data?.meta?.total ?? 0} onPageChange={setPage} />}
        emptyTitle="No patients yet"
      />
    </>
  );
}

function AddPatientDialog() {
  const [open, setOpen] = useState(false);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="secondary">
          <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden><path d="M12 5v14M5 12h14" /></svg>
          Add Patient
        </Button>
      </DialogTrigger>
      <DialogContent>
        <AddPatientForm onSuccess={() => setOpen(false)} />
      </DialogContent>
    </Dialog>
  );
}

function AddPatientForm({ onSuccess }: { onSuccess: () => void }) {
  const qc = useQueryClient();
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [dateOfBirth, setDateOfBirth] = useState('');
  const [gender, setGender] = useState<'MALE' | 'FEMALE' | 'OTHER'>('MALE');
  const [bloodGroup, setBloodGroup] = useState('UNKNOWN');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const submit = async () => {
    if (!firstName.trim() || !lastName.trim()) { setError('First and last name required.'); return; }
    if (phone.trim().length < 6) { setError('Valid phone number required.'); return; }
    if (!dateOfBirth) { setError('Date of birth required.'); return; }
    setSubmitting(true);
    setError('');
    try {
      const res = await api.post('/patients', {
        firstName: firstName.trim(),
        lastName: lastName.trim(),
        phone: phone.trim(),
        email: email.trim() || null,
        dateOfBirth,
        gender,
        bloodGroup,
      });
      toast.success(`Patient ${res.data.patientCode} registered.`);
      qc.invalidateQueries({ queryKey: ['patients-list'] });
      qc.invalidateQueries({ queryKey: ['patients'] });
      qc.invalidateQueries({ queryKey: ['patient-options'] });
      onSuccess();
    } catch (err: any) {
      setError(extractApiError(err, 'Unable to create patient.'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <DialogBody className="max-h-[75vh] overflow-y-auto">
      <DialogTitle>Add new patient</DialogTitle>
      <form className="grid gap-3 sm:grid-cols-2" onSubmit={(e) => { e.preventDefault(); void submit(); }}>
        {error ? <div className="text-sm text-danger-600 sm:col-span-2">{error}</div> : null}
        <label className="grid gap-1">
          <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">First name</span>
          <input required value={firstName} onChange={(e) => setFirstName(e.target.value)} className="w-full rounded-xl border border-border px-3 py-2 text-sm" />
        </label>
        <label className="grid gap-1">
          <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Last name</span>
          <input required value={lastName} onChange={(e) => setLastName(e.target.value)} className="w-full rounded-xl border border-border px-3 py-2 text-sm" />
        </label>
        <label className="grid gap-1">
          <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Phone</span>
          <input required value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="9876543210" className="w-full rounded-xl border border-border px-3 py-2 text-sm" />
        </label>
        <label className="grid gap-1">
          <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Email</span>
          <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} className="w-full rounded-xl border border-border px-3 py-2 text-sm" />
        </label>
        <label className="grid gap-1">
          <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Date of birth</span>
          <input required type="date" value={dateOfBirth} onChange={(e) => setDateOfBirth(e.target.value)} className="w-full rounded-xl border border-border px-3 py-2 text-sm" />
        </label>
        <label className="grid gap-1">
          <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Gender</span>
          <select value={gender} onChange={(e) => setGender(e.target.value as 'MALE' | 'FEMALE' | 'OTHER')} className="w-full rounded-xl border border-border bg-white px-3 py-2 text-sm">
            <option value="MALE">Male</option>
            <option value="FEMALE">Female</option>
            <option value="OTHER">Other</option>
          </select>
        </label>
        <label className="grid gap-1 sm:col-span-2">
          <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Blood group</span>
          <select value={bloodGroup} onChange={(e) => setBloodGroup(e.target.value)} className="w-full rounded-xl border border-border bg-white px-3 py-2 text-sm">
            {['UNKNOWN', 'A_POSITIVE', 'A_NEGATIVE', 'B_POSITIVE', 'B_NEGATIVE', 'AB_POSITIVE', 'AB_NEGATIVE', 'O_POSITIVE', 'O_NEGATIVE'].map((bg) => (
              <option key={bg} value={bg}>{bg.replace('_', ' ')}</option>
            ))}
          </select>
        </label>
        <div className="mt-2 flex justify-end gap-2 sm:col-span-2">
          <DialogClose asChild><Button variant="outline">Cancel</Button></DialogClose>
          <Button type="submit" variant="default" loading={submitting}>Save patient</Button>
        </div>
      </form>
    </DialogBody>
  );
}

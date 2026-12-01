'use client';

import { useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { api } from '@/lib/store';
import { Button, PageTitle, PageDescription, Pagination, Dialog, DialogTrigger, DialogContent, DialogBody, DialogTitle, DialogClose, SearchBox } from '@/components/ui/ui';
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
  { key: 'actions', label: 'Actions', width: '12', align: 'right' as const },
];

export default function PatientsPage() {
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const qc = useQueryClient();

  const { data, isLoading } = useQuery({
    queryKey: ['patients-list', search, page],
    queryFn: async () => (await api.get('/patients', { params: { search, page, pageSize: 25 } })).data,
  });

  const rows = useMemo(() => (data?.data as any[] ?? []).map((p: any) => ({
    id: p.id,
    patientCode: p.patientCode,
    name: `${p.firstName} ${p.lastName}`,
    age: p.dateOfBirth ? calculateAge(p.dateOfBirth) : '-',
    gender: p.gender,
    phone: p.phone,
    status: p.status,
    lastVisit: formatDateShort(p.updatedAt),
    actions: <Actions id={p.id} />,
  })), [data?.data]);

  return (
    <>
      <PageShell title="Patients" sub="All registered patients" />
      <AddPatientLink />
      <ModuleTable
        columns={COLUMNS}
        data={rows}
        rowKey={(r: any) => r.id}
        onRowClick={(r: any) => (window.location.href = `/patients/${r.id}`)}
        toolbar={<SearchBox value={search} onChange={(v) => { setSearch(v); setPage(1); }} placeholder="Search patients by name or code…" />}
        footer={<Pagination page={page} pageSize={25} total={data?.meta?.total ?? 0} onPageChange={setPage} />}
        emptyTitle="No patients yet"
      />
    </>
  );
}

function PageShell({ title, sub }: { title: string; sub: string }) {
  return (
    <header className="mb-6 flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
      <div><PageTitle>{title}</PageTitle><PageDescription>{sub}</PageDescription></div>
      <AddPatientLink />
    </header>
  );
}

function Actions({ id }: { id: string }) {
  return <Button variant="outline" size="sm" onClick={() => (window.location.href = `/patients/${id}`)}>View</Button>;
}

function AddPatientLink() {
  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button variant="secondary">
          <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden><path d="M12 5v14M5 12h14" /></svg>
          Add Patient
        </Button>
      </DialogTrigger>
      <DialogContent>
        <AddPatientForm />
      </DialogContent>
    </Dialog>
  );
}

function AddPatientForm() {
  const qc = useQueryClient();
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [dateOfBirth, setDateOfBirth] = useState('');
  const [error, setError] = useState('');

  const submit = async () => {
    if (!firstName || !lastName) { setError('First and last name required.'); return; }
    try {
      const res = await api.post('/patients', { firstName, lastName, phone, email, dateOfBirth, gender: 'MALE' });
      toast.success(`Patient ${res.data.patientCode} registered.`);
      qc.invalidateQueries({ queryKey: ['patients'] });
    } catch (error: any) {
      setError(error?.response?.data?.message || 'Unable to create patient.');
    }
  };

  return (
    <DialogBody className="max-h-[70vh]">
      <DialogTitle>Add new patient</DialogTitle>
      <form className="grid gap-3 sm:grid-cols-2" onSubmit={(e) => { e.preventDefault(); void submit(); }}>
        {error ? <div className="text-danger-600 sm:col-span-2 text-sm">{error}</div> : null}
        <label className="grid gap-1 sm:col-span-2">
          <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">First name</span>
          <input required value={firstName} onChange={(e) => setFirstName(e.target.value)} className="w-full rounded-xl border border-border px-3 py-2 text-sm" />
        </label>
        <label className="grid gap-1 sm:col-span-2">
          <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Last name</span>
          <input required value={lastName} onChange={(e) => setLastName(e.target.value)} className="w-full rounded-xl border border-border px-3 py-2 text-sm" />
        </label>
        <label className="grid gap-1">
          <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Phone</span>
          <input required value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="9876543210" className="w-full rounded-xl border border-border px-3 py-2 text-sm" />
        </label>
        <label className="grid gap-1">
          <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Email</span>
          <input value={email} onChange={(e) => setEmail(e.target.value)} className="w-full rounded-xl border border-border px-3 py-2 text-sm" />
        </label>
        <label className="grid gap-1">
          <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Date of birth</span>
          <input required type="date" value={dateOfBirth} onChange={(e) => setDateOfBirth(e.target.value)} className="w-full rounded-xl border border-border px-3 py-2 text-sm" />
        </label>
        <div className="sm:col-span-2 flex justify-end gap-2">
          <DialogClose><Button variant="outline">Cancel</Button></DialogClose>
          <Button type="submit" variant="default">Save patient</Button>
        </div>
      </form>
    </DialogBody>
  );
}

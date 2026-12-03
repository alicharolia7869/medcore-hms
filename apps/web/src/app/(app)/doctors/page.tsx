'use client';

import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { api, extractApiError, useAuthStore } from '@/lib/store';
import {
  SearchBox, Badge, PageTitle, PageDescription, Pagination, Button,
  Dialog, DialogTrigger, DialogContent, DialogBody, DialogTitle, DialogClose,
} from '@/components/ui/ui';
import { ModuleTable } from '@/components/app/module-table';
import { useDoctors, useDoctorDetail, useDepartments } from '@/lib/api';
import { formatMoney } from '@/lib/utils';

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

export default function DoctorsPage() {
  const { user } = useAuthStore();
  const [search, setSearch] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const { data } = useDoctors(search);
  const { data: departments } = useDepartments();
  const deptList = (departments?.data as any[]) ?? [];
  const deptNames = new Map(deptList.map((d: any) => [d.id, d.name] as const));
  const isAdmin = user?.role === 'SUPER_ADMIN' || user?.role === 'HOSPITAL_ADMIN';

  const rows = (data?.data as any[] ?? []).map((d: any) => ({
    id: d.id,
    name: `Dr. ${d.user?.firstName} ${d.user?.lastName}`,
    specialization: d.specialization,
    department: d.department ? d.department.name : (deptNames.get(d.departmentId) ?? '—'),
    qualifications: d.qualifications ?? '-',
    experience: `${d.experienceYears} yrs`,
    fee: formatMoney(d.consultationFee ?? 0),
    status: <Badge variant={d.isActive ? 'success' : 'danger'}>{d.isActive ? 'Active' : 'Inactive'}</Badge>,
    actions: (
      <Button
        size="sm"
        variant="outline"
        onClick={(e) => {
          e.stopPropagation();
          setSelectedId(d.id);
        }}
      >
        View
      </Button>
    ),
  }));

  const columns = [
    { key: 'name', label: 'Doctor', width: '14' },
    { key: 'specialization', label: 'Specialization', width: '14' },
    { key: 'department', label: 'Department', width: '12' },
    { key: 'qualifications', label: 'Qualifications', width: '15' },
    { key: 'experience', label: 'Experience', width: '8', align: 'center' as const },
    { key: 'fee', label: 'Fee', width: '8', align: 'right' as const },
    { key: 'status', label: 'Status', width: '8' },
    { key: 'actions', label: '', width: '7', align: 'right' as const },
  ];

  return (
    <div>
      <header className="mb-6 flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <PageTitle>Clinicians</PageTitle>
          <PageDescription>All hospital doctors and their availability</PageDescription>
        </div>
        {isAdmin ? <AddDoctorDialog departments={deptList} /> : null}
      </header>
      <ModuleTable
        columns={columns}
        data={rows}
        rowKey={(r) => r.id}
        onRowClick={(r) => setSelectedId(r.id)}
        toolbar={<SearchBox value={search} onChange={setSearch} placeholder="Search doctors by name, department…" />}
        footer={<Pagination page={1} pageSize={100} total={data?.meta?.total ?? 0} onPageChange={() => {}} />}
        emptyTitle="No doctors"
      />
      <Dialog open={Boolean(selectedId)} onOpenChange={(open) => { if (!open) setSelectedId(null); }}>
        <DialogContent>
          {selectedId ? <DoctorDetailModal doctorId={selectedId} onClose={() => setSelectedId(null)} /> : null}
        </DialogContent>
      </Dialog>
    </div>
  );
}

function DoctorDetailModal({ doctorId, onClose }: { doctorId: string; onClose: () => void }) {
  const { data, isLoading } = useDoctorDetail(doctorId);
  if (isLoading || !data) {
    return <DialogBody><DialogTitle>Doctor profile</DialogTitle><p className="text-sm text-muted-foreground">Loading…</p></DialogBody>;
  }
  const d = data.doctor ?? data;
  return (
    <DialogBody>
      <DialogTitle>Dr. {d.user?.firstName} {d.user?.lastName}</DialogTitle>
      <div className="grid gap-3 sm:grid-cols-2 text-sm">
        <div><p className="text-xs uppercase text-muted-foreground">Specialization</p><p className="font-medium">{d.specialization}</p></div>
        <div><p className="text-xs uppercase text-muted-foreground">Department</p><p className="font-medium">{d.department?.name ?? '-'}</p></div>
        <div><p className="text-xs uppercase text-muted-foreground">Qualifications</p><p className="font-medium">{d.qualifications ?? '-'}</p></div>
        <div><p className="text-xs uppercase text-muted-foreground">Consultation Fee</p><p className="font-medium">{formatMoney(d.consultationFee ?? 0)}</p></div>
        <div><p className="text-xs uppercase text-muted-foreground">Email</p><p className="font-medium">{d.user?.email ?? '-'}</p></div>
        <div><p className="text-xs uppercase text-muted-foreground">Phone</p><p className="font-medium">{d.user?.phone ?? '-'}</p></div>
      </div>
      {d.schedules?.length ? (
        <div>
          <p className="mb-2 text-xs font-semibold uppercase text-muted-foreground">Weekly Schedule</p>
          <div className="grid gap-1.5 sm:grid-cols-2">
            {d.schedules.map((s: any) => (
              <div key={s.id} className="flex items-center justify-between rounded-lg border border-border px-3 py-1.5 text-xs">
                <span className="font-semibold">{DAYS[s.dayOfWeek] ?? s.dayOfWeek}</span>
                <span>{s.startTime} – {s.endTime}</span>
              </div>
            ))}
          </div>
        </div>
      ) : null}
      <div className="flex justify-end">
        <Button variant="outline" onClick={onClose}>Close</Button>
      </div>
    </DialogBody>
  );
}

function AddDoctorDialog({ departments }: { departments: any[] }) {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({
    firstName: '',
    lastName: '',
    email: '',
    phone: '',
    departmentId: '',
    specialization: '',
    qualifications: '',
    experienceYears: '3',
    consultationFee: '500',
  });
  const [submitting, setSubmitting] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await api.post('/doctors', {
        ...form,
        experienceYears: Number(form.experienceYears) || 0,
        consultationFee: Number(form.consultationFee) || 0,
      });
      toast.success(
        res.data?.temporaryPassword
          ? `Doctor created. Temporary password: ${res.data.temporaryPassword}`
          : 'Doctor added.',
      );
      qc.invalidateQueries({ queryKey: ['doctors'] });
      setOpen(false);
      setForm({ firstName: '', lastName: '', email: '', phone: '', departmentId: '', specialization: '', qualifications: '', experienceYears: '3', consultationFee: '500' });
    } catch (err: any) {
      toast.error(extractApiError(err, 'Unable to add doctor.'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="secondary">Add Doctor</Button>
      </DialogTrigger>
      <DialogContent>
        <DialogBody>
          <DialogTitle>Add new clinician</DialogTitle>
          <form className="grid gap-3 sm:grid-cols-2" onSubmit={submit}>
            <label className="grid gap-1">
              <span className="text-xs font-semibold uppercase text-muted-foreground">First name</span>
              <input required value={form.firstName} onChange={(e) => setForm({ ...form, firstName: e.target.value })} className="rounded-xl border border-border px-3 py-2 text-sm" />
            </label>
            <label className="grid gap-1">
              <span className="text-xs font-semibold uppercase text-muted-foreground">Last name</span>
              <input required value={form.lastName} onChange={(e) => setForm({ ...form, lastName: e.target.value })} className="rounded-xl border border-border px-3 py-2 text-sm" />
            </label>
            <label className="grid gap-1">
              <span className="text-xs font-semibold uppercase text-muted-foreground">Email</span>
              <input required type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className="rounded-xl border border-border px-3 py-2 text-sm" />
            </label>
            <label className="grid gap-1">
              <span className="text-xs font-semibold uppercase text-muted-foreground">Phone</span>
              <input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} className="rounded-xl border border-border px-3 py-2 text-sm" />
            </label>
            <label className="grid gap-1">
              <span className="text-xs font-semibold uppercase text-muted-foreground">Department</span>
              <select required value={form.departmentId} onChange={(e) => setForm({ ...form, departmentId: e.target.value })} className="rounded-xl border border-border bg-white px-3 py-2 text-sm">
                <option value="">Select department</option>
                {departments.map((d: any) => (
                  <option key={d.id} value={d.id}>{d.name}</option>
                ))}
              </select>
            </label>
            <label className="grid gap-1">
              <span className="text-xs font-semibold uppercase text-muted-foreground">Specialization</span>
              <input required value={form.specialization} onChange={(e) => setForm({ ...form, specialization: e.target.value })} placeholder="Cardiology" className="rounded-xl border border-border px-3 py-2 text-sm" />
            </label>
            <label className="grid gap-1">
              <span className="text-xs font-semibold uppercase text-muted-foreground">Experience (yrs)</span>
              <input type="number" min={0} value={form.experienceYears} onChange={(e) => setForm({ ...form, experienceYears: e.target.value })} className="rounded-xl border border-border px-3 py-2 text-sm" />
            </label>
            <label className="grid gap-1">
              <span className="text-xs font-semibold uppercase text-muted-foreground">Consultation Fee</span>
              <input type="number" min={0} value={form.consultationFee} onChange={(e) => setForm({ ...form, consultationFee: e.target.value })} className="rounded-xl border border-border px-3 py-2 text-sm" />
            </label>
            <label className="grid gap-1 sm:col-span-2">
              <span className="text-xs font-semibold uppercase text-muted-foreground">Qualifications</span>
              <input value={form.qualifications} onChange={(e) => setForm({ ...form, qualifications: e.target.value })} placeholder="MBBS, MD" className="rounded-xl border border-border px-3 py-2 text-sm" />
            </label>
            <div className="flex justify-end gap-2 sm:col-span-2">
              <DialogClose asChild><Button variant="outline">Cancel</Button></DialogClose>
              <Button type="submit" loading={submitting}>Save doctor</Button>
            </div>
          </form>
        </DialogBody>
      </DialogContent>
    </Dialog>
  );
}

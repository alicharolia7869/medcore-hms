'use client';

import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { api, extractApiError } from '@/lib/store';
import {
  Badge, Button, PageTitle, PageDescription,
  Dialog, DialogTrigger, DialogContent, DialogBody, DialogTitle, DialogClose,
} from '@/components/ui/ui';
import { ModuleTable } from '@/components/app/module-table';
import { useHospitals } from '@/lib/api';

export default function HospitalsPage() {
  const qc = useQueryClient();
  const { data } = useHospitals();

  const updateStatus = async (id: string, status: 'VERIFIED' | 'SUSPENDED') => {
    try {
      await api.patch(`/settings/hospitals/${id}/status`, { status });
      toast.success(`Hospital marked ${status}.`);
      qc.invalidateQueries({ queryKey: ['hospitals'] });
    } catch (err: any) {
      toast.error(extractApiError(err, 'Unable to update hospital status.'));
    }
  };

  const rows = (data?.data as any[] ?? []).map((h: any) => ({
    id: h.id,
    name: h.name,
    code: h.code,
    status: <Badge variant={h.status === 'VERIFIED' ? 'success' : h.status === 'SUSPENDED' ? 'danger' : 'warning'}>{h.status}</Badge>,
    users: h._count?.users ?? h.users ?? 0,
    patients: h._count?.patients ?? h.patients ?? 0,
    appointments: h._count?.appointments ?? h.appointments ?? 0,
    actions: (
      <div className="flex justify-end gap-2">
        {h.status !== 'VERIFIED' ? (
          <Button size="sm" variant="outline" onClick={() => void updateStatus(h.id, 'VERIFIED')}>Verify</Button>
        ) : (
          <Button size="sm" variant="outline" onClick={() => void updateStatus(h.id, 'SUSPENDED')}>Suspend</Button>
        )}
      </div>
    ),
  }));

  return (
    <div>
      <header className="mb-6 flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <PageTitle>Hospitals</PageTitle>
          <PageDescription>Multi-tenant hospital inventory</PageDescription>
        </div>
        <AddHospitalDialog />
      </header>
      <ModuleTable
        columns={[
          { key: 'name', label: 'Name', width: '18' },
          { key: 'code', label: 'Code', width: '8' },
          { key: 'status', label: 'Status', width: '10' },
          { key: 'users', label: 'Staff', width: '8', align: 'center' as const },
          { key: 'patients', label: 'Patients', width: '8', align: 'center' as const },
          { key: 'appointments', label: 'Appointments', width: '10', align: 'center' as const },
          { key: 'actions', label: '', width: '10', align: 'right' as const },
        ]}
        data={rows}
        rowKey={(r) => r.id}
        emptyTitle="No hospitals"
      />
    </div>
  );
}

function AddHospitalDialog() {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({
    name: '',
    email: '',
    phone: '',
    adminFirstName: '',
    adminLastName: '',
    adminEmail: '',
  });
  const [submitting, setSubmitting] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await api.post('/hospitals', form);
      toast.success(
        res.data?.adminTemporaryPassword
          ? `Hospital created. Admin password: ${res.data.adminTemporaryPassword}`
          : 'Hospital created.',
      );
      qc.invalidateQueries({ queryKey: ['hospitals'] });
      setOpen(false);
      setForm({ name: '', email: '', phone: '', adminFirstName: '', adminLastName: '', adminEmail: '' });
    } catch (err: any) {
      toast.error(extractApiError(err, 'Unable to create hospital.'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild><Button variant="secondary">Add Hospital</Button></DialogTrigger>
      <DialogContent>
        <DialogBody>
          <DialogTitle>Onboard new hospital</DialogTitle>
          <form className="grid gap-3 sm:grid-cols-2" onSubmit={submit}>
            <label className="grid gap-1 sm:col-span-2"><span className="text-xs font-semibold uppercase text-muted-foreground">Hospital Name</span><input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className="rounded-xl border border-border px-3 py-2 text-sm" /></label>
            <label className="grid gap-1"><span className="text-xs font-semibold uppercase text-muted-foreground">Hospital Email</span><input required type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className="rounded-xl border border-border px-3 py-2 text-sm" /></label>
            <label className="grid gap-1"><span className="text-xs font-semibold uppercase text-muted-foreground">Phone</span><input required value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} className="rounded-xl border border-border px-3 py-2 text-sm" /></label>
            <label className="grid gap-1"><span className="text-xs font-semibold uppercase text-muted-foreground">Admin First Name</span><input required value={form.adminFirstName} onChange={(e) => setForm({ ...form, adminFirstName: e.target.value })} className="rounded-xl border border-border px-3 py-2 text-sm" /></label>
            <label className="grid gap-1"><span className="text-xs font-semibold uppercase text-muted-foreground">Admin Last Name</span><input required value={form.adminLastName} onChange={(e) => setForm({ ...form, adminLastName: e.target.value })} className="rounded-xl border border-border px-3 py-2 text-sm" /></label>
            <label className="grid gap-1 sm:col-span-2"><span className="text-xs font-semibold uppercase text-muted-foreground">Admin Email</span><input required type="email" value={form.adminEmail} onChange={(e) => setForm({ ...form, adminEmail: e.target.value })} className="rounded-xl border border-border px-3 py-2 text-sm" /></label>
            <div className="flex justify-end gap-2 sm:col-span-2">
              <DialogClose asChild><Button variant="outline">Cancel</Button></DialogClose>
              <Button type="submit" loading={submitting}>Create hospital</Button>
            </div>
          </form>
        </DialogBody>
      </DialogContent>
    </Dialog>
  );
}

'use client';

import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { api, extractApiError, useAuthStore } from '@/lib/store';
import {
  Badge, Button, PageTitle, PageDescription, SearchBox,
  Dialog, DialogTrigger, DialogContent, DialogBody, DialogTitle, DialogClose,
} from '@/components/ui/ui';
import { ModuleTable } from '@/components/app/module-table';
import { useUsers, useHospitals } from '@/lib/api';

const STAFF_ROLES = ['HOSPITAL_ADMIN', 'NURSE', 'RECEPTIONIST', 'LAB_TECHNICIAN', 'PHARMACIST', 'ACCOUNTANT'] as const;

export default function UsersPage() {
  const { user } = useAuthStore();
  const qc = useQueryClient();
  const [search, setSearch] = useState('');
  const isSuperAdmin = user?.role === 'SUPER_ADMIN';
  const { data } = useUsers(search);
  const { data: hospitals } = useHospitals(isSuperAdmin);

  const hospitalNames = new Map<string, string>(
    ((hospitals?.data as any[]) ?? []).map((h: any) => [h.id, h.name]),
  );

  const toggleStatus = async (u: any) => {
    try {
      await api.patch(`/users/${u.id}/status`, { isActive: !u.isActive });
      toast.success(`User ${u.isActive ? 'deactivated' : 'activated'}.`);
      qc.invalidateQueries({ queryKey: ['users'] });
    } catch (err: any) {
      toast.error(extractApiError(err, 'Unable to update user status.'));
    }
  };

  const rows = ((data?.data as any[]) ?? []).map((u: any) => ({
    id: u.id,
    name: `${u.firstName} ${u.lastName}`,
    role: <Badge variant="info">{u.role}</Badge>,
    email: u.email,
    hospital: (u.hospitalId ? hospitalNames.get(u.hospitalId) : undefined) ?? user?.hospital?.name ?? '-',
    status: <Badge variant={u.isActive ? 'success' : 'danger'}>{u.isActive ? 'Active' : 'Inactive'}</Badge>,
    actions: (
      <Button size="sm" variant="outline" onClick={() => void toggleStatus(u)}>
        {u.isActive ? 'Deactivate' : 'Activate'}
      </Button>
    ),
  }));

  return (
    <div>
      <header className="mb-6 flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <PageTitle>Staff &amp; Users</PageTitle>
          <PageDescription>Staff accounts across hospitals</PageDescription>
        </div>
        <AddStaffDialog />
      </header>
      <ModuleTable
        columns={[
          { key: 'name', label: 'Name', width: '14' },
          { key: 'role', label: 'Role', width: '12' },
          { key: 'email', label: 'Email', width: '18' },
          { key: 'hospital', label: 'Hospital', width: '16' },
          { key: 'status', label: 'Status', width: '8' },
          { key: 'actions', label: '', width: '10', align: 'right' as const },
        ]}
        data={rows}
        rowKey={(r) => r.id}
        toolbar={<SearchBox value={search} onChange={setSearch} placeholder="Search staff by name or email…" />}
        emptyTitle="No staff accounts"
      />
    </div>
  );
}

function AddStaffDialog() {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ firstName: '', lastName: '', email: '', phone: '', role: 'NURSE', designation: '' });
  const [submitting, setSubmitting] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await api.post('/users', {
        ...form,
        phone: form.phone.trim() || null,
        designation: form.designation.trim() || null,
      });
      toast.success(
        res.data?.temporaryPassword
          ? `Staff created. Temporary password: ${res.data.temporaryPassword}`
          : 'Staff account created.',
      );
      qc.invalidateQueries({ queryKey: ['users'] });
      setOpen(false);
      setForm({ firstName: '', lastName: '', email: '', phone: '', role: 'NURSE', designation: '' });
    } catch (err: any) {
      toast.error(extractApiError(err, 'Unable to create staff account.'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild><Button variant="secondary">Add Staff</Button></DialogTrigger>
      <DialogContent>
        <DialogBody>
          <DialogTitle>Create staff account</DialogTitle>
          <form className="grid gap-3 sm:grid-cols-2" onSubmit={submit}>
            <label className="grid gap-1"><span className="text-xs font-semibold uppercase text-muted-foreground">First name</span><input required value={form.firstName} onChange={(e) => setForm({ ...form, firstName: e.target.value })} className="rounded-xl border border-border px-3 py-2 text-sm" /></label>
            <label className="grid gap-1"><span className="text-xs font-semibold uppercase text-muted-foreground">Last name</span><input required value={form.lastName} onChange={(e) => setForm({ ...form, lastName: e.target.value })} className="rounded-xl border border-border px-3 py-2 text-sm" /></label>
            <label className="grid gap-1 sm:col-span-2"><span className="text-xs font-semibold uppercase text-muted-foreground">Email</span><input required type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className="rounded-xl border border-border px-3 py-2 text-sm" /></label>
            <label className="grid gap-1">
              <span className="text-xs font-semibold uppercase text-muted-foreground">Role</span>
              <select value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })} className="rounded-xl border border-border bg-white px-3 py-2 text-sm">
                {STAFF_ROLES.map((r) => <option key={r} value={r}>{r}</option>)}
              </select>
            </label>
            <label className="grid gap-1"><span className="text-xs font-semibold uppercase text-muted-foreground">Phone</span><input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} className="rounded-xl border border-border px-3 py-2 text-sm" /></label>
            <div className="flex justify-end gap-2 sm:col-span-2">
              <DialogClose asChild><Button variant="outline">Cancel</Button></DialogClose>
              <Button type="submit" loading={submitting}>Create account</Button>
            </div>
          </form>
        </DialogBody>
      </DialogContent>
    </Dialog>
  );
}

'use client';

import { useAuthStore } from '@/lib/store';
import { api } from '@/lib/store';
import { Card, PageTitle, PageDescription, Button } from '@/components/ui/ui';
import { formatDateShort } from '@/lib/utils';
import { useState } from 'react';
import { toast } from 'sonner';

export default function ProfilePage() {
  const { user } = useAuthStore();
  const [form, setForm] = useState({ firstName: user?.firstName ?? '', lastName: user?.lastName ?? '', email: user?.email ?? '', phone: user?.phone ?? '' });
  if (!user) return null;

  const save = async () => {
    try {
      await api.patch('/auth/profile', form);
      toast.success('Profile saved.');
    } catch (e: any) {
      toast.error(e?.response?.data?.message || 'Unable to save.');
    }
  };

  return (
    <div>
      <PageShell />
      <Card className="p-6">
        <h2 className="text-lg font-bold text-primary-900">My profile</h2>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <label><span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-muted-foreground">First name</span><input className="rounded-xl border border-border px-3 py-2.5 text-sm" value={form.firstName} onChange={(e) => setForm({ ...form, firstName: e.target.value })} /></label>
          <label><span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-muted-foreground">Last name</span><input className="rounded-xl border border-border px-3 py-2.5 text-sm" value={form.lastName} onChange={(e) => setForm({ ...form, lastName: e.target.value })} /></label>
          <label><span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-muted-foreground">Email</span><input type="email" className="rounded-xl border border-border px-3 py-2.5 text-sm" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></label>
          <label><span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-muted-foreground">Phone</span><input className="rounded-xl border border-border px-3 py-2.5 text-sm" value={form.phone ?? ''} onChange={(e) => setForm({ ...form, phone: e.target.value })} /></label>
          <div className="sm:col-span-2">
            <Button variant="default" onClick={save}>Save profile</Button>
          </div>
        </div>
        <div className="mt-4 grid grid-cols-2 gap-2 text-xs text-muted-foreground">
          <span>Role: {user.role}</span>
          <span>Hospital: {user.hospital?.name}</span>
          <span>Patient: {user.patientId}</span>
          <span>Doctor: {user.doctorId}</span>
        </div>
      </Card>
    </div>
  );
}

function PageShell() {
  return <><PageTitle>Profile</PageTitle><PageDescription>Your personal account details</PageDescription></>;
}

'use client';

import { useState } from 'react';
import { toast } from 'sonner';
import { api, extractApiError, useAuthStore } from '@/lib/store';
import { Card, PageTitle, PageDescription, Button } from '@/components/ui/ui';

export default function ProfilePage() {
  const { user, accessToken, setTokens } = useAuthStore();
  const [form, setForm] = useState({
    firstName: user?.firstName ?? '',
    lastName: user?.lastName ?? '',
    phone: user?.phone ?? '',
  });
  const [saving, setSaving] = useState(false);

  const [pw, setPw] = useState({ currentPassword: '', newPassword: '' });
  const [changingPw, setChangingPw] = useState(false);

  if (!user) return null;

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await api.patch('/auth/me', {
        firstName: form.firstName.trim(),
        lastName: form.lastName.trim(),
        phone: form.phone.trim() || undefined,
      });
      if (res.data?.user) {
        setTokens(accessToken, res.data.user);
      } else {
        setTokens(accessToken, { ...user, firstName: form.firstName.trim(), lastName: form.lastName.trim(), phone: form.phone.trim() });
      }
      toast.success('Profile saved.');
    } catch (err: any) {
      toast.error(extractApiError(err, 'Unable to save profile.'));
    } finally {
      setSaving(false);
    }
  };

  const changePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setChangingPw(true);
    try {
      await api.post('/auth/change-password', pw);
      toast.success('Password updated.');
      setPw({ currentPassword: '', newPassword: '' });
    } catch (err: any) {
      toast.error(extractApiError(err, 'Unable to update password.'));
    } finally {
      setChangingPw(false);
    }
  };

  return (
    <div className="space-y-6">
      <header>
        <PageTitle>Profile</PageTitle>
        <PageDescription>Your personal account details</PageDescription>
      </header>

      <Card className="p-6">
        <h2 className="text-lg font-bold text-primary-900">My profile</h2>
        <form className="mt-4 grid gap-4 sm:grid-cols-2" onSubmit={save}>
          <label className="grid gap-1">
            <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">First name</span>
            <input required className="rounded-xl border border-border px-3 py-2.5 text-sm" value={form.firstName} onChange={(e) => setForm({ ...form, firstName: e.target.value })} />
          </label>
          <label className="grid gap-1">
            <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Last name</span>
            <input required className="rounded-xl border border-border px-3 py-2.5 text-sm" value={form.lastName} onChange={(e) => setForm({ ...form, lastName: e.target.value })} />
          </label>
          <label className="grid gap-1">
            <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Email</span>
            <input type="email" disabled className="rounded-xl border border-border bg-muted/50 px-3 py-2.5 text-sm text-muted-foreground" value={user.email} />
          </label>
          <label className="grid gap-1">
            <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Phone</span>
            <input className="rounded-xl border border-border px-3 py-2.5 text-sm" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
          </label>
          <div className="sm:col-span-2">
            <Button type="submit" variant="default" loading={saving}>Save profile</Button>
          </div>
        </form>
        <div className="mt-4 grid grid-cols-1 gap-2 text-xs text-muted-foreground sm:grid-cols-2">
          <span>Role: {user.role}</span>
          <span>Hospital: {user.hospital?.name ?? '-'}</span>
          {user.patientId ? <span>Patient ID: {user.patientId}</span> : null}
          {user.doctorId ? <span>Doctor ID: {user.doctorId}</span> : null}
        </div>
      </Card>

      <Card className="p-6">
        <h2 className="text-lg font-bold text-primary-900">Change password</h2>
        <form className="mt-4 grid gap-4 sm:grid-cols-2" onSubmit={changePassword}>
          <label className="grid gap-1">
            <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Current password</span>
            <input required type="password" className="rounded-xl border border-border px-3 py-2.5 text-sm" value={pw.currentPassword} onChange={(e) => setPw({ ...pw, currentPassword: e.target.value })} />
          </label>
          <label className="grid gap-1">
            <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">New password</span>
            <input required minLength={8} type="password" className="rounded-xl border border-border px-3 py-2.5 text-sm" value={pw.newPassword} onChange={(e) => setPw({ ...pw, newPassword: e.target.value })} />
          </label>
          <div className="sm:col-span-2">
            <Button type="submit" variant="outline" loading={changingPw}>Update password</Button>
          </div>
        </form>
      </Card>
    </div>
  );
}

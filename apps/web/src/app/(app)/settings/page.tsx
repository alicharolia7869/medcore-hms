'use client';

import { Button, Card, PageDescription, PageTitle, Switch, Separator } from '@/components/ui/ui';
import { useSettings } from '@/lib/api';
import { api } from '@/lib/store';
import { useState } from 'react';
import { toast } from 'sonner';

export default function SettingsPage() {
  const { data } = useSettings();
  const [saved, setSaved] = useState(false);

  if (!data) return null;

  const update = async () => {
    setSaved(false);
    try {
      const res = await api.patch('/settings', {
        name: data.hospital.name,
        email: data.hospital.email,
        phone: data.hospital.phone,
        line1: data.hospital.line1,
        line2: data.hospital.line2,
        city: data.hospital.city,
        state: data.hospital.state,
        postalCode: data.hospital.postalCode,
        country: data.hospital.country,
        website: data.hospital.website,
        timezone: data.hospital.timezone,
        currency: data.hospital.currency,
        settings: data.settings,
      });
      void res;
      toast.success('Hospital settings saved.');
      setSaved(true);
    } catch (error: any) {
      toast.error(error?.response?.data?.message || 'Unable to save settings.');
    }
  };

  return (
    <div>
      <PageShell />
      <Card className="p-6">
        <h2 className="text-lg font-bold text-primary-900">Hospital details</h2>
        <p className="mb-5 mt-1 text-sm text-muted-foreground">Name, contact details, timezone and currency</p>
        <form className="grid gap-4" onSubmit={(e) => { e.preventDefault(); void update(); }}>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="grid gap-1"><span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Hospital name</span><input className="rounded-xl border border-border px-3 py-2.5 text-sm" defaultValue={data.hospital.name} /></label>
            <label className="grid gap-1"><span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Email</span><input type="email" className="rounded-xl border border-border px-3 py-2.5 text-sm" defaultValue={data.hospital.email} /></label>
            <label className="grid gap-1"><span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Phone</span><input className="rounded-xl border border-border px-3 py-2.5 text-sm" defaultValue={data.hospital.phone} /></label>
            <label className="grid gap-1"><span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Currency</span><input className="rounded-xl border border-border px-3 py-2.5 text-sm" defaultValue={data.hospital.currency} /></label>
            <label className="grid gap-1 sm:col-span-2"><span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Timezone</span><input className="rounded-xl border border-border px-3 py-2.5 text-sm" defaultValue={data.hospital.timezone} /></label>
            <label className="grid gap-1 sm:col-span-2"><span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Website</span><input className="rounded-xl border border-border px-3 py-2.5 text-sm" defaultValue={data.hospital.website} /></label>
          </div>
          <div className="flex justify-end">
            <Button type="submit" variant="default">Save changes</Button>
          </div>
        </form>
      </Card>
      {saved ? <p className="text-xs text-success-600">Settings saved.</p> : null}
    </div>
  );
}

function PageShell() {
  return (
    <header className="mb-6">
      <PageTitle>Settings</PageTitle>
      <PageDescription>Hospital profile and preferences</PageDescription>
    </header>
  );
}

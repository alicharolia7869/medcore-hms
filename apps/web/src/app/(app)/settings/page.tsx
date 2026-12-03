'use client';

import { useEffect, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Button, Card, PageDescription, PageTitle } from '@/components/ui/ui';
import { useSettings } from '@/lib/api';
import { api, extractApiError } from '@/lib/store';

export default function SettingsPage() {
  const qc = useQueryClient();
  const { data } = useSettings();
  const [form, setForm] = useState({
    name: '',
    email: '',
    phone: '',
    line1: '',
    city: '',
    state: '',
    postalCode: '',
    country: 'India',
    website: '',
    timezone: 'Asia/Kolkata',
    currency: 'INR',
  });
  const [prefs, setPrefs] = useState({
    appointmentSlotMinutes: 15,
    lowStockThreshold: 20,
    expiryAlertDays: 30,
    invoicePrefix: 'INV',
  });
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!data?.hospital) return;
    setForm({
      name: data.hospital.name ?? '',
      email: data.hospital.email ?? '',
      phone: data.hospital.phone ?? '',
      line1: data.hospital.line1 ?? '',
      city: data.hospital.city ?? '',
      state: data.hospital.state ?? '',
      postalCode: data.hospital.postalCode ?? '',
      country: data.hospital.country ?? 'India',
      website: data.hospital.website ?? '',
      timezone: data.hospital.timezone ?? 'Asia/Kolkata',
      currency: data.hospital.currency ?? 'INR',
    });
    if (data.settings) {
      setPrefs({
        appointmentSlotMinutes: data.settings.appointmentSlotMinutes ?? 15,
        lowStockThreshold: data.settings.lowStockThreshold ?? 20,
        expiryAlertDays: data.settings.expiryAlertDays ?? 30,
        invoicePrefix: data.settings.invoicePrefix ?? 'INV',
      });
    }
  }, [data]);

  if (!data) return null;

  const update = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await api.patch('/settings', {
        name: form.name.trim(),
        email: form.email.trim(),
        phone: form.phone.trim(),
        line1: form.line1.trim() || null,
        city: form.city.trim() || null,
        state: form.state.trim() || null,
        postalCode: form.postalCode.trim() || null,
        country: form.country.trim() || 'India',
        website: form.website.trim() || null,
        timezone: form.timezone.trim(),
        currency: form.currency.trim().toUpperCase(),
        settings: {
          ...data.settings,
          appointmentSlotMinutes: Number(prefs.appointmentSlotMinutes) || 15,
          lowStockThreshold: Number(prefs.lowStockThreshold) || 20,
          expiryAlertDays: Number(prefs.expiryAlertDays) || 30,
          invoicePrefix: prefs.invoicePrefix.trim() || 'INV',
        },
      });
      toast.success('Hospital settings saved.');
      qc.invalidateQueries({ queryKey: ['settings'] });
    } catch (error: any) {
      toast.error(extractApiError(error, 'Unable to save settings.'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div>
      <header className="mb-6">
        <PageTitle>Settings</PageTitle>
        <PageDescription>Hospital profile and preferences</PageDescription>
      </header>
      <Card className="p-6">
        <h2 className="text-lg font-bold text-primary-900">Hospital details</h2>
        <p className="mb-5 mt-1 text-sm text-muted-foreground">Name, contact details, timezone and currency</p>
        <form className="grid gap-4" onSubmit={update}>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <label className="grid gap-1">
              <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Hospital name</span>
              <input required className="rounded-xl border border-border px-3 py-2.5 text-sm" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
            </label>
            <label className="grid gap-1">
              <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Email</span>
              <input required type="email" className="rounded-xl border border-border px-3 py-2.5 text-sm" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
            </label>
            <label className="grid gap-1">
              <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Phone</span>
              <input required className="rounded-xl border border-border px-3 py-2.5 text-sm" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
            </label>
            <label className="grid gap-1">
              <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Currency (3-letter)</span>
              <input required maxLength={3} className="rounded-xl border border-border px-3 py-2.5 text-sm uppercase" value={form.currency} onChange={(e) => setForm({ ...form, currency: e.target.value })} />
            </label>
            <label className="grid gap-1">
              <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Timezone</span>
              <input required className="rounded-xl border border-border px-3 py-2.5 text-sm" value={form.timezone} onChange={(e) => setForm({ ...form, timezone: e.target.value })} />
            </label>
            <label className="grid gap-1">
              <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Website</span>
              <input className="rounded-xl border border-border px-3 py-2.5 text-sm" value={form.website} onChange={(e) => setForm({ ...form, website: e.target.value })} />
            </label>
            <label className="grid gap-1">
              <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Slot Minutes</span>
              <input type="number" min={5} max={120} className="rounded-xl border border-border px-3 py-2.5 text-sm" value={prefs.appointmentSlotMinutes} onChange={(e) => setPrefs({ ...prefs, appointmentSlotMinutes: Number(e.target.value) })} />
            </label>
            <label className="grid gap-1">
              <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Invoice Prefix</span>
              <input maxLength={10} className="rounded-xl border border-border px-3 py-2.5 text-sm" value={prefs.invoicePrefix} onChange={(e) => setPrefs({ ...prefs, invoicePrefix: e.target.value })} />
            </label>
          </div>
          <div className="flex justify-end">
            <Button type="submit" variant="default" loading={saving}>Save changes</Button>
          </div>
        </form>
      </Card>
    </div>
  );
}

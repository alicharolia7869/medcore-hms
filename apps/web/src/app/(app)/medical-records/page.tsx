'use client';

import { useState } from 'react';
import { toast } from 'sonner';
import { api } from '@/lib/store';
import {
  Button, PageTitle, PageDescription, Badge, Card, Dialog, DialogTrigger, DialogContent, DialogBody, DialogTitle, DialogFooter, DialogClose,
  TableRoot, TableHead, TableHeaderCell, TableBody, TableRow, TableCell, EmptyState, SearchBox, TabsPills,
} from '@/components/ui/ui';
import { ModuleTable } from '@/components/app/module-table';
import { useMedicalRecords, usePatientOptions } from '@/lib/api';
import { formatDateShort, formatTime } from '@/lib/utils';

export default function MedicalRecordsPage() {
  const [patientId, setPatientId] = useState('');
  const [search, setSearch] = useState('');
  const { data } = useMedicalRecords(patientId || undefined, search);
  const { data: patientOptions } = usePatientOption();
  const rows = (data?.data as any[] ?? []).map((r: any) => ({
    id: r.id,
    code: r.recordCode,
    diagnosis: r.diagnosis,
    chiefComplaint: r.chiefComplaint,
    status: <Badge variant={r.isVoided ? 'danger' : 'success'}>{r.isVoided ? 'Voided' : 'Active'}</Badge>,
    vitals: r.vitals?.bp ? `${r.vitals.bp}/${r.vitals.pulse} bpm` : '-',
    date: formatDateShort(r.createdAt),
    actions: <Button size="sm" variant="outline">View</Button>,
  }));
  const columns = [
    { key: 'code', label: 'Code', width: '10' },
    { key: 'date', label: 'Date', width: '10' },
    { key: 'diagnosis', label: 'Diagnosis', width: '18' },
    { key: 'chiefComplaint', label: 'Chief complaint', width: '16' },
    { key: 'vitals', label: 'Vitals', width: '10' },
    { key: 'status', label: 'Status', width: '8' },
    { key: 'actions', label: '', width: '8', align: 'right' as const },
  ];
  return (
    <div>
      <header className="mb-6"><PageTitle>Medical Records</PageTitle><PageDescription>Clinical documentation</PageDescription></header>
      <ModuleTable
        columns={columns}
        data={rows}
        rowKey={(r) => r.id}
        toolbar={
          <>
            <div className="flex gap-2">
              <select value={patientId} onChange={(e) => setPatientId(e.target.value)} className="rounded-xl border border-border bg-card px-3 py-2.5 text-sm shadow-soft">
                <option value="">All patients</option>
                {(patientOptions?.data ?? patientOptions ?? []).slice(0, 100).map((p: any) => (
                  <option key={p.id} value={p.id}>{p.firstName} {p.lastName}</option>
                ))}
              </select>
              <SearchBox value={search} onChange={setSearch} placeholder="Search by diagnosis or code…" />
            </div>
          </>
        }
        emptyTitle="No clinical records"
      />
      <CreateRecordLink patientId={patientId} />
    </div>
  );
}

function usePatientOption() {
  return usePatientOptions();
}

function CreateRecordLink({ patientId }: { patientId: string }) {
  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button variant="secondary">New record</Button>
      </DialogTrigger>
      <DialogContent>
        <NewRecordForm patientId={patientId} />
      </DialogContent>
    </Dialog>
  );
}

function NewRecordForm({ patientId }: { patientId: string }) {
  const qc = useQueryClient();
  const [form, setForm] = useState({ patientId: patientId || '', diagnosis: '', chiefComplaint: '', vitals: { bp: '', pulse: '', temperature: '', oxygen: '', heightCm: '', weightKg: '' }, notes: '' });
  const [error, setError] = useState('');
  const { data: patients } = usePatientOptions();

  const submit = async () => {
    if (!form.patientId) { setError('Select a patient.'); return; }
    try {
      const res = await api.post('/medical-records', {
        patientId: form.patientId,
        diagnosis: form.diagnosis,
        chiefComplaint: form.chiefComplaint,
        notes: form.notes,
        vitals: form.vitals,
      });
      toast.success(`Record ${res.data.recordCode} created.`);
      qc.invalidateQueries({ queryKey: ['medical-records'] });
    } catch (error: any) {
      setError(error?.response?.data?.message || 'Unable to save record.');
    }
  };

  return (
    <DialogBody className="max-h-[80vh]">
      <DialogTitle>Create medical record</DialogTitle>
      <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); void submit(); }}>
        {error ? <div className="rounded-xl border border-danger/20 bg-danger/5 px-3 py-2 text-sm text-danger-600">{error}</div> : null}
        <div>
          <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-muted-foreground">Patient</label>
          <select value={form.patientId} onChange={(e) => setForm((f) => ({ ...f, patientId: e.target.value }))} className="w-full rounded-xl border border-border bg-card px-3 py-2.5 text-sm text-foreground shadow-soft">
            <option value="">Select patient</option>
            {(patients?.data ?? patients ?? []).slice(0, 100).map((p: any) => (
              <option key={p.id} value={p.id}>{p.firstName} {p.lastName}</option>
            ))}
          </select>
        </div>
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2"><label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-muted-foreground">Diagnosis</label><input className="w-full rounded-xl border border-border bg-card px-3 py-2.5 text-sm shadow-soft" value={form.diagnosis} onChange={(e) => setForm((f) => ({ ...f, diagnosis: e.target.value }))} /></div>
          <div className="sm:col-span-2"><label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-muted-foreground">Chief complaint</label><input className="w-full rounded-xl border border-border bg-card px-3 py-2.5 text-sm shadow-soft" value={form.chiefComplaint} onChange={(e) => setForm((f) => ({ ...f, chiefComplaint: e.target.value }))} /></div>
          <label className="sm:col-span-1"><span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">BP</span><input className="w-full rounded-xl border border-border bg-card px-3 py-2.5 text-sm shadow-soft" placeholder="120/80" value={form.vitals.bp} onChange={(e) => setForm((f) => ({ ...f, vitals: { ...f.vitals, bp: e.target.value } }))} /></label>
          <label className="sm:col-span-1"><span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Pulse</span><input className="w-full rounded-xl border border-border bg-card px-3 py-2.5 text-sm shadow-soft" value={form.vitals.pulse} onChange={(e) => setForm((f) => ({ ...f, vitals: { ...f.vitals, pulse: e.target.value } }))} /></label>
          <label className="sm:col-span-1"><span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">SpO2</span><input className="w-full rounded-xl border border-border bg-card px-3 py-2.5 text-sm shadow-soft" value={form.vitals.oxygen} onChange={(e) => setForm((f) => ({ ...f, vitals: { ...f.vitals, oxygen: e.target.value } }))} /></label>
          <label className="sm:col-span-1"><span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Height (cm)</span><input className="w-full rounded-xl border border-border bg-card px-3 py-2.5 text-sm shadow-soft" value={form.vitals.heightCm} onChange={(e) => setForm((f) => ({ ...f, vitals: { ...f.vitals, heightCm: e.target.value } }))} /></label>
          <label className="sm:col-span-1"><span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Weight (kg)</span><input className="w-full rounded-xl border border-border bg-card px-3 py-2.5 text-sm shadow-soft" value={form.vitals.weightKg} onChange={(e) => setForm((f) => ({ ...f, vitals: { ...f.vitals, weightKg: e.target.value } }))} /></label>
          <div className="sm:col-span-2"><label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-muted-foreground">Notes</label><textarea className="w-full rounded-xl border border-border bg-card px-3 py-2.5 text-sm shadow-soft" value={form.notes} onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))} /></div>
        </div>
        <DialogFooter>
          <DialogClose><Button variant="outline">Cancel</Button></DialogClose>
          <Button type="submit" variant="default">Save record</Button>
        </DialogFooter>
      </form>
    </DialogBody>
  );
}

import { useQueryClient } from '@tanstack/react-query';

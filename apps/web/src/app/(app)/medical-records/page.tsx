'use client';

import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { api, extractApiError, useAuthStore } from '@/lib/store';
import {
  Button, PageTitle, PageDescription, Badge, Dialog, DialogTrigger,
  DialogContent, DialogBody, DialogTitle, DialogFooter, DialogClose, SearchBox,
} from '@/components/ui/ui';
import { ModuleTable } from '@/components/app/module-table';
import { useMedicalRecords, usePatientOptions } from '@/lib/api';
import { formatDateShort } from '@/lib/utils';

export default function MedicalRecordsPage() {
  const { user } = useAuthStore();
  const [patientId, setPatientId] = useState('');
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState<any | null>(null);
  const { data } = useMedicalRecords(patientId || undefined, search);
  const isPatient = user?.role === 'PATIENT';
  const { data: patientOptions } = usePatientOptions(undefined, !isPatient);

  const rows = (data?.data as any[] ?? []).map((r: any) => ({
    raw: r,
    id: r.id,
    code: r.recordCode,
    patient: r.patient ? `${r.patient.firstName} ${r.patient.lastName}` : '-',
    diagnosis: r.diagnosis ?? '-',
    chiefComplaint: r.chiefComplaint ?? '-',
    status: <Badge variant={r.isVoided ? 'danger' : 'success'}>{r.isVoided ? 'Voided' : 'Active'}</Badge>,
    vitals: r.bloodPressure || r.pulse ? `${r.bloodPressure ?? '-'} / ${r.pulse ?? '-'} bpm` : '-',
    date: formatDateShort(r.createdAt),
    actions: (
      <Button
        size="sm"
        variant="outline"
        onClick={(e) => {
          e.stopPropagation();
          setSelected(r);
        }}
      >
        View
      </Button>
    ),
  }));

  const columns = [
    { key: 'code', label: 'Code', width: '10' },
    { key: 'date', label: 'Date', width: '10' },
    { key: 'patient', label: 'Patient', width: '14' },
    { key: 'diagnosis', label: 'Diagnosis', width: '16' },
    { key: 'chiefComplaint', label: 'Chief complaint', width: '14' },
    { key: 'vitals', label: 'Vitals', width: '10' },
    { key: 'status', label: 'Status', width: '8' },
    { key: 'actions', label: '', width: '8', align: 'right' as const },
  ];

  return (
    <div>
      <header className="mb-6 flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <PageTitle>Medical Records</PageTitle>
          <PageDescription>Clinical documentation and vitals</PageDescription>
        </div>
        {user?.role === 'DOCTOR' ? <CreateRecordDialog patientId={patientId} /> : null}
      </header>

      <ModuleTable
        columns={columns}
        data={rows}
        rowKey={(r) => r.id}
        onRowClick={(r) => setSelected(r.raw)}
        toolbar={
          <div className="flex flex-wrap gap-2">
            {!isPatient ? (
              <select
                value={patientId}
                onChange={(e) => setPatientId(e.target.value)}
                className="rounded-xl border border-border bg-card px-3 py-2.5 text-sm shadow-soft"
              >
                <option value="">All patients</option>
                {(patientOptions?.data ?? patientOptions ?? []).slice(0, 100).map((p: any) => (
                  <option key={p.id} value={p.id}>{p.firstName} {p.lastName}</option>
                ))}
              </select>
            ) : null}
            <SearchBox value={search} onChange={setSearch} placeholder="Search by diagnosis or code…" />
          </div>
        }
        emptyTitle="No clinical records"
      />

      <Dialog open={Boolean(selected)} onOpenChange={(o) => { if (!o) setSelected(null); }}>
        <DialogContent>
          {selected ? <RecordDetailModal record={selected} onClose={() => setSelected(null)} /> : null}
        </DialogContent>
      </Dialog>
    </div>
  );
}

function RecordDetailModal({ record, onClose }: { record: any; onClose: () => void }) {
  return (
    <DialogBody>
      <DialogTitle>Medical Record {record.recordCode}</DialogTitle>
      <div className="grid gap-3 text-sm sm:grid-cols-2">
        <div><p className="text-xs uppercase text-muted-foreground">Patient</p><p className="font-medium">{record.patient?.firstName} {record.patient?.lastName}</p></div>
        <div><p className="text-xs uppercase text-muted-foreground">Doctor</p><p className="font-medium">{record.doctor?.user ? `Dr. ${record.doctor.user.firstName} ${record.doctor.user.lastName}` : '-'}</p></div>
        <div><p className="text-xs uppercase text-muted-foreground">Diagnosis</p><p className="font-medium">{record.diagnosis ?? '-'}</p></div>
        <div><p className="text-xs uppercase text-muted-foreground">Chief Complaint</p><p className="font-medium">{record.chiefComplaint ?? '-'}</p></div>
        <div><p className="text-xs uppercase text-muted-foreground">Blood Pressure</p><p className="font-medium">{record.bloodPressure ?? '-'}</p></div>
        <div><p className="text-xs uppercase text-muted-foreground">Pulse / SpO2</p><p className="font-medium">{record.pulse ? `${record.pulse} bpm` : '-'} · {record.spo2 ? `${record.spo2}%` : '-'}</p></div>
        <div><p className="text-xs uppercase text-muted-foreground">Temp / BMI</p><p className="font-medium">{record.temperature ? `${record.temperature} °C` : '-'} · {record.bmi ?? '-'}</p></div>
        <div><p className="text-xs uppercase text-muted-foreground">Height / Weight</p><p className="font-medium">{record.heightCm ? `${record.heightCm} cm` : '-'} / {record.weightKg ? `${record.weightKg} kg` : '-'}</p></div>
        {record.treatmentPlan ? <div className="sm:col-span-2"><p className="text-xs uppercase text-muted-foreground">Treatment Plan</p><p className="font-medium">{record.treatmentPlan}</p></div> : null}
        {record.notes ? <div className="sm:col-span-2"><p className="text-xs uppercase text-muted-foreground">Notes</p><p className="font-medium">{record.notes}</p></div> : null}
      </div>
      <DialogFooter>
        <Button variant="outline" onClick={onClose}>Close</Button>
      </DialogFooter>
    </DialogBody>
  );
}

function CreateRecordDialog({ patientId }: { patientId: string }) {
  const [open, setOpen] = useState(false);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="secondary">New record</Button>
      </DialogTrigger>
      <DialogContent>
        <NewRecordForm patientId={patientId} onSuccess={() => setOpen(false)} />
      </DialogContent>
    </Dialog>
  );
}

function NewRecordForm({ patientId, onSuccess }: { patientId: string; onSuccess: () => void }) {
  const qc = useQueryClient();
  const [form, setForm] = useState({
    patientId: patientId || '',
    diagnosis: '',
    chiefComplaint: '',
    bloodPressure: '',
    pulse: '',
    temperature: '',
    spo2: '',
    heightCm: '',
    weightKg: '',
    notes: '',
  });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const { data: patients } = usePatientOptions();

  const submit = async () => {
    if (!form.patientId) { setError('Select a patient.'); return; }
    setSubmitting(true);
    setError('');
    try {
      const res = await api.post('/medical-records', {
        patientId: form.patientId,
        diagnosis: form.diagnosis.trim() || undefined,
        chiefComplaint: form.chiefComplaint.trim() || undefined,
        bloodPressure: form.bloodPressure.trim() || undefined,
        pulse: form.pulse ? Number(form.pulse) : undefined,
        temperature: form.temperature ? Number(form.temperature) : undefined,
        spo2: form.spo2 ? Number(form.spo2) : undefined,
        heightCm: form.heightCm ? Number(form.heightCm) : undefined,
        weightKg: form.weightKg ? Number(form.weightKg) : undefined,
        notes: form.notes.trim() || undefined,
      });
      toast.success(`Record ${res.data.recordCode} created.`);
      qc.invalidateQueries({ queryKey: ['medical-records'] });
      onSuccess();
    } catch (err: any) {
      setError(extractApiError(err, 'Unable to save record.'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <DialogBody className="max-h-[80vh] overflow-y-auto">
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
        <div className="grid grid-cols-2 gap-4">
          <div className="col-span-2"><label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-muted-foreground">Diagnosis</label><input className="w-full rounded-xl border border-border bg-card px-3 py-2.5 text-sm shadow-soft" value={form.diagnosis} onChange={(e) => setForm((f) => ({ ...f, diagnosis: e.target.value }))} /></div>
          <div className="col-span-2"><label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-muted-foreground">Chief complaint</label><input className="w-full rounded-xl border border-border bg-card px-3 py-2.5 text-sm shadow-soft" value={form.chiefComplaint} onChange={(e) => setForm((f) => ({ ...f, chiefComplaint: e.target.value }))} /></div>
          <label><span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">BP</span><input className="w-full rounded-xl border border-border bg-card px-3 py-2.5 text-sm shadow-soft" placeholder="120/80" value={form.bloodPressure} onChange={(e) => setForm((f) => ({ ...f, bloodPressure: e.target.value }))} /></label>
          <label><span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Pulse (bpm)</span><input type="number" className="w-full rounded-xl border border-border bg-card px-3 py-2.5 text-sm shadow-soft" value={form.pulse} onChange={(e) => setForm((f) => ({ ...f, pulse: e.target.value }))} /></label>
          <label><span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Temp (°C)</span><input type="number" step="0.1" className="w-full rounded-xl border border-border bg-card px-3 py-2.5 text-sm shadow-soft" value={form.temperature} onChange={(e) => setForm((f) => ({ ...f, temperature: e.target.value }))} /></label>
          <label><span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">SpO2 (%)</span><input type="number" className="w-full rounded-xl border border-border bg-card px-3 py-2.5 text-sm shadow-soft" value={form.spo2} onChange={(e) => setForm((f) => ({ ...f, spo2: e.target.value }))} /></label>
          <label><span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Height (cm)</span><input type="number" step="0.1" className="w-full rounded-xl border border-border bg-card px-3 py-2.5 text-sm shadow-soft" value={form.heightCm} onChange={(e) => setForm((f) => ({ ...f, heightCm: e.target.value }))} /></label>
          <label><span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Weight (kg)</span><input type="number" step="0.1" className="w-full rounded-xl border border-border bg-card px-3 py-2.5 text-sm shadow-soft" value={form.weightKg} onChange={(e) => setForm((f) => ({ ...f, weightKg: e.target.value }))} /></label>
          <div className="col-span-2"><label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-muted-foreground">Notes</label><textarea className="w-full rounded-xl border border-border bg-card px-3 py-2.5 text-sm shadow-soft" value={form.notes} onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))} /></div>
        </div>
        <DialogFooter>
          <DialogClose asChild><Button variant="outline">Cancel</Button></DialogClose>
          <Button type="submit" variant="default" loading={submitting}>Save record</Button>
        </DialogFooter>
      </form>
    </DialogBody>
  );
}

'use client';

import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { api, extractApiError, useAuthStore } from '@/lib/store';
import { downloadFile, useMedicineOptions, usePatientOptions, usePrescriptions } from '@/lib/api';
import {
  Badge, PageTitle, PageDescription, Pagination, Dialog, DialogTrigger,
  DialogContent, DialogBody, DialogTitle, DialogFooter, DialogClose, SearchBox, Button,
} from '@/components/ui/ui';
import { ModuleTable } from '@/components/app/module-table';
import { formatDateShort } from '@/lib/utils';

export default function PrescriptionsPage() {
  const { user } = useAuthStore();
  const qc = useQueryClient();
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<any | null>(null);
  const { data } = usePrescriptions(undefined, search, page);

  const openPdf = async (p: any) => {
    try {
      await downloadFile(`/prescriptions/${p.id}/pdf`, `${p.prescriptionCode || p.id}.pdf`, true);
    } catch (err: any) {
      toast.error(extractApiError(err, 'Unable to download prescription PDF.'));
    }
  };

  const rows = (data?.data as any[] ?? []).map((p: any) => ({
    raw: p,
    id: p.id,
    code: p.prescriptionCode,
    doctor: p.doctor?.user ? `Dr. ${p.doctor.user.firstName} ${p.doctor.user.lastName}` : '-',
    patient: p.patient ? `${p.patient.firstName} ${p.patient.lastName}` : '-',
    status: (
      <Badge variant={p.status === 'DISPENSED' ? 'success' : p.status === 'ISSUED' || p.status === 'PARTIALLY_DISPENSED' ? 'info' : p.status === 'CANCELLED' ? 'danger' : 'warning'}>
        {p.status}
      </Badge>
    ),
    date: formatDateShort(p.issuedAt ?? p.createdAt),
    items: p.items?.length ?? 0,
    actions: (
      <div className="flex justify-end gap-2">
        <Button
          size="sm"
          variant="outline"
          onClick={(e) => {
            e.stopPropagation();
            setSelected(p);
          }}
        >
          View
        </Button>
        <Button
          size="sm"
          variant="outline"
          onClick={(e) => {
            e.stopPropagation();
            void openPdf(p);
          }}
        >
          Download PDF
        </Button>
      </div>
    ),
  }));

  const columns = [
    { key: 'code', label: 'Code', width: '10' },
    { key: 'doctor', label: 'Doctor', width: '13' },
    { key: 'patient', label: 'Patient', width: '15' },
    { key: 'items', label: 'Items', width: '7', align: 'center' as const },
    { key: 'date', label: 'Issued', width: '10' },
    { key: 'status', label: 'Status', width: '10' },
    { key: 'actions', label: '', width: '14', align: 'right' as const },
  ];

  return (
    <div>
      <header className="mb-6 flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <PageTitle>Prescriptions</PageTitle>
          <PageDescription>Doctor-issued medication orders</PageDescription>
        </div>
        {user?.role === 'DOCTOR' ? <CreatePrescriptionDialog /> : null}
      </header>
      <ModuleTable
        columns={columns}
        data={rows}
        rowKey={(r) => r.id}
        onRowClick={(r) => setSelected(r.raw)}
        toolbar={<SearchBox value={search} onChange={(v) => { setSearch(v); setPage(1); }} placeholder="Search prescriptions or medicine…" />}
        footer={<Pagination page={page} pageSize={25} total={data?.meta?.total ?? 0} onPageChange={setPage} />}
        emptyTitle="No prescriptions"
      />
      <Dialog open={Boolean(selected)} onOpenChange={(o) => { if (!o) setSelected(null); }}>
        <DialogContent>
          {selected ? (
            <DialogBody>
              <DialogTitle>Prescription {selected.prescriptionCode}</DialogTitle>
              <div className="grid gap-2 text-sm sm:grid-cols-2">
                <div><p className="text-xs uppercase text-muted-foreground">Patient</p><p className="font-medium">{selected.patient?.firstName} {selected.patient?.lastName}</p></div>
                <div><p className="text-xs uppercase text-muted-foreground">Doctor</p><p className="font-medium">{selected.doctor?.user ? `Dr. ${selected.doctor.user.firstName} ${selected.doctor.user.lastName}` : '-'}</p></div>
              </div>
              <div className="space-y-2">
                <p className="text-xs font-semibold uppercase text-muted-foreground">Medications</p>
                {(selected.items ?? []).map((item: any) => (
                  <div key={item.id} className="flex items-center justify-between rounded-xl border border-border px-3 py-2 text-sm">
                    <div>
                      <p className="font-medium">{item.medicineName}</p>
                      <p className="text-xs text-muted-foreground">{item.dosage} · {item.frequency} · {item.durationDays} days</p>
                    </div>
                    <span className="text-xs font-semibold">Qty: {item.quantity} (Dispensed: {item.dispensedQty ?? 0})</span>
                  </div>
                ))}
              </div>
              <DialogFooter>
                {user?.role === 'DOCTOR' && selected.status === 'DRAFT' ? (
                  <Button
                    variant="secondary"
                    onClick={async () => {
                      try {
                        await api.post(`/prescriptions/${selected.id}/issue`);
                        toast.success('Prescription issued.');
                        qc.invalidateQueries({ queryKey: ['prescriptions'] });
                        setSelected(null);
                      } catch (err: any) {
                        toast.error(extractApiError(err));
                      }
                    }}
                  >
                    Issue Prescription
                  </Button>
                ) : null}
                {(user?.role === 'DOCTOR' || user?.role === 'HOSPITAL_ADMIN') && ['DRAFT', 'ISSUED'].includes(selected.status) ? (
                  <Button
                    variant="destructive"
                    onClick={async () => {
                      try {
                        await api.post(`/prescriptions/${selected.id}/cancel`);
                        toast.success('Prescription cancelled.');
                        qc.invalidateQueries({ queryKey: ['prescriptions'] });
                        setSelected(null);
                      } catch (err: any) {
                        toast.error(extractApiError(err));
                      }
                    }}
                  >
                    Cancel
                  </Button>
                ) : null}
                <Button variant="outline" onClick={() => void openPdf(selected)}>Download PDF</Button>
                <Button variant="outline" onClick={() => setSelected(null)}>Close</Button>
              </DialogFooter>
            </DialogBody>
          ) : null}
        </DialogContent>
      </Dialog>
    </div>
  );
}

function CreatePrescriptionDialog() {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const { data: patients } = usePatientOptions();
  const { data: medicines } = useMedicineOptions();
  const [patientId, setPatientId] = useState('');
  const [medicineId, setMedicineId] = useState('');
  const [medicineName, setMedicineName] = useState('');
  const [dosage, setDosage] = useState('500mg');
  const [frequency, setFrequency] = useState('1-0-1');
  const [durationDays, setDurationDays] = useState('5');
  const [quantity, setQuantity] = useState('10');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!patientId || !medicineName.trim()) {
      toast.error('Select a patient and medicine.');
      return;
    }
    setSubmitting(true);
    try {
      await api.post('/prescriptions', {
        patientId,
        notes: notes.trim() || undefined,
        items: [
          {
            medicineId: medicineId || undefined,
            medicineName: medicineName.trim(),
            dosage: dosage.trim(),
            frequency: frequency.trim(),
            durationDays: Number(durationDays) || 1,
            quantity: Number(quantity) || 1,
          },
        ],
      });
      toast.success('Prescription issued.');
      qc.invalidateQueries({ queryKey: ['prescriptions'] });
      setOpen(false);
    } catch (err: any) {
      toast.error(extractApiError(err, 'Unable to create prescription.'));
    } finally {
      setSubmitting(false);
    }
  };

  const medList = Array.isArray(medicines) ? medicines : (medicines?.data ?? []);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild><Button variant="secondary">New Prescription</Button></DialogTrigger>
      <DialogContent>
        <DialogBody>
          <DialogTitle>Issue prescription</DialogTitle>
          <form className="grid gap-3 sm:grid-cols-2" onSubmit={submit}>
            <label className="grid gap-1 sm:col-span-2">
              <span className="text-xs font-semibold uppercase text-muted-foreground">Patient</span>
              <select required value={patientId} onChange={(e) => setPatientId(e.target.value)} className="rounded-xl border border-border bg-white px-3 py-2 text-sm">
                <option value="">Select patient</option>
                {(patients?.data ?? patients ?? []).slice(0, 100).map((p: any) => (
                  <option key={p.id} value={p.id}>{p.firstName} {p.lastName}</option>
                ))}
              </select>
            </label>
            <label className="grid gap-1 sm:col-span-2">
              <span className="text-xs font-semibold uppercase text-muted-foreground">Medicine from catalogue</span>
              <select
                value={medicineId}
                onChange={(e) => {
                  const id = e.target.value;
                  setMedicineId(id);
                  const found = medList.find((m: any) => m.id === id);
                  if (found) setMedicineName(found.name);
                }}
                className="rounded-xl border border-border bg-white px-3 py-2 text-sm"
              >
                <option value="">Custom medicine name</option>
                {medList.map((m: any) => (
                  <option key={m.id} value={m.id}>{m.name} {m.strength ? `(${m.strength})` : ''}</option>
                ))}
              </select>
            </label>
            <label className="grid gap-1 sm:col-span-2">
              <span className="text-xs font-semibold uppercase text-muted-foreground">Medicine name</span>
              <input required value={medicineName} onChange={(e) => setMedicineName(e.target.value)} className="rounded-xl border border-border px-3 py-2 text-sm" />
            </label>
            <label className="grid gap-1">
              <span className="text-xs font-semibold uppercase text-muted-foreground">Dosage</span>
              <input required value={dosage} onChange={(e) => setDosage(e.target.value)} className="rounded-xl border border-border px-3 py-2 text-sm" />
            </label>
            <label className="grid gap-1">
              <span className="text-xs font-semibold uppercase text-muted-foreground">Frequency</span>
              <input required value={frequency} onChange={(e) => setFrequency(e.target.value)} className="rounded-xl border border-border px-3 py-2 text-sm" />
            </label>
            <label className="grid gap-1">
              <span className="text-xs font-semibold uppercase text-muted-foreground">Days</span>
              <input type="number" min={1} value={durationDays} onChange={(e) => setDurationDays(e.target.value)} className="rounded-xl border border-border px-3 py-2 text-sm" />
            </label>
            <label className="grid gap-1">
              <span className="text-xs font-semibold uppercase text-muted-foreground">Quantity</span>
              <input type="number" min={1} value={quantity} onChange={(e) => setQuantity(e.target.value)} className="rounded-xl border border-border px-3 py-2 text-sm" />
            </label>
            <label className="grid gap-1 sm:col-span-2">
              <span className="text-xs font-semibold uppercase text-muted-foreground">Notes</span>
              <textarea value={notes} onChange={(e) => setNotes(e.target.value)} className="rounded-xl border border-border px-3 py-2 text-sm" />
            </label>
            <div className="flex justify-end gap-2 sm:col-span-2">
              <DialogClose asChild><Button variant="outline">Cancel</Button></DialogClose>
              <Button type="submit" loading={submitting}>Issue prescription</Button>
            </div>
          </form>
        </DialogBody>
      </DialogContent>
    </Dialog>
  );
}

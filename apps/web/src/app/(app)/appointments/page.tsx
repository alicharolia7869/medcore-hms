'use client';

import { useMemo, useState } from 'react';
import { toast } from 'sonner';
import { api } from '@/lib/store';
import {
  Button, PageTitle, PageDescription, Pagination, SearchBox,
  Dialog, DialogTrigger, DialogContent, DialogBody, DialogTitle, DialogFooter, DialogClose,
  Badge, Select, SelectTrigger, SelectContent, SelectItem,
} from '@/components/ui/ui';
import { ModuleTable } from '@/components/app/module-table';
import { useAppointments, usePatientOptions, useDoctors } from '@/lib/api';
import { formatDateShort, formatTime } from '@/lib/utils';
import { useQueryClient } from '@tanstack/react-query';

const STATUS_TONES: Record<string, 'info' | 'success' | 'warning' | 'danger'> = {
  PENDING: 'warning', CONFIRMED: 'info', IN_PROGRESS: 'info', COMPLETED: 'success', CANCELLED: 'danger', NO_SHOW: 'danger',
};

export default function AppointmentsPage() {
  const [status, setStatus] = useState<string>('');
  const [search, setSearch] = useState('');
  const qc = useQueryClient();

  const { data, isLoading } = useAppointments(search);

  const rows = useMemo(
    () => (data?.data as any[] ?? []).map((a: any) => ({
      id: a.id,
      name: `${a.patient?.firstName} ${a.patient?.lastName}`,
      doctor: a.doctor ? `Dr. ${a.doctor.user.firstName} ${a.doctor.user.lastName}` : '—',
      dept: a.department?.name ?? '—',
      date: formatDateShort(a.scheduledAt),
      time: formatTime(a.scheduledAt),
      statusBadge: <Badge variant={STATUS_TONES[a.status] ?? 'info'}>{a.status}</Badge>,
      action: (
        <div className="flex gap-2">
          <Button size="sm" variant="outline" onClick={() => api.delete(`/appointments/${a.id}`).then(() => qc.invalidateQueries({ queryKey: ['appointments'] })).catch(() => {})}>
            {a.status === 'CANCELLED' ? 'Reopen' : 'Cancel'}
          </Button>
          <Button size="sm" variant="outline" onClick={() => (window.location.href = `/appointments/${a.id}`)}>View</Button>
        </div>
      ),
    })),
    [data?.data, qc],
  );

  const COLUMNS = [
    { key: 'name', label: 'Patient', width: '14' },
    { key: 'doctor', label: 'Doctor', width: '13' },
    { key: 'dept', label: 'Dept', width: '11' },
    { key: 'date', label: 'Date', width: '9', align: 'center' as const },
    { key: 'time', label: 'Time', width: '8', align: 'center' as const },
    { key: 'statusBadge', label: 'Status', width: '9' },
    { key: 'action', label: '', width: '12', align: 'right' as const },
  ];

  return (
    <>
      <PageShell title="Appointments" sub="Booked visits, calendars and slots" />
      <AddAppointmentLink />
      <ModuleTable
        columns={COLUMNS}
        data={rows}
        rowKey={(r) => r.id}
        onRowClick={(r) => (window.location.href = `/appointments/${r.id}`)}
        toolbar={
          <>
            <SearchBox value={search} onChange={(v) => setSearch(v)} placeholder="Search by patient or doctor…" />
            <Select value={status} onValueChange={setStatus}>
              <SelectTrigger className="w-44">{status || 'All statuses'}</SelectTrigger>
              <SelectContent>
                {['PENDING', 'CONFIRMED', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED', 'NO_SHOW'].map((s) => (
                  <SelectItem key={s} value={s}>{s}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </>
        }
        footer={<Pagination page={1} pageSize={50} total={data?.meta?.total ?? 0} onPageChange={() => {}} />}
        emptyTitle="No appointments"
      />
    </>
  );
}

function PageShell({ title, sub }: { title: string; sub: string }) {
  return (
    <header className="mb-6 flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
      <div><PageTitle>{title}</PageTitle><PageDescription>{sub}</PageDescription></div>
      <AddAppointmentLink />
    </header>
  );
}

function AddAppointmentLink() {
  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button variant="secondary">
          <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden><path d="M12 5v14M5 12h14" /></svg>
          Book appointment
        </Button>
      </DialogTrigger>
      <DialogContent>
        <BookAppointmentForm />
      </DialogContent>
    </Dialog>
  );
}

function BookAppointmentForm() {
  const [patientId, setPatientId] = useState('');
  const [doctorId, setDoctorId] = useState('');
  const [scheduledAt, setScheduledAt] = useState('');
  const [error, setError] = useState('');
  const qc = useQueryClient();
  const { data: patients } = usePatientOptions();
  const { data: doctors } = useDoctors();

  const submit = async () => {
    if (!patientId || !doctorId || !scheduledAt) { setError('Select patient, doctor and date.'); return; }
    try {
      const res = await api.post('/appointments', { patientId, doctorId, scheduledAt, type: 'SCHEDULED' });
      toast.success(`Appointment created (${res.data.id}).`);
      qc.invalidateQueries({ queryKey: ['appointments'] });
    } catch (error: any) {
      setError(error?.response?.data?.message || 'Unable to book.');
    }
  };

  return (
    <DialogBody className="max-h-[70vh]">
      <DialogTitle>Book appointment</DialogTitle>
      <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); void submit(); }}>
        {error ? <div className="rounded-xl border border-danger/20 bg-danger/5 px-3 py-2 text-sm text-danger-600">{error}</div> : null}
        <div>
          <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-muted-foreground">Patient</label>
          <select value={patientId} onChange={(e) => setPatientId(e.target.value)} className="w-full rounded-xl border border-border bg-card px-3 py-2.5 text-sm text-foreground shadow-soft">
            <option value="">Select patient</option>
            {(patients?.data ?? patients ?? []).slice(0, 80).map((p: any) => (
              <option key={p.id} value={p.id}>{p.firstName} {p.lastName} — {p.phone}</option>
            ))}
          </select>
        </div>
        <div>
          <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-muted-foreground">Doctor</label>
          <select value={doctorId} onChange={(e) => setDoctorId(e.target.value)} className="w-full rounded-xl border border-border bg-card px-3 py-2.5 text-sm text-foreground shadow-soft">
            <option value="">Select doctor</option>
            {(doctors?.data ?? []).slice(0, 60).map((d: any) => (
              <option key={d.id} value={d.id}>Dr. {d.user?.firstName} {d.user?.lastName}</option>
            ))}
          </select>
        </div>
        <div>
          <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-muted-foreground">Start time</label>
          <input type="datetime-local" value={scheduledAt} onChange={(e) => setScheduledAt(e.target.value)} className="w-full rounded-xl border border-border bg-card px-3 py-2.5 text-sm text-foreground shadow-soft" />
        </div>
        <DialogFooter>
          <DialogClose><Button variant="outline">Cancel</Button></DialogClose>
          <Button type="submit" variant="default">Book appointment</Button>
        </DialogFooter>
      </form>
    </DialogBody>
  );
}

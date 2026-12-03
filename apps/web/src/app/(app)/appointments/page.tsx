'use client';

import { useMemo, useState } from 'react';
import { toast } from 'sonner';
import { api, extractApiError, useAuthStore } from '@/lib/store';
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
  PENDING: 'warning',
  CONFIRMED: 'info',
  IN_PROGRESS: 'info',
  COMPLETED: 'success',
  CANCELLED: 'danger',
  NO_SHOW: 'danger',
};

const CAN_BOOK = ['SUPER_ADMIN', 'HOSPITAL_ADMIN', 'RECEPTIONIST', 'DOCTOR', 'NURSE', 'PATIENT'];
const CAN_MANAGE = ['SUPER_ADMIN', 'HOSPITAL_ADMIN', 'RECEPTIONIST', 'DOCTOR', 'NURSE'];

export default function AppointmentsPage() {
  const { user } = useAuthStore();
  const [status, setStatus] = useState<string>('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<any | null>(null);
  const qc = useQueryClient();

  const { data } = useAppointments(search, status === 'ALL' ? '' : status, page);

  const changeStatus = async (id: string, nextStatus: string) => {
    try {
      await api.patch(`/appointments/${id}/status`, { status: nextStatus });
      toast.success(`Appointment marked ${nextStatus.toLowerCase().replace('_', ' ')}.`);
      qc.invalidateQueries({ queryKey: ['appointments'] });
      setSelected(null);
    } catch (err: any) {
      toast.error(extractApiError(err, 'Unable to update appointment.'));
    }
  };

  const cancelAppointment = async (id: string) => {
    try {
      await api.delete(`/appointments/${id}`);
      toast.success('Appointment cancelled.');
      qc.invalidateQueries({ queryKey: ['appointments'] });
      setSelected(null);
    } catch (err: any) {
      toast.error(extractApiError(err, 'Unable to cancel appointment.'));
    }
  };

  const rows = useMemo(
    () =>
      (data?.data as any[] ?? []).map((a: any) => ({
        raw: a,
        id: a.id,
        name: `${a.patient?.firstName ?? ''} ${a.patient?.lastName ?? ''}`.trim() || '-',
        doctor: a.doctor ? `Dr. ${a.doctor.user?.firstName} ${a.doctor.user?.lastName}` : '—',
        dept: a.department?.name ?? '—',
        date: formatDateShort(a.scheduledAt),
        time: formatTime(a.scheduledAt),
        statusBadge: <Badge variant={STATUS_TONES[a.status] ?? 'info'}>{a.status}</Badge>,
        action: (
          <div className="flex justify-end gap-2">
            {a.status !== 'CANCELLED' && a.status !== 'COMPLETED' ? (
              <Button
                size="sm"
                variant="outline"
                onClick={(e) => {
                  e.stopPropagation();
                  void cancelAppointment(a.id);
                }}
              >
                Cancel
              </Button>
            ) : a.status === 'CANCELLED' && user && CAN_MANAGE.includes(user.role) ? (
              <Button
                size="sm"
                variant="outline"
                onClick={(e) => {
                  e.stopPropagation();
                  void changeStatus(a.id, 'PENDING');
                }}
              >
                Reopen
              </Button>
            ) : null}
            <Button
              size="sm"
              variant="outline"
              onClick={(e) => {
                e.stopPropagation();
                setSelected(a);
              }}
            >
              View
            </Button>
          </div>
        ),
      })),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [data?.data, user],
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

  const canBook = user ? CAN_BOOK.includes(user.role) : false;

  return (
    <>
      <header className="mb-6 flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <PageTitle>Appointments</PageTitle>
          <PageDescription>Booked visits, calendars and slots</PageDescription>
        </div>
        {canBook ? <AddAppointmentDialog /> : null}
      </header>
      <ModuleTable
        columns={COLUMNS}
        data={rows}
        rowKey={(r) => r.id}
        onRowClick={(r) => setSelected(r.raw)}
        toolbar={
          <>
            <SearchBox
              value={search}
              onChange={(v) => {
                setSearch(v);
                setPage(1);
              }}
              placeholder="Search by patient or doctor…"
            />
            <Select
              value={status}
              onValueChange={(v) => {
                setStatus(v);
                setPage(1);
              }}
            >
              <SelectTrigger className="w-44">{status && status !== 'ALL' ? status : 'All statuses'}</SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">All statuses</SelectItem>
                {['PENDING', 'CONFIRMED', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED', 'NO_SHOW'].map((s) => (
                  <SelectItem key={s} value={s}>{s}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </>
        }
        footer={<Pagination page={page} pageSize={25} total={data?.meta?.total ?? 0} onPageChange={setPage} />}
        emptyTitle="No appointments"
      />
      <Dialog open={Boolean(selected)} onOpenChange={(o) => { if (!o) setSelected(null); }}>
        <DialogContent>
          {selected ? (
            <AppointmentDetailModal
              appointment={selected}
              canManage={Boolean(user && CAN_MANAGE.includes(user.role))}
              onStatusChange={(next) => void changeStatus(selected.id, next)}
              onCheckIn={async () => {
                try {
                  await api.post(`/appointments/${selected.id}/check-in`);
                  toast.success('Patient checked in.');
                  qc.invalidateQueries({ queryKey: ['appointments'] });
                  setSelected(null);
                } catch (err: any) {
                  toast.error(extractApiError(err));
                }
              }}
              onClose={() => setSelected(null)}
            />
          ) : null}
        </DialogContent>
      </Dialog>
    </>
  );
}

function AppointmentDetailModal({
  appointment,
  canManage,
  onStatusChange,
  onCheckIn,
  onClose,
}: {
  appointment: any;
  canManage: boolean;
  onStatusChange: (status: string) => void;
  onCheckIn: () => void;
  onClose: () => void;
}) {
  return (
    <DialogBody>
      <DialogTitle>Appointment Details</DialogTitle>
      <div className="grid gap-3 text-sm sm:grid-cols-2">
        <div><p className="text-xs uppercase text-muted-foreground">Patient</p><p className="font-medium">{appointment.patient?.firstName} {appointment.patient?.lastName}</p></div>
        <div><p className="text-xs uppercase text-muted-foreground">Doctor</p><p className="font-medium">{appointment.doctor?.user ? `Dr. ${appointment.doctor.user.firstName} ${appointment.doctor.user.lastName}` : '-'}</p></div>
        <div><p className="text-xs uppercase text-muted-foreground">Department</p><p className="font-medium">{appointment.department?.name ?? '-'}</p></div>
        <div><p className="text-xs uppercase text-muted-foreground">Status</p><p className="font-medium">{appointment.status}</p></div>
        <div><p className="text-xs uppercase text-muted-foreground">Scheduled</p><p className="font-medium">{formatDateShort(appointment.scheduledAt)} · {formatTime(appointment.scheduledAt)}</p></div>
        <div><p className="text-xs uppercase text-muted-foreground">Type</p><p className="font-medium">{appointment.type}</p></div>
        {appointment.reason ? <div className="sm:col-span-2"><p className="text-xs uppercase text-muted-foreground">Reason</p><p className="font-medium">{appointment.reason}</p></div> : null}
      </div>
      {canManage ? (
        <div className="flex flex-wrap gap-2 border-t border-border pt-4">
          {appointment.status === 'PENDING' ? <Button size="sm" variant="outline" onClick={() => onStatusChange('CONFIRMED')}>Confirm</Button> : null}
          {['PENDING', 'CONFIRMED'].includes(appointment.status) ? <Button size="sm" variant="secondary" onClick={onCheckIn}>Check In</Button> : null}
          {appointment.status === 'CONFIRMED' ? <Button size="sm" variant="outline" onClick={() => onStatusChange('IN_PROGRESS')}>Start Visit</Button> : null}
          {['CONFIRMED', 'IN_PROGRESS'].includes(appointment.status) ? <Button size="sm" variant="success" onClick={() => onStatusChange('COMPLETED')}>Complete</Button> : null}
          {appointment.status === 'CANCELLED' ? <Button size="sm" variant="outline" onClick={() => onStatusChange('PENDING')}>Reopen</Button> : null}
        </div>
      ) : null}
      <DialogFooter>
        <Button variant="outline" onClick={onClose}>Close</Button>
      </DialogFooter>
    </DialogBody>
  );
}

function AddAppointmentDialog() {
  const [open, setOpen] = useState(false);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="secondary">
          <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden><path d="M12 5v14M5 12h14" /></svg>
          Book appointment
        </Button>
      </DialogTrigger>
      <DialogContent>
        <BookAppointmentForm onSuccess={() => setOpen(false)} />
      </DialogContent>
    </Dialog>
  );
}

function BookAppointmentForm({ onSuccess }: { onSuccess: () => void }) {
  const { user } = useAuthStore();
  const [patientId, setPatientId] = useState(user?.patientId ?? '');
  const [doctorId, setDoctorId] = useState(user?.doctorId ?? '');
  const [scheduledAt, setScheduledAt] = useState('');
  const [reason, setReason] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const qc = useQueryClient();
  const { data: patients } = usePatientOptions(undefined, user?.role !== 'PATIENT');
  const { data: doctors } = useDoctors();

  const submit = async () => {
    const resolvedPatientId = user?.role === 'PATIENT' ? (user.patientId ?? '') : patientId;
    if (!resolvedPatientId || !doctorId || !scheduledAt) {
      setError('Select patient, doctor and date.');
      return;
    }
    setSubmitting(true);
    setError('');
    try {
      await api.post('/appointments', {
        patientId: resolvedPatientId,
        doctorId,
        scheduledAt: new Date(scheduledAt).toISOString(),
        type: 'SCHEDULED',
        reason: reason.trim() || undefined,
      });
      toast.success('Appointment booked.');
      qc.invalidateQueries({ queryKey: ['appointments'] });
      onSuccess();
    } catch (err: any) {
      setError(extractApiError(err, 'Unable to book appointment.'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <DialogBody className="max-h-[75vh] overflow-y-auto">
      <DialogTitle>Book appointment</DialogTitle>
      <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); void submit(); }}>
        {error ? <div className="rounded-xl border border-danger/20 bg-danger/5 px-3 py-2 text-sm text-danger-600">{error}</div> : null}
        {user?.role !== 'PATIENT' ? (
          <div>
            <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-muted-foreground">Patient</label>
            <select value={patientId} onChange={(e) => setPatientId(e.target.value)} className="w-full rounded-xl border border-border bg-card px-3 py-2.5 text-sm text-foreground shadow-soft">
              <option value="">Select patient</option>
              {(patients?.data ?? patients ?? []).slice(0, 80).map((p: any) => (
                <option key={p.id} value={p.id}>{p.firstName} {p.lastName} — {p.phone}</option>
              ))}
            </select>
          </div>
        ) : null}
        <div>
          <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-muted-foreground">Doctor</label>
          <select value={doctorId} onChange={(e) => setDoctorId(e.target.value)} className="w-full rounded-xl border border-border bg-card px-3 py-2.5 text-sm text-foreground shadow-soft">
            <option value="">Select doctor</option>
            {(doctors?.data ?? []).slice(0, 60).map((d: any) => (
              <option key={d.id} value={d.id}>Dr. {d.user?.firstName} {d.user?.lastName} ({d.specialization})</option>
            ))}
          </select>
        </div>
        <div>
          <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-muted-foreground">Start time</label>
          <input type="datetime-local" value={scheduledAt} onChange={(e) => setScheduledAt(e.target.value)} className="w-full rounded-xl border border-border bg-card px-3 py-2.5 text-sm text-foreground shadow-soft" />
        </div>
        <div>
          <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-muted-foreground">Reason</label>
          <input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Consultation / follow-up" className="w-full rounded-xl border border-border bg-card px-3 py-2.5 text-sm text-foreground shadow-soft" />
        </div>
        <DialogFooter>
          <DialogClose asChild><Button variant="outline">Cancel</Button></DialogClose>
          <Button type="submit" variant="default" loading={submitting}>Book appointment</Button>
        </DialogFooter>
      </form>
    </DialogBody>
  );
}

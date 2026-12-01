'use client';

import { useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import { toast } from 'sonner';
import { api, apiCall } from '@/lib/store';
import { useAuthStore, AuthUser } from '@/lib/store';
import { StatCard, Card, EmptyState, Spinner } from '@/components/ui/ui';
import {
  formatMoney,
  formatDateShort,
  formatDateLong,
  formatTime,
  parseMoney,
} from '@/lib/utils';
import { ROLE_LABELS } from '@medcore/types';
import {
  LineChart, Line, XAxis, YAxis, Tooltip, CartesianGrid, ResponsiveContainer,
  BarChart, Bar, PieChart, Pie, Cell, Legend,
} from 'recharts';

/* ------------------------------------------------------------------ */
/* Small shared chart helpers                                          */
/* ------------------------------------------------------------------ */

function ChartSkeleton({ height = 300 }: { height?: number }) {
  return <div className="flex items-center justify-center" style={{ height }}><Spinner /></div>;
}

function RechartsTooltip({ active, payload, label, name }: any) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-lg border border-border bg-white px-3 py-2 text-sm shadow-card">
      <p className="font-semibold text-primary-900">{label}</p>
      {payload.map((p: any) => (
        <p key={p.name} className="flex items-center gap-2">
          <span className="h-2 w-2 rounded-full" style={{ backgroundColor: p.color }} />
          {p.name}: <strong className="text-primary-900">{p.formattedValue ?? p.value}</strong>
        </p>
      ))}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Super admin (platform)                                              */
/* ------------------------------------------------------------------ */

function SuperAdminDashboard() {
  const { data: platform, isLoading: loadingPlatform } = useQuery({
    queryKey: ['platform-stats'],
    queryFn: () => api.get('/settings/platform/stats').then((r) => r.data),
  });
  const { data: overview, isLoading: loadingOverview } = useQuery({
    queryKey: ['dash-overview'],
    queryFn: () => api.get('/analytics/overview').then((r) => r.data),
  });
  const { data: revenue } = useQuery({
    queryKey: ['dash-revenue', 6],
    queryFn: () => api.get('/analytics/revenue', { params: { months: 6 } }).then((r) => r.data),
  });
  const { data: distribution } = useQuery({
    queryKey: ['dash-distribution'],
    queryFn: () => api.get('/analytics/overview').then((r) => r.data.distribution),
  });
  const { data: hospitals } = useQuery({
    queryKey: ['dash-hospitals'],
    queryFn: () => api.get('/settings/hospitals', { params: { pageSize: 100 } }).then((r) => r.data),
  });

  if (loadingPlatform || loadingOverview) return <ChartSkeleton />;
  const stats = platform;
  const platformColors = ['#173B70', '#2563EB', '#16A36A', '#F59E0B', '#DC2626', '#7C3AED'];

  return (
    <>
      <div className="mb-8 grid grid-cols-2 gap-4 md:grid-cols-5 lg:grid-cols-6">
        <StatCard title="Total Hospitals" value={stats?.hospitals ?? 0} variant="primary" />
        <StatCard title="Active Hospitals" value={stats?.activeHospitals ?? 0} variant="success" />
        <StatCard title="Total Patients" value={stats?.patients ?? 0} variant="info" />
        <StatCard title="Clinicians (staff)" value={stats?.users ?? 0} variant="warning" />
        <StatCard title="Pending Appointments" value={overview?.stats?.pendingAppointments ?? 0} variant="warning" />
        <StatCard title="Platform Revenue (today)" value={formatMoney(overview?.stats?.revenueToday ?? 0)} variant="primary" />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 mb-6">
        <Card className="px-5 py-5">
          <p className="text-sm font-semibold text-primary-900">Revenue trend (6 months)</p>
          <ResponsiveContainer width="100%" height={260}>
            <LineChart data={revenue?.data ?? []} margin={{ left: 8, top: 8, right: 16 }}>
              <CartesianGrid stroke="#E4E9F2" />
              <XAxis dataKey="month" axisLine={false} tick={{ fontSize: 12, color: '#64748B' }} />
              <YAxis tickFormatter={(v) => formatMoney(Number(v))} axisLine={false} tick={{ fontSize: 12, color: '#64748B' }} />
              <Tooltip content={<RechartsTooltip />} />
              <Line type="monotone" dataKey="revenue" name="Revenue" stroke="#173B70" strokeWidth={2.5} dot={<div className="h-2 w-2 rounded-full bg-primary-900" />} />
            </LineChart>
          </ResponsiveContainer>
          <p className="text-xs text-muted-foreground mt-1">Total platform revenue: {formatMoney(revenue?.totalRevenue ?? 0)}</p>
        </Card>

        <Card className="px-5 py-5">
          <p className="text-sm font-semibold text-primary-900">Hospitals</p>
          <ResponsiveContainer width="100%" height={260}>
            <PieChart data={(hospitals?.data ?? []).slice(0, 8).map((h: any) => ({ name: h.name, value: h.users }))} margin={{ right: 16 }}>
              <Pie dataKey="value" cx="50%" cy="50%" innerRadius={60} outerRadius={100} fill="#173B70" label={(d: any) => `${d.name} (${d.value})`} labelLine={false} fontSize={10} />
              <Tooltip formatter={(v: any, name: string) => [v, name]} />
            </PieChart>
          </ResponsiveContainer>
        </Card>
      </div>

      <div className="grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-5">
        <StatCard title="Beds Occupied (Platform)" value={overview?.stats?.bedsOccupied ?? '-'} variant="info" />
        <StatCard title="Low Stock (Avg)" value={'-'} variant="warning" />
        <StatCard title="Lab Pending (Avg)" value={'-'} variant="warning" />
        <StatCard title="Overdue (Active)" value={overview?.stats?.outstanding ? formatMoney(0) : '0'} variant="warning" />
      </div>
      <p className="text-xs text-muted-foreground mt-2">Analytics trends are per platform totals.</p>
    </>
  );
}

/* ------------------------------------------------------------------ */
/* Hospital admin                                                      */
/* ------------------------------------------------------------------ */

function HospitalAdminDashboard({ user }: { user: AuthUser }) {
  const { data: overview } = useQuery({ queryKey: ['ovw', user.hospitalId], queryFn: () => api.get('/analytics/overview').then((r) => r.data) });
  const { data: revenue } = useQuery({ queryKey: ['rev', user.hospitalId], queryFn: () => api.get('/analytics/revenue', { params: { months: 6 } }).then((r) => r.data) });
  const { data: appointments } = useQuery({ queryKey: ['apt-series', user.hospitalId], queryFn: () => api.get('/analytics/appointments', { params: { days: 30 } }).then((r) => r.data) });
  const { data: pharma } = useQuery({ queryKey: ['pharma', user.hospitalId], queryFn: () => api.get('/pharmacy/alerts').then((r) => r.data) });
  if (!overview) return <ChartSkeleton />;
  const s = overview.stats;

  return (
    <>
      <div className="mb-8 grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-5">
        <StatCard title="Patients (Total)" value={s.totalPatients ?? 0} />
        <StatCard title="New This Month" value={s.newPatients ?? 0} />
        <StatCard title="Revenue (Today)" value={formatMoney(s.revenueToday ?? 0)} variant="primary" />
        <StatCard title="Outstanding" value={formatMoney(s.outstanding ?? 0)} variant="warning" />
        <StatCard title="Low Stock Alerts" value={s.lowStockCount ?? 0} variant={s.lowStockCount ? 'warning' : 'success'} />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 mb-6">
        <Card className="px-5 py-5">
          <p className="text-sm font-semibold text-primary-900">Appointments trend</p>
          <ResponsiveContainer width="100%" height={220}>
            <BarChart data={appointments?.data ?? []} margin={{ left: 4 }}>
              <CartesianGrid stroke="#E4E9F2" />
              <XAxis dataKey="date" tick={{ fontSize: 11, color: '#64748B' }} axisLine={false} />
              <Tooltip content={<RechartsTooltip />} />
              <Bar dataKey="total" name="Appointments" fill="#173B70" />
              <Bar dataKey="completed" name="Completed" fill="#16A36A" />
            </BarChart>
          </ResponsiveContainer>
        </Card>
        <Card className="px-5 py-5">
          <p className="text-sm font-semibold text-primary-900">Revenue (Month)</p>
          <ResponsiveContainer width="100%" height={220}>
            <LineChart data={revenue?.data ?? []} margin={{ left: 8 }}>
              <CartesianGrid stroke="#E4E9F2" />
              <XAxis dataKey="month" tick={{ fontSize: 11, color: '#64748B' }} axisLine={false} />
              <YAxis tickFormatter={(v) => formatMoney(Number(v))} axisLine={false} tick={{ fontSize: 10, color: '#64748B' }} />
              <Tooltip content={<RechartsTooltip />} />
              <Line type="monotone" dataKey="revenue" name="Revenue" stroke="#2563EB" strokeWidth={2.5} dot={<div className="h-2 w-2 rounded-full bg-secondary" />} />
            </LineChart>
          </ResponsiveContainer>
        </Card>
      </div>

      <div className="mb-8">
        <p className="mb-3 text-sm font-semibold text-primary-900">Today's appointments</p>
        <TableRows appointments={overview.today?.appointments ?? []} />
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <StatCard title="Pending Invoices" value={s.pendingInvoices ?? 0} variant="warning" />
        <StatCard title="Expiring medicinal alerts" value={s.expiringCount ?? 0} variant="warning" />
        <StatCard title="Prescriptions pending" value={s.prescriptionsPending ?? 0} variant="info" />
        <StatCard title="Beds" value={`${s.bedsOccupied ?? 0} / ${s.bedsTotal ?? 0}`} variant="info" />
      </div>

      <div className="mt-6">
        <p className="mb-3 text-sm font-semibold text-primary-900">Low-stock medicines (Top 10)</p>
        <ul className="space-y-2">
          {pharma?.lowStock?.slice(0, 10).map((m: any) => (
            <li key={m.id} className="flex items-center justify-between rounded-xl border border-border bg-card px-4 py-2">
              <span className="text-sm font-medium">{m.name} <span className="text-muted-foreground">{m.strength} ({m.unit})</span></span>
              <span className="text-sm font-bold text-danger-600">{m.totalStock} in stock</span>
            </li>
          ))}
        </ul>
      </div>
    </>
  );
}

/* ------------------------------------------------------------------ */
/* Doctor dashboard                                                    */
/* ------------------------------------------------------------------ */

function DoctorDashboard({ user }: { user: AuthUser }) {
  const { data: overview } = useQuery({ queryKey: ['ovw-doc', user.doctorId], queryFn: () => api.get('/analytics/overview').then((r) => r.data) });
  const { data: labOrders } = useQuery({ queryKey: ['lab', user.doctorId], queryFn: () => api.get('/laboratory/orders', { params: { status: 'RESULT_READY', pageSize: 20 } }).then((r) => r.data) });
  if (!overview) return <ChartSkeleton />;
  const s = overview.stats;
  return (
    <>
      <div className="mb-8 grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-4">
        <StatCard title="Today's Appointments" value={s.appointmentsToday ?? 0} />
        <StatCard title="Total Patients (Month)" value={s.newPatients ?? 0} />
        <StatCard title="Pending Lab Orders" value={labOrders?.data?.length ?? 0} variant="warning" />
        <StatCard title="Prescriptions Issued" value={s.prescriptionsPending ?? 0} variant="info" />
      </div>
      <TableRows appointments={overview.today?.upcoming ?? []} />
      <div className="mt-6 grid grid-cols-1 md:grid-cols-2 gap-4">
        <Card className="p-5"><QuickLink icon="Microscope" href="/laboratory" title="Lab Orders (Awaiting Results)" value={s.labPending ?? 0} /></Card>
        <Card className="p-5"><QuickLink icon="Stethoscope" href="/prescriptions" title="Prescriptions (Active)" value={s.prescriptionsPending ?? 0} /></Card>
      </div>
    </>
  );
}

/* ------------------------------------------------------------------ */
/* QuickLink                                                           */
/* ------------------------------------------------------------------ */

function QuickLink({ icon, href, title, value }: { icon: 'Microscope' | 'Stethoscope'; href: string; title: string; value?: any }) {
  const Icons = icon === 'Microscope' ? MicroscopeIcon : StethoscopeIcon;
  return (
    <a href={href} className="flex items-center justify-between rounded-2xl border border-border bg-card px-5 py-4 shadow-soft transition-all hover:border-primary-600 hover:shadow-card">
      <span className="flex items-center gap-3">
        <Icons className="h-6 w-6 text-primary-900" />
        <span>
          <span className="block text-sm text-muted-foreground">{title}</span>
          <span className="font-semibold text-foreground">{String(value ?? '-').replace(/\B(?=(\d{3})+(?!\d))/g, ',')}</span>
        </span>
      </span>
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden><path d="M9 6l6 6-6 6"/></svg>
    </a>
  );
}

/* ------------------------------------------------------------------ */
/* Tables                                                              */
/* ------------------------------------------------------------------ */

function TableRows({ appointments }: { appointments: any[] }) {
  if (!appointments?.length) {
    return <EmptyState title="No upcoming appointments" description="You have no scheduled appointments right now." />;
  }
  return (
    <div className="space-y-2">
      {appointments.map((a: any) => (
        <div key={a.id} className="flex flex-col gap-1.5 rounded-2xl border border-border bg-card px-5 py-4 shadow-soft">
          <div className="flex flex-col sm:flex-row sm:items-center gap-2 justify-between">
            <div>
              <p className="font-semibold text-foreground">{a.patient?.firstName} {a.patient?.lastName}</p>
              <p className="text-xs text-muted-foreground">{a.doctor?.user?.firstName} {a.doctor?.user?.lastName} · {a.department?.name ?? ''}</p>
            </div>
            <div className="text-right">
              <p className="text-xs font-bold uppercase tracking-wide text-muted-foreground">{a.status}</p>
              <p className="text-sm font-semibold">{formatDateShort(a.scheduledAt)}</p>
            </div>
          </div>
          {a.status === 'CHECKED_IN' ? <p className="text-xs font-medium text-warning-600">In progress</p> : null}
        </div>
      ))}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Other role dashboards                                               */
/* ------------------------------------------------------------------ */

function StatGrid({ user, extra }: { user: AuthUser; extra?: Array<{ label: string; value: string; tone?: string }> }) {
  return null;
}

export function getDashboard(user: AuthUser | null): React.ReactElement | null {
  if (!user) return null;
  const role = user.role;
  switch (role) {
    case 'SUPER_ADMIN': return <SuperAdminDashboard />;
    case 'HOSPITAL_ADMIN': return <HospitalAdminDashboard user={user} />;
    case 'DOCTOR': return <DoctorDashboard user={user} />;
    default: return <PatientDashboard user={user} />;
  }
}

/* Small helper icons */
function MicroscopeIcon(props: React.SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" {...props}>
      <path d="M6 18h8" /><path d="M9 6h6" /><path d="M9 6a9 9 0 0 1 6 9" />
      <path d="m2 8 9 6" /><path d="m19 8-9 6" />
    </svg>
  );
}
function StethoscopeIcon(props: React.SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" {...props}>
      <path d="M6 4a2 2 0 0 1 4 0" /><path d="M6 4v2" /><path d="M20 4v2" /><path d="M10 12a2 2 0 0 1-4 0" /><path d="M10 12v2" /><path d="M10 12a2 2 0 0 0 4 0" /><path d="M10 12v2" /><path d="m14 12 2 7" />
    </svg>
  );
}

/* Patient dashboard */
function PatientDashboard({ user }: { user: AuthUser }) {
  const { data: overview } = useQuery({ queryKey: ['ovw-pat', user.patientId], queryFn: () => api.get('/analytics/overview').then((r) => r.data) });
  const { data: appointments } = useQuery({ queryKey: ['apt-pat', user.patientId], queryFn: () => api.get('/laboratory/orders', { params: { patientId: user.patientId } }).then((r) => r.data) });
  const { data: invoices } = useQuery({ queryKey: ['inv-pat', user.patientId], queryFn: () => api.get('/billing/invoices', { params: { patientId: user.patientId, pageSize: 20 } }).then((r) => r.data) });
  if (!overview) return <ChartSkeleton />;
  const outstanding = invoices?.data?.reduce((a: number, i: any) => a + Number(i.balanceDue) || 0, 0) ?? 0;
  return (
    <>
      <div className="mb-8 grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-4">
        <StatCard title="Upcoming Appointments" value={overview.stats?.upcomingAppointments ?? 0} />
        <StatCard title="Outstanding Invoices" value={formatMoney(outstanding)} variant="warning" />
        <StatCard title="Active Prescriptions" value={overview.stats?.activePrescriptions ?? 0} variant="info" />
        <StatCard title="Pending Lab Reports" value={overview.stats?.pendingLabReports ?? 0} variant="warning" />
      </div>
      <div className="mt-4">
        <p className="mb-3 text-sm font-semibold text-primary-900">Recent records</p>
        <ul className="space-y-2">
          {(overview.recentRecords ?? []).slice(0, 5).map((r: any) => (
            <li key={r.id} className="rounded-xl border border-border bg-card px-4 py-2.5 text-sm">
              <span className="font-medium">{r.recordCode}</span>
              {r.diagnosis ? <span className="text-muted-foreground"> — {r.diagnosis.slice(0, 60)}</span> : null}
              <span className="float-right text-xs text-muted-foreground">{formatDateShort(r.createdAt)}</span>
            </li>
          ))}
        </ul>
      </div>
    </>
  );
}

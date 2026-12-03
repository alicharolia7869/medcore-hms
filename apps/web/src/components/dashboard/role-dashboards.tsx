'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { api, AuthUser } from '@/lib/store';
import { StatCard, Card, EmptyState, Spinner, Button, Badge, SearchBox } from '@/components/ui/ui';
import { formatMoney, formatDateShort, formatTime } from '@/lib/utils';
import {
  LineChart, Line, XAxis, YAxis, Tooltip, CartesianGrid, ResponsiveContainer,
  BarChart, Bar, PieChart, Pie, Cell,
} from 'recharts';

function ChartSkeleton({ height = 300 }: { height?: number }) {
  return <div className="flex items-center justify-center" style={{ height }}><Spinner /></div>;
}

/** Shared error state with retry — prevents an infinite skeleton on a failed request. */
function DashboardError({ onRetry }: { onRetry?: () => void }) {
  return (
    <Card className="flex flex-col items-center justify-center gap-3 px-6 py-14 text-center">
      <p className="font-semibold text-foreground">Unable to load dashboard data</p>
      <p className="text-sm text-muted-foreground">Something went wrong while contacting the server. Please try again.</p>
      {onRetry ? (
        <Button variant="outline" size="sm" onClick={onRetry}>Retry</Button>
      ) : null}
    </Card>
  );
}

/** Compact list used across dashboards (real data only). */
function MiniList({ items, empty }: { items: Array<{ id: string; title: string; subtitle?: string; meta?: string }>; empty: string }) {
  if (!items.length) return <EmptyState title={empty} />;
  return (
    <ul className="space-y-2">
      {items.map((it) => (
        <li key={it.id} className="flex items-center justify-between gap-3 rounded-xl border border-border bg-card px-4 py-2.5">
          <div className="min-w-0">
            <p className="truncate text-sm font-medium text-foreground">{it.title}</p>
            {it.subtitle ? <p className="truncate text-xs text-muted-foreground">{it.subtitle}</p> : null}
          </div>
          {it.meta ? <span className="shrink-0 text-xs font-semibold text-muted-foreground">{it.meta}</span> : null}
        </li>
      ))}
    </ul>
  );
}

function RechartsTooltip({ active, payload, label }: any) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-lg border border-border bg-white px-3 py-2 text-sm shadow-card">
      {label ? <p className="font-semibold text-primary-900">{label}</p> : null}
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
  const { data: platform, isLoading: loadingPlatform, isError: errPlatform, refetch: refetchPlatform } = useQuery({
    queryKey: ['platform-stats'],
    queryFn: () => api.get('/settings/platform/stats').then((r) => r.data),
  });
  const { data: overview, isLoading: loadingOverview, isError: errOverview, refetch: refetchOverview } = useQuery({
    queryKey: ['dash-overview'],
    queryFn: () => api.get('/analytics/overview').then((r) => r.data),
  });
  const { data: revenue } = useQuery({
    queryKey: ['dash-revenue', 6],
    queryFn: () => api.get('/analytics/revenue', { params: { months: 6 } }).then((r) => r.data),
  });
  const { data: hospitals } = useQuery({
    queryKey: ['dash-hospitals'],
    queryFn: () => api.get('/settings/hospitals', { params: { pageSize: 100 } }).then((r) => r.data),
  });

  if (loadingPlatform || loadingOverview) return <ChartSkeleton />;
  if (errPlatform || errOverview) return <DashboardError onRetry={() => { refetchPlatform(); refetchOverview(); }} />;
  const stats = platform;
  const platformColors = ['#173B70', '#2563EB', '#16A36A', '#F59E0B', '#DC2626', '#7C3AED'];
  const hospitalPieData = (hospitals?.data ?? [])
    .slice(0, 8)
    .map((h: any) => ({ name: h.name, value: h._count?.users ?? h.users ?? 0 }))
    .filter((d: any) => d.value > 0);
  const plans = stats?.plans ?? [];

  return (
    <>
      <div className="mb-8 grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-6">
        <StatCard title="Total Hospitals" value={stats?.hospitals ?? 0} variant="primary" />
        <StatCard title="Active Hospitals" value={stats?.activeHospitals ?? 0} variant="success" />
        <StatCard title="Total Users" value={stats?.users ?? 0} variant="info" />
        <StatCard title="Total Patients" value={stats?.patients ?? 0} variant="primary" />
        <StatCard title="Pending Appointments" value={overview?.stats?.pendingAppointments ?? 0} variant="warning" />
        <StatCard title="Platform Revenue (Gross)" value={formatMoney(stats?.grossRevenue ?? 0)} variant="success" />
      </div>

      <div className="mb-6 grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card className="px-5 py-5">
          <p className="mb-3 text-sm font-semibold text-primary-900">Revenue trend (6 months)</p>
          <ResponsiveContainer width="100%" height={260}>
            <LineChart data={revenue?.data ?? []} margin={{ left: 8, top: 8, right: 16 }}>
              <CartesianGrid stroke="#E4E9F2" />
              <XAxis dataKey="month" axisLine={false} tick={{ fontSize: 12, fill: '#64748B' }} />
              <YAxis tickFormatter={(v) => formatMoney(Number(v))} axisLine={false} tick={{ fontSize: 12, fill: '#64748B' }} />
              <Tooltip content={<RechartsTooltip />} />
              <Line type="monotone" dataKey="revenue" name="Revenue" stroke="#173B70" strokeWidth={2.5} dot={{ r: 3, fill: '#173B70' }} />
            </LineChart>
          </ResponsiveContainer>
          <p className="mt-1 text-xs text-muted-foreground">Total platform revenue: {formatMoney(revenue?.totalRevenue ?? 0)}</p>
        </Card>

        <Card className="px-5 py-5">
          <p className="mb-3 text-sm font-semibold text-primary-900">Hospitals (Staff Distribution)</p>
          {hospitalPieData.length ? (
            <ResponsiveContainer width="100%" height={260}>
              <PieChart margin={{ right: 16 }}>
                <Pie
                  data={hospitalPieData}
                  dataKey="value"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  innerRadius={55}
                  outerRadius={95}
                  label={(d: any) => `${d.name} (${d.value})`}
                  labelLine={false}
                  fontSize={10}
                >
                  {hospitalPieData.map((_: any, idx: number) => (
                    <Cell key={idx} fill={platformColors[idx % platformColors.length]} />
                  ))}
                </Pie>
                <Tooltip formatter={(v: any, name: string) => [v, name]} />
              </PieChart>
            </ResponsiveContainer>
          ) : (
            <EmptyState title="No hospital staff data" />
          )}
        </Card>
      </div>

      <div className="mb-6">
        <p className="mb-3 text-sm font-semibold text-primary-900">Subscriptions (MRR by plan)</p>
        {plans.length ? (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {plans.map((p: any) => (
              <Card key={p.plan} className="px-5 py-4">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-medium text-foreground">{p.plan}</span>
                  <Badge variant="info">{p.count} hospital(s)</Badge>
                </div>
                <p className="mt-2 text-xl font-bold text-primary-900">{formatMoney(p.mrr ?? 0)}</p>
                <p className="text-xs text-muted-foreground">monthly recurring revenue</p>
              </Card>
            ))}
          </div>
        ) : (
          <EmptyState title="No subscription data" description="Subscriptions will appear once hospitals are provisioned." />
        )}
      </div>

      <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
        <StatCard title="Beds Occupied" value={`${overview?.stats?.bedsOccupied ?? 0} / ${overview?.stats?.bedsTotal ?? 0}`} variant="info" />
        <StatCard title="Low Stock Alerts" value={overview?.stats?.lowStockCount ?? 0} variant="warning" />
        <StatCard title="Lab Pending" value={overview?.stats?.labPending ?? 0} variant="warning" />
        <StatCard title="Outstanding" value={formatMoney(overview?.stats?.outstanding ?? 0)} variant="warning" />
      </div>
      <p className="mt-2 text-xs text-muted-foreground">Analytics trends reflect platform-wide totals.</p>
    </>
  );
}

/* ------------------------------------------------------------------ */
/* Hospital admin                                                      */
/* ------------------------------------------------------------------ */

function HospitalAdminDashboard({ user }: { user: AuthUser }) {
  const { data: overview, isError, refetch } = useQuery({ queryKey: ['ovw', user.hospitalId], queryFn: () => api.get('/analytics/overview').then((r) => r.data) });
  const { data: revenue } = useQuery({ queryKey: ['rev', user.hospitalId], queryFn: () => api.get('/analytics/revenue', { params: { months: 6 } }).then((r) => r.data) });
  const { data: appointments } = useQuery({ queryKey: ['apt-series', user.hospitalId], queryFn: () => api.get('/analytics/appointments', { params: { days: 30 } }).then((r) => r.data) });
  const { data: pharma } = useQuery({ queryKey: ['pharma', user.hospitalId], queryFn: () => api.get('/pharmacy/alerts').then((r) => r.data) });
  const { data: departments } = useQuery({ queryKey: ['dept-occ', user.hospitalId], queryFn: () => api.get('/analytics/departments').then((r) => r.data) });
  const { data: activity } = useQuery({ queryKey: ['recent-activity', user.hospitalId], queryFn: () => api.get('/audit-logs', { params: { pageSize: 8 } }).then((r) => r.data) });
  if (!overview) return isError ? <DashboardError onRetry={refetch} /> : <ChartSkeleton />;
  const s = overview.stats;

  return (
    <>
      <div className="mb-8 grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-6">
        <StatCard title="Patients (Total)" value={s.totalPatients ?? 0} />
        <StatCard title="Active Doctors" value={s.activeDoctors ?? 0} variant="info" />
        <StatCard title="Revenue (Today)" value={formatMoney(s.revenueToday ?? 0)} variant="primary" />
        <StatCard title="Beds Occupied" value={`${s.bedsOccupied ?? 0} / ${s.bedsTotal ?? 0}`} variant="info" />
        <StatCard title="Appointments (Today)" value={s.appointmentsToday ?? 0} variant="primary" />
        <StatCard title="Low Stock Alerts" value={s.lowStockCount ?? 0} variant={s.lowStockCount ? 'warning' : 'success'} />
      </div>

      <div className="mb-6 grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card className="px-5 py-5">
          <p className="mb-3 text-sm font-semibold text-primary-900">Appointments trend</p>
          <ResponsiveContainer width="100%" height={220}>
            <BarChart data={appointments?.data ?? []} margin={{ left: 4 }}>
              <CartesianGrid stroke="#E4E9F2" />
              <XAxis dataKey="date" tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} />
              <Tooltip content={<RechartsTooltip />} />
              <Bar dataKey="total" name="Appointments" fill="#173B70" />
              <Bar dataKey="completed" name="Completed" fill="#16A36A" />
            </BarChart>
          </ResponsiveContainer>
        </Card>
        <Card className="px-5 py-5">
          <p className="mb-3 text-sm font-semibold text-primary-900">Revenue (Month)</p>
          <ResponsiveContainer width="100%" height={220}>
            <LineChart data={revenue?.data ?? []} margin={{ left: 8 }}>
              <CartesianGrid stroke="#E4E9F2" />
              <XAxis dataKey="month" tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} />
              <YAxis tickFormatter={(v) => formatMoney(Number(v))} axisLine={false} tick={{ fontSize: 10, fill: '#64748B' }} />
              <Tooltip content={<RechartsTooltip />} />
              <Line type="monotone" dataKey="revenue" name="Revenue" stroke="#2563EB" strokeWidth={2.5} dot={{ r: 3, fill: '#2563EB' }} />
            </LineChart>
          </ResponsiveContainer>
        </Card>
      </div>

      <div className="mb-8 grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card className="px-5 py-5">
          <p className="mb-3 text-sm font-semibold text-primary-900">Department occupancy (appointments)</p>
          {(departments ?? []).length ? (
            <ResponsiveContainer width="100%" height={240}>
              <BarChart data={(departments ?? []).slice(0, 8)} margin={{ left: 4 }}>
                <CartesianGrid stroke="#E4E9F2" />
                <XAxis dataKey="name" tick={{ fontSize: 10, fill: '#64748B' }} axisLine={false} interval={0} angle={-15} textAnchor="end" height={50} />
                <Tooltip content={<RechartsTooltip />} />
                <Bar dataKey="appointments" name="Appointments" fill="#7C3AED" />
              </BarChart>
            </ResponsiveContainer>
          ) : (
            <EmptyState title="No department data" />
          )}
        </Card>
        <Card className="px-5 py-5">
          <p className="mb-3 text-sm font-semibold text-primary-900">Recent activity</p>
          <MiniList
            items={(activity?.data ?? []).slice(0, 8).map((a: any) => ({
              id: a.id,
              title: a.description ?? a.entity,
              subtitle: a.user ? `${a.user.firstName ?? ''} ${a.user.lastName ?? ''}`.trim() : a.action,
              meta: formatDateShort(a.createdAt),
            }))}
            empty="No recent activity"
          />
        </Card>
      </div>

      <div className="mb-8">
        <p className="mb-3 text-sm font-semibold text-primary-900">Upcoming appointments</p>
        <TableRows appointments={overview.today?.upcoming ?? []} />
      </div>

      <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
        <StatCard title="Pending Invoices" value={s.pendingInvoices ?? 0} variant="warning" />
        <StatCard title="Expiring Alerts" value={s.expiringCount ?? 0} variant="warning" />
        <StatCard title="Prescriptions Pending" value={s.prescriptionsPending ?? 0} variant="info" />
        <StatCard title="Outstanding" value={formatMoney(s.outstanding ?? 0)} variant="warning" />
      </div>

      <div className="mt-6">
        <p className="mb-3 text-sm font-semibold text-primary-900">Low-stock medicines (Top 10)</p>
        {pharma?.lowStock?.length ? (
          <ul className="space-y-2">
            {pharma.lowStock.slice(0, 10).map((m: any) => (
              <li key={m.id} className="flex items-center justify-between rounded-xl border border-border bg-card px-4 py-2">
                <span className="text-sm font-medium">{m.name} <span className="text-muted-foreground">{m.strength} ({m.unit})</span></span>
                <span className="text-sm font-bold text-danger-600">{m.totalStock} in stock</span>
              </li>
            ))}
          </ul>
        ) : (
          <EmptyState title="All medicines stocked" description="No low-stock medicines right now." />
        )}
      </div>
    </>
  );
}

/* ------------------------------------------------------------------ */
/* Doctor dashboard                                                    */
/* ------------------------------------------------------------------ */

function DoctorDashboard({ user }: { user: AuthUser }) {
  const { data: overview, isError, refetch } = useQuery({ queryKey: ['ovw-doc', user.doctorId], queryFn: () => api.get('/analytics/overview').then((r) => r.data) });
  const { data: labOrders } = useQuery({ queryKey: ['lab', user.doctorId], queryFn: () => api.get('/laboratory/orders', { params: { status: 'RESULT_READY', pageSize: 20 } }).then((r) => r.data) });
  const { data: prescriptions } = useQuery({ queryKey: ['doc-rx', user.doctorId], queryFn: () => api.get('/prescriptions', { params: { pageSize: 5 } }).then((r) => r.data) });
  const { data: followUps } = useQuery({ queryKey: ['doc-followups', user.doctorId], queryFn: () => api.get('/medical-records', { params: { doctorId: user.doctorId, pageSize: 50 } }).then((r) => r.data) });
  const [lookup, setLookup] = useState('');
  const { data: found } = useQuery({
    queryKey: ['doc-patient-lookup', lookup],
    queryFn: () => api.get('/patients', { params: { search: lookup, pageSize: 8 } }).then((r) => r.data),
    enabled: lookup.trim().length >= 2,
  });
  if (!overview) return isError ? <DashboardError onRetry={refetch} /> : <ChartSkeleton />;
  const s = overview.stats;
  const upcomingFollowUps = (followUps?.data ?? [])
    .filter((r: any) => r.followUpDate)
    .sort((a: any, b: any) => new Date(a.followUpDate).getTime() - new Date(b.followUpDate).getTime())
    .slice(0, 5);

  return (
    <>
      <div className="mb-8 grid grid-cols-2 gap-4 md:grid-cols-4">
        <StatCard title="Today's Appointments" value={s.appointmentsToday ?? 0} />
        <StatCard title="Total Patients (Month)" value={s.newPatients ?? 0} />
        <StatCard title="Lab Results Ready" value={labOrders?.data?.length ?? 0} variant="warning" />
        <StatCard title="Prescriptions Active" value={s.prescriptionsPending ?? 0} variant="info" />
      </div>

      <div className="mb-8">
        <p className="mb-3 text-sm font-semibold text-primary-900">Today's appointments</p>
        <TableRows appointments={overview.today?.upcoming ?? []} />
      </div>

      <div className="mb-8 grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card className="px-5 py-5">
          <p className="mb-3 text-sm font-semibold text-primary-900">Patient lookup</p>
          <SearchBox value={lookup} onChange={setLookup} placeholder="Search by name, phone or patient ID…" />
          <div className="mt-3">
            {lookup.trim().length < 2 ? (
              <p className="text-xs text-muted-foreground">Type at least 2 characters to search patients.</p>
            ) : (
              <MiniList
                items={(found?.data ?? []).map((p: any) => ({
                  id: p.id,
                  title: `${p.firstName} ${p.lastName}`,
                  subtitle: p.phone,
                  meta: p.patientCode,
                }))}
                empty="No patients found"
              />
            )}
          </div>
        </Card>
        <Card className="px-5 py-5">
          <p className="mb-3 text-sm font-semibold text-primary-900">Upcoming follow-ups</p>
          <MiniList
            items={upcomingFollowUps.map((r: any) => ({
              id: r.id,
              title: r.patient ? `${r.patient.firstName} ${r.patient.lastName}` : r.recordCode,
              subtitle: r.diagnosis ? r.diagnosis.slice(0, 50) : r.recordCode,
              meta: formatDateShort(r.followUpDate),
            }))}
            empty="No upcoming follow-ups"
          />
        </Card>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <Card className="px-5 py-5">
          <p className="mb-3 text-sm font-semibold text-primary-900">Recent prescriptions</p>
          <MiniList
            items={(prescriptions?.data ?? []).slice(0, 5).map((rx: any) => ({
              id: rx.id,
              title: rx.prescriptionCode,
              subtitle: rx.patient ? `${rx.patient.firstName} ${rx.patient.lastName}` : undefined,
              meta: rx.status,
            }))}
            empty="No prescriptions yet"
          />
        </Card>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 md:grid-cols-1">
          <Card className="p-5"><QuickLink icon="Microscope" href="/laboratory" title="Lab Orders (Pending)" value={s.labPending ?? 0} /></Card>
          <Card className="p-5"><QuickLink icon="Stethoscope" href="/prescriptions" title="Prescriptions (Active)" value={s.prescriptionsPending ?? 0} /></Card>
        </div>
      </div>
    </>
  );
}

/* ------------------------------------------------------------------ */
/* Nurse / Receptionist / Lab Tech / Pharmacist / Accountant           */
/* ------------------------------------------------------------------ */

function NurseDashboard({ user }: { user: AuthUser }) {
  const { data: overview, isError, refetch } = useQuery({ queryKey: ['ovw-nurse', user.id], queryFn: () => api.get('/analytics/overview').then((r) => r.data) });
  if (!overview) return isError ? <DashboardError onRetry={refetch} /> : <ChartSkeleton />;
  const s = overview.stats;
  return (
    <>
      <div className="mb-8 grid grid-cols-2 gap-4 md:grid-cols-4">
        <StatCard title="Today's Appointments" value={s.appointmentsToday ?? 0} />
        <StatCard title="Completed Today" value={s.completedToday ?? 0} variant="success" />
        <StatCard title="Beds Occupied" value={`${s.bedsOccupied ?? 0} / ${s.bedsTotal ?? 0}`} variant="info" />
        <StatCard title="Total Patients" value={s.totalPatients ?? 0} variant="primary" />
      </div>
      <p className="mb-3 text-sm font-semibold text-primary-900">Upcoming appointments</p>
      <TableRows appointments={overview.today?.upcoming ?? []} />
    </>
  );
}

function ReceptionistDashboard({ user }: { user: AuthUser }) {
  const { data: overview, isError, refetch } = useQuery({ queryKey: ['ovw-rec', user.id], queryFn: () => api.get('/analytics/overview').then((r) => r.data) });
  const { data: summary } = useQuery({ queryKey: ['rec-bill-sum', user.hospitalId], queryFn: () => api.get('/billing/summary').then((r) => r.data) });
  if (!overview) return isError ? <DashboardError onRetry={refetch} /> : <ChartSkeleton />;
  const s = overview.stats;
  return (
    <>
      <div className="mb-8 grid grid-cols-2 gap-4 md:grid-cols-4">
        <StatCard title="Today's Appointments" value={s.appointmentsToday ?? 0} />
        <StatCard title="Pending Check-ins" value={s.pendingAppointments ?? 0} variant="warning" />
        <StatCard title="Total Patients" value={s.totalPatients ?? 0} variant="info" />
        <StatCard title="Today's Collections" value={formatMoney(summary?.todayRevenue ?? 0)} variant="success" />
      </div>
      <p className="mb-3 text-sm font-semibold text-primary-900">Upcoming appointments</p>
      <TableRows appointments={overview.today?.upcoming ?? []} />
    </>
  );
}

function LabTechDashboard({ user }: { user: AuthUser }) {
  const { data: labStats, isError, refetch } = useQuery({ queryKey: ['lab-stats', user.id], queryFn: () => api.get('/laboratory/stats').then((r) => r.data) });
  const { data: orders } = useQuery({ queryKey: ['lab-dash-orders', user.id], queryFn: () => api.get('/laboratory/orders', { params: { pageSize: 8 } }).then((r) => r.data) });
  if (!labStats) return isError ? <DashboardError onRetry={refetch} /> : <ChartSkeleton />;
  return (
    <>
      <div className="mb-8 grid grid-cols-2 gap-4 md:grid-cols-4">
        <StatCard title="Ordered" value={labStats.ordered ?? 0} variant="warning" />
        <StatCard title="Sample Collected" value={labStats.sampleCollected ?? 0} variant="info" />
        <StatCard title="Processing" value={labStats.processing ?? 0} variant="info" />
        <StatCard title="Result Ready" value={labStats.resultReady ?? 0} variant="success" />
      </div>
      <Card className="p-5">
        <QuickLink icon="Microscope" href="/laboratory" title="Manage Lab Orders & Results" value={orders?.meta?.total ?? 0} />
      </Card>
    </>
  );
}

function PharmacistDashboard({ user }: { user: AuthUser }) {
  const { data: stats, isError, refetch } = useQuery({ queryKey: ['pharma-stats', user.id], queryFn: () => api.get('/pharmacy/stats').then((r) => r.data) });
  const { data: alerts } = useQuery({ queryKey: ['pharma-alerts', user.id], queryFn: () => api.get('/pharmacy/alerts').then((r) => r.data) });
  if (!stats) return isError ? <DashboardError onRetry={refetch} /> : <ChartSkeleton />;
  return (
    <>
      <div className="mb-8 grid grid-cols-2 gap-4 md:grid-cols-4">
        <StatCard title="Total Medicines" value={stats.totalMedicines ?? 0} variant="primary" />
        <StatCard title="Units in Stock" value={stats.totalStockUnits ?? 0} variant="info" />
        <StatCard title="Low Stock" value={stats.lowStockCount ?? 0} variant={stats.lowStockCount ? 'warning' : 'success'} />
        <StatCard title="Expiring Soon" value={stats.expiringCount ?? 0} variant={stats.expiringCount ? 'danger' : 'success'} />
      </div>
      <div className="mt-4">
        <p className="mb-3 text-sm font-semibold text-primary-900">Low-stock alerts</p>
        {alerts?.lowStock?.length ? (
          <ul className="space-y-2">
            {alerts.lowStock.slice(0, 10).map((m: any) => (
              <li key={m.id} className="flex items-center justify-between rounded-xl border border-border bg-card px-4 py-2">
                <span className="text-sm font-medium">{m.name}</span>
                <span className="text-sm font-bold text-danger-600">{m.totalStock} left</span>
              </li>
            ))}
          </ul>
        ) : (
          <EmptyState title="Inventory healthy" description="No low-stock medicines." />
        )}
      </div>
    </>
  );
}

function AccountantDashboard({ user }: { user: AuthUser }) {
  const { data: summary, isError, refetch } = useQuery({ queryKey: ['acc-summary', user.hospitalId], queryFn: () => api.get('/billing/summary').then((r) => r.data) });
  const { data: revenue } = useQuery({ queryKey: ['acc-rev', user.hospitalId], queryFn: () => api.get('/analytics/revenue', { params: { months: 6 } }).then((r) => r.data) });
  const { data: payments } = useQuery({ queryKey: ['acc-payments', user.hospitalId], queryFn: () => api.get('/payments', { params: { pageSize: 8 } }).then((r) => r.data) });
  if (!summary) return isError ? <DashboardError onRetry={refetch} /> : <ChartSkeleton />;
  return (
    <>
      <div className="mb-8 grid grid-cols-2 gap-4 md:grid-cols-4">
        <StatCard title="Today's Revenue" value={formatMoney(summary.todayRevenue ?? 0)} variant="primary" />
        <StatCard title="Month Revenue" value={formatMoney(summary.monthRevenue ?? 0)} variant="info" />
        <StatCard title="Total Collected" value={formatMoney(summary.totalCollected ?? 0)} variant="success" />
        <StatCard title="Outstanding" value={formatMoney(summary.outstanding ?? 0)} variant="warning" />
      </div>
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card className="px-5 py-5">
          <p className="mb-3 text-sm font-semibold text-primary-900">Revenue trend (6 months)</p>
          <ResponsiveContainer width="100%" height={240}>
            <LineChart data={revenue?.data ?? []} margin={{ left: 8 }}>
              <CartesianGrid stroke="#E4E9F2" />
              <XAxis dataKey="month" tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} />
              <YAxis tickFormatter={(v) => formatMoney(Number(v))} axisLine={false} tick={{ fontSize: 10, fill: '#64748B' }} />
              <Tooltip content={<RechartsTooltip />} />
              <Line type="monotone" dataKey="revenue" name="Revenue" stroke="#173B70" strokeWidth={2.5} dot={{ r: 3, fill: '#173B70' }} />
            </LineChart>
          </ResponsiveContainer>
        </Card>
        <Card className="px-5 py-5">
          <p className="mb-3 text-sm font-semibold text-primary-900">Payment reconciliation (recent)</p>
          <MiniList
            items={(payments?.data ?? []).slice(0, 8).map((p: any) => ({
              id: p.id,
              title: p.receiptNumber,
              subtitle: `${p.method} · ${p.status}`,
              meta: formatMoney(p.amount),
            }))}
            empty="No payments recorded"
          />
        </Card>
      </div>
    </>
  );
}

/* ------------------------------------------------------------------ */
/* QuickLink & Tables                                                  */
/* ------------------------------------------------------------------ */

function QuickLink({ icon, href, title, value }: { icon: 'Microscope' | 'Stethoscope'; href: string; title: string; value?: any }) {
  const Icons = icon === 'Microscope' ? MicroscopeIcon : StethoscopeIcon;
  return (
    <Link href={href} className="flex items-center justify-between rounded-2xl border border-border bg-card px-5 py-4 shadow-soft transition-all hover:border-primary-600 hover:shadow-card">
      <span className="flex items-center gap-3">
        <Icons className="h-6 w-6 text-primary-900" />
        <span>
          <span className="block text-sm text-muted-foreground">{title}</span>
          <span className="font-semibold text-foreground">{String(value ?? '-').replace(/\B(?=(\d{3})+(?!\d))/g, ',')}</span>
        </span>
      </span>
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden><path d="M9 6l6 6-6 6" /></svg>
    </Link>
  );
}

function TableRows({ appointments }: { appointments: any[] }) {
  if (!appointments?.length) {
    return <EmptyState title="No upcoming appointments" description="You have no scheduled appointments right now." />;
  }
  return (
    <div className="space-y-2">
      {appointments.map((a: any) => (
        <div key={a.id} className="flex flex-col gap-1.5 rounded-2xl border border-border bg-card px-5 py-4 shadow-soft">
          <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
            <div>
              <p className="font-semibold text-foreground">{a.patient?.firstName} {a.patient?.lastName}</p>
              <p className="text-xs text-muted-foreground">
                {a.doctor?.user ? `Dr. ${a.doctor.user.firstName} ${a.doctor.user.lastName}` : ''}
                {a.department?.name ? ` · ${a.department.name}` : ''}
              </p>
            </div>
            <div className="text-left sm:text-right">
              <p className="text-xs font-bold uppercase tracking-wide text-muted-foreground">{a.status}</p>
              <p className="text-sm font-semibold">{formatDateShort(a.scheduledAt)} · {formatTime(a.scheduledAt)}</p>
            </div>
          </div>
          {a.status === 'IN_PROGRESS' ? <p className="text-xs font-medium text-warning-600">In progress</p> : null}
        </div>
      ))}
    </div>
  );
}

export function getDashboard(user: AuthUser | null): React.ReactElement | null {
  if (!user) return null;
  switch (user.role) {
    case 'SUPER_ADMIN': return <SuperAdminDashboard />;
    case 'HOSPITAL_ADMIN': return <HospitalAdminDashboard user={user} />;
    case 'DOCTOR': return <DoctorDashboard user={user} />;
    case 'NURSE': return <NurseDashboard user={user} />;
    case 'RECEPTIONIST': return <ReceptionistDashboard user={user} />;
    case 'LAB_TECHNICIAN': return <LabTechDashboard user={user} />;
    case 'PHARMACIST': return <PharmacistDashboard user={user} />;
    case 'ACCOUNTANT': return <AccountantDashboard user={user} />;
    default: return <PatientDashboard user={user} />;
  }
}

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

function PatientDashboard({ user }: { user: AuthUser }) {
  const { data: overview, isError, refetch } = useQuery({ queryKey: ['ovw-pat', user.patientId], queryFn: () => api.get('/analytics/overview').then((r) => r.data) });
  const { data: invoices } = useQuery({ queryKey: ['inv-pat', user.patientId], queryFn: () => api.get('/billing/invoices', { params: { pageSize: 20 } }).then((r) => r.data) });
  const { data: labOrders } = useQuery({ queryKey: ['lab-pat', user.patientId], queryFn: () => api.get('/laboratory/orders', { params: { pageSize: 5 } }).then((r) => r.data) });
  const { data: prescriptions } = useQuery({ queryKey: ['rx-pat', user.patientId], queryFn: () => api.get('/prescriptions', { params: { pageSize: 5 } }).then((r) => r.data) });
  const { data: payments } = useQuery({ queryKey: ['pay-pat', user.patientId], queryFn: () => api.get('/payments', { params: { pageSize: 5 } }).then((r) => r.data) });
  if (!overview) return isError ? <DashboardError onRetry={refetch} /> : <ChartSkeleton />;
  const outstanding = invoices?.data?.reduce((a: number, i: any) => a + Number(i.balanceDue) || 0, 0) ?? overview.stats?.outstandingBalance ?? 0;
  return (
    <>
      <div className="mb-8 grid grid-cols-2 gap-4 md:grid-cols-4">
        <StatCard title="Upcoming Appointments" value={overview.stats?.upcomingAppointments ?? 0} />
        <StatCard title="Outstanding Invoices" value={formatMoney(outstanding)} variant="warning" />
        <StatCard title="Active Prescriptions" value={overview.stats?.activePrescriptions ?? 0} variant="info" />
        <StatCard title="Pending Lab Reports" value={overview.stats?.pendingLabReports ?? 0} variant="warning" />
      </div>
      <div className="mb-6">
        <p className="mb-3 text-sm font-semibold text-primary-900">Upcoming appointments</p>
        <TableRows appointments={overview.upcoming ?? []} />
      </div>

      <div className="mb-6 grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card className="px-5 py-5">
          <p className="mb-3 text-sm font-semibold text-primary-900">Laboratory reports</p>
          <MiniList
            items={(labOrders?.data ?? []).slice(0, 5).map((o: any) => ({
              id: o.id,
              title: o.orderCode,
              subtitle: o.status,
              meta: formatDateShort(o.orderedAt),
            }))}
            empty="No lab reports"
          />
        </Card>
        <Card className="px-5 py-5">
          <p className="mb-3 text-sm font-semibold text-primary-900">Prescriptions</p>
          <MiniList
            items={(prescriptions?.data ?? []).slice(0, 5).map((rx: any) => ({
              id: rx.id,
              title: rx.prescriptionCode,
              subtitle: rx.doctor?.user ? `Dr. ${rx.doctor.user.firstName} ${rx.doctor.user.lastName}` : rx.status,
              meta: formatDateShort(rx.issuedAt),
            }))}
            empty="No prescriptions"
          />
        </Card>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card className="px-5 py-5">
          <p className="mb-3 text-sm font-semibold text-primary-900">Invoices</p>
          <MiniList
            items={(invoices?.data ?? []).slice(0, 5).map((i: any) => ({
              id: i.id,
              title: i.invoiceNumber,
              subtitle: i.status,
              meta: formatMoney(i.balanceDue),
            }))}
            empty="No invoices"
          />
        </Card>
        <Card className="px-5 py-5">
          <p className="mb-3 text-sm font-semibold text-primary-900">Payment history</p>
          <MiniList
            items={(payments?.data ?? []).slice(0, 5).map((p: any) => ({
              id: p.id,
              title: p.receiptNumber,
              subtitle: `${p.method} · ${p.status}`,
              meta: formatMoney(p.amount),
            }))}
            empty="No payments"
          />
        </Card>
      </div>

      <div className="mt-6">
        <p className="mb-3 text-sm font-semibold text-primary-900">Medical history</p>
        {overview.recentRecords?.length ? (
          <ul className="space-y-2">
            {overview.recentRecords.slice(0, 5).map((r: any) => (
              <li key={r.id} className="flex items-center justify-between rounded-xl border border-border bg-card px-4 py-2.5 text-sm">
                <span>
                  <span className="font-medium">{r.recordCode}</span>
                  {r.diagnosis ? <span className="text-muted-foreground"> — {r.diagnosis.slice(0, 60)}</span> : null}
                </span>
                <span className="text-xs text-muted-foreground">{formatDateShort(r.createdAt)}</span>
              </li>
            ))}
          </ul>
        ) : (
          <EmptyState title="No recent medical records" />
        )}
      </div>
    </>
  );
}
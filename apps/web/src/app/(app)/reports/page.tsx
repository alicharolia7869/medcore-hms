'use client';

import { useState } from 'react';
import { toast } from 'sonner';
import { Button, PageTitle, PageDescription, Card } from '@/components/ui/ui';
import { ModuleTable } from '@/components/app/module-table';
import { downloadFile, extractApiError, useAnalytics } from '@/lib/api';
import { formatMoney } from '@/lib/utils';
import { useAuthStore } from '@/lib/store';
import { LineChart, XAxis, YAxis, Line, Tooltip, CartesianGrid, ResponsiveContainer } from 'recharts';

const FINANCIAL_ROLES = ['SUPER_ADMIN', 'HOSPITAL_ADMIN', 'ACCOUNTANT'];
const PATIENT_ROLES = ['SUPER_ADMIN', 'HOSPITAL_ADMIN', 'ACCOUNTANT', 'RECEPTIONIST', 'NURSE'];
const PHARMACY_ROLES = ['SUPER_ADMIN', 'HOSPITAL_ADMIN', 'PHARMACIST', 'ACCOUNTANT'];

export default function ReportsPage() {
  const { user } = useAuthStore();
  const role = user?.role ?? '';
  const canFinancial = FINANCIAL_ROLES.includes(role);
  const canPatients = PATIENT_ROLES.includes(role);
  const canPharmacy = PHARMACY_ROLES.includes(role);

  const availableTabs = [
    ...(canFinancial ? ['revenue'] : []),
    'appointments',
    ...(canPatients ? ['patients'] : []),
    ...(canFinancial ? ['doctors', 'departments'] : []),
    ...(canPharmacy ? ['pharmacy'] : []),
    ...(canFinancial ? ['payments'] : []),
  ];

  const [report, setReport] = useState(canFinancial ? 'revenue' : 'appointments');

  const { data: revenue } = useAnalytics('revenue', { months: 6 }, canFinancial && report === 'revenue');
  const { data: doctorStats } = useAnalytics('doctors', undefined, canFinancial && report === 'doctors');
  const { data: appointmentSeries } = useAnalytics('appointments', { days: 30 }, report === 'appointments');
  const { data: patientReport } = useAnalytics('patients', { months: 6 }, canPatients && report === 'patients');
  const { data: departmentStats } = useAnalytics('departments', undefined, canFinancial && report === 'departments');
  const { data: pharmacy } = useAnalytics('pharmacy', undefined, canPharmacy && report === 'pharmacy');
  const { data: paymentReport } = useAnalytics('payments', undefined, canFinancial && report === 'payments');

  const exportFile = async (name: string) => {
    try {
      await downloadFile(`/analytics/export?report=${encodeURIComponent(report)}`, name);
      toast.success('Report exported.');
    } catch (err: any) {
      toast.error(extractApiError(err, 'Unable to export report.'));
    }
  };

  return (
    <div>
      <header className="mb-6"><PageTitle>Reports</PageTitle><PageDescription>Financial and operational dashboards</PageDescription></header>
      <div className="mb-6 flex flex-wrap gap-3">
        {availableTabs.map((r) => (
          <Button
            key={r}
            variant={r === report ? 'secondary' : 'outline'}
            size="sm"
            onClick={() => setReport(r)}
          >
            {r[0].toUpperCase() + r.slice(1)}
          </Button>
        ))}
        <Button variant="outline" size="sm" onClick={() => exportFile(`${report}-${new Date().toISOString().slice(0, 10)}.csv`)}>Export CSV</Button>
      </div>

      {report === 'revenue' && (
        <Card className="p-6">
          <h2 className="mb-4 text-lg font-bold text-primary-900">Revenue by month</h2>
          <ResponsiveContainer width="100%" height={260}>
            <LineChart data={revenue?.data ?? []} margin={{ left: 8 }}>
              <CartesianGrid stroke="#E4E9F2" />
              <XAxis dataKey="month" axisLine={false} tick={{ fontSize: 12, fill: '#64748B' }} />
              <YAxis tickFormatter={(v) => formatMoney(Number(v))} axisLine={false} tick={{ fontSize: 10, fill: '#64748B' }} />
              <Tooltip />
              <Line type="monotone" dataKey="revenue" name="Revenue" stroke="#173B70" strokeWidth={2.5} dot={{ r: 3, fill: '#173B70' }} />
              <Line type="monotone" dataKey="invoiced" name="Invoiced" stroke="#2563EB" strokeWidth={2.5} dot={{ r: 3, fill: '#2563EB' }} />
            </LineChart>
          </ResponsiveContainer>
          <div className="mt-4 grid gap-2 sm:grid-cols-3">
            <StatTile label="Total revenue" value={formatMoney(revenue?.totalRevenue ?? 0)} />
            <StatTile label="Total invoiced" value={formatMoney(revenue?.totalInvoiced ?? 0)} />
          </div>
        </Card>
      )}

      {report === 'appointments' && (
        <ModuleTable
          columns={[
            { key: 'date', label: 'Date', width: '10' },
            { key: 'total', label: 'Total', width: '8', align: 'center' as const },
            { key: 'completed', label: 'Completed', width: '9', align: 'center' as const },
            { key: 'cancelled', label: 'Cancelled', width: '9', align: 'center' as const },
            { key: 'pending', label: 'Pending', width: '8', align: 'center' as const },
          ]}
          data={appointmentSeries?.data ?? []}
          rowKey={(r) => `${r.date}-${r.total}`}
          emptyTitle="No appointment data"
        />
      )}

      {report === 'patients' && (
        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-3">
            <StatTile label="Total Active Patients" value={String(patientReport?.total ?? 0)} />
            {(patientReport?.byGender ?? []).map((g: any) => (
              <StatTile key={g.gender} label={`Gender: ${g.gender}`} value={String(g.count)} />
            ))}
          </div>
          <ModuleTable
            columns={[
              { key: 'label', label: 'Month', width: '16' },
              { key: 'value', label: 'New Registrations', width: '12', align: 'right' as const },
            ]}
            data={patientReport?.data ?? []}
            rowKey={(r) => r.month}
            emptyTitle="No patient registration trend"
          />
        </div>
      )}

      {report === 'doctors' && (
        <ModuleTable
          columns={[
            { key: 'name', label: 'Doctor', width: '16' },
            { key: 'specialization', label: 'Specialization', width: '15' },
            { key: 'department', label: 'Department', width: '12' },
            { key: 'appointments', label: 'Appts', width: '7', align: 'center' as const },
            { key: 'completed', label: 'Completed', width: '8', align: 'center' as const },
            { key: 'revenue', label: 'Revenue', width: '10', align: 'right' as const, render: (r: any) => formatMoney(r.revenue ?? 0) },
          ]}
          data={doctorStats ?? []}
          rowKey={(r) => r.id}
          emptyTitle="No doctors"
        />
      )}

      {report === 'departments' && (
        <ModuleTable
          columns={[
            { key: 'name', label: 'Department', width: '16' },
            { key: 'code', label: 'Code', width: '8' },
            { key: 'doctors', label: 'Doctors', width: '8', align: 'center' as const },
            { key: 'appointments', label: 'Appts', width: '8', align: 'center' as const },
            { key: 'completed', label: 'Completed', width: '8', align: 'center' as const },
            { key: 'revenue', label: 'Revenue', width: '10', align: 'right' as const, render: (r: any) => formatMoney(r.revenue ?? 0) },
          ]}
          data={departmentStats ?? []}
          rowKey={(r) => r.id}
          emptyTitle="No department analytics"
        />
      )}

      {report === 'pharmacy' && (
        <ModuleTable
          columns={[
            { key: 'name', label: 'Medicine', width: '18' },
            { key: 'units', label: 'Units', width: '8', align: 'center' as const },
            { key: 'value', label: 'Retail Value', width: '12', align: 'right' as const, render: (r: any) => formatMoney(r.value ?? 0) },
          ]}
          data={pharmacy?.topDispensed ?? []}
          rowKey={(r) => r.id}
          emptyTitle="No pharmacy data"
        />
      )}

      {report === 'payments' && (
        <div className="space-y-4">
          <StatTile label="Total Collected (30 days)" value={formatMoney(paymentReport?.total ?? 0)} />
          <ModuleTable
            columns={[
              { key: 'method', label: 'Payment Method', width: '16' },
              { key: 'count', label: 'Transactions', width: '10', align: 'center' as const },
              { key: 'amount', label: 'Amount', width: '12', align: 'right' as const, render: (r: any) => formatMoney(r.amount ?? 0) },
            ]}
            data={paymentReport?.byMethod ?? []}
            rowKey={(r) => r.method}
            emptyTitle="No payment data"
          />
        </div>
      )}
    </div>
  );
}

function StatTile({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border border-border bg-white px-4 py-3">
      <p className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">{label}</p>
      <p className="text-lg font-bold text-primary-900">{value}</p>
    </div>
  );
}

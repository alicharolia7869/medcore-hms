'use client';

import { useState } from 'react';
import { PageTitle, PageDescription, Badge, Card, TableRoot, TableHead, TableHeaderCell, TableBody, TableRow, TableCell } from '@/components/ui/ui';
import { ModuleTable } from '@/components/app/module-table';
import { useAnalytics } from '@/lib/api';
import { formatMoney, formatDateShort, parseMoney } from '@/lib/utils';
import { LineChart, XAxis, YAxis, Line, Tooltip, CartesianGrid, ResponsiveContainer } from 'recharts';

export default function ReportsPage() {
  const [report, setReport] = useState('revenue');
  const { data: revenue } = useAnalytics('revenue', { months: 6 });
  const { data: doctorStats } = useAnalytics('doctors');
  const { data: appointmentSeries } = useAnalytics('appointments', { days: 30 });
  const { data: pharmacy } = useAnalytics('pharmacy');

  const exportFile = async (name: string) => {
    const res = await fetch(`${process.env.NEXT_PUBLIC_API_BASE || 'http://localhost:4000/api/v1'}/analytics/export?report=${report}`, { credentials: 'include' });
    const blob = await res.blob();
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    a.click();
  };

  const columns = [
    { key: 'month', label: 'Month', width: '10' },
    { key: 'revenue', label: 'Revenue', width: '12', align: 'right' as const },
    { key: 'invoiced', label: 'Invoiced', width: '12', align: 'right' as const },
    { key: 'collected', label: 'Collected', width: '12', align: 'right' as const },
    { key: 'outstanding', label: 'Outstanding', width: '12', align: 'right' as const },
  ];

  return (
    <div>
      <header className="mb-6"><PageTitle>Reports</PageTitle><PageDescription>Financial and operational dashboards</PageDescription></header>
      <div className="mb-6 flex flex-wrap gap-3">
        {['revenue', 'appointments', 'patients', 'doctors', 'departments', 'pharmacy', 'payments'].map((r) => (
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
              <XAxis dataKey="month" axisLine={false} tick={{ fontSize: 12, color: '#64748B' }} />
              <YAxis tickFormatter={(v) => formatMoney(Number(v))} axisLine={false} tick={{ fontSize: 10, color: '#64748B' }} />
              <Tooltip />
              <Line type="monotone" dataKey="revenue" name="Revenue" stroke="#173B70" strokeWidth={2.5} dot={<div className="h-2 w-2 rounded-full bg-primary-900" />} />
              <Line type="monotone" dataKey="invoiced" name="Invoiced" stroke="#2563EB" strokeWidth={2.5} dot={<div className="h-2 w-2 rounded-full bg-secondary" />} />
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

      {report === 'doctors' && (
        <ModuleTable
          columns={[
            { key: 'name', label: 'Doctor', width: '16' },
            { key: 'specialization', label: 'Specialization', width: '15' },
            { key: 'department', label: 'Department', width: '12' },
            { key: 'appointments', label: 'Appts', width: '7', align: 'center' as const },
            { key: 'completed', label: 'Completed', width: '8', align: 'center' as const },
            { key: 'revenue', label: 'Revenue', width: '10', align: 'right' as const },
          ]}
          data={doctorStats ?? []}
          rowKey={(r) => r.id}
          emptyTitle="No doctors"
        />
      )}

      {report === 'pharmacy' && (
        <ModuleTable
          columns={[
            { key: 'name', label: 'Medicine', width: '18' },
            { key: 'units', label: 'Units', width: '8', align: 'center' as const },
            { key: 'value', label: 'Retail Value', width: '12', align: 'right' as const },
          ]}
          data={pharmacy?.topDispensed ?? []}
          rowKey={(r) => r.id}
          emptyTitle="No pharmacy data"
        />
      )}
    </div>
  );
}

import { Button } from '@/components/ui/ui';

function StatTile({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border border-border bg-white px-4 py-3">
      <p className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">{label}</p>
      <p className="text-lg font-bold text-primary-900">{value}</p>
    </div>
  );
}

'use client';

import { useState } from 'react';
import { Button, Card, PageTitle, PageDescription, Pagination, SearchBox, Badge, TableRoot, TableHead, TableHeaderCell, TableBody, TableRow, TableCell, EmptyState } from '@/components/ui/ui';
import { ModuleTable } from '@/components/app/module-table';
import { useInvoices, useInvoiceSummary } from '@/lib/api';
import { formatMoney, parseMoney, formatDateShort, toNumber } from '@/lib/utils';

export default function BillingPage() {
  const [search, setSearch] = useState('');
  const [tab, setTab] = useState<'invoices' | 'summary'>('invoices');
  const { data: invoices } = useInvoices(search);
  const { data: summary } = useInvoiceSummary();

  const rows = (invoices?.data as any[] ?? []).map((inv: any) => ({
    id: inv.id,
    number: inv.invoiceNumber,
    patient: `${inv.patient?.firstName} ${inv.patient?.lastName}`,
    amount: formatMoney(inv.totalAmount),
    paid: formatMoney(inv.paidAmount),
    due: formatMoney(inv.balanceDue),
    status: <Badge variant={TONE[inv.status] ?? 'info'}>{inv.status}</Badge>,
    date: formatDateShort(inv.issuedAt),
  }));

  const columns = [
    { key: 'number', label: 'Invoice', width: '12' },
    { key: 'patient', label: 'Patient', width: '16' },
    { key: 'amount', label: 'Total', width: '10', align: 'right' as const },
    { key: 'paid', label: 'Paid', width: '10', align: 'right' as const },
    { key: 'due', label: 'Due', width: '10', align: 'right' as const },
    { key: 'status', label: 'Status', width: '9' },
    { key: 'date', label: 'Issued', width: '9' },
  ];

  return (
    <div>
      <header className="mb-6"><PageTitle>Billing</PageTitle><PageDescription>Invoices and financial summaries</PageDescription></header>

      {summary ? (
        <div className="mb-6 grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-5">
          <StatCard title="Today's Revenue" value={formatMoney(summary.todayRevenue)} />
          <StatCard title="Month Revenue" value={formatMoney(summary.monthRevenue)} />
          <StatCard title="Total Collected" value={formatMoney(summary.totalCollected)} variant="success" />
          <StatCard title="Outstanding" value={formatMoney(summary.outstanding)} variant="warning" />
          <StatCard title="Overdue (Active)" value={summary.overdueCount} />
        </div>
      ) : null}

      <ModuleTable
        columns={columns}
        data={rows}
        rowKey={(r) => r.id}
        onRowClick={(r) => (window.location.href = `/billing?invoice=${r.id}`)}
        toolbar={
          <div className="flex w-full flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <SearchBox value={search} onChange={(v) => setSearch(v)} placeholder="Search invoices…" />
            <div className="flex gap-2">
              <Button variant="outline" onClick={async () => {
                const res = await fetch(`${process.env.NEXT_PUBLIC_API_BASE || 'http://localhost:4000/api/v1'}/billing/invoices/export`, { credentials: 'include' });
                const blob = await res.blob();
                const a = document.createElement('a');
                a.href = URL.createObjectURL(blob);
                a.download = `invoices-${new Date().toISOString().slice(0, 10)}.csv`;
                a.click();
              }}>Export CSV</Button>
              <Button variant="outline">Create invoice</Button>
            </div>
          </div>
        }
        footer={<Pagination page={1} pageSize={50} total={invoices?.meta?.total ?? 0} onPageChange={() => {}} />}
        emptyTitle="No invoices"
      />
    </div>
  );
}

import { StatCard } from '@/components/ui/ui';

const TONE: Record<string, 'success' | 'warning' | 'info' | 'danger'> = {
  PENDING: 'warning',
  PAID: 'success',
  PARTIALLY_PAID: 'warning',
  CANCELLED: 'danger',
  REFUNDED: 'danger',
};

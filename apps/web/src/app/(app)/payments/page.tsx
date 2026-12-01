'use client';

import { Badge, PageTitle, PageDescription, TableRoot, TableHead, TableHeaderCell, TableBody, TableRow, TableCell, EmptyState, Pagination } from '@/components/ui/ui';
import { usePayments } from '@/lib/api';
import { formatMoney, parseMoney, toNumber, formatDateShort } from '@/lib/utils';

export default function PaymentsPage() {
  const { data } = usePayments();
  const rows = ((data?.data as any[]) ?? []).map((p: any) => ({
    id: p.id,
    receipt: p.receiptNumber,
    invoice: p.invoice?.invoiceNumber,
    patient: `${p.invoice?.patient?.firstName} ${p.invoice?.patient?.lastName}`,
    amount: formatMoney(p.amount),
    method: <Badge variant={TONE[p.method] ?? 'info'}>{p.method}</Badge>,
    status: <Badge variant={p.status === 'SUCCESS' ? 'success' : 'warning'}>{p.status}</Badge>,
    date: formatDateShort(p.paidAt ?? p.createdAt),
  }));

  return (
    <div>
      <header className="mb-6"><PageTitle>Payments</PageTitle><PageDescription>Payment receipts, statuses and refunds</PageDescription></header>
      <ModuleTableForPayments rows={rows} data={data?.data} meta={data?.meta} />
    </div>
  );
}

import { ModuleTable } from '@/components/app/module-table';

const columns = [
  { key: 'receipt', label: 'Receipt', width: '12' },
  { key: 'invoice', label: 'Invoice', width: '10' },
  { key: 'patient', label: 'Patient', width: '16' },
  { key: 'amount', label: 'Amount', width: '10', align: 'right' as const },
  { key: 'method', label: 'Method', width: '9' },
  { key: 'status', label: 'Status', width: '9' },
  { key: 'date', label: 'Date', width: '9' },
];

function ModuleTableForPayments({ rows, data, meta }: any) {
  return <ModuleTable columns={columns} data={rows} rowKey={(r) => r.id} onRowClick={(r) => (window.location.href = `/payments/${r.id}`)} footer={<Pagination page={meta?.page ?? 1} pageSize={meta?.pageSize ?? 50} total={meta?.total ?? 0} onPageChange={() => {}} />} emptyTitle="No payments" />;
}

const TONE: Record<string, 'success' | 'warning' | 'info' | 'danger'> = {
  SUCCESS: 'success',
  PENDING: 'warning',
  FAILED: 'danger',
  REFUNDED: 'danger',
};

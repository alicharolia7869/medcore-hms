'use client';

import { useState } from 'react';
import { PageTitle, PageDescription, Badge, EmptyState, Button, TableRoot, TableHead, TableHeaderCell, TableBody, TableRow, TableCell, Pagination, Dialog, DialogTrigger, DialogContent, DialogBody, DialogTitle, DialogFooter, DialogClose } from '@/components/ui/ui';
import { ModuleTable } from '@/components/app/module-table';
import { useLabOrders } from '@/lib/api';
import { formatDateShort, formatMoney, toNumber } from '@/lib/utils';

export default function LaboratoryPage() {
  const [tab, setTab] = useState<'orders' | 'tests'>('orders');
  const { data } = useLabOrders();
  const rows = (data?.data as any[] ?? []).map((o: any) => ({
    id: o.id,
    code: o.orderCode,
    patient: `${o.patient?.firstName} ${o.patient?.lastName}`,
    doctor: `Dr. ${o.doctor?.user?.firstName} ${o.doctor?.user?.lastName}`,
    priority: <Badge variant={o.priority === 'STAT' ? 'danger' : o.priority === 'URGENT' ? 'warning' : 'info'}>{o.priority}</Badge>,
    status: <Badge variant={LAB_TONE[o.status] ?? 'info'}>{o.status.replace(/_/g, ' ')}</Badge>,
    tests: o.results?.map((r: any) => r.labTest?.name).join(', '),
    collected: formatDateShort(o.sampleCollectedAt),
    price: formatMoney(toNumber(o.results?.reduce((s: number, r: any) => s + toNumber(r.labTest?.price), 0))),
    actions: (
      <div className="flex gap-2">
        {o.status === 'RESULT_READY' ? <Button size="sm" variant="outline">Approve</Button> : null}
        <Button size="sm" variant="outline">View</Button>
      </div>
    ),
  }));
  const columns = [
    { key: 'code', label: 'Order', width: '10' },
    { key: 'patient', label: 'Patient', width: '15' },
    { key: 'doctor', label: 'Doctor', width: '13' },
    { key: 'tests', label: 'Tests', width: '18' },
    { key: 'priority', label: 'Priority', width: '8' },
    { key: 'collected', label: 'Collected', width: '10', align: 'center' as const },
    { key: 'price', label: 'Amount', width: '10', align: 'right' as const },
    { key: 'status', label: 'Status', width: '12' },
    { key: 'actions', label: '', width: '10', align: 'right' as const },
  ];
  return (
    <div>
      <header className="mb-6"><PageTitle>Laboratory</PageTitle><PageDescription>Test catalogue, orders and reports</PageDescription></header>
      <ModuleTable columns={columns} data={rows} rowKey={(r) => r.id} onRowClick={(r) => (window.location.href = `/laboratory/orders/${r.id}`)} emptyTitle="No lab orders" footer={<Pagination page={1} pageSize={50} total={data?.meta?.total ?? 0} onPageChange={() => {}} />} />
    </div>
  );
}

const LAB_TONE: Record<string, 'info' | 'success' | 'warning' | 'danger'> = {
  ORDERED: 'warning',
  SAMPLE_COLLECTED: 'info',
  PROCESSING: 'info',
  RESULT_READY: 'info',
  APPROVED: 'success',
  CANCELLED: 'danger',
};

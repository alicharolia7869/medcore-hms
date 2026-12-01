'use client';

import { useState } from 'react';
import { Badge, PageTitle, PageDescription, TableRoot, TableHead, TableHeaderCell, TableBody, TableRow, TableCell, EmptyState, Pagination, Dialog, DialogTrigger, DialogContent, DialogBody, DialogTitle, DialogFooter, DialogClose, SearchBox, Button } from '@/components/ui/ui';
import { ModuleTable } from '@/components/app/module-table';
import { usePrescriptions } from '@/lib/api';
import { formatDateShort } from '@/lib/utils';

export default function PrescriptionsPage() {
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const { data } = usePrescriptions();
  const rows = (data?.data as any[] ?? []).map((p: any) => ({
    id: p.id,
    code: p.prescriptionCode,
    doctor: `Dr. ${p.doctor?.user?.firstName} ${p.doctor?.user?.lastName}`,
    patient: `${p.patient?.firstName} ${p.patient?.lastName}`,
    status: <Badge variant={p.status === 'DISPENSED' ? 'success' : p.status === 'ISSUED' || p.status === 'PARTIALLY_DISPENSED' ? 'info' : 'warning'}>{p.status}</Badge>,
    date: formatDateShort(p.issuedAt),
    items: p.items?.length,
    actions: <Actions id={p.id} status={p.status} />,
  }));
  const columns = [
    { key: 'code', label: 'Code', width: '10' },
    { key: 'doctor', label: 'Doctor', width: '13' },
    { key: 'patient', label: 'Patient', width: '15' },
    { key: 'items', label: 'Items', width: '7', align: 'center' as const },
    { key: 'date', label: 'Issued', width: '10' },
    { key: 'status', label: 'Status', width: '10' },
    { key: 'actions', label: '', width: '10', align: 'right' as const },
  ];
  return (
    <div>
      <header className="mb-6"><PageTitle>Prescriptions</PageTitle><PageDescription>Doctor-issued medication orders</PageDescription></header>
      <ModuleTable
        columns={columns}
        data={rows}
        rowKey={(r) => r.id}
        toolbar={<SearchBox value={search} onChange={(v) => setSearch(v)} />}
        footer={<Pagination page={page} pageSize={50} total={data?.meta?.total ?? 0} onPageChange={setPage} />}
        emptyTitle="No prescriptions"
      />
    </div>
  );
}

function Actions({ id, status }: { id: string; status: string }) {
  return (
    <div className="flex gap-2">
      <Button size="sm" variant="outline" disabled={status === 'DRAFT' && false}>View</Button>
      <Button size="sm" variant="outline">Download PDF</Button>
    </div>
  );
}

'use client';

import { useState } from 'react';
import { Badge, PageTitle, PageDescription, SearchBox, TabsPills, EmptyState } from '@/components/ui/ui';
import { ModuleTable } from '@/components/app/module-table';
import { useMedicines, usePharmacyStats, usePharmacyBatches } from '@/lib/api';
import { formatMoney, toNumber, formatDateShort } from '@/lib/utils';

export default function PharmacyPage() {
  const [tab, setTab] = useState<'medicines' | 'batches' | 'stats'>('medicines');
  const { data: medicines } = useMedicines();
  const { data: stats } = usePharmacyStats();
  const { data: batches } = usePharmacyBatches();

  if (tab === 'stats') return <PharmaStats stats={stats} />;

  const medicineRows = (medicines?.data as any[] ?? []).map((m: any) => ({
    id: m.id,
    code: m.sku,
    name: m.name,
    generic: m.genericName,
    strength: m.strength,
    form: m.form,
    stock: m.totalStock,
    reorder: m.reorderLevel,
    mrp: formatMoney(m.mrp),
    status: (
      <Badge variant={m.totalStock <= m.reorderLevel ? 'warning' : m.totalStock <= 0 ? 'danger' : 'success'}>
        {m.totalStock <= 0 ? 'Out of stock' : m.totalStock <= m.reorderLevel ? 'Low stock' : 'OK'}
      </Badge>
    ),
  }));

  const batchRows = (batches?.data as any[] ?? []).map((b: any) => ({
    id: b.id,
    code: b.medicine?.name,
    batch: b.batchNumber,
    qty: b.quantity,
    expiry: formatDateShort(b.expiryDate),
    mrp: formatMoney(b.mrp),
  }));

  const medicineColumns = [
    { key: 'code', label: 'SKU', width: '8' },
    { key: 'name', label: 'Medicine', width: '16' },
    { key: 'generic', label: 'Generic', width: '14' },
    { key: 'strength', label: 'Strength', width: '8' },
    { key: 'form', label: 'Form', width: '8' },
    { key: 'stock', label: 'Stock', width: '6', align: 'right' as const },
    { key: 'reorder', label: 'Reorder', width: '8', align: 'right' as const },
    { key: 'mrp', label: 'MRP', width: '10', align: 'right' as const },
    { key: 'status', label: 'Status', width: '9' },
  ];

  const batchColumns = [
    { key: 'code', label: 'Medicine', width: '16' },
    { key: 'batch', label: 'Batch #', width: '10' },
    { key: 'qty', label: 'Qty', width: '6', align: 'right' as const },
    { key: 'expiry', label: 'Expiry', width: '10' },
    { key: 'mrp', label: 'MRP', width: '10', align: 'right' as const },
  ];

  return (
    <div>
      <header className="mb-6"><PageTitle>Pharmacy</PageTitle><PageDescription>Medicine catalogue, stock and FIFO dispensing</PageDescription></header>
      <TabsPills
        items={[
          { label: 'Medicines', value: 'medicines' },
          { label: 'Batches', value: 'batches' },
          { label: 'Stats', value: 'stats' },
        ]}
        value={tab}
        onValueChange={(v) => setTab(v as typeof tab)}
      />
      {tab === 'medicines' && (
        <ModuleTable columns={medicineColumns} data={medicineRows} rowKey={(r) => r.id} toolbar={null} emptyTitle="No medicines in catalogue" />
      )}
      {tab === 'batches' && (
        <ModuleTable columns={batchColumns} data={batchRows} rowKey={(r) => r.id} toolbar={null} emptyTitle="No active batches" />
      )}
    </div>
  );
}

function PharmaStats({ stats }: { stats: any }) {
  return (
    <div className="grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-5">
      <div className="rounded-2xl border border-border bg-card p-4 shadow-soft"><p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Total Medicines</p><p className="mt-1 text-2xl font-bold text-primary-900">{stats?.totalMedicines ?? 0}</p></div>
      <div className="rounded-2xl border border-border bg-card p-4 shadow-soft"><p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Units in Stock</p><p className="mt-1 text-2xl font-bold text-primary-900">{stats?.totalStockUnits ?? 0}</p></div>
      <div className="rounded-2xl border border-border bg-card p-4 shadow-soft"><p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Inventory Value</p><p className="mt-1 text-2xl font-bold text-primary-900">{formatMoney(toNumber(stats?.inventoryValue ?? 0))}</p></div>
      <div className="rounded-2xl border border-border bg-card p-4 shadow-soft"><p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Low Stock</p><p className="mt-1 text-2xl font-bold text-danger-600">{stats?.lowStockCount ?? 0}</p></div>
      <div className="rounded-2xl border border-border bg-card p-4 shadow-soft"><p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Expiring</p><p className="mt-1 text-2xl font-bold text-warning-600">{stats?.expiringCount ?? 0}</p></div>
    </div>
  );
}

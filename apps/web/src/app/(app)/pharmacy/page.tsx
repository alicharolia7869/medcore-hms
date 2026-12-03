'use client';

import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { api, extractApiError, useAuthStore } from '@/lib/store';
import {
  Badge, PageTitle, PageDescription, SearchBox, TabsPills, Button,
  Dialog, DialogTrigger, DialogContent, DialogBody, DialogTitle, DialogClose,
} from '@/components/ui/ui';
import { ModuleTable } from '@/components/app/module-table';
import { useMedicines, usePharmacyStats, usePharmacyBatches } from '@/lib/api';
import { formatMoney, toNumber, formatDateShort } from '@/lib/utils';

const CAN_MANAGE = ['SUPER_ADMIN', 'HOSPITAL_ADMIN', 'PHARMACIST'];

export default function PharmacyPage() {
  const { user } = useAuthStore();
  const [tab, setTab] = useState<'medicines' | 'batches' | 'stats'>('medicines');
  const [search, setSearch] = useState('');
  const { data: medicines } = useMedicines(search);
  const { data: stats } = usePharmacyStats();
  const { data: batches } = usePharmacyBatches(search, tab === 'batches');

  const canManage = user ? CAN_MANAGE.includes(user.role) : false;

  const medicineRows = (medicines?.data as any[] ?? []).map((m: any) => ({
    id: m.id,
    code: m.sku,
    name: m.name,
    generic: m.genericName ?? '-',
    strength: m.strength ?? '-',
    form: m.form ?? '-',
    stock: m.totalStock,
    reorder: m.reorderLevel,
    mrp: formatMoney(m.mrp),
    status: (
      <Badge variant={m.totalStock <= 0 ? 'danger' : m.totalStock <= m.reorderLevel ? 'warning' : 'success'}>
        {m.totalStock <= 0 ? 'Out of stock' : m.totalStock <= m.reorderLevel ? 'Low stock' : 'OK'}
      </Badge>
    ),
  }));

  const batchRows = (batches?.data as any[] ?? []).map((b: any) => ({
    id: b.id,
    code: b.medicine?.name ?? '-',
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
      <header className="mb-6 flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <PageTitle>Pharmacy</PageTitle>
          <PageDescription>Medicine catalogue, stock and FIFO dispensing</PageDescription>
        </div>
        {canManage ? (
          <div className="flex flex-wrap gap-2">
            <AddMedicineDialog />
            <AddBatchDialog medicines={medicines?.data ?? []} />
          </div>
        ) : null}
      </header>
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
        <ModuleTable
          columns={medicineColumns}
          data={medicineRows}
          rowKey={(r) => r.id}
          toolbar={<SearchBox value={search} onChange={setSearch} placeholder="Search medicines by name or SKU…" />}
          emptyTitle="No medicines in catalogue"
        />
      )}
      {tab === 'batches' && (
        <ModuleTable
          columns={batchColumns}
          data={batchRows}
          rowKey={(r) => r.id}
          toolbar={<SearchBox value={search} onChange={setSearch} placeholder="Search batches…" />}
          emptyTitle="No active batches"
        />
      )}
      {tab === 'stats' && <PharmaStats stats={stats} />}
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

function AddMedicineDialog() {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ name: '', genericName: '', strength: '', form: 'Tablet', unit: 'tablet', reorderLevel: '20', unitCost: '5', mrp: '10' });
  const [submitting, setSubmitting] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await api.post('/pharmacy/medicines', {
        ...form,
        reorderLevel: Number(form.reorderLevel) || 20,
        unitCost: Number(form.unitCost) || 0,
        mrp: Number(form.mrp) || 0,
      });
      toast.success('Medicine added to catalogue.');
      qc.invalidateQueries({ queryKey: ['pharmacy-medicines'] });
      qc.invalidateQueries({ queryKey: ['pharmacy'] });
      setOpen(false);
    } catch (err: any) {
      toast.error(extractApiError(err, 'Unable to add medicine.'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild><Button variant="secondary">Add Medicine</Button></DialogTrigger>
      <DialogContent>
        <DialogBody>
          <DialogTitle>Add medicine</DialogTitle>
          <form className="grid gap-3 sm:grid-cols-2" onSubmit={submit}>
            <label className="grid gap-1 sm:col-span-2"><span className="text-xs font-semibold uppercase text-muted-foreground">Name</span><input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className="rounded-xl border border-border px-3 py-2 text-sm" /></label>
            <label className="grid gap-1"><span className="text-xs font-semibold uppercase text-muted-foreground">Generic Name</span><input value={form.genericName} onChange={(e) => setForm({ ...form, genericName: e.target.value })} className="rounded-xl border border-border px-3 py-2 text-sm" /></label>
            <label className="grid gap-1"><span className="text-xs font-semibold uppercase text-muted-foreground">Strength</span><input value={form.strength} onChange={(e) => setForm({ ...form, strength: e.target.value })} placeholder="500mg" className="rounded-xl border border-border px-3 py-2 text-sm" /></label>
            <label className="grid gap-1"><span className="text-xs font-semibold uppercase text-muted-foreground">Form</span><input value={form.form} onChange={(e) => setForm({ ...form, form: e.target.value })} className="rounded-xl border border-border px-3 py-2 text-sm" /></label>
            <label className="grid gap-1"><span className="text-xs font-semibold uppercase text-muted-foreground">Reorder Level</span><input type="number" min={0} value={form.reorderLevel} onChange={(e) => setForm({ ...form, reorderLevel: e.target.value })} className="rounded-xl border border-border px-3 py-2 text-sm" /></label>
            <label className="grid gap-1"><span className="text-xs font-semibold uppercase text-muted-foreground">Unit Cost</span><input type="number" min={0} step="0.01" value={form.unitCost} onChange={(e) => setForm({ ...form, unitCost: e.target.value })} className="rounded-xl border border-border px-3 py-2 text-sm" /></label>
            <label className="grid gap-1"><span className="text-xs font-semibold uppercase text-muted-foreground">MRP</span><input type="number" min={0} step="0.01" value={form.mrp} onChange={(e) => setForm({ ...form, mrp: e.target.value })} className="rounded-xl border border-border px-3 py-2 text-sm" /></label>
            <div className="flex justify-end gap-2 sm:col-span-2">
              <DialogClose asChild><Button variant="outline">Cancel</Button></DialogClose>
              <Button type="submit" loading={submitting}>Save medicine</Button>
            </div>
          </form>
        </DialogBody>
      </DialogContent>
    </Dialog>
  );
}

function AddBatchDialog({ medicines }: { medicines: any[] }) {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [medicineId, setMedicineId] = useState('');
  const [batchNumber, setBatchNumber] = useState('');
  const [quantity, setQuantity] = useState('50');
  const [expiryDate, setExpiryDate] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await api.post('/pharmacy/batches', {
        medicineId,
        batchNumber: batchNumber.trim(),
        quantity: Number(quantity) || 1,
        expiryDate,
      });
      toast.success('Batch added.');
      qc.invalidateQueries({ queryKey: ['pharmacy-batches'] });
      qc.invalidateQueries({ queryKey: ['pharmacy-medicines'] });
      qc.invalidateQueries({ queryKey: ['pharmacy'] });
      setOpen(false);
    } catch (err: any) {
      toast.error(extractApiError(err, 'Unable to add batch.'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild><Button variant="outline">Add Batch</Button></DialogTrigger>
      <DialogContent>
        <DialogBody>
          <DialogTitle>Receive stock batch</DialogTitle>
          <form className="grid gap-3" onSubmit={submit}>
            <label className="grid gap-1">
              <span className="text-xs font-semibold uppercase text-muted-foreground">Medicine</span>
              <select required value={medicineId} onChange={(e) => setMedicineId(e.target.value)} className="rounded-xl border border-border bg-white px-3 py-2 text-sm">
                <option value="">Select medicine</option>
                {medicines.map((m: any) => <option key={m.id} value={m.id}>{m.name}</option>)}
              </select>
            </label>
            <label className="grid gap-1"><span className="text-xs font-semibold uppercase text-muted-foreground">Batch Number</span><input required value={batchNumber} onChange={(e) => setBatchNumber(e.target.value)} className="rounded-xl border border-border px-3 py-2 text-sm" /></label>
            <label className="grid gap-1"><span className="text-xs font-semibold uppercase text-muted-foreground">Quantity</span><input required type="number" min={1} value={quantity} onChange={(e) => setQuantity(e.target.value)} className="rounded-xl border border-border px-3 py-2 text-sm" /></label>
            <label className="grid gap-1"><span className="text-xs font-semibold uppercase text-muted-foreground">Expiry Date</span><input required type="date" value={expiryDate} onChange={(e) => setExpiryDate(e.target.value)} className="rounded-xl border border-border px-3 py-2 text-sm" /></label>
            <div className="flex justify-end gap-2">
              <DialogClose asChild><Button variant="outline">Cancel</Button></DialogClose>
              <Button type="submit" loading={submitting}>Save batch</Button>
            </div>
          </form>
        </DialogBody>
      </DialogContent>
    </Dialog>
  );
}

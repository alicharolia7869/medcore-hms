'use client';

import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { api, extractApiError, useAuthStore } from '@/lib/store';
import {
  Button, PageTitle, PageDescription, Pagination, SearchBox, Badge, StatCard,
  Dialog, DialogTrigger, DialogContent, DialogBody, DialogTitle, DialogFooter, DialogClose,
} from '@/components/ui/ui';
import { ModuleTable } from '@/components/app/module-table';
import { downloadFile, useInvoices, useInvoiceSummary, usePatientOptions } from '@/lib/api';
import { formatMoney, formatDateShort, toNumber } from '@/lib/utils';

const TONE: Record<string, 'success' | 'warning' | 'info' | 'danger'> = {
  PENDING: 'warning',
  PAID: 'success',
  PARTIALLY_PAID: 'warning',
  CANCELLED: 'danger',
  REFUNDED: 'danger',
  DRAFT: 'info',
};

const CAN_CREATE = ['SUPER_ADMIN', 'HOSPITAL_ADMIN', 'ACCOUNTANT', 'RECEPTIONIST'];
const CAN_EXPORT = ['SUPER_ADMIN', 'HOSPITAL_ADMIN', 'ACCOUNTANT', 'RECEPTIONIST'];

export default function BillingPage() {
  const { user } = useAuthStore();
  const qc = useQueryClient();
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<any | null>(null);
  const canSeeSummary = user ? ['SUPER_ADMIN', 'HOSPITAL_ADMIN', 'ACCOUNTANT', 'RECEPTIONIST'].includes(user.role) : false;
  const canCreate = user ? CAN_CREATE.includes(user.role) : false;
  const canExport = user ? CAN_EXPORT.includes(user.role) : false;

  const { data: invoices } = useInvoices(search, page);
  const { data: summary } = useInvoiceSummary(undefined, canSeeSummary);

  const exportCsv = async () => {
    try {
      await downloadFile('/billing/invoices/export', `invoices-${new Date().toISOString().slice(0, 10)}.csv`);
      toast.success('Invoices CSV exported.');
    } catch (err: any) {
      toast.error(extractApiError(err, 'Unable to export invoices.'));
    }
  };

  const rows = (invoices?.data as any[] ?? []).map((inv: any) => ({
    raw: inv,
    id: inv.id,
    number: inv.invoiceNumber,
    patient: inv.patient ? `${inv.patient.firstName} ${inv.patient.lastName}` : '-',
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
          <StatCard title="Today's Revenue" value={formatMoney(summary.todayRevenue ?? 0)} />
          <StatCard title="Month Revenue" value={formatMoney(summary.monthRevenue ?? 0)} />
          <StatCard title="Total Collected" value={formatMoney(summary.totalCollected ?? 0)} variant="success" />
          <StatCard title="Outstanding" value={formatMoney(summary.outstanding ?? 0)} variant="warning" />
          <StatCard title="Overdue (Active)" value={summary.overdueCount ?? 0} />
        </div>
      ) : null}

      <ModuleTable
        columns={columns}
        data={rows}
        rowKey={(r) => r.id}
        onRowClick={(r) => setSelected(r.raw)}
        toolbar={
          <div className="flex w-full flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <SearchBox value={search} onChange={(v) => { setSearch(v); setPage(1); }} placeholder="Search invoices…" />
            <div className="flex flex-wrap gap-2">
              {canExport ? <Button variant="outline" onClick={exportCsv}>Export CSV</Button> : null}
              {canCreate ? <CreateInvoiceDialog /> : null}
            </div>
          </div>
        }
        footer={<Pagination page={page} pageSize={25} total={invoices?.meta?.total ?? 0} onPageChange={setPage} />}
        emptyTitle="No invoices"
      />

      <Dialog open={Boolean(selected)} onOpenChange={(o) => { if (!o) setSelected(null); }}>
        <DialogContent>
          {selected ? (
            <InvoiceDetailModal
              invoice={selected}
              canRecordPayment={canCreate}
              canCancel={Boolean(user && ['SUPER_ADMIN', 'HOSPITAL_ADMIN', 'ACCOUNTANT'].includes(user.role))}
              onRefresh={() => {
                qc.invalidateQueries({ queryKey: ['invoices'] });
                qc.invalidateQueries({ queryKey: ['invoice-summary'] });
                qc.invalidateQueries({ queryKey: ['payments'] });
                setSelected(null);
              }}
              onClose={() => setSelected(null)}
            />
          ) : null}
        </DialogContent>
      </Dialog>
    </div>
  );
}

function InvoiceDetailModal({
  invoice,
  canRecordPayment,
  canCancel,
  onRefresh,
  onClose,
}: {
  invoice: any;
  canRecordPayment: boolean;
  canCancel: boolean;
  onRefresh: () => void;
  onClose: () => void;
}) {
  const [amount, setAmount] = useState(String(toNumber(invoice.balanceDue) || ''));
  const [method, setMethod] = useState<'CASH' | 'CARD' | 'UPI' | 'INSURANCE' | 'BANK_TRANSFER'>('CASH');
  const [submitting, setSubmitting] = useState(false);

  const recordPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await api.post('/payments', {
        invoiceId: invoice.id,
        amount: Number(amount),
        method,
      });
      toast.success('Payment recorded.');
      onRefresh();
    } catch (err: any) {
      toast.error(extractApiError(err, 'Unable to record payment.'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <DialogBody>
      <DialogTitle>Invoice {invoice.invoiceNumber}</DialogTitle>
      <div className="grid gap-2 text-sm sm:grid-cols-2">
        <div><p className="text-xs uppercase text-muted-foreground">Patient</p><p className="font-medium">{invoice.patient?.firstName} {invoice.patient?.lastName}</p></div>
        <div><p className="text-xs uppercase text-muted-foreground">Status</p><p className="font-medium">{invoice.status}</p></div>
        <div><p className="text-xs uppercase text-muted-foreground">Total</p><p className="font-medium">{formatMoney(invoice.totalAmount)}</p></div>
        <div><p className="text-xs uppercase text-muted-foreground">Balance Due</p><p className="font-bold text-warning-600">{formatMoney(invoice.balanceDue)}</p></div>
      </div>

      {canRecordPayment && toNumber(invoice.balanceDue) > 0 && !['CANCELLED', 'REFUNDED'].includes(invoice.status) ? (
        <form onSubmit={recordPayment} className="space-y-3 rounded-xl border border-border bg-muted/30 p-4">
          <p className="text-xs font-semibold uppercase text-muted-foreground">Record Payment</p>
          <div className="grid gap-3 sm:grid-cols-2">
            <input
              type="number"
              step="0.01"
              min="0.01"
              max={toNumber(invoice.balanceDue)}
              required
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              className="rounded-xl border border-border bg-white px-3 py-2 text-sm"
            />
            <select value={method} onChange={(e) => setMethod(e.target.value as any)} className="rounded-xl border border-border bg-white px-3 py-2 text-sm">
              {['CASH', 'CARD', 'UPI', 'INSURANCE', 'BANK_TRANSFER'].map((m) => (
                <option key={m} value={m}>{m}</option>
              ))}
            </select>
          </div>
          <Button type="submit" variant="success" loading={submitting}>Record Payment</Button>
        </form>
      ) : null}

      <DialogFooter>
        {canCancel && ['DRAFT', 'PENDING'].includes(invoice.status) && toNumber(invoice.paidAmount) === 0 ? (
          <Button
            variant="destructive"
            onClick={async () => {
              try {
                await api.post(`/billing/invoices/${invoice.id}/cancel`);
                toast.success('Invoice cancelled.');
                onRefresh();
              } catch (err: any) {
                toast.error(extractApiError(err));
              }
            }}
          >
            Cancel Invoice
          </Button>
        ) : null}
        <Button
          variant="outline"
          onClick={async () => {
            try {
              await downloadFile(`/billing/invoices/${invoice.id}/pdf`, `${invoice.invoiceNumber}.pdf`, true);
            } catch (err: any) {
              toast.error(extractApiError(err));
            }
          }}
        >
          Download PDF
        </Button>
        <Button variant="outline" onClick={onClose}>Close</Button>
      </DialogFooter>
    </DialogBody>
  );
}

function CreateInvoiceDialog() {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const { data: patients } = usePatientOptions();
  const [patientId, setPatientId] = useState('');
  const [description, setDescription] = useState('Consultation fee');
  const [category, setCategory] = useState<'CONSULTATION' | 'LABORATORY' | 'PHARMACY' | 'ROOM' | 'PROCEDURE' | 'OTHER'>('CONSULTATION');
  const [quantity, setQuantity] = useState('1');
  const [unitPrice, setUnitPrice] = useState('500');
  const [submitting, setSubmitting] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await api.post('/billing/invoices', {
        patientId,
        items: [{ description: description.trim(), category, quantity: Number(quantity) || 1, unitPrice: Number(unitPrice) || 0 }],
      });
      toast.success('Invoice created.');
      qc.invalidateQueries({ queryKey: ['invoices'] });
      qc.invalidateQueries({ queryKey: ['invoice-summary'] });
      setOpen(false);
    } catch (err: any) {
      toast.error(extractApiError(err, 'Unable to create invoice.'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild><Button variant="secondary">Create invoice</Button></DialogTrigger>
      <DialogContent>
        <DialogBody>
          <DialogTitle>Create invoice</DialogTitle>
          <form className="grid gap-3 sm:grid-cols-2" onSubmit={submit}>
            <label className="grid gap-1 sm:col-span-2">
              <span className="text-xs font-semibold uppercase text-muted-foreground">Patient</span>
              <select required value={patientId} onChange={(e) => setPatientId(e.target.value)} className="rounded-xl border border-border bg-white px-3 py-2 text-sm">
                <option value="">Select patient</option>
                {(patients?.data ?? patients ?? []).slice(0, 100).map((p: any) => <option key={p.id} value={p.id}>{p.firstName} {p.lastName}</option>)}
              </select>
            </label>
            <label className="grid gap-1 sm:col-span-2">
              <span className="text-xs font-semibold uppercase text-muted-foreground">Line item description</span>
              <input required value={description} onChange={(e) => setDescription(e.target.value)} className="rounded-xl border border-border px-3 py-2 text-sm" />
            </label>
            <label className="grid gap-1">
              <span className="text-xs font-semibold uppercase text-muted-foreground">Category</span>
              <select value={category} onChange={(e) => setCategory(e.target.value as any)} className="rounded-xl border border-border bg-white px-3 py-2 text-sm">
                {['CONSULTATION', 'LABORATORY', 'PHARMACY', 'ROOM', 'PROCEDURE', 'OTHER'].map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </label>
            <label className="grid gap-1">
              <span className="text-xs font-semibold uppercase text-muted-foreground">Quantity</span>
              <input type="number" min={1} value={quantity} onChange={(e) => setQuantity(e.target.value)} className="rounded-xl border border-border px-3 py-2 text-sm" />
            </label>
            <label className="grid gap-1 sm:col-span-2">
              <span className="text-xs font-semibold uppercase text-muted-foreground">Unit Price</span>
              <input type="number" min={0} step="0.01" value={unitPrice} onChange={(e) => setUnitPrice(e.target.value)} className="rounded-xl border border-border px-3 py-2 text-sm" />
            </label>
            <div className="flex justify-end gap-2 sm:col-span-2">
              <DialogClose asChild><Button variant="outline">Cancel</Button></DialogClose>
              <Button type="submit" loading={submitting}>Create invoice</Button>
            </div>
          </form>
        </DialogBody>
      </DialogContent>
    </Dialog>
  );
}

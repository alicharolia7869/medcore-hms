'use client';

import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { api, extractApiError, useAuthStore } from '@/lib/store';
import {
  Badge, Button, PageTitle, PageDescription, Pagination, SearchBox,
  Dialog, DialogContent, DialogBody, DialogTitle, DialogFooter,
} from '@/components/ui/ui';
import { ModuleTable } from '@/components/app/module-table';
import { downloadFile, usePayments } from '@/lib/api';
import { formatMoney, formatDateShort, toNumber } from '@/lib/utils';

const TONE: Record<string, 'success' | 'warning' | 'info' | 'danger'> = {
  SUCCESS: 'success',
  PENDING: 'warning',
  FAILED: 'danger',
  REFUNDED: 'danger',
};

const COLUMNS = [
  { key: 'receipt', label: 'Receipt', width: '12' },
  { key: 'invoice', label: 'Invoice', width: '10' },
  { key: 'patient', label: 'Patient', width: '16' },
  { key: 'amount', label: 'Amount', width: '10', align: 'right' as const },
  { key: 'method', label: 'Method', width: '9' },
  { key: 'status', label: 'Status', width: '9' },
  { key: 'date', label: 'Date', width: '9' },
  { key: 'actions', label: '', width: '10', align: 'right' as const },
];

export default function PaymentsPage() {
  const { user } = useAuthStore();
  const qc = useQueryClient();
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<any | null>(null);
  const [refundReason, setRefundReason] = useState('');
  const [refunding, setRefunding] = useState(false);

  const { data } = usePayments(search, page);
  const canRefund = user ? ['SUPER_ADMIN', 'HOSPITAL_ADMIN', 'ACCOUNTANT'].includes(user.role) : false;

  const openPdf = async (p: any) => {
    try {
      await downloadFile(`/payments/${p.id}/pdf`, `${p.receiptNumber || p.id}.pdf`, true);
    } catch (err: any) {
      toast.error(extractApiError(err, 'Unable to download receipt.'));
    }
  };

  const rows = ((data?.data as any[]) ?? []).map((p: any) => ({
    raw: p,
    id: p.id,
    receipt: p.receiptNumber,
    invoice: p.invoice?.invoiceNumber ?? '-',
    patient: p.invoice?.patient ? `${p.invoice.patient.firstName} ${p.invoice.patient.lastName}` : '-',
    amount: formatMoney(p.amount),
    method: <Badge variant="info">{p.method}</Badge>,
    status: <Badge variant={TONE[p.status] ?? 'info'}>{p.status}</Badge>,
    date: formatDateShort(p.paidAt ?? p.createdAt),
    actions: (
      <Button
        size="sm"
        variant="outline"
        onClick={(e) => {
          e.stopPropagation();
          void openPdf(p);
        }}
      >
        Receipt PDF
      </Button>
    ),
  }));

  const issueRefund = async () => {
    if (!selected || refundReason.trim().length < 3) {
      toast.error('Enter a refund reason (min 3 characters).');
      return;
    }
    setRefunding(true);
    try {
      await api.post(`/payments/${selected.id}/refund`, {
        amount: toNumber(selected.amount),
        reason: refundReason.trim(),
      });
      toast.success('Payment refunded.');
      qc.invalidateQueries({ queryKey: ['payments'] });
      qc.invalidateQueries({ queryKey: ['invoices'] });
      setSelected(null);
      setRefundReason('');
    } catch (err: any) {
      toast.error(extractApiError(err, 'Unable to issue refund.'));
    } finally {
      setRefunding(false);
    }
  };

  return (
    <div>
      <header className="mb-6"><PageTitle>Payments</PageTitle><PageDescription>Payment receipts, statuses and refunds</PageDescription></header>
      <ModuleTable
        columns={COLUMNS}
        data={rows}
        rowKey={(r) => r.id}
        onRowClick={(r) => setSelected(r.raw)}
        toolbar={<SearchBox value={search} onChange={(v) => { setSearch(v); setPage(1); }} placeholder="Search by receipt, invoice or patient…" />}
        footer={<Pagination page={page} pageSize={25} total={data?.meta?.total ?? 0} onPageChange={setPage} />}
        emptyTitle="No payments"
      />
      <Dialog open={Boolean(selected)} onOpenChange={(o) => { if (!o) { setSelected(null); setRefundReason(''); } }}>
        <DialogContent>
          {selected ? (
            <DialogBody>
              <DialogTitle>Payment {selected.receiptNumber}</DialogTitle>
              <div className="grid gap-3 text-sm sm:grid-cols-2">
                <div><p className="text-xs uppercase text-muted-foreground">Invoice</p><p className="font-medium">{selected.invoice?.invoiceNumber ?? '-'}</p></div>
                <div><p className="text-xs uppercase text-muted-foreground">Patient</p><p className="font-medium">{selected.invoice?.patient ? `${selected.invoice.patient.firstName} ${selected.invoice.patient.lastName}` : '-'}</p></div>
                <div><p className="text-xs uppercase text-muted-foreground">Amount</p><p className="font-medium">{formatMoney(selected.amount)}</p></div>
                <div><p className="text-xs uppercase text-muted-foreground">Method / Status</p><p className="font-medium">{selected.method} · {selected.status}</p></div>
              </div>
              {canRefund && selected.status === 'SUCCESS' ? (
                <div className="space-y-2 rounded-xl border border-border bg-muted/30 p-3">
                  <label className="block text-xs font-semibold uppercase text-muted-foreground">Refund Reason</label>
                  <input
                    value={refundReason}
                    onChange={(e) => setRefundReason(e.target.value)}
                    placeholder="Reason for refund"
                    className="w-full rounded-lg border border-border bg-white px-3 py-2 text-sm"
                  />
                  <Button variant="destructive" size="sm" loading={refunding} onClick={issueRefund}>Issue Full Refund</Button>
                </div>
              ) : null}
              <DialogFooter>
                <Button variant="outline" onClick={() => void openPdf(selected)}>Receipt PDF</Button>
                <Button variant="outline" onClick={() => setSelected(null)}>Close</Button>
              </DialogFooter>
            </DialogBody>
          ) : null}
        </DialogContent>
      </Dialog>
    </div>
  );
}

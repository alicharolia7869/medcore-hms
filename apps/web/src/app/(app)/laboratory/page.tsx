'use client';

import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { api, extractApiError, useAuthStore } from '@/lib/store';
import {
  PageTitle, PageDescription, Badge, Button, Pagination, TabsPills, SearchBox,
  Dialog, DialogTrigger, DialogContent, DialogBody, DialogTitle, DialogFooter, DialogClose,
} from '@/components/ui/ui';
import { ModuleTable } from '@/components/app/module-table';
import { downloadFile, useDoctors, useLabOrders, useLabTests, usePatientOptions } from '@/lib/api';
import { formatDateShort, formatMoney, toNumber } from '@/lib/utils';

const LAB_TONE: Record<string, 'info' | 'success' | 'warning' | 'danger'> = {
  ORDERED: 'warning',
  SAMPLE_COLLECTED: 'info',
  PROCESSING: 'info',
  RESULT_READY: 'info',
  APPROVED: 'success',
  CANCELLED: 'danger',
};

const CAN_CREATE_ORDER = ['SUPER_ADMIN', 'HOSPITAL_ADMIN', 'DOCTOR', 'RECEPTIONIST', 'LAB_TECHNICIAN'];
const CAN_CREATE_TEST = ['SUPER_ADMIN', 'HOSPITAL_ADMIN', 'LAB_TECHNICIAN'];
const CAN_APPROVE = ['SUPER_ADMIN', 'HOSPITAL_ADMIN', 'DOCTOR'];

export default function LaboratoryPage() {
  const { user } = useAuthStore();
  const qc = useQueryClient();
  const [tab, setTab] = useState<'orders' | 'tests'>('orders');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<any | null>(null);

  const { data } = useLabOrders(search, page, tab === 'orders');
  const { data: tests } = useLabTests(search, tab === 'tests' || Boolean(user && CAN_CREATE_ORDER.includes(user.role)));

  const approveOrder = async (id: string) => {
    try {
      await api.post(`/laboratory/orders/${id}/approve`);
      toast.success('Lab report approved.');
      qc.invalidateQueries({ queryKey: ['laboratory'] });
      setSelected(null);
    } catch (err: any) {
      toast.error(extractApiError(err, 'Unable to approve lab report.'));
    }
  };

  const rows = (data?.data as any[] ?? []).map((o: any) => ({
    raw: o,
    id: o.id,
    code: o.orderCode,
    patient: o.patient ? `${o.patient.firstName} ${o.patient.lastName}` : '-',
    doctor: o.doctor?.user ? `Dr. ${o.doctor.user.firstName} ${o.doctor.user.lastName}` : '-',
    priority: <Badge variant={o.priority === 'STAT' ? 'danger' : o.priority === 'URGENT' ? 'warning' : 'info'}>{o.priority}</Badge>,
    status: <Badge variant={LAB_TONE[o.status] ?? 'info'}>{o.status.replace(/_/g, ' ')}</Badge>,
    tests: o.results?.map((r: any) => r.labTest?.name).join(', ') || '-',
    collected: formatDateShort(o.sampleCollectedAt),
    price: formatMoney(toNumber(o.results?.reduce((s: number, r: any) => s + toNumber(r.labTest?.price), 0))),
    actions: (
      <div className="flex justify-end gap-2">
        {o.status === 'RESULT_READY' && user && CAN_APPROVE.includes(user.role) ? (
          <Button
            size="sm"
            variant="outline"
            onClick={(e) => {
              e.stopPropagation();
              void approveOrder(o.id);
            }}
          >
            Approve
          </Button>
        ) : null}
        <Button
          size="sm"
          variant="outline"
          onClick={(e) => {
            e.stopPropagation();
            setSelected(o);
          }}
        >
          View
        </Button>
      </div>
    ),
  }));

  const testRows = (tests?.data as any[] ?? []).map((t: any) => ({
    id: t.id,
    code: t.code,
    name: t.name,
    category: t.category ?? '-',
    sampleType: t.sampleType,
    range: t.referenceRange ?? '-',
    price: formatMoney(t.price ?? 0),
  }));

  return (
    <div>
      <header className="mb-6 flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <PageTitle>Laboratory</PageTitle>
          <PageDescription>Test catalogue, orders and reports</PageDescription>
        </div>
        <div className="flex flex-wrap gap-2">
          {tab === 'orders' && user && CAN_CREATE_ORDER.includes(user.role) ? (
            <CreateLabOrderDialog tests={tests?.data ?? []} />
          ) : null}
          {tab === 'tests' && user && CAN_CREATE_TEST.includes(user.role) ? <AddLabTestDialog /> : null}
        </div>
      </header>

      <TabsPills
        items={[
          { value: 'orders', label: 'Lab Orders' },
          ...(user?.role !== 'PATIENT' && user?.role !== 'RECEPTIONIST' ? [{ value: 'tests', label: 'Test Catalogue' }] : []),
        ]}
        value={tab}
        onValueChange={(v) => setTab(v as typeof tab)}
      />

      {tab === 'orders' ? (
        <ModuleTable
          columns={[
            { key: 'code', label: 'Order', width: '10' },
            { key: 'patient', label: 'Patient', width: '15' },
            { key: 'doctor', label: 'Doctor', width: '13' },
            { key: 'tests', label: 'Tests', width: '18' },
            { key: 'priority', label: 'Priority', width: '8' },
            { key: 'collected', label: 'Collected', width: '10', align: 'center' as const },
            { key: 'price', label: 'Amount', width: '10', align: 'right' as const },
            { key: 'status', label: 'Status', width: '12' },
            { key: 'actions', label: '', width: '12', align: 'right' as const },
          ]}
          data={rows}
          rowKey={(r) => r.id}
          onRowClick={(r) => setSelected(r.raw)}
          toolbar={<SearchBox value={search} onChange={(v) => { setSearch(v); setPage(1); }} placeholder="Search orders or patients…" />}
          emptyTitle="No lab orders"
          footer={<Pagination page={page} pageSize={25} total={data?.meta?.total ?? 0} onPageChange={setPage} />}
        />
      ) : (
        <ModuleTable
          columns={[
            { key: 'code', label: 'Code', width: '10' },
            { key: 'name', label: 'Test Name', width: '18' },
            { key: 'category', label: 'Category', width: '12' },
            { key: 'sampleType', label: 'Sample', width: '10' },
            { key: 'range', label: 'Reference Range', width: '14' },
            { key: 'price', label: 'Price', width: '10', align: 'right' as const },
          ]}
          data={testRows}
          rowKey={(r) => r.id}
          toolbar={<SearchBox value={search} onChange={setSearch} placeholder="Search lab tests…" />}
          emptyTitle="No lab tests"
        />
      )}

      <Dialog open={Boolean(selected)} onOpenChange={(o) => { if (!o) setSelected(null); }}>
        <DialogContent>
          {selected ? (
            <LabOrderModal
              order={selected}
              userRole={user?.role ?? ''}
              onApprove={() => void approveOrder(selected.id)}
              onRefresh={() => {
                qc.invalidateQueries({ queryKey: ['laboratory'] });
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

function LabOrderModal({
  order,
  userRole,
  onApprove,
  onRefresh,
  onClose,
}: {
  order: any;
  userRole: string;
  onApprove: () => void;
  onRefresh: () => void;
  onClose: () => void;
}) {
  const [values, setValues] = useState<Record<string, string>>(() =>
    Object.fromEntries((order.results ?? []).map((r: any) => [r.labTestId, r.resultValue ?? ''])),
  );
  const [saving, setSaving] = useState(false);

  const canCollect = ['SUPER_ADMIN', 'HOSPITAL_ADMIN', 'NURSE', 'LAB_TECHNICIAN'].includes(userRole);
  const canEnter = ['SUPER_ADMIN', 'HOSPITAL_ADMIN', 'LAB_TECHNICIAN', 'DOCTOR'].includes(userRole);
  const canApprove = CAN_APPROVE.includes(userRole);

  const saveResults = async () => {
    const entries = (order.results ?? [])
      .map((r: any) => ({
        id: r.id,
        labTestId: r.labTestId,
        resultValue: (values[r.labTestId] || '').trim(),
      }))
      .filter((e: any) => e.resultValue);
    if (!entries.length) {
      toast.error('Enter at least one result value.');
      return;
    }
    setSaving(true);
    try {
      await api.post(`/laboratory/orders/${order.id}/results`, { results: entries });
      toast.success('Lab results saved.');
      onRefresh();
    } catch (err: any) {
      toast.error(extractApiError(err, 'Unable to save results.'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <DialogBody>
      <DialogTitle>Lab Order {order.orderCode}</DialogTitle>
      <div className="grid gap-2 text-sm sm:grid-cols-2">
        <div><p className="text-xs uppercase text-muted-foreground">Patient</p><p className="font-medium">{order.patient?.firstName} {order.patient?.lastName}</p></div>
        <div><p className="text-xs uppercase text-muted-foreground">Status</p><p className="font-medium">{order.status}</p></div>
      </div>
      <div className="space-y-3">
        {(order.results ?? []).map((r: any) => (
          <div key={r.id} className="rounded-xl border border-border p-3 text-sm">
            <div className="flex items-center justify-between">
              <span className="font-semibold">{r.labTest?.name}</span>
              <span className="text-xs text-muted-foreground">Ref: {r.referenceRange ?? r.labTest?.referenceRange ?? '-'}</span>
            </div>
            {canEnter && ['SAMPLE_COLLECTED', 'PROCESSING', 'RESULT_READY'].includes(order.status) ? (
              <input
                value={values[r.labTestId] ?? ''}
                onChange={(e) => setValues((v) => ({ ...v, [r.labTestId]: e.target.value }))}
                placeholder={`Result (${r.unit ?? r.labTest?.unit ?? ''})`}
                className="mt-2 w-full rounded-lg border border-border px-3 py-1.5 text-sm"
              />
            ) : (
              <p className="mt-1 text-sm">{r.resultValue ? `${r.resultValue} ${r.unit ?? ''}` : 'Pending result'}</p>
            )}
          </div>
        ))}
      </div>
      <DialogFooter className="flex-wrap">
        {order.status === 'ORDERED' && canCollect ? (
          <Button
            variant="secondary"
            onClick={async () => {
              try {
                await api.post(`/laboratory/orders/${order.id}/collect`);
                toast.success('Sample collected.');
                onRefresh();
              } catch (err: any) {
                toast.error(extractApiError(err));
              }
            }}
          >
            Collect Sample
          </Button>
        ) : null}
        {canEnter && ['SAMPLE_COLLECTED', 'PROCESSING', 'RESULT_READY'].includes(order.status) ? (
          <Button variant="default" loading={saving} onClick={saveResults}>Save Results</Button>
        ) : null}
        {order.status === 'RESULT_READY' && canApprove ? (
          <Button variant="success" onClick={onApprove}>Approve Report</Button>
        ) : null}
        {userRole !== 'RECEPTIONIST' ? (
          <Button
            variant="outline"
            onClick={async () => {
              try {
                await downloadFile(`/laboratory/orders/${order.id}/pdf`, `${order.orderCode}.pdf`, true);
              } catch (err: any) {
                toast.error(extractApiError(err));
              }
            }}
          >
            Download PDF
          </Button>
        ) : null}
        <Button variant="outline" onClick={onClose}>Close</Button>
      </DialogFooter>
    </DialogBody>
  );
}

function CreateLabOrderDialog({ tests }: { tests: any[] }) {
  const { user } = useAuthStore();
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const { data: patients } = usePatientOptions();
  const { data: doctors } = useDoctors();
  const [patientId, setPatientId] = useState('');
  const [doctorId, setDoctorId] = useState(user?.doctorId ?? '');
  const [testId, setTestId] = useState('');
  const [priority, setPriority] = useState<'ROUTINE' | 'URGENT' | 'STAT'>('ROUTINE');
  const [submitting, setSubmitting] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await api.post('/laboratory/orders', {
        patientId,
        doctorId: doctorId || undefined,
        priority,
        testIds: [testId],
      });
      toast.success('Lab order created.');
      qc.invalidateQueries({ queryKey: ['laboratory'] });
      setOpen(false);
    } catch (err: any) {
      toast.error(extractApiError(err, 'Unable to create lab order.'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild><Button variant="secondary">New Lab Order</Button></DialogTrigger>
      <DialogContent>
        <DialogBody>
          <DialogTitle>Create lab order</DialogTitle>
          <form className="grid gap-3" onSubmit={submit}>
            <label className="grid gap-1">
              <span className="text-xs font-semibold uppercase text-muted-foreground">Patient</span>
              <select required value={patientId} onChange={(e) => setPatientId(e.target.value)} className="rounded-xl border border-border bg-white px-3 py-2 text-sm">
                <option value="">Select patient</option>
                {(patients?.data ?? patients ?? []).slice(0, 100).map((p: any) => <option key={p.id} value={p.id}>{p.firstName} {p.lastName}</option>)}
              </select>
            </label>
            {user?.role !== 'DOCTOR' ? (
              <label className="grid gap-1">
                <span className="text-xs font-semibold uppercase text-muted-foreground">Referring Doctor</span>
                <select required value={doctorId} onChange={(e) => setDoctorId(e.target.value)} className="rounded-xl border border-border bg-white px-3 py-2 text-sm">
                  <option value="">Select doctor</option>
                  {(doctors?.data ?? []).map((d: any) => <option key={d.id} value={d.id}>Dr. {d.user?.firstName} {d.user?.lastName}</option>)}
                </select>
              </label>
            ) : null}
            <label className="grid gap-1">
              <span className="text-xs font-semibold uppercase text-muted-foreground">Test</span>
              <select required value={testId} onChange={(e) => setTestId(e.target.value)} className="rounded-xl border border-border bg-white px-3 py-2 text-sm">
                <option value="">Select test</option>
                {tests.map((t: any) => <option key={t.id} value={t.id}>{t.name} ({formatMoney(t.price ?? 0)})</option>)}
              </select>
            </label>
            <label className="grid gap-1">
              <span className="text-xs font-semibold uppercase text-muted-foreground">Priority</span>
              <select value={priority} onChange={(e) => setPriority(e.target.value as any)} className="rounded-xl border border-border bg-white px-3 py-2 text-sm">
                <option value="ROUTINE">ROUTINE</option>
                <option value="URGENT">URGENT</option>
                <option value="STAT">STAT</option>
              </select>
            </label>
            <div className="flex justify-end gap-2">
              <DialogClose asChild><Button variant="outline">Cancel</Button></DialogClose>
              <Button type="submit" loading={submitting}>Create Order</Button>
            </div>
          </form>
        </DialogBody>
      </DialogContent>
    </Dialog>
  );
}

function AddLabTestDialog() {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState('');
  const [category, setCategory] = useState('Hematology');
  const [sampleType, setSampleType] = useState('Blood');
  const [price, setPrice] = useState('450');
  const [submitting, setSubmitting] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await api.post('/laboratory/tests', { name: name.trim(), category, sampleType, price: Number(price) || 0 });
      toast.success('Lab test added.');
      qc.invalidateQueries({ queryKey: ['lab-tests'] });
      setOpen(false);
      setName('');
    } catch (err: any) {
      toast.error(extractApiError(err, 'Unable to add lab test.'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild><Button variant="secondary">Add Lab Test</Button></DialogTrigger>
      <DialogContent>
        <DialogBody>
          <DialogTitle>Add lab test to catalogue</DialogTitle>
          <form className="grid gap-3" onSubmit={submit}>
            <label className="grid gap-1"><span className="text-xs font-semibold uppercase text-muted-foreground">Test Name</span><input required value={name} onChange={(e) => setName(e.target.value)} className="rounded-xl border border-border px-3 py-2 text-sm" /></label>
            <label className="grid gap-1"><span className="text-xs font-semibold uppercase text-muted-foreground">Category</span><input value={category} onChange={(e) => setCategory(e.target.value)} className="rounded-xl border border-border px-3 py-2 text-sm" /></label>
            <label className="grid gap-1"><span className="text-xs font-semibold uppercase text-muted-foreground">Sample Type</span><input value={sampleType} onChange={(e) => setSampleType(e.target.value)} className="rounded-xl border border-border px-3 py-2 text-sm" /></label>
            <label className="grid gap-1"><span className="text-xs font-semibold uppercase text-muted-foreground">Price</span><input type="number" min={0} value={price} onChange={(e) => setPrice(e.target.value)} className="rounded-xl border border-border px-3 py-2 text-sm" /></label>
            <div className="flex justify-end gap-2">
              <DialogClose asChild><Button variant="outline">Cancel</Button></DialogClose>
              <Button type="submit" loading={submitting}>Save test</Button>
            </div>
          </form>
        </DialogBody>
      </DialogContent>
    </Dialog>
  );
}

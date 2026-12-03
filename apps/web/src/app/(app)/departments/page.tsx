'use client';

import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { api, extractApiError, useAuthStore } from '@/lib/store';
import {
  PageTitle, PageDescription, Badge, Button, TabsPills, SearchBox,
  Dialog, DialogTrigger, DialogContent, DialogBody, DialogTitle, DialogClose,
} from '@/components/ui/ui';
import { ModuleTable } from '@/components/app/module-table';
import { useDepartments, useRooms } from '@/lib/api';
import { formatMoney } from '@/lib/utils';

export default function DepartmentsPage() {
  const { user } = useAuthStore();
  const qc = useQueryClient();
  const [tab, setTab] = useState<'departments' | 'rooms'>('departments');
  const [search, setSearch] = useState('');
  const { data: deptData } = useDepartments(search);
  const { data: roomData } = useRooms(search, tab === 'rooms');

  const isAdmin = user?.role === 'SUPER_ADMIN' || user?.role === 'HOSPITAL_ADMIN';
  const canManageRooms = isAdmin || user?.role === 'NURSE';

  const deptRows = (deptData?.data as any[] ?? []).map((d: any) => ({
    id: d.id,
    name: d.name,
    code: d.code,
    description: d.description ?? '-',
    location: d.location ?? '-',
    isActive: <Badge variant={d.isActive ? 'success' : 'danger'}>{d.isActive ? 'Active' : 'Inactive'}</Badge>,
    actions: isAdmin ? (
      <Button
        size="sm"
        variant="outline"
        onClick={async (e) => {
          e.stopPropagation();
          try {
            await api.patch(`/departments/${d.id}`, { isActive: !d.isActive });
            toast.success('Department updated.');
            qc.invalidateQueries({ queryKey: ['departments'] });
          } catch (err: any) {
            toast.error(extractApiError(err));
          }
        }}
      >
        {d.isActive ? 'Deactivate' : 'Activate'}
      </Button>
    ) : null,
  }));

  const roomRows = (roomData?.data as any[] ?? []).map((r: any) => ({
    id: r.id,
    roomNumber: r.roomNumber,
    ward: r.ward,
    type: r.type,
    beds: `${r.occupiedBeds ?? 0} / ${r.capacity ?? 1}`,
    dailyRate: formatMoney(r.dailyRate ?? 0),
    status: <Badge variant={r.status === 'AVAILABLE' ? 'success' : r.status === 'OCCUPIED' ? 'warning' : 'danger'}>{r.status}</Badge>,
    actions: canManageRooms ? (
      <div className="flex justify-end gap-1.5">
        <Button
          size="sm"
          variant="outline"
          disabled={(r.occupiedBeds ?? 0) >= (r.capacity ?? 1)}
          onClick={async (e) => {
            e.stopPropagation();
            try {
              await api.patch(`/rooms/${r.id}/occupancy`, { occupiedBeds: (r.occupiedBeds ?? 0) + 1 });
              toast.success('Bed admitted.');
              qc.invalidateQueries({ queryKey: ['rooms'] });
            } catch (err: any) {
              toast.error(extractApiError(err));
            }
          }}
        >
          + Bed
        </Button>
        <Button
          size="sm"
          variant="outline"
          disabled={(r.occupiedBeds ?? 0) <= 0}
          onClick={async (e) => {
            e.stopPropagation();
            try {
              await api.patch(`/rooms/${r.id}/occupancy`, { occupiedBeds: Math.max(0, (r.occupiedBeds ?? 0) - 1) });
              toast.success('Bed discharged.');
              qc.invalidateQueries({ queryKey: ['rooms'] });
            } catch (err: any) {
              toast.error(extractApiError(err));
            }
          }}
        >
          - Bed
        </Button>
      </div>
    ) : null,
  }));

  return (
    <div>
      <header className="mb-6 flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <PageTitle>Departments &amp; Rooms</PageTitle>
          <PageDescription>Hospital organization, wards, and bed occupancy</PageDescription>
        </div>
        <div className="flex gap-2">
          {tab === 'departments' && isAdmin ? <AddDepartmentDialog /> : null}
          {tab === 'rooms' && canManageRooms ? <AddRoomDialog /> : null}
        </div>
      </header>

      <TabsPills
        items={[
          { value: 'departments', label: 'Departments' },
          { value: 'rooms', label: 'Wards & Beds' },
        ]}
        value={tab}
        onValueChange={(v) => setTab(v as typeof tab)}
      />

      {tab === 'departments' ? (
        <ModuleTable
          columns={[
            { key: 'name', label: 'Department', width: '14' },
            { key: 'code', label: 'Code', width: '8' },
            { key: 'description', label: 'Description', width: '20' },
            { key: 'location', label: 'Location', width: '10' },
            { key: 'isActive', label: 'Status', width: '8' },
            ...(isAdmin ? [{ key: 'actions', label: '', width: '10', align: 'right' as const }] : []),
          ]}
          data={deptRows}
          rowKey={(r) => r.id}
          toolbar={<SearchBox value={search} onChange={setSearch} placeholder="Search departments…" />}
          emptyTitle="No departments"
        />
      ) : (
        <ModuleTable
          columns={[
            { key: 'roomNumber', label: 'Room', width: '10' },
            { key: 'ward', label: 'Ward', width: '14' },
            { key: 'type', label: 'Type', width: '10' },
            { key: 'beds', label: 'Occupied / Cap', width: '10', align: 'center' as const },
            { key: 'dailyRate', label: 'Daily Rate', width: '10', align: 'right' as const },
            { key: 'status', label: 'Status', width: '10' },
            ...(canManageRooms ? [{ key: 'actions', label: '', width: '12', align: 'right' as const }] : []),
          ]}
          data={roomRows}
          rowKey={(r) => r.id}
          toolbar={<SearchBox value={search} onChange={setSearch} placeholder="Search rooms or wards…" />}
          emptyTitle="No rooms configured"
        />
      )}
    </div>
  );
}

function AddDepartmentDialog() {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [location, setLocation] = useState('');
  const [description, setDescription] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await api.post('/departments', {
        name: name.trim(),
        code: code.trim() || undefined,
        location: location.trim() || null,
        description: description.trim() || null,
      });
      toast.success('Department created.');
      qc.invalidateQueries({ queryKey: ['departments'] });
      setOpen(false);
      setName(''); setCode(''); setLocation(''); setDescription('');
    } catch (err: any) {
      toast.error(extractApiError(err, 'Unable to create department.'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild><Button variant="secondary">Add Department</Button></DialogTrigger>
      <DialogContent>
        <DialogBody>
          <DialogTitle>Add department</DialogTitle>
          <form className="grid gap-3" onSubmit={submit}>
            <label className="grid gap-1">
              <span className="text-xs font-semibold uppercase text-muted-foreground">Name</span>
              <input required value={name} onChange={(e) => setName(e.target.value)} className="rounded-xl border border-border px-3 py-2 text-sm" />
            </label>
            <label className="grid gap-1">
              <span className="text-xs font-semibold uppercase text-muted-foreground">Code</span>
              <input value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder="NEURO" className="rounded-xl border border-border px-3 py-2 text-sm" />
            </label>
            <label className="grid gap-1">
              <span className="text-xs font-semibold uppercase text-muted-foreground">Location</span>
              <input value={location} onChange={(e) => setLocation(e.target.value)} placeholder="Floor 2, Wing B" className="rounded-xl border border-border px-3 py-2 text-sm" />
            </label>
            <label className="grid gap-1">
              <span className="text-xs font-semibold uppercase text-muted-foreground">Description</span>
              <textarea value={description} onChange={(e) => setDescription(e.target.value)} className="rounded-xl border border-border px-3 py-2 text-sm" />
            </label>
            <div className="flex justify-end gap-2">
              <DialogClose asChild><Button variant="outline">Cancel</Button></DialogClose>
              <Button type="submit" loading={submitting}>Save department</Button>
            </div>
          </form>
        </DialogBody>
      </DialogContent>
    </Dialog>
  );
}

function AddRoomDialog() {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [roomNumber, setRoomNumber] = useState('');
  const [ward, setWard] = useState('');
  const [type, setType] = useState('GENERAL');
  const [capacity, setCapacity] = useState('2');
  const [dailyRate, setDailyRate] = useState('1500');
  const [submitting, setSubmitting] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await api.post('/rooms', {
        roomNumber: roomNumber.trim(),
        ward: ward.trim(),
        type,
        capacity: Number(capacity) || 1,
        dailyRate: Number(dailyRate) || 0,
      });
      toast.success('Room added.');
      qc.invalidateQueries({ queryKey: ['rooms'] });
      setOpen(false);
      setRoomNumber(''); setWard('');
    } catch (err: any) {
      toast.error(extractApiError(err, 'Unable to add room.'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild><Button variant="secondary">Add Room</Button></DialogTrigger>
      <DialogContent>
        <DialogBody>
          <DialogTitle>Add room / bed ward</DialogTitle>
          <form className="grid gap-3 sm:grid-cols-2" onSubmit={submit}>
            <label className="grid gap-1">
              <span className="text-xs font-semibold uppercase text-muted-foreground">Room #</span>
              <input required value={roomNumber} onChange={(e) => setRoomNumber(e.target.value)} placeholder="ICU-102" className="rounded-xl border border-border px-3 py-2 text-sm" />
            </label>
            <label className="grid gap-1">
              <span className="text-xs font-semibold uppercase text-muted-foreground">Ward</span>
              <input required value={ward} onChange={(e) => setWard(e.target.value)} placeholder="Main Ward" className="rounded-xl border border-border px-3 py-2 text-sm" />
            </label>
            <label className="grid gap-1">
              <span className="text-xs font-semibold uppercase text-muted-foreground">Type</span>
              <select value={type} onChange={(e) => setType(e.target.value)} className="rounded-xl border border-border bg-white px-3 py-2 text-sm">
                {['GENERAL', 'PRIVATE', 'ICU', 'EMERGENCY', 'MATERNITY', 'ISOLATION'].map((t) => (
                  <option key={t} value={t}>{t}</option>
                ))}
              </select>
            </label>
            <label className="grid gap-1">
              <span className="text-xs font-semibold uppercase text-muted-foreground">Capacity (Beds)</span>
              <input required type="number" min={1} value={capacity} onChange={(e) => setCapacity(e.target.value)} className="rounded-xl border border-border px-3 py-2 text-sm" />
            </label>
            <label className="grid gap-1 sm:col-span-2">
              <span className="text-xs font-semibold uppercase text-muted-foreground">Daily Rate</span>
              <input required type="number" min={0} value={dailyRate} onChange={(e) => setDailyRate(e.target.value)} className="rounded-xl border border-border px-3 py-2 text-sm" />
            </label>
            <div className="flex justify-end gap-2 sm:col-span-2">
              <DialogClose asChild><Button variant="outline">Cancel</Button></DialogClose>
              <Button type="submit" loading={submitting}>Save room</Button>
            </div>
          </form>
        </DialogBody>
      </DialogContent>
    </Dialog>
  );
}

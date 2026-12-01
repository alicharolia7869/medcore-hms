'use client';

import { PageTitle, PageDescription, TableRoot, TableHead, TableHeaderCell, TableBody, TableRow, TableCell } from '@/components/ui/ui';
import { useHospitals } from '@/lib/api';
import { formatDateShort } from '@/lib/utils';

export default function HospitalsPage() {
  const { data } = useHospitals();
  const rows = (data?.data as any[] ?? []).map((h: any) => ({
    id: h.id,
    name: h.name,
    code: h.code,
    status: h.status,
    users: h._count?.users,
    patients: h._count?.patients,
    appointments: h._count?.appointments,
  }));
  return (
    <div>
      <PageShell />
      <TableRoot>
        <TableHead><tr><TableHeaderCell>Name</TableHeaderCell><TableHeaderCell>Code</TableHeaderCell><TableHeaderCell>Status</TableHeaderCell><TableHeaderCell>Staff</TableHeaderCell><TableHeaderCell>Patients</TableHeaderCell><TableHeaderCell>Appointments</TableHeaderCell></tr></TableHead>
        <TableBody>
          {rows.map((r) => (
            <TableRow key={r.id}>
              <TableCell>{r.name}</TableCell>
              <TableCell>{r.code}</TableCell>
              <TableCell>{r.status}</TableCell>
              <TableCell>{r.users ?? 0}</TableCell>
              <TableCell>{r.patients ?? 0}</TableCell>
              <TableCell>{r.appointments ?? 0}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </TableRoot>
    </div>
  );
}

function PageShell() {
  return <><PageTitle>Hospitals</PageTitle><PageDescription>Multi-tenant hospital inventory</PageDescription></>;
}

'use client';

import { PageTitle, PageDescription, TableRoot, TableHead, TableHeaderCell, TableBody, TableRow, TableCell, EmptyState } from '@/components/ui/ui';
import { useUsers, useHospitals } from '@/lib/api';
import { formatDateShort } from '@/lib/utils';

export default function UsersPage() {
  const { data } = useUsers();
  const { data: hospitals } = useHospitals();
  const hospitalNames = new Map<string, string>((hospitals?.data as any[] ?? []).map((h: any) => [h.id, h.name]));
  const rows = ((data?.data as any[]) ?? []).map((u: any) => ({
    id: u.id,
    name: `${u.firstName} ${u.lastName}`,
    role: u.role,
    email: u.email,
    hospital: hospitalNames.get(u.hospitalId) ?? '-',
    status: u.isActive ? 'Active' : 'Inactive',
  }));
  return (
    <div>
      <PageShell />
      <TableRoot>
        <TableHead><tr><TableHeaderCell>Name</TableHeaderCell><TableHeaderCell>Role</TableHeaderCell><TableHeaderCell>Email</TableHeaderCell><TableHeaderCell>Hospital</TableHeaderCell><TableHeaderCell>Status</TableHeaderCell></tr></TableHead>
        <TableBody>
          {rows.map((r) => (
            <TableRow key={r.id}>
              <TableCell>{r.name}</TableCell>
              <TableCell>{r.role}</TableCell>
              <TableCell>{r.email}</TableCell>
              <TableCell>{r.hospital}</TableCell>
              <TableCell>{r.status}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </TableRoot>
    </div>
  );
}

function PageShell() {
  return <><PageTitle>Users</PageTitle><PageDescription>Staff accounts across hospitals</PageDescription></>;
}

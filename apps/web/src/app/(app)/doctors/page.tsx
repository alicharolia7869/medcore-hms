'use client';

import { useState } from 'react';
import { SearchBox, Badge, PageTitle, PageDescription, Pagination } from '@/components/ui/ui';
import { ModuleTable } from '@/components/app/module-table';
import { useDoctors, useDepartments } from '@/lib/api';
import { formatMoney } from '@/lib/utils';

export default function DoctorsPage() {
  const [search, setSearch] = useState('');
  const { data } = useDoctors(search);
  const { data: departments } = useDepartments();
  const deptNames = new Map((departments?.data ?? []).map((d: any) => [d.id, d.name] as const));

  const rows = (data?.data as any[] ?? []).map((d: any) => ({
    id: d.id,
    name: `Dr. ${d.user?.firstName} ${d.user?.lastName}`,
    specialization: d.specialization,
    department: d.department ? d.department.name : (deptNames.get(d.departmentId) ?? '—'),
    qualifications: d.qualifications ?? '-',
    experience: `${d.experienceYears} yrs`,
    fee: formatMoney(d.consultationFee ?? 0),
    status: <Badge variant={d.isActive ? 'success' : 'danger'}>{d.isActive ? 'Active' : 'Inactive'}</Badge>,
  }));

  const columns = [
    { key: 'name', label: 'Doctor', width: '14' },
    { key: 'specialization', label: 'Specialization', width: '15' },
    { key: 'department', label: 'Department', width: '12' },
    { key: 'qualifications', label: 'Qualifications', width: '18' },
    { key: 'experience', label: 'Experience', width: '8', align: 'center' as const },
    { key: 'fee', label: 'Fee', width: '8', align: 'right' as const },
    { key: 'status', label: 'Status', width: '8' },
  ];

  return (
    <div>
      <PageShell />
      <ModuleTable
        columns={columns}
        data={rows}
        rowKey={(r) => r.id}
        onRowClick={(r) => (window.location.href = `/doctors/${r.id}`)}
        toolbar={<SearchBox value={search} onChange={setSearch} placeholder="Search doctors by name, department…" />}
        footer={<Pagination page={1} pageSize={100} total={data?.meta?.total ?? 0} onPageChange={() => {}} />}
        emptyTitle="No doctors"
      />
    </div>
  );
}

function PageShell() {
  return (
    <header className="mb-6">
      <PageTitle>Clinicians</PageTitle>
      <PageDescription>All hospital doctors and their availability</PageDescription>
    </header>
  );
}

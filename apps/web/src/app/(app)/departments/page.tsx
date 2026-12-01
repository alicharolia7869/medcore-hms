'use client';

import { useState } from 'react';
import { PageTitle, PageDescription, Badge, Card, TableRoot, TableHead, TableHeaderCell, TableBody, TableRow, TableCell } from '@/components/ui/ui';
import { ModuleTable } from '@/components/app/module-table';
import { useDepartments } from '@/lib/api';
import { formatDateShort } from '@/lib/utils';

export default function DepartmentsPage() {
  const { data } = useDepartments();
  const rows = (data?.data as any[] ?? []).map((d: any) => ({
    id: d.id,
    name: d.name,
    code: d.code,
    description: d.description ?? '-',
    location: d.location ?? '-',
    isActive: d.isActive ? 'Active' : 'Inactive',
  }));
  const columns = [
    { key: 'name', label: 'Department', width: '14' },
    { key: 'code', label: 'Code', width: '8' },
    { key: 'description', label: 'Description', width: '20' },
    { key: 'location', label: 'Location', width: '10' },
    { key: 'isActive', label: 'Status', width: '8' },
  ];
  return (
    <div>
      <PageShell />
      <ModuleTable
        columns={columns}
        data={rows}
        rowKey={(r) => r.id}
        toolbar={null}
        emptyTitle="No departments"
      />
    </div>
  );
}

function PageShell() {
  return (
    <header className="mb-6">
      <PageTitle>Departments</PageTitle>
      <PageDescription>Organisation structure across the hospital</PageDescription>
    </header>
  );
}

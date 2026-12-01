'use client';

import { Badge, Card, EmptyState, PageDescription, PageTitle, Spinner } from '@/components/ui/ui';
import { ModuleTable } from '@/components/app/module-table';
import { useNotifications } from '@/lib/api';
import { formatDateShort } from '@/lib/utils';

export default function NotificationsPage() {
  const { data } = useNotifications();
  const rows = (data?.data as any[] ?? []).map((n: any) => ({
    id: n.id,
    title: n.title,
    type: n.type,
    message: n.message,
    badge: <Badge variant={n.severity === 'SUCCESS' ? 'success' : n.severity === 'WARNING' ? 'warning' : 'info'}>{n.severity}</Badge>,
    date: formatDateShort(n.createdAt),
  }));
  return (
    <div>
      <PageShell />
      {data?.data?.length ? (
        <ModuleTable
          columns={[
            { key: 'badge', label: 'Status', width: '7' },
            { key: 'title', label: 'Title', width: '14' },
            { key: 'message', label: 'Message', width: '30' },
            { key: 'type', label: 'Type', width: '10' },
            { key: 'date', label: 'At', width: '9' },
          ]}
          data={rows}
          rowKey={(r) => r.id}
          emptyTitle="No notifications"
        />
      ) : (
        <EmptyState title="You're all caught up" description="No unread notifications." />
      )}
    </div>
  );
}

function PageShell() {
  return (
    <header className="mb-6">
      <PageTitle>Notifications</PageTitle>
      <PageDescription>Appointments, lab results, invoices and payments</PageDescription>
    </header>
  );
}

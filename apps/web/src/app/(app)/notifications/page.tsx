'use client';

import { useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { api, extractApiError } from '@/lib/store';
import { Badge, Button, EmptyState, PageDescription, PageTitle } from '@/components/ui/ui';
import { ModuleTable } from '@/components/app/module-table';
import { useNotifications } from '@/lib/api';
import { formatDateShort } from '@/lib/utils';

export default function NotificationsPage() {
  const qc = useQueryClient();
  const { data } = useNotifications();

  const refresh = () => {
    qc.invalidateQueries({ queryKey: ['notifications'] });
    qc.invalidateQueries({ queryKey: ['notifications-unread'] });
  };

  const rows = (data?.data as any[] ?? []).map((n: any) => ({
    id: n.id,
    title: n.title,
    type: n.type,
    message: n.message,
    badge: <Badge variant={n.severity === 'SUCCESS' ? 'success' : n.severity === 'WARNING' ? 'warning' : 'info'}>{n.isRead ? 'Read' : n.severity}</Badge>,
    date: formatDateShort(n.createdAt),
    actions: !n.isRead ? (
      <Button
        size="sm"
        variant="outline"
        onClick={async () => {
          try {
            await api.patch(`/notifications/${n.id}/read`);
            refresh();
          } catch (err: any) {
            toast.error(extractApiError(err));
          }
        }}
      >
        Mark read
      </Button>
    ) : null,
  }));

  return (
    <div>
      <header className="mb-6 flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <PageTitle>Notifications</PageTitle>
          <PageDescription>Appointments, lab results, invoices and payments</PageDescription>
        </div>
        <div className="flex gap-2">
          <Button
            variant="outline"
            onClick={async () => {
              try {
                await api.patch('/notifications/read-all');
                toast.success('All notifications marked read.');
                refresh();
              } catch (err: any) {
                toast.error(extractApiError(err));
              }
            }}
          >
            Mark all read
          </Button>
        </div>
      </header>
      {data?.data?.length ? (
        <ModuleTable
          columns={[
            { key: 'badge', label: 'Status', width: '7' },
            { key: 'title', label: 'Title', width: '14' },
            { key: 'message', label: 'Message', width: '28' },
            { key: 'type', label: 'Type', width: '10' },
            { key: 'date', label: 'At', width: '9' },
            { key: 'actions', label: '', width: '10', align: 'right' as const },
          ]}
          data={rows}
          rowKey={(r) => r.id}
          emptyTitle="No notifications"
        />
      ) : (
        <EmptyState title="You're all caught up" description="No notifications right now." />
      )}
    </div>
  );
}

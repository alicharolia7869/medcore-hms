'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAuthStore } from '@/lib/store';
import { PageTitle, PageDescription } from '@/components/ui/ui';
import { getDashboard } from '@/components/dashboard/role-dashboards';
import { ROLE_LABELS } from '@medcore/types';

export default function DashboardPage() {
  const router = useRouter();
  const { bootstrapped, user } = useAuthStore();
  useEffect(() => {
    if (bootstrapped && !user) router.replace('/auth/login');
  }, [bootstrapped, user, router]);
  if (!bootstrapped || !user) return null;

  const dashboard = getDashboard(user);
  return (
    <div className="space-y-8">
      <header className="flex items-center justify-between">
        <div>
          <PageTitle>Dashboard</PageTitle>
          <PageDescription>{ROLE_LABELS[user.role as keyof typeof ROLE_LABELS] ?? user.role}</PageDescription>
        </div>
      </header>
      {dashboard}
    </div>
  );
}

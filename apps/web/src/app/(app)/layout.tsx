'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Sidebar, Header } from '@/components/app/sidebar';
import { Spinner } from '@/components/ui/ui';
import { useBootstrapped } from '@/lib/store';
import { useUnreadNotificationsCount } from '@/lib/api';
import { cn } from '@/lib/utils';

export default function AppShell({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const { user, bootstrapped } = useBootstrapped();
  const { data: unread } = useUnreadNotificationsCount(Boolean(user));

  useEffect(() => {
    if (bootstrapped && !user) {
      router.replace('/login');
    }
  }, [bootstrapped, user, router]);

  if (!bootstrapped || !user) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background">
        <div className="flex flex-col items-center gap-3">
          <Spinner />
          <p className="text-sm text-muted-foreground">Loading MedCore HMS…</p>
        </div>
      </div>
    );
  }

  const badgeCount = unread?.count ?? 0;

  return (
    <div className="min-h-screen bg-background">
      <Sidebar
        user={user}
        collapsed={collapsed}
        mobileOpen={mobileOpen}
        onToggle={() => setCollapsed((v) => !v)}
        onMobileClose={() => setMobileOpen(false)}
      />
      <Header
        user={user}
        badgeCount={badgeCount}
        onMobileMenuClick={() => setMobileOpen((v) => !v)}
      />
      <main
        className={cn(
          'min-h-screen pt-16 transition-all duration-300',
          collapsed ? 'md:pl-16' : 'md:pl-64',
        )}
      >
        <div className="mx-auto w-full max-w-[1440px] px-4 pb-12 pt-6 sm:px-6 sm:pt-8">{children}</div>
      </main>
    </div>
  );
}

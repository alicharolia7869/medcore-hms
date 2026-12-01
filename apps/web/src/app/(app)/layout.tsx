'use client';

import { useState } from 'react';
import { usePathname } from 'next/navigation';
import { Sidebar, Header } from '@/components/app/sidebar';
import { useBootstrapped } from '@/lib/store';
import { cn } from '@/lib/utils';

export default function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const [collapsed, setCollapsed] = useState(false);
  const { user } = useBootstrapped();

  if (!user) return null;

  const badgeCount = user.role === 'PATIENT' ? 0 : 0;
  const titleClass = pathname.startsWith('/dashboard') || pathname.startsWith('/patients') ? '' : '';

  return (
    <div className="min-h-screen bg-background">
      <Sidebar user={user} collapsed={collapsed} onToggle={() => setCollapsed((v) => !v)} />
      <Header user={user} badgeCount={badgeCount} />
      <main
        className={cn(
          'transition-all duration-300 pt-16 min-h-[calc(100vh-4rem)] pl-16 md:pl-24',
          !collapsed && 'pl-64',
        )}
        style={{ paddingLeft: collapsed ? 64 : 256 }}
      >
        {titleClass}
        <div className="mx-auto w-full max-w-[1440px] px-6 pb-12 pt-8">{children}</div>
      </main>
    </div>
  );
}

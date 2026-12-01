'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { LogOut, ChevronLeft, ChevronRight, Stethoscope } from 'lucide-react';
import { NAV_BY_ROLE } from '@/lib/nav';
import { useAuthStore } from '@/lib/store';
import { cn, DropdownMenu, DropdownTrigger, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuLabel } from '@/components/ui/ui';
import type { AuthUser } from '@/lib/store';

function navFor(user: AuthUser | null) {
  if (!user) return { label: '', groups: [] as { label?: string; items: { href: string; label: string; icon?: any }[] }[] };
  return NAV_BY_ROLE[user.role] ?? { label: 'Menu', groups: [{ label: 'Menu', items: [] }] };
}

export function Sidebar({ user, collapsed, onToggle }: { user: AuthUser; collapsed: boolean; onToggle: () => void }) {
  const pathname = usePathname();
  const nav = navFor(user);
  const router = useRouter();

  const logout = async () => {
    await fetch(`${process.env.NEXT_PUBLIC_API_BASE || 'http://localhost:4000/api/v1'}/auth/logout`, { method: 'POST' }).catch(() => {});
    useAuthStore.getState().clearAuth();
    router.replace('/');
  };

  return (
    <aside
      className={cn(
        'fixed left-0 top-16 z-30 flex h-[calc(100vh-4rem)] flex-col border-r border-border bg-primary-950 text-white transition-all duration-300',
        collapsed ? 'w-16' : 'w-64',
      )}
    >
      <div className={cn('flex items-center gap-3 px-6 py-6', collapsed && 'justify-center px-3')}>
        <Stethoscope className="h-7 w-7 text-white" />
        {collapsed ? null : (
          <span className="font-bold text-lg tracking-wide">MedCore HMS</span>
        )}
      </div>
      <div className="flex items-center justify-end px-3">
        <button type="button" onClick={onToggle} className="rounded-lg p-1.5 text-white/70 hover:bg-white/10">
          {collapsed ? <ChevronRight className="h-5 w-5" /> : <ChevronLeft className="h-5 w-5" />}
        </button>
      </div>

      <nav className={cn('flex-1 space-y-4 px-3 pb-6', collapsed && 'px-2')}>
        {nav.groups.map((group, gi) => (
          <div key={gi}>
            {collapsed ? null : (
              <p className="mb-2 px-3 text-[10px] font-semibold uppercase tracking-wider text-white/45">{group.label}</p>
            )}
            <ul className="space-y-1">
              {group.items.map((item) => {
                const Icon = item.icon as React.FC<{ className?: string }> | undefined;
                const active = item.href === '/dashboard'
                  ? pathname === '/dashboard' || (user.role !== 'PATIENT' && user.role !== 'ACCOUNTANT')
                  : pathname === item.href || (pathname.startsWith(item.href + '/') && item.href !== '/dashboard');
                return (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      className={cn(
                        'flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-all',
                        active
                          ? 'bg-white/10 text-white'
                          : 'text-white/70 hover:bg-white/8 hover:text-white',
                        collapsed && 'justify-center px-0',
                      )}
                    >
                      {Icon ? <Icon className={cn('h-5 w-5', active && 'text-white')} /> : null}
                      {collapsed ? null : <span className="flex-1">{item.label}</span>}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>

      <div className="mt-4 border-t border-white/10 p-4">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-full bg-white/20 text-sm font-bold text-white">
            {user.firstName?.slice(0, 1).toUpperCase()}
          </div>
          {collapsed ? null : <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold">{user.firstName} {user.lastName}</p>
            <p className="truncate text-xs text-white/60">{user.hospital?.name}</p>
          </div>}
        </div>
        <div className="mt-3">
          <button
            type="button"
            onClick={logout}
            className={cn(
              'flex w-full items-center gap-2 rounded-lg px-3 py-2 text-sm text-white/70 transition-all hover:bg-white/10 hover:text-white',
              collapsed && 'justify-center px-0',
            )}
          >
            <LogOut className="h-4 w-4" />
            {collapsed ? null : 'Sign out'}
          </button>
        </div>
      </div>
    </aside>
  );
}

export function Header({ user, badgeCount }: { user: AuthUser; badgeCount?: number }) {
  const router = useRouter();
  const pathname = usePathname();
  const breadcrumb = pathname
    .split('/')
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1).replace(/-/g, ' '));

  return (
    <header className="fixed top-0 left-0 right-0 z-20 flex h-16 items-center justify-between border-b border-border bg-white px-6 shadow-soft">
      <div className="flex items-center gap-3">
        <h1 className="text-xl font-bold tracking-tight text-primary-900">
          {pathname === '/dashboard' ? 'Dashboard' : breadcrumb.length ? breadcrumb.slice(-2).join(' › ') : 'MedCore HMS'}
        </h1>
      </div>

      <div className="flex items-center gap-3">
        {badgeCount ? (
          <Link
            href="/notifications"
            className="relative rounded-full bg-primary-900/10 p-2.5 text-primary-900 hover:bg-primary-900/15"
            title="Notifications"
          >
            <span className="sr-only">Notifications</span>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
              <path d="M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.172V11a6.002 6.002 0 00-4-5.8N8 6a6.002 6.002 0 00-4 5.8V14.172a2.032 2.032 0 01.595 1.503C7.517 18.335 8.986 19 11 19c2.014 0 3.484-.648 4.517-1.373.33-.06.623.148.842.483L15 17zm-4 6a3 3 0 003-3h0a3 3 0 00-3 3z" />
              <circle cx="18.5" cy="3.5" r="2" fill="currentColor" />
            </svg>
            {badgeCount ? (
              <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-danger-600 px-1 text-[10px] font-bold text-white">
                {badgeCount > 9 ? '9+' : badgeCount}
              </span>
            ) : null}
          </Link>
        ) : null}

        <DropdownMenu>
          <DropdownTrigger asChild>
            <button
              type="button"
              className="flex items-center gap-2 rounded-lg border border-border bg-white px-3 py-1.5 text-sm hover:border-primary-500 focus-visible:outline-none"
            >
              <span className="flex h-7 w-7 items-center justify-center rounded-full bg-primary-900 text-xs font-bold text-white">
                {user.firstName?.slice(0, 1).toUpperCase()}
              </span>
              <span className="max-w-[110px] truncate text-sm font-semibold text-foreground">
                {user.firstName} {user.lastName}
              </span>
            </button>
          </DropdownTrigger>
          <DropdownMenu.Content align="end" className="w-44 rounded-xl border-border bg-white p-1.5 shadow-card">
            <DropdownMenuLabel className="px-2 py-1.5 text-xs text-muted-foreground">{user.role}</DropdownMenuLabel>
            <DropdownMenu.Item disabled className="cursor-default text-xs">
              {user.email}
            </DropdownMenu.Item>
            <DropdownMenuSeparator className="my-1 bg-border" />
            <DropdownMenuItem className="rounded-lg" onSelect={() => router.push('/profile')}>
              Profile
            </DropdownMenuItem>
            <DropdownMenu.Separator className="my-1 bg-border" />
            <DropdownMenuItem
              className="rounded-lg text-danger-600"
              onSelect={async () => {
                await fetch(`${process.env.NEXT_PUBLIC_API_BASE || 'http://localhost:4000/api/v1'}/auth/logout`, { method: 'POST' }).catch(() => {});
                useAuthStore.getState().clearAuth();
                router.replace('/');
              }}
            >
              Sign out
            </DropdownMenuItem>
          </DropdownMenu.Content>
        </DropdownMenu>
      </div>
    </header>
  );
}

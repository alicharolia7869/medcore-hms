'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { Bell, LogOut, ChevronLeft, ChevronRight, Menu, Stethoscope, X } from 'lucide-react';
import { NAV_BY_ROLE } from '@/lib/nav';
import { api, useAuthStore } from '@/lib/store';
import { cn, DropdownMenu, DropdownTrigger, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuLabel } from '@/components/ui/ui';
import type { AuthUser } from '@/lib/store';

function navFor(user: AuthUser | null) {
  if (!user) return { label: '', groups: [] as { label?: string; items: { href: string; label: string; icon?: any }[] }[] };
  return NAV_BY_ROLE[user.role] ?? { label: 'Menu', groups: [{ label: 'Menu', items: [] }] };
}

async function performLogout(router: ReturnType<typeof useRouter>) {
  await api.post('/auth/logout', {}, { withCredentials: true }).catch(() => {});
  useAuthStore.getState().clearAuth();
  router.replace('/login');
}

export function Sidebar({
  user,
  collapsed,
  mobileOpen,
  onToggle,
  onMobileClose,
}: {
  user: AuthUser;
  collapsed: boolean;
  mobileOpen: boolean;
  onToggle: () => void;
  onMobileClose: () => void;
}) {
  const pathname = usePathname();
  const nav = navFor(user);
  const router = useRouter();

  const logout = () => performLogout(router);

  return (
    <>
      {mobileOpen ? (
        <div
          className="fixed inset-0 z-30 bg-slate-900/40 backdrop-blur-sm md:hidden"
          onClick={onMobileClose}
          aria-hidden
        />
      ) : null}
      <aside
        className={cn(
          'fixed left-0 top-16 z-40 flex h-[calc(100vh-4rem)] flex-col overflow-y-auto border-r border-border bg-primary-950 text-white transition-all duration-300',
          collapsed ? 'md:w-16' : 'md:w-64',
          mobileOpen ? 'w-64 translate-x-0' : '-translate-x-full md:translate-x-0',
        )}
      >
        <div className={cn('flex items-center justify-between px-5 py-5', collapsed && 'md:justify-center md:px-3')}>
          <div className="flex items-center gap-3">
            <Stethoscope className="h-7 w-7 shrink-0 text-white" />
            <span className={cn('font-bold text-lg tracking-wide', collapsed && 'md:hidden')}>MedCore HMS</span>
          </div>
          <button
            type="button"
            onClick={onMobileClose}
            className="rounded-lg p-1.5 text-white/70 hover:bg-white/10 md:hidden"
            aria-label="Close navigation menu"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="hidden items-center justify-end px-3 md:flex">
          <button
            type="button"
            onClick={onToggle}
            className="rounded-lg p-1.5 text-white/70 hover:bg-white/10"
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            {collapsed ? <ChevronRight className="h-5 w-5" /> : <ChevronLeft className="h-5 w-5" />}
          </button>
        </div>

        <nav className={cn('flex-1 space-y-4 px-3 pb-6', collapsed && 'md:px-2')}>
          {nav.groups.map((group, gi) => (
            <div key={gi}>
              <p className={cn('mb-2 px-3 text-[10px] font-semibold uppercase tracking-wider text-white/45', collapsed && 'md:hidden')}>
                {group.label}
              </p>
              <ul className="space-y-1">
                {group.items.map((item) => {
                  const Icon = item.icon as React.FC<{ className?: string }> | undefined;
                  const active =
                    item.href === '/dashboard'
                      ? pathname === '/dashboard'
                      : pathname === item.href || pathname.startsWith(item.href + '/');
                  return (
                    <li key={item.href}>
                      <Link
                        href={item.href}
                        onClick={onMobileClose}
                        className={cn(
                          'flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-all',
                          active
                            ? 'bg-white/15 text-white'
                            : 'text-white/70 hover:bg-white/8 hover:text-white',
                          collapsed && 'md:justify-center md:px-0',
                        )}
                        title={collapsed ? item.label : undefined}
                      >
                        {Icon ? <Icon className={cn('h-5 w-5 shrink-0', active && 'text-white')} /> : null}
                        <span className={cn('flex-1', collapsed && 'md:hidden')}>{item.label}</span>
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
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white/20 text-sm font-bold text-white">
              {user.firstName?.slice(0, 1).toUpperCase()}
            </div>
            <div className={cn('min-w-0 flex-1', collapsed && 'md:hidden')}>
              <p className="truncate text-sm font-semibold">{user.firstName} {user.lastName}</p>
              <p className="truncate text-xs text-white/60">{user.hospital?.name}</p>
            </div>
          </div>
          <div className="mt-3">
            <button
              type="button"
              onClick={logout}
              className={cn(
                'flex w-full items-center gap-2 rounded-lg px-3 py-2 text-sm text-white/70 transition-all hover:bg-white/10 hover:text-white',
                collapsed && 'md:justify-center md:px-0',
              )}
            >
              <LogOut className="h-4 w-4 shrink-0" />
              <span className={cn(collapsed && 'md:hidden')}>Sign out</span>
            </button>
          </div>
        </div>
      </aside>
    </>
  );
}

export function Header({
  user,
  badgeCount = 0,
  onMobileMenuClick,
}: {
  user: AuthUser;
  badgeCount?: number;
  onMobileMenuClick?: () => void;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const breadcrumb = pathname
    .split('/')
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1).replace(/-/g, ' '));

  return (
    <header className="fixed top-0 left-0 right-0 z-20 flex h-16 items-center justify-between border-b border-border bg-white px-4 shadow-soft sm:px-6">
      <div className="flex items-center gap-3">
        {onMobileMenuClick ? (
          <button
            type="button"
            onClick={onMobileMenuClick}
            className="rounded-lg p-2 text-primary-900 hover:bg-muted md:hidden"
            aria-label="Open navigation menu"
          >
            <Menu className="h-5 w-5" />
          </button>
        ) : null}
        <h1 className="truncate text-lg font-bold tracking-tight text-primary-900 sm:text-xl">
          {pathname === '/dashboard' ? 'Dashboard' : breadcrumb.length ? breadcrumb.slice(-2).join(' › ') : 'MedCore HMS'}
        </h1>
      </div>

      <div className="flex items-center gap-3">
        <Link
          href="/notifications"
          className="relative rounded-full bg-primary-900/10 p-2.5 text-primary-900 hover:bg-primary-900/15"
          title="Notifications"
        >
          <span className="sr-only">Notifications</span>
          <Bell className="h-5 w-5" />
          {badgeCount > 0 ? (
            <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-danger-600 px-1 text-[10px] font-bold text-white">
              {badgeCount > 9 ? '9+' : badgeCount}
            </span>
          ) : null}
        </Link>

        <DropdownMenu>
          <DropdownTrigger asChild>
            <button
              type="button"
              className="flex items-center gap-2 rounded-lg border border-border bg-white px-2.5 py-1.5 text-sm hover:border-primary-500 focus-visible:outline-none sm:px-3"
            >
              <span className="flex h-7 w-7 items-center justify-center rounded-full bg-primary-900 text-xs font-bold text-white">
                {user.firstName?.slice(0, 1).toUpperCase()}
              </span>
              <span className="hidden max-w-[110px] truncate text-sm font-semibold text-foreground sm:inline">
                {user.firstName} {user.lastName}
              </span>
            </button>
          </DropdownTrigger>
          <DropdownMenu.Content align="end" className="z-50 w-48 rounded-xl border border-border bg-white p-1.5 shadow-card">
            <DropdownMenuLabel className="px-2 py-1.5 text-xs text-muted-foreground">{user.role}</DropdownMenuLabel>
            <DropdownMenu.Item disabled className="cursor-default px-2 py-1 text-xs text-muted-foreground">
              {user.email}
            </DropdownMenu.Item>
            <DropdownMenuSeparator className="my-1 bg-border" />
            <DropdownMenuItem className="cursor-pointer rounded-lg px-2 py-1.5 text-sm hover:bg-muted" onSelect={() => router.push('/profile')}>
              Profile
            </DropdownMenuItem>
            <DropdownMenu.Separator className="my-1 bg-border" />
            <DropdownMenuItem
              className="cursor-pointer rounded-lg px-2 py-1.5 text-sm text-danger-600 hover:bg-danger/10"
              onSelect={() => performLogout(router)}
            >
              Sign out
            </DropdownMenuItem>
          </DropdownMenu.Content>
        </DropdownMenu>
      </div>
    </header>
  );
}

'use client';

import Link from 'next/link';
import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { Button, Card } from '@/components/ui/ui';
import { cn } from '@/lib/utils';

export { cn } from '@/lib/utils';
export { Button } from '@/components/ui/ui';

export function AuthShell({
  title,
  subtitle,
  children,
  footer,
}: {
  title: string;
  subtitle?: string;
  children: ReactNode;
  footer?: ReactNode;
}) {
  return (
    <div className="flex min-h-screen flex-col justify-center bg-background px-4 py-12 sm:px-6 lg:px-8">
      <div className="mx-auto flex w-full max-w-lg flex-col gap-6 lg:flex-row lg:gap-12">
        <div className="hidden flex-1 items-center justify-center lg:block">
          <div className="max-w-sm text-primary-900">
            <h2 className="text-4xl font-bold tracking-tight">MedCore HMS</h2>
            <p className="mt-4 text-lg text-muted-foreground">
              Clinical workflow made simple, secure and patient-first. Managing hospitals has never been this smooth.
            </p>
            <div className="mt-8 grid grid-cols-2 gap-4">
              {[
                ['Patient Records', 'Fast access to history & vitals'],
                ['Appointments', 'Smart calendar & reminders'],
                ['Billing & Payments', 'Receipts & exports'],
                ['Pharmacy', 'FIFO stock & alerts'],
              ].map(([title, desc]) => (
                <div key={title} className="rounded-2xl border border-border bg-white p-4 shadow-soft">
                  <p className="text-sm font-semibold text-primary-900">{title}</p>
                  <p className="mt-1 text-xs text-muted-foreground">{desc}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
        <div className="flex-1">
          <div className="flex items-center gap-3 px-2">
            <span className="text-2xl font-bold text-primary-900">MedCore HMS</span>
          </div>
          <Card className="mt-8 border-border shadow-card">
            <div className="border-b border-border px-6 pb-6 pt-6">
              <h1 className="text-2xl font-bold text-primary-900">{title}</h1>
              {subtitle ? <p className="mt-2 text-sm text-muted-foreground">{subtitle}</p> : null}
            </div>
            <div className="space-y-5 p-6">{children}</div>
          </Card>
          {footer ? <div className="mt-6 text-center text-sm text-muted-foreground">{footer}</div> : null}
        </div>
      </div>
    </div>
  );
}

export function AuthButton(props: ButtonHTMLAttributes<HTMLButtonElement>) {
  return <Button {...props} />;
}

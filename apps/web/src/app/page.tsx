'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useBootstrapped } from '@/lib/store';
import { Spinner } from '@/components/ui/ui';

export default function RootPage() {
  const router = useRouter();
  const { bootstrapped, user } = useBootstrapped();

  useEffect(() => {
    if (bootstrapped) {
      router.replace(user ? '/dashboard' : '/login');
    }
  }, [bootstrapped, user, router]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-background">
      <div className="flex flex-col items-center gap-3">
        <Spinner />
        <p className="text-sm text-muted-foreground">Loading MedCore HMS…</p>
      </div>
    </div>
  );
}

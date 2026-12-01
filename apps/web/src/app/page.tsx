'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAuthStore } from '@/lib/store';

export default function RootPage() {
  const router = useRouter();
  const { bootstrapped, user } = useAuthStore();
  useEffect(() => {
    if (bootstrapped) {
      router.replace(user ? '/dashboard' : '/auth/login');
    }
  }, [bootstrapped, user, router]);
  return null;
}

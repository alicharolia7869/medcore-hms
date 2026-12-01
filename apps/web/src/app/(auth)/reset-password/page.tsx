import { Suspense } from 'react';
import ResetPasswordForm from '@/components/reset-password-form';

export default async function ResetPasswordPage({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const params = await searchParams;
  return <ResetPasswordForm token={params.token ?? ''} />;
}

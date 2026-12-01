import { Suspense } from 'react';
import VerifyOtpForm from '@/components/verify-otp-form';

export default async function VerifyOtpPage({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const params = await searchParams;
  return <VerifyOtpForm email={params.email ?? ''} token={params.token ?? ''} />;
}

import VerifyOtpForm from '@/components/verify-otp-form';

export default async function VerifyEmailPage({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const params = await searchParams;
  return <VerifyOtpForm email={params.email ?? ''} token={params.code ?? params.token ?? ''} />;
}

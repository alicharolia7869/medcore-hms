'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { toast } from 'sonner';
import { api, extractApiError } from '@/lib/store';
import { AuthShell, Button } from '@/components/auth/auth-shell';
import { Mail, ArrowLeft } from 'lucide-react';

export default function VerifyOtpForm({ email, token }: { email: string; token: string }) {
  const router = useRouter();
  const [emailInput, setEmailInput] = useState(email || '');
  const [code, setCode] = useState(token || '');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError('');
    try {
      await api.post('/auth/verify-otp', {
        email: emailInput.trim().toLowerCase(),
        code: code.trim(),
      });
      toast.success('Email verified.');
      router.replace('/login');
    } catch (err: any) {
      setError(extractApiError(err, 'Invalid or expired code.'));
    } finally {
      setSubmitting(false);
    }
  };

  const resend = async () => {
    if (!emailInput.trim()) {
      setError('Enter your email address first.');
      return;
    }
    try {
      const res = await api.post('/auth/resend-verification', { email: emailInput.trim().toLowerCase() });
      toast.success(res.data?.devVerificationCode ? `Verification code: ${res.data.devVerificationCode}` : 'Verification code sent.');
    } catch (err: any) {
      toast.error(extractApiError(err, 'Unable to resend code.'));
    }
  };

  return (
    <AuthShell
      title="Verify email"
      subtitle={emailInput ? `Enter the 6-digit code sent to ${emailInput}` : 'Enter your email and 6-digit verification code'}
      footer={
        <Link href="/login" className="inline-flex items-center gap-1 font-medium text-primary-600 hover:underline">
          <ArrowLeft className="h-4 w-4" /> Back to sign in
        </Link>
      }
    >
      <form onSubmit={submit} className="space-y-4">
        {error ? <div className="rounded-xl border border-danger/20 bg-danger/5 px-3 py-2 text-sm text-danger-600">{error}</div> : null}
        <div>
          <label className="mb-1.5 block text-sm font-medium text-foreground">Email</label>
          <input
            type="email"
            required
            value={emailInput}
            onChange={(e) => setEmailInput(e.target.value)}
            placeholder="you@example.com"
            className="w-full rounded-xl border border-border bg-card py-2.5 px-3 text-sm text-foreground shadow-soft focus:border-primary-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-600/40"
          />
        </div>
        <div>
          <label className="mb-1.5 block text-sm font-medium text-foreground">Verification code</label>
          <div className="relative">
            <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <input
              required
              autoFocus
              name="code"
              maxLength={6}
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder="123456"
              className="w-full rounded-xl border border-border bg-card py-3 pl-9 pr-3 text-center font-mono text-sm text-foreground shadow-soft focus:border-primary-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-600/40"
            />
          </div>
        </div>
        <Button type="submit" variant="default" loading={submitting} className="w-full">
          Verify code
        </Button>
        <Button type="button" variant="outline" className="w-full" onClick={resend}>
          Resend verification code
        </Button>
      </form>
    </AuthShell>
  );
}

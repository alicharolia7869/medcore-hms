'use client';

import { useState } from 'react';
import { toast } from 'sonner';
import { api } from '@/lib/store';
import { AuthShell, Button } from '@/components/auth/auth-shell';
import { Mail, ArrowLeft } from 'lucide-react';

export default function VerifyOtpForm({ email, token }: { email: string; token: string }) {
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError('');
    try {
      await api.post('/auth/verify-otp', { email, token });
      toast.success('Email verified.');
      window.location.href = '/auth/login';
    } catch (error: any) {
      setError(error?.response?.data?.message || 'Invalid or expired code.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthShell title="Verify email" subtitle={email ? `Enter the code we sent to ${email}` : 'Enter the verification code'} footer={<Link href="/auth/login" className="font-medium text-primary-600 hover:underline"><ArrowLeft className="h-4 w-4 inline mr-1" />Back to sign in</Link>}>
      <form onSubmit={submit} className="space-y-4">
        {error ? <div className="rounded-xl border border-danger/20 bg-danger/5 px-3 py-2 text-sm text-danger-600">{error}</div> : null}
        <div>
          <label className="mb-1.5 block text-sm font-medium text-foreground">Verification code</label>
          <div className="relative">
            <Mail className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <input required autoFocus name="code" maxLength={6} value={code} onChange={(e) => setCode(e.target.value)} placeholder="123456"
              className="w-full rounded-xl border border-border bg-card py-3 pl-9 pr-3 font-mono text-center text-sm text-foreground shadow-soft focus:border-primary-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-600/40" />
          </div>
        </div>
        <Button type="submit" variant="default" loading={submitting} className="w-full">Verify code</Button>
      </form>
    </AuthShell>
  );
}

import Link from 'next/link';

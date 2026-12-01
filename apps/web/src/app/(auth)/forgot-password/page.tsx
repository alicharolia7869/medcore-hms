'use client';

import Link from 'next/link';
import { useState } from 'react';
import { toast } from 'sonner';
import { api } from '@/lib/store';
import { AuthShell, Button } from '@/components/auth/auth-shell';
import { Mail, ArrowLeft } from 'lucide-react';

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [done, setDone] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await api.post('/auth/forgot-password', { email: email.trim().toLowerCase() });
      toast.success(res.data?.message || 'Password reset email sent.');
      setDone(true);
    } catch (error: any) {
      toast.error(error?.response?.data?.message || 'We could not find that email address.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthShell title="Reset your password" subtitle="Enter your email and we'll send a recovery link">
      {done ? (
        <div className="rounded-xl border border-success/20 bg-success/10 px-4 py-3 text-sm text-success-700">
          A reset link has been sent to your email.
        </div>
      ) : (
        <form onSubmit={submit} className="space-y-4" noValidate>
          <div>
            <label className="mb-1.5 block text-sm font-medium text-foreground">Email</label>
            <div className="relative">
              <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <input
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="w-full rounded-xl border border-border bg-card py-2.5 pl-9 pr-3 text-sm text-foreground shadow-soft focus:border-primary-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-600/40"
              />
            </div>
          </div>
          <Button type="submit" variant="default" loading={submitting} className="w-full">
            Send recovery email
          </Button>
        </form>
      )}
      <Link href="/auth/login" className="inline-flex items-center gap-1 text-sm font-medium text-primary-600 hover:underline">
        <ArrowLeft className="h-4 w-4" /> Back to sign in
      </Link>
    </AuthShell>
  );
}

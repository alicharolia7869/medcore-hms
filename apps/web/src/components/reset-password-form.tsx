'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { toast } from 'sonner';
import { api, extractApiError } from '@/lib/store';
import { AuthShell, Button } from '@/components/auth/auth-shell';
import { ArrowLeft } from 'lucide-react';

export default function ResetPasswordForm({ token }: { token: string }) {
  const router = useRouter();
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError('');
    if (password !== confirm) {
      setError('Passwords do not match.');
      setSubmitting(false);
      return;
    }
    if (password.length < 8 || !/[A-Za-z]/.test(password) || !/[0-9]/.test(password)) {
      setError('Password must be at least 8 characters and include a letter and a number.');
      setSubmitting(false);
      return;
    }
    try {
      await api.post('/auth/reset-password', { password, token });
      toast.success('Password updated.');
      setDone(true);
      router.replace('/login');
    } catch (err: any) {
      setError(extractApiError(err, 'Unable to reset password. The token may be expired.'));
    } finally {
      setSubmitting(false);
    }
  };

  if (!token) {
    return (
      <AuthShell title="Reset password" subtitle="Invalid or missing reset token.">
        <div className="rounded-xl border border-danger/20 bg-danger/5 px-4 py-3 text-sm text-danger-600">
          Invalid or missing reset token. Please request a new reset link.
        </div>
        <Link href="/login" className="inline-flex items-center gap-1 text-sm font-medium text-primary-600 hover:underline">
          <ArrowLeft className="h-4 w-4" /> Sign in instead
        </Link>
      </AuthShell>
    );
  }

  return (
    <AuthShell
      title="Reset password"
      subtitle="Choose a new password"
      footer={
        <Link href="/login" className="font-medium text-primary-600 hover:underline">
          Already have an account? Sign in instead.
        </Link>
      }
    >
      {done ? (
        <div className="rounded-xl border border-success/20 bg-success/10 px-4 py-3 text-sm text-success-700">
          Password updated. You can sign in now.
        </div>
      ) : (
        <form onSubmit={submit} className="space-y-4" noValidate>
          {error ? <div className="rounded-xl border border-danger/20 bg-danger/5 px-3 py-2 text-sm text-danger-600">{error}</div> : null}
          <div>
            <label className="mb-1.5 block text-sm font-medium text-foreground">New password</label>
            <input
              required
              minLength={8}
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full rounded-xl border border-border bg-card py-2.5 px-3 text-sm text-foreground shadow-soft focus:border-primary-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-600/40"
            />
          </div>
          <div>
            <label className="mb-1.5 block text-sm font-medium text-foreground">Confirm password</label>
            <input
              required
              minLength={8}
              type="password"
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
              className="w-full rounded-xl border border-border bg-card py-2.5 px-3 text-sm text-foreground shadow-soft focus:border-primary-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-600/40"
            />
          </div>
          <Button type="submit" variant="default" loading={submitting} className="w-full">
            Reset password
          </Button>
        </form>
      )}
    </AuthShell>
  );
}

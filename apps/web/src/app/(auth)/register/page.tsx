'use client';

import Link from 'next/link';
import { useState } from 'react';
import { toast } from 'sonner';
import { api } from '@/lib/store';
import { AuthShell, Button } from '@/components/auth/auth-shell';
import { ArrowLeft, Mail, ShieldCheck } from 'lucide-react';

export default function RegisterPage() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [hospitalId, setHospitalId] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [devCode, setDevCode] = useState<string | null>(null);
  const [verified, setVerified] = useState(false);
  const role = 'HOSPITAL_ADMIN';

  const validEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
  const passwordStrong = password.length >= 8;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError('');
    if (!validEmail) { setError('Enter a valid email address.'); setSubmitting(false); return; }
    if (!passwordStrong) { setError('Password must be at least 8 characters.'); setSubmitting(false); return; }
    if (password !== confirm) { setError('Passwords do not match.'); setSubmitting(false); return; }
    try {
      const res = await api.post('/auth/register', {
        email: email.trim().toLowerCase(),
        password,
        firstName: firstName.trim(),
        lastName: lastName.trim(),
        role,
        hospitalId: role === 'HOSPITAL_ADMIN' || role === 'SUPER_ADMIN' ? hospitalId.trim() || undefined : undefined,
      });
      toast.success('Account created.');
      if (res.data?.devVerificationCode) {
        setDevCode(res.data.devVerificationCode);
      }
      setVerified(true);
    } catch (error: any) {
      setError(error?.response?.data?.message || 'Unable to create the account.');
    } finally {
      setSubmitting(false);
    }
  };

  if (verified) {
    return (
      <AuthShell
        title="Account created"
        subtitle={devCode ? `Your development OTP is ${devCode}` : 'An email has been sent to your inbox.'}
        footer="You can sign in once email verification is complete."
      >
        <Link href="/auth/login" className="text-sm font-medium text-primary-600 hover:underline">Sign in now</Link>
      </AuthShell>
    );
  }

  return (
    <AuthShell
      title="Create your account"
      subtitle="Create a new account and start using MedCore HMS"
      footer={<Link href="/auth/login" className="font-medium text-primary-600 hover:underline">Already have an account? Sign in.</Link>}
    >
      <form onSubmit={submit} className="space-y-4" noValidate>
        {error ? <div className="rounded-xl border border-danger/20 bg-danger/5 px-3 py-2 text-sm text-danger-600">{error}</div> : null}
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1.5 block text-sm font-medium text-foreground">First name</label>
            <input required value={firstName} onChange={(e) => setFirstName(e.target.value)} placeholder="Alice"
              className="w-full rounded-xl border border-border bg-card py-2.5 px-3 text-sm text-foreground shadow-soft focus:border-primary-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-600/40" />
          </div>
          <div>
            <label className="mb-1.5 block text-sm font-medium text-foreground">Last name</label>
            <input required value={lastName} onChange={(e) => setLastName(e.target.value)} placeholder="Example"
              className="w-full rounded-xl border border-border bg-card py-2.5 px-3 text-sm text-foreground shadow-soft focus:border-primary-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-600/40" />
          </div>
          {role === 'HOSPITAL_ADMIN' && (
            <div className="sm:col-span-2">
              <label className="mb-1.5 block text-sm font-medium text-foreground">Hospital code</label>
              <div className="relative">
                <ShieldCheck className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <input required value={hospitalId} onChange={(e) => setHospitalId(e.target.value.trim().toUpperCase())} placeholder="GHM-..."
                  className="w-full rounded-xl border border-border bg-card py-2.5 pl-9 pr-3 text-sm text-foreground shadow-soft focus:border-primary-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-600/40" />
              </div>
            </div>
          )}
          <div className="sm:col-span-2">
            <label className="mb-1.5 block text-sm font-medium text-foreground">Email</label>
            <div className="relative">
              <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com"
                className="w-full rounded-xl border border-border bg-card py-2.5 pl-9 pr-3 text-sm text-foreground shadow-soft focus:border-primary-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-600/40" />
            </div>
          </div>
          <div>
            <label className="mb-1.5 block text-sm font-medium text-foreground">Password</label>
            <input type="password" required minLength={8} value={password} onChange={(e) => setPassword(e.target.value)} placeholder="At least 8 characters"
              className="w-full rounded-xl border border-border bg-card py-2.5 px-3 text-sm text-foreground shadow-soft focus:border-primary-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-600/40" />
          </div>
          <div>
            <label className="mb-1.5 block text-sm font-medium text-foreground">Confirm password</label>
            <input type="password" required minLength={8} value={confirm} onChange={(e) => setConfirm(e.target.value)}
              className="w-full rounded-xl border border-border bg-card py-2.5 px-3 text-sm text-foreground shadow-soft focus:border-primary-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-600/40" />
          </div>
        </div>
        <Button type="submit" variant="default" loading={submitting} className="w-full">
          Create account
        </Button>
      </form>
    </AuthShell>
  );
}

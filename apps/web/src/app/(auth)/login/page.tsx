'use client';

import Link from 'next/link';
import { useState } from 'react';
import { toast } from 'sonner';
import { api } from '@/lib/store';
import { AuthShell, Button } from '@/components/auth/auth-shell';
import { useAuthStore } from '@/lib/store';
import { useRouter } from 'next/navigation';
import { Lock, Mail, ShieldCheck, Eye, EyeOff, ArrowLeft } from 'lucide-react';

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError('');
    try {
      const res = await api.post('/auth/login', { email: email.trim().toLowerCase(), password }, { withCredentials: true });
      useAuthStore.getState().setTokens(res.data.accessToken, res.data.user);
      toast.success(`Welcome back, ${res.data.user.firstName}!`);
      router.push('/dashboard');
    } catch (error: any) {
      setError(error?.response?.data?.message || 'Unable to sign in. Please check your credentials.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthShell
      title="Sign in to MedCore HMS"
      subtitle="Sign in with your hospital credentials"
      footer={<Link href="/auth/forgot-password" className="font-medium text-primary-600 hover:underline">Forgot password?</Link>}
    >
      <form onSubmit={submit} className="space-y-4" noValidate>
        {error ? (
          <div className="rounded-xl border border-danger/30 bg-danger/5 px-3 py-2 text-sm text-danger-700">{error}</div>
        ) : null}
        <div>
          <label className="mb-1.5 block text-sm font-medium text-foreground">Email or patient code</label>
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
        <div>
          <label className="mb-1.5 block text-sm font-medium text-foreground">Password</label>
          <div className="relative">
            <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <input
              type={showPassword ? 'text' : 'password'}
              required
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full rounded-xl border border-border bg-card py-2.5 pl-9 pr-11 text-sm text-foreground shadow-soft focus:border-primary-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-600/40"
            />
            <button type="button" onClick={() => setShowPassword((v) => !v)} className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground">
              {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>
        </div>
        <Button type="submit" variant="default" loading={submitting} className="w-full">
          Sign in
        </Button>
      </form>
      <div className="relative">
        <hr className="border-border" />
        <span className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 bg-background px-3 text-xs text-muted-foreground">Or</span>
      </div>
      <Button asChild variant="outline" className="w-full">
        <Link href="/auth/register" className="flex items-center justify-center gap-2 py-2.5 text-sm">
          <ShieldCheck className="h-4 w-4" /> Create a new account
        </Link>
      </Button>
      <div className="pt-2 text-center">
        <p className="text-xs text-muted-foreground">Demo accounts are documented in DEMO_CREDENTIALS.md for local development.</p>
      </div>
      <Link href="/" className="mt-2 inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground">
        <ArrowLeft className="h-3.5 w-3.5" /> Back to home
      </Link>
    </AuthShell>
  );
}

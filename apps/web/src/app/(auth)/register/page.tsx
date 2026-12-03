'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { api, extractApiError, useAuthStore } from '@/lib/store';
import { AuthShell, Button } from '@/components/auth/auth-shell';
import { Building2, Mail, Phone, UserCheck } from 'lucide-react';

interface PublicHospital {
  id: string;
  name: string;
  slug: string;
  code: string;
}

export default function RegisterPage() {
  const router = useRouter();
  const [accountType, setAccountType] = useState<'hospital' | 'patient'>('hospital');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [hospitalName, setHospitalName] = useState('');
  const [hospitalSlug, setHospitalSlug] = useState('');
  const [dateOfBirth, setDateOfBirth] = useState('');
  const [gender, setGender] = useState<'MALE' | 'FEMALE' | 'OTHER'>('MALE');
  const [hospitals, setHospitals] = useState<PublicHospital[]>([]);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [devCode, setDevCode] = useState<string | null>(null);
  const [created, setCreated] = useState(false);

  useEffect(() => {
    api
      .get('/auth/hospitals/public')
      .then((res) => {
        const list = Array.isArray(res.data) ? res.data : [];
        setHospitals(list);
        if (list.length > 0) setHospitalSlug(list[0].slug);
      })
      .catch(() => {});
  }, []);

  const validEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
  const passwordValid = password.length >= 8 && /[A-Za-z]/.test(password) && /[0-9]/.test(password);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError('');
    if (!firstName.trim() || !lastName.trim()) {
      setError('First and last name are required.');
      setSubmitting(false);
      return;
    }
    if (!validEmail) {
      setError('Enter a valid email address.');
      setSubmitting(false);
      return;
    }
    if (phone.trim().length < 6) {
      setError('Enter a valid phone number (at least 6 characters).');
      setSubmitting(false);
      return;
    }
    if (!passwordValid) {
      setError('Password must be at least 8 characters and include a letter and a number.');
      setSubmitting(false);
      return;
    }
    if (password !== confirm) {
      setError('Passwords do not match.');
      setSubmitting(false);
      return;
    }
    if (accountType === 'hospital' && hospitalName.trim().length < 2) {
      setError('Hospital name is required.');
      setSubmitting(false);
      return;
    }
    if (accountType === 'patient' && (!hospitalSlug || !dateOfBirth)) {
      setError('Select a hospital and enter your date of birth.');
      setSubmitting(false);
      return;
    }

    try {
      const payload =
        accountType === 'hospital'
          ? {
              accountType: 'hospital',
              firstName: firstName.trim(),
              lastName: lastName.trim(),
              email: email.trim().toLowerCase(),
              phone: phone.trim(),
              password,
              hospitalName: hospitalName.trim(),
            }
          : {
              accountType: 'patient',
              firstName: firstName.trim(),
              lastName: lastName.trim(),
              email: email.trim().toLowerCase(),
              phone: phone.trim(),
              password,
              hospitalSlug,
              dateOfBirth,
              gender,
            };

      const res = await api.post('/auth/register', payload, { withCredentials: true });
      if (res.data?.accessToken && res.data?.user) {
        useAuthStore.getState().setTokens(res.data.accessToken, res.data.user);
      }
      toast.success(res.data?.message || 'Account created.');
      if (res.data?.devVerificationCode) {
        setDevCode(res.data.devVerificationCode);
      }
      setCreated(true);
    } catch (err: any) {
      setError(extractApiError(err, 'Unable to create the account.'));
    } finally {
      setSubmitting(false);
    }
  };

  if (created) {
    return (
      <AuthShell
        title="Account created"
        subtitle={devCode ? `Your development verification code is ${devCode}` : 'Check your inbox for a 6-digit verification code.'}
        footer="You can verify your email now or go straight to your dashboard."
      >
        <div className="flex flex-col gap-3">
          <Button
            variant="default"
            className="w-full"
            onClick={() => router.push(`/verify-otp?email=${encodeURIComponent(email.trim().toLowerCase())}`)}
          >
            Verify email with code
          </Button>
          <Button variant="outline" className="w-full" onClick={() => router.push('/dashboard')}>
            Continue to dashboard
          </Button>
          <Link href="/login" className="text-center text-sm font-medium text-primary-600 hover:underline">
            Sign in with another account
          </Link>
        </div>
      </AuthShell>
    );
  }

  return (
    <AuthShell
      title="Create your account"
      subtitle="Register a hospital or create a patient portal account"
      footer={<Link href="/login" className="font-medium text-primary-600 hover:underline">Already have an account? Sign in.</Link>}
    >
      <div className="grid grid-cols-2 gap-2 rounded-xl bg-muted/70 p-1">
        <button
          type="button"
          onClick={() => setAccountType('hospital')}
          className={`flex items-center justify-center gap-2 rounded-lg py-2 text-xs font-semibold transition-all ${
            accountType === 'hospital' ? 'bg-white text-primary-900 shadow-soft' : 'text-muted-foreground'
          }`}
        >
          <Building2 className="h-3.5 w-3.5" /> Hospital
        </button>
        <button
          type="button"
          onClick={() => setAccountType('patient')}
          className={`flex items-center justify-center gap-2 rounded-lg py-2 text-xs font-semibold transition-all ${
            accountType === 'patient' ? 'bg-white text-primary-900 shadow-soft' : 'text-muted-foreground'
          }`}
        >
          <UserCheck className="h-3.5 w-3.5" /> Patient
        </button>
      </div>

      <form onSubmit={submit} className="space-y-4" noValidate>
        {error ? <div className="rounded-xl border border-danger/20 bg-danger/5 px-3 py-2 text-sm text-danger-600">{error}</div> : null}
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1.5 block text-sm font-medium text-foreground">First name</label>
            <input
              required
              value={firstName}
              onChange={(e) => setFirstName(e.target.value)}
              placeholder="Alice"
              className="w-full rounded-xl border border-border bg-card py-2.5 px-3 text-sm text-foreground shadow-soft focus:border-primary-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-600/40"
            />
          </div>
          <div>
            <label className="mb-1.5 block text-sm font-medium text-foreground">Last name</label>
            <input
              required
              value={lastName}
              onChange={(e) => setLastName(e.target.value)}
              placeholder="Example"
              className="w-full rounded-xl border border-border bg-card py-2.5 px-3 text-sm text-foreground shadow-soft focus:border-primary-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-600/40"
            />
          </div>

          {accountType === 'hospital' ? (
            <div className="sm:col-span-2">
              <label className="mb-1.5 block text-sm font-medium text-foreground">Hospital name</label>
              <div className="relative">
                <Building2 className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <input
                  required
                  value={hospitalName}
                  onChange={(e) => setHospitalName(e.target.value)}
                  placeholder="City General Hospital"
                  className="w-full rounded-xl border border-border bg-card py-2.5 pl-9 pr-3 text-sm text-foreground shadow-soft focus:border-primary-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-600/40"
                />
              </div>
            </div>
          ) : (
            <>
              <div className="sm:col-span-2">
                <label className="mb-1.5 block text-sm font-medium text-foreground">Hospital</label>
                <select
                  value={hospitalSlug}
                  onChange={(e) => setHospitalSlug(e.target.value)}
                  className="w-full rounded-xl border border-border bg-card py-2.5 px-3 text-sm text-foreground shadow-soft focus:border-primary-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-600/40"
                >
                  {hospitals.length === 0 ? <option value="">No verified hospitals available</option> : null}
                  {hospitals.map((h) => (
                    <option key={h.id} value={h.slug}>
                      {h.name} ({h.code})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1.5 block text-sm font-medium text-foreground">Date of birth</label>
                <input
                  type="date"
                  required
                  value={dateOfBirth}
                  onChange={(e) => setDateOfBirth(e.target.value)}
                  className="w-full rounded-xl border border-border bg-card py-2.5 px-3 text-sm text-foreground shadow-soft focus:border-primary-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-600/40"
                />
              </div>
              <div>
                <label className="mb-1.5 block text-sm font-medium text-foreground">Gender</label>
                <select
                  value={gender}
                  onChange={(e) => setGender(e.target.value as 'MALE' | 'FEMALE' | 'OTHER')}
                  className="w-full rounded-xl border border-border bg-card py-2.5 px-3 text-sm text-foreground shadow-soft focus:border-primary-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-600/40"
                >
                  <option value="MALE">Male</option>
                  <option value="FEMALE">Female</option>
                  <option value="OTHER">Other</option>
                </select>
              </div>
            </>
          )}

          <div>
            <label className="mb-1.5 block text-sm font-medium text-foreground">Email</label>
            <div className="relative">
              <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="w-full rounded-xl border border-border bg-card py-2.5 pl-9 pr-3 text-sm text-foreground shadow-soft focus:border-primary-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-600/40"
              />
            </div>
          </div>
          <div>
            <label className="mb-1.5 block text-sm font-medium text-foreground">Phone</label>
            <div className="relative">
              <Phone className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <input
                type="tel"
                required
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="9876543210"
                className="w-full rounded-xl border border-border bg-card py-2.5 pl-9 pr-3 text-sm text-foreground shadow-soft focus:border-primary-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-600/40"
              />
            </div>
          </div>
          <div>
            <label className="mb-1.5 block text-sm font-medium text-foreground">Password</label>
            <input
              type="password"
              required
              minLength={8}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="8+ chars, letter & number"
              className="w-full rounded-xl border border-border bg-card py-2.5 px-3 text-sm text-foreground shadow-soft focus:border-primary-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-600/40"
            />
          </div>
          <div>
            <label className="mb-1.5 block text-sm font-medium text-foreground">Confirm password</label>
            <input
              type="password"
              required
              minLength={8}
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
              className="w-full rounded-xl border border-border bg-card py-2.5 px-3 text-sm text-foreground shadow-soft focus:border-primary-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-600/40"
            />
          </div>
        </div>
        <Button type="submit" variant="default" loading={submitting} className="w-full">
          Create account
        </Button>
      </form>
    </AuthShell>
  );
}

'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { ArrowRight, Building2, LockKeyhole, LogIn, Mail, Sparkles } from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { demoMode, supabaseConfigured, useAuth } from '@/lib/auth';
import { AuthBackdrop, AuthIllustration } from '@/components/AuthIllustration';
import { FinoraLogo } from '@/components/FinoraLogo';
import { SidebarFinanceIcon } from '@/components/FinanceIcons';
import { Alert, PasswordInput, Spinner } from '@/components/ui';

interface DevAccount {
  companyId: string;
  companyName: string;
  isDemo: boolean;
  email: string;
  fullName: string;
  role: string;
}

const schema = z.object({
  email: z.string().trim().email('Enter a valid email address'),
  password: z.string().min(6, 'Password must be at least 6 characters'),
});
type FormValues = z.infer<typeof schema>;

export default function LoginPage() {
  const { me, ready, signIn, demoSignIn } = useAuth();
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [remember, setRemember] = useState(true);
  const [demoLoading, setDemoLoading] = useState<string | null>(null);
  const [devAccounts, setDevAccounts] = useState<DevAccount[]>([]);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: { email: '', password: '' },
  });

  useEffect(() => {
    if (!demoMode) return;
    apiFetch<{ data: DevAccount[] }>('/api/auth/dev-accounts')
      .then((res) => setDevAccounts(res.data))
      .catch(() => undefined);
  }, []);

  async function onSubmit(values: FormValues) {
    setError(null);
    try {
      await signIn(values.email, values.password);
      router.replace('/dashboard');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not sign in');
    }
  }

  async function onDemo(email?: string) {
    setError(null);
    setDemoLoading(email ?? 'demo');
    try {
      await demoSignIn(email);
      router.replace('/dashboard');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not open the workspace');
    } finally {
      setDemoLoading(null);
    }
  }

  return (
    <AuthBackdrop>
      <div className="mx-auto grid min-h-screen max-w-6xl items-center gap-12 px-4 py-10 sm:px-8 lg:grid-cols-[1.08fr_440px]">
        {/* Left neon FinTech brand showcase */}
        <div className="hidden flex-col items-center text-center lg:flex">
          <Link href="/" className="transition hover:scale-[1.03]">
            <FinoraLogo variant="dark" size="lg" />
          </Link>

          <h1 className="mt-7 text-[36px] font-extrabold leading-[1.15] tracking-tight text-white drop-shadow-[0_4px_20px_rgba(29,116,255,0.35)]">
            Smarter Finance.
            <br />
            <span className="bg-gradient-to-r from-[#E0F2FE] via-[#38BDF8] to-[#60A5FA] bg-clip-text text-transparent">
              Stronger Business.
            </span>
          </h1>

          <div className="mt-5 w-full">
            <AuthIllustration mode="login" />
          </div>

          <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
            <span className="inline-flex items-center gap-2 rounded-full border border-sky-400/35 bg-white/[0.08] px-3.5 py-1.5 text-[12px] font-semibold text-white shadow-[0_8px_24px_-8px_rgba(56,189,248,0.35)] backdrop-blur-md">
              <span className="flex h-5 w-5 items-center justify-center rounded-full bg-[#1D74FF]/35">
                <SidebarFinanceIcon name="journal" active className="h-3.5 w-3.5" />
              </span>
              Double-Entry Ledger
            </span>
            <span className="inline-flex items-center gap-2 rounded-full border border-sky-400/35 bg-white/[0.08] px-3.5 py-1.5 text-[12px] font-semibold text-white shadow-[0_8px_24px_-8px_rgba(56,189,248,0.35)] backdrop-blur-md">
              <span className="flex h-5 w-5 items-center justify-center rounded-full bg-[#1D74FF]/35">
                <SidebarFinanceIcon name="invoices" active className="h-3.5 w-3.5" />
              </span>
              GST Tax Invoicing
            </span>
            <span className="inline-flex items-center gap-2 rounded-full border border-sky-400/35 bg-white/[0.08] px-3.5 py-1.5 text-[12px] font-semibold text-white shadow-[0_8px_24px_-8px_rgba(56,189,248,0.35)] backdrop-blur-md">
              <span className="flex h-5 w-5 items-center justify-center rounded-full bg-[#1D74FF]/35">
                <SidebarFinanceIcon name="reports" active className="h-3.5 w-3.5" />
              </span>
              Live Financial Reports
            </span>
          </div>
        </div>

        {/* Floating luminous login card */}
        <div className="mx-auto w-full max-w-[440px]">
          <div className="relative overflow-hidden rounded-[28px] border border-sky-200/80 bg-white/95 p-7 shadow-[0_0_55px_-12px_rgba(56,189,248,0.45),0_32px_75px_-20px_rgba(2,12,38,0.75)] backdrop-blur-md sm:p-9">
            <div className="pointer-events-none absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-[#0D66F5] via-[#38BDF8] to-[#1D74FF]" />
            <div className="flex justify-center">
              <Link href="/">
                <FinoraLogo size="sm" />
              </Link>
            </div>

            <div className="mt-5 text-center">
              <h2 className="text-[24px] font-extrabold tracking-tight text-[#081C42]">Welcome Back!</h2>
              <p className="mt-1 text-xs font-medium text-slate-500">Sign in to continue to your account</p>
            </div>

            {ready && me && (
              <Link
                href={me.company.onboardingStatus === 'completed' ? '/dashboard' : '/onboarding'}
                className="mt-4 flex items-center justify-between gap-2 rounded-xl border border-[#BFD8FF] bg-[#F0F7FF] px-3.5 py-2.5 text-left transition hover:border-[#0066FF] hover:bg-[#E5F0FF]"
              >
                <div className="min-w-0">
                  <p className="truncate text-xs font-bold text-[#081C42]">Continue as {me.company.name}</p>
                  <p className="truncate text-[10.5px] text-slate-600">{me.user.email}</p>
                </div>
                <span className="inline-flex shrink-0 items-center gap-1 text-[11px] font-bold text-[#0066FF]">
                  Open <ArrowRight className="h-3.5 w-3.5" />
                </span>
              </Link>
            )}

            <form onSubmit={handleSubmit(onSubmit)} className="mt-6 space-y-3.5" noValidate>
              <div>
                <div className="relative">
                  <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    id="email"
                    className="input pl-10 !bg-[#F8FAFD]"
                    type="email"
                    placeholder="Email Address"
                    autoComplete="email"
                    {...register('email')}
                  />
                </div>
                {errors.email && <p className="mt-1 text-xs text-red-600">{errors.email.message}</p>}
              </div>

              <div>
                <div className="relative">
                  <LockKeyhole className="pointer-events-none absolute left-3.5 top-1/2 z-10 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <PasswordInput
                    id="password"
                    className="pl-10 !bg-[#F8FAFD]"
                    placeholder="Password"
                    autoComplete="current-password"
                    {...register('password')}
                  />
                </div>
                {errors.password && <p className="mt-1 text-xs text-red-600">{errors.password.message}</p>}
              </div>

              <div className="flex items-center justify-between pt-0.5 text-xs">
                <label className="inline-flex cursor-pointer items-center gap-2 font-medium text-slate-600">
                  <input
                    type="checkbox"
                    checked={remember}
                    onChange={(e) => setRemember(e.target.checked)}
                    className="h-4 w-4 rounded border-slate-300 text-[#0066FF] focus:ring-[#0066FF]"
                  />
                  Remember Me
                </label>
                <Link href="/forgot-password" className="font-semibold text-[#0066FF] hover:underline">
                  Forgot Password?
                </Link>
              </div>

              {error && <Alert>{error}</Alert>}

              <button
                type="submit"
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#0048C8] via-[#0D66F5] to-[#2388FF] px-5 py-3 text-sm font-bold text-white shadow-[0_12px_28px_-6px_rgba(13,102,245,0.58)] transition hover:-translate-y-0.5 hover:brightness-105 disabled:opacity-50"
                disabled={isSubmitting || !supabaseConfigured}
              >
                {isSubmitting ? <Spinner /> : <LogIn className="h-4 w-4" />}
                Login
              </button>
            </form>

            {demoMode && (
              <div className="mt-5">
                <div className="my-4 flex items-center gap-3">
                  <div className="h-px flex-1 bg-slate-200" />
                  <span className="text-[11px] font-medium text-slate-400">or</span>
                  <div className="h-px flex-1 bg-slate-200" />
                </div>

                {devAccounts.filter((a) => !a.isDemo).length > 0 && (
                  <div className="mb-2.5 space-y-1.5">
                    {devAccounts
                      .filter((a) => !a.isDemo)
                      .map((acc) => (
                        <button
                          key={acc.companyId}
                          type="button"
                          onClick={() => onDemo(acc.email)}
                          disabled={demoLoading !== null}
                          className="flex w-full items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2 text-left transition hover:border-[#0066FF] hover:bg-blue-50/50"
                        >
                          <div className="flex min-w-0 items-center gap-2">
                            <Building2 className="h-4 w-4 shrink-0 text-[#0066FF]" />
                            <div className="min-w-0">
                              <p className="truncate text-xs font-bold text-[#081C42]">{acc.companyName}</p>
                              <p className="truncate text-[10px] text-slate-500">{acc.email}</p>
                            </div>
                          </div>
                          <span className="inline-flex shrink-0 items-center gap-1 text-[11px] font-bold text-[#0066FF]">
                            {demoLoading === acc.email ? <Spinner className="h-3.5 w-3.5" /> : <>Open <ArrowRight className="h-3 w-3" /></>}
                          </span>
                        </button>
                      ))}
                  </div>
                )}

                <button
                  type="button"
                  onClick={() => onDemo()}
                  className="flex w-full items-center justify-center gap-2 rounded-xl border border-blue-200 bg-blue-50/50 px-4 py-2.5 text-xs font-bold text-[#081C42] transition hover:border-[#0066FF] hover:bg-blue-50"
                  disabled={demoLoading !== null}
                >
                  {demoLoading === 'demo' ? <Spinner /> : <Sparkles className="h-3.5 w-3.5 text-[#0066FF]" />}
                  Open Demo Workspace
                </button>
              </div>
            )}

            <p className="mt-5 text-center text-xs text-slate-500">
              Don&apos;t have an account?{' '}
              <Link href="/register" className="font-bold text-[#0066FF] hover:underline">
                Register Company
              </Link>
            </p>
          </div>

          <p className="mt-5 text-center text-[11.5px] font-medium text-sky-200/80">© 2026 FINORA. All Rights Reserved.</p>
        </div>
      </div>
    </AuthBackdrop>
  );
}

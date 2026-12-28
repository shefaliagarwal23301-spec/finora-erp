'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { ArrowRight, Building2, Phone, Sparkles, X } from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { demoMode, supabaseConfigured, useAuth } from '@/lib/auth';
import { FinoraMark } from '@/components/FinoraLogo';
import { Alert, PasswordInput, Spinner } from '@/components/ui';

interface DevAccount {
  companyId: string;
  companyName: string;
  isDemo: boolean;
  email: string;
  fullName: string;
  role: string;
}

type LegalDocKey = 'terms' | 'privacy' | 'cookies';

const LEGAL_DOCS: Record<LegalDocKey, { title: string; body: string[] }> = {
  terms: {
    title: 'Terms & Conditions',
    body: [
      'FINORA Financial Management ERP provides multi-company double-entry accounting, GST invoicing, and real-time financial reporting for authorized business workspaces.',
      'Company Administrators are responsible for user access permissions, fiscal year configuration, and statutory verification of posted vouchers and tax invoices.',
    ],
  },
  privacy: {
    title: 'Privacy Policy',
    body: [
      'FINORA isolates every organization using PostgreSQL Row-Level Security (RLS). Credentials are managed exclusively by encrypted authentication tokens and never stored in plaintext.',
      'Uploaded company logos, profile avatars, and ledger records remain private to authorized members of your workspace.',
    ],
  },
  cookies: {
    title: 'Cookies Policy',
    body: [
      'FINORA uses essential browser storage only to maintain your active authentication session and Remember Me preference across workspace refreshes.',
      'No third-party advertising or cross-site tracking cookies are used.',
    ],
  },
};

const schema = z.object({
  identifier: z.string().trim().min(2, 'Enter your email, phone number, username, or user ID'),
  password: z.string().min(6, 'Password must be at least 6 characters'),
});
type FormValues = z.infer<typeof schema>;

export default function LoginPage() {
  const { me, ready, signIn, signInWithOAuth, demoSignIn } = useAuth();
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);
  const [remember, setRemember] = useState(true);
  const [phoneFocused, setPhoneFocused] = useState(false);
  const [oauthLoading, setOauthLoading] = useState<string | null>(null);
  const [demoLoading, setDemoLoading] = useState<string | null>(null);
  const [devAccounts, setDevAccounts] = useState<DevAccount[]>([]);
  const [legalDoc, setLegalDoc] = useState<LegalDocKey | null>(null);
  const identifierInputRef = useRef<HTMLInputElement | null>(null);

  const {
    register,
    handleSubmit,
    setFocus,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: { identifier: '', password: '' },
  });

  const identifierReg = register('identifier');

  useEffect(() => {
    if (!demoMode) return;
    apiFetch<{ data: DevAccount[] }>('/api/auth/dev-accounts')
      .then((res) => setDevAccounts(res.data))
      .catch(() => undefined);
  }, []);

  async function onSubmit(values: FormValues) {
    setError(null);
    setInfoMsg(null);
    try {
      await signIn(values.identifier, values.password, remember);
      router.replace('/dashboard');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not sign in');
    }
  }

  async function onDemo(email?: string) {
    setError(null);
    setInfoMsg(null);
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

  function handlePhoneIconClick() {
    setError(null);
    setPhoneFocused(true);
    setInfoMsg('Enter your registered 10-digit mobile number and password above to log in.');
    setFocus('identifier');
    identifierInputRef.current?.focus();
  }

  async function handleSocialLogin(provider: 'google' | 'apple' | 'facebook') {
    setError(null);
    setInfoMsg(null);
    setOauthLoading(provider);
    try {
      await signInWithOAuth(provider);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not start social sign-in');
    } finally {
      setOauthLoading(null);
    }
  }

  return (
    <div className="min-h-screen bg-[#EEF2F6] px-4 py-8 sm:px-6 flex flex-col items-center justify-center">
      {/* Clean White Login Card */}
      <main className="w-full max-w-[460px] rounded-[24px] border border-slate-200/90 bg-white px-6 py-7 shadow-[0_18px_50px_-16px_rgba(11,31,58,0.14)] sm:px-9 sm:py-8">
        {/* Top FINORA Brand Lockup */}
        <div className="flex items-center justify-between gap-3">
          <Link href="/" className="inline-flex items-center gap-2.5 group">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl border border-[#CFE2FF] bg-gradient-to-br from-[#F4F8FF] to-[#E5F0FF] shadow-xs transition group-hover:scale-105">
              <FinoraMark className="h-6 w-6" />
            </span>
            <div className="leading-none">
              <div className="flex items-start">
                <span className="text-[18px] font-black tracking-[0.14em] text-[#061C42]">FINORA</span>
                <span className="ml-0.5 text-[9px] font-extrabold text-[#0D47E3]">™</span>
              </div>
              <p className="mt-0.5 text-[10.5px] font-semibold tracking-wide text-slate-500">
                Financial Management ERP
              </p>
            </div>
          </Link>
        </div>

        {/* Main Heading */}
        <div className="mt-6">
          <h1 className="text-[24px] sm:text-[26px] font-bold tracking-tight text-[#081C42]">
            Login to Your Account
          </h1>
        </div>

        {/* Active Session Quick Return */}
        {ready && me && (
          <Link
            href={me.company.onboardingStatus === 'completed' ? '/dashboard' : '/onboarding'}
            className="mt-4 flex items-center justify-between gap-2 rounded-xl border border-[#BFD8FF] bg-[#F3F8FF] px-3.5 py-2.5 text-left transition hover:border-[#0D47E3] hover:bg-[#EAF2FF]"
          >
            <div className="min-w-0">
              <p className="truncate text-xs font-bold text-[#081C42]">Continue as {me.company.name}</p>
              <p className="truncate text-[11px] text-slate-500">{me.user.email}</p>
            </div>
            <span className="inline-flex shrink-0 items-center gap-1 text-xs font-bold text-[#0D47E3]">
              Open <ArrowRight className="h-3.5 w-3.5" />
            </span>
          </Link>
        )}

        {/* Login Form */}
        <form onSubmit={handleSubmit(onSubmit)} className="mt-6 space-y-4" noValidate>
          {/* Email / Phone / Username */}
          <div>
            <label htmlFor="identifier" className="mb-1.5 block text-[12.5px] font-semibold text-[#0F172A]">
              Email, Phone or Username <span className="text-red-500">*</span>
            </label>
            <input
              id="identifier"
              type="text"
              autoComplete="username"
              placeholder={
                phoneFocused
                  ? 'Enter Registered 10-Digit Mobile Number'
                  : 'Enter Email, Phone Number, Username or User ID'
              }
              className="w-full rounded-xl border border-transparent bg-[#EDF1F6] px-4 py-3 text-[13.5px] text-[#081C42] placeholder:text-slate-400 outline-none transition focus:border-[#0D47E3] focus:bg-white focus:ring-4 focus:ring-[#0D47E3]/10"
              {...identifierReg}
              ref={(el) => {
                identifierReg.ref(el);
                identifierInputRef.current = el;
              }}
            />
            {errors.identifier && <p className="mt-1 text-xs text-red-600">{errors.identifier.message}</p>}
          </div>

          {/* Password with Show/Hide Icon */}
          <div>
            <label htmlFor="password" className="mb-1.5 block text-[12.5px] font-semibold text-[#0F172A]">
              Password <span className="text-red-500">*</span>
            </label>
            <PasswordInput
              id="password"
              placeholder="Enter Your Password"
              autoComplete="current-password"
              className="!rounded-xl !border-transparent !bg-[#EDF1F6] !px-4 !py-3 !pr-11 !text-[13.5px] !text-[#081C42] placeholder:!text-slate-400 focus:!border-[#0D47E3] focus:!bg-white focus:!ring-4 focus:!ring-[#0D47E3]/10"
              {...register('password')}
            />
            {errors.password && <p className="mt-1 text-xs text-red-600">{errors.password.message}</p>}
          </div>

          {/* Remember Me & Forgot Password */}
          <div className="flex items-center justify-between gap-2 pt-0.5 text-[12.5px]">
            <label className="inline-flex cursor-pointer items-center gap-2 font-medium text-slate-600 select-none">
              <input
                type="checkbox"
                checked={remember}
                onChange={(e) => setRemember(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 text-[#0D47E3] focus:ring-[#0D47E3]"
              />
              <span>Remember Me</span>
            </label>
            <Link href="/forgot-password" className="font-semibold text-[#0D66F5] hover:text-[#061C42] hover:underline">
              Forgot Password?
            </Link>
          </div>

          {infoMsg && (
            <div className="rounded-xl border border-[#BFDBFE] bg-[#F0F7FF] px-3.5 py-2.5 text-xs font-medium text-[#0B2A6B]">
              {infoMsg}
            </div>
          )}

          {error && <Alert>{error}</Alert>}

          {/* Full-Width Premium Blue Login Button */}
          <button
            type="submit"
            disabled={isSubmitting || (!supabaseConfigured && !demoMode)}
            className="mt-2 flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#061C42] via-[#0D47E3] to-[#1D74FF] px-5 py-3.5 text-[14.5px] font-bold text-white shadow-[0_12px_26px_-8px_rgba(13,71,227,0.55)] transition hover:-translate-y-[1px] hover:brightness-110 disabled:opacity-50"
          >
            {isSubmitting && <Spinner />}
            <span>Log in</span>
          </button>
        </form>

        {/* Sign Up Link Below Button */}
        <p className="mt-4 text-center text-[13px] text-slate-600">
          Don&apos;t have an account?{' '}
          <Link href="/register" className="font-semibold text-[#0D66F5] hover:text-[#061C42] hover:underline">
            Sign Up
          </Link>
        </p>

        {/* Or login with Divider */}
        <div className="my-5 flex items-center gap-3">
          <div className="h-px flex-1 bg-slate-200" />
          <span className="text-[12px] font-medium text-slate-500">Or login with</span>
          <div className="h-px flex-1 bg-slate-200" />
        </div>

        {/* Circular Social / Quick Login Icons: Phone, Google, Apple, Facebook */}
        <div className="flex items-center justify-center gap-3.5">
          {/* Phone */}
          <button
            type="button"
            onClick={handlePhoneIconClick}
            aria-label="Log in with Phone Number"
            title="Log in with Phone Number"
            className="flex h-11 w-11 items-center justify-center rounded-full border border-slate-200 bg-white text-[#081C42] shadow-xs transition hover:-translate-y-0.5 hover:border-[#0D47E3] hover:bg-[#F3F8FF] hover:text-[#0D47E3]"
          >
            <Phone className="h-[18px] w-[18px]" strokeWidth={2.2} />
          </button>

          {/* Google */}
          <button
            type="button"
            onClick={() => handleSocialLogin('google')}
            disabled={oauthLoading !== null}
            aria-label="Log in with Google"
            title="Log in with Google"
            className="flex h-11 w-11 items-center justify-center rounded-full border border-slate-200 bg-white shadow-xs transition hover:-translate-y-0.5 hover:border-[#0D47E3] hover:bg-[#F3F8FF] disabled:opacity-50"
          >
            {oauthLoading === 'google' ? (
              <Spinner />
            ) : (
              <svg viewBox="0 0 24 24" className="h-5 w-5" aria-hidden="true">
                <path
                  fill="#4285F4"
                  d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                />
                <path
                  fill="#34A853"
                  d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                />
                <path
                  fill="#FBBC05"
                  d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
                />
                <path
                  fill="#EA4335"
                  d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
                />
              </svg>
            )}
          </button>

          {/* Apple */}
          <button
            type="button"
            onClick={() => handleSocialLogin('apple')}
            disabled={oauthLoading !== null}
            aria-label="Log in with Apple"
            title="Log in with Apple"
            className="flex h-11 w-11 items-center justify-center rounded-full border border-slate-200 bg-white text-[#081C42] shadow-xs transition hover:-translate-y-0.5 hover:border-[#0D47E3] hover:bg-[#F3F8FF] disabled:opacity-50"
          >
            {oauthLoading === 'apple' ? (
              <Spinner />
            ) : (
              <svg viewBox="0 0 24 24" fill="currentColor" className="h-5 w-5" aria-hidden="true">
                <path d="M16.365 1.43c0 1.14-.493 2.27-1.177 3.08-.744.9-1.99 1.57-2.987 1.57-.12 0-.23-.02-.3-.03-.01-.06-.04-.22-.04-.39 0-1.15.572-2.27 1.206-2.98.804-.94 2.142-1.64 3.248-1.68.03.13.05.28.05.43zm4.565 15.71c-.03.07-.463 1.58-1.518 3.12-.945 1.34-1.94 2.71-3.43 2.71-1.517 0-1.9-.88-3.63-.88-1.698 0-2.302.91-3.67.91-1.377 0-2.332-1.26-3.428-2.8-1.287-1.82-2.323-4.63-2.323-7.28 0-4.28 2.797-6.55 5.552-6.55 1.448 0 2.675.95 3.6.95.865 0 2.222-1.01 3.902-1.01.613 0 2.886.06 4.374 2.19-.13.09-2.383 1.37-2.383 4.19 0 3.26 2.854 4.42 2.955 4.45z" />
              </svg>
            )}
          </button>

          {/* Facebook */}
          <button
            type="button"
            onClick={() => handleSocialLogin('facebook')}
            disabled={oauthLoading !== null}
            aria-label="Log in with Facebook"
            title="Log in with Facebook"
            className="flex h-11 w-11 items-center justify-center rounded-full border border-slate-200 bg-white shadow-xs transition hover:-translate-y-0.5 hover:border-[#0D47E3] hover:bg-[#F3F8FF] disabled:opacity-50"
          >
            {oauthLoading === 'facebook' ? (
              <Spinner />
            ) : (
              <svg viewBox="0 0 24 24" className="h-5 w-5" aria-hidden="true">
                <circle cx="12" cy="12" r="11" fill="#1877F2" />
                <path
                  fill="#FFFFFF"
                  d="M15.12 12.97l.48-3.12h-2.99V7.82c0-.85.42-1.69 1.76-1.69h1.36V3.47s-1.24-.21-2.42-.21c-2.47 0-4.08 1.49-4.08 4.2v2.39H6.5v3.12h2.73V21h3.38v-8.03h2.51z"
                />
              </svg>
            )}
          </button>
        </div>

        {/* Preserved Quick Demo / Workspace Access in Demo Mode */}
        {demoMode && (
          <div className="mt-5 border-t border-slate-100 pt-4 space-y-2">
            {devAccounts
              .filter((a) => !a.isDemo)
              .map((acc) => (
                <button
                  key={acc.companyId}
                  type="button"
                  onClick={() => onDemo(acc.email)}
                  disabled={demoLoading !== null}
                  className="flex w-full items-center justify-between gap-2 rounded-xl border border-slate-200 bg-[#F8FAFC] px-3.5 py-2 text-left transition hover:border-[#0D47E3] hover:bg-[#F3F8FF]"
                >
                  <div className="flex min-w-0 items-center gap-2">
                    <Building2 className="h-4 w-4 shrink-0 text-[#0D47E3]" />
                    <div className="min-w-0">
                      <p className="truncate text-xs font-bold text-[#081C42]">{acc.companyName}</p>
                      <p className="truncate text-[10.5px] text-slate-500">{acc.email}</p>
                    </div>
                  </div>
                  <span className="inline-flex shrink-0 items-center gap-1 text-[11px] font-bold text-[#0D47E3]">
                    {demoLoading === acc.email ? <Spinner className="h-3.5 w-3.5" /> : <>Open <ArrowRight className="h-3 w-3" /></>}
                  </span>
                </button>
              ))}

            <button
              type="button"
              onClick={() => onDemo()}
              disabled={demoLoading !== null}
              className="flex w-full items-center justify-center gap-2 rounded-xl border border-[#CFE2FF] bg-[#F3F8FF] px-4 py-2 text-xs font-bold text-[#061C42] transition hover:border-[#0D47E3] hover:bg-[#E7F0FF]"
            >
              {demoLoading === 'demo' ? <Spinner /> : <Sparkles className="h-3.5 w-3.5 text-[#0D47E3]" />}
              <span>Open Demo Workspace</span>
            </button>
          </div>
        )}

        {/* Terms, Privacy, Cookies & Copyright */}
        <div className="mt-6 space-y-2 text-center text-[11px] leading-relaxed text-slate-500">
          <p>
            By continuing, you agree to our{' '}
            <button
              type="button"
              onClick={() => setLegalDoc('terms')}
              className="font-medium text-[#0D66F5] hover:underline"
            >
              Terms &amp; Conditions
            </button>
            ,{' '}
            <button
              type="button"
              onClick={() => setLegalDoc('privacy')}
              className="font-medium text-[#0D66F5] hover:underline"
            >
              Privacy Policy
            </button>
            , and{' '}
            <button
              type="button"
              onClick={() => setLegalDoc('cookies')}
              className="font-medium text-[#0D66F5] hover:underline"
            >
              Cookies Policy
            </button>
            .
          </p>
          <p className="flex flex-wrap items-center justify-center gap-x-2.5 gap-y-1 text-[10.5px] text-slate-500">
            <span>© 2026 FINORA. All rights reserved.</span>
            <button
              type="button"
              onClick={() => setLegalDoc('terms')}
              className="font-medium text-slate-600 hover:text-[#0D47E3] hover:underline"
            >
              Terms &amp; Conditions
            </button>
            <button
              type="button"
              onClick={() => setLegalDoc('privacy')}
              className="font-medium text-slate-600 hover:text-[#0D47E3] hover:underline"
            >
              Privacy Policy
            </button>
          </p>
        </div>
      </main>

      {/* Interactive Legal Info Dialog */}
      {legalDoc && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#061C42]/45 p-4 backdrop-blur-sm"
          onClick={() => setLegalDoc(null)}
        >
          <div
            className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-lg font-bold text-[#081C42]">{LEGAL_DOCS[legalDoc].title}</h2>
              <button
                type="button"
                aria-label="Close dialog"
                onClick={() => setLegalDoc(null)}
                className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="mt-3 space-y-2.5 text-sm leading-relaxed text-slate-600">
              {LEGAL_DOCS[legalDoc].body.map((paragraph, i) => (
                <p key={i}>{paragraph}</p>
              ))}
            </div>
            <div className="mt-5 flex justify-end">
              <button type="button" onClick={() => setLegalDoc(null)} className="btn-primary !py-2 !px-4 !text-xs">
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

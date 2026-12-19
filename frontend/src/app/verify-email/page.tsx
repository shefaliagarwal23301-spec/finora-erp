'use client';

import { Suspense, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { MailCheck, Send } from 'lucide-react';
import { resendVerification, supabaseConfigured } from '@/lib/auth';
import { AuthShell } from '@/components/AuthShell';
import { Alert, Spinner } from '@/components/ui';

function VerifyEmailContent() {
  const params = useSearchParams();
  const email = params?.get('email') ?? '';
  const [status, setStatus] = useState<'idle' | 'sending' | 'sent' | 'error'>('idle');
  const [error, setError] = useState<string | null>(null);

  async function resend() {
    setError(null);
    setStatus('sending');
    try {
      await resendVerification(email);
      setStatus('sent');
    } catch (e) {
      setStatus('error');
      setError(e instanceof Error ? e.message : 'Could not resend the email');
    }
  }

  return (
    <AuthShell
      title="Verify your email"
      subtitle="Confirm your email to finish setting up your company."
      footer={
        <Link href="/login" className="font-semibold text-brand hover:underline">
          Back to sign in
        </Link>
      }
    >
      <div className="rounded-2xl border border-line bg-white p-5">
        <div className="flex h-11 w-11 items-center justify-center rounded-full bg-brand-soft text-brand">
          <MailCheck className="h-5 w-5" />
        </div>
        <p className="mt-3 text-sm font-semibold text-ink">Check your inbox</p>
        <p className="mt-1 text-sm text-ink-muted">
          We sent a verification link{email ? <> to <span className="font-medium text-ink">{email}</span></> : ''}. Open it,
          then sign in.
        </p>

        {!supabaseConfigured && (
          <p className="mt-3 rounded-lg bg-amber-50 px-3 py-2 text-[12px] text-amber-800">
            Local dev mode: email is not sent. You can continue to sign in with the demo or your new account.
          </p>
        )}

        {status === 'sent' && (
          <p className="mt-3 rounded-lg bg-emerald-50 px-3 py-2 text-[12px] text-emerald-800">Verification email sent again.</p>
        )}
        {error && <div className="mt-3"><Alert>{error}</Alert></div>}

        <button onClick={resend} className="btn-ghost mt-4 w-full" disabled={!email || status === 'sending' || !supabaseConfigured}>
          {status === 'sending' ? <Spinner /> : <Send className="h-4 w-4" />}
          Resend verification email
        </button>
      </div>
    </AuthShell>
  );
}

export default function VerifyEmailPage() {
  return (
    <Suspense fallback={null}>
      <VerifyEmailContent />
    </Suspense>
  );
}

'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { KeyRound, MailCheck } from 'lucide-react';
import { API_URL, ApiError } from '@/lib/api';
import { AuthShell } from '@/components/AuthShell';
import { Alert, Spinner } from '@/components/ui';

const schema = z.object({ email: z.string().trim().email('Enter a valid email address') });
type FormValues = z.infer<typeof schema>;

export default function ForgotPasswordPage() {
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({ resolver: zodResolver(schema), defaultValues: { email: '' } });

  async function onSubmit(values: FormValues) {
    setError(null);
    try {
      const res = await fetch(`${API_URL}/api/auth/forgot-password`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(values),
      });
      if (!res.ok) {
        const payload = (await res.json().catch(() => null)) as { error?: { message?: string } } | null;
        throw new ApiError(payload?.error?.message ?? 'Could not send the email', res.status, 'request_failed');
      }
      setSent(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not send the email');
    }
  }

  return (
    <AuthShell
      title="Reset your password"
      subtitle="We will email you a secure reset link."
      footer={
        <Link href="/login" className="font-semibold text-brand hover:underline">
          Back to sign in
        </Link>
      }
    >
      {sent ? (
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-5 text-sm text-emerald-800">
          <p className="flex items-center gap-2 font-semibold">
            <MailCheck className="h-4 w-4" /> Check your inbox
          </p>
          <p className="mt-1.5 text-emerald-700">
            If an account exists for that email, a reset link is on its way. The link expires soon for safety.
          </p>
        </div>
      ) : (
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
          <div>
            <label className="label" htmlFor="email">
              Work email
            </label>
            <input id="email" className="input" type="email" placeholder="you@company.in" {...register('email')} />
            {errors.email && <p className="mt-1.5 text-xs text-red-600">{errors.email.message}</p>}
          </div>
          {error && <Alert>{error}</Alert>}
          <button type="submit" className="btn-primary w-full" disabled={isSubmitting}>
            {isSubmitting ? <Spinner /> : <KeyRound className="h-4 w-4" />}
            Send reset link
          </button>
        </form>
      )}
    </AuthShell>
  );
}

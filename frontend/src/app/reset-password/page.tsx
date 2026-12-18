'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { LockKeyhole } from 'lucide-react';
import { API_URL, ApiError } from '@/lib/api';
import { supabaseConfigured, updateSupabasePassword } from '@/lib/auth';
import { AuthShell } from '@/components/AuthShell';
import { Alert, PasswordInput, Spinner } from '@/components/ui';

const STRONG = /^(?=.*[a-z])(?=.*[A-Z])(?=.*[0-9])(?=.*[^A-Za-z0-9]).{8,}$/;

export default function ResetPasswordPage() {
  const router = useRouter();
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [loading, setLoading] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!STRONG.test(password)) return setError('Use 8+ characters with upper, lower, number and symbol.');
    if (password !== confirm) return setError('Passwords do not match.');

    setLoading(true);
    try {
      if (supabaseConfigured) {
        await updateSupabasePassword(password);
      } else {
        const res = await fetch(`${API_URL}/api/auth/reset-password`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ password }),
        });
        if (!res.ok) {
          const payload = (await res.json().catch(() => null)) as { error?: { message?: string } } | null;
          throw new ApiError(payload?.error?.message ?? 'Could not update the password', res.status, 'request_failed');
        }
      }
      setDone(true);
      setTimeout(() => router.push('/login'), 1500);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update the password');
    } finally {
      setLoading(false);
    }
  }

  return (
    <AuthShell
      title="Choose a new password"
      subtitle="Use a strong password you have not used before."
      footer={
        <Link href="/login" className="font-semibold text-brand hover:underline">
          Back to sign in
        </Link>
      }
    >
      {done ? (
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-5 text-sm text-emerald-800">
          Password updated. Taking you to sign in…
        </div>
      ) : (
        <form onSubmit={onSubmit} className="space-y-4" noValidate>
          <div>
            <label className="label" htmlFor="password">
              New password
            </label>
            <PasswordInput
              id="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
            />
          </div>
          <div>
            <label className="label" htmlFor="confirm">
              Confirm password
            </label>
            <PasswordInput
              id="confirm"
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
              placeholder="••••••••"
            />
          </div>
          {error && <Alert>{error}</Alert>}
          <button type="submit" className="btn-primary w-full" disabled={loading}>
            {loading ? <Spinner /> : <LockKeyhole className="h-4 w-4" />}
            Update password
          </button>
        </form>
      )}
    </AuthShell>
  );
}

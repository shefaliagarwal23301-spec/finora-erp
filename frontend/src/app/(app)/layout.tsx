'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/lib/auth';
import { AppShell } from '@/components/AppShell';

export default function AppLayout({ children }: { children: React.ReactNode }) {
  const { ready, me } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (!ready) return;
    if (!me) {
      router.replace('/login');
      return;
    }
    if (me.company.onboardingStatus !== 'completed') {
      router.replace('/onboarding');
    }
  }, [ready, me, router]);

  // A session check or redirect is in flight: show a quiet shell, not a flash of content.
  if (!ready || !me || me.company.onboardingStatus !== 'completed') {
    return (
      <div className="flex min-h-screen items-center justify-center bg-canvas">
        <div className="flex items-center gap-3 text-sm text-ink-muted">
          <span className="h-4 w-4 animate-spin rounded-full border-2 border-brand border-t-transparent" />
          Checking your session…
        </div>
      </div>
    );
  }

  return <AppShell>{children}</AppShell>;
}

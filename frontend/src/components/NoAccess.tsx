'use client';

import Link from 'next/link';
import { ShieldAlert } from 'lucide-react';

export function NoAccess({ message }: { message?: string }) {
  return (
    <div className="card mx-auto mt-6 max-w-lg p-10 text-center">
      <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-red-50 text-red-500">
        <ShieldAlert className="h-6 w-6" />
      </div>
      <h1 className="text-xl font-bold tracking-tight text-navy">No access</h1>
      <p className="mt-2 text-sm text-ink-muted">
        {message ?? 'Your role does not allow this area. Ask a company admin for access.'}
      </p>
      <Link href="/dashboard" className="btn-ghost mt-5">
        Back to dashboard
      </Link>
    </div>
  );
}

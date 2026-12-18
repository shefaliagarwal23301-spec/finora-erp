'use client';

import type { ReactNode } from 'react';
import { useAuth } from '@/lib/auth';

export function Can({
  module,
  action,
  children,
  fallback = null,
}: {
  module: string;
  action: string;
  children: ReactNode;
  fallback?: ReactNode;
}) {
  const { me } = useAuth();
  const allowed = !!me && me.permissions.includes(`${module}:${action}`);
  return <>{allowed ? children : fallback}</>;
}

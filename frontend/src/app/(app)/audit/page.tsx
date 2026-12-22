'use client';

import { useQuery } from '@tanstack/react-query';
import { History } from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { formatDate } from '@/lib/format';
import type { AuditLog } from '@/lib/types';
import { EmptyState, ErrorState, PageHeader, TableSkeleton } from '@/components/ui';
import { SidebarFinanceIcon } from '@/components/FinanceIcons';

const ACTION_STYLE: Record<string, string> = {
  create: 'bg-blue-50 text-blue-700 border-blue-200',
  post: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  reverse: 'bg-red-50 text-red-700 border-red-200',
  update: 'bg-amber-50 text-amber-700 border-amber-200',
  delete: 'bg-red-50 text-red-700 border-red-200',
  approve: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  seed: 'bg-slate-50 text-slate-600 border-slate-200',
};

export default function AuditPage() {
  const { token } = useAuth();
  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ['audit', token],
    queryFn: () => apiFetch<{ data: AuditLog[] }>('/api/audit-logs?limit=100', { token }),
    enabled: !!token,
  });

  return (
    <div className="space-y-5">
      <PageHeader
        title="Audit Trail"
        subtitle="Every create, post and reversal on a financial record is logged and cannot be edited."
        icon={<SidebarFinanceIcon name="audit" active className="h-6 w-6" />}
      />

      <div className="card overflow-hidden">
        {isLoading ? (
          <TableSkeleton cols={5} />
        ) : isError ? (
          <ErrorState message={error instanceof Error ? error.message : undefined} onRetry={() => refetch()} />
        ) : !data || data.data.length === 0 ? (
          <EmptyState title="No audit events yet" hint="Financial actions will appear here as your team works." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="table-head">
                  <th className="px-5 py-3 font-semibold">When</th>
                  <th className="px-5 py-3 font-semibold">Action</th>
                  <th className="px-5 py-3 font-semibold">Record</th>
                  <th className="px-5 py-3 font-semibold">User</th>
                  <th className="px-5 py-3 font-semibold">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {data.data.map((log) => (
                  <tr key={log.id} className="hover:bg-slate-50/60">
                    <td className="whitespace-nowrap px-5 py-3 text-[12px] text-ink-muted">{formatDate(log.created_at)}</td>
                    <td className="whitespace-nowrap px-5 py-3">
                      <span
                        className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold capitalize ${
                          ACTION_STYLE[log.action] ?? ACTION_STYLE.seed
                        }`}
                      >
                        <History className="h-3 w-3" />
                        {log.action}
                      </span>
                    </td>
                    <td className="px-5 py-3">
                      <p className="text-[12px] font-medium capitalize text-ink">{log.entity.replace(/_/g, ' ')}</p>
                      <p className="max-w-[220px] truncate font-mono text-[10px] text-ink-faint">{log.entity_id}</p>
                    </td>
                    <td className="whitespace-nowrap px-5 py-3 text-[12px] text-ink-muted">{log.user_email ?? 'system'}</td>
                    <td className="max-w-[320px] px-5 py-3">
                      <code className="block truncate rounded bg-slate-50 px-2 py-1 text-[10px] text-ink-muted">
                        {Object.keys(log.meta ?? {}).length ? JSON.stringify(log.meta) : '—'}
                      </code>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

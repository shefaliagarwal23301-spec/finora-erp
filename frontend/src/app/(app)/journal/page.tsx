'use client';

import Link from 'next/link';
import { Suspense, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ChevronRight, Plus, Search, Trash2, X } from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { formatDate, formatMoney } from '@/lib/format';
import type { JournalEntrySummary } from '@/lib/types';
import { EmptyState, ErrorState, PageHeader, StatusPill, TableSkeleton } from '@/components/ui';
import { SidebarFinanceIcon } from '@/components/FinanceIcons';

interface JournalList {
  data: JournalEntrySummary[];
  pagination: { page: number; pageSize: number; total: number };
}

function JournalListPage() {
  const { token, me, can } = useAuth();
  const router = useRouter();
  const params = useSearchParams();
  const urlSearch = params?.get('search') ?? '';
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState('');
  const [hideReversed, setHideReversed] = useState(false);
  const [search, setSearch] = useState(urlSearch);
  const [deleteErr, setDeleteErr] = useState<string | null>(null);
  const queryClient = useQueryClient();

  const deleteEntry = useMutation({
    mutationFn: (id: string) => apiFetch(`/api/journal-entries/${id}`, { method: 'DELETE', token }),
    onSuccess: () => {
      setDeleteErr(null);
      queryClient.invalidateQueries({ queryKey: ['journal'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      queryClient.invalidateQueries({ queryKey: ['accounts'] });
      queryClient.invalidateQueries({ queryKey: ['ledger'] });
      queryClient.invalidateQueries({ queryKey: ['transactions'] });
    },
    onError: (e) => setDeleteErr(e instanceof Error ? e.message : 'Could not delete entry'),
  });

  const query = useQuery({
    queryKey: ['journal', token, page, status, search],
    queryFn: () => {
      const qs = new URLSearchParams({ page: String(page), pageSize: '15' });
      if (status) qs.set('status', status);
      if (search.trim()) qs.set('search', search.trim());
      return apiFetch<JournalList>(`/api/journal-entries?${qs.toString()}`, { token });
    },
    enabled: !!token,
  });

  const canWrite = can('company_admin', 'finance_manager', 'accountant');
  const canDeleteEntry = can('company_admin', 'finance_manager');
  const totalPages = query.data ? Math.max(1, Math.ceil(query.data.pagination.total / query.data.pagination.pageSize)) : 1;
  const visibleEntries = (query.data?.data ?? []).filter((e) => !hideReversed || e.status !== 'reversed');

  return (
    <div className="space-y-5">
      <PageHeader
        title="Journal Entries"
        subtitle="Double-entry ledger. Posted entries are immutable; corrections use reversals."
        icon={<SidebarFinanceIcon name="journal" active className="h-6 w-6" />}
        actions={
          canWrite && (
            <Link href="/journal/new" className="btn-primary">
              <Plus className="h-4 w-4" /> New entry
            </Link>
          )
        }
      />

      <div className="card overflow-hidden">
        <div className="flex flex-col gap-3 border-b border-line px-4 py-3.5 sm:flex-row sm:items-center">
          <div className="relative flex-1 sm:max-w-xs">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-faint" />
            <input
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search entry no. or memo"
              className="input pl-9"
            />
            {search && (
              <button
                onClick={() => {
                  setSearch('');
                  setPage(1);
                }}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-ink-faint hover:bg-slate-100"
                aria-label="Clear search"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
          <select
            value={status}
            onChange={(e) => {
              setStatus(e.target.value);
              setPage(1);
            }}
            className="input sm:w-44"
          >
            <option value="">All statuses</option>
            <option value="draft">Draft</option>
            <option value="posted">Posted</option>
            <option value="reversed">Reversed</option>
          </select>
          <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-slate-600">
            <input
              type="checkbox"
              checked={hideReversed}
              onChange={(e) => setHideReversed(e.target.checked)}
              className="rounded border-slate-300 text-[#1E3A8A]"
            />
            Hide reversed
          </label>
          <p className="text-[11px] text-ink-muted sm:ml-auto">
            {query.data ? `${query.data.pagination.total} entries` : '—'}
          </p>
        </div>
        {deleteErr && <p className="border-b border-red-100 bg-red-50 px-5 py-2 text-xs text-red-700">{deleteErr}</p>}

        {query.isLoading ? (
          <TableSkeleton cols={5} />
        ) : query.isError ? (
          <ErrorState message={query.error instanceof Error ? query.error.message : undefined} onRetry={() => query.refetch()} />
        ) : query.data!.data.length === 0 ? (
          <EmptyState
            title="No journal entries found"
            hint={search || status ? 'Try a different search or status filter.' : 'Create your first double-entry journal.'}
            action={
              canWrite && !search && !status ? (
                <Link href="/journal/new" className="btn-primary">
                  Create journal entry
                </Link>
              ) : undefined
            }
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] text-sm">
              <thead>
                <tr className="table-head">
                  <th className="px-5 py-3 font-semibold">Entry no.</th>
                  <th className="px-5 py-3 font-semibold">Date</th>
                  <th className="px-5 py-3 font-semibold">Description</th>
                  <th className="px-5 py-3 text-right font-semibold">Amount</th>
                  <th className="px-5 py-3 text-right font-semibold">Status</th>
                  <th className="w-8 px-3 py-3" />
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {visibleEntries.map((entry) => (
                  <tr
                    key={entry.id}
                    onClick={() => router.push(`/journal/${entry.id}`)}
                    className="group cursor-pointer transition hover:bg-blue-50/50"
                  >
                    <td className="whitespace-nowrap px-5 py-3.5">
                      <Link
                        href={`/journal/${entry.id}`}
                        onClick={(e) => e.stopPropagation()}
                        className="font-bold text-[#1E3A8A] group-hover:text-[#0F2557] group-hover:underline"
                      >
                        {entry.entryNo}
                      </Link>
                    </td>
                    <td className="whitespace-nowrap px-5 py-3.5 text-[12px] text-ink-muted">{formatDate(entry.date)}</td>
                    <td className="max-w-[320px] px-5 py-3.5">
                      <p className="truncate text-[13px] text-ink">{entry.memo}</p>
                    </td>
                    <td className="whitespace-nowrap px-5 py-3.5 text-right text-[12px] font-semibold tabular-nums text-ink">
                      {formatMoney(entry.amount, me?.company.currency ?? 'INR')}
                    </td>
                    <td className="whitespace-nowrap px-5 py-3.5 text-right">
                      <StatusPill status={entry.status} />
                    </td>
                    <td className="whitespace-nowrap px-3 py-3.5 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        {canDeleteEntry && (
                          <button
                            type="button"
                            title="Delete entry"
                            onClick={(e) => {
                              e.stopPropagation();
                              if (window.confirm(`Permanently delete ${entry.entryNo}?`)) {
                                deleteEntry.mutate(entry.id);
                              }
                            }}
                            className="rounded-lg p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                        <ChevronRight className="inline h-4 w-4 text-slate-300 group-hover:text-[#1E3A8A]" />
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {query.data && query.data.pagination.total > 0 && (
          <div className="flex items-center justify-between border-t border-line px-5 py-3">
            <p className="text-[11px] text-ink-muted">
              Page {query.data.pagination.page} of {totalPages}
            </p>
            <div className="flex gap-2">
              <button className="btn-ghost !px-3 !py-1.5 text-xs" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
                Previous
              </button>
              <button
                className="btn-ghost !px-3 !py-1.5 text-xs"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => p + 1)}
              >
                Next
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export default function Page() {
  return (
    <Suspense fallback={<div className="card h-96 animate-pulse bg-white/60" />}>
      <JournalListPage />
    </Suspense>
  );
}

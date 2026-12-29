'use client';

import Link from 'next/link';
import { Suspense, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  BookOpen,
  CheckCircle2,
  ChevronRight,
  IndianRupee,
  Pencil,
  Plus,
  Redo2,
  Search,
  Trash2,
  Undo2,
  X,
} from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { formatDate, formatMoney } from '@/lib/format';
import type { JournalEntryDetail, JournalEntrySummary } from '@/lib/types';
import { EmptyState, ErrorState, PageHeader, Spinner, StatusPill, TableSkeleton } from '@/components/ui';
import { SidebarFinanceIcon } from '@/components/FinanceIcons';

interface JournalList {
  data: JournalEntrySummary[];
  pagination: { page: number; pageSize: number; total: number };
}

interface DeletedEntrySnapshot {
  entryNo: string;
  entryDate: string;
  memo: string;
  wasPosted: boolean;
  lines: { accountId: string; debit: number; credit: number; description: string }[];
  currentId: string;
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
  const [actionNotice, setActionNotice] = useState<string | null>(null);
  const [undoStack, setUndoStack] = useState<DeletedEntrySnapshot[]>([]);
  const [redoStack, setRedoStack] = useState<DeletedEntrySnapshot[]>([]);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [historyBusy, setHistoryBusy] = useState<'undo' | 'redo' | null>(null);
  const queryClient = useQueryClient();

  function invalidateLedgerQueries() {
    queryClient.invalidateQueries({ queryKey: ['journal'] });
    queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    queryClient.invalidateQueries({ queryKey: ['accounts'] });
    queryClient.invalidateQueries({ queryKey: ['ledger'] });
    queryClient.invalidateQueries({ queryKey: ['transactions'] });
  }

  const deleteEntry = useMutation({
    mutationFn: async (id: string) => {
      setDeletingId(id);
      const detailRes = await apiFetch<{ data: JournalEntryDetail }>(`/api/journal-entries/${id}`, { token });
      const d = detailRes.data;
      const snapshot: DeletedEntrySnapshot = {
        entryNo: d.entry_no,
        entryDate: String(d.entry_date).slice(0, 10),
        memo: d.memo ?? 'Restored entry',
        wasPosted: d.status === 'posted',
        currentId: id,
        lines: (d.lines ?? []).map((l) => ({
          accountId: l.accountId,
          debit: Number(l.debit) || 0,
          credit: Number(l.credit) || 0,
          description: l.description ?? '',
        })),
      };
      await apiFetch(`/api/journal-entries/${id}`, { method: 'DELETE', token });
      return snapshot;
    },
    onSuccess: (snapshot) => {
      setDeleteErr(null);
      setUndoStack((prev) => [...prev, snapshot]);
      setRedoStack([]);
      setActionNotice(`Deleted ${snapshot.entryNo}. Click Undo anytime to bring it back.`);
      invalidateLedgerQueries();
    },
    onError: (e) => setDeleteErr(e instanceof Error ? e.message : 'Could not delete entry'),
    onSettled: () => setDeletingId(null),
  });

  async function handleUndo() {
    const last = undoStack[undoStack.length - 1];
    if (!last || historyBusy) return;
    setDeleteErr(null);
    setHistoryBusy('undo');
    try {
      const created = await apiFetch<{ data: { id: string; entryNo: string } }>('/api/journal-entries', {
        method: 'POST',
        token,
        body: {
          entryDate: last.entryDate,
          memo: last.memo,
          lines: last.lines,
          post: last.wasPosted,
        },
      });
      const restoredSnapshot: DeletedEntrySnapshot = {
        ...last,
        currentId: created.data.id,
        entryNo: created.data.entryNo,
      };
      setUndoStack((prev) => prev.slice(0, -1));
      setRedoStack((prev) => [...prev, restoredSnapshot]);
      setActionNotice(`Restored ${last.entryNo} as ${created.data.entryNo}.`);
      invalidateLedgerQueries();
    } catch (e) {
      setDeleteErr(e instanceof Error ? e.message : 'Could not undo delete');
    } finally {
      setHistoryBusy(null);
    }
  }

  async function handleRedo() {
    const last = redoStack[redoStack.length - 1];
    if (!last || historyBusy) return;
    setDeleteErr(null);
    setHistoryBusy('redo');
    try {
      await apiFetch(`/api/journal-entries/${last.currentId}`, { method: 'DELETE', token });
      setRedoStack((prev) => prev.slice(0, -1));
      setUndoStack((prev) => [...prev, last]);
      setActionNotice(`Re-deleted ${last.entryNo}.`);
      invalidateLedgerQueries();
    } catch (e) {
      setDeleteErr(e instanceof Error ? e.message : 'Could not redo delete');
    } finally {
      setHistoryBusy(null);
    }
  }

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
  const currency = me?.company.currency ?? 'INR';
  const postedOnPage = visibleEntries.filter((e) => e.status === 'posted').length;
  const pageVolume = visibleEntries.reduce((sum, e) => sum + Number(e.amount || 0), 0);

  return (
    <div className="space-y-4">
      <PageHeader
        title="Journal Entries"
        subtitle="Double-entry ledger. Posted entries are immutable; corrections use reversals."
        icon={<SidebarFinanceIcon name="journal" active className="h-6 w-6" />}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {canDeleteEntry && (
              <>
                <button
                  type="button"
                  onClick={handleUndo}
                  disabled={undoStack.length === 0 || historyBusy !== null}
                  title={
                    undoStack.length > 0
                      ? `Undo delete (${undoStack[undoStack.length - 1].entryNo})`
                      : 'Nothing to undo'
                  }
                  className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-[#CFE2FF] bg-white px-3.5 text-[12.5px] font-bold text-[#061C42] shadow-2xs transition-all duration-150 hover:-translate-y-0.5 hover:border-[#0D47E3] hover:bg-[#EEF4FF] hover:text-[#0D47E3] disabled:translate-y-0 disabled:opacity-45"
                >
                  {historyBusy === 'undo' ? <Spinner className="h-3.5 w-3.5" /> : <Undo2 className="h-3.5 w-3.5" />}
                  <span>Undo</span>
                </button>
                <button
                  type="button"
                  onClick={handleRedo}
                  disabled={redoStack.length === 0 || historyBusy !== null}
                  title={
                    redoStack.length > 0
                      ? `Redo delete (${redoStack[redoStack.length - 1].entryNo})`
                      : 'Nothing to redo'
                  }
                  className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-[#CFE2FF] bg-white px-3.5 text-[12.5px] font-bold text-[#061C42] shadow-2xs transition-all duration-150 hover:-translate-y-0.5 hover:border-[#0D47E3] hover:bg-[#EEF4FF] hover:text-[#0D47E3] disabled:translate-y-0 disabled:opacity-45"
                >
                  {historyBusy === 'redo' ? <Spinner className="h-3.5 w-3.5" /> : <Redo2 className="h-3.5 w-3.5" />}
                  <span>Redo</span>
                </button>
              </>
            )}
            {canWrite && (
              <Link
                href="/journal/new"
                className="group inline-flex h-10 items-center gap-2 rounded-xl border border-[#1D74FF]/50 bg-gradient-to-r from-[#061C42] via-[#0B3480] to-[#0D47E3] px-4 text-[13px] font-bold text-white shadow-[0_10px_22px_-6px_rgba(6,28,66,0.55)] transition-all duration-200 ease-out hover:-translate-y-1 hover:shadow-[0_14px_28px_-6px_rgba(13,71,227,0.65)] hover:brightness-110 active:translate-y-0"
              >
                <span className="flex h-5 w-5 items-center justify-center rounded-md bg-white/15 transition-transform duration-200 group-hover:rotate-90">
                  <Plus className="h-3.5 w-3.5" strokeWidth={2.6} />
                </span>
                <span className="transition-transform duration-200 group-hover:-translate-y-0.5">New Entry</span>
              </Link>
            )}
          </div>
        }
      />

      {/* Executive Summary Cards */}
      <div className="grid gap-3.5 sm:grid-cols-3">
        <div className="relative overflow-hidden rounded-2xl border border-[#D8E5F8] bg-gradient-to-br from-white via-white to-[#F2F7FF] p-4 shadow-xs transition-all duration-200 hover:-translate-y-0.5 hover:border-[#93C5FD] hover:shadow-md">
          <div className="pointer-events-none absolute inset-x-0 top-0 h-[2.5px] bg-gradient-to-r from-[#061C42] to-[#0D47E3]" />
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[#526583]">Total Entries</p>
              <p className="mt-1 text-[22px] font-extrabold text-[#061C42] tabular-nums">
                {query.data ? query.data.pagination.total : '—'}
              </p>
            </div>
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-[#061C42] to-[#0D47E3] text-white shadow-xs">
              <BookOpen className="h-5 w-5" />
            </div>
          </div>
        </div>

        <div className="relative overflow-hidden rounded-2xl border border-[#D8E5F8] bg-gradient-to-br from-white via-white to-[#EFF7FF] p-4 shadow-xs transition-all duration-200 hover:-translate-y-0.5 hover:border-[#93C5FD] hover:shadow-md">
          <div className="pointer-events-none absolute inset-x-0 top-0 h-[2.5px] bg-gradient-to-r from-[#0D47E3] to-[#2563EB]" />
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[#526583]">Posted (This View)</p>
              <p className="mt-1 text-[22px] font-extrabold text-[#061C42] tabular-nums">
                {query.data ? postedOnPage : '—'}
              </p>
            </div>
            <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-[#CFE2FF] bg-[#EEF4FF] text-[#0D47E3]">
              <CheckCircle2 className="h-5 w-5" />
            </div>
          </div>
        </div>

        <div className="relative overflow-hidden rounded-2xl border border-[#D8E5F8] bg-gradient-to-br from-white via-white to-[#EDF7FF] p-4 shadow-xs transition-all duration-200 hover:-translate-y-0.5 hover:border-[#7DD3FC] hover:shadow-md">
          <div className="pointer-events-none absolute inset-x-0 top-0 h-[2.5px] bg-gradient-to-r from-[#0284C7] to-[#0D47E3]" />
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[#526583]">Page Ledger Value</p>
              <p className="mt-1 text-[22px] font-extrabold text-[#061C42] tabular-nums">
                {query.data ? formatMoney(pageVolume, currency) : '—'}
              </p>
            </div>
            <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-[#BAE6FD] bg-[#E0F2FE] text-[#0284C7]">
              <IndianRupee className="h-5 w-5" />
            </div>
          </div>
        </div>
      </div>

      {/* Colored Enterprise Ledger Table Card */}
      <div className="overflow-hidden rounded-2xl border border-[#D4E2F7] bg-white shadow-[0_8px_28px_-14px_rgba(11,31,58,0.14)]">
        {/* Tinted Filter Bar */}
        <div className="flex flex-col gap-3 border-b border-[#DCE8FA] bg-[#F4F8FF] px-4 py-3.5 sm:flex-row sm:items-center">
          <div className="relative flex-1 sm:max-w-xs">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#0D47E3]/70" />
            <input
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search entry no. or memo"
              className="input !border-[#CFE0F5] !bg-white pl-9"
            />
            {search && (
              <button
                onClick={() => {
                  setSearch('');
                  setPage(1);
                }}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-slate-400 hover:bg-slate-100"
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
            className="input !border-[#CFE0F5] !bg-white sm:w-44"
          >
            <option value="">All statuses</option>
            <option value="draft">Draft</option>
            <option value="posted">Posted</option>
            <option value="reversed">Reversed</option>
          </select>
          <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-semibold text-[#334155]">
            <input
              type="checkbox"
              checked={hideReversed}
              onChange={(e) => setHideReversed(e.target.checked)}
              className="rounded border-slate-300 text-[#0D47E3] focus:ring-[#0D47E3]"
            />
            Hide reversed
          </label>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[#1E3A8A] bg-[#061C42] px-3.5 py-1 text-[11.5px] font-bold text-white shadow-xs sm:ml-auto">
            <span className="h-1.5 w-1.5 rounded-full bg-[#38BDF8]" />
            {query.data ? `${query.data.pagination.total} entries` : '—'}
          </span>
        </div>

        {deleteErr && <p className="border-b border-red-100 bg-red-50 px-5 py-2 text-xs text-red-700">{deleteErr}</p>}
        {actionNotice && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#DCE8FA] bg-[#EEF5FF] px-5 py-2 text-xs font-medium text-[#0B2A6B]">
            <span>{actionNotice}</span>
            <div className="flex items-center gap-2">
              {undoStack.length > 0 && (
                <button
                  type="button"
                  onClick={handleUndo}
                  disabled={historyBusy !== null}
                  className="inline-flex items-center gap-1 rounded-lg border border-[#0D47E3]/30 bg-white px-2.5 py-1 text-[11px] font-bold text-[#0D47E3] hover:bg-[#DCE9FF]"
                >
                  <Undo2 className="h-3 w-3" /> Undo
                </button>
              )}
              {redoStack.length > 0 && (
                <button
                  type="button"
                  onClick={handleRedo}
                  disabled={historyBusy !== null}
                  className="inline-flex items-center gap-1 rounded-lg border border-[#0D47E3]/30 bg-white px-2.5 py-1 text-[11px] font-bold text-[#0D47E3] hover:bg-[#DCE9FF]"
                >
                  <Redo2 className="h-3 w-3" /> Redo
                </button>
              )}
              <button
                type="button"
                aria-label="Dismiss message"
                onClick={() => setActionNotice(null)}
                className="rounded p-0.5 text-slate-400 hover:bg-white hover:text-slate-700"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        )}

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
            <table className="w-full min-w-[740px] text-sm">
              <thead>
                <tr className="bg-gradient-to-r from-[#061C42] via-[#0B2D70] to-[#0D47E3] text-left text-[11px] font-bold uppercase tracking-wider text-white">
                  <th className="px-5 py-3.5">Entry No.</th>
                  <th className="px-5 py-3.5">Date</th>
                  <th className="px-5 py-3.5">Description</th>
                  <th className="px-5 py-3.5 text-right">Amount</th>
                  <th className="px-5 py-3.5 text-right">Status</th>
                  <th className="w-20 px-4 py-3.5 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E4EEFC]">
                {visibleEntries.map((entry, idx) => (
                  <tr
                    key={entry.id}
                    onClick={() => router.push(`/journal/${entry.id}`)}
                    className={`group cursor-pointer transition-colors duration-150 ${
                      idx % 2 === 0 ? 'bg-white' : 'bg-[#F5F9FF]'
                    } hover:bg-[#E7F0FF]`}
                  >
                    <td className="whitespace-nowrap px-5 py-3.5">
                      <Link
                        href={`/journal/${entry.id}`}
                        onClick={(e) => e.stopPropagation()}
                        className="inline-flex items-center rounded-lg border border-[#CFE2FF] bg-[#EEF4FF] px-2.5 py-1 text-[12px] font-bold text-[#0D47E3] transition group-hover:border-[#0D47E3] group-hover:bg-white"
                      >
                        {entry.entryNo}
                      </Link>
                    </td>
                    <td className="whitespace-nowrap px-5 py-3.5 text-[12.5px] font-medium text-[#475569]">
                      {formatDate(entry.date)}
                    </td>
                    <td className="max-w-[340px] px-5 py-3.5">
                      <p className="truncate text-[13px] font-medium text-[#0B1E47]">{entry.memo}</p>
                    </td>
                    <td className="whitespace-nowrap px-5 py-3.5 text-right text-[13px] font-bold tabular-nums text-[#061C42]">
                      {formatMoney(entry.amount, currency)}
                    </td>
                    <td className="whitespace-nowrap px-5 py-3.5 text-right">
                      <StatusPill status={entry.status} />
                    </td>
                    <td className="whitespace-nowrap px-4 py-3.5 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        {canWrite && (
                          <button
                            type="button"
                            title="Edit entry"
                            aria-label={`Edit ${entry.entryNo}`}
                            onClick={(e) => {
                              e.stopPropagation();
                              router.push(`/journal/new?edit=${entry.id}`);
                            }}
                            className="rounded-lg border border-[#CFE2FF] bg-[#EEF4FF] p-1.5 text-[#0D47E3] transition-all duration-150 hover:-translate-y-0.5 hover:border-[#0D47E3] hover:bg-[#DCE9FF] hover:text-[#061C42] hover:shadow-xs"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                        )}
                        {canDeleteEntry && (
                          <button
                            type="button"
                            title="Delete entry immediately"
                            aria-label={`Delete ${entry.entryNo}`}
                            disabled={deletingId === entry.id}
                            onClick={(e) => {
                              e.stopPropagation();
                              deleteEntry.mutate(entry.id);
                            }}
                            className="rounded-lg border border-rose-200 bg-rose-50 p-1.5 text-rose-600 transition-all duration-150 hover:-translate-y-0.5 hover:border-rose-300 hover:bg-rose-100 hover:text-rose-700 hover:shadow-xs disabled:opacity-50"
                          >
                            {deletingId === entry.id ? <Spinner className="h-3.5 w-3.5" /> : <Trash2 className="h-3.5 w-3.5" />}
                          </button>
                        )}
                        <ChevronRight className="inline h-4 w-4 text-slate-400 transition-transform duration-150 group-hover:translate-x-0.5 group-hover:text-[#0D47E3]" />
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {query.data && query.data.pagination.total > 0 && (
          <div className="flex items-center justify-between border-t border-[#DCE8FA] bg-[#F4F8FF] px-5 py-3">
            <p className="text-[11.5px] font-semibold text-[#526583]">
              Page {query.data.pagination.page} of {totalPages}
            </p>
            <div className="flex gap-2">
              <button
                className="btn-ghost !bg-white !px-3 !py-1.5 text-xs"
                disabled={page <= 1}
                onClick={() => setPage((p) => p - 1)}
              >
                Previous
              </button>
              <button
                className="btn-ghost !bg-white !px-3 !py-1.5 text-xs"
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

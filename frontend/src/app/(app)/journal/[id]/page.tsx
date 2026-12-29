'use client';

import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, CheckCircle2, Pencil, RotateCcw, Trash2 } from 'lucide-react';
import { apiFetch, ApiError } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { formatDate, formatMoney } from '@/lib/format';
import type { JournalEntryDetail } from '@/lib/types';
import { Alert, DemoBadge, ErrorState, PageHeader, Spinner, StatusPill, TableSkeleton } from '@/components/ui';

export default function JournalEntryPage() {
  const rawParams = useParams<{ id: string }>();
  const params = { id: rawParams?.id ?? '' };
  const router = useRouter();
  const { token, me, can } = useAuth();
  const queryClient = useQueryClient();
  const [error, setError] = useState<string | null>(null);
  const [showReverse, setShowReverse] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [reason, setReason] = useState('');

  const entry = useQuery({
    queryKey: ['journal-entry', params.id, token],
    queryFn: () => apiFetch<{ data: JournalEntryDetail }>(`/api/journal-entries/${params.id}`, { token }),
    enabled: !!token && !!params.id,
  });

  const canPost = can('company_admin', 'finance_manager');

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ['journal-entry', params.id] });
    queryClient.invalidateQueries({ queryKey: ['journal'] });
    queryClient.invalidateQueries({ queryKey: ['dashboard'] });
  };

  const post = useMutation({
    mutationFn: () => apiFetch(`/api/journal-entries/${params.id}/post`, { method: 'POST', token, body: {} }),
    onSuccess: invalidate,
    onError: (e) => setError(e instanceof Error ? e.message : 'Could not post the entry'),
  });

  const deleteEntry = useMutation({
    mutationFn: () => apiFetch(`/api/journal-entries/${params.id}`, { method: 'DELETE', token }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['journal'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      queryClient.invalidateQueries({ queryKey: ['accounts'] });
      queryClient.invalidateQueries({ queryKey: ['ledger'] });
      queryClient.invalidateQueries({ queryKey: ['transactions'] });
      router.replace('/journal');
    },
    onError: (e) => {
      setConfirmDelete(false);
      setError(e instanceof Error ? e.message : 'Could not delete this entry');
    },
  });

  const reverse = useMutation({
    mutationFn: () =>
      apiFetch<{ data: { reversalId: string; reversalEntryNo: string } }>(
        `/api/journal-entries/${params.id}/reverse`,
        { method: 'POST', token, body: { reason } },
      ),
    onSuccess: () => {
      setShowReverse(false);
      setReason('');
      invalidate();
    },
    onError: (e) => {
      if (e instanceof ApiError && e.details?.length) setError(e.details.map((d) => d.message).join('. '));
      else setError(e instanceof Error ? e.message : 'Could not reverse the entry');
    },
  });

  if (entry.isLoading) {
    return (
      <div className="space-y-5">
        <PageHeader title="Journal entry" />
        <div className="card overflow-hidden">
          <TableSkeleton cols={4} />
        </div>
      </div>
    );
  }

  if (entry.isError || !entry.data) {
    return (
      <div className="space-y-5">
        <Link href="/journal" className="inline-flex items-center gap-1.5 text-[12px] font-semibold text-ink-muted hover:text-brand">
          <ArrowLeft className="h-3.5 w-3.5" /> Journal entries
        </Link>
        <div className="card">
          <ErrorState
            message={entry.error instanceof Error ? entry.error.message : undefined}
            onRetry={() => entry.refetch()}
          />
        </div>
      </div>
    );
  }

  const data = entry.data.data;
  const totalDebit = data.lines.reduce((s, l) => s + l.debit, 0);
  const totalCredit = data.lines.reduce((s, l) => s + l.credit, 0);
  const currency = me?.company.currency ?? 'INR';

  return (
    <div className="space-y-5">
      <Link href="/journal" className="inline-flex items-center gap-1.5 text-[12px] font-semibold text-ink-muted hover:text-brand">
        <ArrowLeft className="h-3.5 w-3.5" /> Journal entries
      </Link>

      <PageHeader
        title={data.entry_no}
        subtitle={`${formatDate(data.entry_date)} · ${data.memo}`}
        actions={
          <>
            {data.is_demo && <DemoBadge />}
            <StatusPill status={data.status} />
            {can('company_admin', 'finance_manager', 'accountant') && (
              <Link
                href={`/journal/new?edit=${data.id}`}
                className="btn-ghost !border-[#CFE2FF] !bg-[#EEF4FF] !text-[#0D47E3] hover:!border-[#0D47E3] hover:!bg-[#DCE9FF]"
              >
                <Pencil className="h-4 w-4" /> Edit
              </Link>
            )}
            {canPost && data.status === 'draft' && (
              <button className="btn-primary" onClick={() => post.mutate()} disabled={post.isPending}>
                {post.isPending ? <Spinner /> : <CheckCircle2 className="h-4 w-4" />} Post entry
              </button>
            )}
            {canPost && data.status === 'posted' && (
              <button
                className="btn-ghost"
                onClick={() => {
                  setConfirmDelete(false);
                  setShowReverse((v) => !v);
                }}
              >
                <RotateCcw className="h-4 w-4" /> Reverse
              </button>
            )}
            {canPost && (
              <button
                className="btn-ghost !border-red-200 !text-red-700 hover:!bg-red-50"
                onClick={() => {
                  setShowReverse(false);
                  setConfirmDelete((v) => !v);
                }}
                disabled={deleteEntry.isPending}
              >
                <Trash2 className="h-4 w-4" /> Delete
              </button>
            )}
          </>
        }
      />

      {error && <Alert>{error}</Alert>}

      {confirmDelete && (
        <div className="card border-red-200 bg-red-50/40 p-5">
          <p className="text-sm font-semibold text-red-900">Delete this entry?</p>
          <p className="mt-1 text-[12px] text-red-700">
            This will permanently delete <strong>{data.entry_no}</strong> ({data.status}) and update your ledger
            balances.
          </p>
          <div className="mt-3 flex justify-end gap-2">
            <button className="btn-ghost" onClick={() => setConfirmDelete(false)}>
              Cancel
            </button>
            <button
              className="btn bg-red-600 text-white hover:bg-red-700"
              disabled={deleteEntry.isPending}
              onClick={() => {
                setError(null);
                deleteEntry.mutate();
              }}
            >
              {deleteEntry.isPending && <Spinner />} Delete permanently
            </button>
          </div>
        </div>
      )}

      {showReverse && (
        <div className="card border-red-100 p-5">
          <p className="text-sm font-semibold text-ink">Reverse &amp; cancel this entry</p>
          <p className="mt-1 text-[12px] text-ink-muted">
            Posted entries are protected by accounting rules and cannot be deleted directly. Reversing creates an
            opposite entry so the net ₹ effect becomes zero (ideal for duplicate entries).
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            {['Duplicate entry', 'Entered in error', 'Wrong amount'].map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => setReason(preset)}
                className={`rounded-lg border px-2.5 py-1 text-xs font-medium transition ${
                  reason === preset
                    ? 'border-[#1E3A8A] bg-blue-50 text-[#1E3A8A]'
                    : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                }`}
              >
                {preset}
              </button>
            ))}
          </div>
          <input
            className="input mt-3"
            placeholder="Reason for reversal (required)"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
          />
          <div className="mt-3 flex justify-end gap-2">
            <button className="btn-ghost" onClick={() => setShowReverse(false)}>
              Cancel
            </button>
            <button
              className="btn bg-red-600 text-white hover:bg-red-700"
              disabled={reason.trim().length < 3 || reverse.isPending}
              onClick={() => {
                setError(null);
                reverse.mutate();
              }}
            >
              {reverse.isPending && <Spinner />} Confirm reversal
            </button>
          </div>
        </div>
      )}

      <div className="grid gap-5 lg:grid-cols-[1fr_300px]">
        <div className="card overflow-hidden">
          <div className="border-b border-line px-5 py-4">
            <p className="text-sm font-semibold text-ink">Lines</p>
            <p className="text-[11px] text-ink-muted">Double-entry detail for this journal</p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="table-head">
                  <th className="px-5 py-3 font-semibold">Account</th>
                  <th className="px-5 py-3 font-semibold">Note</th>
                  <th className="px-5 py-3 text-right font-semibold">Debit</th>
                  <th className="px-5 py-3 text-right font-semibold">Credit</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {data.lines.map((line) => (
                  <tr key={line.id} className="hover:bg-slate-50/60">
                    <td className="px-5 py-3.5">
                      <p className="font-semibold text-ink">
                        <span className="mr-2 text-[11px] font-medium text-ink-faint">{line.accountCode}</span>
                        {line.accountName}
                      </p>
                    </td>
                    <td className="max-w-[240px] px-5 py-3.5 text-[12px] text-ink-muted">{line.description || '—'}</td>
                    <td className="px-5 py-3.5 text-right tabular-nums text-[12px] font-medium text-ink">
                      {line.debit ? formatMoney(line.debit, currency) : '—'}
                    </td>
                    <td className="px-5 py-3.5 text-right tabular-nums text-[12px] font-medium text-ink">
                      {line.credit ? formatMoney(line.credit, currency) : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot className="bg-slate-50/70">
                <tr>
                  <td className="px-5 py-3 text-[12px] font-semibold text-ink" colSpan={2}>
                    Totals
                  </td>
                  <td className="px-5 py-3 text-right text-[12px] font-bold tabular-nums text-ink">
                    {formatMoney(totalDebit, currency)}
                  </td>
                  <td className="px-5 py-3 text-right text-[12px] font-bold tabular-nums text-ink">
                    {formatMoney(totalCredit, currency)}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        </div>

        <div className="space-y-4">
          <div className="card p-5">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted">Entry details</p>
            <dl className="mt-3 space-y-3 text-[12px]">
              {[
                ['Status', data.status],
                ['Entry date', formatDate(data.entry_date)],
                ['Created', formatDate(data.created_at)],
                ['Posted', data.posted_at ? formatDate(data.posted_at) : 'Not posted'],
                ['Balanced', Math.abs(totalDebit - totalCredit) < 0.005 ? 'Yes' : 'No'],
              ].map(([label, value]) => (
                <div key={label} className="flex items-center justify-between gap-3">
                  <dt className="text-ink-muted">{label}</dt>
                  <dd className="font-semibold capitalize text-ink">{value}</dd>
                </div>
              ))}
              {data.reversal_entry_id && (
                <div className="flex items-center justify-between gap-3 border-t border-slate-100 pt-2.5">
                  <dt className="text-ink-muted">Reversed by</dt>
                  <dd>
                    <Link href={`/journal/${data.reversal_entry_id}`} className="font-bold text-[#1E3A8A] hover:underline">
                      {data.reversal_entry_no ?? 'View reversal'}
                    </Link>
                  </dd>
                </div>
              )}
              {data.reversal_of && (
                <div className="flex items-center justify-between gap-3 border-t border-slate-100 pt-2.5">
                  <dt className="text-ink-muted">Reversal of</dt>
                  <dd>
                    <Link href={`/journal/${data.reversal_of}`} className="font-bold text-[#1E3A8A] hover:underline">
                      {data.reverses_entry_no ?? 'View original'}
                    </Link>
                  </dd>
                </div>
              )}
              {data.reversal_reason && (
                <div className="border-t border-slate-100 pt-2.5">
                  <dt className="text-ink-muted">Reversal reason</dt>
                  <dd className="mt-0.5 font-medium text-ink">{data.reversal_reason}</dd>
                </div>
              )}
            </dl>
          </div>

          <div className="rounded-2xl border border-gold/25 bg-gold/[0.06] p-4 text-[11px] leading-relaxed text-ink-muted">
            <p className="font-semibold text-[#8a6d12]">Posted entries are immutable</p>
            <p className="mt-1">
              {data.status === 'reversed'
                ? 'This entry was reversed. The reversal entry neutralises its effect in reports.'
                : 'Once posted, this entry cannot be edited or deleted. Use a reversal to correct it.'}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}

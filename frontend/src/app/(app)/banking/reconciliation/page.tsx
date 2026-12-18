'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, Lock, Plus } from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { formatAmount, formatDate } from '@/lib/format';
import { Alert, EmptyState, ErrorState, PageHeader, Spinner, StatusPill, TableSkeleton } from '@/components/ui';
import { Can } from '@/components/Can';

interface BankAccount {
  id: string;
  name: string;
}

interface RecSummary {
  id: string;
  bank_account_name: string;
  statement_date: string;
  status: string;
  closingBalance: number;
  bookBalance: number;
  difference: number;
}

interface RecDetail {
  id: string;
  bankAccountName: string;
  statementDate: string;
  status: string;
  closingBalance: number;
  bookBalance: number;
  difference: number;
  transactions: { id: string; txn_date: string; description: string; debit: number; credit: number; status: string }[];
  ledger: { entry_id: string; entry_no: string; entry_date: string; debit: number; credit: number; description: string }[];
}

export default function ReconciliationPage() {
  const { token, me } = useAuth();
  const qc = useQueryClient();
  const currency = me?.company.currency ?? 'INR';

  const [activeId, setActiveId] = useState<string | null>(null);
  const [showNew, setShowNew] = useState(false);
  const [bankAccountId, setBankAccountId] = useState('');
  const [statementDate, setStatementDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [closingBalance, setClosingBalance] = useState('');
  const [err, setErr] = useState<string | null>(null);

  const banks = useQuery({
    queryKey: ['bank-accounts', token],
    queryFn: () => apiFetch<{ data: BankAccount[] }>('/api/banking/bank-accounts', { token }),
    enabled: !!token,
  });

  const recs = useQuery({
    queryKey: ['reconciliations', token],
    queryFn: () => apiFetch<{ data: RecSummary[] }>('/api/banking/reconciliations', { token }),
    enabled: !!token,
  });

  const detail = useQuery({
    queryKey: ['reconciliation-detail', token, activeId],
    queryFn: () => apiFetch<{ data: RecDetail }>(`/api/banking/reconciliations/${activeId}`, { token }),
    enabled: !!token && !!activeId,
  });

  const startRec = useMutation({
    mutationFn: () =>
      apiFetch<{ data: { id: string } }>('/api/banking/reconciliations', {
        token,
        method: 'POST',
        body: { bankAccountId: bankAccountId || banks.data?.data[0]?.id, statementDate, closingBalance: Number(closingBalance) },
      }),
    onSuccess: (res) => {
      setShowNew(false);
      setClosingBalance('');
      setActiveId(res.data.id);
      setErr(null);
      qc.invalidateQueries({ queryKey: ['reconciliations'] });
    },
    onError: (e) => setErr(e instanceof Error ? e.message : 'Could not start reconciliation'),
  });

  const toggleMatch = useMutation({
    mutationFn: ({ transactionId, matched }: { transactionId: string; matched: boolean }) =>
      apiFetch(`/api/banking/reconciliations/${activeId}/match`, { token, method: 'POST', body: { transactionId, matched } }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['reconciliation-detail', token, activeId] }),
    onError: (e) => setErr(e instanceof Error ? e.message : 'Could not update match'),
  });

  const finalize = useMutation({
    mutationFn: () => apiFetch(`/api/banking/reconciliations/${activeId}/finalize`, { token, method: 'POST' }),
    onSuccess: () => {
      setErr(null);
      qc.invalidateQueries({ queryKey: ['reconciliations'] });
      qc.invalidateQueries({ queryKey: ['reconciliation-detail', token, activeId] });
    },
    onError: (e) => setErr(e instanceof Error ? e.message : 'Could not finalize'),
  });

  return (
    <div className="space-y-6">
      <PageHeader
        title="Bank Reconciliation"
        subtitle="Match bank statement lines against your general ledger and lock reconciled periods."
        actions={
          <>
            <Link href="/banking" className="btn-ghost">Bank accounts</Link>
            <Can module="banking" action="create">
              <button onClick={() => setShowNew((v) => !v)} className="btn-primary">
                <Plus className="h-4 w-4" /> Start reconciliation
              </button>
            </Can>
          </>
        }
      />

      {err && <Alert>{err}</Alert>}

      {showNew && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            startRec.mutate();
          }}
          className="card grid gap-4 p-5 sm:grid-cols-4"
        >
          <div>
            <label className="label">Bank account</label>
            <select className="input" value={bankAccountId || banks.data?.data[0]?.id || ''} onChange={(e) => setBankAccountId(e.target.value)}>
              {(banks.data?.data ?? []).map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
            </select>
          </div>
          <div>
            <label className="label">Statement date</label>
            <input type="date" className="input" value={statementDate} onChange={(e) => setStatementDate(e.target.value)} required />
          </div>
          <div>
            <label className="label">Statement closing balance</label>
            <input type="number" step="0.01" className="input" value={closingBalance} onChange={(e) => setClosingBalance(e.target.value)} required />
          </div>
          <div className="flex items-end justify-end gap-2">
            <button type="button" onClick={() => setShowNew(false)} className="btn-ghost">Cancel</button>
            <button type="submit" disabled={startRec.isPending} className="btn-primary">
              {startRec.isPending && <Spinner />} Start
            </button>
          </div>
        </form>
      )}

      <div className="card overflow-hidden">
        <div className="border-b border-line px-5 py-3.5">
          <p className="text-sm font-semibold text-ink">Reconciliation sessions</p>
        </div>
        {recs.isLoading ? (
          <TableSkeleton cols={5} />
        ) : recs.isError ? (
          <ErrorState message={recs.error instanceof Error ? recs.error.message : undefined} onRetry={() => recs.refetch()} />
        ) : (recs.data?.data.length ?? 0) === 0 ? (
          <EmptyState title="No reconciliations yet" hint="Start a reconciliation with your bank statement closing balance." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="table-head">
                  <th className="px-5 py-2.5">Account</th>
                  <th className="px-5 py-2.5">Statement date</th>
                  <th className="px-5 py-2.5 text-right">Statement</th>
                  <th className="px-5 py-2.5 text-right">Book balance</th>
                  <th className="px-5 py-2.5 text-right">Difference</th>
                  <th className="px-5 py-2.5">Status</th>
                  <th className="px-5 py-2.5 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {recs.data?.data.map((r) => (
                  <tr key={r.id} className="hover:bg-slate-50/60">
                    <td className="px-5 py-3 font-medium text-ink">{r.bank_account_name}</td>
                    <td className="px-5 py-3 text-[12px] text-ink-muted">{formatDate(r.statement_date)}</td>
                    <td className="px-5 py-3 text-right tabular-nums">{formatAmount(r.closingBalance, currency)}</td>
                    <td className="px-5 py-3 text-right tabular-nums">{formatAmount(r.bookBalance, currency)}</td>
                    <td className={`px-5 py-3 text-right font-semibold tabular-nums ${r.difference === 0 ? 'text-emerald-700' : 'text-red-600'}`}>
                      {formatAmount(r.difference, currency)}
                    </td>
                    <td className="px-5 py-3"><StatusPill status={r.status} /></td>
                    <td className="px-5 py-3 text-right">
                      <button onClick={() => setActiveId(r.id)} className="btn-ghost !px-3 !py-1.5 !text-xs">
                        {activeId === r.id ? 'Viewing' : 'Open'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {activeId && detail.data?.data && (
        <div className="space-y-4">
          <div className="card flex flex-wrap items-center justify-between gap-4 p-5">
            <div>
              <p className="text-sm font-semibold text-navy">
                {detail.data.data.bankAccountName} · {formatDate(detail.data.data.statementDate)}
              </p>
              <p className="mt-1 text-xs text-ink-muted">
                Statement {formatAmount(detail.data.data.closingBalance, currency)} · Book{' '}
                {formatAmount(detail.data.data.bookBalance, currency)} · Difference{' '}
                <span className="font-semibold">{formatAmount(detail.data.data.difference, currency)}</span>
              </p>
            </div>
            {detail.data.data.status !== 'completed' && (
              <Can module="banking" action="edit">
                <button disabled={finalize.isPending} onClick={() => finalize.mutate()} className="btn-primary">
                  <Lock className="h-4 w-4" /> Finalize reconciliation
                </button>
              </Can>
            )}
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <div className="card overflow-hidden">
              <div className="border-b border-line px-5 py-3">
                <p className="text-sm font-semibold text-ink">Statement lines</p>
              </div>
              <div className="divide-y divide-line">
                {detail.data.data.transactions.length === 0 ? (
                  <p className="px-5 py-6 text-center text-xs text-ink-muted">No statement lines to match.</p>
                ) : (
                  detail.data.data.transactions.map((t) => {
                    const matched = t.status === 'reconciled';
                    return (
                      <div key={t.id} className="flex items-center justify-between gap-3 px-5 py-3 text-sm">
                        <div className="min-w-0">
                          <p className="truncate font-medium text-ink">{t.description}</p>
                          <p className="text-[11px] text-ink-muted">{formatDate(t.txn_date)}</p>
                        </div>
                        <div className="flex items-center gap-3 shrink-0">
                          <span className="font-semibold tabular-nums">
                            {t.debit > 0 ? `+${formatAmount(t.debit, currency)}` : `-${formatAmount(t.credit, currency)}`}
                          </span>
                          {detail.data.data.status !== 'completed' && (
                            <button
                              onClick={() => toggleMatch.mutate({ transactionId: t.id, matched: !matched })}
                              className={`rounded-lg border px-2.5 py-1 text-xs font-semibold ${
                                matched ? 'border-emerald-300 bg-emerald-50 text-emerald-700' : 'border-line text-ink-muted'
                              }`}
                            >
                              {matched ? <><Check className="inline h-3 w-3" /> Matched</> : 'Match'}
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>

            <div className="card overflow-hidden">
              <div className="border-b border-line px-5 py-3">
                <p className="text-sm font-semibold text-ink">Posted GL entries</p>
              </div>
              <div className="divide-y divide-line">
                {detail.data.data.ledger.length === 0 ? (
                  <p className="px-5 py-6 text-center text-xs text-ink-muted">No ledger postings up to statement date.</p>
                ) : (
                  detail.data.data.ledger.map((l, idx) => (
                    <div key={`${l.entry_id}-${idx}`} className="flex items-center justify-between gap-3 px-5 py-3 text-sm">
                      <div className="min-w-0">
                        <Link href={`/journal/${l.entry_id}`} className="font-semibold text-brand hover:underline">
                          {l.entry_no}
                        </Link>
                        <p className="truncate text-[11px] text-ink-muted">{formatDate(l.entry_date)} · {l.description}</p>
                      </div>
                      <span className="shrink-0 font-semibold tabular-nums">
                        {l.debit > 0 ? `+${formatAmount(l.debit, currency)}` : `-${formatAmount(l.credit, currency)}`}
                      </span>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

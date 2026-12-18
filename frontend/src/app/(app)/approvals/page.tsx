'use client';

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Banknote, CheckCircle2, XCircle } from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { formatAmount, formatDate } from '@/lib/format';
import { Alert, EmptyState, ErrorState, PageHeader, Spinner, StatusPill, TableSkeleton } from '@/components/ui';
import { Can } from '@/components/Can';

interface ExpenseRow {
  id: string;
  expense_date: string;
  amount: number;
  status: string;
  description: string;
  justification: string | null;
  categoryName: string | null;
  departmentName: string | null;
  createdByName: string | null;
}

interface BankAccount {
  id: string;
  name: string;
  type: string;
  balance: number;
}

export default function ApprovalsPage() {
  const { token, me } = useAuth();
  const qc = useQueryClient();
  const currency = me?.company.currency ?? 'INR';

  const [tab, setTab] = useState<'submitted' | 'approved' | 'rejected' | 'paid'>('submitted');
  const [err, setErr] = useState<string | null>(null);
  const [rejectId, setRejectId] = useState<string | null>(null);
  const [rejectComment, setRejectComment] = useState('');
  const [payId, setPayId] = useState<string | null>(null);
  const [bankAccountId, setBankAccountId] = useState('');
  const [method, setMethod] = useState<'neft' | 'upi' | 'cash' | 'cheque' | 'card' | 'other'>('neft');

  const expenses = useQuery({
    queryKey: ['approvals', token, tab],
    queryFn: () => apiFetch<{ data: ExpenseRow[] }>(`/api/expenses?status=${tab}&pageSize=50`, { token }),
    enabled: !!token,
  });

  const banks = useQuery({
    queryKey: ['bank-accounts', token],
    queryFn: () => apiFetch<{ data: BankAccount[] }>('/api/banking/bank-accounts', { token }),
    enabled: !!token,
  });

  const approve = useMutation({
    mutationFn: (id: string) => apiFetch(`/api/expenses/${id}/approve`, { token, method: 'POST' }),
    onSuccess: () => {
      setErr(null);
      qc.invalidateQueries({ queryKey: ['approvals'] });
    },
    onError: (e) => setErr(e instanceof Error ? e.message : 'Could not approve expense'),
  });

  const reject = useMutation({
    mutationFn: () => apiFetch(`/api/expenses/${rejectId}/reject`, { token, method: 'POST', body: { comment: rejectComment } }),
    onSuccess: () => {
      setRejectId(null);
      setRejectComment('');
      setErr(null);
      qc.invalidateQueries({ queryKey: ['approvals'] });
    },
    onError: (e) => setErr(e instanceof Error ? e.message : 'Could not reject expense'),
  });

  const pay = useMutation({
    mutationFn: () =>
      apiFetch(`/api/expenses/${payId}/pay`, {
        token,
        method: 'POST',
        body: { bankAccountId, method },
      }),
    onSuccess: () => {
      setPayId(null);
      setErr(null);
      qc.invalidateQueries({ queryKey: ['approvals'] });
      qc.invalidateQueries({ queryKey: ['bank-accounts'] });
    },
    onError: (e) => setErr(e instanceof Error ? e.message : 'Could not record payment'),
  });

  return (
    <div className="space-y-5">
      <PageHeader
        title="Expense Approvals"
        subtitle="Review submitted expenses, post approved items to Accounts Payable, and record payout."
      />

      {err && <Alert>{err}</Alert>}

      <div className="flex flex-wrap gap-2">
        {(['submitted', 'approved', 'paid', 'rejected'] as const).map((s) => (
          <button
            key={s}
            onClick={() => setTab(s)}
            className={`rounded-xl px-4 py-2 text-sm font-semibold capitalize transition ${
              tab === s ? 'bg-brand text-white' : 'border border-line bg-white text-ink-muted hover:text-ink'
            }`}
          >
            {s === 'submitted' ? 'Pending approval' : s}
          </button>
        ))}
      </div>

      {rejectId && (
        <div className="card space-y-3 p-5">
          <p className="text-sm font-semibold text-navy">Reason for rejection</p>
          <input
            className="input"
            placeholder="Explain what needs correction (at least 3 characters)"
            value={rejectComment}
            onChange={(e) => setRejectComment(e.target.value)}
          />
          <div className="flex justify-end gap-2">
            <button onClick={() => setRejectId(null)} className="btn-ghost">Cancel</button>
            <button disabled={reject.isPending || rejectComment.trim().length < 3} onClick={() => reject.mutate()} className="btn-primary !bg-red-600 hover:!bg-red-700">
              {reject.isPending && <Spinner />} Reject expense
            </button>
          </div>
        </div>
      )}

      {payId && (
        <div className="card space-y-4 p-5">
          <p className="text-sm font-semibold text-navy">Pay approved expense</p>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="label" htmlFor="payBank">Bank / cash account</label>
              <select id="payBank" className="input" value={bankAccountId} onChange={(e) => setBankAccountId(e.target.value)}>
                <option value="">Select account…</option>
                {(banks.data?.data ?? []).map((b) => (
                  <option key={b.id} value={b.id}>{b.name} ({formatAmount(b.balance, currency)})</option>
                ))}
              </select>
            </div>
            <div>
              <label className="label" htmlFor="payMethod">Payment method</label>
              <select id="payMethod" className="input" value={method} onChange={(e) => setMethod(e.target.value as typeof method)}>
                <option value="neft">NEFT / RTGS</option>
                <option value="upi">UPI</option>
                <option value="cash">Cash</option>
                <option value="cheque">Cheque</option>
                <option value="card">Card</option>
                <option value="other">Other</option>
              </select>
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <button onClick={() => setPayId(null)} className="btn-ghost">Cancel</button>
            <button disabled={pay.isPending || !bankAccountId} onClick={() => pay.mutate()} className="btn-primary">
              {pay.isPending && <Spinner />} Confirm payment
            </button>
          </div>
        </div>
      )}

      <div className="card overflow-hidden">
        {expenses.isLoading ? (
          <TableSkeleton cols={6} />
        ) : expenses.isError ? (
          <ErrorState message={expenses.error instanceof Error ? expenses.error.message : undefined} onRetry={() => expenses.refetch()} />
        ) : (expenses.data?.data.length ?? 0) === 0 ? (
          <EmptyState title={`No ${tab} expenses`} hint="Submitted expenses from employees appear here for review." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="table-head">
                  <th className="px-5 py-2.5">Date</th>
                  <th className="px-5 py-2.5">Description</th>
                  <th className="px-5 py-2.5">Category</th>
                  <th className="px-5 py-2.5">Submitted by</th>
                  <th className="px-5 py-2.5 text-right">Amount</th>
                  <th className="px-5 py-2.5">Status</th>
                  <th className="px-5 py-2.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {expenses.data?.data.map((ex) => (
                  <tr key={ex.id} className="hover:bg-slate-50/60">
                    <td className="px-5 py-3 text-[12px] text-ink-muted whitespace-nowrap">{formatDate(ex.expense_date)}</td>
                    <td className="px-5 py-3">
                      <p className="font-medium text-ink">{ex.description}</p>
                      {ex.justification && <p className="text-[11px] text-ink-muted">{ex.justification}</p>}
                    </td>
                    <td className="px-5 py-3 text-[12px] text-ink-muted">{ex.categoryName ?? '—'}</td>
                    <td className="px-5 py-3 text-[12px] text-ink-muted">{ex.createdByName ?? '—'}</td>
                    <td className="px-5 py-3 text-right font-semibold tabular-nums">{formatAmount(ex.amount, currency)}</td>
                    <td className="px-5 py-3"><StatusPill status={ex.status} /></td>
                    <td className="px-5 py-3 text-right">
                      <Can module="expenses" action="approve">
                        <div className="inline-flex items-center gap-1.5">
                          {ex.status === 'submitted' && (
                            <>
                              <button onClick={() => approve.mutate(ex.id)} className="btn-primary !px-2.5 !py-1.5 !text-xs">
                                <CheckCircle2 className="h-3.5 w-3.5" /> Approve
                              </button>
                              <button onClick={() => setRejectId(ex.id)} className="btn-ghost !px-2.5 !py-1.5 !text-xs text-red-600">
                                <XCircle className="h-3.5 w-3.5" /> Reject
                              </button>
                            </>
                          )}
                          {ex.status === 'approved' && (
                            <button
                              onClick={() => {
                                setPayId(ex.id);
                                if (!bankAccountId && banks.data?.data[0]) setBankAccountId(banks.data.data[0].id);
                              }}
                              className="btn-primary !px-2.5 !py-1.5 !text-xs"
                            >
                              <Banknote className="h-3.5 w-3.5" /> Pay
                            </button>
                          )}
                        </div>
                      </Can>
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

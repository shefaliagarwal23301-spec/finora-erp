'use client';

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, FileUp, Plus, Send, Trash2 } from 'lucide-react';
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
  category_id: string;
  department_id: string | null;
  categoryName: string | null;
  departmentName: string | null;
  vendorName: string | null;
  createdByName: string | null;
  receiptPath: string | null;
  claim_id: string | null;
}

interface ClaimRow {
  id: string;
  title: string;
  status: string;
  totalAmount: number;
  claimantName: string | null;
  expenseCount: number;
  created_at: string;
}

interface OptionItem {
  id: string;
  name: string;
  is_active?: boolean;
}

export default function ExpensesPage() {
  const { token, me } = useAuth();
  const qc = useQueryClient();
  const currency = me?.company.currency ?? 'INR';

  const [status, setStatus] = useState('');
  const [showNew, setShowNew] = useState(false);
  const [showClaim, setShowClaim] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const [expenseDate, setExpenseDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [categoryId, setCategoryId] = useState('');
  const [departmentId, setDepartmentId] = useState('');
  const [contactId, setContactId] = useState('');
  const [amount, setAmount] = useState('');
  const [description, setDescription] = useState('');
  const [justification, setJustification] = useState('');

  const [claimTitle, setClaimTitle] = useState('');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  const params = new URLSearchParams({ pageSize: '50' });
  if (status) params.set('status', status);

  const expenses = useQuery({
    queryKey: ['expenses', token, status],
    queryFn: () => apiFetch<{ data: ExpenseRow[] }>(`/api/expenses?${params.toString()}`, { token }),
    enabled: !!token,
  });

  const claims = useQuery({
    queryKey: ['claims', token],
    queryFn: () => apiFetch<{ data: ClaimRow[] }>('/api/claims', { token }),
    enabled: !!token,
  });

  const categories = useQuery({
    queryKey: ['expense-categories', token],
    queryFn: () => apiFetch<{ data: OptionItem[] }>('/api/expense-categories', { token }),
    enabled: !!token,
  });

  const departments = useQuery({
    queryKey: ['departments', token],
    queryFn: () => apiFetch<{ data: OptionItem[] }>('/api/departments', { token }),
    enabled: !!token,
  });

  const vendors = useQuery({
    queryKey: ['vendors', token],
    queryFn: () => apiFetch<{ data: { id: string; name: string }[] }>('/api/parties?kind=vendor', { token }),
    enabled: !!token,
  });

  const limitCheck = useQuery({
    queryKey: ['expense-limit', token, categoryId, departmentId, amount],
    queryFn: () => {
      const q = new URLSearchParams({ categoryId, amount: String(Number(amount) || 0) });
      if (departmentId) q.set('departmentId', departmentId);
      return apiFetch<{ data: { spent: number; limit: number | null; exceeded: boolean } }>(`/api/expenses/limits?${q.toString()}`, { token });
    },
    enabled: !!token && !!categoryId && Number(amount) > 0,
  });

  const createExpense = useMutation({
    mutationFn: () =>
      apiFetch('/api/expenses', {
        token,
        method: 'POST',
        body: {
          expenseDate,
          categoryId,
          departmentId: departmentId || null,
          contactId: contactId || null,
          amount: Number(amount),
          description,
          justification: justification.trim() || null,
        },
      }),
    onSuccess: () => {
      setShowNew(false);
      setAmount('');
      setDescription('');
      setJustification('');
      setErr(null);
      qc.invalidateQueries({ queryKey: ['expenses'] });
    },
    onError: (e) => setErr(e instanceof Error ? e.message : 'Could not save expense'),
  });

  const submitExpense = useMutation({
    mutationFn: ({ id, just }: { id: string; just?: string }) =>
      apiFetch(`/api/expenses/${id}/submit`, { token, method: 'POST', body: just ? { justification: just } : {} }),
    onSuccess: () => {
      setErr(null);
      qc.invalidateQueries({ queryKey: ['expenses'] });
    },
    onError: (e) => setErr(e instanceof Error ? e.message : 'Could not submit expense'),
  });

  const deleteExpense = useMutation({
    mutationFn: (id: string) => apiFetch(`/api/expenses/${id}`, { token, method: 'DELETE' }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['expenses'] }),
    onError: (e) => setErr(e instanceof Error ? e.message : 'Could not delete expense'),
  });

  const createClaim = useMutation({
    mutationFn: () => apiFetch('/api/claims', { token, method: 'POST', body: { title: claimTitle, expenseIds: selectedIds } }),
    onSuccess: () => {
      setShowClaim(false);
      setClaimTitle('');
      setSelectedIds([]);
      setErr(null);
      qc.invalidateQueries({ queryKey: ['claims'] });
      qc.invalidateQueries({ queryKey: ['expenses'] });
    },
    onError: (e) => setErr(e instanceof Error ? e.message : 'Could not create claim'),
  });

  const submitClaim = useMutation({
    mutationFn: (id: string) => apiFetch(`/api/claims/${id}/submit`, { token, method: 'POST' }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['claims'] });
      qc.invalidateQueries({ queryKey: ['expenses'] });
    },
    onError: (e) => setErr(e instanceof Error ? e.message : 'Could not submit claim'),
  });

  async function uploadReceipt(expenseId: string, file: File) {
    setErr(null);
    try {
      const buf = await file.arrayBuffer();
      const bytes = new Uint8Array(buf);
      let binary = '';
      for (let i = 0; i < bytes.length; i += 1) binary += String.fromCharCode(bytes[i]);
      const dataBase64 = btoa(binary);
      await apiFetch(`/api/expenses/${expenseId}/receipt`, {
        token,
        method: 'POST',
        body: { fileName: file.name, contentType: file.type || 'image/png', dataBase64 },
      });
      qc.invalidateQueries({ queryKey: ['expenses'] });
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Receipt upload failed');
    }
  }

  const draftUnclaimed = (expenses.data?.data ?? []).filter((e) => ['draft', 'rejected'].includes(e.status) && !e.claim_id);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Expenses & Claims"
        subtitle="Record business expenses, attach receipts, check category spending limits and submit for approval."
        actions={
          <Can module="expenses" action="create">
            <button onClick={() => setShowClaim((v) => !v)} className="btn-ghost">
              Group into claim
            </button>
            <button onClick={() => setShowNew((v) => !v)} className="btn-primary">
              <Plus className="h-4 w-4" /> New expense
            </button>
          </Can>
        }
      />

      {err && <Alert>{err}</Alert>}

      {showNew && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            createExpense.mutate();
          }}
          className="card space-y-4 p-5"
        >
          <p className="text-sm font-semibold text-navy">New draft expense</p>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <label className="label" htmlFor="edate">Date</label>
              <input id="edate" type="date" className="input" value={expenseDate} onChange={(e) => setExpenseDate(e.target.value)} required />
            </div>
            <div>
              <label className="label" htmlFor="ecat">Category</label>
              <select id="ecat" className="input" value={categoryId} onChange={(e) => setCategoryId(e.target.value)} required>
                <option value="">Select category…</option>
                {(categories.data?.data ?? []).filter((c) => c.is_active !== false).map((c) => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="label" htmlFor="edept">Department</label>
              <select id="edept" className="input" value={departmentId} onChange={(e) => setDepartmentId(e.target.value)}>
                <option value="">Optional</option>
                {(departments.data?.data ?? []).filter((d) => d.is_active !== false).map((d) => (
                  <option key={d.id} value={d.id}>{d.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="label" htmlFor="eamt">Amount</label>
              <input id="eamt" type="number" step="0.01" min="0.01" className="input" value={amount} onChange={(e) => setAmount(e.target.value)} required />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="label" htmlFor="edesc">Description</label>
              <input id="edesc" className="input" placeholder="Travel, software subscription, office supplies…" value={description} onChange={(e) => setDescription(e.target.value)} required minLength={3} />
            </div>
            <div>
              <label className="label" htmlFor="evendor">Vendor (optional)</label>
              <select id="evendor" className="input" value={contactId} onChange={(e) => setContactId(e.target.value)}>
                <option value="">None</option>
                {(vendors.data?.data ?? []).map((v) => (
                  <option key={v.id} value={v.id}>{v.name}</option>
                ))}
              </select>
            </div>
          </div>

          {limitCheck.data?.data.exceeded && (
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">
              Exceeds spending limit ({formatAmount(limitCheck.data.data.limit ?? 0, currency)}). Add a justification of at least 10 characters before submitting.
            </div>
          )}

          <div>
            <label className="label" htmlFor="ejust">Justification (required if over limit)</label>
            <input id="ejust" className="input" value={justification} onChange={(e) => setJustification(e.target.value)} placeholder="Optional business note" />
          </div>

          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setShowNew(false)} className="btn-ghost">Cancel</button>
            <button type="submit" disabled={createExpense.isPending} className="btn-primary">
              {createExpense.isPending && <Spinner />} Save draft
            </button>
          </div>
        </form>
      )}

      {showClaim && (
        <div className="card space-y-4 p-5">
          <p className="text-sm font-semibold text-navy">Create expense claim</p>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="label" htmlFor="ctitle">Claim title</label>
              <input id="ctitle" className="input" placeholder="e.g. Mumbai client visit" value={claimTitle} onChange={(e) => setClaimTitle(e.target.value)} />
            </div>
          </div>
          {draftUnclaimed.length === 0 ? (
            <p className="text-xs text-ink-muted">No unclaimed draft expenses available.</p>
          ) : (
            <div className="divide-y divide-line rounded-xl border border-line">
              {draftUnclaimed.map((ex) => {
                const checked = selectedIds.includes(ex.id);
                return (
                  <label key={ex.id} className="flex cursor-pointer items-center justify-between px-4 py-2.5 text-sm hover:bg-slate-50">
                    <span className="flex items-center gap-3">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() =>
                          setSelectedIds((prev) => (checked ? prev.filter((x) => x !== ex.id) : [...prev, ex.id]))
                        }
                      />
                      <span>{ex.description}</span>
                      <span className="text-xs text-ink-muted">{formatDate(ex.expense_date)}</span>
                    </span>
                    <span className="font-semibold tabular-nums">{formatAmount(ex.amount, currency)}</span>
                  </label>
                );
              })}
            </div>
          )}
          <div className="flex justify-end gap-2">
            <button onClick={() => setShowClaim(false)} className="btn-ghost">Cancel</button>
            <button
              disabled={createClaim.isPending || !claimTitle.trim() || selectedIds.length === 0}
              onClick={() => createClaim.mutate()}
              className="btn-primary"
            >
              {createClaim.isPending && <Spinner />} Create claim
            </button>
          </div>
        </div>
      )}

      <div className="card flex flex-wrap items-center gap-3 p-4">
        <label className="label !mb-0" htmlFor="statusFilter">Status</label>
        <select id="statusFilter" className="input !w-44" value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="">All statuses</option>
          <option value="draft">Draft</option>
          <option value="submitted">Submitted</option>
          <option value="approved">Approved</option>
          <option value="rejected">Rejected</option>
          <option value="paid">Paid</option>
        </select>
      </div>

      <div className="card overflow-hidden">
        {expenses.isLoading ? (
          <TableSkeleton cols={6} />
        ) : expenses.isError ? (
          <ErrorState message={expenses.error instanceof Error ? expenses.error.message : undefined} onRetry={() => expenses.refetch()} />
        ) : (expenses.data?.data.length ?? 0) === 0 ? (
          <EmptyState title="No expenses yet" hint="Record an expense draft and submit it for approval." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="table-head">
                  <th className="px-5 py-2.5">Date</th>
                  <th className="px-5 py-2.5">Description</th>
                  <th className="px-5 py-2.5">Category</th>
                  <th className="px-5 py-2.5">Department</th>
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
                      <p className="text-[11px] text-ink-muted">
                        {ex.createdByName ?? '—'}{ex.vendorName ? ` · ${ex.vendorName}` : ''}
                      </p>
                    </td>
                    <td className="px-5 py-3 text-[12px] text-ink-muted">{ex.categoryName ?? '—'}</td>
                    <td className="px-5 py-3 text-[12px] text-ink-muted">{ex.departmentName ?? '—'}</td>
                    <td className="px-5 py-3 text-right font-semibold tabular-nums">{formatAmount(ex.amount, currency)}</td>
                    <td className="px-5 py-3"><StatusPill status={ex.status} /></td>
                    <td className="px-5 py-3 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        {['draft', 'rejected'].includes(ex.status) && (
                          <Can module="expenses" action="create">
                            <label className="btn-ghost !px-2.5 !py-1.5 !text-xs cursor-pointer" title="Upload receipt">
                              <FileUp className="h-3.5 w-3.5" />
                              <input
                                type="file"
                                accept="image/png,image/jpeg,application/pdf"
                                className="hidden"
                                onChange={(e) => {
                                  const f = e.target.files?.[0];
                                  if (f) uploadReceipt(ex.id, f);
                                }}
                              />
                            </label>
                            <button
                              onClick={() => submitExpense.mutate({ id: ex.id, just: ex.justification ?? undefined })}
                              className="btn-primary !px-2.5 !py-1.5 !text-xs"
                            >
                              <Send className="h-3.5 w-3.5" /> Submit
                            </button>
                          </Can>
                        )}
                        {ex.status === 'draft' && (
                          <Can module="expenses" action="delete">
                            <button
                              onClick={() => deleteExpense.mutate(ex.id)}
                              className="btn-ghost !px-2 !py-1.5 !text-xs text-red-600"
                              title="Delete draft"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </Can>
                        )}
                        {ex.receiptPath && <span className="text-[11px] text-emerald-700 inline-flex items-center gap-0.5"><Check className="h-3 w-3" /> Receipt</span>}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {(claims.data?.data.length ?? 0) > 0 && (
        <div className="card overflow-hidden">
          <div className="border-b border-line px-5 py-3.5">
            <p className="text-sm font-semibold text-ink">Expense claims</p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="table-head">
                  <th className="px-5 py-2.5">Title</th>
                  <th className="px-5 py-2.5">Claimant</th>
                  <th className="px-5 py-2.5 text-right">Items</th>
                  <th className="px-5 py-2.5 text-right">Total</th>
                  <th className="px-5 py-2.5">Status</th>
                  <th className="px-5 py-2.5 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {claims.data?.data.map((c) => (
                  <tr key={c.id} className="hover:bg-slate-50/60">
                    <td className="px-5 py-3 font-medium text-ink">{c.title}</td>
                    <td className="px-5 py-3 text-[12px] text-ink-muted">{c.claimantName ?? '—'}</td>
                    <td className="px-5 py-3 text-right tabular-nums">{c.expenseCount}</td>
                    <td className="px-5 py-3 text-right font-semibold tabular-nums">{formatAmount(c.totalAmount, currency)}</td>
                    <td className="px-5 py-3"><StatusPill status={c.status} /></td>
                    <td className="px-5 py-3 text-right">
                      {c.status === 'draft' && (
                        <button onClick={() => submitClaim.mutate(c.id)} className="btn-primary !px-2.5 !py-1.5 !text-xs">
                          Submit claim
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}

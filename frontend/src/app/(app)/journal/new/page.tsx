'use client';

import Link from 'next/link';
import { Suspense, useEffect, useMemo, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useFieldArray, useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import {
  ArrowLeft,
  ArrowLeftRight,
  Calendar,
  CheckCircle2,
  FileText,
  Info,
  Plus,
  Save,
  Trash2,
} from 'lucide-react';
import { apiFetch, ApiError } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { formatMoney } from '@/lib/format';
import type { Account, JournalEntryDetail } from '@/lib/types';
import { Alert, PageHeader, Spinner } from '@/components/ui';
import { SidebarFinanceIcon } from '@/components/FinanceIcons';

const lineSchema = z
  .object({
    accountId: z.string().min(1, 'Select an account'),
    debit: z.number({ invalid_type_error: 'Enter an amount' }).min(0, 'Cannot be negative'),
    credit: z.number({ invalid_type_error: 'Enter an amount' }).min(0, 'Cannot be negative'),
    description: z.string().max(300).optional(),
  })
  .superRefine((line, ctx) => {
    if ((line.debit > 0) === (line.credit > 0)) {
      ctx.addIssue({ code: 'custom', message: 'Use either debit or credit', path: ['debit'] });
    }
  });

const schema = z
  .object({
    entryDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Choose a date'),
    memo: z.string().trim().min(3, 'Add a description (at least 3 characters)').max(500),
    lines: z.array(lineSchema).min(2, 'Add at least two lines'),
  })
  .refine(
    (v) => {
      const debit = v.lines.reduce((s, l) => s + (Number(l.debit) || 0), 0);
      const credit = v.lines.reduce((s, l) => s + (Number(l.credit) || 0), 0);
      return Math.abs(debit - credit) < 0.005 && debit > 0;
    },
    { message: 'Total debit must equal total credit and be greater than zero', path: ['lines'] },
  );

type FormValues = z.infer<typeof schema>;

function NewOrEditJournalEntry() {
  const { token, me, can } = useAuth();
  const router = useRouter();
  const searchParams = useSearchParams();
  const editId = searchParams?.get('edit') ?? '';
  const queryClient = useQueryClient();

  const [serverError, setServerError] = useState<string | null>(null);
  const [mode, setMode] = useState<'draft' | 'post' | null>(null);
  const [hydratedEditId, setHydratedEditId] = useState<string | null>(null);
  const [replacePosted, setReplacePosted] = useState(true);

  const accounts = useQuery({
    queryKey: ['accounts', token],
    queryFn: () => apiFetch<{ data: Account[] }>('/api/accounts', { token }),
    enabled: !!token,
  });

  const existingEntry = useQuery({
    queryKey: ['journal-entry-edit', editId, token],
    queryFn: () => apiFetch<{ data: JournalEntryDetail }>(`/api/journal-entries/${editId}`, { token }),
    enabled: !!token && !!editId,
  });

  const {
    register,
    control,
    reset,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      entryDate: new Date().toISOString().slice(0, 10),
      memo: '',
      lines: [
        { accountId: '', debit: 0, credit: 0, description: '' },
        { accountId: '', debit: 0, credit: 0, description: '' },
      ],
    },
  });

  useEffect(() => {
    const entry = existingEntry.data?.data;
    if (!entry || !editId || hydratedEditId === editId) return;
    reset({
      entryDate: String(entry.entry_date).slice(0, 10),
      memo: entry.memo ?? '',
      lines:
        entry.lines.length >= 2
          ? entry.lines.map((l) => ({
              accountId: l.accountId,
              debit: Number(l.debit) || 0,
              credit: Number(l.credit) || 0,
              description: l.description ?? '',
            }))
          : [
              { accountId: '', debit: 0, credit: 0, description: '' },
              { accountId: '', debit: 0, credit: 0, description: '' },
            ],
    });
    setHydratedEditId(editId);
  }, [existingEntry.data, editId, hydratedEditId, reset]);

  const { fields, append, remove } = useFieldArray({ control, name: 'lines' });
  const watched = useWatch({ control, name: 'lines' }) ?? [];
  const totals = useMemo(() => {
    const debit = watched.reduce((s, l) => s + (Number(l?.debit) || 0), 0);
    const credit = watched.reduce((s, l) => s + (Number(l?.credit) || 0), 0);
    const diff = Math.abs(debit - credit);
    return { debit, credit, diff, balanced: diff < 0.005 && debit > 0 };
  }, [watched]);

  const canWrite = can('company_admin', 'finance_manager', 'accountant');
  const canPost = can('company_admin', 'finance_manager');
  const editingData = existingEntry.data?.data;
  const isDraftEdit = Boolean(editId && editingData?.status === 'draft');
  const isPostedEdit = Boolean(editId && editingData && editingData.status !== 'draft');

  async function save(values: FormValues, post: boolean) {
    setServerError(null);
    setMode(post ? 'post' : 'draft');
    const payload = {
      entryDate: values.entryDate,
      memo: values.memo,
      lines: values.lines.map((l) => ({
        accountId: l.accountId,
        debit: Number(l.debit) || 0,
        credit: Number(l.credit) || 0,
        description: l.description ?? '',
      })),
    };

    try {
      let targetId = editId;

      if (isDraftEdit) {
        await apiFetch(`/api/journal-entries/${editId}`, {
          method: 'PATCH',
          token,
          body: payload,
        });
        if (post) {
          await apiFetch(`/api/journal-entries/${editId}/post`, { method: 'POST', token, body: {} });
        }
      } else {
        if (isPostedEdit && editingData?.status === 'posted' && replacePosted && canPost && post) {
          await apiFetch(`/api/journal-entries/${editId}/reverse`, {
            method: 'POST',
            token,
            body: { reason: `Replaced with corrected entry (${values.memo.slice(0, 60)})` },
          });
        }
        const created = await apiFetch<{ data: { id: string } }>('/api/journal-entries', {
          method: 'POST',
          token,
          body: payload,
        });
        targetId = created.data.id;
        if (post) {
          await apiFetch(`/api/journal-entries/${targetId}/post`, { method: 'POST', token, body: {} });
        }
      }

      queryClient.invalidateQueries({ queryKey: ['journal'] });
      queryClient.invalidateQueries({ queryKey: ['journal-entry', targetId] });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      queryClient.invalidateQueries({ queryKey: ['accounts'] });
      queryClient.invalidateQueries({ queryKey: ['ledger'] });
      queryClient.invalidateQueries({ queryKey: ['transactions'] });
      router.push(`/journal/${targetId}`);
    } catch (error) {
      if (error instanceof ApiError && error.details?.length) {
        setServerError(error.details.map((d) => d.message).join('. '));
      } else {
        setServerError(error instanceof Error ? error.message : 'Could not save the entry');
      }
    } finally {
      setMode(null);
    }
  }

  if (!canWrite) {
    return (
      <div className="card p-8 text-center">
        <p className="text-sm font-semibold text-ink">Read-only access</p>
        <p className="mt-1 text-sm text-ink-muted">Your role cannot create or edit journal entries.</p>
        <Link href="/journal" className="btn-ghost mt-4">
          Back to journal
        </Link>
      </div>
    );
  }

  const list = accounts.data?.data ?? [];
  const currency = me?.company.currency ?? 'INR';

  return (
    <div className="space-y-4">
      <Link
        href="/journal"
        className="inline-flex items-center gap-1.5 text-[12px] font-semibold text-[#0D47E3] transition hover:-translate-x-0.5 hover:text-[#061C42]"
      >
        <ArrowLeft className="h-3.5 w-3.5" /> Back to Journal Entries
      </Link>

      <PageHeader
        title={editId ? `Edit Journal Entry${editingData ? ` · ${editingData.entry_no}` : ''}` : 'New Journal Entry'}
        subtitle="Record balanced double-entry debits and credits across your Chart of Accounts."
        icon={<SidebarFinanceIcon name="journal" active className="h-6 w-6" />}
        actions={
          <span
            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-bold ${
              totals.balanced
                ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                : 'border-amber-200 bg-amber-50 text-amber-700'
            }`}
          >
            <CheckCircle2 className="h-3.5 w-3.5" />
            {totals.balanced
              ? 'Balanced'
              : totals.diff > 0
                ? `Difference: ${formatMoney(totals.diff, currency)}`
                : 'Enter Amounts'}
          </span>
        }
      />

      {editId && existingEntry.isLoading && (
        <div className="card flex items-center gap-3 p-5 text-sm font-medium text-[#526583]">
          <Spinner /> Loading entry details for editing...
        </div>
      )}

      {isPostedEdit && editingData && (
        <div className="flex flex-col gap-2 rounded-2xl border border-[#BFDBFE] bg-[#EEF5FF] px-4 py-3 text-[12.5px] text-[#0B2A6B] sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-2.5">
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#0D47E3]" />
            <div>
              <span className="font-bold">{editingData.entry_no}</span> is already{' '}
              <span className="font-semibold capitalize">{editingData.status}</span>. Saving creates a corrected
              voucher cleanly while preserving ledger audit history.
            </div>
          </div>
          {editingData.status === 'posted' && canPost && (
            <label className="inline-flex shrink-0 cursor-pointer items-center gap-2 rounded-xl border border-[#BFD8FF] bg-white px-3 py-1.5 text-[11.5px] font-bold text-[#061C42]">
              <input
                type="checkbox"
                checked={replacePosted}
                onChange={(e) => setReplacePosted(e.target.checked)}
                className="rounded border-slate-300 text-[#0D47E3] focus:ring-[#0D47E3]"
              />
              Auto-reverse {editingData.entry_no} when posting
            </label>
          )}
        </div>
      )}

      <form onSubmit={handleSubmit((v) => save(v, false))} className="space-y-4">
        {/* Entry Metadata Card */}
        <div className="relative overflow-hidden rounded-2xl border border-[#D4E2F7] bg-white p-5 shadow-[0_6px_22px_-12px_rgba(11,31,58,0.10)]">
          <div className="pointer-events-none absolute inset-x-0 top-0 h-[3px] bg-gradient-to-r from-[#061C42] via-[#0D47E3] to-[#1D74FF]" />
          <div className="grid gap-4 sm:grid-cols-[200px_1fr]">
            <div>
              <label className="label flex items-center gap-1.5" htmlFor="entryDate">
                <Calendar className="h-3.5 w-3.5 text-[#0D47E3]" />
                Entry Date
              </label>
              <input id="entryDate" type="date" className="input !bg-[#F8FAFE]" {...register('entryDate')} />
              {errors.entryDate && <p className="mt-1 text-xs text-red-600">{errors.entryDate.message}</p>}
            </div>
            <div>
              <label className="label flex items-center gap-1.5" htmlFor="memo">
                <FileText className="h-3.5 w-3.5 text-[#0D47E3]" />
                Description / Memo
              </label>
              <input
                id="memo"
                className="input !bg-[#F8FAFE]"
                placeholder="e.g. Consulting invoice with 18% GST or Office rent paid"
                {...register('memo')}
              />
              {errors.memo && <p className="mt-1 text-xs text-red-600">{errors.memo.message}</p>}
            </div>
          </div>
        </div>

        {/* Colored Double-Entry Lines Card */}
        <div className="overflow-hidden rounded-2xl border border-[#D4E2F7] bg-white shadow-[0_8px_28px_-14px_rgba(11,31,58,0.14)]">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#DCE8FA] bg-[#F4F8FF] px-5 py-3.5">
            <div className="flex items-center gap-2.5">
              <div className="flex h-8 w-8 items-center justify-center rounded-xl border border-[#CFE2FF] bg-white text-[#0D47E3]">
                <ArrowLeftRight className="h-4 w-4" />
              </div>
              <div>
                <p className="text-sm font-bold text-[#061C42]">Double-Entry Lines</p>
                <p className="text-[11px] font-medium text-[#526583]">
                  Each line takes either a debit or credit amount.
                </p>
              </div>
            </div>
            <button
              type="button"
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#CFE2FF] bg-white px-3.5 py-2 text-xs font-bold text-[#0D47E3] shadow-2xs transition-all duration-150 hover:-translate-y-0.5 hover:border-[#0D47E3] hover:bg-[#EEF4FF]"
              onClick={() => append({ accountId: '', debit: 0, credit: 0, description: '' })}
            >
              <Plus className="h-3.5 w-3.5" /> Add Line
            </button>
          </div>

          <div className="hidden grid-cols-[minmax(0,2.2fr)_1fr_1fr_1.8fr_48px] gap-3 bg-gradient-to-r from-[#061C42] via-[#0B2D70] to-[#0D47E3] px-5 py-3 text-[11px] font-bold uppercase tracking-wider text-white md:grid">
            <span>Account</span>
            <span className="text-right">Debit</span>
            <span className="text-right">Credit</span>
            <span>Line Note</span>
            <span className="text-right">Remove</span>
          </div>

          <div className="divide-y divide-[#E4EEFC]">
            {fields.map((field, index) => (
              <div
                key={field.id}
                className={`grid grid-cols-1 gap-3 px-5 py-3.5 transition-colors md:grid-cols-[minmax(0,2.2fr)_1fr_1fr_1.8fr_48px] md:items-start ${
                  index % 2 === 0 ? 'bg-white' : 'bg-[#F7FAFF]'
                }`}
              >
                <div>
                  <select className="input !bg-white" {...register(`lines.${index}.accountId`)}>
                    <option value="">Select account…</option>
                    {['asset', 'liability', 'equity', 'income', 'expense'].map((type) => {
                      const group = list.filter((a) => a.type === type);
                      if (group.length === 0) return null;
                      return (
                        <optgroup key={type} label={type.charAt(0).toUpperCase() + type.slice(1)}>
                          {group.map((a) => (
                            <option key={a.id} value={a.id}>
                              {a.code} · {a.name}
                            </option>
                          ))}
                        </optgroup>
                      );
                    })}
                  </select>
                  {errors.lines?.[index]?.accountId && (
                    <p className="mt-1 text-xs text-red-600">{errors.lines[index]?.accountId?.message}</p>
                  )}
                </div>
                <div>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    placeholder="0.00"
                    className="input !bg-white text-right font-semibold tabular-nums"
                    {...register(`lines.${index}.debit`, { valueAsNumber: true })}
                  />
                  {errors.lines?.[index]?.debit && (
                    <p className="mt-1 text-right text-xs text-red-600">{errors.lines[index]?.debit?.message}</p>
                  )}
                </div>
                <div>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    placeholder="0.00"
                    className="input !bg-white text-right font-semibold tabular-nums"
                    {...register(`lines.${index}.credit`, { valueAsNumber: true })}
                  />
                  {errors.lines?.[index]?.credit && (
                    <p className="mt-1 text-right text-xs text-red-600">{errors.lines[index]?.credit?.message}</p>
                  )}
                </div>
                <input className="input !bg-white" placeholder="Optional note" {...register(`lines.${index}.description`)} />
                <button
                  type="button"
                  onClick={() => remove(index)}
                  disabled={fields.length <= 2}
                  title="Remove line"
                  aria-label="Remove line"
                  className="mt-0.5 inline-flex h-9 w-9 items-center justify-center rounded-xl border border-rose-200 bg-rose-50 text-rose-600 transition hover:border-rose-300 hover:bg-rose-100 hover:text-rose-700 disabled:border-slate-200 disabled:bg-slate-100 disabled:text-slate-300 md:justify-self-end"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            ))}
          </div>

          <div className="flex flex-col gap-2 border-t border-[#DCE8FA] bg-[#F4F8FF] px-5 py-4 text-sm sm:flex-row sm:items-center sm:justify-end sm:gap-8">
            <span className="flex justify-between gap-8 sm:justify-start">
              <span className="text-[11px] font-bold uppercase tracking-wider text-[#526583]">Total Debit</span>
              <span className="font-extrabold tabular-nums text-[#061C42]">{formatMoney(totals.debit, currency)}</span>
            </span>
            <span className="flex justify-between gap-8 sm:justify-start">
              <span className="text-[11px] font-bold uppercase tracking-wider text-[#526583]">Total Credit</span>
              <span className="font-extrabold tabular-nums text-[#061C42]">{formatMoney(totals.credit, currency)}</span>
            </span>
            <span
              className={`inline-flex items-center justify-center rounded-full border px-3 py-1 text-[11px] font-bold ${
                totals.balanced
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                  : 'border-amber-200 bg-amber-50 text-amber-700'
              }`}
            >
              {totals.balanced ? 'Balanced ✓' : 'Not balanced'}
            </span>
          </div>
        </div>

        {errors.lines?.root?.message && <Alert>{errors.lines.root.message}</Alert>}
        {typeof errors.lines?.message === 'string' && <Alert>{errors.lines.message}</Alert>}
        {serverError && <Alert>{serverError}</Alert>}

        <div className="flex flex-col-reverse gap-2.5 sm:flex-row sm:justify-end">
          <Link href="/journal" className="btn-ghost !bg-white hover:-translate-y-0.5">
            Cancel
          </Link>
          <button
            type="submit"
            className="btn-ghost !border-[#CFE2FF] !bg-[#EEF4FF] !text-[#0D47E3] hover:-translate-y-0.5 hover:!bg-[#DCE9FF]"
            disabled={isSubmitting}
          >
            {mode === 'draft' ? <Spinner /> : <Save className="h-4 w-4" />}
            {isDraftEdit ? 'Save Changes' : 'Save as Draft'}
          </button>
          {canPost && (
            <button
              type="button"
              className="inline-flex h-10 items-center justify-center gap-2 rounded-xl border border-[#1D74FF]/50 bg-gradient-to-r from-[#061C42] via-[#0B3480] to-[#0D47E3] px-5 text-[13px] font-bold text-white shadow-[0_10px_22px_-6px_rgba(6,28,66,0.55)] transition-all duration-150 hover:-translate-y-0.5 hover:shadow-[0_14px_28px_-6px_rgba(13,71,227,0.65)] hover:brightness-110 disabled:translate-y-0 disabled:opacity-45"
              disabled={isSubmitting || !totals.balanced}
              onClick={handleSubmit((v) => save(v, true))}
            >
              {mode === 'post' && <Spinner />}
              {isDraftEdit ? 'Save & Post Entry' : isPostedEdit ? 'Post Corrected Entry' : 'Save & Post'}
            </button>
          )}
        </div>
      </form>
    </div>
  );
}

export default function NewJournalEntryPage() {
  return (
    <Suspense fallback={<div className="card h-96 animate-pulse bg-white/60" />}>
      <NewOrEditJournalEntry />
    </Suspense>
  );
}

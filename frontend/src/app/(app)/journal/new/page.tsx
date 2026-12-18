'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useFieldArray, useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { ArrowLeft, Plus, Trash2 } from 'lucide-react';
import { apiFetch, ApiError } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { formatMoney } from '@/lib/format';
import type { Account } from '@/lib/types';
import { Alert, PageHeader, Spinner } from '@/components/ui';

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

export default function NewJournalEntryPage() {
  const { token, me, can } = useAuth();
  const router = useRouter();
  const [serverError, setServerError] = useState<string | null>(null);
  const [mode, setMode] = useState<'draft' | 'post' | null>(null);

  const accounts = useQuery({
    queryKey: ['accounts', token],
    queryFn: () => apiFetch<{ data: Account[] }>('/api/accounts', { token }),
    enabled: !!token,
  });

  const {
    register,
    control,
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

  const { fields, append, remove } = useFieldArray({ control, name: 'lines' });
  const watched = useWatch({ control, name: 'lines' }) ?? [];
  const totals = useMemo(() => {
    const debit = watched.reduce((s, l) => s + (Number(l?.debit) || 0), 0);
    const credit = watched.reduce((s, l) => s + (Number(l?.credit) || 0), 0);
    return { debit, credit, balanced: Math.abs(debit - credit) < 0.005 && debit > 0 };
  }, [watched]);

  const canWrite = can('company_admin', 'finance_manager', 'accountant');
  const canPost = can('company_admin', 'finance_manager');

  async function save(values: FormValues, post: boolean) {
    setServerError(null);
    setMode(post ? 'post' : 'draft');
    try {
      const created = await apiFetch<{ data: { id: string } }>('/api/journal-entries', {
        method: 'POST',
        token,
        body: {
          entryDate: values.entryDate,
          memo: values.memo,
          lines: values.lines.map((l) => ({
            accountId: l.accountId,
            debit: Number(l.debit) || 0,
            credit: Number(l.credit) || 0,
            description: l.description ?? '',
          })),
        },
      });
      if (post) {
        await apiFetch(`/api/journal-entries/${created.data.id}/post`, { method: 'POST', token, body: {} });
      }
      router.push(`/journal/${created.data.id}`);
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
        <p className="mt-1 text-sm text-ink-muted">Your role cannot create journal entries.</p>
        <Link href="/journal" className="btn-ghost mt-4">
          Back to journal
        </Link>
      </div>
    );
  }

  const list = accounts.data?.data ?? [];

  return (
    <div className="space-y-5">
      <Link href="/journal" className="inline-flex items-center gap-1.5 text-[12px] font-semibold text-ink-muted hover:text-brand">
        <ArrowLeft className="h-3.5 w-3.5" /> Journal entries
      </Link>
      <PageHeader
        title="New journal entry"
        subtitle="Debits and credits must balance before the entry can be posted."
      />

      <form onSubmit={handleSubmit((v) => save(v, false))} className="space-y-5">
        <div className="card p-5">
          <div className="grid gap-4 sm:grid-cols-[180px_1fr]">
            <div>
              <label className="label" htmlFor="entryDate">
                Entry date
              </label>
              <input id="entryDate" type="date" className="input" {...register('entryDate')} />
              {errors.entryDate && <p className="mt-1 text-xs text-red-600">{errors.entryDate.message}</p>}
            </div>
            <div>
              <label className="label" htmlFor="memo">
                Description / memo
              </label>
              <input
                id="memo"
                className="input"
                placeholder="e.g. Sales invoice for October retainer"
                {...register('memo')}
              />
              {errors.memo && <p className="mt-1 text-xs text-red-600">{errors.memo.message}</p>}
            </div>
          </div>
        </div>

        <div className="card overflow-hidden">
          <div className="flex items-center justify-between border-b border-line px-5 py-4">
            <div>
              <p className="text-sm font-semibold text-ink">Journal lines</p>
              <p className="text-[11px] text-ink-muted">Each line takes a debit or a credit, never both.</p>
            </div>
            <button
              type="button"
              className="btn-ghost !px-3 !py-1.5 text-xs"
              onClick={() => append({ accountId: '', debit: 0, credit: 0, description: '' })}
            >
              <Plus className="h-3.5 w-3.5" /> Add line
            </button>
          </div>

          <div className="hidden grid-cols-[minmax(0,2.2fr)_1fr_1fr_2fr_40px] gap-3 border-b border-line bg-slate-50/80 px-5 py-2 text-[10px] font-semibold uppercase tracking-wider text-ink-muted md:grid">
            <span>Account</span>
            <span className="text-right">Debit</span>
            <span className="text-right">Credit</span>
            <span>Line note</span>
            <span />
          </div>

          <div className="divide-y divide-line">
            {fields.map((field, index) => (
              <div
                key={field.id}
                className="grid grid-cols-1 gap-3 px-5 py-3 md:grid-cols-[minmax(0,2.2fr)_1fr_1fr_2fr_40px] md:items-start"
              >
                <div>
                  <select className="input" {...register(`lines.${index}.accountId`)}>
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
                    className="input text-right tabular-nums"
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
                    className="input text-right tabular-nums"
                    {...register(`lines.${index}.credit`, { valueAsNumber: true })}
                  />
                  {errors.lines?.[index]?.credit && (
                    <p className="mt-1 text-right text-xs text-red-600">{errors.lines[index]?.credit?.message}</p>
                  )}
                </div>
                <input className="input" placeholder="Optional" {...register(`lines.${index}.description`)} />
                <button
                  type="button"
                  onClick={() => remove(index)}
                  disabled={fields.length <= 2}
                  className="mt-1 inline-flex h-9 w-9 items-center justify-center rounded-lg text-ink-faint hover:bg-red-50 hover:text-red-600 disabled:opacity-30 md:justify-self-end"
                  aria-label="Remove line"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            ))}
          </div>

          <div className="flex flex-col gap-2 border-t border-line bg-slate-50/60 px-5 py-4 text-sm sm:flex-row sm:items-center sm:justify-end sm:gap-8">
            <span className="flex justify-between gap-8 sm:justify-start">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted">Total debit</span>
              <span className="font-bold tabular-nums text-ink">{formatMoney(totals.debit, me?.company.currency)}</span>
            </span>
            <span className="flex justify-between gap-8 sm:justify-start">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted">Total credit</span>
              <span className="font-bold tabular-nums text-ink">{formatMoney(totals.credit, me?.company.currency)}</span>
            </span>
            <span
              className={`rounded-full px-2.5 py-1 text-[11px] font-semibold ${
                totals.balanced ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700'
              }`}
            >
              {totals.balanced ? 'Balanced' : 'Not balanced'}
            </span>
          </div>
        </div>

        {errors.lines?.root?.message && <Alert>{errors.lines.root.message}</Alert>}
        {typeof errors.lines?.message === 'string' && <Alert>{errors.lines.message}</Alert>}
        {serverError && <Alert>{serverError}</Alert>}

        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Link href="/journal" className="btn-ghost">
            Cancel
          </Link>
          <button type="submit" className="btn-ghost" disabled={isSubmitting}>
            {mode === 'draft' && <Spinner />} Save as draft
          </button>
          {canPost && (
            <button
              type="button"
              className="btn-primary"
              disabled={isSubmitting || !totals.balanced}
              onClick={handleSubmit((v) => save(v, true))}
            >
              {mode === 'post' && <Spinner />} Save &amp; post
            </button>
          )}
        </div>
      </form>
    </div>
  );
}

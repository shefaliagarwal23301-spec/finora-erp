'use client';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  ArrowUpDown,
  CalendarDays,
  ChevronRight,
  Download,
  FileSpreadsheet,
  FileText,
  IndianRupee,
  Landmark,
  Pencil,
  Plus,
  RotateCcw,
  Wallet,
  X,
} from 'lucide-react';
import { apiFetch, downloadFile } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { formatAmount, formatDate, toIsoDay } from '@/lib/format';
import type { Account } from '@/lib/types';
import { EmptyState, ErrorState, PageHeader, Spinner, TableSkeleton } from '@/components/ui';
import { SidebarFinanceIcon } from '@/components/FinanceIcons';

interface LedgerLine {
  entryId: string;
  entryNo: string;
  date: string;
  memo: string;
  source: string;
  description: string;
  debit: number;
  credit: number;
  balance: number;
}

interface LedgerData {
  account: { id: string; code: string; name: string };
  from: string;
  to: string;
  openingBalance: number;
  closingBalance: number;
  lines: LedgerLine[];
}

type DatePreset = 'all' | 'fy' | 'month' | '30d';

function getFiscalYearLabel(isoDate: string): string {
  const d = new Date(isoDate);
  if (Number.isNaN(d.getTime())) return 'Ledger';
  const yr = d.getFullYear();
  const startYr = d.getMonth() >= 3 ? yr : yr - 1;
  return `FY ${startYr}-${String((startYr + 1) % 100).padStart(2, '0')}`;
}

function getWeekdayLabel(isoDate: string): string {
  const d = new Date(isoDate);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleDateString('en-IN', { weekday: 'short' });
}

function getPresetDates(preset: DatePreset): { from: string; to: string } {
  const now = new Date();
  if (preset === 'all') return { from: '', to: '' };
  if (preset === 'month') {
    const start = new Date(now.getFullYear(), now.getMonth(), 1);
    return { from: toIsoDay(start), to: toIsoDay(now) };
  }
  if (preset === '30d') {
    const start = new Date(now);
    start.setDate(now.getDate() - 30);
    return { from: toIsoDay(start), to: toIsoDay(now) };
  }
  // Indian Financial Year: Apr 1 to Mar 31
  const fyStartYear = now.getMonth() >= 3 ? now.getFullYear() : now.getFullYear() - 1;
  return {
    from: `${fyStartYear}-04-01`,
    to: `${fyStartYear + 1}-03-31`,
  };
}

function LedgerContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const requestedAccountId = searchParams?.get('accountId') ?? '';
  const { token, me, can } = useAuth();
  const [accountId, setAccountId] = useState(requestedAccountId);
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [activePreset, setActivePreset] = useState<DatePreset>('all');
  const [exporting, setExporting] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const currency = me?.company.currency ?? 'INR';
  const canWrite = can('company_admin', 'finance_manager', 'accountant');

  const accounts = useQuery({
    queryKey: ['accounts', token],
    queryFn: () => apiFetch<{ data: Account[] }>('/api/accounts', { token }),
    enabled: !!token,
  });

  // Default to requested query param, Cash & Bank, or first active account
  useEffect(() => {
    if (requestedAccountId) {
      setAccountId(requestedAccountId);
      return;
    }
    const list = accounts.data?.data;
    if (!accountId && list && list.length > 0) {
      const preferred =
        list.find((a) => a.code === '1000' || a.name.toLowerCase().includes('cash')) ?? list[0];
      setAccountId(preferred.id);
    }
  }, [accounts.data, accountId, requestedAccountId]);

  const params = new URLSearchParams({ accountId });
  if (from) params.set('from', from);
  if (to) params.set('to', to);

  const ledger = useQuery({
    queryKey: ['ledger', token, accountId, from, to],
    queryFn: () => apiFetch<{ data: LedgerData }>(`/api/ledger?${params.toString()}`, { token }),
    enabled: !!token && !!accountId,
  });

  async function exportAs(format: 'csv' | 'xlsx' | 'pdf') {
    setExporting(format);
    setError(null);
    try {
      await downloadFile(`/api/ledger/export?${params.toString()}&format=${format}`, token, `ledger.${format}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not export');
    } finally {
      setExporting(null);
    }
  }

  function applyPreset(preset: DatePreset) {
    const range = getPresetDates(preset);
    setActivePreset(preset);
    setFrom(range.from);
    setTo(range.to);
  }

  const data = ledger.data?.data;

  const totals = useMemo(() => {
    if (!data) return { debit: 0, credit: 0 };
    return data.lines.reduce(
      (acc, l) => ({ debit: acc.debit + Number(l.debit || 0), credit: acc.credit + Number(l.credit || 0) }),
      { debit: 0, credit: 0 },
    );
  }, [data]);

  const periodDisplay = useMemo(() => {
    if (!data) return '';
    if (data.from === '1900-01-01' && data.to === '2999-12-31') {
      return 'All Financial Periods';
    }
    const left = data.from === '1900-01-01' ? 'Start' : formatDate(data.from);
    const right = data.to === '2999-12-31' ? 'Present' : formatDate(data.to);
    return `${left} — ${right}`;
  }, [data]);

  return (
    <div className="space-y-4">
      <PageHeader
        title="General Ledger"
        icon={<SidebarFinanceIcon name="ledger" active className="h-6 w-6" />}
        subtitle="Account-wise running ledger with period filters, instant editing, and audit-ready exports."
        actions={
          canWrite ? (
            <Link
              href="/journal/new"
              className="group inline-flex h-10 items-center gap-2 rounded-xl border border-[#1D74FF]/50 bg-gradient-to-r from-[#061C42] via-[#0B3480] to-[#0D47E3] px-4 text-[13px] font-bold text-white shadow-[0_10px_22px_-6px_rgba(6,28,66,0.55)] transition-all duration-200 ease-out hover:-translate-y-1 hover:shadow-[0_14px_28px_-6px_rgba(13,71,227,0.65)] hover:brightness-110 active:translate-y-0"
            >
              <span className="flex h-5 w-5 items-center justify-center rounded-md bg-white/15 transition-transform duration-200 group-hover:rotate-90">
                <Plus className="h-3.5 w-3.5" strokeWidth={2.6} />
              </span>
              <span className="transition-transform duration-200 group-hover:-translate-y-0.5">New Entry</span>
            </Link>
          ) : undefined
        }
      />

      {/* Executive Account & Date Range Toolbar */}
      <div className="relative overflow-hidden rounded-2xl border border-[#D4E2F7] bg-gradient-to-br from-white via-white to-[#F4F8FF] p-4 shadow-[0_8px_24px_-14px_rgba(11,31,58,0.12)]">
        <div className="pointer-events-none absolute inset-x-0 top-0 h-[2.5px] bg-gradient-to-r from-[#061C42] via-[#0D47E3] to-[#38BDF8]" />

        <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-[#E3EEFC] pb-3">
          <div className="flex items-center gap-2">
            <span className="inline-flex h-6 w-6 items-center justify-center rounded-lg bg-[#061C42] text-white">
              <CalendarDays className="h-3.5 w-3.5" />
            </span>
            <span className="text-[12px] font-bold uppercase tracking-wider text-[#061C42]">
              Ledger Scope &amp; Period Filter
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: 'all', label: 'All Dates' },
                { id: 'fy', label: 'This FY' },
                { id: 'month', label: 'This Month' },
                { id: '30d', label: 'Last 30D' },
              ] as const
            ).map((preset) => {
              const active = activePreset === preset.id && (preset.id !== 'all' || (!from && !to));
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => applyPreset(preset.id)}
                  className={`rounded-lg px-2.5 py-1 text-[11.5px] font-bold transition-all duration-150 ${
                    active
                      ? 'bg-gradient-to-r from-[#061C42] to-[#0D47E3] text-white shadow-xs'
                      : 'border border-[#CFE2FF] bg-white text-[#0B2A6B] hover:border-[#0D47E3] hover:bg-[#EEF4FF]'
                  }`}
                >
                  {preset.label}
                </button>
              );
            })}
            {(from || to) && (
              <button
                type="button"
                onClick={() => applyPreset('all')}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11.5px] font-semibold text-slate-600 transition hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600"
              >
                <RotateCcw className="h-3 w-3" />
                Reset
              </button>
            )}
          </div>
        </div>

        <div className="grid gap-3.5 sm:grid-cols-12">
          <div className="sm:col-span-6">
            <label className="mb-1.5 flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#475569]" htmlFor="account">
              <Landmark className="h-3.5 w-3.5 text-[#0D47E3]" />
              Ledger Account
            </label>
            <select
              id="account"
              className="input h-10 !border-[#CFE0F5] !bg-white font-semibold text-[#061C42]"
              value={accountId}
              onChange={(e) => setAccountId(e.target.value)}
            >
              <option value="">Select an account</option>
              {(accounts.data?.data ?? []).map((a) => (
                <option key={a.id} value={a.id}>
                  {a.code} · {a.name}
                </option>
              ))}
            </select>
          </div>

          <div className="sm:col-span-3">
            <label className="mb-1.5 flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-[#475569]" htmlFor="from">
              <span className="flex items-center gap-1.5">
                <CalendarDays className="h-3.5 w-3.5 text-[#0D47E3]" />
                From Date
              </span>
              {from && (
                <span className="rounded bg-[#EEF4FF] px-1.5 py-0.5 text-[10px] font-bold text-[#0D47E3]">
                  {formatDate(from)}
                </span>
              )}
            </label>
            <div className="relative">
              <input
                id="from"
                type="date"
                className="input h-10 !border-[#CFE0F5] !bg-white pr-8 font-medium text-[#061C42]"
                value={from}
                onChange={(e) => {
                  setActivePreset('all');
                  setFrom(e.target.value);
                }}
              />
              {from && (
                <button
                  type="button"
                  aria-label="Clear from date"
                  onClick={() => setFrom('')}
                  className="absolute right-8 top-1/2 -translate-y-1/2 rounded p-0.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          </div>

          <div className="sm:col-span-3">
            <label className="mb-1.5 flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-[#475569]" htmlFor="to">
              <span className="flex items-center gap-1.5">
                <CalendarDays className="h-3.5 w-3.5 text-[#0D47E3]" />
                To Date
              </span>
              {to && (
                <span className="rounded bg-[#EEF4FF] px-1.5 py-0.5 text-[10px] font-bold text-[#0D47E3]">
                  {formatDate(to)}
                </span>
              )}
            </label>
            <div className="relative">
              <input
                id="to"
                type="date"
                className="input h-10 !border-[#CFE0F5] !bg-white pr-8 font-medium text-[#061C42]"
                value={to}
                onChange={(e) => {
                  setActivePreset('all');
                  setTo(e.target.value);
                }}
              />
              {to && (
                <button
                  type="button"
                  aria-label="Clear to date"
                  onClick={() => setTo('')}
                  className="absolute right-8 top-1/2 -translate-y-1/2 rounded p-0.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Executive Summary Cards */}
      {data && (
        <div className="grid gap-3.5 sm:grid-cols-3">
          <div className="relative overflow-hidden rounded-2xl border border-[#D8E5F8] bg-gradient-to-br from-white via-white to-[#F2F7FF] p-4 shadow-xs transition-all duration-200 hover:-translate-y-0.5 hover:border-[#93C5FD] hover:shadow-md">
            <div className="pointer-events-none absolute inset-x-0 top-0 h-[2.5px] bg-gradient-to-r from-[#061C42] to-[#0D47E3]" />
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[#526583]">Opening Balance</p>
                <p className="mt-1 text-[21px] font-extrabold text-[#061C42] tabular-nums">
                  {formatAmount(data.openingBalance, currency)}
                </p>
              </div>
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-[#061C42] to-[#0D47E3] text-white shadow-xs">
                <Wallet className="h-5 w-5" />
              </div>
            </div>
          </div>

          <div className="relative overflow-hidden rounded-2xl border border-[#D8E5F8] bg-gradient-to-br from-white via-white to-[#EFF7FF] p-4 shadow-xs transition-all duration-200 hover:-translate-y-0.5 hover:border-[#93C5FD] hover:shadow-md">
            <div className="pointer-events-none absolute inset-x-0 top-0 h-[2.5px] bg-gradient-to-r from-[#0D47E3] to-[#2563EB]" />
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[#526583]">Period Turnover</p>
                <div className="mt-1 flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5 text-[13.5px] font-bold tabular-nums">
                  <span className="text-emerald-700">Dr {formatAmount(totals.debit, currency)}</span>
                  <span className="text-slate-300">/</span>
                  <span className="text-[#0B2D70]">Cr {formatAmount(totals.credit, currency)}</span>
                </div>
              </div>
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#CFE2FF] bg-[#EEF4FF] text-[#0D47E3]">
                <ArrowUpDown className="h-5 w-5" />
              </div>
            </div>
          </div>

          <div className="relative overflow-hidden rounded-2xl border border-[#D8E5F8] bg-gradient-to-br from-white via-white to-[#EDF7FF] p-4 shadow-xs transition-all duration-200 hover:-translate-y-0.5 hover:border-[#7DD3FC] hover:shadow-md">
            <div className="pointer-events-none absolute inset-x-0 top-0 h-[2.5px] bg-gradient-to-r from-[#0284C7] to-[#0D47E3]" />
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[#526583]">Closing Balance</p>
                <p className="mt-1 text-[21px] font-extrabold text-[#061C42] tabular-nums">
                  {formatAmount(data.closingBalance, currency)}
                </p>
              </div>
              <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-[#BAE6FD] bg-[#E0F2FE] text-[#0284C7]">
                <IndianRupee className="h-5 w-5" />
              </div>
            </div>
          </div>
        </div>
      )}

      {error && <p className="rounded-xl border border-red-200 bg-red-50 px-4 py-2 text-sm text-red-700">{error}</p>}

      {!accountId ? (
        <div className="rounded-2xl border border-[#D4E2F7] bg-white shadow-xs">
          <EmptyState title="Pick an account" hint="Choose an account above to view its running general ledger." />
        </div>
      ) : ledger.isLoading ? (
        <div className="overflow-hidden rounded-2xl border border-[#D4E2F7] bg-white shadow-xs">
          <TableSkeleton cols={7} />
        </div>
      ) : ledger.isError ? (
        <div className="rounded-2xl border border-[#D4E2F7] bg-white shadow-xs">
          <ErrorState
            message={ledger.error instanceof Error ? ledger.error.message : undefined}
            onRetry={() => ledger.refetch()}
          />
        </div>
      ) : !data ? null : (
        <div className="overflow-hidden rounded-2xl border border-[#D4E2F7] bg-white shadow-[0_8px_28px_-14px_rgba(11,31,58,0.14)]">
          {/* Dark-Light ERP Toolbar Header */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#DCE8FA] bg-gradient-to-r from-[#F4F8FF] via-white to-[#EDF4FF] px-5 py-3.5">
            <div className="flex flex-wrap items-center gap-3">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <p className="text-[14.5px] font-extrabold text-[#061C42]">
                    {data.account.code} · {data.account.name}
                  </p>
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-[#1E3A8A] bg-[#061C42] px-3 py-0.5 text-[11px] font-bold text-white shadow-2xs">
                    <span className="h-1.5 w-1.5 rounded-full bg-[#38BDF8]" />
                    {data.lines.length} {data.lines.length === 1 ? 'entry' : 'entries'}
                  </span>
                </div>
                <p className="mt-0.5 text-[11.5px] font-semibold text-[#526583]">{periodDisplay}</p>
              </div>
            </div>

            {/* Unified FINORA Dark-Royal Blue Mix Export Actions: CSV, XLSX, PDF */}
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => exportAs('csv')}
                disabled={exporting !== null}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#1D74FF]/50 bg-gradient-to-r from-[#061C42] via-[#0B3480] to-[#0D47E3] px-3.5 py-2 text-[11.5px] font-bold uppercase tracking-wide text-white shadow-[0_6px_16px_-6px_rgba(6,28,66,0.55)] transition-all duration-150 hover:-translate-y-0.5 hover:brightness-110 disabled:opacity-50"
              >
                {exporting === 'csv' ? <Spinner className="h-3.5 w-3.5" /> : <FileText className="h-3.5 w-3.5 text-[#93C5FD]" />}
                <span>CSV</span>
              </button>

              <button
                type="button"
                onClick={() => exportAs('xlsx')}
                disabled={exporting !== null}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#1D74FF]/50 bg-gradient-to-r from-[#061C42] via-[#0B3480] to-[#0D47E3] px-3.5 py-2 text-[11.5px] font-bold uppercase tracking-wide text-white shadow-[0_6px_16px_-6px_rgba(6,28,66,0.55)] transition-all duration-150 hover:-translate-y-0.5 hover:brightness-110 disabled:opacity-50"
              >
                {exporting === 'xlsx' ? <Spinner className="h-3.5 w-3.5" /> : <FileSpreadsheet className="h-3.5 w-3.5 text-[#93C5FD]" />}
                <span>XLSX</span>
              </button>

              <button
                type="button"
                onClick={() => exportAs('pdf')}
                disabled={exporting !== null}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#1D74FF]/50 bg-gradient-to-r from-[#061C42] via-[#0B3480] to-[#0D47E3] px-3.5 py-2 text-[11.5px] font-bold uppercase tracking-wide text-white shadow-[0_6px_16px_-6px_rgba(6,28,66,0.55)] transition-all duration-150 hover:-translate-y-0.5 hover:brightness-110 disabled:opacity-50"
              >
                {exporting === 'pdf' ? <Spinner className="h-3.5 w-3.5" /> : <Download className="h-3.5 w-3.5 text-[#93C5FD]" />}
                <span>PDF</span>
              </button>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[820px] text-sm">
              <thead>
                <tr className="bg-gradient-to-r from-[#061C42] via-[#0B2D70] to-[#0D47E3] text-left text-[11px] font-bold uppercase tracking-wider text-white">
                  <th className="px-5 py-3.5">Date &amp; Period</th>
                  <th className="px-5 py-3.5">Entry</th>
                  <th className="px-5 py-3.5">Description</th>
                  <th className="px-5 py-3.5 text-right">Debit</th>
                  <th className="px-5 py-3.5 text-right">Credit</th>
                  <th className="px-5 py-3.5 text-right">Balance</th>
                  <th className="w-24 px-4 py-3.5 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E4EEFC]">
                {/* Opening Balance Strip */}
                <tr className="bg-[#EEF4FF]/80">
                  <td className="px-5 py-3 text-[12px] font-bold uppercase tracking-wider text-[#0B2D70]" colSpan={5}>
                    Opening Balance
                  </td>
                  <td className="px-5 py-3 text-right text-[13px] font-extrabold tabular-nums text-[#061C42]">
                    {formatAmount(data.openingBalance, currency)}
                  </td>
                  <td className="px-4 py-3" />
                </tr>

                {data.lines.map((line, idx) => (
                  <tr
                    key={`${line.entryId}-${line.entryNo}-${line.debit}-${line.credit}-${idx}`}
                    onClick={() => router.push(`/journal/${line.entryId}`)}
                    className={`group cursor-pointer transition-colors duration-150 ${
                      idx % 2 === 0 ? 'bg-white' : 'bg-[#F5F9FF]'
                    } hover:bg-[#E7F0FF]`}
                  >
                    {/* Upgraded Date & Period Cell */}
                    <td className="whitespace-nowrap px-5 py-3.5">
                      <div className="flex items-center gap-2.5">
                        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[#CFE2FF] bg-[#EEF4FF] text-[#0D47E3]">
                          <CalendarDays className="h-3.5 w-3.5" />
                        </span>
                        <div>
                          <p className="text-[12.5px] font-bold text-[#061C42]">{formatDate(line.date)}</p>
                          <p className="text-[10.5px] font-semibold uppercase tracking-wide text-[#64748B]">
                            {getWeekdayLabel(line.date)} · {getFiscalYearLabel(line.date)}
                          </p>
                        </div>
                      </div>
                    </td>

                    {/* Entry Pill + Source Tag */}
                    <td className="whitespace-nowrap px-5 py-3.5">
                      <Link
                        href={`/journal/${line.entryId}`}
                        onClick={(e) => e.stopPropagation()}
                        className="inline-flex items-center rounded-lg border border-[#CFE2FF] bg-[#EEF4FF] px-2.5 py-1 text-[12px] font-bold text-[#0D47E3] transition group-hover:border-[#0D47E3] group-hover:bg-white"
                      >
                        {line.entryNo}
                      </Link>
                      <p className="mt-1 inline-block rounded bg-slate-100 px-1.5 py-0.5 text-[9.5px] font-bold uppercase tracking-wider text-slate-600 ml-1.5">
                        {line.source}
                      </p>
                    </td>

                    {/* Description */}
                    <td className="max-w-[300px] px-5 py-3.5">
                      <p className="truncate text-[13px] font-medium text-[#0B1E47]">
                        {line.description || line.memo}
                      </p>
                    </td>

                    {/* Debit */}
                    <td className="whitespace-nowrap px-5 py-3.5 text-right text-[13px] font-semibold tabular-nums">
                      {line.debit ? (
                        <span className="text-emerald-700">{formatAmount(line.debit, currency)}</span>
                      ) : (
                        <span className="text-slate-300">—</span>
                      )}
                    </td>

                    {/* Credit */}
                    <td className="whitespace-nowrap px-5 py-3.5 text-right text-[13px] font-semibold tabular-nums">
                      {line.credit ? (
                        <span className="text-[#0B2D70]">{formatAmount(line.credit, currency)}</span>
                      ) : (
                        <span className="text-slate-300">—</span>
                      )}
                    </td>

                    {/* Running Balance */}
                    <td className="whitespace-nowrap px-5 py-3.5 text-right text-[13px] font-bold tabular-nums text-[#061C42]">
                      {formatAmount(line.balance, currency)}
                    </td>

                    {/* Edit & Open Actions */}
                    <td className="whitespace-nowrap px-4 py-3.5 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        {canWrite && (
                          <button
                            type="button"
                            title="Edit journal entry"
                            aria-label={`Edit ${line.entryNo}`}
                            onClick={(e) => {
                              e.stopPropagation();
                              router.push(`/journal/new?edit=${line.entryId}`);
                            }}
                            className="rounded-lg border border-[#CFE2FF] bg-[#EEF4FF] p-1.5 text-[#0D47E3] transition-all duration-150 hover:-translate-y-0.5 hover:border-[#0D47E3] hover:bg-[#DCE9FF] hover:text-[#061C42] hover:shadow-xs"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                        )}
                        <ChevronRight className="inline h-4 w-4 text-slate-400 transition-transform duration-150 group-hover:translate-x-0.5 group-hover:text-[#0D47E3]" />
                      </div>
                    </td>
                  </tr>
                ))}

                {data.lines.length === 0 && (
                  <tr>
                    <td colSpan={7} className="px-5 py-12 text-center text-sm font-medium text-[#526583]">
                      No posted lines in this period.
                    </td>
                  </tr>
                )}

                {/* Closing Balance Summary Footer */}
                <tr className="border-t-2 border-[#BFD6FA] bg-gradient-to-r from-[#EEF4FF] via-[#E8F1FF] to-[#DFECFF]">
                  <td className="px-5 py-3.5 text-[12.5px] font-extrabold uppercase tracking-wider text-[#061C42]" colSpan={3}>
                    Closing Balance &amp; Period Totals
                  </td>
                  <td className="px-5 py-3.5 text-right text-[12.5px] font-bold tabular-nums text-emerald-700">
                    {formatAmount(totals.debit, currency)}
                  </td>
                  <td className="px-5 py-3.5 text-right text-[12.5px] font-bold tabular-nums text-[#0B2D70]">
                    {formatAmount(totals.credit, currency)}
                  </td>
                  <td className="px-5 py-3.5 text-right text-[13.5px] font-extrabold tabular-nums text-[#061C42]">
                    {formatAmount(data.closingBalance, currency)}
                  </td>
                  <td className="px-4 py-3.5" />
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}

export default function LedgerPage() {
  return (
    <Suspense fallback={<div className="card h-96 animate-pulse bg-white/60" />}>
      <LedgerContent />
    </Suspense>
  );
}

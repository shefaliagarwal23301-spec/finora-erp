'use client';

import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Activity,
  BarChart3,
  BookOpen,
  CalendarDays,
  ChevronRight,
  Clock3,
  Download,
  FileSpreadsheet,
  FileText,
  Landmark,
  Layers,
  Pencil,
  RotateCcw,
  Scale,
  Trash2,
  TrendingUp,
} from 'lucide-react';
import { apiFetch, downloadFile } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { formatDate, toIsoDay } from '@/lib/format';
import { Alert, EmptyState, ErrorState, PageHeader, Spinner, TableSkeleton } from '@/components/ui';
import { Can } from '@/components/Can';
import { SidebarFinanceIcon } from '@/components/FinanceIcons';
import type { Account } from '@/lib/types';

interface JournalLookupItem {
  id: string;
  entryNo: string;
}

const REPORTS = [
  { slug: 'trial-balance', label: 'Trial Balance', mode: 'range', icon: Scale },
  { slug: 'profit-loss', label: 'Profit & Loss', mode: 'range', icon: TrendingUp },
  { slug: 'balance-sheet', label: 'Balance Sheet', mode: 'asOf', icon: Landmark },
  { slug: 'cash-flow', label: 'Cash Flow Statement', mode: 'range', icon: Activity },
  { slug: 'ar-aging', label: 'Receivables Aging', mode: 'none', icon: Clock3 },
  { slug: 'ap-aging', label: 'Payables Aging', mode: 'none', icon: Layers },
  { slug: 'general-ledger', label: 'General Ledger Report', mode: 'account', icon: BookOpen },
  { slug: 'mis', label: 'MIS Summary', mode: 'range', icon: BarChart3 },
] as const;

type ReportSlug = (typeof REPORTS)[number]['slug'];

interface ReportPayload {
  slug: string;
  title: string;
  period: string;
  columns: { header: string; key: string; align?: 'left' | 'right' }[];
  rows: Record<string, string | number>[];
  summary: string[];
}

function getBadgeStyle(val: string): string {
  const v = val.toLowerCase();
  if (v === 'income' || v === 'operating' || v === 'assets' || v === 'asset') {
    return 'border-emerald-200 bg-emerald-50 text-emerald-700';
  }
  if (v === 'expense' || v === 'investing') {
    return 'border-rose-200 bg-rose-50 text-rose-700';
  }
  if (v === 'liability' || v === 'liabilities' || v === 'financing') {
    return 'border-amber-200 bg-amber-50 text-amber-700';
  }
  return 'border-[#CFE2FF] bg-[#EEF4FF] text-[#0D47E3]';
}

export default function ReportsPage() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { token, can } = useAuth();
  const [slug, setSlug] = useState<ReportSlug>('trial-balance');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [asOf, setAsOf] = useState(() => new Date().toISOString().slice(0, 10));
  const [accountId, setAccountId] = useState('');
  const [exportErr, setExportErr] = useState<string | null>(null);
  const [exporting, setExporting] = useState<string | null>(null);
  const [actionMsg, setActionMsg] = useState<string | null>(null);
  const [busyRowKey, setBusyRowKey] = useState<string | null>(null);

  const meta = REPORTS.find((r) => r.slug === slug)!;
  const canWriteJournal = can('company_admin', 'finance_manager', 'accountant');
  const canDeleteJournal = can('company_admin', 'finance_manager');
  const canDeleteAccount = can('company_admin', 'finance_manager');

  const accounts = useQuery({
    queryKey: ['accounts', token],
    queryFn: () => apiFetch<{ data: Account[] }>('/api/accounts', { token }),
    enabled: !!token,
  });

  const accountByCode = useMemo(() => {
    const map = new Map<string, Account>();
    for (const a of accounts.data?.data ?? []) {
      map.set(a.code, a);
    }
    return map;
  }, [accounts.data]);

  const effectiveAccountId = accountId || accounts.data?.data[0]?.id || '';

  const queryParams = new URLSearchParams();
  if (meta.mode === 'range' || meta.mode === 'account') {
    if (from) queryParams.set('from', from);
    if (to) queryParams.set('to', to);
  }
  if (meta.mode === 'asOf' && asOf) queryParams.set('asOf', asOf);
  if (meta.mode === 'account' && effectiveAccountId) queryParams.set('accountId', effectiveAccountId);

  const report = useQuery({
    queryKey: ['report', token, slug, queryParams.toString()],
    queryFn: () => apiFetch<{ data: ReportPayload }>(`/api/reports/${slug}?${queryParams.toString()}`, { token }),
    enabled: !!token && (meta.mode !== 'account' || !!effectiveAccountId),
  });

  async function onExport(format: 'pdf' | 'xlsx' | 'csv') {
    setExportErr(null);
    setExporting(format);
    try {
      const q = new URLSearchParams(queryParams);
      q.set('format', format);
      await downloadFile(`/api/reports/${slug}/export?${q.toString()}`, token, `${slug}.${format}`);
    } catch (e) {
      setExportErr(e instanceof Error ? e.message : 'Export failed');
    } finally {
      setExporting(null);
    }
  }

  function applyThisFy() {
    const now = new Date();
    const fyStartYear = now.getMonth() >= 3 ? now.getFullYear() : now.getFullYear() - 1;
    setFrom(`${fyStartYear}-04-01`);
    setTo(`${fyStartYear + 1}-03-31`);
  }

  function applyThisMonth() {
    const now = new Date();
    setFrom(toIsoDay(new Date(now.getFullYear(), now.getMonth(), 1)));
    setTo(toIsoDay(now));
  }

  async function handleEditRow(row: Record<string, string | number>, rowKey: string) {
    setExportErr(null);
    setActionMsg(null);
    if (slug === 'general-ledger' && row.entry) {
      setBusyRowKey(rowKey);
      try {
        const res = await apiFetch<{ data: JournalLookupItem[] }>(
          `/api/journal-entries?search=${encodeURIComponent(String(row.entry))}&pageSize=5`,
          { token },
        );
        const match = res.data.find((e) => e.entryNo === String(row.entry)) ?? res.data[0];
        if (match) {
          router.push(`/journal/new?edit=${match.id}`);
          return;
        }
        router.push(`/journal?search=${encodeURIComponent(String(row.entry))}`);
      } catch {
        router.push(`/journal?search=${encodeURIComponent(String(row.entry))}`);
      } finally {
        setBusyRowKey(null);
      }
      return;
    }

    const code = row.code ? String(row.code) : '';
    const acct = code && code !== '—' ? accountByCode.get(code) : undefined;
    if (acct) {
      router.push(`/ledger?accountId=${acct.id}`);
      return;
    }
    if (slug === 'ar-aging' || slug === 'ap-aging') {
      router.push('/invoices');
      return;
    }
    router.push('/journal');
  }

  async function handleDeleteRow(row: Record<string, string | number>, rowKey: string) {
    setExportErr(null);
    setActionMsg(null);
    setBusyRowKey(rowKey);
    try {
      if (slug === 'general-ledger' && row.entry) {
        const res = await apiFetch<{ data: JournalLookupItem[] }>(
          `/api/journal-entries?search=${encodeURIComponent(String(row.entry))}&pageSize=5`,
          { token },
        );
        const match = res.data.find((e) => e.entryNo === String(row.entry)) ?? res.data[0];
        if (!match) {
          setExportErr(`Entry ${String(row.entry)} was not found.`);
          return;
        }
        await apiFetch(`/api/journal-entries/${match.id}`, { method: 'DELETE', token });
        setActionMsg(`Deleted ${match.entryNo} cleanly.`);
        queryClient.invalidateQueries({ queryKey: ['report'] });
        queryClient.invalidateQueries({ queryKey: ['journal'] });
        queryClient.invalidateQueries({ queryKey: ['ledger'] });
        queryClient.invalidateQueries({ queryKey: ['dashboard'] });
        return;
      }

      const code = row.code ? String(row.code) : '';
      const acct = code && code !== '—' ? accountByCode.get(code) : undefined;
      if (acct) {
        await apiFetch(`/api/accounts/${acct.id}`, { method: 'DELETE', token });
        setActionMsg(`Deleted account ${acct.code} · ${acct.name}.`);
        queryClient.invalidateQueries({ queryKey: ['accounts'] });
        queryClient.invalidateQueries({ queryKey: ['report'] });
        return;
      }

      setActionMsg('Summary rows are calculated automatically — edit or delete source entries in Journal or Invoices.');
    } catch (e) {
      setExportErr(e instanceof Error ? e.message : 'Cannot delete item with linked ledger transactions.');
    } finally {
      setBusyRowKey(null);
    }
  }

  const columns = report.data?.data.columns ?? [];
  const rows = report.data?.data.rows ?? [];
  const summaryItems = report.data?.data.summary ?? [];
  const showActions = canWriteJournal || canDeleteJournal || canDeleteAccount;

  return (
    <div className="space-y-4">
      <PageHeader
        title="Reports Hub"
        subtitle="Real-time financial statements and MIS reports calculated directly from posted ledger lines."
        icon={<SidebarFinanceIcon name="reports" active className="h-6 w-6" />}
        actions={
          <Can module="reports" action="export">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => onExport('csv')}
                disabled={exporting !== null}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#1D74FF]/50 bg-gradient-to-r from-[#061C42] via-[#0B3480] to-[#0D47E3] px-3.5 py-2 text-[11.5px] font-bold uppercase tracking-wide text-white shadow-[0_6px_16px_-6px_rgba(6,28,66,0.55)] transition-all duration-150 hover:-translate-y-0.5 hover:brightness-110 disabled:opacity-50"
              >
                {exporting === 'csv' ? <Spinner className="h-3.5 w-3.5" /> : <FileText className="h-3.5 w-3.5 text-[#93C5FD]" />}
                <span>CSV</span>
              </button>
              <button
                type="button"
                onClick={() => onExport('xlsx')}
                disabled={exporting !== null}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#1D74FF]/50 bg-gradient-to-r from-[#061C42] via-[#0B3480] to-[#0D47E3] px-3.5 py-2 text-[11.5px] font-bold uppercase tracking-wide text-white shadow-[0_6px_16px_-6px_rgba(6,28,66,0.55)] transition-all duration-150 hover:-translate-y-0.5 hover:brightness-110 disabled:opacity-50"
              >
                {exporting === 'xlsx' ? <Spinner className="h-3.5 w-3.5" /> : <FileSpreadsheet className="h-3.5 w-3.5 text-[#93C5FD]" />}
                <span>Excel</span>
              </button>
              <button
                type="button"
                onClick={() => onExport('pdf')}
                disabled={exporting !== null}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#1D74FF]/50 bg-gradient-to-r from-[#061C42] via-[#0B3480] to-[#0D47E3] px-3.5 py-2 text-[11.5px] font-bold uppercase tracking-wide text-white shadow-[0_6px_16px_-6px_rgba(6,28,66,0.55)] transition-all duration-150 hover:-translate-y-0.5 hover:brightness-110 disabled:opacity-50"
              >
                {exporting === 'pdf' ? <Spinner className="h-3.5 w-3.5" /> : <Download className="h-3.5 w-3.5 text-[#93C5FD]" />}
                <span>PDF</span>
              </button>
            </div>
          </Can>
        }
      />

      {exportErr && <Alert>{exportErr}</Alert>}
      {actionMsg && (
        <div className="flex items-center justify-between gap-2 rounded-2xl border border-[#BFDBFE] bg-[#EEF5FF] px-4 py-2.5 text-xs font-semibold text-[#0B2A6B]">
          <span>{actionMsg}</span>
          <button type="button" onClick={() => setActionMsg(null)} className="text-[#0D47E3] hover:underline">
            Dismiss
          </button>
        </div>
      )}

      {/* Dark Navy & Royal Blue Mix Report Statement Selector */}
      <div className="rounded-2xl border border-[#1E3A8A]/70 bg-gradient-to-r from-[#051636] via-[#08245B] to-[#0B3480] p-3.5 shadow-[0_12px_28px_-12px_rgba(6,28,66,0.55)]">
        <div className="mb-2.5 flex items-center justify-between px-1">
          <span className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#93C5FD]">
            Select Financial Statement
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[#2563EB]/60 bg-[#0D47E3]/30 px-2.5 py-0.5 text-[10.5px] font-semibold text-[#E0F2FE]">
            <span className="h-1.5 w-1.5 rounded-full bg-[#38BDF8]" />
            {meta.label}
          </span>
        </div>
        <div className="flex flex-wrap gap-2">
          {REPORTS.map((r) => {
            const Icon = r.icon;
            const active = slug === r.slug;
            return (
              <button
                key={r.slug}
                type="button"
                onClick={() => setSlug(r.slug)}
                className={`inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-[12px] font-bold transition-all duration-150 ${
                  active
                    ? 'border border-[#60A5FA] bg-gradient-to-r from-[#0D47E3] to-[#2563EB] text-white shadow-[0_8px_18px_-6px_rgba(37,99,235,0.75)] -translate-y-0.5'
                    : 'border border-[#2563EB]/40 bg-[#092356]/85 text-[#DCEBFF] hover:-translate-y-0.5 hover:border-[#60A5FA]/70 hover:bg-[#0D3380] hover:text-white'
                }`}
              >
                <Icon className={`h-3.5 w-3.5 ${active ? 'text-[#93C5FD]' : 'text-[#60A5FA]'}`} />
                <span>{r.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Upgraded Period & Account Filter Bar */}
      {meta.mode !== 'none' && (
        <div className="relative overflow-hidden rounded-2xl border border-[#D4E2F7] bg-gradient-to-br from-white via-white to-[#F4F8FF] p-4 shadow-[0_6px_20px_-14px_rgba(11,31,58,0.12)]">
          <div className="pointer-events-none absolute inset-x-0 top-0 h-[2.5px] bg-gradient-to-r from-[#061C42] via-[#0D47E3] to-[#38BDF8]" />
          <div className="flex flex-wrap items-end gap-3.5">
            {(meta.mode === 'range' || meta.mode === 'account') && (
              <>
                <div>
                  <label className="mb-1 flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#475569]">
                    <CalendarDays className="h-3.5 w-3.5 text-[#0D47E3]" /> From
                  </label>
                  <input
                    type="date"
                    className="input h-10 !w-44 !border-[#CFE0F5] !bg-white font-medium text-[#061C42]"
                    value={from}
                    onChange={(e) => setFrom(e.target.value)}
                  />
                </div>
                <div>
                  <label className="mb-1 flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#475569]">
                    <CalendarDays className="h-3.5 w-3.5 text-[#0D47E3]" /> To
                  </label>
                  <input
                    type="date"
                    className="input h-10 !w-44 !border-[#CFE0F5] !bg-white font-medium text-[#061C42]"
                    value={to}
                    onChange={(e) => setTo(e.target.value)}
                  />
                </div>
              </>
            )}

            {meta.mode === 'asOf' && (
              <div>
                <label className="mb-1 flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#475569]">
                  <CalendarDays className="h-3.5 w-3.5 text-[#0D47E3]" /> As On Date
                </label>
                <input
                  type="date"
                  className="input h-10 !w-44 !border-[#CFE0F5] !bg-white font-medium text-[#061C42]"
                  value={asOf}
                  onChange={(e) => setAsOf(e.target.value)}
                />
              </div>
            )}

            {meta.mode === 'account' && (
              <div className="min-w-[240px] flex-1">
                <label className="mb-1 flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#475569]">
                  <Landmark className="h-3.5 w-3.5 text-[#0D47E3]" /> Account
                </label>
                <select
                  className="input h-10 !border-[#CFE0F5] !bg-white font-semibold text-[#061C42]"
                  value={effectiveAccountId}
                  onChange={(e) => setAccountId(e.target.value)}
                >
                  {(accounts.data?.data ?? []).map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.code} · {a.name}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {(meta.mode === 'range' || meta.mode === 'account') && (
              <div className="flex flex-wrap items-center gap-1.5 sm:ml-auto">
                <button
                  type="button"
                  onClick={applyThisFy}
                  className="rounded-xl border border-[#CFE2FF] bg-white px-3 py-2 text-[11.5px] font-bold text-[#061C42] transition hover:border-[#0D47E3] hover:bg-[#EEF4FF] hover:text-[#0D47E3]"
                >
                  This FY
                </button>
                <button
                  type="button"
                  onClick={applyThisMonth}
                  className="rounded-xl border border-[#CFE2FF] bg-white px-3 py-2 text-[11.5px] font-bold text-[#061C42] transition hover:border-[#0D47E3] hover:bg-[#EEF4FF] hover:text-[#0D47E3]"
                >
                  This Month
                </button>
                {(from || to) && (
                  <button
                    type="button"
                    onClick={() => {
                      setFrom('');
                      setTo('');
                    }}
                    className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 py-2 text-[11.5px] font-semibold text-slate-600 transition hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600"
                  >
                    <RotateCcw className="h-3 w-3" /> Reset
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Executive KPI Summary Strip */}
      {summaryItems.length > 0 && (
        <div
          className={`grid gap-3.5 ${
            summaryItems.length === 1
              ? 'sm:grid-cols-1'
              : summaryItems.length === 2
                ? 'sm:grid-cols-2'
                : summaryItems.length === 4
                  ? 'sm:grid-cols-2 lg:grid-cols-4'
                  : 'sm:grid-cols-3'
          }`}
        >
          {summaryItems.map((item, i) => {
            const [rawLabel, ...rest] = item.split(':');
            const rawVal = rest.join(':').trim();
            return (
              <div
                key={item}
                className="relative overflow-hidden rounded-2xl border border-[#D8E5F8] bg-gradient-to-br from-white via-white to-[#F2F7FF] p-4 shadow-xs transition-all duration-200 hover:-translate-y-0.5 hover:border-[#93C5FD] hover:shadow-md"
              >
                <div
                  className={`pointer-events-none absolute inset-x-0 top-0 h-[2.5px] bg-gradient-to-r ${
                    i % 2 === 0 ? 'from-[#061C42] to-[#0D47E3]' : 'from-[#0D47E3] to-[#38BDF8]'
                  }`}
                />
                {rawVal ? (
                  <>
                    <p className="text-[11px] font-bold uppercase tracking-wider text-[#526583]">{rawLabel}</p>
                    <p className="mt-1 text-[20px] font-extrabold text-[#061C42] tabular-nums">{rawVal}</p>
                  </>
                ) : (
                  <p className="text-[13px] font-bold text-[#061C42]">{item}</p>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Rich Enterprise Report Table Card */}
      <div className="overflow-hidden rounded-2xl border border-[#D4E2F7] bg-white shadow-[0_8px_28px_-14px_rgba(11,31,58,0.14)]">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#DCE8FA] bg-gradient-to-r from-[#F4F8FF] via-white to-[#EDF4FF] px-5 py-3.5">
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <p className="text-[15px] font-extrabold text-[#061C42]">
                {report.data?.data.title ?? meta.label}
              </p>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-[#1E3A8A] bg-[#061C42] px-3 py-0.5 text-[11px] font-bold text-white shadow-2xs">
                <span className="h-1.5 w-1.5 rounded-full bg-[#38BDF8]" />
                {rows.length} {rows.length === 1 ? 'row' : 'rows'}
              </span>
            </div>
            {report.data?.data.period && (
              <p className="mt-0.5 text-[11.5px] font-semibold text-[#526583]">{report.data.data.period}</p>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {summaryItems.slice(0, 2).map((s) => (
              <span
                key={s}
                className="rounded-lg border border-[#CFE2FF] bg-[#EEF4FF] px-2.5 py-1 text-[11px] font-bold text-[#0B2D70]"
              >
                {s}
              </span>
            ))}
          </div>
        </div>

        {report.isLoading ? (
          <TableSkeleton cols={5} />
        ) : report.isError ? (
          <ErrorState
            message={report.error instanceof Error ? report.error.message : undefined}
            onRetry={() => report.refetch()}
          />
        ) : rows.length === 0 ? (
          <EmptyState title="No rows for this period" hint="Post entries or widen the date range." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[740px] text-sm">
              <thead>
                <tr className="bg-gradient-to-r from-[#061C42] via-[#0B2D70] to-[#0D47E3] text-left text-[11px] font-bold uppercase tracking-wider text-white">
                  {columns.map((c) => (
                    <th key={c.key} className={`px-5 py-3.5 ${c.align === 'right' ? 'text-right' : ''}`}>
                      {c.header}
                    </th>
                  ))}
                  {showActions && <th className="w-24 px-4 py-3.5 text-right">Action</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E4EEFC]">
                {rows.map((row, idx) => {
                  const rowKey = `${slug}-${idx}`;
                  const isBusy = busyRowKey === rowKey;
                  return (
                    <tr
                      key={rowKey}
                      onClick={() => handleEditRow(row, rowKey)}
                      className={`group cursor-pointer transition-colors duration-150 ${
                        idx % 2 === 0 ? 'bg-white' : 'bg-[#F5F9FF]'
                      } hover:bg-[#E7F0FF]`}
                    >
                      {columns.map((c) => {
                        const raw = row[c.key];
                        const val = raw === undefined || raw === null || raw === '' ? '—' : String(raw);

                        if (c.key === 'code' || c.key === 'entry') {
                          return (
                            <td key={c.key} className="whitespace-nowrap px-5 py-3.5">
                              <span className="inline-flex items-center rounded-lg border border-[#CFE2FF] bg-[#EEF4FF] px-2.5 py-1 text-[12px] font-bold text-[#0D47E3]">
                                {val}
                              </span>
                            </td>
                          );
                        }

                        if (c.key === 'section' || c.key === 'type' || c.key === 'group' || c.key === 'source') {
                          return (
                            <td key={c.key} className="whitespace-nowrap px-5 py-3.5">
                              <span
                                className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-bold capitalize ${getBadgeStyle(val)}`}
                              >
                                {val}
                              </span>
                            </td>
                          );
                        }

                        if (c.key === 'date') {
                          return (
                            <td key={c.key} className="whitespace-nowrap px-5 py-3.5">
                              <div className="flex items-center gap-2">
                                <span className="flex h-7 w-7 items-center justify-center rounded-lg border border-[#CFE2FF] bg-[#EEF4FF] text-[#0D47E3]">
                                  <CalendarDays className="h-3.5 w-3.5" />
                                </span>
                                <span className="text-[12.5px] font-bold text-[#061C42]">{formatDate(val)}</span>
                              </div>
                            </td>
                          );
                        }

                        return (
                          <td
                            key={c.key}
                            className={`px-5 py-3.5 ${
                              c.align === 'right'
                                ? 'whitespace-nowrap text-right text-[13px] font-bold tabular-nums text-[#061C42]'
                                : 'font-medium text-[#0B1E47]'
                            }`}
                          >
                            {val}
                          </td>
                        );
                      })}

                      {showActions && (
                        <td className="whitespace-nowrap px-4 py-3.5 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            {canWriteJournal && (
                              <button
                                type="button"
                                title="Edit / inspect item"
                                aria-label="Edit row"
                                disabled={isBusy}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  void handleEditRow(row, rowKey);
                                }}
                                className="rounded-lg border border-[#CFE2FF] bg-[#EEF4FF] p-1.5 text-[#0D47E3] transition-all duration-150 hover:-translate-y-0.5 hover:border-[#0D47E3] hover:bg-[#DCE9FF] hover:text-[#061C42] hover:shadow-xs disabled:opacity-50"
                              >
                                {isBusy ? <Spinner className="h-3.5 w-3.5" /> : <Pencil className="h-3.5 w-3.5" />}
                              </button>
                            )}
                            {(canDeleteJournal || canDeleteAccount) && (
                              <button
                                type="button"
                                title="Delete item"
                                aria-label="Delete row"
                                disabled={isBusy}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  void handleDeleteRow(row, rowKey);
                                }}
                                className="rounded-lg border border-rose-200 bg-rose-50 p-1.5 text-rose-600 transition-all duration-150 hover:-translate-y-0.5 hover:border-rose-300 hover:bg-rose-100 hover:text-rose-700 hover:shadow-xs disabled:opacity-50"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            )}
                            <ChevronRight className="inline h-4 w-4 text-slate-400 transition-transform duration-150 group-hover:translate-x-0.5 group-hover:text-[#0D47E3]" />
                          </div>
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ChevronRight,
  FileText,
  IndianRupee,
  Plus,
  Printer,
  Search,
  Trash2,
  Wallet,
} from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { formatAmount, formatDate } from '@/lib/format';
import { EmptyState, ErrorState, PageHeader, Spinner, StatusPill, TableSkeleton } from '@/components/ui';
import { Can } from '@/components/Can';
import { SidebarFinanceIcon } from '@/components/FinanceIcons';

interface InvoiceRow {
  id: string;
  invoiceNo: string;
  type: 'sales' | 'purchase';
  status: string;
  partyName: string;
  issueDate: string;
  dueDate: string | null;
  total: number;
  amountPaid: number;
  outstanding: number;
}

const STATUSES = ['', 'draft', 'sent', 'partially_paid', 'paid', 'overdue', 'cancelled'];

export default function InvoicesPage() {
  const { token, me, canDo } = useAuth();
  const router = useRouter();
  const queryClient = useQueryClient();
  const [type, setType] = useState('');
  const [status, setStatus] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [actionErr, setActionErr] = useState<string | null>(null);
  const currency = me?.company.currency ?? 'INR';
  const canDelete = canDo('invoices', 'delete');

  const params = new URLSearchParams({ page: String(page), pageSize: '20' });
  if (type) params.set('type', type);
  if (status) params.set('status', status);
  if (search) params.set('search', search);

  const invoices = useQuery({
    queryKey: ['invoices', token, type, status, search, page],
    queryFn: () =>
      apiFetch<{ data: InvoiceRow[]; pagination: { total: number } }>(`/api/invoices?${params.toString()}`, { token }),
    enabled: !!token,
  });

  const deleteInvoice = useMutation({
    mutationFn: (id: string) => apiFetch(`/api/invoices/${id}`, { method: 'DELETE', token }),
    onMutate: (id) => {
      setActionErr(null);
      setDeletingId(id);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['invoices'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    },
    onError: (err) => {
      setActionErr(err instanceof Error ? err.message : 'Only draft invoices can be deleted.');
    },
    onSettled: () => setDeletingId(null),
  });

  const rows = invoices.data?.data ?? [];
  const summary = useMemo(() => {
    const billed = rows.reduce((s, r) => s + Number(r.total || 0), 0);
    const due = rows.reduce((s, r) => s + Number(r.outstanding || 0), 0);
    return { billed, due };
  }, [rows]);

  return (
    <div className="space-y-4">
      <PageHeader
        title="Invoices"
        subtitle="Sales invoices and purchase bills. GST is calculated on the server from each line rate."
        icon={<SidebarFinanceIcon name="invoices" active className="h-6 w-6" />}
        actions={
          <Can module="invoices" action="create">
            <Link
              href="/invoices/new"
              className="group inline-flex h-10 items-center gap-2 rounded-xl border border-[#1D74FF]/50 bg-gradient-to-r from-[#061C42] via-[#0B3480] to-[#0D47E3] px-4 text-[13px] font-bold text-white shadow-[0_10px_22px_-6px_rgba(6,28,66,0.55)] transition-all duration-200 ease-out hover:-translate-y-1 hover:shadow-[0_14px_28px_-6px_rgba(13,71,227,0.65)] hover:brightness-110 active:translate-y-0"
            >
              <span className="flex h-5 w-5 items-center justify-center rounded-md bg-white/15 transition-transform duration-200 group-hover:rotate-90">
                <Plus className="h-3.5 w-3.5" strokeWidth={2.6} />
              </span>
              <span className="transition-transform duration-200 group-hover:-translate-y-0.5">New Invoice</span>
            </Link>
          </Can>
        }
      />

      {/* Executive Summary KPI Cards */}
      <div className="grid gap-3.5 sm:grid-cols-3">
        <div className="relative overflow-hidden rounded-2xl border border-[#D8E5F8] bg-gradient-to-br from-white via-white to-[#F2F7FF] p-4 shadow-xs transition-all duration-200 hover:-translate-y-0.5 hover:border-[#93C5FD] hover:shadow-md">
          <div className="pointer-events-none absolute inset-x-0 top-0 h-[2.5px] bg-gradient-to-r from-[#061C42] to-[#0D47E3]" />
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[#526583]">Total Invoices</p>
              <p className="mt-1 text-[22px] font-extrabold text-[#061C42] tabular-nums">
                {invoices.data ? invoices.data.pagination.total : '—'}
              </p>
            </div>
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-[#061C42] to-[#0D47E3] text-white shadow-xs">
              <FileText className="h-5 w-5" />
            </div>
          </div>
        </div>

        <div className="relative overflow-hidden rounded-2xl border border-[#D8E5F8] bg-gradient-to-br from-white via-white to-[#EFF7FF] p-4 shadow-xs transition-all duration-200 hover:-translate-y-0.5 hover:border-[#93C5FD] hover:shadow-md">
          <div className="pointer-events-none absolute inset-x-0 top-0 h-[2.5px] bg-gradient-to-r from-[#0D47E3] to-[#2563EB]" />
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[#526583]">Page Billed Total</p>
              <p className="mt-1 text-[21px] font-extrabold text-[#061C42] tabular-nums">
                {invoices.data ? formatAmount(summary.billed, currency) : '—'}
              </p>
            </div>
            <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-[#CFE2FF] bg-[#EEF4FF] text-[#0D47E3]">
              <IndianRupee className="h-5 w-5" />
            </div>
          </div>
        </div>

        <div className="relative overflow-hidden rounded-2xl border border-[#D8E5F8] bg-gradient-to-br from-white via-white to-[#EDF7FF] p-4 shadow-xs transition-all duration-200 hover:-translate-y-0.5 hover:border-[#7DD3FC] hover:shadow-md">
          <div className="pointer-events-none absolute inset-x-0 top-0 h-[2.5px] bg-gradient-to-r from-[#0284C7] to-[#0D47E3]" />
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[#526583]">Outstanding Due</p>
              <p className="mt-1 text-[21px] font-extrabold text-[#061C42] tabular-nums">
                {invoices.data ? formatAmount(summary.due, currency) : '—'}
              </p>
            </div>
            <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-[#BAE6FD] bg-[#E0F2FE] text-[#0284C7]">
              <Wallet className="h-5 w-5" />
            </div>
          </div>
        </div>
      </div>

      {/* Colored Enterprise Invoice Table Card */}
      <div className="overflow-hidden rounded-2xl border border-[#D4E2F7] bg-white shadow-[0_8px_28px_-14px_rgba(11,31,58,0.14)]">
        <div className="flex flex-wrap items-end gap-3 border-b border-[#DCE8FA] bg-[#F4F8FF] px-4 py-3.5">
          <div>
            <label className="mb-1 block text-[11px] font-bold uppercase tracking-wider text-[#475569]" htmlFor="type">
              Type
            </label>
            <select
              id="type"
              className="input h-10 !w-36 !border-[#CFE0F5] !bg-white font-semibold text-[#061C42]"
              value={type}
              onChange={(e) => {
                setType(e.target.value);
                setPage(1);
              }}
            >
              <option value="">All types</option>
              <option value="sales">Sales</option>
              <option value="purchase">Purchase</option>
            </select>
          </div>
          <div>
            <label className="mb-1 block text-[11px] font-bold uppercase tracking-wider text-[#475569]" htmlFor="status">
              Status
            </label>
            <select
              id="status"
              className="input h-10 !w-44 !border-[#CFE0F5] !bg-white font-semibold text-[#061C42]"
              value={status}
              onChange={(e) => {
                setStatus(e.target.value);
                setPage(1);
              }}
            >
              {STATUSES.map((s) => (
                <option key={s} value={s}>
                  {s ? s.replace('_', ' ') : 'All statuses'}
                </option>
              ))}
            </select>
          </div>
          <div className="min-w-[200px] flex-1">
            <label className="mb-1 block text-[11px] font-bold uppercase tracking-wider text-[#475569]" htmlFor="search">
              Search
            </label>
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#0D47E3]/70" />
              <input
                id="search"
                className="input h-10 !border-[#CFE0F5] !bg-white !pl-9"
                placeholder="Invoice number or party"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
              />
            </div>
          </div>
          <span className="inline-flex h-8 items-center gap-1.5 rounded-full border border-[#1E3A8A] bg-[#061C42] px-3.5 text-[11.5px] font-bold text-white shadow-xs">
            <span className="h-1.5 w-1.5 rounded-full bg-[#38BDF8]" />
            {invoices.data ? `${invoices.data.pagination.total} invoices` : '—'}
          </span>
        </div>

        {actionErr && (
          <p className="border-b border-red-100 bg-red-50 px-5 py-2 text-xs font-medium text-red-700">{actionErr}</p>
        )}

        {invoices.isLoading ? (
          <TableSkeleton cols={7} />
        ) : invoices.isError ? (
          <ErrorState
            message={invoices.error instanceof Error ? invoices.error.message : undefined}
            onRetry={() => invoices.refetch()}
          />
        ) : rows.length === 0 ? (
          <EmptyState title="No invoices yet" hint="Create a sales invoice or a purchase bill to start." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[820px] text-sm">
              <thead>
                <tr className="bg-gradient-to-r from-[#061C42] via-[#0B2D70] to-[#0D47E3] text-left text-[11px] font-bold uppercase tracking-wider text-white">
                  <th className="px-5 py-3.5">Invoice</th>
                  <th className="px-5 py-3.5">Type</th>
                  <th className="px-5 py-3.5">Party</th>
                  <th className="px-5 py-3.5">Dates</th>
                  <th className="px-5 py-3.5 text-right">Total</th>
                  <th className="px-5 py-3.5 text-right">Due</th>
                  <th className="px-5 py-3.5 text-right">Status</th>
                  <th className="w-24 px-4 py-3.5 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E4EEFC]">
                {rows.map((inv, idx) => (
                  <tr
                    key={inv.id}
                    onClick={() => router.push(`/invoices/${inv.id}`)}
                    className={`group cursor-pointer transition-colors duration-150 ${
                      idx % 2 === 0 ? 'bg-white' : 'bg-[#F5F9FF]'
                    } hover:bg-[#E7F0FF]`}
                  >
                    <td className="whitespace-nowrap px-5 py-3.5">
                      <Link
                        href={`/invoices/${inv.id}`}
                        onClick={(e) => e.stopPropagation()}
                        className="inline-flex items-center rounded-lg border border-[#CFE2FF] bg-[#EEF4FF] px-2.5 py-1 text-[12px] font-bold text-[#0D47E3] transition group-hover:border-[#0D47E3] group-hover:bg-white"
                      >
                        {inv.invoiceNo}
                      </Link>
                    </td>
                    <td className="whitespace-nowrap px-5 py-3.5">
                      <span
                        className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-bold capitalize ${
                          inv.type === 'sales'
                            ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                            : 'border-[#CFE2FF] bg-[#EEF4FF] text-[#0B2D70]'
                        }`}
                      >
                        {inv.type}
                      </span>
                    </td>
                    <td className="max-w-[240px] truncate px-5 py-3.5 font-medium text-[#0B1E47]">{inv.partyName}</td>
                    <td className="whitespace-nowrap px-5 py-3.5">
                      <p className="text-[12.5px] font-bold text-[#061C42]">{formatDate(inv.issueDate)}</p>
                      {inv.dueDate && (
                        <p className="text-[10.5px] font-semibold text-[#64748B]">Due {formatDate(inv.dueDate)}</p>
                      )}
                    </td>
                    <td className="whitespace-nowrap px-5 py-3.5 text-right text-[13px] font-bold tabular-nums text-[#061C42]">
                      {formatAmount(inv.total, currency)}
                    </td>
                    <td className="whitespace-nowrap px-5 py-3.5 text-right text-[13px] font-semibold tabular-nums text-[#526583]">
                      {formatAmount(inv.outstanding, currency)}
                    </td>
                    <td className="whitespace-nowrap px-5 py-3.5 text-right">
                      <StatusPill status={inv.status} />
                    </td>
                    <td className="whitespace-nowrap px-4 py-3.5 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <Link
                          href={`/invoices/${inv.id}/print`}
                          onClick={(e) => e.stopPropagation()}
                          title="Print view"
                          aria-label={`Print ${inv.invoiceNo}`}
                          className="rounded-lg border border-[#CFE2FF] bg-[#EEF4FF] p-1.5 text-[#0D47E3] transition-all duration-150 hover:-translate-y-0.5 hover:border-[#0D47E3] hover:bg-[#DCE9FF] hover:text-[#061C42]"
                        >
                          <Printer className="h-3.5 w-3.5" />
                        </Link>
                        {canDelete && (
                          <button
                            type="button"
                            disabled={deletingId === inv.id}
                            title={
                              inv.status === 'draft'
                                ? 'Delete draft invoice'
                                : 'Only draft invoices can be deleted'
                            }
                            aria-label={`Delete ${inv.invoiceNo}`}
                            onClick={(e) => {
                              e.stopPropagation();
                              deleteInvoice.mutate(inv.id);
                            }}
                            className={`rounded-lg border p-1.5 transition-all duration-150 ${
                              inv.status === 'draft'
                                ? 'border-rose-200 bg-rose-50 text-rose-600 hover:-translate-y-0.5 hover:border-rose-300 hover:bg-rose-100 hover:text-rose-700'
                                : 'border-slate-200 bg-slate-50 text-slate-300 hover:border-rose-200 hover:text-rose-500'
                            }`}
                          >
                            {deletingId === inv.id ? <Spinner className="h-3.5 w-3.5" /> : <Trash2 className="h-3.5 w-3.5" />}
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

        {invoices.data && invoices.data.pagination.total > 0 && (
          <div className="flex items-center justify-between border-t border-[#DCE8FA] bg-[#F4F8FF] px-5 py-3 text-[12px] font-semibold text-[#526583]">
            <span>{invoices.data.pagination.total} invoices</span>
            <div className="flex gap-2">
              <button
                className="btn-ghost !bg-white !py-1.5 !text-xs"
                disabled={page <= 1}
                onClick={() => setPage((p) => p - 1)}
              >
                Previous
              </button>
              <button
                className="btn-ghost !bg-white !py-1.5 !text-xs"
                disabled={rows.length < 20}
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

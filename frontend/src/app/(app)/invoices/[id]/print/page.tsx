'use client';

import { useEffect } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, Mail, MapPin, Phone, Printer } from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { formatAmount, formatDate } from '@/lib/format';
import { CompanyLogo } from '@/components/CompanyLogo';
import { ErrorState, Spinner } from '@/components/ui';

interface PrintLine {
  description: string;
  quantity: number;
  rate: number;
  gst_rate: number;
  amount: number;
  cgst: number;
  sgst: number;
  igst: number;
  line_total: number;
}

interface PrintData {
  invoice: {
    invoiceNo: string;
    type: string;
    issueDate: string;
    dueDate: string | null;
    subtotal: number;
    cgst: number;
    sgst: number;
    igst: number;
    taxAmount: number;
    total: number;
    amountPaid: number;
    notes: string;
  };
  party: {
    name: string | null;
    gstin: string | null;
    address: string | null;
    email: string | null;
    phone: string | null;
    state: string | null;
  };
  company: {
    name: string;
    legal_name: string | null;
    gstin: string | null;
    pan: string | null;
    address_line1: string | null;
    city: string | null;
    state: string | null;
    pincode: string | null;
    official_email: string | null;
    mobile: string | null;
    logo_url?: string | null;
  };
  lines: PrintLine[];
  note: string;
}

export default function InvoicePrintPage() {
  const id = useParams<{ id: string }>()?.id ?? '';
  const { token, me } = useAuth();
  const currency = me?.company.currency ?? 'INR';

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ['invoice-print', token, id],
    queryFn: () => apiFetch<{ data: PrintData }>(`/api/invoices/${id}/print`, { token }),
    enabled: !!token && !!id,
  });

  useEffect(() => {
    document.body.classList.add('bg-[#EEF4FC]');
    return () => document.body.classList.remove('bg-[#EEF4FC]');
  }, []);

  if (isLoading) {
    return (
      <div className="flex justify-center py-20">
        <Spinner className="h-6 w-6" />
      </div>
    );
  }
  if (isError) {
    return (
      <div className="card">
        <ErrorState message={error instanceof Error ? error.message : undefined} onRetry={() => refetch()} />
      </div>
    );
  }

  const d = data?.data;
  if (!d) return null;

  const balanceDue = Math.max(0, d.invoice.total - d.invoice.amountPaid);
  const isPaid = balanceDue < 0.005 && d.invoice.total > 0;
  const companyAddress = [d.company.address_line1, d.company.city, d.company.state, d.company.pincode]
    .filter(Boolean)
    .join(', ');
  const showLegalName =
    d.company.legal_name && d.company.legal_name.trim().toLowerCase() !== d.company.name.trim().toLowerCase();

  return (
    <div className="mx-auto max-w-[820px] px-2 py-4 sm:px-4 print:max-w-none print:p-0">
      {/* Screen-only FINORA themed action bar */}
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#D4E2F7] bg-white/90 px-4 py-3 shadow-xs backdrop-blur-xs print:hidden">
        <Link
          href={`/invoices/${id}`}
          className="inline-flex items-center gap-1.5 rounded-xl border border-[#CFE2FF] bg-[#EEF4FF] px-3.5 py-2 text-xs font-bold text-[#0D47E3] transition hover:-translate-y-0.5 hover:border-[#0D47E3] hover:bg-white hover:text-[#061C42]"
        >
          <ArrowLeft className="h-3.5 w-3.5" /> Back to invoice
        </Link>
        <div className="flex items-center gap-2.5">
          <span className="hidden text-[11.5px] font-semibold text-[#526583] sm:inline">
            Ink-friendly light grey layout ready for print
          </span>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex h-10 items-center gap-2 rounded-xl border border-[#1D74FF]/50 bg-gradient-to-r from-[#061C42] via-[#0B3480] to-[#0D47E3] px-4 text-xs font-bold text-white shadow-[0_8px_20px_-6px_rgba(6,28,66,0.5)] transition hover:-translate-y-0.5 hover:brightness-110"
          >
            <Printer className="h-4 w-4 text-[#93C5FD]" /> Print / Save PDF
          </button>
        </div>
      </div>

      {/* Low-Ink Executive Invoice Sheet (Soft Cool-Grey & Subtle FINORA Theme) */}
      <div className="overflow-hidden rounded-2xl border border-[#D4E2F7] bg-white shadow-[0_20px_60px_-24px_rgba(13,71,227,0.22)] print:rounded-none print:border-0 print:shadow-none">
        {/* Subtle low-ink blue-grey top accent strip */}
        <div className="h-1.5 bg-gradient-to-r from-[#CBD5E1] via-[#3B82F6] to-[#BFDBFE] print:bg-[#D1D5DB]" />

        <div className="p-7 sm:p-10 print:p-6">
          {/* Header */}
          <div className="flex flex-col justify-between gap-6 border-b border-slate-200 pb-7 sm:flex-row sm:items-start">
            <div className="flex min-w-0 flex-1 items-start gap-4">
              <CompanyLogo name={d.company.name} logoUrl={d.company.logo_url} size="lg" />
              <div className="min-w-0">
                <h1 className="text-xl font-extrabold tracking-tight text-[#0B1F3A]">{d.company.name}</h1>
                {showLegalName && <p className="text-xs font-medium text-slate-500">{d.company.legal_name}</p>}
                {companyAddress && (
                  <p className="mt-1.5 flex items-start gap-1.5 text-xs text-slate-500">
                    <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400" />
                    <span>{companyAddress}</span>
                  </p>
                )}
                <div className="mt-2.5 flex flex-wrap items-center gap-2 text-[11px]">
                  {d.company.gstin && (
                    <span className="rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 font-semibold text-slate-700">
                      GSTIN: {d.company.gstin}
                    </span>
                  )}
                  {d.company.pan && (
                    <span className="rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 font-semibold text-slate-700">
                      PAN: {d.company.pan}
                    </span>
                  )}
                  {d.company.official_email && (
                    <span className="inline-flex items-center gap-1 text-slate-500">
                      <Mail className="h-3 w-3 text-slate-400" /> {d.company.official_email}
                    </span>
                  )}
                  {d.company.mobile && (
                    <span className="inline-flex items-center gap-1 text-slate-500">
                      <Phone className="h-3 w-3 text-slate-400" /> {d.company.mobile}
                    </span>
                  )}
                </div>
              </div>
            </div>

            <div className="shrink-0 whitespace-nowrap sm:text-right">
              <span className="inline-block rounded-full bg-blue-50 px-3 py-1 text-[10px] font-bold uppercase tracking-[0.14em] text-[#1E3A8A] ring-1 ring-blue-200/70">
                {d.invoice.type === 'sales' ? 'Tax Invoice' : 'Purchase Bill'}
              </span>
              <p className="mt-2 whitespace-nowrap text-xl font-extrabold tracking-tight text-[#0B1F3A] sm:text-2xl">
                {d.invoice.invoiceNo}
              </p>
              <div className="mt-2 space-y-0.5 text-xs text-slate-500">
                <p className="whitespace-nowrap">
                  Issued: <span className="font-semibold text-slate-800">{formatDate(d.invoice.issueDate)}</span>
                </p>
                {d.invoice.dueDate && (
                  <p className="whitespace-nowrap">
                    Due Date: <span className="font-semibold text-slate-800">{formatDate(d.invoice.dueDate)}</span>
                  </p>
                )}
              </div>
            </div>
          </div>

          {/* Bill To + Payment Status Strip */}
          <div className="my-6 grid gap-5 rounded-xl border border-slate-200/80 bg-slate-50/70 p-5 sm:grid-cols-[1.35fr_1fr]">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-slate-400">
                {d.invoice.type === 'sales' ? 'Billed To' : 'Vendor'}
              </p>
              <p className="mt-1.5 text-base font-bold text-[#0B1F3A]">{d.party.name ?? '—'}</p>
              {d.party.address && <p className="mt-1 text-xs text-slate-600">{d.party.address}</p>}
              {d.party.state && <p className="text-xs text-slate-600">{d.party.state}</p>}
              <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
                {d.party.gstin && (
                  <span className="rounded bg-white px-2 py-0.5 text-[11px] font-semibold text-slate-700 ring-1 ring-slate-200">
                    GSTIN {d.party.gstin}
                  </span>
                )}
                {d.party.email && <span>{d.party.email}</span>}
                {d.party.phone && <span>{d.party.phone}</span>}
              </div>
            </div>

            <div className="flex flex-col justify-between rounded-xl border border-slate-200/80 bg-white p-4 sm:text-right">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-slate-400">
                  {isPaid ? 'Payment Status' : 'Balance Due'}
                </p>
                <p className={`mt-1 text-2xl font-extrabold tabular-nums ${isPaid ? 'text-emerald-700' : 'text-[#0F2557]'}`}>
                  {isPaid ? 'Paid in Full' : formatAmount(balanceDue, currency)}
                </p>
              </div>
              <p className="mt-2 text-[11px] text-slate-500">
                Invoice Total: <span className="font-semibold text-slate-800">{formatAmount(d.invoice.total, currency)}</span>
              </p>
            </div>
          </div>

          {/* Line items table — light cool-grey header so printing saves ink */}
          <div className="overflow-x-auto rounded-xl border border-slate-300/80">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-slate-300 bg-[#EDF2F7] text-left text-[10px] font-bold uppercase tracking-wider text-[#1E3A8A] print:bg-[#F3F4F6] print:text-[#1F2937]">
                  <th className="w-10 px-4 py-3">#</th>
                  <th className="px-3 py-3">Description</th>
                  <th className="px-3 py-3 text-right">Qty</th>
                  <th className="px-3 py-3 text-right">Rate</th>
                  <th className="px-3 py-3 text-right">GST %</th>
                  <th className="px-4 py-3 text-right">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/75">
                {d.lines.map((line, index) => (
                  <tr key={index} className={index % 2 === 1 ? 'bg-[#F8FAFC] print:bg-[#FAFAFA]' : 'bg-white'}>
                    <td className="px-4 py-3.5 font-semibold tabular-nums text-slate-400">
                      {String(index + 1).padStart(2, '0')}
                    </td>
                    <td className="px-3 py-3.5 font-medium text-slate-900">{line.description}</td>
                    <td className="px-3 py-3.5 text-right tabular-nums text-slate-600">{line.quantity}</td>
                    <td className="px-3 py-3.5 text-right tabular-nums text-slate-600">
                      {formatAmount(line.rate, currency)}
                    </td>
                    <td className="px-3 py-3.5 text-right tabular-nums text-slate-600">{line.gst_rate}%</td>
                    <td className="px-4 py-3.5 text-right font-semibold tabular-nums text-slate-900">
                      {formatAmount(line.amount, currency)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Totals & Notes */}
          <div className="mt-6 grid gap-6 sm:grid-cols-[1.2fr_1fr] sm:items-start">
            <div className="space-y-4">
              {d.invoice.notes && (
                <div className="rounded-xl border border-slate-200/80 bg-slate-50/60 p-4">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Notes</p>
                  <p className="mt-1 text-xs leading-relaxed text-slate-600">{d.invoice.notes}</p>
                </div>
              )}
              <div className="pt-4">
                <p className="text-xs font-semibold text-[#0B1F3A]">Thank you for your business.</p>
                <p className="mt-1 text-[11px] text-slate-400">
                  For queries regarding this invoice, contact {d.company.official_email ?? d.company.name}.
                </p>
              </div>
            </div>

            <div className="rounded-xl border border-slate-200/90 bg-slate-50/50 p-4 text-xs">
              <div className="space-y-2">
                <div className="flex justify-between text-slate-600">
                  <span>Subtotal</span>
                  <span className="font-medium tabular-nums text-slate-900">{formatAmount(d.invoice.subtotal, currency)}</span>
                </div>
                {d.invoice.cgst > 0 && (
                  <div className="flex justify-between text-slate-600">
                    <span>CGST</span>
                    <span className="font-medium tabular-nums text-slate-900">{formatAmount(d.invoice.cgst, currency)}</span>
                  </div>
                )}
                {d.invoice.sgst > 0 && (
                  <div className="flex justify-between text-slate-600">
                    <span>SGST</span>
                    <span className="font-medium tabular-nums text-slate-900">{formatAmount(d.invoice.sgst, currency)}</span>
                  </div>
                )}
                {d.invoice.igst > 0 && (
                  <div className="flex justify-between text-slate-600">
                    <span>IGST</span>
                    <span className="font-medium tabular-nums text-slate-900">{formatAmount(d.invoice.igst, currency)}</span>
                  </div>
                )}
              </div>

              <div className="mt-3 flex items-center justify-between rounded-lg border border-[#93C5FD] bg-[#EFF6FF] px-3.5 py-2.5 text-sm font-bold text-[#0F2557] print:border-[#9CA3AF] print:bg-[#F3F4F6] print:text-[#111827]">
                <span>Total</span>
                <span className="tabular-nums">{formatAmount(d.invoice.total, currency)}</span>
              </div>

              <div className="mt-3 space-y-1.5 border-t border-slate-200 pt-2.5">
                <div className="flex justify-between text-slate-600">
                  <span>Amount Paid</span>
                  <span className="font-semibold tabular-nums text-emerald-700">
                    {formatAmount(d.invoice.amountPaid, currency)}
                  </span>
                </div>
                <div className="flex justify-between font-bold text-[#0B1F3A]">
                  <span>Balance Due</span>
                  <span className="tabular-nums">{formatAmount(balanceDue, currency)}</span>
                </div>
              </div>
            </div>
          </div>

          {/* Footer compliance note */}
          <div className="mt-8 flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 pt-4 text-[10px] text-slate-400">
            <span>{d.note}</span>
            <span>Generated by FINORA</span>
          </div>
        </div>
      </div>
    </div>
  );
}

'use client';

import Link from 'next/link';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, Calendar, FileText, Plus, Save, Trash2 } from 'lucide-react';
import { apiFetch, ApiError } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { formatAmount } from '@/lib/format';
import type { Account } from '@/lib/types';
import { Alert, PageHeader, Spinner } from '@/components/ui';
import { SidebarFinanceIcon } from '@/components/FinanceIcons';

interface Party { id: string; name: string; kind: string; state: string | null }
interface Line { description: string; quantity: string; rate: string; gstRate: string; accountId: string }

const GST_RATES = ['0', '5', '12', '18', '28'];
const today = new Date().toISOString().slice(0, 10);

export default function NewInvoicePage() {
  const { token, me } = useAuth();
  const router = useRouter();
  const [type, setType] = useState<'sales' | 'purchase'>('sales');
  const [contactId, setContactId] = useState('');
  const [issueDate, setIssueDate] = useState(today);
  const [dueDate, setDueDate] = useState('');
  const [notes, setNotes] = useState('');
  const [lines, setLines] = useState<Line[]>([{ description: '', quantity: '1', rate: '', gstRate: '18', accountId: '' }]);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const currency = me?.company.currency ?? 'INR';

  const parties = useQuery({
    queryKey: ['parties', token, type],
    queryFn: () => apiFetch<{ data: Party[] }>(`/api/parties?kind=${type === 'sales' ? 'customer' : 'vendor'}`, { token }),
    enabled: !!token,
  });
  const accounts = useQuery({
    queryKey: ['accounts', token],
    queryFn: () => apiFetch<{ data: Account[] }>('/api/accounts', { token }),
    enabled: !!token,
  });

  const party = parties.data?.data.find((p) => p.id === contactId);
  const interState =
    Boolean(me?.company.state && party?.state) &&
    (me?.company.state ?? '').trim().toLowerCase() !== (party?.state ?? '').trim().toLowerCase();

  let subtotal = 0;
  let cgst = 0;
  let sgst = 0;
  let igst = 0;
  for (const line of lines) {
    const amount = Math.round((Number(line.quantity) || 0) * (Number(line.rate) || 0) * 100) / 100;
    const tax = Math.round(amount * ((Number(line.gstRate) || 0) / 100) * 100) / 100;
    subtotal += amount;
    if (interState) igst += tax;
    else {
      const half = Math.round((tax / 2) * 100) / 100;
      cgst += half;
      sgst += tax - half;
    }
  }
  const total = Math.round((subtotal + cgst + sgst + igst) * 100) / 100;

  function updateLine(index: number, patch: Partial<Line>) {
    setLines((current) => current.map((line, i) => (i === index ? { ...line, ...patch } : line)));
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSaving(true);
    try {
      const result = await apiFetch<{ data: { id: string } }>('/api/invoices', {
        method: 'POST',
        token,
        body: {
          type,
          contactId,
          issueDate,
          dueDate: dueDate || null,
          notes,
          lines: lines.map((l) => ({
            description: l.description,
            quantity: Number(l.quantity) || 0,
            rate: Number(l.rate) || 0,
            gstRate: Number(l.gstRate) || 0,
            accountId: l.accountId || null,
          })),
        },
      });
      router.push(`/invoices/${result.data.id}`);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not save this invoice');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-4">
      <Link
        href="/invoices"
        className="inline-flex items-center gap-1.5 text-[12px] font-semibold text-[#0D47E3] transition hover:-translate-x-0.5 hover:text-[#061C42]"
      >
        <ArrowLeft className="h-3.5 w-3.5" /> Back to Invoices
      </Link>

      <PageHeader
        title="New Invoice"
        subtitle="Save as draft first. Posting creates a balanced journal entry automatically."
        icon={<SidebarFinanceIcon name="invoices" active className="h-6 w-6" />}
        actions={
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[#1E3A8A] bg-[#061C42] px-3.5 py-1 text-xs font-bold text-white shadow-xs tabular-nums">
            <span className="h-1.5 w-1.5 rounded-full bg-[#38BDF8]" />
            Total: {formatAmount(total, currency)}
          </span>
        }
      />

      <form onSubmit={save} className="space-y-4">
        {error && <Alert>{error}</Alert>}

        <div className="relative overflow-hidden rounded-2xl border border-[#D4E2F7] bg-white p-5 shadow-[0_6px_22px_-12px_rgba(11,31,58,0.10)]">
          <div className="pointer-events-none absolute inset-x-0 top-0 h-[3px] bg-gradient-to-r from-[#061C42] via-[#0D47E3] to-[#38BDF8]" />
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <label className="label" htmlFor="type">Type</label>
              <select
                id="type"
                className="input !bg-[#F8FAFE] font-semibold text-[#061C42]"
                value={type}
                onChange={(e) => {
                  setType(e.target.value as 'sales' | 'purchase');
                  setContactId('');
                }}
              >
                <option value="sales">Sales invoice</option>
                <option value="purchase">Purchase bill</option>
              </select>
            </div>
            <div>
              <label className="label" htmlFor="party">{type === 'sales' ? 'Customer' : 'Vendor'}</label>
              <select
                id="party"
                className="input !bg-[#F8FAFE] font-semibold text-[#061C42]"
                required
                value={contactId}
                onChange={(e) => setContactId(e.target.value)}
              >
                <option value="">Select a party</option>
                {(parties.data?.data ?? []).map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                    {p.state ? ` · ${p.state}` : ''}
                  </option>
                ))}
              </select>
              {(parties.data?.data.length ?? 0) === 0 && (
                <p className="mt-1 text-[11px] text-red-600">Add a party first on the Parties page.</p>
              )}
            </div>
            <div>
              <label className="label flex items-center gap-1.5" htmlFor="issue">
                <Calendar className="h-3.5 w-3.5 text-[#0D47E3]" /> Issue date
              </label>
              <input
                id="issue"
                type="date"
                className="input !bg-[#F8FAFE]"
                required
                value={issueDate}
                onChange={(e) => setIssueDate(e.target.value)}
              />
            </div>
            <div>
              <label className="label flex items-center gap-1.5" htmlFor="due">
                <Calendar className="h-3.5 w-3.5 text-[#0D47E3]" /> Due date
              </label>
              <input
                id="due"
                type="date"
                className="input !bg-[#F8FAFE]"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
              />
            </div>
          </div>
        </div>

        <div className="overflow-hidden rounded-2xl border border-[#D4E2F7] bg-white shadow-[0_8px_28px_-14px_rgba(11,31,58,0.14)]">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#DCE8FA] bg-[#F4F8FF] px-5 py-3.5">
            <div className="flex items-center gap-2.5">
              <div className="flex h-8 w-8 items-center justify-center rounded-xl border border-[#CFE2FF] bg-white text-[#0D47E3]">
                <FileText className="h-4 w-4" />
              </div>
              <div>
                <p className="text-sm font-bold text-[#061C42]">Line Items</p>
                <p className="text-[11px] font-medium text-[#526583]">GST is computed automatically from each line.</p>
              </div>
            </div>
            <button
              type="button"
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#CFE2FF] bg-white px-3.5 py-2 text-xs font-bold text-[#0D47E3] shadow-2xs transition-all duration-150 hover:-translate-y-0.5 hover:border-[#0D47E3] hover:bg-[#EEF4FF]"
              onClick={() => setLines([...lines, { description: '', quantity: '1', rate: '', gstRate: '18', accountId: '' }])}
            >
              <Plus className="h-3.5 w-3.5" /> Add Line
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[700px] text-sm">
              <thead>
                <tr className="bg-gradient-to-r from-[#061C42] via-[#0B2D70] to-[#0D47E3] text-left text-[11px] font-bold uppercase tracking-wider text-white">
                  <th className="px-4 py-3">Description</th>
                  {type === 'purchase' && <th className="px-4 py-3">Expense account</th>}
                  <th className="w-24 px-4 py-3">Qty</th>
                  <th className="w-32 px-4 py-3">Rate</th>
                  <th className="w-24 px-4 py-3">GST %</th>
                  <th className="w-32 px-4 py-3 text-right">Amount</th>
                  <th className="w-12 px-4 py-3 text-right">Remove</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E4EEFC]">
                {lines.map((line, index) => (
                  <tr key={index} className={index % 2 === 0 ? 'bg-white' : 'bg-[#F7FAFF]'}>
                    <td className="px-4 py-2.5">
                      <input
                        className="input !bg-white !py-2"
                        required
                        placeholder="Item or service"
                        value={line.description}
                        onChange={(e) => updateLine(index, { description: e.target.value })}
                      />
                    </td>
                    {type === 'purchase' && (
                      <td className="px-4 py-2.5">
                        <select
                          className="input !bg-white !py-2"
                          value={line.accountId}
                          onChange={(e) => updateLine(index, { accountId: e.target.value })}
                        >
                          <option value="">Purchases (5000)</option>
                          {(accounts.data?.data ?? [])
                            .filter((a) => a.type === 'expense')
                            .map((a) => (
                              <option key={a.id} value={a.id}>
                                {a.code} · {a.name}
                              </option>
                            ))}
                        </select>
                      </td>
                    )}
                    <td className="px-4 py-2.5">
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        className="input !bg-white !py-2"
                        value={line.quantity}
                        onChange={(e) => updateLine(index, { quantity: e.target.value })}
                      />
                    </td>
                    <td className="px-4 py-2.5">
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        className="input !bg-white !py-2"
                        required
                        value={line.rate}
                        onChange={(e) => updateLine(index, { rate: e.target.value })}
                      />
                    </td>
                    <td className="px-4 py-2.5">
                      <select
                        className="input !bg-white !py-2"
                        value={line.gstRate}
                        onChange={(e) => updateLine(index, { gstRate: e.target.value })}
                      >
                        {GST_RATES.map((r) => (
                          <option key={r} value={r}>
                            {r}%
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="px-4 py-2.5 text-right font-bold tabular-nums text-[#061C42]">
                      {formatAmount((Number(line.quantity) || 0) * (Number(line.rate) || 0), currency)}
                    </td>
                    <td className="px-3 py-2.5 text-right">
                      <button
                        type="button"
                        disabled={lines.length === 1}
                        onClick={() => setLines(lines.filter((_, i) => i !== index))}
                        aria-label="Remove line"
                        className="inline-flex h-8 w-8 items-center justify-center rounded-xl border border-rose-200 bg-rose-50 text-rose-600 transition hover:border-rose-300 hover:bg-rose-100 hover:text-rose-700 disabled:border-slate-200 disabled:bg-slate-100 disabled:text-slate-300"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="grid gap-5 lg:grid-cols-3">
          <div className="rounded-2xl border border-[#D4E2F7] bg-white p-5 shadow-xs lg:col-span-2">
            <label className="label" htmlFor="notes">Notes</label>
            <textarea
              id="notes"
              className="input min-h-24 !bg-[#F8FAFE]"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Payment terms or reference"
            />
          </div>
          <div className="relative overflow-hidden rounded-2xl border border-[#D4E2F7] bg-gradient-to-br from-white to-[#F4F8FF] p-5 text-sm shadow-xs">
            <div className="pointer-events-none absolute inset-x-0 top-0 h-[2.5px] bg-gradient-to-r from-[#061C42] to-[#0D47E3]" />
            <div className="space-y-2.5">
              <div className="flex justify-between">
                <span className="text-[#526583]">Subtotal</span>
                <span className="font-semibold tabular-nums text-[#061C42]">{formatAmount(subtotal, currency)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#526583]">{interState ? 'IGST' : 'CGST'}</span>
                <span className="font-semibold tabular-nums text-[#061C42]">
                  {formatAmount(interState ? igst : cgst, currency)}
                </span>
              </div>
              {!interState && (
                <div className="flex justify-between">
                  <span className="text-[#526583]">SGST</span>
                  <span className="font-semibold tabular-nums text-[#061C42]">{formatAmount(sgst, currency)}</span>
                </div>
              )}
              <div className="flex justify-between border-t border-[#DCE8FA] pt-2.5 text-base font-extrabold text-[#061C42]">
                <span>Total</span>
                <span className="tabular-nums">{formatAmount(total, currency)}</span>
              </div>
            </div>
          </div>
        </div>

        <div className="flex flex-col-reverse gap-2.5 sm:flex-row sm:justify-end">
          <Link href="/invoices" className="btn-ghost !bg-white hover:-translate-y-0.5">
            Cancel
          </Link>
          <button
            type="submit"
            disabled={saving}
            className="inline-flex h-10 items-center justify-center gap-2 rounded-xl border border-[#1D74FF]/50 bg-gradient-to-r from-[#061C42] via-[#0B3480] to-[#0D47E3] px-5 text-[13px] font-bold text-white shadow-[0_10px_22px_-6px_rgba(6,28,66,0.55)] transition-all duration-150 hover:-translate-y-0.5 hover:brightness-110 disabled:opacity-50"
          >
            {saving ? <Spinner /> : <Save className="h-4 w-4" />}
            Save Draft Invoice
          </button>
        </div>
      </form>
    </div>
  );
}

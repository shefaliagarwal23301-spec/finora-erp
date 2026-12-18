'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { Plus, Trash2 } from 'lucide-react';
import { apiFetch, ApiError } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { formatAmount } from '@/lib/format';
import type { Account } from '@/lib/types';
import { Alert, PageHeader, Spinner } from '@/components/ui';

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

  // Preview only. The server recalculates every total with decimal maths.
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
    <div className="space-y-5">
      <PageHeader title="New invoice" subtitle="Save as draft first. Posting creates a balanced journal entry." />

      <form onSubmit={save} className="space-y-5">
        {error && <Alert>{error}</Alert>}

        <div className="card grid gap-4 p-5 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label className="label" htmlFor="type">Type</label>
            <select id="type" className="input" value={type} onChange={(e) => { setType(e.target.value as 'sales' | 'purchase'); setContactId(''); }}>
              <option value="sales">Sales invoice</option>
              <option value="purchase">Purchase bill</option>
            </select>
          </div>
          <div>
            <label className="label" htmlFor="party">{type === 'sales' ? 'Customer' : 'Vendor'}</label>
            <select id="party" className="input" required value={contactId} onChange={(e) => setContactId(e.target.value)}>
              <option value="">Select a party</option>
              {(parties.data?.data ?? []).map((p) => (
                <option key={p.id} value={p.id}>{p.name}{p.state ? ` · ${p.state}` : ''}</option>
              ))}
            </select>
            {(parties.data?.data.length ?? 0) === 0 && (
              <p className="mt-1 text-[11px] text-red-600">Add a party first on the Parties page.</p>
            )}
          </div>
          <div>
            <label className="label" htmlFor="issue">Issue date</label>
            <input id="issue" type="date" className="input" required value={issueDate} onChange={(e) => setIssueDate(e.target.value)} />
          </div>
          <div>
            <label className="label" htmlFor="due">Due date</label>
            <input id="due" type="date" className="input" value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
          </div>
        </div>

        <div className="card overflow-hidden">
          <div className="flex items-center justify-between border-b border-line px-5 py-3.5">
            <p className="text-sm font-semibold text-ink">Line items</p>
            <button type="button" className="btn-ghost !py-1.5 !text-xs" onClick={() => setLines([...lines, { description: '', quantity: '1', rate: '', gstRate: '18', accountId: '' }])}>
              <Plus className="h-3.5 w-3.5" /> Add line
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="table-head">
                  <th className="px-4 py-2.5">Description</th>
                  {type === 'purchase' && <th className="px-4 py-2.5">Expense account</th>}
                  <th className="w-24 px-4 py-2.5">Qty</th>
                  <th className="w-32 px-4 py-2.5">Rate</th>
                  <th className="w-24 px-4 py-2.5">GST %</th>
                  <th className="w-32 px-4 py-2.5 text-right">Amount</th>
                  <th className="w-10 px-4 py-2.5" />
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {lines.map((line, index) => (
                  <tr key={index}>
                    <td className="px-4 py-2"><input className="input !py-2" required placeholder="Item or service" value={line.description} onChange={(e) => updateLine(index, { description: e.target.value })} /></td>
                    {type === 'purchase' && (
                      <td className="px-4 py-2">
                        <select className="input !py-2" value={line.accountId} onChange={(e) => updateLine(index, { accountId: e.target.value })}>
                          <option value="">Purchases (5000)</option>
                          {(accounts.data?.data ?? []).filter((a) => a.type === 'expense').map((a) => (
                            <option key={a.id} value={a.id}>{a.code} · {a.name}</option>
                          ))}
                        </select>
                      </td>
                    )}
                    <td className="px-4 py-2"><input type="number" min="0" step="0.01" className="input !py-2" value={line.quantity} onChange={(e) => updateLine(index, { quantity: e.target.value })} /></td>
                    <td className="px-4 py-2"><input type="number" min="0" step="0.01" className="input !py-2" required value={line.rate} onChange={(e) => updateLine(index, { rate: e.target.value })} /></td>
                    <td className="px-4 py-2">
                      <select className="input !py-2" value={line.gstRate} onChange={(e) => updateLine(index, { gstRate: e.target.value })}>
                        {GST_RATES.map((r) => <option key={r} value={r}>{r}%</option>)}
                      </select>
                    </td>
                    <td className="px-4 py-2 text-right tabular-nums">{formatAmount((Number(line.quantity) || 0) * (Number(line.rate) || 0), currency)}</td>
                    <td className="px-2 py-2">
                      <button type="button" className="text-ink-faint hover:text-red-600" disabled={lines.length === 1} onClick={() => setLines(lines.filter((_, i) => i !== index))} aria-label="Remove line">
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
          <div className="card p-5 lg:col-span-2">
            <label className="label" htmlFor="notes">Notes</label>
            <textarea id="notes" className="input min-h-24" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Payment terms or reference" />
          </div>
          <div className="card space-y-2 p-5 text-sm">
            <div className="flex justify-between"><span className="text-ink-muted">Subtotal</span><span className="tabular-nums">{formatAmount(subtotal, currency)}</span></div>
            <div className="flex justify-between"><span className="text-ink-muted">{interState ? 'IGST' : 'CGST'}</span><span className="tabular-nums">{formatAmount(interState ? igst : cgst, currency)}</span></div>
            {!interState && <div className="flex justify-between"><span className="text-ink-muted">SGST</span><span className="tabular-nums">{formatAmount(sgst, currency)}</span></div>}
            <div className="flex justify-between border-t border-line pt-2 text-base font-bold"><span>Total</span><span className="tabular-nums">{formatAmount(total, currency)}</span></div>
            <p className="text-[11px] text-ink-muted">
              {interState ? 'Interstate supply: IGST applies.' : 'Intrastate supply: CGST and SGST apply.'} The server recalculates these figures with decimal maths when you save.
            </p>
            <button type="submit" className="btn-primary w-full" disabled={saving || !contactId}>{saving ? <Spinner /> : null} Save draft</button>
          </div>
        </div>
      </form>
    </div>
  );
}

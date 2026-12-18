'use client';

import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus } from 'lucide-react';
import { apiFetch, ApiError } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { formatAmount } from '@/lib/format';
import { Alert, EmptyState, ErrorState, PageHeader, Spinner, TableSkeleton } from '@/components/ui';
import { Can } from '@/components/Can';

interface Party {
  id: string;
  name: string;
  kind: 'customer' | 'vendor';
  gstin: string | null;
  pan: string | null;
  email: string | null;
  phone: string | null;
  state: string | null;
  address: string | null;
  isActive: boolean;
  outstanding: number;
}

const EMPTY = { name: '', kind: 'customer', gstin: '', pan: '', email: '', phone: '', state: '', address: '' };

export default function PartiesPage() {
  const { token, me } = useAuth();
  const queryClient = useQueryClient();
  const [kind, setKind] = useState('');
  const [search, setSearch] = useState('');
  const [form, setForm] = useState({ ...EMPTY });
  const [editingId, setEditingId] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const currency = me?.company.currency ?? 'INR';

  const params = new URLSearchParams();
  if (kind) params.set('kind', kind);
  if (search) params.set('search', search);

  const parties = useQuery({
    queryKey: ['parties', token, kind, search],
    queryFn: () => apiFetch<{ data: Party[] }>(`/api/parties?${params.toString()}`, { token }),
    enabled: !!token,
  });

  function openCreate() {
    setForm({ ...EMPTY });
    setEditingId(null);
    setShowForm(true);
    setError(null);
  }

  function openEdit(party: Party) {
    setForm({
      name: party.name,
      kind: party.kind,
      gstin: party.gstin ?? '',
      pan: party.pan ?? '',
      email: party.email ?? '',
      phone: party.phone ?? '',
      state: party.state ?? '',
      address: party.address ?? '',
    });
    setEditingId(party.id);
    setShowForm(true);
    setError(null);
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      if (editingId) {
        await apiFetch(`/api/parties/${editingId}`, { method: 'PATCH', token, body: form });
      } else {
        await apiFetch('/api/parties', { method: 'POST', token, body: form });
      }
      setShowForm(false);
      await queryClient.invalidateQueries({ queryKey: ['parties'] });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not save this party');
    } finally {
      setSaving(false);
    }
  }

  async function toggleActive(party: Party) {
    await apiFetch(`/api/parties/${party.id}`, { method: 'PATCH', token, body: { isActive: !party.isActive } });
    await queryClient.invalidateQueries({ queryKey: ['parties'] });
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="Parties"
        subtitle="Customers and vendors. GSTIN and PAN are optional and checked when entered."
        actions={
          <Can module="invoices" action="create">
            <button className="btn-primary" onClick={openCreate}><Plus className="h-4 w-4" /> Add party</button>
          </Can>
        }
      />

      <div className="card flex flex-wrap gap-3 p-4">
        <div>
          <label className="label" htmlFor="kind">Type</label>
          <select id="kind" className="input !w-40" value={kind} onChange={(e) => setKind(e.target.value)}>
            <option value="">All</option>
            <option value="customer">Customers</option>
            <option value="vendor">Vendors</option>
          </select>
        </div>
        <div className="min-w-[200px] flex-1">
          <label className="label" htmlFor="search">Search</label>
          <input id="search" className="input" placeholder="Name, email or GSTIN" value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
      </div>

      {showForm && (
        <form onSubmit={save} className="card space-y-4 p-5">
          <div className="flex items-center justify-between">
            <p className="text-sm font-semibold text-ink">{editingId ? 'Edit party' : 'New party'}</p>
            <button type="button" className="text-xs text-ink-muted hover:underline" onClick={() => setShowForm(false)}>Cancel</button>
          </div>
          {error && <Alert>{error}</Alert>}
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="sm:col-span-2">
              <label className="label">Name</label>
              <input className="input" required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
            </div>
            <div>
              <label className="label">Type</label>
              <select className="input" value={form.kind} onChange={(e) => setForm({ ...form, kind: e.target.value })}>
                <option value="customer">Customer</option>
                <option value="vendor">Vendor</option>
              </select>
            </div>
            <div><label className="label">GSTIN (optional)</label><input className="input" value={form.gstin} onChange={(e) => setForm({ ...form, gstin: e.target.value.toUpperCase() })} /></div>
            <div><label className="label">PAN (optional)</label><input className="input" value={form.pan} onChange={(e) => setForm({ ...form, pan: e.target.value.toUpperCase() })} /></div>
            <div><label className="label">State</label><input className="input" value={form.state} onChange={(e) => setForm({ ...form, state: e.target.value })} /></div>
            <div><label className="label">Email</label><input type="email" className="input" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></div>
            <div><label className="label">Phone</label><input className="input" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} /></div>
            <div className="sm:col-span-3"><label className="label">Address</label><input className="input" value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} /></div>
          </div>
          <button type="submit" className="btn-primary" disabled={saving}>{saving ? <Spinner /> : null} Save party</button>
        </form>
      )}

      {parties.isLoading ? (
        <div className="card overflow-hidden"><TableSkeleton cols={5} /></div>
      ) : parties.isError ? (
        <div className="card"><ErrorState message={parties.error instanceof Error ? parties.error.message : undefined} onRetry={() => parties.refetch()} /></div>
      ) : (parties.data?.data.length ?? 0) === 0 ? (
        <div className="card"><EmptyState title="No parties yet" hint="Add your first customer or vendor." /></div>
      ) : (
        <div className="card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="table-head">
                  <th className="px-5 py-2.5">Name</th>
                  <th className="px-5 py-2.5">Type</th>
                  <th className="px-5 py-2.5">GSTIN</th>
                  <th className="px-5 py-2.5">Contact</th>
                  <th className="px-5 py-2.5 text-right">Outstanding</th>
                  <th className="px-5 py-2.5">Status</th>
                  <th className="px-5 py-2.5" />
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {parties.data?.data.map((party) => (
                  <tr key={party.id} className="hover:bg-slate-50/60">
                    <td className="px-5 py-3 font-medium text-ink">{party.name}</td>
                    <td className="px-5 py-3 text-[12px] capitalize text-ink-muted">{party.kind}</td>
                    <td className="px-5 py-3 text-[12px] tabular-nums text-ink-muted">{party.gstin ?? '—'}</td>
                    <td className="px-5 py-3 text-[12px] text-ink-muted">{party.email ?? party.phone ?? '—'}</td>
                    <td className="px-5 py-3 text-right text-[12px] font-semibold tabular-nums">{formatAmount(party.outstanding, currency)}</td>
                    <td className="px-5 py-3 text-[12px]">{party.isActive ? <span className="text-emerald-700">Active</span> : <span className="text-ink-faint">Inactive</span>}</td>
                    <td className="px-5 py-3 text-right">
                      <Can module="invoices" action="edit">
                        <button className="text-[12px] font-semibold text-brand hover:underline" onClick={() => openEdit(party)}>Edit</button>
                        <button className="ml-3 text-[12px] text-ink-muted hover:underline" onClick={() => toggleActive(party)}>
                          {party.isActive ? 'Deactivate' : 'Activate'}
                        </button>
                      </Can>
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

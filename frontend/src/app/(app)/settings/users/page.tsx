'use client';

import { useEffect, useState } from 'react';
import { UserPlus } from 'lucide-react';
import { apiFetch, ApiError } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import type { CompanyMember, Role } from '@/lib/types';
import { NoAccess } from '@/components/NoAccess';
import { Alert, EmptyState, Spinner } from '@/components/ui';

const ROLES: { value: Role; label: string }[] = [
  { value: 'company_admin', label: 'Company Admin' },
  { value: 'finance_manager', label: 'Finance Manager' },
  { value: 'accountant', label: 'Accountant' },
  { value: 'employee', label: 'Employee' },
  { value: 'auditor', label: 'Auditor' },
];

export default function UsersPage() {
  const { token, canDo, me } = useAuth();
  const [members, setMembers] = useState<CompanyMember[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [invite, setInvite] = useState({ email: '', fullName: '', role: 'employee' as Role });

  const canView = canDo('users', 'view');
  const canManage = canDo('users', 'manage');

  async function load() {
    const res = await apiFetch<{ data: CompanyMember[] }>('/api/users', { token });
    setMembers(res.data);
  }

  useEffect(() => {
    if (!canView) {
      setLoading(false);
      return;
    }
    load()
      .catch((e) => setError(e instanceof ApiError ? e.message : 'Could not load users'))
      .finally(() => setLoading(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token, canView]);

  if (!canView) return <NoAccess message="Only company admins can see Users & Roles." />;

  async function sendInvite(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      await apiFetch('/api/users/invite', { method: 'POST', token, body: invite });
      setInvite({ email: '', fullName: '', role: 'employee' });
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not send the invite');
    } finally {
      setBusy(false);
    }
  }

  async function changeRole(id: string, role: Role) {
    setError(null);
    try {
      await apiFetch(`/api/users/${id}/role`, { method: 'PATCH', token, body: { role } });
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not change the role');
    }
  }

  async function toggleStatus(member: CompanyMember) {
    setError(null);
    const status = member.status === 'active' ? 'suspended' : 'active';
    try {
      await apiFetch(`/api/users/${member.id}/status`, { method: 'PATCH', token, body: { status } });
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not change the status');
    }
  }

  return (
    <div className="space-y-4">
      <div className="card overflow-hidden">
        {loading ? (
          <div className="flex items-center gap-3 p-6 text-sm text-ink-muted">
            <Spinner /> Loading team…
          </div>
        ) : members.length === 0 ? (
          <EmptyState title="No team members yet" hint="Invite your first teammate below." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-sm">
              <thead className="table-head">
                <tr>
                  <th className="px-5 py-3">Name</th>
                  <th className="px-5 py-3">Email</th>
                  <th className="px-5 py-3">Role</th>
                  <th className="px-5 py-3">Status</th>
                  <th className="px-5 py-3" />
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {members.map((m) => {
                  const isSelf = m.user_id === me?.user.id;
                  return (
                    <tr key={m.id}>
                      <td className="px-5 py-3 font-medium text-ink">
                        {m.full_name}
                        {isSelf && <span className="ml-1.5 text-[11px] text-ink-faint">(you)</span>}
                      </td>
                      <td className="px-5 py-3 text-ink-muted">{m.email}</td>
                      <td className="px-5 py-3">
                        <select
                          className="input py-1.5"
                          value={m.role}
                          disabled={!canManage}
                          onChange={(e) => changeRole(m.id, e.target.value as Role)}
                        >
                          {ROLES.map((r) => (
                            <option key={r.value} value={r.value}>
                              {r.label}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="px-5 py-3">
                        <span
                          className={`rounded-full border px-2 py-0.5 text-[11px] font-semibold capitalize ${
                            m.status === 'active'
                              ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                              : m.status === 'invited'
                                ? 'border-amber-200 bg-amber-50 text-amber-700'
                                : 'border-red-200 bg-red-50 text-red-700'
                          }`}
                        >
                          {m.status}
                        </span>
                      </td>
                      <td className="px-5 py-3 text-right">
                        {canManage && !isSelf && (
                          <button
                            className="text-[12px] font-semibold text-brand hover:underline"
                            onClick={() => toggleStatus(m)}
                          >
                            {m.status === 'active' ? 'Deactivate' : 'Activate'}
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {canManage && (
        <form onSubmit={sendInvite} className="card grid gap-3 p-5 sm:grid-cols-[1fr_1fr_160px_auto]">
          <div>
            <label className="label">Email</label>
            <input
              className="input"
              type="email"
              placeholder="teammate@company.in"
              value={invite.email}
              onChange={(e) => setInvite({ ...invite, email: e.target.value })}
              required
            />
          </div>
          <div>
            <label className="label">Full name</label>
            <input
              className="input"
              placeholder="Optional"
              value={invite.fullName}
              onChange={(e) => setInvite({ ...invite, fullName: e.target.value })}
            />
          </div>
          <div>
            <label className="label">Role</label>
            <select className="input" value={invite.role} onChange={(e) => setInvite({ ...invite, role: e.target.value as Role })}>
              {ROLES.map((r) => (
                <option key={r.value} value={r.value}>
                  {r.label}
                </option>
              ))}
            </select>
          </div>
          <div className="flex items-end">
            <button className="btn-primary w-full" type="submit" disabled={busy}>
              {busy ? <Spinner /> : <UserPlus className="h-4 w-4" />} Invite
            </button>
          </div>
        </form>
      )}

      {error && <Alert>{error}</Alert>}
      <p className="text-[12px] text-ink-faint">
        Password hashes live only in Supabase Auth. Invites are sent by email; the last active admin cannot be removed.
      </p>
    </div>
  );
}


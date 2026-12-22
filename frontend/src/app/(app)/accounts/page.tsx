'use client';

import { useQuery } from '@tanstack/react-query';
import { apiFetch } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { formatMoney } from '@/lib/format';
import type { Account } from '@/lib/types';
import { DemoBadge, EmptyState, ErrorState, PageHeader, TableSkeleton } from '@/components/ui';
import { SidebarFinanceIcon } from '@/components/FinanceIcons';

const TYPE_LABEL: Record<string, string> = {
  asset: 'Assets',
  liability: 'Liabilities',
  equity: 'Equity',
  income: 'Income',
  expense: 'Expenses',
};

const TYPE_ORDER = ['asset', 'liability', 'equity', 'income', 'expense'];

export default function AccountsPage() {
  const { token, me } = useAuth();
  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ['accounts', token],
    queryFn: () => apiFetch<{ data: (Account & { balance: number })[] }>('/api/accounts', { token }),
    enabled: !!token,
  });

  const accounts = data?.data ?? [];
  const currency = me?.company.currency ?? 'INR';

  return (
    <div className="space-y-5">
      <PageHeader
        title="Chart of Accounts"
        subtitle="Every account is company-scoped. Balances are posted ledger movement, debit minus credit."
        icon={<SidebarFinanceIcon name="accounts" active className="h-6 w-6" />}
        actions={me?.company.isDemo ? <DemoBadge /> : undefined}
      />

      {isLoading ? (
        <div className="card overflow-hidden">
          <TableSkeleton cols={4} />
        </div>
      ) : isError ? (
        <div className="card">
          <ErrorState message={error instanceof Error ? error.message : undefined} onRetry={() => refetch()} />
        </div>
      ) : accounts.length === 0 ? (
        <div className="card">
          <EmptyState title="No accounts yet" hint="Your chart of accounts will appear here." />
        </div>
      ) : (
        <div className="space-y-5">
          {TYPE_ORDER.map((type) => {
            const group = accounts.filter((a) => a.type === type);
            if (group.length === 0) return null;
            return (
              <div key={type} className="card overflow-hidden">
                <div className="flex items-center justify-between border-b border-line px-5 py-3.5">
                  <div>
                    <p className="text-sm font-semibold text-ink">{TYPE_LABEL[type]}</p>
                    <p className="text-[11px] text-ink-muted">{group.length} accounts</p>
                  </div>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="table-head">
                        <th className="px-5 py-2.5 font-semibold">Code</th>
                        <th className="px-5 py-2.5 font-semibold">Account</th>
                        <th className="px-5 py-2.5 font-semibold">Group</th>
                        <th className="px-5 py-2.5 text-right font-semibold">Balance</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-line">
                      {group.map((account) => (
                        <tr key={account.id} className="hover:bg-slate-50/60">
                          <td className="px-5 py-3 text-[12px] font-medium tabular-nums text-ink-faint">{account.code}</td>
                          <td className="px-5 py-3 font-medium text-ink">{account.name}</td>
                          <td className="px-5 py-3 text-[12px] capitalize text-ink-muted">{account.subtype ?? '—'}</td>
                          <td className="px-5 py-3 text-right text-[12px] font-semibold tabular-nums text-ink">
                            {formatMoney(account.balance, currency)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

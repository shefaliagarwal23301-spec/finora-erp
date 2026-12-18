import type pg from 'pg';

/** Default chart of accounts created for every new company. */
export const DEFAULT_ACCOUNTS: { code: string; name: string; type: string; subtype: string }[] = [
  { code: '1000', name: 'Cash & Bank', type: 'asset', subtype: 'cash' },
  { code: '1100', name: 'Accounts Receivable', type: 'asset', subtype: 'current' },
  { code: '1200', name: 'Office Equipment', type: 'asset', subtype: 'fixed' },
  { code: '2000', name: 'Accounts Payable', type: 'liability', subtype: 'current' },
  { code: '2100', name: 'GST Payable (calculation support)', type: 'liability', subtype: 'current' },
  { code: '3000', name: 'Owner Equity', type: 'equity', subtype: 'other' },
  { code: '4000', name: 'Consulting Revenue', type: 'income', subtype: 'other' },
  { code: '4100', name: 'Implementation Revenue', type: 'income', subtype: 'other' },
  { code: '4200', name: 'Support Retainers', type: 'income', subtype: 'other' },
  { code: '5000', name: 'Direct Delivery Costs', type: 'expense', subtype: 'direct' },
  { code: '6000', name: 'Salaries & Wages', type: 'expense', subtype: 'operating' },
  { code: '6100', name: 'Rent & Utilities', type: 'expense', subtype: 'operating' },
  { code: '6200', name: 'Software & Subscriptions', type: 'expense', subtype: 'operating' },
  { code: '6300', name: 'Marketing', type: 'expense', subtype: 'operating' },
];

export function fyFor(startMonth: number, ref = new Date()): { startYear: number; startDate: string; endDate: string; label: string } {
  const month = ref.getMonth() + 1; // 1-12
  const startYear = month >= startMonth ? ref.getFullYear() : ref.getFullYear() - 1;
  const start = new Date(startYear, startMonth - 1, 1);
  const end = new Date(startYear + 1, startMonth - 1, 0); // day before next start
  const label = `FY ${startYear}-${String((startYear + 1) % 100).padStart(2, '0')}`;
  return { startYear, startDate: toDate(start), endDate: toDate(end), label };
}

function toDate(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** Insert the default chart of accounts for a company. */
export async function createDefaultAccounts(client: pg.PoolClient, companyId: string): Promise<void> {
  for (const account of DEFAULT_ACCOUNTS) {
    await client.query(
      `insert into accounts (company_id, code, name, type, subtype, is_demo)
       values ($1,$2,$3,$4,$5,false)
       on conflict (company_id, code) do nothing`,
      [companyId, account.code, account.name, account.type, account.subtype],
    );
  }
}

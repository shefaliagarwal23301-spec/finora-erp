export type Role = 'company_admin' | 'finance_manager' | 'accountant' | 'employee' | 'auditor';

export interface Me {
  user: { id: string; email: string; fullName: string; mobile?: string | null; avatarUrl?: string | null };
  company: {
    id: string;
    name: string;
    legalName: string | null;
    businessType: string | null;
    pan: string | null;
    gstin: string | null;
    officialEmail: string | null;
    mobile: string | null;
    addressLine1: string | null;
    city: string | null;
    state: string | null;
    pincode: string | null;
    currency: string;
    baseCurrency: string;
    dateFormat: string;
    fyStartMonth: number;
    logoUrl?: string | null;
    isDemo: boolean;
    onboardingStatus: 'pending' | 'in_progress' | 'completed';
  };
  role: Role;
  permissions: string[];
  financialYear: { id: string; label: string; startDate: string; endDate: string } | null;
}

export interface CompanyMember {
  id: string;
  user_id: string;
  email: string;
  full_name: string;
  role: Role;
  status: 'invited' | 'active' | 'suspended';
  onboarding: string;
  created_at: string;
}

export interface FinancialYear {
  id: string;
  label: string;
  start_date: string;
  end_date: string;
  is_current: boolean;
}

export interface Company {
  id: string;
  name: string;
  legal_name: string | null;
  business_type: string | null;
  pan: string | null;
  gstin: string | null;
  official_email: string | null;
  mobile: string | null;
  address_line1: string | null;
  city: string | null;
  state: string | null;
  pincode: string | null;
  currency: string;
  base_currency: string;
  date_format: string;
  fy_start_month: number;
  logo_url?: string | null;
  is_demo: boolean;
  onboarding_status: string;
}

export interface Account {
  id: string;
  code: string;
  name: string;
  type: 'asset' | 'liability' | 'equity' | 'income' | 'expense';
  subtype: string | null;
}

export interface JournalEntrySummary {
  id: string;
  entryNo: string;
  date: string;
  memo: string;
  status: 'draft' | 'posted' | 'reversed';
  isDemo: boolean;
  amount: number;
}

export interface JournalLine {
  id: string;
  accountId: string;
  accountCode: string;
  accountName: string;
  debit: number;
  credit: number;
  description: string;
}

export interface JournalEntryDetail {
  id: string;
  entry_no: string;
  entry_date: string;
  memo: string;
  status: 'draft' | 'posted' | 'reversed';
  is_demo: boolean;
  reversal_of: string | null;
  reversal_entry_id?: string | null;
  reversal_entry_no?: string | null;
  reverses_entry_no?: string | null;
  reversal_reason?: string | null;
  created_at: string;
  posted_at: string | null;
  lines: JournalLine[];
}

export interface DashboardData {
  company: { name: string; currency: string; isDemo: boolean };
  fyLabel: string;
  asOf: string;
  kpis: {
    revenue: { value: number; changePct: number | null };
    grossProfit: { value: number; marginPct: number };
    operatingExpenses: { value: number; changePct: number | null; monthValue: number };
    cash: { value: number };
  };
  series: { month: string; label: string; revenue: number; expenses: number }[];
  revenueMix: { name: string; value: number; pct: number }[];
  revenueMixTotal: number;
  recentEntries: JournalEntrySummary[];
}

export interface AuditLog {
  id: number;
  action: string;
  entity: string;
  entity_id: string;
  user_email: string | null;
  meta: Record<string, unknown>;
  created_at: string;
}

'use client';

import Link from 'next/link';
import {
  BookOpen,
  FileSpreadsheet,
  KeyRound,
  LifeBuoy,
  Receipt,
  Settings,
  ShieldCheck,
} from 'lucide-react';
import { PageHeader } from '@/components/ui';
import { SidebarFinanceIcon } from '@/components/FinanceIcons';

const GUIDES = [
  {
    title: 'Posting Journal Entries',
    description: 'Record balanced double-entry transactions, edit drafts, or reverse/delete duplicate postings cleanly.',
    href: '/journal/new',
    cta: 'Create Journal Entry',
    icon: BookOpen,
    tile: 'from-[#0D47E3] to-[#2785FF]',
  },
  {
    title: 'Creating GST Tax Invoices',
    description: 'Generate branded tax invoices with your company logo, CGST/SGST/IGST breakdown, and PDF export.',
    href: '/invoices',
    cta: 'Go to Invoices',
    icon: Receipt,
    tile: 'from-[#0EA5E9] to-[#38BDF8]',
  },
  {
    title: 'Financial Reports & Ledger',
    description: 'Inspect Trial Balance, P&L, Balance Sheet, Cash Flow, and General Ledger across your financial year.',
    href: '/reports',
    cta: 'Open Reports Hub',
    icon: FileSpreadsheet,
    tile: 'from-[#10B981] to-[#34D399]',
  },
  {
    title: 'Company, Logo & Profile Settings',
    description: 'Upload your company logo for invoices and set your personal profile picture in the top-right bar.',
    href: '/settings/profile',
    cta: 'Manage Profile',
    icon: Settings,
    tile: 'from-[#F59E0B] to-[#FBBF24]',
  },
];

export default function HelpSupportPage() {
  return (
    <div className="space-y-6">
      <PageHeader
        title="Help & Support"
        subtitle="Quick workflows, keyboard shortcuts, and workspace guidance for FINORA Financial Management ERP."
        icon={<SidebarFinanceIcon name="help" active className="h-6 w-6" />}
      />

      <div className="grid gap-4 sm:grid-cols-2">
        {GUIDES.map((g) => {
          const Icon = g.icon;
          return (
            <div
              key={g.title}
              className="flex flex-col justify-between rounded-2xl border border-[#DCE8FA] bg-white p-5 shadow-sm transition hover:border-[#BFD7FA] hover:shadow-md"
            >
              <div>
                <div className={`inline-flex h-11 w-11 items-center justify-center rounded-xl bg-gradient-to-br ${g.tile} text-white shadow-sm`}>
                  <Icon className="h-5 w-5" />
                </div>
                <h2 className="mt-3.5 text-[15px] font-bold text-[#0B1E47]">{g.title}</h2>
                <p className="mt-1 text-[13px] leading-relaxed text-[#64748B]">{g.description}</p>
              </div>
              <div className="mt-4">
                <Link
                  href={g.href}
                  className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-[#0D47E3] hover:underline"
                >
                  {g.cta} →
                </Link>
              </div>
            </div>
          );
        })}
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <div className="rounded-2xl border border-[#DCE8FA] bg-white p-5 shadow-sm">
          <div className="flex items-center gap-2.5 text-[#0B1E47]">
            <KeyRound className="h-4 w-4 text-[#0D47E3]" />
            <h3 className="text-[14px] font-bold">Keyboard Shortcuts</h3>
          </div>
          <ul className="mt-3 space-y-2 text-[12.5px] text-[#475569]">
            <li className="flex items-center justify-between">
              <span>Quick Command Search</span>
              <kbd className="rounded bg-[#F1F5F9] px-2 py-0.5 font-mono text-[11px] font-semibold text-[#0B1E47]">Ctrl + K</kbd>
            </li>
            <li className="flex items-center justify-between">
              <span>Close Modals / Search</span>
              <kbd className="rounded bg-[#F1F5F9] px-2 py-0.5 font-mono text-[11px] font-semibold text-[#0B1E47]">Esc</kbd>
            </li>
          </ul>
        </div>

        <div className="rounded-2xl border border-[#DCE8FA] bg-white p-5 shadow-sm">
          <div className="flex items-center gap-2.5 text-[#0B1E47]">
            <ShieldCheck className="h-4 w-4 text-emerald-600" />
            <h3 className="text-[14px] font-bold">Double-Entry Safety</h3>
          </div>
          <p className="mt-2.5 text-[12.5px] leading-relaxed text-[#64748B]">
            Every posted journal requires equal Debit and Credit totals. Duplicate entries can be opened from Journal Entries and deleted cleanly.
          </p>
        </div>

        <div className="rounded-2xl border border-[#DCE8FA] bg-white p-5 shadow-sm">
          <div className="flex items-center gap-2.5 text-[#0B1E47]">
            <LifeBuoy className="h-4 w-4 text-[#0EA5E9]" />
            <h3 className="text-[14px] font-bold">Need Assistance?</h3>
          </div>
          <p className="mt-2.5 text-[12.5px] leading-relaxed text-[#64748B]">
            Contact your Company Admin or review recent workspace changes in the{' '}
            <Link href="/audit" className="font-semibold text-[#0D47E3] hover:underline">
              Audit Trail
            </Link>
            .
          </p>
        </div>
      </div>
    </div>
  );
}

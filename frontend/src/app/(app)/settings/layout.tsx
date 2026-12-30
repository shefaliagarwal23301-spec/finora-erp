'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useAuth } from '@/lib/auth';
import { PageHeader } from '@/components/ui';
import { SidebarFinanceIcon } from '@/components/FinanceIcons';

const TABS = [
  { href: '/settings/company', label: 'Company Profile', show: (m: string[]) => m.includes('settings:view') },
  { href: '/settings/financial-year', label: 'Financial Year', show: (m: string[]) => m.includes('settings:view') },
  { href: '/settings/users', label: 'Users & Roles', show: (m: string[]) => m.includes('users:view') },
  { href: '/settings/sound', label: 'Sound & Alerts', show: () => true },
  { href: '/settings/profile', label: 'My Profile', show: () => true },
];

export default function SettingsLayout({ children }: { children: React.ReactNode }) {
  const { me } = useAuth();
  const pathname = usePathname();
  const permissions = me?.permissions ?? [];
  const tabs = TABS.filter((t) => t.show(permissions));

  return (
    <div className="space-y-5">
      <PageHeader
        title="Settings"
        subtitle="Company profile, financial year, team and your account."
        icon={<SidebarFinanceIcon name="settings" active className="h-6 w-6" />}
      />
      <div className="flex flex-wrap gap-1.5 border-b border-line pb-2">
        {tabs.map((tab) => {
          const active = pathname === tab.href;
          return (
            <Link
              key={tab.href}
              href={tab.href}
              className={`rounded-lg px-3 py-1.5 text-[13px] font-semibold transition ${
                active ? 'bg-brand-soft text-brand' : 'text-ink-muted hover:bg-slate-100'
              }`}
            >
              {tab.label}
            </Link>
          );
        })}
      </div>
      {children}
    </div>
  );
}

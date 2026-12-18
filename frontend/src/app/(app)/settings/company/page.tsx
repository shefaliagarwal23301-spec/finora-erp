'use client';

import { useEffect, useState } from 'react';
import { ImagePlus, Save, Trash2 } from 'lucide-react';
import { apiFetch, ApiError } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import type { Company } from '@/lib/types';
import { CompanyLogo } from '@/components/CompanyLogo';
import { NoAccess } from '@/components/NoAccess';
import { Alert, Spinner } from '@/components/ui';

const BUSINESS_TYPES = [
  { value: 'sole_proprietorship', label: 'Sole Proprietorship' },
  { value: 'partnership', label: 'Partnership' },
  { value: 'llp', label: 'LLP' },
  { value: 'private_limited', label: 'Private Limited' },
  { value: 'public_limited', label: 'Public Limited' },
  { value: 'other', label: 'Other' },
];

export default function CompanyProfilePage() {
  const { token, canDo, refreshMe } = useAuth();
  const [company, setCompany] = useState<Company | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  const canView = canDo('settings', 'view');
  const canEdit = canDo('settings', 'manage');

  useEffect(() => {
    if (!canView) {
      setLoading(false);
      return;
    }
    apiFetch<{ data: Company }>('/api/company', { token })
      .then((res) => setCompany(res.data))
      .catch((e) => setError(e instanceof ApiError ? e.message : 'Could not load the company'))
      .finally(() => setLoading(false));
  }, [token, canView]);

  if (!canView) return <NoAccess />;

  function update<K extends keyof Company>(key: K, value: Company[K]) {
    setCompany((prev) => (prev ? { ...prev, [key]: value } : prev));
  }

  async function save() {
    if (!company) return;
    setSaving(true);
    setError(null);
    setSaved(false);
    try {
      await apiFetch('/api/company', {
        method: 'PATCH',
        token,
        body: {
          name: company.name,
          legalName: company.legal_name,
          businessType: company.business_type,
          pan: company.pan,
          gstin: company.gstin ?? '',
          officialEmail: company.official_email,
          mobile: company.mobile,
          addressLine1: company.address_line1,
          city: company.city,
          state: company.state,
          pincode: company.pincode,
          baseCurrency: company.base_currency,
          dateFormat: company.date_format,
          logoUrl: company.logo_url ?? null,
        },
      });
      await refreshMe();
      setSaved(true);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Could not save the changes');
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return (
      <div className="card flex items-center gap-3 p-8 text-sm text-ink-muted">
        <Spinner /> Loading company profile…
      </div>
    );
  }

  if (!company) {
    return <Alert>{error ?? 'Company not found.'}</Alert>;
  }

  const readOnly = !canEdit;

  function onLogoFile(file: File) {
    if (file.size > 350 * 1024) {
      setError('Logo file must be under 350 KB (PNG, JPG, SVG or WebP).');
      return;
    }
    setError(null);
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') update('logo_url', reader.result);
    };
    reader.readAsDataURL(file);
  }

  return (
    <div className="card p-6">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-200/80 bg-slate-50/60 p-4">
        <div className="flex items-center gap-3.5">
          <CompanyLogo name={company.name} logoUrl={company.logo_url} size="lg" />
          <div>
            <p className="text-sm font-bold text-[#0B1F3A]">Company logo</p>
            <p className="text-xs text-slate-500">Shown on your tax invoices, print sheets, and workspace sidebar.</p>
          </div>
        </div>
        {canEdit && (
          <div className="flex items-center gap-2">
            <label className="btn-ghost !py-2 !text-xs cursor-pointer">
              <ImagePlus className="h-3.5 w-3.5" /> {company.logo_url ? 'Change logo' : 'Upload logo'}
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp,image/svg+xml"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) onLogoFile(f);
                }}
              />
            </label>
            {company.logo_url && (
              <button
                type="button"
                onClick={() => update('logo_url', null)}
                className="btn-ghost !py-2 !text-xs text-red-600"
              >
                <Trash2 className="h-3.5 w-3.5" /> Remove
              </button>
            )}
          </div>
        )}
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label className="label">Legal name</label>
          <input className="input" value={company.legal_name ?? ''} onChange={(e) => update('legal_name', e.target.value)} readOnly={readOnly} />
        </div>
        <div>
          <label className="label">Display name</label>
          <input className="input" value={company.name} onChange={(e) => update('name', e.target.value)} readOnly={readOnly} />
        </div>
        <div>
          <label className="label">Business type</label>
          <select className="input" value={company.business_type ?? 'other'} onChange={(e) => update('business_type', e.target.value)} disabled={readOnly}>
            {BUSINESS_TYPES.map((b) => (
              <option key={b.value} value={b.value}>
                {b.label}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="label">PAN</label>
          <input className="input uppercase" value={company.pan ?? ''} onChange={(e) => update('pan', e.target.value)} readOnly={readOnly} />
        </div>
        <div>
          <label className="label">GSTIN (optional)</label>
          <input className="input uppercase" value={company.gstin ?? ''} onChange={(e) => update('gstin', e.target.value)} readOnly={readOnly} />
        </div>
        <div>
          <label className="label">Official email</label>
          <input className="input" value={company.official_email ?? ''} onChange={(e) => update('official_email', e.target.value)} readOnly={readOnly} />
        </div>
        <div>
          <label className="label">Mobile</label>
          <input className="input" value={company.mobile ?? ''} onChange={(e) => update('mobile', e.target.value)} readOnly={readOnly} />
        </div>
        <div>
          <label className="label">Base currency</label>
          <select className="input" value={company.base_currency} onChange={(e) => update('base_currency', e.target.value)} disabled={readOnly}>
            <option value="INR">INR</option>
            <option value="USD">USD</option>
            <option value="EUR">EUR</option>
            <option value="GBP">GBP</option>
          </select>
        </div>
        <div className="sm:col-span-2">
          <label className="label">Registered address</label>
          <input className="input" value={company.address_line1 ?? ''} onChange={(e) => update('address_line1', e.target.value)} readOnly={readOnly} />
        </div>
        <div>
          <label className="label">City</label>
          <input className="input" value={company.city ?? ''} onChange={(e) => update('city', e.target.value)} readOnly={readOnly} />
        </div>
        <div>
          <label className="label">State</label>
          <input className="input" value={company.state ?? ''} onChange={(e) => update('state', e.target.value)} readOnly={readOnly} />
        </div>
        <div>
          <label className="label">Pincode</label>
          <input className="input" value={company.pincode ?? ''} onChange={(e) => update('pincode', e.target.value)} readOnly={readOnly} />
        </div>
        <div>
          <label className="label">Date format</label>
          <select className="input" value={company.date_format} onChange={(e) => update('date_format', e.target.value)} disabled={readOnly}>
            <option value="DD/MM/YYYY">DD/MM/YYYY</option>
            <option value="MM/DD/YYYY">MM/DD/YYYY</option>
            <option value="YYYY-MM-DD">YYYY-MM-DD</option>
          </select>
        </div>
      </div>

      {error && <div className="mt-4"><Alert>{error}</Alert></div>}
      {saved && <p className="mt-4 text-sm font-medium text-emerald-600">Company saved.</p>}

      {canEdit && (
        <div className="mt-5 flex justify-end">
          <button className="btn-primary" onClick={save} disabled={saving}>
            {saving ? <Spinner /> : <Save className="h-4 w-4" />} Save changes
          </button>
        </div>
      )}
    </div>
  );
}

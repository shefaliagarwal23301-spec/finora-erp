'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import {
  Briefcase,
  Building2,
  Calendar,
  Factory,
  Hash,
  LockKeyhole,
  Mail,
  MapPin,
  Phone,
  User,
  UserPlus,
} from 'lucide-react';
import { useAuth } from '@/lib/auth';
import { ApiError } from '@/lib/api';
import { AuthBackdrop, AuthIllustration } from '@/components/AuthIllustration';
import { FinoraLogo } from '@/components/FinoraLogo';
import { CashBankVaultIcon, SidebarFinanceIcon } from '@/components/FinanceIcons';
import { Alert, PasswordInput, Spinner } from '@/components/ui';

const PAN = /^[A-Z]{5}[0-9]{4}[A-Z]$/;
const GSTIN = /^[0-9]{2}[A-Z0-9]{13}$/;
const MOBILE = /^[6-9][0-9]{9}$/;
const PINCODE = /^[0-9]{6}$/;

const BUSINESS_TYPES = [
  { value: 'sole_proprietorship', label: 'Sole Proprietorship' },
  { value: 'partnership', label: 'Partnership' },
  { value: 'llp', label: 'LLP' },
  { value: 'private_limited', label: 'Private Limited' },
  { value: 'public_limited', label: 'Public Limited' },
  { value: 'other', label: 'Other' },
] as const;

const FINANCIAL_YEARS = [
  { value: '4', label: 'April – March (Standard Indian FY)' },
  { value: '1', label: 'January – December (Calendar Year)' },
] as const;

const schema = z
  .object({
    companyName: z.string().trim().min(2, 'Enter the legal company name'),
    adminFullName: z.string().trim().min(2, 'Enter owner / contact person name'),
    officialEmail: z.string().trim().email('Enter a valid business email'),
    mobile: z.string().trim().regex(MOBILE, 'Enter a 10-digit mobile number'),
    gstin: z
      .string()
      .trim()
      .optional()
      .refine(
        (v) => !v || GSTIN.test(v.toUpperCase()),
        'GSTIN must be 15 characters starting with 2 digits, or leave blank',
      ),
    addressLine1: z.string().trim().min(5, 'Enter the company address'),
    pan: z.string().trim().refine((v) => PAN.test(v.toUpperCase()), 'PAN must be like AAAAA9999A'),
    city: z.string().trim().min(2, 'Enter the city'),
    state: z.string().trim().min(2, 'Enter the state'),
    pincode: z.string().trim().regex(PINCODE, 'Enter 6-digit pincode'),
    businessType: z.enum(BUSINESS_TYPES.map((b) => b.value) as [string, ...string[]]),
    fyStartMonth: z.enum(['4', '1']),
    password: z
      .string()
      .min(8, 'Password: at least 8 characters')
      .regex(/[A-Z]/, 'Password: add an uppercase letter')
      .regex(/[a-z]/, 'Password: add a lowercase letter')
      .regex(/[0-9]/, 'Password: add a number')
      .regex(/[^A-Za-z0-9]/, 'Password: add a symbol'),
    confirmPassword: z.string(),
    agreeTerms: z.boolean().refine((v) => v, 'Please accept the Terms & Conditions'),
  })
  .refine((v) => v.password === v.confirmPassword, {
    path: ['confirmPassword'],
    message: 'Passwords do not match',
  });

type FormValues = z.infer<typeof schema>;

export default function RegisterPage() {
  const { registerCompany } = useAuth();
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    setFocus,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      businessType: 'private_limited',
      fyStartMonth: '4',
      gstin: '',
      agreeTerms: true,
    },
  });

  function onInvalid(fieldErrors: Record<string, { message?: string }>) {
    const firstKey = Object.keys(fieldErrors)[0] as keyof FormValues | undefined;
    if (firstKey) {
      try {
        setFocus(firstKey);
      } catch {
        // Ignore non-focusable elements.
      }
      setError(fieldErrors[firstKey]?.message ?? 'Please check the highlighted fields.');
    }
  }

  async function onSubmit(values: FormValues) {
    setError(null);
    try {
      const result = await registerCompany({
        companyName: values.companyName,
        businessType: values.businessType,
        pan: values.pan.trim().toUpperCase(),
        gstin: values.gstin?.trim() ? values.gstin.trim().toUpperCase() : undefined,
        officialEmail: values.officialEmail,
        mobile: values.mobile,
        addressLine1: values.addressLine1,
        city: values.city,
        state: values.state,
        pincode: values.pincode,
        adminFullName: values.adminFullName,
        password: values.password,
        confirmPassword: values.confirmPassword,
        fyStartMonth: Number(values.fyStartMonth),
      });
      if (result.verificationRequired && !result.accessToken) {
        router.push(`/verify-email?email=${encodeURIComponent(values.officialEmail)}`);
      } else {
        router.push('/onboarding');
      }
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Could not create the company');
    }
  }

  return (
    <AuthBackdrop>
      <div className="mx-auto grid min-h-screen max-w-7xl items-center gap-10 px-4 py-8 sm:px-8 lg:grid-cols-[0.88fr_1.12fr]">
        {/* Left neon FinTech brand showcase */}
        <div className="hidden flex-col items-center text-center lg:flex">
          <Link href="/" className="transition hover:scale-[1.03]">
            <FinoraLogo variant="dark" size="lg" />
          </Link>

          <h1 className="mt-7 text-[34px] font-extrabold leading-tight tracking-tight text-white drop-shadow-[0_4px_20px_rgba(29,116,255,0.35)]">
            Grow Your Business
            <br />
            with{' '}
            <span className="bg-gradient-to-r from-[#E0F2FE] via-[#38BDF8] to-[#60A5FA] bg-clip-text text-transparent">
              FINORA
            </span>
          </h1>
          <p className="mt-2 text-base font-medium text-sky-200/90">Smart. Secure. Scalable.</p>

          <div className="mt-6 w-full">
            <AuthIllustration mode="register" />
          </div>

          <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
            <span className="inline-flex items-center gap-2 rounded-full border border-sky-400/35 bg-white/[0.08] px-3.5 py-1.5 text-[11.5px] font-semibold text-white backdrop-blur-md">
              <SidebarFinanceIcon name="accounts" active className="h-3.5 w-3.5" />
              Auto 14-Account Seed
            </span>
            <span className="inline-flex items-center gap-2 rounded-full border border-sky-400/35 bg-white/[0.08] px-3.5 py-1.5 text-[11.5px] font-semibold text-white backdrop-blur-md">
              <SidebarFinanceIcon name="audit" active className="h-3.5 w-3.5" />
              Optional GST Ready
            </span>
          </div>
        </div>

        {/* Floating white Company Registration card with neon aura */}
        <div className="mx-auto w-full max-w-[660px]">
          <div className="relative overflow-hidden rounded-3xl border border-sky-200/80 bg-white/95 p-6 shadow-[0_0_55px_-12px_rgba(56,189,248,0.45),0_32px_75px_-20px_rgba(2,12,38,0.75)] backdrop-blur sm:p-8">
            <div className="pointer-events-none absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-[#0D66F5] via-[#38BDF8] to-[#1D74FF]" />
            <div className="mb-4 flex items-center justify-between lg:hidden">
              <Link href="/">
                <FinoraLogo size="sm" showSubtitle={false} align="left" />
              </Link>
              <Link href="/login" className="text-xs font-bold text-[#0066FF] hover:underline">
                Login Here
              </Link>
            </div>

            {/* Card Header with Smart Neon Icon Badge & Progress Line */}
            <div className="flex items-center gap-4">
              <CashBankVaultIcon className="h-14 w-14 shrink-0" />
              <div className="hidden h-11 w-px bg-slate-200 sm:block" />
              <div className="min-w-0 flex-1">
                <h2 className="text-[22px] font-extrabold tracking-tight text-[#081C42]">Company Registration</h2>
                <p className="text-xs font-medium text-slate-500">Get started with FINORA ERP</p>
                <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                  <div className="h-full w-1/3 rounded-full bg-gradient-to-r from-[#0052CC] to-[#38BDF8]" />
                </div>
              </div>
            </div>

            <form onSubmit={handleSubmit(onSubmit, onInvalid)} className="mt-6 space-y-3" noValidate>
              {/* Row 1: Company Name + Owner */}
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <div className="relative">
                    <Building2 className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input
                      className="input pl-10 !bg-[#F8FAFD]"
                      placeholder="Company Name *"
                      {...register('companyName')}
                    />
                  </div>
                  {errors.companyName && <p className="mt-1 text-[11px] text-red-600">{errors.companyName.message}</p>}
                </div>

                <div>
                  <div className="relative">
                    <User className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input
                      className="input pl-10 !bg-[#F8FAFD]"
                      placeholder="Owner / Contact Person *"
                      {...register('adminFullName')}
                    />
                  </div>
                  {errors.adminFullName && <p className="mt-1 text-[11px] text-red-600">{errors.adminFullName.message}</p>}
                </div>
              </div>

              {/* Row 2: Business Email + Mobile */}
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <div className="relative">
                    <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input
                      className="input pl-10 !bg-[#F8FAFD]"
                      type="email"
                      placeholder="Business Email *"
                      {...register('officialEmail')}
                    />
                  </div>
                  {errors.officialEmail && <p className="mt-1 text-[11px] text-red-600">{errors.officialEmail.message}</p>}
                </div>

                <div>
                  <div className="relative">
                    <Phone className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input
                      className="input pl-10 !bg-[#F8FAFD]"
                      placeholder="Mobile Number *"
                      {...register('mobile')}
                    />
                  </div>
                  {errors.mobile && <p className="mt-1 text-[11px] text-red-600">{errors.mobile.message}</p>}
                </div>
              </div>

              {/* Row 3: GST Number (Optional) + Company Address */}
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <div className="relative">
                    <Briefcase className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input
                      className="input pl-10 uppercase !bg-[#F8FAFD]"
                      placeholder="GST Number (Optional)"
                      {...register('gstin')}
                    />
                  </div>
                  {errors.gstin && <p className="mt-1 text-[11px] text-red-600">{errors.gstin.message}</p>}
                </div>

                <div>
                  <div className="relative">
                    <MapPin className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input
                      className="input pl-10 !bg-[#F8FAFD]"
                      placeholder="Company Address *"
                      {...register('addressLine1')}
                    />
                  </div>
                  {errors.addressLine1 && <p className="mt-1 text-[11px] text-red-600">{errors.addressLine1.message}</p>}
                </div>
              </div>

              {/* Row 4: PAN + City + State + Pincode */}
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div>
                  <div className="relative">
                    <Hash className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                    <input
                      className="input pl-8 uppercase !bg-[#F8FAFD] !text-xs"
                      placeholder="PAN * (AAAAA9999A)"
                      {...register('pan')}
                    />
                  </div>
                  {errors.pan && <p className="mt-1 text-[11px] text-red-600">{errors.pan.message}</p>}
                </div>

                <div>
                  <input className="input !bg-[#F8FAFD] !text-xs" placeholder="City *" {...register('city')} />
                  {errors.city && <p className="mt-1 text-[11px] text-red-600">{errors.city.message}</p>}
                </div>

                <div>
                  <input className="input !bg-[#F8FAFD] !text-xs" placeholder="State *" {...register('state')} />
                  {errors.state && <p className="mt-1 text-[11px] text-red-600">{errors.state.message}</p>}
                </div>

                <div>
                  <input className="input !bg-[#F8FAFD] !text-xs" placeholder="Pincode *" {...register('pincode')} />
                  {errors.pincode && <p className="mt-1 text-[11px] text-red-600">{errors.pincode.message}</p>}
                </div>
              </div>

              {/* Row 5: Business Type */}
              <div>
                <div className="relative">
                  <Factory className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <select className="input pl-10 !bg-[#F8FAFD]" {...register('businessType')}>
                    {BUSINESS_TYPES.map((b) => (
                      <option key={b.value} value={b.value}>
                        Business Type: {b.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Row 6: Financial Year */}
              <div>
                <div className="relative">
                  <Calendar className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <select className="input pl-10 !bg-[#F8FAFD]" {...register('fyStartMonth')}>
                    {FINANCIAL_YEARS.map((fy) => (
                      <option key={fy.value} value={fy.value}>
                        Financial Year: {fy.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Row 7: Passwords */}
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <div className="relative">
                    <LockKeyhole className="pointer-events-none absolute left-3.5 top-1/2 z-10 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <PasswordInput
                      className="pl-10 !bg-[#F8FAFD]"
                      placeholder="Create Password *"
                      {...register('password')}
                    />
                  </div>
                  <p className="mt-1 text-[10px] text-slate-400">8+ chars, upper, lower, number &amp; symbol</p>
                  {errors.password && <p className="mt-0.5 text-[11px] text-red-600">{errors.password.message}</p>}
                </div>

                <div>
                  <div className="relative">
                    <LockKeyhole className="pointer-events-none absolute left-3.5 top-1/2 z-10 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <PasswordInput
                      className="pl-10 !bg-[#F8FAFD]"
                      placeholder="Confirm Password *"
                      {...register('confirmPassword')}
                    />
                  </div>
                  {errors.confirmPassword && (
                    <p className="mt-1 text-[11px] text-red-600">{errors.confirmPassword.message}</p>
                  )}
                </div>
              </div>

              {/* Terms checkbox */}
              <div>
                <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-slate-600">
                  <input
                    type="checkbox"
                    className="h-4 w-4 rounded border-slate-300 text-[#0066FF] focus:ring-[#0066FF]"
                    {...register('agreeTerms')}
                  />
                  <span>
                    I agree to the <span className="font-semibold text-[#0066FF]">Terms &amp; Conditions</span> and{' '}
                    <span className="font-semibold text-[#0066FF]">Privacy Policy</span>
                  </span>
                </label>
                {errors.agreeTerms && <p className="mt-1 text-[11px] text-red-600">{errors.agreeTerms.message}</p>}
              </div>

              {error && <Alert>{error}</Alert>}

              <button
                type="submit"
                disabled={isSubmitting}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#0052CC] to-[#007BFF] px-5 py-3 text-sm font-bold text-white shadow-[0_10px_24px_-8px_rgba(0,102,255,0.65)] transition hover:from-[#0044AD] hover:to-[#0066FF] disabled:opacity-50"
              >
                {isSubmitting ? <Spinner /> : <UserPlus className="h-4 w-4" />}
                Register Company
              </button>
            </form>

            <div className="my-4 flex items-center gap-3">
              <div className="h-px flex-1 bg-slate-200" />
              <span className="text-[11px] font-medium text-slate-400">or</span>
              <div className="h-px flex-1 bg-slate-200" />
            </div>

            <p className="text-center text-xs text-slate-500">
              Already have an account?{' '}
              <Link href="/login" className="font-bold text-[#0066FF] hover:underline">
                Login Here
              </Link>
            </p>
          </div>
        </div>
      </div>
    </AuthBackdrop>
  );
}

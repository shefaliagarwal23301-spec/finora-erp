'use client';

import { useEffect, useRef, useState } from 'react';
import { Camera, KeyRound, Save, Trash2 } from 'lucide-react';
import { apiFetch, ApiError } from '@/lib/api';
import { supabaseConfigured, updateSupabasePassword, useAuth } from '@/lib/auth';
import { Alert, PasswordInput, Spinner } from '@/components/ui';

interface Profile {
  id: string;
  email: string;
  fullName: string;
  mobile: string | null;
  avatarUrl: string | null;
}

async function readAvatarAsDataUrl(file: File): Promise<string> {
  const raw = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ''));
    reader.onerror = () => reject(new Error('Could not read selected image'));
    reader.readAsDataURL(file);
  });

  if (raw.length <= 280_000) return raw;

  return new Promise<string>((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const maxDim = 256;
      const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
      const w = Math.max(1, Math.round(img.width * scale));
      const h = Math.max(1, Math.round(img.height * scale));
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        reject(new Error('Could not process image'));
        return;
      }
      ctx.drawImage(img, 0, 0, w, h);
      resolve(canvas.toDataURL('image/jpeg', 0.84));
    };
    img.onerror = () => reject(new Error('Unsupported image format'));
    img.src = raw;
  });
}

export default function ProfilePage() {
  const { token, refreshMe } = useAuth();
  const fileRef = useRef<HTMLInputElement>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [pwBusy, setPwBusy] = useState(false);
  const [pwMessage, setPwMessage] = useState<string | null>(null);

  useEffect(() => {
    apiFetch<{ data: Profile }>('/api/profile', { token })
      .then((res) => setProfile(res.data))
      .catch((e) => setError(e instanceof ApiError ? e.message : 'Could not load your profile'))
      .finally(() => setLoading(false));
  }, [token]);

  async function handleAvatarPick(file: File | undefined) {
    if (!file || !profile) return;
    if (!file.type.startsWith('image/')) {
      setError('Please select a PNG, JPG, or WebP image.');
      return;
    }
    setError(null);
    setSaved(false);
    try {
      const dataUrl = await readAvatarAsDataUrl(file);
      if (dataUrl.length > 480_000) {
        setError('Image is still too large after compression. Please pick a smaller image.');
        return;
      }
      setProfile({ ...profile, avatarUrl: dataUrl });
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load image');
    }
  }

  async function save() {
    if (!profile) return;
    setSaving(true);
    setError(null);
    setSaved(false);
    try {
      await apiFetch('/api/profile', {
        method: 'PATCH',
        token,
        body: {
          fullName: profile.fullName,
          mobile: profile.mobile ?? '',
          avatarUrl: profile.avatarUrl ?? '',
        },
      });
      await refreshMe();
      setSaved(true);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Could not save your profile');
    } finally {
      setSaving(false);
    }
  }

  async function changePassword(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setPwMessage(null);
    if (password.length < 8 || !/[A-Z]/.test(password) || !/[a-z]/.test(password) || !/[0-9]/.test(password) || !/[^A-Za-z0-9]/.test(password)) {
      setError('Use 8+ characters with upper, lower, number and symbol.');
      return;
    }
    if (password !== confirm) {
      setError('Passwords do not match.');
      return;
    }
    setPwBusy(true);
    try {
      if (supabaseConfigured) {
        await updateSupabasePassword(password);
        setPwMessage('Password updated.');
      } else {
        setPwMessage('Local dev mode: password change is handled by Supabase Auth in production.');
      }
      setPassword('');
      setConfirm('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update the password');
    } finally {
      setPwBusy(false);
    }
  }

  if (loading) {
    return (
      <div className="card flex items-center gap-3 p-8 text-sm text-ink-muted">
        <Spinner /> Loading profile…
      </div>
    );
  }

  if (!profile) return <Alert>{error ?? 'Profile not found.'}</Alert>;

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <div className="card p-6">
        <h2 className="text-base font-semibold text-navy">Profile &amp; Avatar</h2>
        <div className="mt-4 flex flex-wrap items-center gap-4 rounded-xl border border-[#E2EAF6] bg-[#F8FAFD] p-3.5">
          {profile.avatarUrl ? (
            <img
              src={profile.avatarUrl}
              alt={profile.fullName}
              className="h-16 w-16 rounded-full border-2 border-[#1E6BFF]/25 object-cover shadow-sm"
            />
          ) : (
            <div className="flex h-16 w-16 items-center justify-center rounded-full bg-gradient-to-br from-[#0D47E3] to-[#2785FF] text-lg font-bold text-white shadow-sm">
              {(profile.fullName || 'U')
                .split(/\s+/)
                .slice(0, 2)
                .map((s) => s[0]?.toUpperCase() ?? '')
                .join('')}
            </div>
          )}
          <div className="min-w-0 flex-1">
            <p className="text-[13px] font-semibold text-[#0B1E47]">Profile Picture</p>
            <p className="mt-0.5 text-[11.5px] text-[#64748B]">Shown in the top-right corner of your FINORA workspace.</p>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <input
                ref={fileRef}
                type="file"
                accept="image/png,image/jpeg,image/webp,image/gif"
                className="hidden"
                onChange={(e) => handleAvatarPick(e.target.files?.[0])}
              />
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#D4E2F7] bg-white px-3 py-1.5 text-[12px] font-semibold text-[#0D47E3] transition hover:bg-[#EFF5FF]"
              >
                <Camera className="h-3.5 w-3.5" />
                {profile.avatarUrl ? 'Change photo' : 'Upload photo'}
              </button>
              {profile.avatarUrl && (
                <button
                  type="button"
                  onClick={() => setProfile({ ...profile, avatarUrl: null })}
                  className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-[12px] font-semibold text-rose-700 transition hover:bg-rose-100"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Remove
                </button>
              )}
            </div>
          </div>
        </div>
        <div className="mt-4 space-y-3">
          <div>
            <label className="label">Email</label>
            <input className="input bg-slate-50" value={profile.email} readOnly />
          </div>
          <div>
            <label className="label">Full name</label>
            <input className="input" value={profile.fullName} onChange={(e) => setProfile({ ...profile, fullName: e.target.value })} />
          </div>
          <div>
            <label className="label">Mobile</label>
            <input className="input" value={profile.mobile ?? ''} onChange={(e) => setProfile({ ...profile, mobile: e.target.value })} />
          </div>
        </div>
        {saved && <p className="mt-3 text-sm font-medium text-emerald-600">Profile saved.</p>}
        <div className="mt-5 flex justify-end">
          <button className="btn-primary" onClick={save} disabled={saving}>
            {saving ? <Spinner /> : <Save className="h-4 w-4" />} Save profile
          </button>
        </div>
      </div>

      <div className="card p-6">
        <h2 className="text-base font-semibold text-navy">Change password</h2>
        <p className="mt-1 text-[12px] text-ink-muted">
          Passwords are stored only by Supabase Auth. FINORA never stores or logs them.
        </p>
        <form onSubmit={changePassword} className="mt-4 space-y-3">
          <div>
            <label className="label">New password</label>
            <PasswordInput value={password} onChange={(e) => setPassword(e.target.value)} placeholder="••••••••" />
          </div>
          <div>
            <label className="label">Confirm password</label>
            <PasswordInput value={confirm} onChange={(e) => setConfirm(e.target.value)} placeholder="••••••••" />
          </div>
          {pwMessage && <p className="text-sm text-emerald-600">{pwMessage}</p>}
          <div className="flex justify-end">
            <button className="btn-ghost" type="submit" disabled={pwBusy}>
              {pwBusy ? <Spinner /> : <KeyRound className="h-4 w-4" />} Update password
            </button>
          </div>
        </form>
      </div>

      {error && <div className="lg:col-span-2"><Alert>{error}</Alert></div>}
    </div>
  );
}

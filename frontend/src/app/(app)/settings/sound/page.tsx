'use client';

import { useEffect, useState } from 'react';
import { Bell, BellOff, Sparkles, Volume2, VolumeX } from 'lucide-react';
import {
  SOUND_PREFS_EVENT,
  isNotifSoundsEnabled,
  isUiSoundsEnabled,
  playBubbleClickSound,
  playNotificationSound,
  setNotifSoundsEnabled,
  setUiSoundsEnabled,
} from '@/lib/soundEffects';

export default function SoundSettingsPage() {
  const [uiEnabled, setUiEnabled] = useState(true);
  const [notifEnabled, setNotifEnabled] = useState(true);

  useEffect(() => {
    const sync = () => {
      setUiEnabled(isUiSoundsEnabled());
      setNotifEnabled(isNotifSoundsEnabled());
    };
    sync();
    window.addEventListener(SOUND_PREFS_EVENT, sync);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener(SOUND_PREFS_EVENT, sync);
      window.removeEventListener('storage', sync);
    };
  }, []);

  function toggleUiSound() {
    const next = !uiEnabled;
    setUiSoundsEnabled(next);
    setUiEnabled(next);
    if (next) {
      void playBubbleClickSound(true);
    }
  }

  function toggleNotifSound() {
    const next = !notifEnabled;
    setNotifSoundsEnabled(next);
    setNotifEnabled(next);
    if (next) {
      void playNotificationSound(true);
    }
  }

  return (
    <div className="grid gap-5 md:grid-cols-2">
      {/* Interactive Bubble Click Sounds Card */}
      <div className="relative overflow-hidden rounded-2xl border border-[#D4E2F7] bg-white p-6 shadow-[0_8px_28px_-14px_rgba(11,31,58,0.14)]">
        <div className="pointer-events-none absolute inset-x-0 top-0 h-[3px] bg-gradient-to-r from-[#061C42] via-[#0D47E3] to-[#38BDF8]" />
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <div
              className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border transition ${
                uiEnabled
                  ? 'border-[#1D4ED8]/40 bg-gradient-to-br from-[#061C42] to-[#0D47E3] text-white shadow-sm'
                  : 'border-slate-200 bg-slate-100 text-slate-400'
              }`}
            >
              {uiEnabled ? <Volume2 className="h-5 w-5" /> : <VolumeX className="h-5 w-5" />}
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-[15px] font-bold text-[#061C42]">Icon &amp; Button Bubble Sounds</h2>
                <span
                  className={`inline-flex items-center rounded-full px-2 py-0.5 text-[10.5px] font-bold uppercase tracking-wide ${
                    uiEnabled
                      ? 'border border-emerald-200 bg-emerald-50 text-emerald-700'
                      : 'border border-slate-200 bg-slate-100 text-slate-500'
                  }`}
                >
                  {uiEnabled ? 'ON' : 'OFF'}
                </span>
              </div>
              <p className="mt-1 text-[13px] text-[#526583] leading-relaxed">
                Plays a soft water-bubble pop sound whenever you click sidebar icons, buttons, exports, or table actions.
              </p>
            </div>
          </div>

          <button
            type="button"
            role="switch"
            aria-checked={uiEnabled}
            aria-label="Toggle icon and button bubble sounds"
            data-sound="none"
            onClick={toggleUiSound}
            className={`relative inline-flex h-7 w-12 shrink-0 cursor-pointer items-center rounded-full p-1 transition-colors duration-200 ${
              uiEnabled ? 'bg-gradient-to-r from-[#061C42] to-[#0D47E3]' : 'bg-slate-300'
            }`}
          >
            <span
              className={`h-5 w-5 rounded-full bg-white shadow-sm transition-transform duration-200 ${
                uiEnabled ? 'translate-x-5' : 'translate-x-0'
              }`}
            />
          </button>
        </div>

        <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-[#E6EFFC] pt-4">
          <span className="text-[12px] font-medium text-[#526583]">
            Status: <strong className="text-[#061C42]">{uiEnabled ? 'Enabled across ERP' : 'Muted'}</strong>
          </span>
          <button
            type="button"
            data-sound="none"
            onClick={() => void playBubbleClickSound(true)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#CFE2FF] bg-[#EEF4FF] px-3.5 py-2 text-[12.5px] font-bold text-[#0D47E3] transition hover:-translate-y-0.5 hover:border-[#0D47E3] hover:bg-white"
          >
            <Sparkles className="h-3.5 w-3.5" />
            Test Bubble Sound
          </button>
        </div>
      </div>

      {/* Notification Alert Sounds Card */}
      <div className="relative overflow-hidden rounded-2xl border border-[#D4E2F7] bg-white p-6 shadow-[0_8px_28px_-14px_rgba(11,31,58,0.14)]">
        <div className="pointer-events-none absolute inset-x-0 top-0 h-[3px] bg-gradient-to-r from-[#0D47E3] via-[#2563EB] to-[#06B6D4]" />
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <div
              className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border transition ${
                notifEnabled
                  ? 'border-[#1D4ED8]/40 bg-gradient-to-br from-[#0B2D70] to-[#0284C7] text-white shadow-sm'
                  : 'border-slate-200 bg-slate-100 text-slate-400'
              }`}
            >
              {notifEnabled ? <Bell className="h-5 w-5" /> : <BellOff className="h-5 w-5" />}
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-[15px] font-bold text-[#061C42]">Notification Alert Sound</h2>
                <span
                  className={`inline-flex items-center rounded-full px-2 py-0.5 text-[10.5px] font-bold uppercase tracking-wide ${
                    notifEnabled
                      ? 'border border-emerald-200 bg-emerald-50 text-emerald-700'
                      : 'border border-slate-200 bg-slate-100 text-slate-500'
                  }`}
                >
                  {notifEnabled ? 'ON' : 'OFF'}
                </span>
              </div>
              <p className="mt-1 text-[13px] text-[#526583] leading-relaxed">
                Plays a crisp 2-tone chime when opening notifications or when new workspace activity updates arrive.
              </p>
            </div>
          </div>

          <button
            type="button"
            role="switch"
            aria-checked={notifEnabled}
            aria-label="Toggle notification alert sound"
            data-sound="none"
            onClick={toggleNotifSound}
            className={`relative inline-flex h-7 w-12 shrink-0 cursor-pointer items-center rounded-full p-1 transition-colors duration-200 ${
              notifEnabled ? 'bg-gradient-to-r from-[#061C42] to-[#0D47E3]' : 'bg-slate-300'
            }`}
          >
            <span
              className={`h-5 w-5 rounded-full bg-white shadow-sm transition-transform duration-200 ${
                notifEnabled ? 'translate-x-5' : 'translate-x-0'
              }`}
            />
          </button>
        </div>

        <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-[#E6EFFC] pt-4">
          <span className="text-[12px] font-medium text-[#526583]">
            Status: <strong className="text-[#061C42]">{notifEnabled ? 'Chime Enabled' : 'Silent'}</strong>
          </span>
          <button
            type="button"
            data-sound="none"
            onClick={() => void playNotificationSound(true)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#1E3A8A] bg-[#061C42] px-3.5 py-2 text-[12.5px] font-bold text-white transition hover:-translate-y-0.5 hover:bg-[#0D47E3]"
          >
            <Bell className="h-3.5 w-3.5" />
            Test Notification Sound
          </button>
        </div>
      </div>
    </div>
  );
}

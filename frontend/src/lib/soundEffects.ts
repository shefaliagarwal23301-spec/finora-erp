'use client';

let sharedCtx: AudioContext | null = null;
let masterGain: GainNode | null = null;

const UI_SOUND_KEY = 'finora_ui_sounds_enabled';
const NOTIF_SOUND_KEY = 'finora_notif_sounds_enabled';
export const SOUND_PREFS_EVENT = 'finora-sound-prefs-changed';

export function isUiSoundsEnabled(): boolean {
  if (typeof window === 'undefined') return true;
  try {
    const val = window.localStorage.getItem(UI_SOUND_KEY);
    return val === null ? true : val === 'true';
  } catch {
    return true;
  }
}

export function setUiSoundsEnabled(enabled: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(UI_SOUND_KEY, String(enabled));
    window.dispatchEvent(new Event(SOUND_PREFS_EVENT));
  } catch {
    // ignore storage errors
  }
}

export function isNotifSoundsEnabled(): boolean {
  if (typeof window === 'undefined') return true;
  try {
    const val = window.localStorage.getItem(NOTIF_SOUND_KEY);
    return val === null ? true : val === 'true';
  } catch {
    return true;
  }
}

export function setNotifSoundsEnabled(enabled: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(NOTIF_SOUND_KEY, String(enabled));
    window.dispatchEvent(new Event(SOUND_PREFS_EVENT));
  } catch {
    // ignore storage errors
  }
}

function getAudioNodes(): { ctx: AudioContext; out: AudioNode } | null {
  if (typeof window === 'undefined') return null;
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return null;
  if (!sharedCtx) {
    sharedCtx = new AudioCtx();
    const comp = sharedCtx.createDynamicsCompressor();
    comp.threshold.value = -12;
    comp.ratio.value = 4;
    masterGain = sharedCtx.createGain();
    masterGain.gain.value = 0.85;
    masterGain.connect(comp);
    comp.connect(sharedCtx.destination);
  }
  return { ctx: sharedCtx, out: masterGain ?? sharedCtx.destination };
}

/** Synthesizes a crisp, unmistakable metallic coin-stack clink at `when`. */
function scheduleCoinClink(ctx: AudioContext, out: AudioNode, when: number, pitch = 1): void {
  const freqs = [2150 * pitch, 3420 * pitch, 5180 * pitch];
  const gains = [0.22, 0.16, 0.08];

  freqs.forEach((freq, idx) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = idx === 0 ? 'sine' : 'triangle';
    osc.frequency.setValueAtTime(freq, when);
    osc.frequency.exponentialRampToValueAtTime(freq * 0.985, when + 0.14);

    gain.gain.setValueAtTime(0.0001, when);
    gain.gain.linearRampToValueAtTime(gains[idx], when + 0.004);
    gain.gain.exponentialRampToValueAtTime(0.0001, when + 0.16);

    osc.connect(gain);
    gain.connect(out);
    osc.start(when);
    osc.stop(when + 0.17);
  });
}

/** Synthesizes a crisp 3D Rupee drop pop + crystal bell bounce chime at `when`. */
function scheduleRupeeChime(ctx: AudioContext, out: AudioNode, when: number): void {
  const sub = ctx.createOscillator();
  const subGain = ctx.createGain();
  sub.type = 'sine';
  sub.frequency.setValueAtTime(240, when);
  sub.frequency.exponentialRampToValueAtTime(92, when + 0.11);
  subGain.gain.setValueAtTime(0.0001, when);
  subGain.gain.linearRampToValueAtTime(0.24, when + 0.008);
  subGain.gain.exponentialRampToValueAtTime(0.0001, when + 0.14);
  sub.connect(subGain);
  subGain.connect(out);
  sub.start(when);
  sub.stop(when + 0.15);

  [1318.5, 1975.5].forEach((freq, i) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, when + i * 0.055);
    gain.gain.setValueAtTime(0.0001, when + i * 0.055);
    gain.gain.linearRampToValueAtTime(0.18, when + i * 0.055 + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, when + i * 0.055 + 0.42);
    osc.connect(gain);
    gain.connect(out);
    osc.start(when + i * 0.055);
    osc.stop(when + i * 0.055 + 0.44);
  });
}

/** Synthesizes a smooth ascending FinTech growth arpeggio shimmer. */
function scheduleGrowthShimmer(ctx: AudioContext, out: AudioNode, when: number): void {
  const notes = [523.25, 659.25, 783.99, 1046.5];
  notes.forEach((freq, idx) => {
    const start = when + idx * 0.09;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, start);
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.linearRampToValueAtTime(0.12, start + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.32);
    osc.connect(gain);
    gain.connect(out);
    osc.start(start);
    osc.stop(start + 0.34);
  });
}

/**
 * Attempts to unlock and play the synchronized FINORA 3D intro sound sequence
 * (growth shimmer, dropping Rupee chime, and staggered silver/gold coin clinks).
 * Returns `true` if audio played immediately, `false` if browser autoplay is blocked.
 */
export async function playFinoraIntroSounds(immediate = false): Promise<boolean> {
  const nodes = getAudioNodes();
  if (!nodes) return false;
  const { ctx, out } = nodes;

  if (ctx.state === 'suspended') {
    try {
      await ctx.resume();
    } catch {
      return false;
    }
  }
  if (ctx.state !== 'running') {
    return false;
  }

  const base = ctx.currentTime + 0.02;
  const offset = immediate ? 0 : 0.45;

  scheduleGrowthShimmer(ctx, out, base + (immediate ? 0.05 : 0.48));

  const clinkOffsets = [0.14, 0.23, 0.32, 0.41, 0.5, 0.59, 0.68];
  clinkOffsets.forEach((dt, i) => {
    scheduleCoinClink(ctx, out, base + (immediate ? dt : offset + dt), 0.94 + i * 0.045);
  });

  scheduleRupeeChime(ctx, out, base + (immediate ? 0.36 : 0.72));

  return true;
}

/** Plays a quick single coin clink for interactive feedback. */
export async function playSingleCoinClink(): Promise<void> {
  const nodes = getAudioNodes();
  if (!nodes) return;
  const { ctx, out } = nodes;
  if (ctx.state === 'suspended') {
    try {
      await ctx.resume();
    } catch {
      return;
    }
  }
  if (ctx.state !== 'running') return;
  scheduleCoinClink(ctx, out, ctx.currentTime + 0.01, 1.04);
}

/**
 * Plays a soft, crisp water/glass bubble pop sound on UI icon/button clicks.
 * Respects `finora_ui_sounds_enabled` unless `force = true` (used in Settings test button).
 */
export async function playBubbleClickSound(force = false): Promise<void> {
  if (!force && !isUiSoundsEnabled()) return;
  const nodes = getAudioNodes();
  if (!nodes) return;
  const { ctx, out } = nodes;
  if (ctx.state === 'suspended') {
    try {
      await ctx.resume();
    } catch {
      return;
    }
  }
  if (ctx.state !== 'running') return;

  const now = ctx.currentTime + 0.005;

  // Primary smooth upward bubble sweep
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(340, now);
  osc.frequency.exponentialRampToValueAtTime(820, now + 0.055);
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.linearRampToValueAtTime(0.18, now + 0.008);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.075);
  osc.connect(gain);
  gain.connect(out);
  osc.start(now);
  osc.stop(now + 0.085);

  // Delicate upper glass overtone
  const pop = ctx.createOscillator();
  const popGain = ctx.createGain();
  pop.type = 'sine';
  pop.frequency.setValueAtTime(1120, now + 0.01);
  pop.frequency.exponentialRampToValueAtTime(1520, now + 0.048);
  popGain.gain.setValueAtTime(0.0001, now + 0.01);
  popGain.gain.linearRampToValueAtTime(0.075, now + 0.016);
  popGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.062);
  pop.connect(popGain);
  popGain.connect(out);
  pop.start(now + 0.01);
  pop.stop(now + 0.07);
}

/**
 * Plays a pleasant 2-tone crystal chime for workspace notifications.
 * Respects `finora_notif_sounds_enabled` unless `force = true` (used in Settings test button).
 */
export async function playNotificationSound(force = false): Promise<void> {
  if (!force && !isNotifSoundsEnabled()) return;
  const nodes = getAudioNodes();
  if (!nodes) return;
  const { ctx, out } = nodes;
  if (ctx.state === 'suspended') {
    try {
      await ctx.resume();
    } catch {
      return;
    }
  }
  if (ctx.state !== 'running') return;

  const now = ctx.currentTime + 0.01;
  const notes = [987.77, 1318.51];
  notes.forEach((freq, i) => {
    const start = now + i * 0.08;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, start);
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.linearRampToValueAtTime(0.19, start + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.36);
    osc.connect(gain);
    gain.connect(out);
    osc.start(start);
    osc.stop(start + 0.38);
  });
}

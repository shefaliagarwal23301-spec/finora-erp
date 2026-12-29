'use client';

let sharedCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return null;
  if (!sharedCtx) {
    sharedCtx = new AudioCtx();
  }
  return sharedCtx;
}

/** Synthesizes a crisp metallic coin-stack clink at `when` (AudioContext seconds). */
function scheduleCoinClink(ctx: AudioContext, when: number, pitch = 1): void {
  const freqs = [2480 * pitch, 3920 * pitch, 5840 * pitch];
  const gains = [0.045, 0.03, 0.014];

  freqs.forEach((freq, idx) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = idx === 0 ? 'sine' : 'triangle';
    osc.frequency.setValueAtTime(freq, when);
    osc.frequency.exponentialRampToValueAtTime(freq * 0.985, when + 0.09);

    gain.gain.setValueAtTime(0.0001, when);
    gain.gain.linearRampToValueAtTime(gains[idx], when + 0.004);
    gain.gain.exponentialRampToValueAtTime(0.0001, when + 0.11);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(when);
    osc.stop(when + 0.12);
  });
}

/** Synthesizes a gentle 3D Rupee drop & crystal bounce chime at `when`. */
function scheduleRupeeChime(ctx: AudioContext, when: number): void {
  // Subtle warm drop thud
  const sub = ctx.createOscillator();
  const subGain = ctx.createGain();
  sub.type = 'sine';
  sub.frequency.setValueAtTime(210, when);
  sub.frequency.exponentialRampToValueAtTime(88, when + 0.09);
  subGain.gain.setValueAtTime(0.0001, when);
  subGain.gain.linearRampToValueAtTime(0.045, when + 0.008);
  subGain.gain.exponentialRampToValueAtTime(0.0001, when + 0.12);
  sub.connect(subGain);
  subGain.connect(ctx.destination);
  sub.start(when);
  sub.stop(when + 0.13);

  // Crystal resonant bell
  [1318.5, 1975.5].forEach((freq, i) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, when + i * 0.05);
    gain.gain.setValueAtTime(0.0001, when + i * 0.05);
    gain.gain.linearRampToValueAtTime(0.032, when + i * 0.05 + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, when + i * 0.05 + 0.34);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(when + i * 0.05);
    osc.stop(when + i * 0.05 + 0.36);
  });
}

/** Synthesizes a smooth ascending FinTech growth shimmer. */
function scheduleGrowthShimmer(ctx: AudioContext, when: number): void {
  const notes = [523.25, 659.25, 783.99, 1046.5];
  notes.forEach((freq, idx) => {
    const start = when + idx * 0.09;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, start);
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.linearRampToValueAtTime(0.022, start + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.28);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(start);
    osc.stop(start + 0.3);
  });
}

/**
 * Attempts to unlock and play the synchronized FINORA 3D intro sound sequence
 * (growth shimmer, dropping Rupee chime, and staggered silver/gold coin clinks).
 * Returns `true` if audio played immediately, `false` if browser autoplay is blocked.
 */
export async function playFinoraIntroSounds(immediate = false): Promise<boolean> {
  const ctx = getAudioContext();
  if (!ctx) return false;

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

  // Growth arrow ascending shimmer
  scheduleGrowthShimmer(ctx, base + (immediate ? 0.08 : 0.48));

  // Silver & gold coin clinks synced with stacking coins
  const clinkOffsets = [0.16, 0.24, 0.32, 0.4, 0.48, 0.56];
  clinkOffsets.forEach((dt, i) => {
    scheduleCoinClink(ctx, base + (immediate ? dt : offset + dt), 0.96 + i * 0.045);
  });

  // 3D Rupee drop & bounce chime
  scheduleRupeeChime(ctx, base + (immediate ? 0.34 : 0.72));

  return true;
}

/** Plays a quick single coin clink for interactive feedback. */
export async function playSingleCoinClink(): Promise<void> {
  const ctx = getAudioContext();
  if (!ctx) return;
  if (ctx.state === 'suspended') {
    try {
      await ctx.resume();
    } catch {
      return;
    }
  }
  if (ctx.state !== 'running') return;
  scheduleCoinClink(ctx, ctx.currentTime + 0.01, 1.05);
}

'use client';

let sharedCtx: AudioContext | null = null;
let masterGain: GainNode | null = null;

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
  // Warm drop thud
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

  // Bright crystal bell chord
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

  // Growth arrow ascending shimmer
  scheduleGrowthShimmer(ctx, out, base + (immediate ? 0.05 : 0.48));

  // Silver & gold coin clinks synced with stacking coins
  const clinkOffsets = [0.14, 0.23, 0.32, 0.41, 0.5, 0.59, 0.68];
  clinkOffsets.forEach((dt, i) => {
    scheduleCoinClink(ctx, out, base + (immediate ? dt : offset + dt), 0.94 + i * 0.045);
  });

  // 3D Rupee drop & bounce chime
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

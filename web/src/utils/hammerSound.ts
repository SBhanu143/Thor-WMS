/**
 * THOR ARISE — Synthesized Web Audio Sound System for the 3D Hammer Pet.
 * Muted by default until explicitly enabled by the user. Never autoplays.
 */

export type HammerSoundType =
  | 'awaken'
  | 'hover'
  | 'click'
  | 'surge'
  | 'success'
  | 'error'
  | 'sleep'
  | 'wake';

let sharedAudioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return null;
  if (!sharedAudioCtx) {
    sharedAudioCtx = new AudioCtx();
  }
  if (sharedAudioCtx.state === 'suspended') {
    sharedAudioCtx.resume().catch(() => {});
  }
  return sharedAudioCtx;
}

export function playHammerSound(
  type: HammerSoundType,
  enabled: boolean,
  volume = 0.5
): void {
  if (!enabled || volume <= 0) return;
  try {
    const ctx = getAudioContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const gainScale = Math.min(1, Math.max(0, volume));

    const tone = (
      freqStart: number,
      freqEnd: number,
      duration: number,
      wave: OscillatorType,
      peakGain: number,
      delay = 0
    ) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = wave;
      osc.frequency.setValueAtTime(freqStart, now + delay);
      osc.frequency.exponentialRampToValueAtTime(Math.max(24, freqEnd), now + delay + duration);

      gain.gain.setValueAtTime(0.0001, now + delay);
      gain.gain.linearRampToValueAtTime(peakGain * gainScale, now + delay + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + delay + duration);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + delay);
      osc.stop(now + delay + duration + 0.02);
    };

    switch (type) {
      case 'hover':
        tone(420, 620, 0.12, 'sine', 0.045);
        break;
      case 'click':
        tone(240, 110, 0.11, 'triangle', 0.12);
        tone(880, 540, 0.08, 'sine', 0.05, 0.01);
        break;
      case 'awaken':
        tone(180, 360, 0.28, 'triangle', 0.12);
        tone(360, 720, 0.34, 'sine', 0.08, 0.08);
        break;
      case 'surge':
        tone(140, 48, 0.45, 'sawtooth', 0.14);
        tone(620, 220, 0.32, 'triangle', 0.09, 0.03);
        break;
      case 'success':
        tone(523.25, 523.25, 0.14, 'sine', 0.09);
        tone(659.25, 783.99, 0.22, 'sine', 0.09, 0.09);
        break;
      case 'error':
        tone(220, 165, 0.14, 'sawtooth', 0.075);
        tone(185, 130, 0.18, 'sawtooth', 0.075, 0.14);
        break;
      case 'sleep':
        tone(440, 220, 0.28, 'sine', 0.045);
        break;
      case 'wake':
        tone(260, 520, 0.2, 'sine', 0.065);
        break;
    }
  } catch {
    // Ignore browser autoplay guard failures silently
  }
}

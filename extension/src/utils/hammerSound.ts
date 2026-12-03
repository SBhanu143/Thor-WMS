/**
 * THOR ARISE Extension — Lightweight Web Audio Sound Engine
 * Synthesizes subtle hammer pet tones without external audio assets.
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

let sharedCtx: AudioContext | null = null;
let lastHoverTs = 0;

function getCtx(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const AudioCtor = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtor) return null;
  if (!sharedCtx) {
    sharedCtx = new AudioCtor();
  }
  if (sharedCtx.state === 'suspended') {
    sharedCtx.resume().catch(() => {});
  }
  return sharedCtx;
}

export function playHammerSound(type: HammerSoundType, enabled: boolean, volume = 0.35): void {
  if (!enabled || volume <= 0.01) return;
  const nowMs = Date.now();
  if (type === 'hover' && nowMs - lastHoverTs < 380) return;
  if (type === 'hover') lastHoverTs = nowMs;

  const ctx = getCtx();
  if (!ctx) return;

  const t0 = ctx.currentTime;
  const gainScale = Math.min(1, Math.max(0.05, volume)) * 0.22;

  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.connect(gain);
  gain.connect(ctx.destination);

  switch (type) {
    case 'hover': {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(520, t0);
      osc.frequency.exponentialRampToValueAtTime(660, t0 + 0.06);
      gain.gain.setValueAtTime(gainScale * 0.28, t0);
      gain.gain.exponentialRampToValueAtTime(0.0008, t0 + 0.08);
      osc.start(t0);
      osc.stop(t0 + 0.09);
      break;
    }
    case 'click': {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(320, t0);
      osc.frequency.exponentialRampToValueAtTime(640, t0 + 0.08);
      gain.gain.setValueAtTime(gainScale * 0.65, t0);
      gain.gain.exponentialRampToValueAtTime(0.0008, t0 + 0.14);
      osc.start(t0);
      osc.stop(t0 + 0.15);
      break;
    }
    case 'surge':
    case 'awaken': {
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(220, t0);
      osc.frequency.exponentialRampToValueAtTime(587.33, t0 + 0.16);
      gain.gain.setValueAtTime(gainScale * 0.55, t0);
      gain.gain.exponentialRampToValueAtTime(0.0008, t0 + 0.28);
      osc.start(t0);
      osc.stop(t0 + 0.3);
      break;
    }
    case 'success': {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(523.25, t0);
      osc.frequency.setValueAtTime(659.25, t0 + 0.08);
      gain.gain.setValueAtTime(gainScale * 0.7, t0);
      gain.gain.exponentialRampToValueAtTime(0.0008, t0 + 0.24);
      osc.start(t0);
      osc.stop(t0 + 0.25);
      break;
    }
    case 'error': {
      osc.type = 'square';
      osc.frequency.setValueAtTime(190, t0);
      osc.frequency.linearRampToValueAtTime(135, t0 + 0.18);
      gain.gain.setValueAtTime(gainScale * 0.45, t0);
      gain.gain.exponentialRampToValueAtTime(0.0008, t0 + 0.22);
      osc.start(t0);
      osc.stop(t0 + 0.23);
      break;
    }
    case 'sleep': {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(380, t0);
      osc.frequency.exponentialRampToValueAtTime(180, t0 + 0.24);
      gain.gain.setValueAtTime(gainScale * 0.35, t0);
      gain.gain.exponentialRampToValueAtTime(0.0008, t0 + 0.26);
      osc.start(t0);
      osc.stop(t0 + 0.27);
      break;
    }
    case 'wake': {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(260, t0);
      osc.frequency.exponentialRampToValueAtTime(520, t0 + 0.14);
      gain.gain.setValueAtTime(gainScale * 0.5, t0);
      gain.gain.exponentialRampToValueAtTime(0.0008, t0 + 0.18);
      osc.start(t0);
      osc.stop(t0 + 0.19);
      break;
    }
  }
}

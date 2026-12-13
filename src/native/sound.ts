import { useUiStore } from '../components/layout/uiStore';

// ============================================================================
// Sons d'ambiance synthétisés (Web Audio) : aucun fichier audio à embarquer.
// Sifflet, clameur de la foule, fanfare de trophée, révélation, cartons.
// ============================================================================

export type SoundId = 'whistle' | 'final-whistle' | 'goal' | 'concede' | 'card' | 'fanfare' | 'reveal' | 'tick';

let ctx: AudioContext | null = null;

function audio(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  ctx ??= new Ctor();
  if (ctx.state === 'suspended') void ctx.resume();
  return ctx;
}

function tone(ac: AudioContext, freq: number, start: number, dur: number, type: OscillatorType = 'sine', gain = 0.12, slideTo?: number): void {
  const osc = ac.createOscillator();
  const g = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, start);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, start + dur);
  g.gain.setValueAtTime(0.0001, start);
  g.gain.exponentialRampToValueAtTime(gain, start + 0.015);
  g.gain.exponentialRampToValueAtTime(0.0001, start + dur);
  osc.connect(g).connect(ac.destination);
  osc.start(start);
  osc.stop(start + dur + 0.05);
}

/** Sifflet : sinus aigu modulé rapidement (roulement de la bille). */
function whistle(ac: AudioContext, start: number, dur: number): void {
  const osc = ac.createOscillator();
  const lfo = ac.createOscillator();
  const lfoGain = ac.createGain();
  const g = ac.createGain();
  osc.frequency.value = 2900;
  lfo.frequency.value = 38;
  lfoGain.gain.value = 140;
  lfo.connect(lfoGain).connect(osc.frequency);
  g.gain.setValueAtTime(0.0001, start);
  g.gain.exponentialRampToValueAtTime(0.07, start + 0.02);
  g.gain.setValueAtTime(0.07, start + dur - 0.05);
  g.gain.exponentialRampToValueAtTime(0.0001, start + dur);
  osc.connect(g).connect(ac.destination);
  osc.start(start);
  lfo.start(start);
  osc.stop(start + dur + 0.05);
  lfo.stop(start + dur + 0.05);
}

/** Clameur de foule : bruit filtré qui enfle puis retombe. */
function crowd(ac: AudioContext, start: number, dur: number, peak = 0.22): void {
  const len = Math.floor(ac.sampleRate * dur);
  const buffer = ac.createBuffer(1, len, ac.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
  const src = ac.createBufferSource();
  src.buffer = buffer;
  const filter = ac.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.value = 900;
  filter.Q.value = 0.6;
  const g = ac.createGain();
  g.gain.setValueAtTime(0.0001, start);
  g.gain.exponentialRampToValueAtTime(peak, start + dur * 0.25);
  g.gain.exponentialRampToValueAtTime(0.0001, start + dur);
  src.connect(filter).connect(g).connect(ac.destination);
  src.start(start);
}

/** Joue un son si l'option « Sons » est activée. */
export function playSound(id: SoundId): void {
  if (!useUiStore.getState().prefs.sound) return;
  const ac = audio();
  if (!ac) return;
  const t = ac.currentTime + 0.02;
  switch (id) {
    case 'whistle':
      whistle(ac, t, 0.35);
      break;
    case 'final-whistle':
      whistle(ac, t, 0.3);
      whistle(ac, t + 0.42, 0.3);
      whistle(ac, t + 0.84, 0.75);
      break;
    case 'goal':
      crowd(ac, t, 2.4, 0.28);
      tone(ac, 523, t + 0.05, 0.18, 'triangle', 0.08);
      tone(ac, 659, t + 0.2, 0.18, 'triangle', 0.08);
      tone(ac, 784, t + 0.35, 0.4, 'triangle', 0.09);
      break;
    case 'concede':
      crowd(ac, t, 1.2, 0.08);
      tone(ac, 330, t, 0.35, 'sine', 0.06, 220);
      break;
    case 'card':
      whistle(ac, t, 0.5);
      break;
    case 'fanfare':
      [523, 659, 784, 1047].forEach((f, i) => tone(ac, f, t + i * 0.13, i === 3 ? 0.7 : 0.16, 'triangle', 0.1));
      crowd(ac, t + 0.3, 2, 0.16);
      break;
    case 'reveal':
      tone(ac, 392, t, 0.12, 'triangle', 0.08);
      tone(ac, 587, t + 0.12, 0.35, 'triangle', 0.09);
      break;
    case 'tick':
      tone(ac, 880, t, 0.06, 'square', 0.03);
      break;
  }
}

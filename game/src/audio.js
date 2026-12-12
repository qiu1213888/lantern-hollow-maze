// All sound in Lantern Hollow is synthesised with WebAudio — no audio files.
// The context is created on the first user gesture (browser autoplay rules),
// every effect is a few oscillators through one master gain, and M or the
// speaker button mutes the lot. A soft two-oscillator pad hums underneath
// once a run starts, like evening air in the hedges.

let ctx = null;
let master = null;
let padNodes = null;
let muted = false;

export function isMuted() {
  return muted;
}

export function setMuted(value) {
  muted = Boolean(value);
  if (master && ctx) {
    master.gain.setTargetAtTime(muted ? 0 : 0.9, ctx.currentTime, 0.03);
  }
  return muted;
}

export function ensureAudio() {
  if (ctx) {
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    return ctx;
  }
  const Factory = window.AudioContext || window.webkitAudioContext;
  if (!Factory) return null;
  try {
    ctx = new Factory();
  } catch {
    return null;
  }
  master = ctx.createGain();
  master.gain.value = muted ? 0 : 0.9;
  master.connect(ctx.destination);
  return ctx;
}

function tone({ freq, endFreq = null, type = 'sine', at = 0, length = 0.18, gain = 0.16 }) {
  if (!ctx || !master) return;
  const start = ctx.currentTime + at;
  const osc = ctx.createOscillator();
  const amp = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, start);
  if (endFreq !== null) osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), start + length);
  amp.gain.setValueAtTime(0, start);
  amp.gain.linearRampToValueAtTime(gain, start + 0.012);
  amp.gain.exponentialRampToValueAtTime(0.0001, start + length);
  osc.connect(amp).connect(master);
  osc.start(start);
  osc.stop(start + length + 0.05);
}

export function playStep() {
  tone({ freq: 320 + Math.random() * 60, endFreq: 210, type: 'triangle', length: 0.07, gain: 0.045 });
}

export function playBump() {
  tone({ freq: 130, endFreq: 82, type: 'square', length: 0.11, gain: 0.07 });
}

export function playShard(collected, total) {
  const base = 660 * Math.pow(2, (collected - 1) / 6);
  tone({ freq: base, length: 0.22, gain: 0.14 });
  tone({ freq: base * 1.25, at: 0.07, length: 0.24, gain: 0.12 });
  tone({ freq: base * 1.5, at: 0.14, length: 0.34, gain: 0.12 });
  if (collected >= total) {
    tone({ freq: base * 2, at: 0.24, length: 0.5, gain: 0.13 });
  }
}

export function playGateOpen() {
  tone({ freq: 196, endFreq: 392, type: 'triangle', length: 0.55, gain: 0.16 });
  tone({ freq: 294, endFreq: 587, type: 'sine', at: 0.1, length: 0.55, gain: 0.12 });
  tone({ freq: 784, at: 0.42, length: 0.4, gain: 0.1 });
}

export function playLevelClear() {
  [523.25, 659.25, 783.99, 1046.5].forEach((freq, i) => {
    tone({ freq, at: i * 0.11, type: 'triangle', length: 0.32, gain: 0.14 });
  });
}

export function playVictory() {
  const line = [523.25, 659.25, 783.99, 1046.5, 783.99, 1046.5, 1318.5];
  line.forEach((freq, i) => {
    tone({ freq, at: i * 0.15, type: 'triangle', length: 0.42, gain: 0.15 });
    tone({ freq: freq / 2, at: i * 0.15, type: 'sine', length: 0.42, gain: 0.07 });
  });
}

export function startAmbience() {
  if (!ctx || !master || padNodes) return;
  const gain = ctx.createGain();
  gain.gain.value = 0;
  gain.gain.setTargetAtTime(0.035, ctx.currentTime, 1.6);
  const low = ctx.createOscillator();
  low.type = 'sine';
  low.frequency.value = 146.83;
  const high = ctx.createOscillator();
  high.type = 'sine';
  high.frequency.value = 220.5;
  const lfo = ctx.createOscillator();
  lfo.frequency.value = 0.07;
  const lfoGain = ctx.createGain();
  lfoGain.gain.value = 0.012;
  lfo.connect(lfoGain).connect(gain.gain);
  low.connect(gain);
  high.connect(gain);
  gain.connect(master);
  low.start();
  high.start();
  lfo.start();
  padNodes = { gain, low, high, lfo };
}

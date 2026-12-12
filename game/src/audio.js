// audio.js — all sound is synthesised with WebAudio; no audio files.
let ctx = null;
let master = null;

export function initAudio() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  ctx = new AC();
  master = ctx.createGain();
  master.gain.value = 0.5;
  master.connect(ctx.destination);
}

function tone(freq, dur, type, vol, slideTo, delay) {
  if (!ctx) return;
  const t0 = ctx.currentTime + (delay || 0);
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type || 'sine';
  osc.frequency.setValueAtTime(freq, t0);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
  gain.gain.setValueAtTime(vol || 0.2, t0);
  gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
  osc.connect(gain); gain.connect(master);
  osc.start(t0); osc.stop(t0 + dur + 0.02);
}

function noise(dur, vol, filterFreq, delay) {
  if (!ctx) return;
  const t0 = ctx.currentTime + (delay || 0);
  const len = Math.floor(ctx.sampleRate * dur);
  const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ctx.createBufferSource(); src.buffer = buffer;
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass'; filter.frequency.value = filterFreq || 900;
  const gain = ctx.createGain(); gain.gain.value = vol || 0.18;
  src.connect(filter); filter.connect(gain); gain.connect(master);
  src.start(t0);
}

export function sfx(name, muted) {
  if (!ctx || muted) return;
  switch (name) {
    case 'step': noise(0.07, 0.05, 700); break;
    case 'splash': noise(0.35, 0.22, 1100); tone(220, 0.25, 'sine', 0.1, 90); break;
    case 'key': tone(1180, 0.16, 'sine', 0.22); tone(1760, 0.28, 'sine', 0.2, null, 0.09); break;
    case 'bubble': tone(500, 0.18, 'sine', 0.16, 980); break;
    case 'valve': tone(140, 0.4, 'sawtooth', 0.1, 80); noise(0.3, 0.08, 500); break;
    case 'current': noise(0.3, 0.14, 1400); break;
    case 'hurt': tone(300, 0.25, 'square', 0.12, 150); break;
    case 'tide': noise(0.8, 0.1, 600); tone(98, 0.8, 'sine', 0.12, 73); break;
    case 'clear': [523, 659, 784].forEach((f, i) => tone(f, 0.3, 'triangle', 0.2, null, i * 0.12)); break;
    case 'win': [523, 659, 784, 1046, 1318].forEach((f, i) => tone(f, 0.45, 'triangle', 0.22, null, i * 0.15)); break;
    default: break;
  }
}

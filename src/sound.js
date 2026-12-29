// All sound is made here from tones and noise, heard in a tiled room. M mutes.
export class Sound {
  constructor() { this.last = {}; this.muted = false; }
  start() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const C = window.AudioContext || window.webkitAudioContext; if (!C) return;
    const c = this.ctx = new C();
    const n = this.noise = c.createBuffer(1, c.sampleRate * 2, c.sampleRate), d = n.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const len = c.sampleRate * 1.5, ir = c.createBuffer(2, len, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) { const b = ir.getChannelData(ch); let y = 0; for (let i = 0; i < len; i++) { const t = i / len; y += (Math.random() * 2 - 1 - y) * (0.7 - t * 0.5); b[i] = y * Math.pow(1 - t, 3.4) * (i < 400 ? i / 400 : 1); } }
    this.out = c.createGain(); this.out.gain.value = this.muted ? 0 : 0.8;
    const lim = c.createDynamicsCompressor(); lim.threshold.value = -14; lim.ratio.value = 6; lim.attack.value = 0.002; lim.release.value = 0.16;
    this.dry = c.createGain(); this.wet = c.createGain(); this.wet.gain.value = 0.26;
    const v = c.createConvolver(); v.buffer = ir; this.dry.connect(lim); this.dry.connect(this.wet); this.wet.connect(v); v.connect(lim); lim.connect(this.out); this.out.connect(c.destination);
    // Cold-store hum
    for (const [f, g] of [[49, 0.03], [98.4, 0.014], [147, 0.005]]) { const o = c.createOscillator(), a = c.createGain(); o.frequency.value = f; a.gain.value = g; o.connect(a); a.connect(lim); o.start(); }
    const drip = () => { if (this.ctx.state === 'running' && !document.hidden) { const f = 900 + Math.random() * 900; this.tone('sine', f, f * 1.7, 0.07, 0.035, Math.random() * 1.6 - 0.8); } setTimeout(drip, 1400 + Math.random() * 4200); };
    drip();
  }
  mute() { this.muted = !this.muted; if (this.out) this.out.gain.setTargetAtTime(this.muted ? 0 : 0.8, this.ctx.currentTime, 0.02); }
  route(gain, pan, t, dur) {
    const c = this.ctx, a = c.createGain(), p = c.createStereoPanner(); a.gain.setValueAtTime(0.0001, t); a.gain.exponentialRampToValueAtTime(Math.max(gain, 0.0002), t + 0.003); a.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    p.pan.value = Math.max(-1, Math.min(1, pan)) * 0.7; a.connect(p); p.connect(this.dry); return a;
  }
  tone(type, f0, f1, dur, gain, pan = 0, wait = 0) {
    const c = this.ctx, t = c.currentTime + wait, o = c.createOscillator(); o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(f1, 1), t + dur); o.connect(this.route(gain, pan, t, dur)); o.start(t); o.stop(t + dur + 0.02); return o;
  }
  hiss(type, f0, f1, q, dur, gain, pan = 0, wait = 0) {
    const c = this.ctx, t = c.currentTime + wait, s = c.createBufferSource(), f = c.createBiquadFilter(); s.buffer = this.noise; f.type = type; f.Q.value = q; f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(Math.max(f1, 20), t + dur); s.connect(f); f.connect(this.route(gain, pan, t, dur)); s.start(t, Math.random()); s.stop(t + dur + 0.02);
  }
  play(name, pan = 0, k = 1) {
    if (!this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime; if (now - (this.last[name] ?? -1) < (GAPS[name] ?? 0.03)) return; this.last[name] = now;
    SOUNDS[name]?.(this, pan, k, 0.94 + Math.random() * 0.12);
  }
}
const GAPS = { splash: 0.05, tick: 0.05, step: 0.06, boing: 0.07, ping: 0.05, clack: 0.06, whoosh: 0.1 };
const blow = (s, p, r, dur, depth) => { const o = s.tone('sawtooth', 210 * r * depth, 70 * depth, dur, 0.13, p), l = s.ctx.createOscillator(), g = s.ctx.createGain(); l.type = 'square'; l.frequency.setValueAtTime(34, s.ctx.currentTime); l.frequency.linearRampToValueAtTime(13, s.ctx.currentTime + dur); g.gain.value = 75 * depth; l.connect(g); g.connect(o.frequency); l.start(); l.stop(s.ctx.currentTime + dur); s.hiss('bandpass', 1900, 500, 1.2, dur, 0.17, p); };
const SOUNDS = {
  shot: (s, p, k, r) => { s.tone('sine', 175 * r, 42, 0.2, 0.6, p); s.hiss('lowpass', 5200, 260, 0.7, 0.2, 0.5, p); s.tone('triangle', 1250 * r, 830, 0.13, 0.05, p); },
  thump: (s, p, k, r) => { s.tone('sine', 240 * r, 80, 0.09, 0.3, p); s.hiss('bandpass', 1400, 500, 1, 0.06, 0.2, p); },
  crate: (s, p, k, r) => { s.tone('square', 190 * r, 105, 0.07, 0.09, p); s.hiss('bandpass', 900, 500, 2, 0.08, 0.3, p); },
  foam: (s, p) => { s.hiss('highpass', 2600, 5200, 0.8, 0.16, 0.22, p); s.hiss('bandpass', 700, 400, 1, 0.06, 0.2, p); },
  duck: (s, p, k, r) => { s.tone('sine', 420 * r, 150, 0.1, 0.2, p); s.tone('triangle', 1900 * r, 1500, 0.05, 0.12, p, 0.06); },
  clack: (s, p, k, r) => { s.tone('triangle', 1500 * r, 1050, 0.05, 0.22 * k, p); s.tone('sine', 640 * r, 480, 0.06, 0.16 * k, p); },
  knock: (s, p, k, r) => { s.tone('triangle', 980 * r, 700, 0.07, 0.34, p); s.tone('sine', 330 * r, 190, 0.12, 0.3, p); },
  crack: (s, p, k, r) => { for (let i = 0; i < 4; i++) s.hiss('bandpass', 2600 - i * 420, 900, 3, 0.05, 0.3, p, i * 0.022); s.tone('sine', 300 * r, 70, 0.16, 0.3, p); s.hiss('lowpass', 1600, 300, 0.7, 0.3, 0.22, p, 0.03); },
  pop: (s, p, k, r) => s.tone('sine', (300 + k * 520) * r, (620 + k * 900) * r, 0.055, 0.24, p),
  boing: (s, p, k, r) => { s.tone('sine', 170 * r, 330 * r, 0.09, 0.2 * k, p); s.tone('sine', 330 * r, 210 * r, 0.12, 0.13 * k, p, 0.08); },
  inflate: (s, p, k, r) => { s.tone('triangle', 130 * r, 460 * r, 0.42, 0.14, p); s.hiss('bandpass', 400, 1900, 2, 0.4, 0.14, p); },
  deflate: (s, p) => s.hiss('bandpass', 1900, 420, 2, 0.5, 0.12, p),
  whoosh: (s, p, k, r) => blow(s, p, r, 1.3, 1), 'whoosh-big': (s, p, k, r) => blow(s, p, r, 2.4, 0.55),
  hop: (s, p, k, r) => s.tone('sine', 190 * r, 300 * r, 0.06, 0.05, p),
  flop: (s, p, k, r) => { s.hiss('lowpass', 1300, 300, 1, 0.08, 0.16, p); s.tone('sine', 130 * r, 75, 0.07, 0.12, p); },
  thud: (s, p) => { s.tone('sine', 88, 34, 0.32, 0.6, p); s.hiss('lowpass', 900, 160, 0.8, 0.25, 0.35, p); },
  land: (s, p) => { s.hiss('lowpass', 1500, 260, 0.8, 0.13, 0.22, p); s.tone('sine', 150, 70, 0.1, 0.16, p); },
  ice: (s, p, k, r) => { for (let i = 0; i < 6; i++) s.tone('triangle', (2100 + Math.random() * 2600) * r, 1900, 0.045, 0.07, p, i * 0.024 + Math.random() * 0.02); s.hiss('highpass', 3000, 1800, 0.7, 0.2, 0.13, p); },
  drain: (s, p, k, r) => { s.tone('square', 420 * r, 380, 0.09, 0.05, p); s.tone('sine', 96, 240, 0.4, 0.26, p); s.hiss('lowpass', 500, 1800, 2, 0.45, 0.24, p); },
  slap: (s, p, k, r) => { s.hiss('bandpass', 1700 * r, 700, 1.2, 0.07, 0.3, p); s.tone('sine', 260 * r, 120, 0.07, 0.16, p); },
  ping: (s, p, k, r) => { s.tone('sine', 2350 * r, 2300 * r, 0.24, 0.13, p); s.tone('sine', 3760 * r, 3700 * r, 0.12, 0.05, p); },
  tick: (s, p, k, r) => s.tone('sine', 2900 * r, 2400 * r, 0.03, 0.07 * k, p),
  clap: (s, p, k, r) => { for (const w of [0, 0.23]) { s.tone('triangle', 1150 * r, 760, 0.04, 0.2, p, w); s.hiss('bandpass', 1200, 700, 2, 0.04, 0.14, p, w); } },
  creak: (s, p, k, r) => s.tone('sawtooth', 165 * r, 330 * r, 0.42, 0.035, p),
  spit: (s, p, k, r) => { s.tone('sine', 900 * r, 330 * r, 0.09, 0.2, p); s.hiss('bandpass', 2400, 900, 1.5, 0.05, 0.12, p); },
  step: (s, p, k, r) => s.hiss('bandpass', 1500 * r, 900, 1.6, 0.03, 0.045, p),
  hurt: (s, p, k, r) => { s.tone('square', 1280 * r, 1980 * r, 0.07, 0.075, p); s.tone('square', 1900 * r, 980 * r, 0.12, 0.065, p, 0.07); s.hiss('bandpass', 2600, 1300, 3, 0.16, 0.26, p); },
  knit: (s) => [523, 659, 784, 1047].forEach((f, i) => s.tone('triangle', f, f, 0.16, 0.12, 0, i * 0.055)),
  clear: (s) => [392, 523, 659].forEach((f, i) => { s.tone('triangle', f, f, 0.3, 0.09, 0, i * 0.09); s.tone('sine', f * 2, f * 2, 0.2, 0.03, 0, i * 0.09); }),
  sold: (s) => { [330, 262, 196].forEach((f, i) => s.tone('triangle', f, f * 0.97, 0.34, 0.13, 0, i * 0.2)); },
  board: (s, p) => { s.tone('square', 210, 120, 0.07, 0.22, p); s.hiss('bandpass', 1300, 400, 1.2, 0.1, 0.5, p); s.tone('sine', 130, 55, 0.2, 0.4, p); },
};

// All sound is made here from tones and noise. Every room has its own echo and its own background. M mutes.
import { Music } from './music.js';

/** Echo of each room: how long, how bright, how strong. */
const ECHO = [{ s: 1.5, bright: 0.62, wet: 0.24 }, { s: 2.1, bright: 0.4, wet: 0.22 }, { s: 3.6, bright: 0.8, wet: 0.36 }, { s: 4.2, bright: 0.26, wet: 0.4 }];

export class Sound {
  constructor() { this.last = {}; this.muted = false; this.zone = -1; }
  /** The clock: the sound card's own, or a set time when a film is being rendered. */
  get now() { return this.clock ?? this.ctx.currentTime; }
  start() {
    if (this.ctx) { if (this.ctx.state === 'suspended' && !document.hidden) this.ctx.resume(); return; }
    const C = window.AudioContext || window.webkitAudioContext; if (!C) return;
    this.build(new C());
    document.addEventListener('visibilitychange', () => (document.hidden ? this.ctx.suspend() : this.ctx.resume()));
  }
  build(c) {
    this.ctx = c; const gain = (v, to) => { const g = c.createGain(); g.gain.value = v; if (to) g.connect(to); return g; };
    const n = this.noise = c.createBuffer(1, c.sampleRate * 2, c.sampleRate), d = n.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    this.out = gain(this.muted ? 0 : 0.9, c.destination);
    const lim = c.createDynamicsCompressor(); lim.threshold.value = -5; lim.knee.value = 4; lim.ratio.value = 16; lim.attack.value = 0.001; lim.release.value = 0.12; lim.connect(this.out);
    const glue = c.createDynamicsCompressor(); glue.threshold.value = -18; glue.ratio.value = 4; glue.attack.value = 0.003; glue.release.value = 0.18; glue.connect(lim);
    this.dry = gain(0.85, glue); this.send = gain(1); this.dry.connect(this.send);
    this.band = gain(0.72, lim);
    this.echoes = ECHO.map((e) => {
      const len = Math.ceil(c.sampleRate * e.s), ir = c.createBuffer(2, len, c.sampleRate);
      for (let ch = 0; ch < 2; ch++) { const b = ir.getChannelData(ch); let y = 0; for (let i = 0; i < len; i++) { const t = i / len; y += (Math.random() * 2 - 1 - y) * e.bright * (1 - t * 0.75); b[i] = y * (1 - t) ** 3.6 * Math.min(1, i / 300) * (1 + (i < 3000 && Math.random() < 0.002 ? 6 : 0)); } }
      const v = c.createConvolver(), g = gain(0), w = gain(e.wet, lim); v.buffer = ir; this.send.connect(g); g.connect(v); v.connect(w); return g;
    });
    this.beds = [0, 1, 2, 3].map((i) => this.bed(i, gain(0, lim), gain));
    this.music = new Music(this); this.spark = 0;
  }
  /** What a room sounds like when nothing happens. */
  bed(i, to, gain) {
    const c = this.ctx, hum = (type, f, g, cut) => { const o = c.createOscillator(); o.type = type; o.frequency.value = f; let e = gain(g, to); if (cut) { const l = c.createBiquadFilter(); l.frequency.value = cut; l.connect(e); e = l; } o.connect(e); o.start(); return o; };
    const air = (type, f, q, g, sway = 0, rate = 0.1) => { const s = c.createBufferSource(), l = c.createBiquadFilter(); s.buffer = this.noise; s.loop = true; l.type = type; l.frequency.value = f; l.Q.value = q; s.connect(l); l.connect(gain(g, to)); s.start(); if (sway) { const o = c.createOscillator(); o.frequency.value = rate; o.connect(gain(sway, l.frequency)); o.start(); } };
    if (i === 0) { hum('sine', 49, 0.03); hum('sine', 98.4, 0.014); hum('sine', 147, 0.005); air('lowpass', 420, 0.5, 0.012); }
    if (i === 1) {
      hum('sawtooth', 55, 0.05, 190); hum('sawtooth', 55.6, 0.04, 160); air('bandpass', 700, 0.8, 0.012, 200, 1.7);
      // Slats of the belt going over the roller
      const sr = c.sampleRate, b = c.createBuffer(1, sr * 2, sr), d = b.getChannelData(0); for (let k = 0; k < 8; k++) { const at = Math.floor((k * 0.25 + (k % 3) * 0.008) * sr); for (let j = 0; j < sr * 0.05; j++) d[at + j] += (Math.random() * 2 - 1) * Math.exp(-j / (sr * 0.008)) * (k % 4 ? 0.5 : 0.9); }
      const s = c.createBufferSource(), l = c.createBiquadFilter(); s.buffer = b; s.loop = true; l.type = 'bandpass'; l.frequency.value = 1100; l.Q.value = 1.5; s.connect(l); l.connect(gain(0.07, to)); s.start();
    }
    if (i === 2) { air('bandpass', 420, 3, 0.1, 170, 0.07); air('bandpass', 1250, 6, 0.03, 420, 0.11); hum('sine', 61, 0.02); }
    if (i === 3) { hum('sine', 36.7, 0.035); hum('sine', 37.4, 0.03); hum('triangle', 55, 0.03); hum('sawtooth', 73.6, 0.03, 260); air('lowpass', 260, 1.5, 0.09, 110, 0.13); air('bandpass', 900, 2, 0.012, 300, 0.31); }
    return to;
  }
  mute() { this.muted = !this.muted; if (this.out) this.out.gain.setTargetAtTime(this.muted ? 0 : 0.9, this.ctx.currentTime, 0.02); }
  get live() { return this.ctx && (this.clock !== undefined || this.ctx.state === 'running'); }

  /** Called every frame with what is going on: which room, how hot the fight is, the boss, the end. */
  mood(m) {
    if (!this.live) return;
    const t = this.now;
    if (m.zone !== this.zone) { this.zone = m.zone; this.echoes.forEach((g, i) => g.gain.setTargetAtTime(i === m.zone ? 1 : 0, t, 0.25)); this.beds.forEach((g, i) => g.gain.setTargetAtTime(i === m.zone ? 1 : 0, t, 0.5)); this.spark = t + 1; }
    if (t > this.spark) {
      this.spark = t + 1.2 + Math.random() * [4, 5, 5, 3][m.zone]; const p = Math.random() * 1.8 - 0.9, r = Math.random();
      if (m.zone === 1) { if (r < 0.6) this.modes([311, 742, 1190], 0.5, 0.02, p); else this.hiss('bandpass', 2600, 1500, 1, 0.5, 0.018, p, 0, 0.1); }
      else if (m.zone === 2 && r < 0.6) { const f = 240 + r * 500; this.tone('sine', f * 1.5, f * 0.7, 1.1, 0.03, p, 0, 0.3); this.tone('sine', f * 2.31, f * 1.1, 0.7, 0.014, p, 0.1, 0.2); }
      else if (m.zone === 3 && r < 0.5) for (let i = 0; i < 4; i++) this.tone('sine', 120 + 60 * i, 260 + 90 * i, 0.09, 0.05, p, i * 0.1 + Math.random() * 0.05);
      else { const f = 900 + Math.random() * 900; this.tone('sine', f, f * 1.7, 0.07, 0.035, p); }
    }
    this.music.update(t, m);
  }

  // ---- Building blocks ----
  route(gain, pan, t, dur, attack = 0.003) {
    const c = this.ctx, a = c.createGain(), p = c.createStereoPanner(); a.gain.setValueAtTime(0.0001, t); a.gain.exponentialRampToValueAtTime(Math.max(gain, 0.0002), t + attack); a.gain.exponentialRampToValueAtTime(0.0001, t + Math.max(dur, attack + 0.01));
    p.pan.value = Math.max(-1, Math.min(1, pan)) * 0.7; a.connect(p); p.connect(this.dry); return a;
  }
  tone(type, f0, f1, dur, gain, pan = 0, wait = 0, attack) {
    const c = this.ctx, t = this.now + wait, o = c.createOscillator(); o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(f1, 1), t + dur); o.connect(this.route(gain, pan, t, dur, attack)); o.start(t); o.stop(t + dur + 0.02); return o;
  }
  hiss(type, f0, f1, q, dur, gain, pan = 0, wait = 0, attack) {
    const c = this.ctx, t = this.now + wait, s = c.createBufferSource(), f = c.createBiquadFilter(); s.buffer = this.noise; s.loop = true; f.type = type; f.Q.value = q; f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(Math.max(f1, 20), t + dur); s.connect(f); f.connect(this.route(gain, pan, t, dur, attack)); s.start(t, Math.random()); s.stop(t + dur + 0.02);
  }
  /** Something hard that rings: a few pitches that do not quite agree. */
  modes(list, dur, gain, pan = 0, wait = 0) { list.forEach((f, i) => this.tone(i ? 'sine' : 'triangle', f, f * 0.995, dur / (1 + i * 0.45), gain / (1 + i * 0.6), pan, wait)); }
  /** A throat: a buzzing pitch through two resonances. `path` is [time, pitch] pairs, `mouth` the resonances from start to end. */
  voice(path, mouth, dur, gain, pan = 0, { rough = 0, rate = 28, wait = 0, attack = 0.02, type = 'sawtooth' } = {}) {
    const c = this.ctx, t = this.now + wait, o = c.createOscillator(), a = this.route(gain, pan, t, dur, attack); o.type = type;
    path.forEach(([at, f], i) => (i ? o.frequency.exponentialRampToValueAtTime(f, t + at) : o.frequency.setValueAtTime(f, t)));
    for (const [f0, f1, q] of mouth) { const b = c.createBiquadFilter(); b.type = 'bandpass'; b.Q.value = q; b.frequency.setValueAtTime(f0, t); b.frequency.exponentialRampToValueAtTime(f1, t + dur * 0.7); o.connect(b); b.connect(a); }
    if (rough) { const l = c.createOscillator(), g = c.createGain(); l.type = 'square'; l.frequency.setValueAtTime(rate, t); l.frequency.linearRampToValueAtTime(rate * 0.7, t + dur); g.gain.value = path[0][1] * rough; l.connect(g); g.connect(o.frequency); l.start(t); l.stop(t + dur); }
    o.start(t); o.stop(t + dur + 0.02);
  }
  play(name, pan = 0, k = 1) {
    if (!this.live) return;
    const now = this.now; if (now - (this.last[name] ?? -1) < (GAPS[name] ?? 0.03)) return; this.last[name] = now;
    SOUNDS[name]?.(this, pan, k, 0.94 + Math.random() * 0.12);
    const d = DUCK[name]; if (d) { const g = this.band.gain; g.cancelScheduledValues(now); g.setTargetAtTime(0.72 * d[0], now, 0.02); g.setTargetAtTime(0.72, now + d[1], 0.3); }
  }
}
const GAPS = { splash: 0.05, tick: 0.05, step: 0.06, boing: 0.07, ping: 0.05, clack: 0.06, whoosh: 0.1, patter: 0.045, stomp: 0.07, gasp: 0.4, yelp: 0.07, thump: 0.045, chink: 0.05, foam: 0.05, thud: 0.06, squelch: 0.06 };
/** Big moments push the band back: how far, and for how long. */
const DUCK = { roar: [0.3, 1.1], slam: [0.45, 0.25], hurt: [0.5, 0.35], gulp: [0.4, 0.6], inhale: [0.6, 2.4], 'whoosh-big': [0.6, 1], won: [0.2, 2] };
const blow = (s, p, r, dur, depth) => { const o = s.tone('sawtooth', 210 * r * depth, 70 * depth, dur, 0.13, p), l = s.ctx.createOscillator(), g = s.ctx.createGain(), t = s.now; l.type = 'square'; l.frequency.setValueAtTime(34, t); l.frequency.linearRampToValueAtTime(13, t + dur); g.gain.value = 75 * depth; l.connect(g); g.connect(o.frequency); l.start(t); l.stop(t + dur); s.hiss('bandpass', 1900, 500, 1.2, dur, 0.17, p); };
const bubbles = (s, p, n, f, gap, g) => { for (let i = 0; i < n; i++) { const q = f * (0.7 + Math.random() * 0.8); s.tone('sine', q, q * 1.9, 0.07 + Math.random() * 0.05, g, p + Math.random() * 0.4 - 0.2, i * gap + Math.random() * gap * 0.6); } };
const SOUNDS = {
  shot: (s, p, k, r) => {
    s.tone('sine', 190 * r, 40, 0.21, 0.6, p); s.hiss('highpass', 2600, 1400, 0.6, 0.022, 0.4, p); s.hiss('lowpass', 4800, 240, 0.7, 0.2, 0.46, p);
    s.hiss('bandpass', 640 * r, 560 * r, 11, 0.16, 0.6, p); s.tone('triangle', 1250 * r, 830, 0.11, 0.045, p);              // the barrel is a pipe, so it honks a little
    if (Math.random() < 0.6) s.modes([4300 * r, 6900 * r], 0.09, 0.022, p + 0.15, 0.36 + Math.random() * 0.12);                // the casing lands
  },
  thump: (s, p, k, r) => { s.tone('sine', 240 * r, 74, 0.1, 0.32 * k, p); s.hiss('bandpass', 1400, 420, 1, 0.07, 0.24 * k, p); s.hiss('bandpass', 520 * r, 900, 5, 0.09, 0.14 * k, p, 0.015); },
  crate: (s, p, k, r) => { s.tone('square', 190 * r, 105, 0.07, 0.12, p); s.modes([412 * r, 933 * r], 0.1, 0.13, p); s.hiss('bandpass', 900, 500, 2, 0.08, 0.42, p); },
  drum: (s, p, k, r) => { s.modes([142 * r, 291 * r, 407 * r, 668 * r, 1130 * r], 0.7, 0.2, p); s.hiss('bandpass', 1900, 900, 1, 0.05, 0.26, p); },
  chink: (s, p, k, r) => { s.modes([2350 * r, 3870 * r, 5600 * r], 0.13, 0.08, p); s.hiss('highpass', 4200, 3000, 0.8, 0.07, 0.16, p); },
  foam: (s, p) => { s.hiss('highpass', 2600, 5200, 0.8, 0.16, 0.2, p); s.hiss('bandpass', 700, 400, 1, 0.06, 0.2, p); },
  clack: (s, p, k, r) => { s.modes([1210 * r, 2140 * r], 0.06, 0.2 * k, p); s.tone('sine', 520 * r, 380, 0.06, 0.18 * k, p); },
  knock: (s, p, k, r) => { s.tone('triangle', 780 * r, 520, 0.07, 0.3, p); s.tone('sine', 330 * r, 150, 0.14, 0.34, p); s.hiss('bandpass', 1800, 700, 1.4, 0.05, 0.2, p); s.hiss('bandpass', 700, 1500, 4, 0.1, 0.12, p, 0.02); },
  crack: (s, p, k, r) => { for (let i = 0; i < 4; i++) s.hiss('bandpass', 2900 - i * 420, 900, 3, 0.05, 0.3 * k, p, i * 0.022); s.tone('sine', 300 * r, 64, 0.16, 0.32 * k, p); s.hiss('lowpass', 1600, 300, 0.7, 0.3, 0.2 * k, p, 0.03); },
  pop: (s, p, k, r) => { s.tone('sine', (300 + k * 520) * r, (620 + k * 900) * r, 0.055, 0.24, p); s.hiss('bandpass', 1500, 3200, 2, 0.03, 0.1, p); },
  boing: (s, p, k, r) => { s.tone('sine', 170 * r, 330 * r, 0.09, 0.2 * k, p); s.tone('sine', 330 * r, 210 * r, 0.12, 0.13 * k, p, 0.08); },
  inflate: (s, p, k, r) => { s.tone('triangle', 130 * r, 460 * r, 0.42, 0.14, p); s.hiss('bandpass', 400, 1900, 2, 0.4, 0.14, p); s.voice([[0, 180 * r], [0.4, 420 * r]], [[600, 1400, 6]], 0.4, 0.18, p); },
  deflate: (s, p) => s.hiss('bandpass', 1900, 420, 2, 0.5, 0.2, p),
  whoosh: (s, p, k, r) => blow(s, p, r, 1.3, 1), 'whoosh-big': (s, p, k, r) => { blow(s, p, r, 2.4, 0.55); s.tone('sine', 90, 30, 0.7, 0.5, p); },
  hop: (s, p, k, r) => s.tone('sine', 190 * r, 300 * r, 0.06, 0.05, p),
  flop: (s, p, k, r) => { s.hiss('lowpass', 1300, 300, 1, 0.08, 0.16, p); s.tone('sine', 130 * r, 75, 0.07, 0.12, p); },
  thud: (s, p) => { s.tone('sine', 92, 32, 0.36, 0.6, p); s.hiss('lowpass', 900, 140, 0.8, 0.26, 0.36, p); },
  land: (s, p) => { s.hiss('lowpass', 1500, 260, 0.8, 0.13, 0.22, p); s.tone('sine', 150, 66, 0.11, 0.18, p); s.hiss('bandpass', 500, 1200, 3, 0.09, 0.1, p, 0.02); },
  ice: (s, p, k, r) => { for (let i = 0; i < 7; i++) s.tone('triangle', (2100 + Math.random() * 2600) * r, 1900, 0.05, 0.065, p + Math.random() * 0.4 - 0.2, i * 0.024 + Math.random() * 0.02); s.hiss('highpass', 3000, 1800, 0.7, 0.2, 0.13, p); s.tone('sine', 140, 70, 0.12, 0.16, p); },
  drain: (s, p, k, r) => { s.modes([213 * r, 527 * r, 818 * r, 1346 * r], 0.55, 0.12, p); s.tone('sine', 96, 240, 0.4, 0.26, p); s.hiss('lowpass', 500, 1800, 2, 0.45, 0.24, p); bubbles(s, p, 4, 240, 0.08, 0.1); },
  slap: (s, p, k, r) => { s.hiss('bandpass', 1700 * r, 700, 1.2, 0.07, 0.3, p); s.tone('sine', 260 * r, 120, 0.07, 0.16, p); },
  ping: (s, p, k, r) => s.modes([1480 * r, 2350 * r, 3760 * r], 0.26, 0.12, p),
  tick: (s, p, k, r) => s.tone('sine', 2900 * r, 2400 * r, 0.03, 0.07 * k, p),
  clap: (s, p, k, r) => { for (const w of [0, 0.23]) { s.tone('triangle', 1150 * r, 760, 0.04, 0.2, p, w); s.hiss('bandpass', 1200, 700, 2, 0.04, 0.14, p, w); } },
  creak: (s, p, k, r) => { s.voice([[0, 95 * r], [0.25, 150 * r], [0.45, 120 * r]], [[700, 1100, 9], [1900, 1500, 9]], 0.45, 0.9, p, { rough: 0.12, rate: 47, attack: 0.08 }); },
  spit: (s, p, k, r) => { s.tone('sine', 900 * r, 330 * r, 0.09, 0.2, p); s.hiss('bandpass', 2400, 900, 1.5, 0.06, 0.14, p); if (k >= 1) bubbles(s, p, 3, 300, 0.05, 0.12); },
  step: (s, p, k, r) => { s.hiss('bandpass', 1500 * r, 900, 1.6, 0.03, 0.045, p); s.tone('sine', 210 * r, 120, 0.03, 0.03, p); },
  patter: (s, p, k, r) => { s.hiss('bandpass', 1100 * r, 600, 2, 0.025, 0.05, p); s.tone('sine', 330 * r, 190, 0.03, 0.035, p); },
  stomp: (s, p, k, r) => { s.tone('sine', 120 * r, 48, 0.13, 0.26 * k, p); s.hiss('lowpass', 700, 200, 0.8, 0.09, 0.16 * k, p); },
  yelp: (s, p, k, r) => { const f = (330 + Math.random() * 260) * r; s.voice([[0, f], [0.05, f * 1.7], [0.17, f * 0.8]], [[750, 1250, 5], [2100, 1700, 7]], 0.18, 1.5 * k, p, { attack: 0.008 }); },
  grate: (s, p, k, r) => { s.modes([213 * r, 527 * r, 818 * r, 1346 * r, 2210 * r], 0.8 * Math.max(k, 0.5), 0.2 * k, p); s.hiss('bandpass', 2100, 1200, 1.3, 0.14, 0.26 * k, p); s.tone('sine', 100, 46, 0.16, 0.3 * k, p); },
  growl: (s, p, k, r) => s.voice([[0, 74 * r], [0.3, 98 * r], [0.9, 62 * r]], [[420, 620, 3], [1150, 850, 5]], 0.95, 0.85, p, { rough: 0.3, rate: 31, attack: 0.09 }),
  rush: (s, p, k, r) => { s.voice([[0, 88 * r], [0.35, 172 * r]], [[500, 1100, 3], [1300, 2100, 5]], 0.45, 1.3, p, { rough: 0.25, rate: 37 }); s.hiss('bandpass', 380, 1700, 1, 0.5, 0.26, p, 0, 0.2); },
  gasp: (s, p, k, r) => { s.hiss('bandpass', 900 * r, 2700, 3, 0.24, 0.12, p, 0, 0.14); s.voice([[0, 190 * r], [0.2, 330 * r]], [[900, 1700, 8]], 0.22, 0.5, p, { attack: 0.1 }); },
  shiver: (s, p, k, r) => { for (let i = 0; i < 9; i++) s.tone('sine', (3300 - i * 260) * r, (2900 - i * 260) * r, 0.16, 0.05, p + (i % 3 - 1) * 0.3, i * 0.045); s.voice([[0, 520 * r], [0.2, 610 * r], [0.75, 130 * r]], [[900, 500, 5], [2300, 1300, 7]], 0.8, 0.5, p, { rough: 0.16, rate: 15 }); },
  roar: (s, p) => {
    for (const [f, d] of [[52, 0.5], [67, 0.4], [104, 0.22]]) s.voice([[0, f * 0.8], [0.35, f * 1.35], [1.8, f * 0.62]], [[330, 560, 2.2], [880, 640, 3.5], [2300, 1500, 5]], 1.95, d * 2.1, p, { rough: 0.32, rate: 27 + f / 9, attack: 0.14 });
    s.hiss('bandpass', 420, 900, 0.9, 1.7, 0.3, p, 0, 0.2); s.tone('sine', 60, 27, 1.6, 0.6, p, 0, 0.1);
  },
  squelch: (s, p, k, r) => { s.hiss('bandpass', 620 * r, 1900, 4, 0.1, 0.34 * k, p); s.hiss('bandpass', 1500, 380, 3, 0.13, 0.24 * k, p, 0.05); s.tone('sine', 210 * r, 78, 0.14, 0.34 * k, p); },
  gulp: (s, p) => { s.tone('sine', 86, 380, 0.16, 0.6, p); s.tone('sine', 300, 52, 0.34, 0.6, p, 0.17); s.hiss('bandpass', 500, 1500, 4, 0.2, 0.36, p, 0.12); s.voice([[0, 60], [0.5, 120], [1.1, 58]], [[500, 300, 3], [1000, 700, 4]], 1.2, 0.9, p, { rough: 0.35, wait: 0.45 }); },
  slam: (s, p, k, r) => { s.tone('sine', 86 * r, 25, 0.62, 0.85, p); s.hiss('lowpass', 1900, 90, 0.8, 0.4, 0.62, p); s.hiss('highpass', 1800, 900, 0.7, 0.05, 0.3, p); for (let i = 0; i < 7; i++) s.hiss('bandpass', 900 + Math.random() * 1600, 700, 5, 0.05, 0.14, p + Math.random() - 0.5, 0.1 + Math.random() * 0.4); },
  inhale: (s, p) => { s.hiss('bandpass', 260, 1500, 1.4, 3.1, 0.42, p, 0, 1.4); s.hiss('bandpass', 700, 3200, 4, 3, 0.12, p, 0, 1.8); s.voice([[0, 44], [3, 71]], [[260, 600, 3]], 3.1, 0.7, p, { rough: 0.2, rate: 19, attack: 1 }); },
  glug: (s, p) => { bubbles(s, p, 22, 150, 0.085, 0.22); s.tone('sine', 70, 28, 1.6, 0.5, p); s.hiss('lowpass', 900, 120, 1, 1.4, 0.34, p, 0, 0.1); },
  shutter: (s, p, k, r) => { for (let i = 0; i < 17; i++) { const w = i * 0.066 + Math.random() * 0.012; s.hiss('bandpass', 1500 + (i % 3) * 420, 900, 3, 0.05, 0.2, p, w); s.tone('triangle', (340 + (i % 2) * 70) * r, 260, 0.04, 0.08, p, w); } s.voice([[0, 46], [0.25, 72], [1.1, 68]], [[300, 420, 2]], 1.2, 0.4, p, { attack: 0.08 }); s.tone('sine', 95, 36, 0.3, 0.5, p, 1.12); s.modes([190, 433, 702], 0.6, 0.14, p, 1.12); },
  lamp: (s, p, k, r) => { s.hiss('bandpass', 1700, 900, 2, 0.03, 0.42 * k, p); s.tone('sine', 150 * r, 52, 0.16, 0.42 * k, p); s.modes([610 * r, 1520 * r], 0.3, 0.05 * k, p); s.tone('sawtooth', 100, 100, 0.42, 0.028, p, 0.02); },
  hurt: (s, p, k, r) => { s.voice([[0, 980 * r], [0.06, 1750 * r], [0.2, 820 * r]], [[1700, 2300, 4], [3600, 3000, 6]], 0.22, 0.55, p, { attack: 0.005 }); s.tone('sine', 170, 50, 0.2, 0.5, p); s.hiss('bandpass', 2600, 1300, 3, 0.16, 0.24, p); s.hiss('highpass', 3800, 5200, 0.8, 0.1, 0.1, p, 0.05); },
  knit: (s) => [523, 659, 784, 1047, 1319].forEach((f, i) => { s.tone('triangle', f, f, 0.24, 0.11, i * 0.12 - 0.24, i * 0.06); s.tone('sine', f * 2, f * 2, 0.32, 0.035, 0.24 - i * 0.12, i * 0.06); }),
  clear: (s) => [392, 523, 659].forEach((f, i) => { s.tone('triangle', f, f, 0.34, 0.09, 0, i * 0.09); s.tone('sine', f * 2, f * 2, 0.24, 0.03, 0, i * 0.09); }),
  sold: (s) => { [330, 262, 196].forEach((f, i) => { s.tone('triangle', f, f * 0.95, 0.42, 0.13, 0, 0.5 + i * 0.24); s.tone('sine', f / 2, f * 0.47, 0.4, 0.1, 0, 0.5 + i * 0.24); }); },
  won: (s) => { [220, 277.2, 329.6, 440, 554.4, 659.3, 880].forEach((f, i) => { s.tone('triangle', f, f, 1.6 - i * 0.12, 0.12, i * 0.16 - 0.5, 0.1 + i * 0.085, 0.01); s.tone('sine', f * 2, f * 2, 1.1, 0.035, 0.5 - i * 0.16, 0.1 + i * 0.085); }); s.hiss('highpass', 5200, 7800, 0.6, 1.5, 0.06, 0, 0.7, 0.25); },
  board: (s, p) => { s.tone('square', 210, 120, 0.07, 0.2, p); s.hiss('bandpass', 1300, 400, 1.2, 0.1, 0.5, p); s.tone('sine', 130, 50, 0.24, 0.45, p); s.modes([356, 845], 0.12, 0.12, p); },
};

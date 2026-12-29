// The soundtrack: a sly little cumbia that is played live by the game, bar by bar.
// Each room has its own tune. Fighting brings in more of the band, and the boss gets the market's tune back in a much worse mood.
const hz = (m) => 440 * 2 ** ((m - 69) / 12), AHEAD = 0.14;

// Chords as steps from the root of the key: home, the tense one, the sad one, and the crooked neighbour.
const MINOR = [0, 3, 7], FIVE = [-5, -1, 2, 5], FOUR = [0, 5, 8], FLAT = [1, 5, 8], THREE = [-2, 3, 7], SIX = [-4, 0, 3], BENT = [0, 3, 6];

// Tunes: for each bar, [sixteenth, step from the root, length in sixteenths].
const SLY = [
  [[0, 7, 2], [2, 12, 1], [3, 14, 1], [4, 15, 4], [8, 14, 2], [10, 12, 2], [12, 11, 2], [14, 12, 2]],
  [[0, 7, 6], [6, 6, 1], [7, 7, 1], [8, 8, 2], [10, 7, 2], [12, 3, 2], [14, 7, 2]],
  [[0, 17, 3], [3, 15, 1], [4, 14, 4], [8, 11, 2], [10, 14, 2], [12, 17, 2], [14, 15, 2]],
  [[0, 14, 7], [8, 7, 2], [10, 8, 2], [12, 11, 2], [14, 14, 2]],
  [[0, 15, 2], [2, 15, 1], [3, 14, 1], [4, 12, 4], [8, 7, 2], [10, 12, 2], [12, 15, 2], [14, 19, 2]],
  [[0, 20, 6], [6, 19, 2], [8, 17, 2], [10, 12, 2], [12, 17, 2], [14, 20, 2]],
  [[0, 19, 3], [3, 17, 1], [4, 14, 2], [6, 11, 2], [8, 14, 2], [10, 15, 1], [11, 14, 1], [12, 11, 2], [14, 7, 2]],
  [[0, 12, 8], [12, 7, 1], [13, 8, 1], [14, 11, 2]],
];
const MACHINE = [
  [[0, 12, 2], [2, 12, 1], [3, 15, 1], [4, 17, 2], [6, 18, 1], [7, 19, 5], [12, 22, 2], [14, 19, 2]],
  [[0, 20, 3], [3, 19, 1], [4, 17, 2], [6, 13, 2], [8, 13, 2], [10, 17, 2], [12, 20, 2], [14, 17, 2]],
  [[0, 19, 3], [3, 18, 1], [4, 17, 2], [6, 15, 2], [8, 12, 7]],
  [[0, 13, 4], [4, 17, 2], [6, 20, 2], [8, 25, 4], [12, 24, 4]],
  [[0, 24, 2], [2, 24, 1], [3, 22, 1], [4, 20, 4], [8, 17, 2], [10, 20, 2], [12, 24, 2], [14, 29, 2]],
  [[0, 27, 3], [3, 26, 1], [4, 22, 4], [8, 19, 2], [10, 22, 2], [12, 27, 4]],
  [[0, 25, 4], [4, 24, 2], [6, 20, 2], [8, 17, 4], [12, 20, 4]],
  [[0, 23, 4], [4, 19, 4], [8, 23, 2], [10, 26, 2], [12, 29, 2], [14, 26, 2]],
];
const FROZEN = [[[0, 12, 14]], [[0, 11, 9], [10, 6, 6]], [[0, 8, 8], [8, 7, 8]], [], [[0, 15, 8], [8, 14, 8]], [[0, 13, 12]], [[0, 6, 8], [8, 7, 8]], []];

const TUNES = {
  market: { bpm: 96, root: 57, chords: [MINOR, MINOR, FIVE, FIVE, MINOR, FOUR, FIVE, MINOR], low: [0, 0, -5, -5, 0, 5, -5, 0], lead: SLY },
  hall: { bpm: 104, root: 52, chords: [MINOR, FLAT, MINOR, FLAT, FOUR, THREE, FLAT, FIVE], low: [0, 1, 0, 1, 5, 3, 1, -5], lead: MACHINE },
  cold: { bpm: 78, root: 61, chords: [MINOR, BENT, FLAT, BENT, MINOR, SIX, FLAT, BENT], low: [0, 0, 1, 0, 0, -4, 1, 6], lead: FROZEN },
  pit: { bpm: 60, root: 50, chords: [BENT], low: [0], lead: [[]] },
  boss: { bpm: 124, root: 62, chords: [MINOR, MINOR, FIVE, FIVE, MINOR, FOUR, FIVE, MINOR], low: [0, 0, -5, -5, 0, 5, -5, 0], lead: SLY },
  dawn: { bpm: 102, root: 57, sweet: true, chords: [MINOR, MINOR, FIVE, FIVE, MINOR, FOUR, FIVE, MINOR], low: [0, 0, -5, -5, 0, 5, -5, 0], lead: SLY },
};
const ORDER = ['market', 'hall', 'cold', 'pit'];
/** The same melody in a major key, for the morning after. */
const sweeten = (x) => { const k = ((x % 12) + 12) % 12; return k === 3 || k === 8 ? x + 1 : x; };

export class Music {
  constructor(sound) {
    this.s = sound; const c = this.c = sound.ctx;
    this.veil = c.createBiquadFilter(); this.veil.type = 'lowpass'; this.veil.frequency.value = 900; this.veil.Q.value = 0.4;
    this.bus = c.createGain(); this.bus.gain.value = 0;
    // Small speakers cannot play the deep end, so the weight sits a little higher up.
    const shelf = c.createBiquadFilter(), shine = c.createBiquadFilter(); shelf.type = 'lowshelf'; shelf.frequency.value = 105; shelf.gain.value = -7; shine.type = 'highshelf'; shine.frequency.value = 3200; shine.gain.value = 3;
    this.bus.connect(shelf); shelf.connect(shine); shine.connect(this.veil); this.veil.connect(sound.band);
    this.bend = c.createConstantSource(); this.bend.offset.value = 0; this.bend.start();
    const wave = (h) => { const re = new Float32Array(h.length + 1), im = new Float32Array(h.length + 1); h.forEach((v, i) => { im[i + 1] = v; }); return c.createPeriodicWave(re, im); };
    this.reed = wave([1, 0.55, 0.42, 0.24, 0.3, 0.1, 0.16, 0.06]); this.horn = wave([1, 0.85, 0.7, 0.55, 0.42, 0.33, 0.25, 0.18, 0.12, 0.08]);
    this.strings = new Map(); this.scrapes = [0.21, 0.075].map((d) => this.scrape(d));
    this.tune = null; this.step = 0; this.next = 0; this.heat = 0;
  }
  // ---- Instruments ----
  scrape(dur) {
    const c = this.c, n = Math.ceil(dur * c.sampleRate), b = c.createBuffer(1, n, c.sampleRate), d = b.getChannelData(0); let y = 0;
    for (let i = 0; i < n; i++) { const u = i / n, tooth = (i / c.sampleRate * (90 + 60 * u)) % 1, w = Math.random() * 2 - 1; y += (w - y) * 0.75; d[i] = (w - y) * Math.exp(-tooth * 7) * Math.min(1, u * 8) * (1 - u) ** 0.7 * 1.6; }
    return b;
  }
  string(m) {
    if (this.strings.has(m)) return this.strings.get(m);
    const c = this.c, sr = c.sampleRate, f = hz(m), N = Math.round(sr / f - 0.5), len = Math.ceil(sr * 1.5), b = c.createBuffer(1, len, sr), d = b.getChannelData(0); let y = 0;
    for (let i = 0; i < N; i++) { y += (Math.random() * 2 - 1 - y) * 0.6; d[i] = y; }
    let mean = 0; for (let i = 0; i < N; i++) mean += d[i] / N; for (let i = 0; i < N; i++) d[i] -= mean;
    const keep = Math.exp(-3.2 / (f * 1.1)); for (let i = N; i < len; i++) d[i] = (d[i - N] + (i > N ? d[i - N - 1] : 0)) * 0.5 * keep;
    let top = 0; for (const v of d) top = Math.max(top, Math.abs(v)); for (let i = 0; i < len; i++) d[i] *= (0.9 / top) * Math.min(1, (len - i) / 2000);
    const q = { b, rate: f / (sr / (N + 0.5)) }; this.strings.set(m, q); return q;
  }
  out(t, dur, g, pan = 0, send = 0.2, attack = 0.004, hold = 0) {
    const c = this.c, a = c.createGain(), p = c.createStereoPanner(); p.pan.value = pan;
    a.gain.setValueAtTime(0.0001, t); a.gain.exponentialRampToValueAtTime(Math.max(g, 0.0002), t + attack); if (hold) a.gain.setValueAtTime(g, t + attack + hold); a.gain.exponentialRampToValueAtTime(0.0001, t + attack + hold + dur);
    a.connect(p); p.connect(this.bus); if (send) { const e = c.createGain(); e.gain.value = send; p.connect(e); e.connect(this.s.send); }
    return a;
  }
  osc(type, f0, f1, t, dur, to) { const o = this.c.createOscillator(); if (typeof type === 'string') o.type = type; else o.setPeriodicWave(type); o.frequency.setValueAtTime(f0, t); if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(f1, t + dur); this.bend.connect(o.detune); o.connect(to); o.start(t); o.stop(t + dur + 0.05); return o; }
  filter(type, f0, f1, q, t, dur, to) { const f = this.c.createBiquadFilter(); f.type = type; f.Q.value = q; f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + dur); f.connect(to); return f; }
  noise(b, t, dur, to, rate = 1) { const n = this.c.createBufferSource(); n.buffer = b; n.playbackRate.value = rate; n.connect(to); n.start(t, b === this.s.noise ? Math.random() : 0); n.stop(t + dur + 0.05); }
  guitar(t, m, dur, g, pan = 0.22, { shiver = 0, send = 0.34 } = {}) {
    g *= 1.6;
    const q = this.string(m), n = this.c.createBufferSource(), a = this.out(t, Math.max(0.12, dur * 0.9), g, pan, send, 0.002, dur * 0.35), f = this.filter('lowpass', 4200, 1500, 1.2, t, dur + 0.2, a);
    n.buffer = q.b; n.playbackRate.value = q.rate; if (n.detune) this.bend.connect(n.detune); n.connect(f); n.start(t); n.stop(t + Math.min(1.45, dur * 1.35 + 0.2));
    if (shiver) { const l = this.c.createOscillator(), d = this.c.createGain(); l.frequency.value = 6.2; d.gain.value = g * shiver; l.connect(d); d.connect(a.gain); l.start(t + 0.02); l.stop(t + dur + 0.1); }
  }
  organ(t, notes, dur, g, pan = -0.28) { g *= 1.55; const f = this.filter('lowpass', 2100, 1500, 0.8, t, dur, this.out(t, 0.05, g / notes.length, pan, 0.16, 0.006, dur)); for (const m of notes) this.osc(this.reed, hz(m), hz(m), t, dur + 0.08, f); }
  bass(t, m, dur, g, dirt = 0) { const a = this.out(t, dur, g, 0, 0, 0.006), f = this.filter('lowpass', dirt ? 1500 : 1100, dirt ? 380 : 300, dirt ? 3 : 1.6, t, dur, a), sub = this.c.createGain(); sub.gain.value = 0.42; sub.connect(a); this.osc('sine', hz(m), hz(m), t, dur, sub); this.osc(dirt ? 'sawtooth' : this.reed, hz(m), hz(m), t, dur, f); }
  brass(t, notes, dur, g, pan = 0.1) { g *= 1.35; const a = this.out(t, 0.14, g / notes.length, pan, 0.28, 0.018, dur), f = this.filter('lowpass', 700, 3400, 1.1, t, 0.09, a); for (const m of notes) for (const d of [-0.07, 0.07]) this.osc(this.horn, hz(m + d) * 0.985, hz(m + d), t, dur + 0.2, f); }
  glass(t, m, g, pan) { g *= 1.5; const a = this.out(t, 1.7, g, pan, 0.75, 0.002); this.osc('sine', hz(m), hz(m), t, 1.7, a); const b = this.out(t, 0.4, g * 0.35, pan, 0.6, 0.002); this.osc('sine', hz(m) * 2.76, hz(m) * 2.76, t, 0.4, b); }
  drone(t, notes, dur, g) { g *= 1.5; const a = this.out(t, dur * 0.45, g / notes.length, 0, 0.4, dur * 0.4, dur * 0.2), f = this.filter('lowpass', 240, 520, 2, t, dur, a); for (const m of notes) for (const d of [-0.09, 0.08]) this.osc('sawtooth', hz(m + d), hz(m + d), t, dur, f); }
  guiro(t, long, g) { g *= 1.5; this.noise(this.scrapes[long ? 0 : 1], t, 0.24, this.filter('bandpass', 3300, 4300, 0.8, t, 0.2, this.out(t, 0.24, g, -0.42, 0.1)), 0.96 + Math.random() * 0.08); }
  conga(t, f, g, pan) { g *= 1.35; this.osc('sine', f * 1.25, f, t, 0.2, this.out(t, 0.2, g, pan, 0.14, 0.002)); this.noise(this.s.noise, t, 0.03, this.filter('bandpass', f * 6, f * 4, 1.4, t, 0.03, this.out(t, 0.03, g * 0.5, pan, 0.1, 0.001))); }
  kick(t, g) { this.osc('sine', 118, 44, t, 0.19, this.out(t, 0.22, g, 0, 0, 0.002)); }
  clap(t, g) { for (const w of [0, 0.011, 0.023]) this.noise(this.s.noise, t + w, 0.09, this.filter('bandpass', 1500, 1200, 1.1, t + w, 0.09, this.out(t + w, w > 0.02 ? 0.13 : 0.02, g, 0.08, 0.3, 0.001))); }
  bell(t, f, g, pan = 0.4) { const a = this.filter('bandpass', f * 1.4, f * 1.4, 1.2, t, 0.1, this.out(t, 0.12, g, pan, 0.12, 0.001)); this.osc('square', f, f, t, 0.12, a); this.osc('square', f * 1.504, f * 1.504, t, 0.12, a); }
  shaker(t, g, pan = 0.5) { this.noise(this.s.noise, t, 0.05, this.filter('highpass', 6200, 7000, 0.7, t, 0.05, this.out(t, 0.045, g, pan, 0.05, 0.008))); }
  tom(t, f, g, pan) { this.osc('sine', f * 1.6, f, t, 0.3, this.out(t, 0.34, g, pan, 0.22, 0.002)); this.noise(this.s.noise, t, 0.08, this.filter('lowpass', 1400, 300, 0.8, t, 0.08, this.out(t, 0.08, g * 0.5, pan, 0.2, 0.001))); }
  clank(t, g, pan) { for (const f of [523, 811, 1370]) this.osc('triangle', f, f * 0.99, t, 0.16, this.out(t, 0.16, g * (523 / f), pan, 0.4, 0.001)); }

  // ---- The band ----
  sixteenth(name, n, t, len, h) {
    const T = TUNES[name], k = n % 16, bar = Math.floor(n / 16) % T.chords.length, round = Math.floor(n / 16 / T.chords.length), chord = T.sweet ? T.chords[bar].map(sweeten) : T.chords[bar], low = T.root - 24 + T.low[bar], lift = name === 'boss' && this.phase > 1 ? 2 : 0, fit = T.sweet ? sweeten : (x) => x;
    const fight = h > 0.35, full = h > 0.72, lead = (play) => { for (const [at, x, d] of T.lead[bar % T.lead.length]) if (at === k) play(T.root + fit(x) + lift, d * len); };
    if (name === 'market' || name === 'dawn') {
      const party = name === 'dawn' || fight;
      if (k === 0) this.bass(t, low, len * 5, 0.4); if (k === 8) this.bass(t, low + 7, len * 3, 0.34); if (k === 12) this.bass(t, low + (bar % 2 ? 12 : fit(3)), len * 3, 0.34);
      if (k % 4 === 0) this.guiro(t, true, 0.15); if (k % 4 === 2 || k % 4 === 3) this.guiro(t, false, 0.1);
      if (k % 4 === 2) this.organ(t, chord.map((x) => T.root + x), len * 0.9, party ? 0.17 : 0.11);
      if (party) {
        if (k === 0 || k === 8) this.kick(t, 0.36);
        const c = { 3: [330, 0.17], 4: [248, 0.12], 6: [330, 0.2], 10: [196, 0.2], 11: [196, 0.14], 14: [248, 0.18] }[k]; if (c) this.conga(t, c[0], c[1], k < 8 ? 0.35 : 0.2);
        lead((m, d) => this.guitar(t, m, d, 0.34));
      }
      if (full || name === 'dawn') { if (k % 4 === 0) this.bell(t, 562, k % 8 ? 0.05 : 0.075); if (round % 2 || name === 'dawn') lead((m, d) => this.organ(t, [m + 12], d * 0.8, 0.055, 0.3)); }
    } else if (name === 'hall') {
      // The conveyor keeps time
      if (k === 4 || k === 12) this.clank(t, 0.055, k === 4 ? -0.5 : 0.5); if (k % 2 === 0) this.shaker(t, k % 4 ? 0.05 : 0.075);
      const b = { 0: 12, 2: 12, 4: 15, 6: 12, 8: 13, 10: 13, 12: 12, 14: 10 }[k]; if (b !== undefined) this.bass(t, T.root - 24 + (T.low[bar] ? T.low[bar] + (k % 8 === 4 ? 12 : 0) + 12 : b), len * 1.7, 0.32, fight ? 1 : 0);
      if (k === 0 || (fight && k % 4 === 0)) this.kick(t, 0.4);
      if (k === 6 || k === 14) this.organ(t, chord.map((x) => T.root + 12 + x), len * 0.7, 0.13);
      if (fight) { if (k % 4 === 0) this.guiro(t, true, 0.1); if (k % 4 > 1) this.guiro(t, false, 0.07); const c = { 2: 250, 5: 330, 7: 330, 10: 196, 13: 250, 15: 196 }[k]; if (c) this.conga(t, c, 0.17, 0.3); lead((m, d) => this.guitar(t, m, d, 0.32)); }
      if (full) { if (k === 4 || k === 12) this.clap(t, 0.13); if (k % 2) this.organ(t, [T.root + 12 + chord[(k >> 1) % 3]], len * 0.6, 0.05, 0.4); }
    } else if (name === 'cold') {
      if (k % 4 === 0) this.glass(t, T.root + 12 + [chord[0], chord[2] ?? 7, chord[1] + 12, chord[2]][k / 4], 0.055, [-0.6, 0.2, 0.6, -0.2][k / 4]); if (fight && k % 4 === 2) this.glass(t, T.root + 24 + chord[(k >> 2) % 3], 0.03, 0.5);
      if (k === 0) { this.bass(t, low - 0, len * 9, 0.4); if (bar % 2 === 0) this.drone(t, [T.root - 12 + chord[0], T.root - 12 + chord[2]], len * 30, 0.13); }
      if (k === 10) this.bass(t, low, len * 4, 0.25);
      if (k % 8 === 4) this.bell(t, 1480, 0.028, -0.4);
      lead((m, d) => this.guitar(t, m - 12, d * 0.8, 0.26, 0.15, { shiver: 0.45, send: 0.75 }));
      if (fight) { const d = { 0: 82, 3: 82, 8: 98, 11: 82 }[k]; if (d) this.tom(t, d, k % 8 ? 0.2 : 0.32, k < 8 ? -0.2 : 0.2); if (k % 2) this.shaker(t, 0.045); }
      if (full && k % 2 === 0) this.organ(t, [T.root + 11.5, T.root + 12.5], len * 0.5, 0.035 + 0.02 * (k / 16), 0.5);
    } else if (name === 'pit') {
      if (k === 0) { this.drone(t, [T.root - 24, T.root - 18, T.root - 12.3], len * 17, 0.3); this.tom(t, 55, 0.4, 0); } if (k === 3) this.tom(t, 55, 0.22, 0);
    } else {
      const r = T.root - 24 + T.low[bar] + lift;
      if (![1, 5, 9, 13].includes(k)) this.bass(t, r - (T.low[bar] > 3 ? 12 : 0) + (k % 4 === 3 ? 12 : 0), len * 0.95, 0.3, 1);
      if (k % 4 === 0) { this.kick(t, 0.46); this.guiro(t, true, 0.13); } if (k % 4 > 1) this.guiro(t, false, 0.09); if (k === 4 || k === 12) this.clap(t, 0.2);
      const d = { 3: 131, 6: 98, 8: 82, 11: 131, 14: 98 }[k]; if (d) this.tom(t, d, 0.26, k < 8 ? -0.35 : 0.35);
      if (k === 0 || (bar % 2 ? k === 6 || k === 10 : k === 11)) this.brass(t, chord.map((x) => T.root - 12 + x + lift), len * (k ? 0.9 : 1.8), 0.34, -0.15);
      lead((m, q) => { this.guitar(t, m, q, 0.3, 0.25); if (round % 2 || this.phase > 0) this.brass(t, [m - 12], q * 0.75, 0.13, 0.3); });
      if (this.phase > 0 && k % 2) this.organ(t, [T.root + 12 + chord[(k >> 1) % 3] + lift], len * 0.6, 0.06, -0.45);
    }
  }

  /** Called all the time. Books the next few notes, and moves from tune to tune on the bar line. */
  update(now, m) {
    this.phase = m.phase ?? 0;
    const want = m.over ? (m.won ? (m.overT > 2.6 ? 'dawn' : null) : null) : m.boss ? 'boss' : ORDER[m.zone];
    this.heat += (m.heat - this.heat) * 0.02;
    if (want !== this.tune && (!want || !this.tune || want === 'boss' || want === 'pit' || this.step % 16 === 0)) {
      if (!want && this.tune) {      // somebody pulled the plug
        this.bend.offset.cancelScheduledValues(now); this.bend.offset.setValueAtTime(0, now); this.bend.offset.linearRampToValueAtTime(m.won ? 0 : -1900, now + 1.3); this.bus.gain.cancelScheduledValues(now); this.bus.gain.setTargetAtTime(0, now + (m.won ? 0 : 0.5), 0.3); this.quiet = now + 1.5;
      } else if (want) {
        if (now < (this.quiet ?? 0)) return;
        this.bend.offset.cancelScheduledValues(now); this.bend.offset.setValueAtTime(0, now); this.bus.gain.cancelScheduledValues(now); this.bus.gain.setTargetAtTime(1, now, 0.08);
        this.next = Math.max(this.tune ? this.next : 0, now + 0.06); this.heat = m.heat;
      }
      this.tune = want; this.step = 0;
    }
    const open = !this.tune ? 900 : this.tune === 'boss' || this.tune === 'dawn' ? 15000 : 1500 + 12000 * Math.min(1, this.heat * 1.5);
    this.veil.frequency.setTargetAtTime(open, now, 0.25);
    if (!this.tune) return;
    if (this.next < now - 0.1) this.next = now + 0.05;
    while (this.next < now + AHEAD) {
      const T = TUNES[this.tune], len = 60 / (T.bpm + (this.tune === 'boss' ? this.phase * 7 : 0)) / 4;
      this.sixteenth(this.tune, this.step, this.next + (this.step % 2 ? len * 0.09 : 0), len, this.heat);
      this.next += len; this.step++;
    }
  }
}

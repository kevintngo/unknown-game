// The Landlord: it has lived under the grates all along, and it fills the pit at the back of the last room.
import * as THREE from 'three';
import { TAU, clamp, lerp, damp, smooth, rand, rgb, mix3, noise3, blob, limb, ball, slab, sculpt, rest, Tube, skin, mesh, group } from './lib.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { Foe, Stack, once, gloss, whites, dots, LIME } from './foes.js';
import { SUMP, PIT, STUMPS, STUMP } from './market.js';

const HIDE = '#3d1a4a', DEEP = '#140820', MAW = '#5e0f1b', BONE = '#e9dcb4', HP = 120, HINGE = 1.42, BACK = -8.35;
const LUMPS = [[-2.9, 1.15, 0.55], [-1.9, 1.95, 0.5], [2.6, 1.55, 0.6], [3.3, 0.8, 0.45], [0.9, 2.45, 0.5], [-0.5, 2.55, 0.42]];
// Eyes: where on the brow, and how big. There is no pattern to them.
const EYES = [[-1.75, 1.18, 0.36], [-1.0, 1.72, 0.22], [-2.55, 0.85, 0.2], [-0.72, 0.98, 0.17], [1.35, 1.38, 0.3], [2.05, 0.92, 0.2], [0.72, 0.72, 0.14], [2.35, 1.62, 0.15], [0.15, 1.9, 0.17]];
const onSkull = (x, y) => 1.5 + 1.85 * Math.sqrt(Math.max(0.02, 1 - (x / 4.1) ** 2 - ((y - 0.35) / 2.5) ** 2));

const hideOf = (base) => (c, x, y, z, nx, ny) => {
  const own = Math.abs(c[0] - base[0]) + Math.abs(c[1] - base[1]) + Math.abs(c[2] - base[2]) < 0.04;
  if (!own) return c;
  c = mix3(base, rgb(DEEP), smooth(0.4, -0.7, ny) * 0.8);
  c = mix3(c, rgb('#8c3464'), smooth(0.55, 0.7, noise3(x * 1.7, y * 1.7, z * 1.7)) * 0.55);
  return mix3(c, rgb('#4d6b3a'), smooth(0.6, 0.72, noise3(x * 1.1 + 9, y * 1.1, z * 1.1)) * smooth(0.2, 0.9, ny) * 0.6);
};
const skull = () => once('boss-skull', () => sculpt({
  h: 0.115, k: 0.35,
  warp: (x, y, z) => (noise3(x * 1.3, y * 1.3, z * 1.3) - 0.5) * 0.16,
  prims: [
    blob([0, 0.35, 1.5], [4.1, 2.5, 1.85], HIDE), ...LUMPS.map(([x, y, r]) => ball([x, y, onSkull(x, y) - 0.9], r + 0.35, HIDE)),
    ...EYES.map(([x, y, r]) => ball([x, y, onSkull(x, y) + r * 0.25], r * 1.22, DEEP, { cut: true, k: 0.1, paintCut: true })),
    limb([-2.7, 1.75, 2.5], [-0.9, 1.72, 3.1], 0.2, 0.24, DEEP, { k: 0.2 }), limb([2.7, 1.9, 2.4], [0.9, 1.95, 2.95], 0.2, 0.22, DEEP, { k: 0.2 }),
    slab([0, -3, 1.5], [6, 3, 4], 0.02, MAW, { cut: true, k: 0.12, paintCut: true }),
  ],
  paint: hideOf(rgb(HIDE)),
}));
const jaw = () => once('boss-jaw', () => sculpt({
  h: 0.115, k: 0.25,
  warp: (x, y, z) => (y < 0.8 ? (noise3(x * 1.3 + 4, y * 1.3, z * 1.3) - 0.5) * 0.14 : 0),
  prims: [
    blob([0, 0.15, 0], [3.85, 1.7, 1.72], HIDE), slab([0, 3.0, 0], [6, 2.05, 4], 0.02, MAW, { cut: true, k: 0.1, paintCut: true }), blob([0, 0.95, -0.02], [3.25, 1.15, 1.2], MAW, { cut: true, k: 0.12, paintCut: true }),
    blob([0.2, 0.05, 0.35], [1.35, 0.3, 0.85], '#a8344a', { k: 0.12 }),
  ],
  paint: hideOf(rgb(HIDE)),
}));
// Teeth are cut much finer than the hide they stand in, and stain towards the gum.
const fangs = (name, gum, prims) => once(name, () => sculpt({ h: 0.055, k: 0.02, prims, paint: (c, x, y) => mix3(rgb(BONE), rgb('#7a5a35'), smooth(0.2, -0.02, Math.abs(y - gum)) * 0.75) }));
const upper = () => fangs('boss-upper', 0.04, Array.from({ length: 11 }, (_, i) => { const x = lerp(-3.35, 3.35, i / 10) + (i % 3 - 1) * 0.07, z = 1.5 + 1.6 * Math.sqrt(1 - (x / 3.95) ** 2), l = [0.44, 0.3, 0.52, 0.36, 0.24][i % 5]; return limb([x, 0.12, z - 0.03], [x + (i % 2 ? 0.05 : -0.04), -l, z + 0.05], 0.15, 0.045, BONE); }));
const lower = () => fangs('boss-lower', 0.9, Array.from({ length: 9 }, (_, i) => { const x = lerp(-2.7, 2.7, i / 8) + (i % 2 ? 0.08 : -0.06), z = 1.3 * Math.sqrt(1 - (x / 3.35) ** 2), l = [0.34, 0.22, 0.38, 0.28][i % 4]; return limb([x, 0.78, z], [x, 0.95 + l, z - 0.03], 0.15, 0.04, BONE); }));
/** Glowing freckles that sit on the hide, in clusters. */
const freckles = (name, geo, n, seed, ok) => once(name, () => {
  const P = geo.attributes.position, N = geo.attributes.normal, list = [], v = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), m = new THREE.Matrix4(), q = new THREE.Quaternion(), size = new THREE.Vector3(), taken = [];
  for (let k = 0, i = seed; list.length < n && k < 9000; k++) {
    i = (i * 16807 + 11) % 2147483647; const j = i % P.count, x = P.getX(j), y = P.getY(j), z = P.getZ(j), r = 0.03 + 0.075 * ((i >> 9) % 100 / 100) ** 2;
    if (noise3(x * 1.2 + 3, y * 1.2, z * 1.2) < 0.56 || !ok(x, y, z, N.getX(j), N.getY(j), N.getZ(j)) || taken.some((t) => Math.hypot(t[0] - x, t[1] - y, t[2] - z) < t[3] + r + 0.03)) continue;
    taken.push([x, y, z, r]); v.set(N.getX(j), N.getY(j), N.getZ(j)); q.setFromUnitVectors(up, v);
    list.push(new THREE.SphereGeometry(1, 10, 7).applyMatrix4(m.compose(new THREE.Vector3(x, y, z), q, size.set(r, r * 0.5, r))));
  }
  const g = mergeGeometries(list), c = new Float32Array(g.attributes.position.count * 3); for (let i = 0; i < c.length; i++) c[i] = LIME[i % 3];
  g.setAttribute('color', new THREE.BufferAttribute(c, 3)); g.deleteAttribute('uv');
  return g;
});
const clearOfEyes = (x, y, z, nx, ny, nz) => ny > -0.25 && nz > -0.3 && y > 0.25 && EYES.every(([ex, ey, r]) => Math.hypot(ex - x, ey - y) > r * 1.5) && !(y > 1.45 && y < 2.25 && Math.abs(x) > 0.6 && Math.abs(x) < 3 && z > 2);

/** The lining of the mouth: a wet curtain of flesh from the lower jaw to the palate, which stretches as it opens. */
class Gullet {
  constructor(material) {
    this.U = 28; this.V = 9; const n = (this.U + 1) * (this.V + 1), g = this.g = new THREE.BufferGeometry(), idx = [], c = new Float32Array(n * 3);
    for (let j = 0; j <= this.V; j++) for (let i = 0; i <= this.U; i++) {
      const k = Math.sin((j / this.V) * Math.PI), fold = 0.5 + 0.5 * Math.sin(i * 2.1), t = mix3(rgb('#7a1523'), rgb('#1c0308'), clamp(k * 0.75 + fold * 0.2)); c.set(t, (j * (this.U + 1) + i) * 3);
      if (i < this.U && j < this.V) { const a = j * (this.U + 1) + i, b = a + this.U + 1; idx.push(a, a + 1, b, a + 1, b + 1, b); }
    }
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); g.setAttribute('color', new THREE.BufferAttribute(c, 3)); g.setIndex(idx);
    this.mesh = mesh(g, material, 'gullet', false); this.mesh.frustumCulled = false;
  }
  update(turn, time, o) {
    const P = this.g.attributes.position, cs = Math.cos(turn), sn = Math.sin(turn);
    for (let i = 0; i <= this.U; i++) {
      const a = lerp(-1.62, 1.62, i / this.U), s = Math.sin(a), c = Math.cos(a), x0 = s * 3.12, y0 = 0.9, z0 = -c * 1.06, x1 = s * 3.45, ly = 0.1, lz = 1.5 - c * 1.32;
      const y1 = HINGE + o * 0.2 + ly * cs - lz * sn, z1 = -1.5 + o * 0.6 + ly * sn + lz * cs, gap = Math.max(0, y1 - y0);
      for (let j = 0; j <= this.V; j++) {
        const v = j / this.V, k = Math.sin(v * Math.PI), bag = k * (0.06 * gap + 0.02 * Math.sin(time * 9 + i * 1.3) * gap) - k * 0.1 * gap * (0.5 + 0.5 * Math.sin(i * 2.1));
        P.setXYZ(j * (this.U + 1) + i, lerp(x0, x1, v) + s * bag, lerp(y0, y1, v), lerp(z0, z1, v) - c * bag);
      }
    }
    P.needsUpdate = true; this.g.computeVertexNormals();
  }
}
const hand = () => once('boss-hand', () => rest(sculpt({
  h: 0.062, k: 0.14,
  prims: [
    blob([0, 0.42, -0.15], [0.78, 0.4, 0.72], HIDE), ball([0, 0.55, -0.75], 0.4, HIDE),
    ...[-0.62, -0.21, 0.21, 0.62].flatMap((x, i) => [limb([x * 0.85, 0.5, 0.3], [x * 1.2, 0.52, 0.8], 0.22, 0.19, HIDE), limb([x * 1.2, 0.52, 0.8], [x * 1.35, 0.13, 1.12 - Math.abs(x) * 0.3], 0.18, 0.13, HIDE), limb([x * 1.35, 0.14, 1.1 - Math.abs(x) * 0.3], [x * 1.42, 0.06, 1.34 - Math.abs(x) * 0.3], 0.09, 0.04, BONE, { k: 0.03 })]),
    ...[-0.5, 0, 0.5].map((x) => ball([x, 0.78 - Math.abs(x) * 0.2, 0.18], 0.13, '#c9ff3a', { k: 0.03 })),
    slab([0, -0.5, 0], [3, 0.5, 3], 0.01, DEEP, { cut: true, k: 0.02 }),
  ],
  paint(c, x, y, z, nx, ny) { for (const q of [-0.5, 0, 0.5]) if (Math.hypot(x - q, y - 0.78 + Math.abs(q) * 0.2, z - 0.18) < 0.15) return LIME; return hideOf(rgb(HIDE))(c, x, y, z, nx, ny); },
})));

export class Boss extends Foe {
  constructor(game) {
    super(game, SUMP, BACK);
    this.kind = 'boss'; this.hp = HP; this.points = 25; this.r = 0; this.push = 0; this.harm = false; this.y = -5.8; this.yaw = 0; this.state = 'wake'; this.t = 0; this.open = 0; this.wantOpen = 0; this.rage = 0; this.turnOf = 0; this.rock = 0; this.where = 'head'; this.pull = 0; this.dim = 0;
    const a = this.a = skin({ rough: 0.34, coat: 0.7, grain: 0.3, grainScale: 4, rim: 0.5, rimHex: '#ff8fd8', glow: true }), white = skin({ rough: 0.12, coat: 1, rim: 0.2 });
    white.emissive.set('#d8d08a'); white.emissiveIntensity = 0.28;
    this.eyeSkin = white;
    const lining = skin({ rough: 0.2, coat: 1, grain: 0.2, grainScale: 6 }); lining.side = THREE.DoubleSide;
    this.top = group('skull-hinge', mesh(skull(), a, 'skull'), mesh(upper(), a, 'fangs'), mesh(freckles('boss-freckles', skull(), 90, 71, clearOfEyes), a, 'freckles', false)); this.top.position.set(0, HINGE, -1.5);
    this.eyes = EYES.map(([x, y, r]) => {
      const e = group('eye', mesh(whites(), white, 'white', false), mesh(dots(), once('gloss', gloss), 'pupil', false));
      e.children[0].scale.setScalar(r); e.children[1].scale.setScalar(r * 0.42);
      e.position.set(x, y, onSkull(x, y) - r * 0.12); this.top.add(e);
      return { e, r, blink: rand(0.5, 6), out: false };
    });
    // It has kept a souvenir
    const hat = game.market.allGrates[0].mesh.clone(); hat.name = 'grate-hat'; hat.position.set(2.0, 2.62, 1.75); hat.rotation.set(0.35, 0.4, -0.28); this.top.add(hat);
    this.shine = 0;   // light from its throat; the view owns the lamp
    this.gullet = new Gullet(lining);
    this.bulk = group('landlord-head', mesh(jaw(), a, 'jaw'), mesh(lower(), a, 'fangs'), mesh(freckles('boss-chin', jaw(), 34, 19, (x, y, z, nx, ny, nz) => nz > 0.1 && y < 0.62 && y > -0.7), a, 'freckles', false), this.gullet.mesh, this.top);
    this.hands = [-1, 1].map((s) => {
      const tube = new Tube({ n: 18, m: 14, wide: (u) => lerp(0.62, 0.34, u), tint: (u, ang) => mix3(mix3(rgb(HIDE), rgb(DEEP), smooth(0.2, -0.8, Math.sin(ang)) * 0.7), rgb('#8c3464'), smooth(0.55, 0.75, noise3(u * 16, Math.cos(ang) * 2, s * 4)) * 0.6), material: a, name: s < 0 ? 'arm-left' : 'arm-right' }), m = mesh(hand(), a, s < 0 ? 'hand-left' : 'hand-right');
      return { s, tube, m, at: new THREE.Vector3(SUMP + s * 5.0, -3, BACK + 0.6), from: new THREE.Vector3(), to: new THREE.Vector3(), home: new THREE.Vector3(SUMP + s * 5.3, 0, -4.35), mode: 'under', t: 0, hot: false, yaw: 0, pts: Array.from({ length: 18 }, () => new THREE.Vector3()) };
    });
    const g = group('landlord', this.bulk, ...this.hands.flatMap((h) => [h.tube.mesh, h.m]));
    this.mount(g, a, white, lining);
    this.group.position.set(0, 0, 0);
    this.side = new THREE.Vector3(1, 0, 0); this.look = new THREE.Vector3(); this.q = [0, 1, 2, 3].map(() => new THREE.Vector3());
    this.wait = 0.8;
  }
  get tall() { return 6; }
  get phase() { return this.hp > HP * 0.66 ? 0 : this.hp > HP * 0.33 ? 1 : 2; }
  settle() { return null; }
  movers(list) { for (const h of this.hands) if (h.at.y < 0.4 && h.at.z > PIT.z1) list.push({ x: h.at.x, z: h.at.z, y: h.at.y, r: 1.15, vx: h.vx ?? 0, vz: h.vz ?? 0 }); }
  /** Hands on the floor, and the arms where they come down low. */
  circles() {
    const S = this.spots; S.length = 0;
    for (const h of this.hands) {
      if (h.at.z < PIT.z1 + 0.6) continue;
      if (h.at.y < 0.6) S.push({ x: h.at.x, z: h.at.z + 0.1, r: 1.1, hot: h.hot, hand: h });
      for (let i = 9; i < 17; i += 2) { const p = h.pts[i]; if (p.y < 2.2 && p.y > -0.3 && p.z > PIT.z1 + 0.6) S.push({ x: p.x, z: p.z, r: 0.42, hot: h.hot, hand: h }); }
    }
    return S;
  }
  touches(x, z, r) {
    if (this.state === 'wake' || !this.alive) return null;
    const lx = x - SUMP;
    if (z < -6.2 && Math.abs(lx) < 4.1) { this.where = this.open > 0.45 && Math.abs(lx) < 3.2 ? 'mouth' : 'head'; return this; }
    if (this.circles().some((c) => Math.hypot(c.x - x, c.z - z) < c.r + r)) { this.where = 'hand'; return this; }
    return null;
  }
  hit(dmg, dx, dz, by) {
    if (!this.alive || this.state === 'wake') return;
    const g = this.game;
    if (by === 'puck' || by === 'fish') this.where = 'hand';
    const k = this.where === 'mouth' ? 1.7 : this.where === 'hand' ? 0.8 : 0.45;
    this.flash = Math.max(this.flash, this.where === 'mouth' ? 0.1 : 0.04);      // faint: it fills the screen, and quick fire must not make it strobe
    this.rock = Math.min(1, this.rock + 0.15 * k);
    g.say(this.where === 'mouth' ? 'squelch' : 'thump', this.pos.x + rand(-3, 3), 0.8);
    this.lose(dmg * k);
  }
  /** Somebody bowled a monster down its throat. */
  choke(puck) {
    this.lose(7); this.flash = 0.45; this.rock = 1; this.pull = 0;
    if (this.alive) { this.state = 'choke'; this.t = 0; }
    this.game.say('gulp', puck.pos.x); this.game.shake(0.6); this.game.tally(3);
    this.game.burst(puck.pos.x, 1.4, -6.6, { hex: '#a8344a', dark: MAW, pale: '#c9ff3a' }, 1.6);
  }
  eats(o) { return this.alive && this.open > 0.45 && o.pos.z < -4.9 && Math.abs(o.pos.x - SUMP) < 3.4; }
  lose(n) {
    const was = this.phase;
    this.hp -= n;
    if (this.hp <= 0 && this.alive) {
      this.alive = false; this.state = 'dying'; this.t = 0; this.pull = 0; this.game.defeated(this, 'roar'); this.game.slow = 0.8;
      for (const h of this.hands) { h.hot = false; h.mode = 'slip'; h.t = 0; h.from.copy(h.at); }
    } else if (this.phase > was) { this.state = 'roar'; this.t = 0; this.pull = 0; this.rage = this.phase; this.game.say('roar', this.pos.x); }
  }
  next() {
    const P = [['slam', 'slam', 'spit', 'inhale'], ['slam', 'sweep', 'spit', 'slam', 'inhale'], ['sweep', 'slam', 'spit', 'sweep', 'inhale']][this.phase];
    this.state = P[this.turnOf++ % P.length]; this.t = 0; this.left = this.state === 'slam' ? this.phase + 1 : 1; this.fresh = true;
    if (this.state === 'spit' && this.game.foes.filter((f) => f.alive).length > 5) this.state = 'slam';
  }
  /** Moves one hand through lift, hover, drop, rest and home. */
  moveHand(h, dt) {
    const g = this.game, x0 = h.at.x, z0 = h.at.z;
    h.t += dt;
    const go = (time, arc) => { const u = Math.min(1, h.t / time), e = u * u * (3 - 2 * u); h.at.lerpVectors(h.from, h.to, e); h.at.y += Math.sin(u * Math.PI) * arc;
      // Climbing out: straight up first, then across the kerb.
      if (this.state === 'wake') { const k = smooth(0.45, 1, u); h.at.x = lerp(h.from.x, h.to.x, k); h.at.z = lerp(h.from.z, h.to.z, k); h.at.y = u < 0.55 ? lerp(h.from.y, 2.2, smooth(0, 0.5, u)) : lerp(2.2, h.to.y, smooth(0.7, 1, u)); }
      return u >= 1; };
    const mode = (m) => { h.mode = m; h.t = 0; h.from.copy(h.at); };
    if (h.mode === 'home') { h.hot = false; h.at.lerp(h.home, damp(5, dt)); if (h.at.y < 0.01) h.at.y = 0; }
    else if (h.mode === 'lift') { const p = g.player.pos; h.to.set(p.x, 3.6, p.z); this.keep(h.to, h); if (go(0.5, 0.6)) mode('hover'); }
    else if (h.mode === 'hover') {
      const p = g.player.pos, k = damp(h.t < 0.3 ? 9 : 0, dt); this.look.set(p.x, 3.6, p.z); this.keep(this.look, h); h.at.x = lerp(h.at.x, this.look.x, k); h.at.z = lerp(h.at.z, this.look.z, k); h.at.y = 3.6 + Math.sin(h.t * 20) * 0.04;
      if (h.t > 0.62 - this.phase * 0.07) { mode('drop'); h.to.set(h.at.x, 0, h.at.z); }
    } else if (h.mode === 'drop') {
      h.at.y = Math.max(0, 3.6 * (1 - (h.t / 0.14) ** 2));
      if (h.at.y <= 0.02) {
        h.at.y = 0; mode('rest'); h.hot = true;
        g.shake(0.6); g.say('slam', h.at.x); g.splash(h.at.x, h.at.z, 26, 4.5); g.ring(h.at.x, h.at.z, 1); g.market.blast(h.at.x, h.at.z, 4, 7);
        for (let i = 0; i < 10; i++) { const a = rand(TAU); g.chips.add(h.at.x + Math.cos(a) * 1.3, 0.1, h.at.z + Math.sin(a) * 1.3, Math.cos(a) * 3, rand(2, 5), Math.sin(a) * 3, rand(0.05, 0.11), rand(1.5, 3), '#59605a'); }
      }
    } else if (h.mode === 'rest') { if (h.t > 0.12) h.hot = false; if (h.t > 0.95) { mode('back'); h.to.copy(h.home); } }
    else if (h.mode === 'back') { if (go(this.state === 'wake' ? 0.9 : 0.6, this.state === 'wake' ? 4.6 : 1.8)) h.mode = 'home'; }      // up and over the kerb
    else if (h.mode === 'reach') { if (go(0.7, 2.4)) mode('aim'); }
    else if (h.mode === 'aim') { h.at.x = h.from.x + h.s * smooth(0, 0.4, h.t) * 0.5; if (h.t > 0.55) { mode('sweep'); g.say('rush', h.at.x, 1); } }
    else if (h.mode === 'sweep') {
      h.hot = true; h.at.x += -h.s * lerp(4, 15, smooth(0, 0.25, h.t)) * dt;
      if (rand() < dt * 50) g.splash(h.at.x, h.at.z, 2, 3);
      if ((h.at.x - SUMP) * -h.s > (h.at.z < 0 ? 3.2 : 6.6)) { h.hot = false; mode('back'); h.to.copy(h.home); }
    } else if (h.mode === 'slip') { h.to.set(SUMP + h.s * 5.05, h.t > 1.2 ? -4 : 0, h.t > 1.2 ? BACK + 0.8 : -5.6); h.at.lerp(h.to, damp(h.t > 1.2 ? 3 : 1.5, dt)); if (h.t < 2) h.at.x += Math.sin(h.t * 25) * 0.03;
      const over = 0.62 * smooth(-4.5, -5.2, h.at.z); if (h.at.z > -7.6) h.at.y = Math.max(h.at.y, over); }      // dragged over the kerb, not through it
    h.vx = (h.at.x - x0) / Math.max(dt, 1e-4); h.vz = (h.at.z - z0) / Math.max(dt, 1e-4);
  }
  /** Keeps a slam on the open floor, within this arm's reach. */
  keep(v, h) {
    v.x = clamp(v.x, SUMP + (h.s < 0 ? -9.2 : -3.4), SUMP + (h.s < 0 ? 3.4 : 9.2)); v.z = clamp(v.z, -4.2, 5.2);
    // The arms never cross: each hand stays on its own side of the other one.
    const o = this.hands[h.s < 0 ? 1 : 0], ox = o.mode === 'home' || o.mode === 'back' ? o.home.x : o.mode === 'lift' ? o.to.x : o.at.x;
    if ((v.x - ox) * h.s < 2.4) v.x = ox + h.s * 2.4;
    for (let i = 0; i < 3; i++) this.game.market.collide(v, 1.35);
  }
  update(dt) {
    this.tick(dt);
    this.t += dt; this.rock *= Math.exp(-3 * dt);
    const g = this.game, p = g.player;
    if (this.state === 'wake') {
      this.y = lerp(-5.8, 0, smooth(0.6, 2.6, this.t));
      if (this.t > 0.6 && !this.said) { this.said = true; g.say('roar', SUMP); }
      if (this.t > 0.5 && this.t < 2.6) { g.trauma = Math.max(g.trauma, 0.32); if (rand() < dt * 40) g.splash(SUMP + rand(-5, 5), -6.0 + rand(0, 0.3), 2, 4); }
      this.wantOpen = this.t > 1.9 && this.t < 3 ? 1 : 0;
      if (this.t > 2.1 && !this.reached) { this.reached = true; for (const h of this.hands) { h.mode = 'back'; h.t = 0; h.from.copy(h.at); h.to.copy(h.home); } }
      if (this.t > 3.4) { this.state = 'idle'; this.t = 0; }
    } else if (this.state === 'idle') {
      this.wantOpen = 0; this.pull = 0;
      if (g.over) this.wantOpen = 0.35 + Math.sin(this.t * 6) * 0.15; else if (this.t > this.wait) { this.wait = [1.0, 0.75, 0.5][this.phase]; this.next(); }
    } else if (this.state === 'roar') {
      this.wantOpen = 1; g.trauma = Math.max(g.trauma, 0.45);
      if (this.t > 1.5) { this.state = 'idle'; this.t = 0; }
    } else if (this.state === 'slam') {
      const free = this.hands.find((h) => h.mode === 'home' && (p.pos.x - SUMP) * h.s > -3.2) ?? this.hands.find((h) => h.mode === 'home');
      if (this.left > 0 && free && (this.fresh || this.t > 0.7)) { this.fresh = false; this.left--; this.t = 0; free.mode = 'lift'; free.t = 0; free.from.copy(free.at); g.say('creak', free.at.x); }
      if (this.left <= 0 && this.t > 1.3) { this.state = 'idle'; this.t = 0; }
    } else if (this.state === 'sweep') {
      if (this.fresh) {
        this.fresh = false; const h = this.hands[p.pos.x < SUMP ? 0 : 1], z = p.pos.z < 0.4 ? -2.75 : 3.35;
        h.mode = 'reach'; h.t = 0; h.from.copy(h.at); h.to.set(SUMP + h.s * 8.1, 0, z); g.say('growl', h.at.x);
      }
      if (this.t > 2.7) { this.state = 'idle'; this.t = 0; }
    } else if (this.state === 'spit') {
      this.wantOpen = this.t < 1.5 ? 0.75 : 0;
      if (this.fresh && this.t > 0.7) { this.fresh = false; this.brood(); }
      if (this.t > 2) { this.state = 'idle'; this.t = 0; }
    } else if (this.state === 'inhale') {
      this.wantOpen = this.t < 4.2 ? 1 : 0;
      if (this.fresh && this.t > 0.5) { this.fresh = false; g.say('inhale', SUMP); }
      this.pull = this.t > 0.6 && this.t < 3.5 ? smooth(0.6, 1.2, this.t) : 0;
      if (this.t > 4.6) { this.state = 'idle'; this.t = 0; }
    } else if (this.state === 'choke') {
      this.wantOpen = 0.8 + Math.sin(this.t * 30) * 0.2; this.pull = 0;
      if (this.t > 1.9) { this.state = 'idle'; this.t = 0; }
    } else if (this.state === 'dying') {
      this.wantOpen = 0.6 + Math.sin(this.t * 17) * 0.3; g.trauma = Math.max(g.trauma, this.t < 3.6 ? 0.35 : 0);
      this.eyes.forEach((e, i) => { if (!e.out && this.t > 0.6 + i * 0.27) { e.out = true; g.say('pop', SUMP + EYES[i][0], 0.4 + i * 0.05); } });
      this.y = -6.4 * smooth(1.8, 4.4, this.t) ** 1.4;
      if (rand() < dt * 60) g.splash(SUMP + rand(-5, 5), -5.9, 2, 5);
      if (this.t > 4.6) { g.splash(SUMP, -5.8, 50, 7); g.say('glug', SUMP); this.unmount(); g.win(); return; }
    }
    if (this.pull > 0) this.suck(dt);
    this.open = lerp(this.open, this.wantOpen, damp(this.wantOpen > this.open ? 8 : 14, dt));
    this.dim = lerp(this.dim, this.state === 'wake' && this.t < 3 ? 1 : this.rage * 0.33, damp(2, dt));
    for (const h of this.hands) this.moveHand(h, dt);
  }
  brood() {
    const g = this.game, big = this.phase > 0;
    for (let i = 0; i < 2 + this.phase; i++) {
      const pileUp = big ? i === 0 : i === 0, f = new Stack(g, SUMP, -6, pileUp ? { tiers: 3 } : { tiers: 1, size: 0.72 });
      for (let k = 0; k < 20; k++) {
        const x = SUMP + rand(-7, 7), z = rand(-2.6, 2.6);
        if (g.market.gap(x, z) > 1 && Math.hypot(x - g.player.pos.x, z - g.player.pos.z) > 2.6 && g.foes.every((o) => o.kind === 'boss' ? o.circles().every((c) => Math.hypot(c.x - x, c.z - z) > c.r + 0.9) : Math.hypot((o.leap?.to ?? o.pos).x - x, (o.leap?.to ?? o.pos).z - z) > 1.3)) { f.burst({ x: SUMP + (x - SUMP) * 0.3, z: -6.0 }, { x, z }, 1.5); f.leap.time = 0.95; f.leap.top = 2.4; g.foes.push(f); break; }
        if (k === 19) f.unmount();
      }
    }
    g.say('spit', SUMP, 1); g.spray(SUMP, 1.6, -6.2, 24, 5);
  }
  /** Breathing in: everything loose slides towards the mouth. */
  suck(dt) {
    const g = this.game, k = this.pull, p = g.player, to = (q) => { const dx = SUMP - q.x, dz = -6.4 - q.z, l = Math.hypot(dx, dz) || 1; return [dx / l, dz / l, l]; };
    const [dx, dz, l] = to(p.pos), f = k * clamp(1.35 - l / 16) * 26;
    if (!g.over) { p.slide.x += dx * f * dt; p.slide.z += dz * f * dt; if (l < 1.9 || (p.pos.z < -5.0 && Math.abs(p.pos.x - SUMP) < 3.4)) g.hurt(-dx, 1.4); }
    for (const c of g.market.loose) { const [x, z, d] = to(c), v = k * clamp(1.3 - d / 13) * 22 * dt; c.vx += x * v; c.vz += z * v; if (d < 6 && rand() < dt) c.vy = 2; }
    for (const o of g.foes) if (o !== this && !o.leap && o.alive && o.kind !== 'bouncer') { const [x, z, d] = to(o.pos), v = k * clamp(1.2 - d / 13) * 9 * dt; o.vel.x += x * v; o.vel.z += z * v; }
    if (rand() < dt * 34) { const a = rand(-1.2, 1.2), d = rand(3, 9), x = SUMP + Math.sin(a) * d, z = -6 + Math.cos(a) * d, q = 7 / d; g.drops.add(x, rand(0.2, 1), z, (SUMP - x) * q * 0.35, 3.2, (-6.4 - z) * q * 0.35, rand(0.02, 0.045), 0.9); }
  }
  place(dt) {
    const g = this.game, breathe = Math.sin(g.time * 1.6) * 0.06, o = this.open;
    this.bulk.position.set(SUMP + Math.sin(g.time * 31) * 0.05 * this.rock, this.y + breathe, BACK);
    this.bulk.rotation.set(0, Math.sin(g.time * 0.7) * 0.04, Math.sin(g.time * 0.9) * 0.02 + Math.sin(g.time * 27) * 0.01 * this.rock);
    this.top.rotation.x = -o * 0.72 - Math.max(0, breathe) * 0.15;
    this.shine = o * (0.8 + 0.2 * Math.sin(g.time * 23));
    this.eyeSkin.emissiveIntensity = 0.28 + this.rage * 0.16;
    this.top.position.set(0, HINGE + o * 0.2, -1.5 + o * 0.6);      // it unhinges, so the skull comes up and forward and stays off the wall
    this.gullet.update(this.top.rotation.x, g.time, o);
    this.bulk.updateMatrixWorld(true);
    for (const q of this.eyes) {
      q.blink -= dt; if (q.blink < -0.14) q.blink = rand(1, 7);
      const shut = q.out || q.blink < 0 ? 0.06 : 1, v = this.look.copy(g.player.pos).setY(0.8); q.e.parent.worldToLocal(v); v.sub(q.e.position).normalize();
      q.e.scale.y = lerp(q.e.scale.y, shut, damp(30, dt));
      q.e.children[1].position.copy(v).multiplyScalar(q.r * 0.68);
    }
    for (const h of this.hands) {
      const [a, b, c, d] = this.q;
      h.m.position.copy(h.at); h.m.rotation.set(h.at.y > 0 ? -0.3 * smooth(0, 0.8, h.at.y) : 0, clamp((h.at.x - SUMP - h.s * 5.05) * 0.05, -0.4, 0.4), 0, 'YXZ');
      a.set(SUMP + h.s * 5.05, Math.min(-0.9, this.y - 0.9), BACK + 0.35); d.set(0, 0.55, -0.72).applyEuler(h.m.rotation).add(h.at);
      b.set(a.x + h.s * 0.5, 3.4 + h.at.y * 0.4 + this.y * 0.5, BACK + 0.7); c.set(lerp(d.x, a.x, 0.25), d.y + 1.7, d.z - 0.9);
      h.pts.forEach((p, i) => { const u = i / 17, v = 1 - u, A = v * v * v, B = 3 * v * v * u, C = 3 * v * u * u, D = u * u * u; p.set(a.x * A + b.x * B + c.x * C + d.x * D, a.y * A + b.y * B + c.y * C + d.y * D, a.z * A + b.z * B + c.z * C + d.z * D); });
      // The arm lies over the kerb and the stumps, never through them.
      h.pts.forEach((p, i) => {
        const r = lerp(0.62, 0.34, i / 17) + 0.06; let low = p.z < -5.2 ? (0.45 + r) * smooth(-5.2, -5.7, p.z) * smooth(-7.1, -6.75, p.z) : 0;
        for (const q of STUMPS) low = Math.max(low, (STUMP.h + r) * smooth(STUMP.r + r + 0.7, STUMP.r + r * 0.6, Math.hypot(p.x - q.x, p.z - q.z)));
        if (low > 0.1 && p.y > -1.6) p.y = Math.max(p.y, low);
      });
      h.tube.update(h.pts, this.side);
    }
  }
}

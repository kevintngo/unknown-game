// Everything that has escaped from the ice and the drains: piles of little monsters, pufferfish, scallops, and the one that took the grate.
import * as THREE from 'three';
import { TAU, clamp, lerp, damp, smooth, turn, rand, pick, rgb, mix3, noise3, ball, blob, limb, slab, sculpt, rest, tinted, Tube, skin, mesh, group } from './lib.js';

const shared = new Map();
export const once = (key, make) => { if (!shared.has(key)) shared.set(key, make()); return shared.get(key); };
export const gloss = () => new THREE.MeshPhysicalMaterial({ color: '#08070b', roughness: 0.1, clearcoat: 1, envMapIntensity: 2 });

export class Foe {
  constructor(game, x, z) {
    this.game = game;
    this.pos = new THREE.Vector3(x, 0, z);
    this.vel = new THREE.Vector3();
    this.y = 0; this.vy = 0;
    this.yaw = rand(TAU);
    this.alive = true; this.gone = false; this.harm = true; this.push = 1;
    this.flash = 0; this.squash = 0; this.points = 1;
    this.leap = null; this.carried = 0;   // how fast a belt moves it
    this.parts = [];               // extra circles: f forward, s sideways, r radius
    this.spots = [];
  }
  /** The circles this creature takes up on the floor right now. */
  circles() {
    const S = this.spots, sn = Math.sin(this.yaw), cs = Math.cos(this.yaw); S.length = 0;
    S.push({ x: this.pos.x, z: this.pos.z, r: this.r });
    if (!this.tucked) for (const q of this.parts) S.push({ x: this.pos.x + sn * q.f + cs * q.s, z: this.pos.z + cs * q.f - sn * q.s, r: q.r });
    return S;
  }
  /** Keeps every one of those circles out of walls and boxes. */
  settle(how) {
    let hit = null;
    for (let k = 0; k < 3; k++) {
      let any = null;
      // The body itself goes last, so in a tight spot it wins over fins and feelers.
      for (let i = this.circles().length - 1; i >= 0; i--) {
        const c = this.circles()[i], x = c.x, z = c.z, n = this.game.market.collide(c, c.r, how);
        if (n) { this.pos.x += c.x - x; this.pos.z += c.z - z; hit = any = n; }
      }
      if (!any) break;
    }
    // Wedged in a gap that is too narrow: back to where there was still room.
    let stuck = !!hit;
    for (let k = 0; k < 6 && stuck; k++) stuck = !!this.game.market.collide(this.pos, this.r, how);
    if (stuck && this.good) { this.pos.x = this.good.x; this.pos.z = this.good.z; } else (this.good ??= new THREE.Vector3()).copy(this.pos);
    return hit;
  }
  get tall() { return this.kind === 'puffer' ? this.R * 2.3 : 1.25; }
  mount(g, ...skins) { this.group = g; this.skins = skins; g.position.set(this.pos.x, 0, this.pos.z); this.game.scene.add(g); }
  unmount() { this.gone = true; this.game.scene.remove(this.group); }

  /** Bursts out of an ice heap and lands on the open floor. */
  burst(from, to, height) {
    this.leap = { from: new THREE.Vector3(from.x, height, from.z), to: new THREE.Vector3(to.x, 0, to.z), t: 0, time: 0.75, top: 1.7 };
    this.pos.copy(this.leap.from).setY(0);
    this.y = height;
    this.yaw = Math.atan2(to.x - from.x, to.z - from.z);
  }
  leaping(dt) {
    const l = this.leap;
    if (!l) return false;
    l.t = Math.min(1, l.t + dt / l.time);
    this.pos.x = lerp(l.from.x, l.to.x, l.t); this.pos.z = lerp(l.from.z, l.to.z, l.t);
    this.y = lerp(l.from.y, 0, l.t) + Math.sin(l.t * Math.PI) * l.top;
    if (l.t > 0.8 && !l.blown) { l.blown = true; this.game.market.blast(l.to.x, l.to.z, this.r + 0.45, 3.5); }
    if (l.t >= 1) { this.leap = null; this.y = 0; this.squash = 1; this.game.splash(this.pos.x, this.pos.z, 8, 2.2); this.game.market.blast(this.pos.x, this.pos.z, this.r + 0.35, 2.5); this.game.say('land', this.pos.x); }
    return true;
  }
  tick(dt) {
    this.flash = Math.max(0, this.flash - dt * 7);
    this.squash *= Math.exp(-7 * dt);
    for (const s of this.skins) s.userData.flash.value = this.flash * 0.9;
  }
  toPlayer() { const p = this.game.player.pos; return { dx: p.x - this.pos.x, dz: p.z - this.pos.z, d: Math.hypot(p.x - this.pos.x, p.z - this.pos.z) }; }
  touches(x, z, r) { return this.y < 1.5 && this.y > -0.4 && this.circles().some((c) => Math.hypot(c.x - x, c.z - z) < c.r * 0.92 + r) ? this : null; }
  movers(list) { for (const c of this.circles()) list.push({ x: c.x, z: c.z, y: this.y, r: c.r, vx: this.vel.x, vz: this.vel.z }); }
  bounce(e, sound) {
    const n = this.settle();
    if (!n) return null;
    const v = this.vel.x * n.x + this.vel.z * n.z;
    if (v < 0) { this.vel.x -= n.x * v * (1 + e); this.vel.z -= n.z * v * (1 + e); if (v < -3 && sound) this.game.say(sound, this.pos.x, clamp(-v / 12)); }
    return n;
  }
  /** How much room it needs on the way: the shield counts, and a pufferfish plans for its small size. */
  get berth() { return this.kind === 'bouncer' ? (this.squeeze ? 0.8 : 1.1) : this.kind === 'puffer' ? this.size * 1.25 : this.r; }
  /** Is there nothing tall between this and the mouse? Looked up a few times a second. */
  inView(dt) { this.peer = (this.peer ?? 0) - dt; if (this.peer <= 0) { this.peer = 0.12; this.plain = this.game.paths.sight(this.pos, this.game.player.pos); } return this.plain; }
  /** Walks round boxes instead of into them. */
  steer(dx, dz, look = 1.6) {
    const l = Math.hypot(dx, dz) || 1, p = this.game.player.pos, tx = p.x - this.pos.x, tz = p.z - this.pos.z, far = Math.hypot(tx, tz) || 1, nx = dx / l, nz = dz / l;
    // On its way to the mouse, with something in between: take the way round.
    if (far > 1.6 && (nx * tx + nz * tz) / far > 0.9) {
      if (this.game.time > (this.think ?? 0)) { this.think = this.game.time + 0.22; this.route = this.game.paths.clear(this.pos.x, this.pos.z, p.x - (tx / far) * 1.0, p.z - (tz / far) * 1.0, this.berth * 0.95) ? null : this.game.paths.way(this.pos, p, this.berth); }
      if (this.route) return this.route;
    }
    if (this.game.market.gap(this.pos.x + nx * look, this.pos.z + nz * look) < this.r) {
      const a = Math.atan2(nx, nz);
      for (const o of [0.6, -0.6, 1.1, -1.1, 1.7, -1.7]) {
        const s = Math.sin(a + o * (this.lefty ? 1 : -1)), c = Math.cos(a + o * (this.lefty ? 1 : -1));
        if (this.game.market.gap(this.pos.x + s * look, this.pos.z + c * look) >= this.r) return [s, c];
      }
      this.lefty = !this.lefty;
    }
    return [nx, nz];
  }
}

// ---- Feet that stay where they were put down until the body has moved on ----

class Feet {
  /** `homes`: where each foot belongs, s sideways and f forward of the middle. */
  constructor(parent, geometry, material, homes, { step = 0.12, lift = 0.05 } = {}) {
    this.step = step; this.lift = lift;
    this.list = homes.map((h) => { const m = mesh(geometry, material, 'foot'); parent.add(m); return { ...h, m, x: 0, z: 0, y: 0, x0: 0, z0: 0, t: -1, yaw: 0 }; });
  }
  update(dt, foe, wide = 1, apart = wide) {
    const s = Math.sin(foe.yaw), c = Math.cos(foe.yaw), v = Math.hypot(foe.vel.x, foe.vel.z), up = foe.y > 0.04 || foe.y < -0.04, time = Math.min(this.step, 0.42 / Math.max(v, 0.1));
    foe.stepped = false;
    this.list.forEach((q, i) => {
      const hs = q.s * apart, hf = q.f * apart, hx = foe.pos.x + s * hf + c * hs, hz = foe.pos.z + c * hf - s * hs;
      if (up || !q.set) { q.x = hx; q.z = hz; q.y = up ? foe.y : 0; q.yaw = foe.yaw; q.t = -1; q.set = true; } else {
        q.x += foe.carried * dt; q.x0 += foe.carried * dt;
        if (q.t < 0) {
          q.y = 0;
          const off = Math.hypot(hx - q.x, hz - q.z), other = this.list[(i + 1) % this.list.length];
          if (((off > Math.max(0.05, v * time * 0.45) || Math.abs(turn(q.yaw, foe.yaw)) > 0.5) && (other.t < 0 || other.t > 0.7)) || off > 0.4) { q.t = 0; q.x0 = q.x; q.z0 = q.z; }
        }
        if (q.t >= 0) {
          q.t = Math.min(1, q.t + dt / time);
          const e = q.t * q.t * (3 - 2 * q.t), ahead = time * (0.5 + (1 - q.t));
          q.x = lerp(q.x0, hx + foe.vel.x * ahead, e); q.z = lerp(q.z0, hz + foe.vel.z * ahead, e); q.y = Math.sin(q.t * Math.PI) * this.lift;
          q.yaw += turn(q.yaw, foe.yaw) * e;
          if (q.t >= 1) { q.t = -1; q.y = 0; foe.stepped = true; }
        }
      }
      q.m.position.set(q.x, q.y, q.z); q.m.rotation.y = q.yaw; q.m.scale.setScalar(wide);
    });
  }
}

// ---- Dobs: little monsters that stand on each other's heads. Knock the bottom one out and the rest drop. ----

const TIER = 0.5, STAND = 0.15;
export const LIME = [1.5, 2.3, 0.35];
const DOBS = {
  grump: { hex: '#b3165f', dark: '#4c0b3a', pale: '#ee5a8f' },
  peep: { hex: '#e2530f', dark: '#7a1d10', pale: '#ffa03a' },
  crest: { hex: '#5a2fc4', dark: '#24125f', pale: '#a06bf0' },
};
const dobBody = (type) => once(`dob-${type}`, () => {
  const { hex, dark, pale } = DOBS[type], base = rgb(hex), night = rgb(dark), light = rgb(pale);
  const prims = [slab([0, 0.25, 0], [0.47, 0.25, 0.43], 0.2, hex), blob([0.45, 0.17, 0.05], [0.09, 0.12, 0.11], hex, { k: 0.07 }), blob([-0.45, 0.17, 0.05], [0.09, 0.12, 0.11], hex, { k: 0.07 })];
  if (type === 'grump') prims.push(
    limb([-0.26, 0.375, 0.37], [-0.03, 0.325, 0.44], 0.055, 0.05, dark, { k: 0.05 }), limb([0.26, 0.375, 0.37], [0.03, 0.325, 0.44], 0.055, 0.05, dark, { k: 0.05 }),
    limb([-0.2, 0.125, 0.43], [0.2, 0.125, 0.43], 0.042, 0.042, '#1c0413', { cut: true, k: 0.025, paintCut: true }),
    slab([0.1, 0.125, 0.415], [0.035, 0.05, 0.025], 0.014, '#fff0d2', { k: 0.008 }), slab([-0.12, 0.12, 0.41], [0.03, 0.04, 0.025], 0.014, '#fff0d2', { k: 0.008 }));
  if (type === 'peep') prims.push(limb([-0.05, 0.13, 0.44], [0.05, 0.13, 0.44], 0.026, 0.026, '#2b0905', { cut: true, k: 0.02, paintCut: true }));
  if (type === 'crest') {
    prims.push(blob([0, 0.185, 0.45], [0.15, 0.1, 0.1], '#150627', { cut: true, k: 0.03, paintCut: true }), blob([0, 0.12, 0.38], [0.085, 0.035, 0.06], '#e8447a', { k: 0.02 }));
    for (let i = 0; i < 7; i++) { const a = (i / 7) * TAU + 0.45, s = Math.sin(a), c = Math.cos(a); prims.push(limb([s * 0.25, 0.44, c * 0.21 - 0.02], [s * 0.35, 0.66, c * 0.31 - 0.03], 0.075, 0.04, hex, { k: 0.06 })); }
  }
  return rest(sculpt({
    h: 0.03, k: 0.06, prims,
    paint(c, x, y, z, nx, ny) {
      const own = Math.abs(c[0] - base[0]) + Math.abs(c[1] - base[1]) + Math.abs(c[2] - base[2]) < 0.12;
      if (!own) return c;
      c = mix3(base, night, smooth(0.35, -0.7, ny) * 0.75);
      c = mix3(c, light, smooth(0.6, 0.68, noise3(x * 7 + 3, y * 7, z * 7 + type.length)) * 0.75 * smooth(-0.3, 0.3, ny + 0.2));
      if (type === 'crest' && y > 0.6) return mix3(c, LIME, smooth(0.6, 0.66, y));
      if (z < 0.1 && noise3(x * 15 + 7, y * 15, z * 15) > 0.83 && ny < 0.8) return LIME;
      return c;
    },
  }));
});
/** A point on the pillow-shaped body, seen from its middle. */
const onDob = (a, y, out = 0) => { const s = Math.sin(a), c = Math.cos(a), k = 1 / Math.pow(Math.pow(Math.abs(s) / 0.46, 3.4) + Math.pow(Math.abs(c) / 0.42, 3.4), 1 / 3.4); return [s * (k + out), y, c * (k + out)]; };
const dobFoot = () => once('dob-foot', () => rest(sculpt({ h: 0.022, k: 0.04, prims: [blob([0, 0.05, 0.05], [0.1, 0.055, 0.15], '#38102f'), limb([0, 0.06, 0], [0, 0.2, 0], 0.055, 0.06, '#38102f')] })));
export const whites = () => once('dob-white', () => tinted(new THREE.SphereGeometry(1, 18, 12), '#fbf3dc'));
const eyeball = () => once('eyeball', () => skin({ rough: 0.14, coat: 1, rim: 0.15 }));
export const dots = () => once('dob-dot', () => new THREE.SphereGeometry(1, 12, 10));

function dob(type, a) {
  const g = group(type, mesh(dobBody(type), a, 'body')), eyes = [];
  const eye = (x, y, z, r, look = 0) => {
    const e = group('eye', mesh(whites(), eyeball(), 'white', false), mesh(dots(), once('gloss', gloss), 'pupil', false));
    e.children[0].scale.setScalar(r); e.children[1].scale.setScalar(r * 0.56); e.children[1].position.set(0, 0, r * 0.62);
    e.position.set(x, y, z); e.rotation.set(-0.25, look, 0); g.add(e); eyes.push(e);
  };
  if (type === 'grump') { eye(0.15, 0.255, 0.4, 0.062); eye(-0.15, 0.255, 0.4, 0.062); }
  if (type === 'peep') for (let i = 0; i < 9; i++) { const q = (i / 9) * TAU, [x, y, z] = onDob(q, 0.31, -0.015); eye(x, y, z, 0.068, Math.atan2(x, z)); }
  if (type === 'crest') { eye(-0.15, 0.35, 0.385, 0.092); eye(0.16, 0.34, 0.4, 0.058); }
  g.userData.eyes = eyes; g.userData.type = type;
  return g;
}

export class Stack extends Foe {
  constructor(game, x, z, { tiers = 3, size = 1 } = {}) {
    super(game, x, z);
    this.kind = tiers > 1 ? 'stack' : 'crumb'; this.size = size; this.r = 0.57 * size; this.phase = rand(TAU); this.lefty = rand() < 0.5; this.drop = 0; this.hang = 0; this.fallV = 0; this.blink = rand(1, 4);
    const a = this.a = skin({ rough: 0.32, coat: 0.7, grain: 0.12, grainScale: 26, rim: 0.55, rimHex: '#ff9fe0', glow: true });
    const types = tiers === 1 ? [pick(['grump', 'peep', 'crest'])] : [...(rand() < 0.5 ? ['grump', 'peep'] : ['peep', 'grump']), 'crest'];
    this.tiers = types.map((t) => dob(t, a));
    this.body = group('pile', ...this.tiers);
    this.body.scale.setScalar(size);
    const g = group(this.kind, this.body);
    this.feet = new Feet(g, dobFoot(), a, [{ s: 0.2, f: 0.03 }, { s: -0.2, f: 0.03 }], { step: 0.11, lift: 0.045 });
    this.mount(g, a);
    this.group.position.set(0, 0, 0);
  }
  get hp() { return this.tiers.length; }
  get tall() { return (STAND + this.tiers.length * TIER + 0.15) * this.size + this.drop; }
  hit(dmg, dx, dz, by) {
    if (!this.alive) return;
    this.flash = 0.8;
    for (let i = 0; i < Math.min(dmg, 2) && this.tiers.length; i++) {
      const out = this.tiers.shift(), a = Math.atan2(dx, dz) + (i ? 0.5 : 0);
      this.body.remove(out);
      const puck = new Puck(this.game, this, out, Math.sin(a), Math.cos(a)); puck.high = i * TIER * this.size; this.game.foes.push(puck);
      this.drop += TIER * this.size; this.hang = 0.075; this.fallV = 0;
      this.game.tally(1);
    }
    this.game.say('knock', this.pos.x);
    if (!this.tiers.length) { this.alive = false; this.game.defeated(this, 'yelp', 0); this.unmount(); } else this.game.say('yelp', this.pos.x, 0.6);
  }
  update(dt) {
    this.tick(dt);
    this.phase += dt; this.blink -= dt; if (this.blink < -0.12) this.blink = rand(1.2, 4);
    // The rest of the pile hangs in the air for a moment, then notices.
    if (this.drop > 0) {
      this.hang -= dt;
      if (this.hang <= 0) { this.fallV += 24 * dt; this.drop -= this.fallV * dt; if (this.drop <= 0) { this.drop = 0; this.squash = 1; this.game.say('flop', this.pos.x); this.game.splash(this.pos.x, this.pos.z, 4, 1.5); } }
    }
    if (this.leaping(dt)) return;
    const { dx, dz } = this.toPlayer(), n = this.tiers.length, alone = this.kind === 'stack' && n === 1;
    const [sx, sz] = this.steer(dx, dz), top = (this.game.over ? 0.8 : (this.kind === 'crumb' ? 3 : [0, 3.3, 2.3, 1.9][n]) + Math.min(this.game.wave, 14) * 0.05) * (this.drop > 0 ? 0.1 : 1);
    const weave = this.kind === 'crumb' || alone ? Math.sin(this.phase * 4.2) * 0.7 : Math.sin(this.phase * 1.7) * 0.25;
    this.yaw += turn(this.yaw, Math.atan2(sx, sz) + weave) * damp(5, dt);
    this.vel.x = lerp(this.vel.x, Math.sin(this.yaw) * top, damp(7, dt)); this.vel.z = lerp(this.vel.z, Math.cos(this.yaw) * top, damp(7, dt));
    this.pos.x += this.vel.x * dt; this.pos.z += this.vel.z * dt;
    this.bounce(0);
  }
  place(dt) {
    this.feet.update(dt, this, this.size);
    if (this.stepped) this.game.say('patter', this.pos.x, 0.5);
    const v = Math.hypot(this.vel.x, this.vel.z), beat = this.phase * (5 + v * 2.2), q = 1 - this.squash * 0.2 + Math.abs(Math.sin(beat)) * 0.025, wide = 1 / Math.sqrt(q);
    this.body.position.set(this.pos.x, this.y + (STAND - this.squash * 0.035) * this.size + this.drop, this.pos.z);
    this.body.rotation.y = this.yaw;
    const lag = clamp(v / 4) * 0.02;
    this.tiers.forEach((t, i) => {
      const sway = i * 0.05 * (0.6 + this.squash * 1.4);
      t.position.set(Math.sin(beat * 0.5 - i * 0.7) * sway, i * (TIER * q + 0.012), -lag * i * i + Math.cos(beat * 0.5 - i * 0.9) * sway * 0.4);
      t.rotation.y = i ? Math.sin(this.phase * 1.3 + i * 2) * 0.35 : 0;
      t.scale.set(wide, q, wide);
      const shut = this.blink < 0 || this.squash > 0.5 ? 0.12 : 1;
      for (const e of t.userData.eyes) e.scale.y = shut;
    });
  }
}

/** One dob, knocked out of the pile, skating over the wet tiles into whoever is in the way. */
export class Puck extends Foe {
  constructor(game, from, body, dx, dz) {
    super(game, from.pos.x + dx * 0.12, from.pos.z + dz * 0.12);
    this.kind = 'puck'; this.alive = false; this.harm = false; this.from = from; this.size = from.size; this.r = 0.5 * this.size; this.t = 0; this.yaw = from.yaw; this.spin = rand(14, 22) * (rand() < 0.5 ? 1 : -1); this.type = body.userData.type;
    this.vel.set(dx * 12, 0, dz * 12);
    this.a = skin({ rough: 0.32, coat: 0.7, grain: 0.12, grainScale: 26, rim: 0.55, rimHex: '#ff9fe0', glow: true });
    body.traverse((m) => { if (m.material === from.a) m.material = this.a; });
    body.position.set(0, 0, 0); body.rotation.set(0, 0, 0); body.scale.setScalar(this.size);
    for (const e of body.userData.eyes) e.scale.y = 1.25;
    this.mount(group('puck', body), this.a);
    this.flash = 0.7;
  }
  get tall() { return 0.5 * this.size; }
  update(dt) {
    this.tick(dt);
    this.t += dt;
    const f = Math.exp(-1.15 * dt); this.vel.x *= f; this.vel.z *= f; this.spin *= f;
    this.yaw += this.spin * dt;
    this.pos.x += this.vel.x * dt; this.pos.z += this.vel.z * dt;
    if (this.bounce(0.75, 'clack')) this.spin *= -0.8;
    const v = Math.hypot(this.vel.x, this.vel.z);
    for (const o of this.game.foes) {
      if (o === this || o.gone || o.state === 'wait' || o.kind === 'puck' || (o === this.from && this.t < 0.1) || o.y > this.tall || o.y < -0.3 || o.drop > 0.4 * this.size) continue;
      for (const c of o.circles()) {
        const dx = this.pos.x - c.x, dz = this.pos.z - c.z, d = Math.hypot(dx, dz) || 1e-3, need = this.r + c.r;
        if (d >= need) continue;
        const nx = dx / d, nz = dz / d, into = -(this.vel.x * nx + this.vel.z * nz);
        this.pos.x = c.x + nx * need; this.pos.z = c.z + nz * need;
        if (into <= 0) continue;
        this.vel.x += nx * into * 1.5; this.vel.z += nz * into * 1.5;
        if (into > 3 && o.alive && !o.leap && (o.bowled ?? 0) < this.game.time) { o.bowled = this.game.time + 0.3; this.game.sparkle(c.x + nx * c.r, 0.4, c.z + nz * c.r); this.game.say('knock', this.pos.x); o.hit(into > 8 ? 2 : 1, -nx, -nz, 'puck'); }
      }
    }
    // Two of them on the loose knock together like curling stones.
    for (const o of this.game.foes) {
      if (o === this || o.gone || o.kind !== 'puck' || Math.abs((o.high ?? 0) - (this.high ?? 0)) > 0.45 * this.size) continue;
      const dx = this.pos.x - o.pos.x, dz = this.pos.z - o.pos.z, d = Math.hypot(dx, dz) || 1e-3, need = this.r + o.r;
      if (d >= need) continue;
      const nx = dx / d, nz = dz / d, push = (need - d) / 2, into = -((this.vel.x - o.vel.x) * nx + (this.vel.z - o.vel.z) * nz);
      this.pos.x += nx * push; this.pos.z += nz * push; o.pos.x -= nx * push; o.pos.z -= nz * push;
      if (into > 0) { this.vel.x += nx * into; this.vel.z += nz * into; o.vel.x -= nx * into; o.vel.z -= nz * into; if (into > 2) this.game.say('clack', this.pos.x, 0.7); }
      o.settle(); if (o.group) o.place();
    }
    this.settle();
    const boss = this.game.boss;
    if (boss?.eats(this)) { boss.choke(this); this.unmount(); return; }
    if (v > 2 && rand() < dt * 30) this.game.splash(this.pos.x, this.pos.z, 1, 1.4);
    if (this.t > 1.25 || (v < 1.6 && this.t > 0.3)) { this.game.burst(this.pos.x, 0.25, this.pos.z, DOBS[this.type], this.size); this.game.say('pop', this.pos.x, 0.5 + this.size * 0.3); this.unmount(); }
  }
  place(dt = 0) {
    if (this.high > 0) { this.sink = (this.sink ?? 0) + 24 * dt; this.high = Math.max(0, this.high - this.sink * dt); }
    this.group.position.set(this.pos.x, 0.004 + (this.high ?? 0), this.pos.z); this.group.rotation.y = this.yaw;
  }
}

// ---- Bouncer: climbs out of a drain and keeps the grate as a shield. Its back is the soft side. ----

const PLUM = '#471a63', HOLD = 0.95;
const bouncerBody = () => once('bouncer-body', () => {
  const plum = rgb(PLUM), night = rgb('#1b0a30'), rose = rgb('#a8407e');
  const prims = [
    blob([0, 0.5, 0], [0.5, 0.36, 0.42], PLUM), blob([0, 0.84, -0.03], [0.47, 0.42, 0.38], PLUM, { k: 0.14 }), blob([0, 1.13, 0.07], [0.42, 0.27, 0.35], PLUM, { k: 0.12 }),
    limb([-0.33, 1.32, 0.24], [-0.06, 1.24, 0.38], 0.07, 0.06, '#2a0f45', { k: 0.05 }), limb([0.33, 1.32, 0.24], [0.06, 1.24, 0.38], 0.07, 0.06, '#2a0f45', { k: 0.05 }),
    limb([-0.2, 1.0, 0.37], [0.2, 1.0, 0.37], 0.045, 0.045, '#12041f', { cut: true, k: 0.03, paintCut: true }),
    slab([-0.12, 0.985, 0.355], [0.035, 0.055, 0.03], 0.016, '#fff0d2', { k: 0.008 }), slab([0.13, 0.985, 0.355], [0.035, 0.055, 0.03], 0.016, '#fff0d2', { k: 0.008 }),
  ];
  const lumps = [[0, 1.2, -0.27, 0.085], [0.17, 1.03, -0.33, 0.08], [-0.17, 1.03, -0.33, 0.08], [0, 0.86, -0.41, 0.1], [0.24, 0.72, -0.35, 0.085], [-0.24, 0.72, -0.35, 0.085], [0, 0.55, -0.42, 0.085]];
  for (const [x, y, z, r] of lumps) prims.push(ball([x, y, z], r, '#c9ff3a', { k: 0.025 }));
  return sculpt({
    h: 0.036, k: 0.1, prims,
    paint(c, x, y, z, nx, ny) {
      if (z < -0.2) for (const [a, b, d, r] of lumps) if (Math.hypot(x - a, y - b, z - d) < r * 1.12) return LIME;
      if (Math.abs(c[0] - plum[0]) + Math.abs(c[1] - plum[1]) + Math.abs(c[2] - plum[2]) > 0.05) return c;
      c = mix3(plum, night, smooth(0.3, -0.8, ny) * 0.7 + smooth(0.5, 0.2, y) * 0.3);
      return mix3(c, rose, smooth(0.58, 0.68, noise3(x * 5 + 2, y * 5, z * 5)) * 0.6);
    },
  });
});
const bouncerArms = () => once('bouncer-arms', () => sculpt({
  h: 0.034, k: 0.07,
  prims: [1, -1].flatMap((s) => [limb([0.36 * s, 0.02, 0], [0.7 * s, -0.12, 0.44], 0.15, 0.1, PLUM), ball([0.74 * s, -0.12, 0.51], 0.13, '#8a2f73'), ball([0.84 * s, -0.04, 0.54], 0.06, '#8a2f73'), ball([0.86 * s, -0.16, 0.55], 0.06, '#8a2f73')]),
}));

export class Bouncer extends Foe {
  constructor(game, drain) {
    super(game, drain.x, drain.z);
    this.kind = 'bouncer'; this.hp = 5; this.r = 0.55; this.points = 3; this.drain = drain; this.state = 'wait'; this.t = 0; this.push = 0.35; this.harm = false; this.up = 1; this.lean = 0; this.y = -1.75; this.wob = 0; this.lefty = rand() < 0.5;
    this.shield = [{ f: 0.72, s: 0, r: 0.3 }, { f: 0.72, s: 0.45, r: 0.3 }, { f: 0.72, s: -0.45, r: 0.3 }, { f: 0.72, s: 0.82, r: 0.29 }, { f: 0.72, s: -0.82, r: 0.29 }];
    this.slim = [{ f: 0.34, s: 0, r: 0.76 }, { f: -0.34, s: 0, r: 0.76 }];     // with the grate overhead, long side first
    this.parts = []; this.squeeze = false; this.side = 0;
    const { dx, dz } = this.toPlayer(); this.yaw = Math.abs(dx) > Math.abs(dz) ? 0 : dz > 0 ? 0 : Math.PI;
    const a = skin({ rough: 0.3, coat: 0.8, grain: 0.15, grainScale: 18, rim: 0.6, rimHex: '#ff8fd8', glow: true });
    this.trunk = group('trunk', mesh(bouncerBody(), a, 'body'));
    for (const s of [1, -1]) {
      const e = group('eye', mesh(whites(), eyeball(), 'white', false), mesh(dots(), once('gloss', gloss), 'pupil', false));
      e.children[0].scale.setScalar(0.095); e.children[1].scale.setScalar(0.05); e.children[1].position.set(0, 0.01, 0.062);
      e.position.set(0.185 * s, 1.185, 0.36); e.rotation.x = -0.45; this.trunk.add(e);
    }
    this.arms = group('arms', mesh(bouncerArms(), a, 'arms'));
    this.arms.position.y = HOLD;
    this.hold = new THREE.Object3D(); this.hold.position.set(0, -0.1, 0.705); this.hold.rotation.x = Math.PI / 2; this.arms.add(this.hold);
    this.body = group('bouncer-body', this.trunk, this.arms);
    const g = group('bouncer', this.body);
    this.feet = new Feet(g, once('bouncer-foot', () => rest(sculpt({ h: 0.03, k: 0.05, prims: [blob([0, 0.07, 0.07], [0.16, 0.075, 0.22], '#2a0f45'), limb([0, 0.1, 0], [0, 0.3, 0], 0.1, 0.12, '#2a0f45')] }))), a, [{ s: 0.23, f: 0.02 }, { s: -0.23, f: 0.02 }], { step: 0.17, lift: 0.07 });
    this.mount(g, a);
    this.group.position.set(0, 0, 0); this.group.visible = false;
  }
  get tall() { return 1.5; }
  circles() { if (this.y < -0.4) { this.spots.length = 0; return this.spots; } return super.circles(); }
  hit(dmg, dx, dz, by) {
    if (!this.alive || this.state === 'wait' || this.state === 'rise') return;
    const front = -(dx * Math.sin(this.yaw) + dz * Math.cos(this.yaw));
    if (front > 0.3 && this.state !== 'stun' && by !== 'fish' && this.up < 0.4) {
      this.vel.x += dx * 1.2; this.vel.z += dz * 1.2; this.flash = 0.12;
      this.game.say('grate', this.pos.x, 0.5); this.game.sparkle(this.pos.x - dx * 0.8, 0.7, this.pos.z - dz * 0.8, 10);
      return;
    }
    this.hp -= dmg; this.flash = 1; this.squash = 0.6; this.vel.x += dx * 2.5; this.vel.z += dz * 2.5;
    this.game.say('slap', this.pos.x);
    if (this.hp <= 0) {
      this.alive = false;
      this.game.burst(this.pos.x, 0.8, this.pos.z, { hex: PLUM, dark: '#1b0a30', pale: '#c9ff3a' }, 1.7);
      this.game.market.returnGrate(this.drain);
      this.game.defeated(this, 'growl');
      this.unmount();
    }
  }
  /** Somewhere open beside the drain to jump to, on the mouse's side if it can. */
  settle() { if (this.state !== 'wait' && this.state !== 'rise') super.settle(); }      // nothing pushes it off its own drain
  landing() {
    const { dx, dz } = this.toPlayer(), a0 = Math.atan2(dx, dz), m = this.game.market;
    let best = null, cost = 1e9;
    for (let i = 0; i < 24; i++) for (const d of [2.5, 3.1]) {
      const a = a0 + (i / 24) * TAU, x = this.drain.x + Math.sin(a) * d, z = this.drain.z + Math.cos(a) * d, c = Math.abs(turn(a0, a)) + (d > 3 ? 0.3 : 0);
      if (c < cost && m.gap(x, z) > 1.05 && m.inside(x, z, 1.2) && Math.hypot(x - this.game.player.pos.x, z - this.game.player.pos.z) > 1.9) { best = { x, z }; cost = c; }
    }
    return best;
  }
  update(dt) {
    this.tick(dt);
    this.t += dt;
    const g = this.game, { dx, dz, d } = this.toPlayer();
    if (this.state === 'wait') {
      this.drain.rattle = 1;
      if (this.t > 0.7) { const to = this.landing(); if (!to) { this.t = 0.3; return; } this.to = to; this.state = 'rise'; this.t = 0; this.drain.rattle = 0; this.drain.taken = true; this.group.visible = true; g.splash(this.pos.x, this.pos.z, 18, 3.4); g.say('drain', this.pos.x); }
      return;
    }
    if (this.state === 'rise') {
      this.y = lerp(-1.75, -0.02, smooth(0, 1, this.t / 0.42));
      if (this.t >= 0.42) { this.state = 'leap'; this.t = 0; this.burst(this.pos, this.to, 0); this.leap.top = 1.5; this.leap.time = 0.6; this.yaw0 = this.yaw; this.yaw = this.yaw0; }
      return;
    }
    if (this.state === 'leap') {
      this.yaw = this.yaw0 + turn(this.yaw0, Math.atan2(this.leap.to.x - this.leap.from.x, this.leap.to.z - this.leap.from.z)) * clamp(this.leap.t * 1.6 - 0.2);
      this.up = 1 - smooth(0.35, 0.9, this.leap.t);
      this.leaping(dt);
      if (!this.leap) { this.up = 0; this.state = 'stalk'; this.t = 0; this.harm = true; this.parts = this.shield; g.shake(0.2); g.say('thud', this.pos.x, 0.5); g.market.blast(this.pos.x, this.pos.z, 2.4, 3); }
      return;
    }
    let want = 0;
    if (this.state === 'stalk') {
      // Too narrow for a shield? Then the grate goes up over its head, and its front is open.
      if (g.time > (this.plan ?? 0)) {
        this.plan = g.time + 0.35; const p = g.player.pos, wide = !!g.paths.way(this.pos, p, 1.05, true);
        if (!wide) this.squeeze = true; else if (g.market.gap(this.pos.x, this.pos.z) > 1.12) this.squeeze = false;
        this.parts = this.squeeze ? this.slim : this.shield;
      }
      const [sx, sz] = this.steer(dx, dz, 1.9);
      this.yaw += clamp(turn(this.yaw, Math.atan2(sx, sz)), -1.9 * dt, 1.9 * dt);
      want = (g.over ? 0.5 : this.squeeze ? 2.1 : 1.5) + Math.max(0, -this.carried * Math.sin(this.yaw));      // it leans into a belt that runs the other way
      if (this.t > 1.1 && d < 8.5 && !g.over && this.up < 0.05 && Math.abs(turn(this.yaw, Math.atan2(dx, dz))) < 0.35 && g.paths.clear(this.pos.x, this.pos.z, this.pos.x + (dx / d) * Math.min(d, 5), this.pos.z + (dz / d) * Math.min(d, 5), 0.95)) { this.state = 'wind'; this.t = 0; g.say('growl', this.pos.x, 0.7); }
    } else if (this.state === 'wind') {
      this.yaw += clamp(turn(this.yaw, Math.atan2(dx, dz)), -1.2 * dt, 1.2 * dt);
      want = -0.8;
      if (this.t > 0.62) { this.state = 'charge'; this.t = 0; g.say('rush', this.pos.x); }
    } else if (this.state === 'charge') {
      want = 8.4;
      this.yaw += clamp(turn(this.yaw, Math.atan2(dx, dz)), -0.45 * dt, 0.45 * dt);
      if (rand() < dt * 30) g.splash(this.pos.x, this.pos.z, 1, 2);
      for (const o of g.foes) if (o !== this && o.alive && !o.leap && o.state !== 'wait' && (o.bowled ?? 0) < g.time && o.kind !== 'bouncer') {
        const fx = this.pos.x + Math.sin(this.yaw) * 0.75, fz = this.pos.z + Math.cos(this.yaw) * 0.75;
        if (Math.hypot(o.pos.x - fx, o.pos.z - fz) < o.r + 0.75) { o.bowled = g.time + 0.4; o.hit(1, Math.sin(this.yaw), Math.cos(this.yaw), 'bump'); g.say('grate', this.pos.x, 0.5); }
      }
      if (this.t > 1.25 || g.over) { this.state = 'stalk'; this.t = 0; }
    } else if (this.state === 'stun') {
      this.wob = Math.sin(this.t * 15) * 0.16 * (1 - this.t / 1.7);
      if (this.t > 1.7) { this.state = 'stalk'; this.t = 0; this.wob = 0; }
    }
    this.up = lerp(this.up, this.squeeze ? 1 : 0, damp(7, dt)); this.side = lerp(this.side, this.squeeze ? 1 : 0, damp(6, dt)); if (this.up < 0.01 && !this.squeeze) this.up = this.side = 0;
    const k = damp(this.state === 'charge' ? 9 : 6, dt);
    this.vel.x = lerp(this.vel.x, Math.sin(this.yaw) * want, k); this.vel.z = lerp(this.vel.z, Math.cos(this.yaw) * want, k);
    this.harm = this.state !== 'stun';
    this.pos.x += this.vel.x * dt; this.pos.z += this.vel.z * dt;
    const v = Math.hypot(this.vel.x, this.vel.z), n = this.bounce(0.3);
    if (n && this.state === 'charge' && v > 4 && -(n.x * Math.sin(this.yaw) + n.z * Math.cos(this.yaw)) > 0.45) {
      this.state = 'stun'; this.t = 0; this.squash = 1; g.shake(0.4); g.say('grate', this.pos.x, 1); g.sparkle(this.pos.x + Math.sin(this.yaw) * 0.85, 0.8, this.pos.z + Math.cos(this.yaw) * 0.85, 18); g.market.blast(this.pos.x, this.pos.z, 2.6, 3);
    }
    this.lean = lerp(this.lean, this.state === 'charge' ? 0.16 : this.state === 'wind' ? -0.12 : 0, damp(10, dt));
  }
  place(dt) {
    if (!this.group.visible) return;
    this.feet.update(dt, this, 1, this.state === 'rise' ? 0.6 : 1);      // feet together to fit through the drain
    if (this.stepped) { this.game.say('stomp', this.pos.x, this.state === 'charge' ? 0.8 : 0.4); this.game.splash(this.pos.x, this.pos.z, 1, 1.2); }
    const q = 1 - this.squash * 0.1;
    this.body.position.set(this.pos.x, this.y + 0.1, this.pos.z);
    this.body.rotation.y = this.yaw + this.wob;
    this.trunk.scale.set(1 / Math.sqrt(q), q, 1 / Math.sqrt(q));
    this.trunk.rotation.x = this.lean; this.trunk.position.z = -Math.max(0, this.lean) * 0.5;
    this.arms.rotation.set(-this.up * Math.PI / 2, this.side * Math.PI / 2, 0, 'YXZ');
    if (this.drain.taken) { this.body.updateMatrixWorld(true); this.hold.matrixWorld.decompose(this.drain.mesh.position, this.drain.mesh.quaternion, this.v ??= new THREE.Vector3()); }
  }
}

// ---- Peeker: creeps up whenever you look elsewhere. Aim at it and it stops and hides behind its hands. ----

const NIGHT = '#1c2350';
const peekerBody = () => once('peeker-body', () => sculpt({
  h: 0.03, k: 0.09,
  prims: [
    limb([0, 0.42, 0], [0, 1.3, -0.02], 0.33, 0.29, NIGHT), blob([0, 0.5, -0.04], [0.36, 0.3, 0.34], NIGHT), blob([0, 1.42, 0.03], [0.32, 0.3, 0.29], NIGHT),
    ball([0.3, 1.16, -0.02], 0.1, NIGHT), ball([-0.3, 1.16, -0.02], 0.1, NIGHT),
    limb([-0.17, 1.27, 0.27], [0, 1.22, 0.33], 0.04, 0.045, '#05060f', { cut: true, k: 0.02, paintCut: true }), limb([0.17, 1.27, 0.27], [0, 1.22, 0.33], 0.04, 0.045, '#05060f', { cut: true, k: 0.02, paintCut: true }),
    ...[-0.15, -0.09, -0.03, 0.03, 0.09, 0.15].map((x, i) => limb([x, 1.285 - 0.055 * (1 - Math.abs(x) / 0.17), 0.295 - Math.abs(x) * 0.2], [x, 1.235 - 0.05 * (1 - Math.abs(x) / 0.17), 0.3 - Math.abs(x) * 0.2], 0.018, 0.012, '#f3f0dc', { k: 0.006 })),
  ],
  paint(c, x, y, z, nx, ny) {
    if (c[0] > 0.3 || (z > 0.2 && Math.abs(y - 1.25) < 0.08 && Math.abs(x) < 0.22)) return c;
    c = mix3(c, rgb('#0a0d24'), smooth(0.2, -0.6, ny) * 0.7);
    return mix3(c, rgb('#b9dcec'), smooth(0.35, 0.85, ny + (noise3(x * 9, y * 9, z * 9) - 0.5) * 0.7) * smooth(0.7, 1.4, y) * 0.8);   // rime from the cold store
  },
}));
const peekerHand = () => once('peeker-hand', () => sculpt({ h: 0.022, k: 0.03, prims: [blob([0, 0.03, 0], [0.085, 0.085, 0.045], '#39438a'), ...[-0.075, -0.027, 0.027, 0.075].map((x, i) => limb([x * 0.8, 0.08, 0], [x * 1.5, 0.27 - Math.abs(x) * 0.6, 0.02], 0.026, 0.016, '#39438a')), limb([0.07, 0.0, 0], [0.15, 0.06, 0.01], 0.025, 0.017, '#39438a')] }));

export class Peeker extends Foe {
  constructor(game, x, z) {
    super(game, x, z);
    this.kind = 'peeker'; this.hp = 4; this.r = 0.47; this.points = 2; this.cover = 0; this.t = rand(3); this.lefty = rand() < 0.5; this.push = 0.8; this.calm = 0; this.parts = [{ f: 0.52, s: 0.26, r: 0.16 }, { f: 0.52, s: -0.26, r: 0.16 }];      // hands held out in front
    const a = skin({ rough: 0.5, coat: 0.35, grain: 0.2, grainScale: 24, rim: 0.7, rimHex: '#8fb8ff', glow: true });
    this.body = group('peeker-body', mesh(peekerBody(), a, 'body'));
    const glow = once('peeker-eye', () => new THREE.MeshBasicMaterial({ color: new THREE.Color(1.7, 2.6, 0.5) }));
    this.eyes = [1, -1].map((s) => { const e = mesh(dots(), glow, 'eye', false); e.position.set(0.115 * s, 1.46, 0.292); e.scale.set(0.042, 0.055, 0.03); this.body.add(e); return e; });
    this.arms = [1, -1].map((s) => {
      const tube = new Tube({ n: 9, m: 9, wide: (u) => lerp(0.07, 0.04, u) * (u === 0 ? 0.5 : 1), tint: (u) => mix3(rgb(NIGHT), rgb('#39438a'), u), material: a, name: 'arm' }), hand = mesh(peekerHand(), a, 'hand');
      if (s < 0) hand.scale.x = -1;
      this.body.add(tube.mesh, hand);
      return { s, tube, hand, pts: Array.from({ length: 9 }, () => new THREE.Vector3()) };
    });
    this.side = new THREE.Vector3(1, 0, 0);
    const g = group('peeker', this.body);
    this.feet = new Feet(g, once('peeker-foot', () => rest(sculpt({ h: 0.022, k: 0.03, prims: [limb([0, 0.05, 0], [0, 0.3, 0], 0.05, 0.07, NIGHT), blob([0, 0.03, 0.03], [0.07, 0.035, 0.1], NIGHT)] }))), a, [{ s: 0.17, f: 0.1 }, { s: -0.17, f: 0.1 }, { s: 0, f: -0.17 }], { step: 0.1, lift: 0.05 });
    this.mount(g, a);
    this.group.position.set(0, 0, 0);
  }
  get tall() { return 1.75; }
  /** Is the mouse aiming this way? */
  seen() {
    const p = this.game.player, { dx, dz, d } = this.toPlayer();
    return !this.game.over && d < 12 && Math.abs(turn(p.aim, Math.atan2(-dx, -dz))) < (this.cover > 0.5 ? 0.5 : 0.36);
  }
  hit(dmg, dx, dz) {
    if (!this.alive) return;
    this.hp -= dmg; this.flash = 1; this.squash = 0.6; this.vel.x += dx * 5; this.vel.z += dz * 5;
    if (this.hp <= 0) { this.alive = false; this.game.burst(this.pos.x, 0.9, this.pos.z, { hex: NIGHT, dark: '#0a0d24', pale: '#b9dcec' }, 1.1); this.game.defeated(this, 'shiver'); this.unmount(); } else this.game.say('crack', this.pos.x, 0.5);
  }
  update(dt) {
    this.tick(dt);
    this.t += dt;
    if (this.leaping(dt)) return;
    const { dx, dz, d } = this.toPlayer(), look = this.seen() && this.inView(dt);
    if (look && !this.was) this.game.say('gasp', this.pos.x, 0.6);
    this.was = look; this.calm = look ? this.calm + dt : 0;
    this.cover = lerp(this.cover, look ? 1 : 0, damp(look ? 22 : 7, dt)); this.tucked = this.cover > 0.5;
    const top = look ? 0 : this.game.over ? 0.7 : 4.0 + (d < 3 ? 0.9 : 0), [sx, sz] = this.steer(dx, dz);
    this.yaw += turn(this.yaw, look ? Math.atan2(dx, dz) : Math.atan2(sx, sz)) * damp(look ? 3 : 8, dt);
    const k = damp(look ? 18 : 5, dt);
    this.vel.x = lerp(this.vel.x, Math.sin(this.yaw) * top, k); this.vel.z = lerp(this.vel.z, Math.cos(this.yaw) * top, k);
    this.pos.x += this.vel.x * dt; this.pos.z += this.vel.z * dt;
    this.bounce(0.2);
  }
  place(dt) {
    this.feet.update(dt, this);
    const v = Math.hypot(this.vel.x, this.vel.z), q = 1 - this.squash * 0.12, shake = this.cover > 0.7 ? Math.sin(this.t * 47) * 0.008 : 0;
    this.body.position.set(this.pos.x + shake, this.y + 0.02, this.pos.z);
    this.body.rotation.set(0, this.yaw, Math.sin(this.t * 6) * 0.03 * clamp(v), 'YXZ');
    this.body.scale.set(1 / Math.sqrt(q), q, 1 / Math.sqrt(q));
    // Now and then one hand slips, to see whether you are still there.
    const peep = this.calm > 1 ? smooth(0, 0.3, Math.sin(this.calm * 1.6)) * 0.16 : 0, c = this.cover;
    for (const a of this.arms) {
      const s = a.s, wave = Math.sin(this.t * 5 + s) * 0.06 * (1 - c), tx = s * lerp(0.26, 0.12, c), ty = lerp(1.18 + wave, 1.345 - (s > 0 ? peep : 0), c), tz = lerp(0.66, 0.425, c);
      const ex = s * lerp(0.46, 0.5, c), ey = lerp(0.98, 1.0, c), ez = lerp(0.3, 0.26, c);
      for (let i = 0; i < 9; i++) { const u = i / 8, p = (1 - u) * (1 - u), m = 2 * u * (1 - u), r = u * u; a.pts[i].set(s * 0.3 * p + ex * m + tx * r, 1.16 * p + ey * m + ty * r, -0.02 * p + ez * m + tz * r); }
      a.tube.update(a.pts, this.side);
      a.hand.position.set(tx, ty, tz); a.hand.rotation.set(lerp(1.15, -0.12, c), 0, s * lerp(0.1, 0.12, c));
    }
  }
}

// ---- Pufferfish: hops, swells up when close, and leaves like a balloon ----

const puffBody = () => once('puff-body', () => {
  const top = rgb('#c98a1e'), back = rgb('#7a4a12'), cream = rgb('#f3e7c6'), spot = rgb('#3d2310');
  return sculpt({
    h: 0.075, k: 0.12,
    prims: [
      ball([0, 0, 0], 0.98, '#c98a1e'),
      blob([0, 0.0, 0.98], [0.26, 0.1, 0.14], '#d8896a', { k: 0.08 }), blob([0, -0.16, 0.95], [0.22, 0.09, 0.13], '#d8896a', { k: 0.08 }),
      limb([0, 0.05, -0.85], [0, 0.1, -1.2], 0.3, 0.14, '#c98a1e', { k: 0.2 }),
    ],
    paint(c, x, y, z) {
      if (z > 0.9 && Math.abs(x) < 0.32 && Math.abs(y + 0.07) < 0.24) return c;
      c = mix3(top, back, smooth(0.45, 0.95, y));
      const cell = noise3(x * 3.4 + 9, y * 3.4, z * 3.4);
      c = mix3(c, spot, smooth(0.62, 0.7, cell) * smooth(-0.15, 0.2, y) * 0.9);
      return mix3(c, cream, smooth(0.08, -0.22, y));
    },
  });
});
const finShape = (w, l, hex) => {
  const g = sculpt({ h: 0.035, k: 0.06, prims: [0, 1, 2, 3, 4].map((i) => { const a = lerp(-0.6, 0.6, i / 4); return limb([0, 0, 0], [Math.sin(a) * w, 0, Math.cos(a) * l], 0.05, 0.05, i % 2 ? hex : '#f0b43c'); }) });
  return g;
};
const SPIKES = 84;

export class Puffer extends Foe {
  constructor(game, x, z, jumbo = false) {
    super(game, x, z);
    this.kind = 'puffer'; this.jumbo = jumbo; this.hp = jumbo ? 30 : 4; this.size = jumbo ? 1.25 : 0.5; this.points = jumbo ? 5 : 1; this.push = jumbo ? 0.15 : 1;
    this.puff = 0; this.want = 0; this.state = 'hop'; this.t = rand(0.4); this.rest = 0; this.r = this.size; this.lefty = rand() < 0.5; this.parts = [{ f: 0, s: 1, r: 0.2 }, { f: 0, s: -1, r: 0.2 }, { f: -1, s: 0, r: 0.2 }];   // fins and tail
    const a = skin({ rough: 0.34, coat: 0.55, grain: 0.05, grainScale: 9, rim: 0.3 }), f = skin({ rough: 0.4, coat: 0.4, rim: 0.35 });
    this.body = group('puffer-body', mesh(puffBody(), a, 'ball'));
    const spikeGeo = once('spike', () => tinted(new THREE.ConeGeometry(0.05, 1, 7).translate(0, 0.42, 0), '#f6ead0'));
    this.spikes = new THREE.InstancedMesh(spikeGeo, f, SPIKES);
    this.spikes.name = 'spikes'; this.spikes.castShadow = true; this.spikes.frustumCulled = false;
    this.dirs = [];
    for (let i = 0; this.dirs.length < SPIKES; i++) {
      const y = 1 - ((i % 100) + 0.5) / 50, r = Math.sqrt(1 - y * y), n = new THREE.Vector3(Math.cos(i * 2.39996) * r, y, Math.sin(i * 2.39996) * r);
      if (i > 400) break;
      if (n.z < 0.74 && !(n.z < -0.86) && Math.hypot(Math.abs(n.x) - 0.66, n.y - 0.46, n.z - 0.58) > 0.36 && Math.hypot(Math.abs(n.x) - 0.97, n.y + 0.05, n.z) > 0.25) this.dirs.push(n);
      if (i >= 99) break;
    }
    this.spikes.count = this.dirs.length;
    this.body.add(this.spikes);
    this.fins = [];
    for (const s of [1, -1]) {
      const eye = group('eye', mesh(once('puff-eye', () => tinted(new THREE.SphereGeometry(0.24, 20, 14), '#f7f2e2')), f, 'white'), mesh(once('puff-pupil', () => new THREE.SphereGeometry(0.15, 16, 12)), once('gloss', gloss), 'pupil'));
      eye.position.set(0.6 * s, 0.44, 0.56); eye.children[1].position.set(0.035 * s, 0.02, 0.12);
      const fin = mesh(once('fin', () => finShape(0.4, 0.5, '#d98a1e')), f, 'fin');
      fin.position.set(1.06 * s, -0.05, 0.02);
      this.fins.push(fin);
      this.body.add(eye, fin);
    }
    this.tail = mesh(once('fin', () => finShape(0.4, 0.5, '#d98a1e')), f, 'tail-fin');
    this.tail.position.set(0, 0.1, -1.4); this.tail.rotation.set(0, Math.PI, Math.PI / 2);
    this.body.add(this.tail);
    this.o = new THREE.Object3D(); this.up = new THREE.Vector3(0, 1, 0);
    this.mount(group(jumbo ? 'jumbo-puffer' : 'puffer', this.body), a, f);
  }
  hit(dmg, dx, dz, by) {
    if (!this.alive) return;
    this.hp -= dmg; this.flash = this.jumbo ? 0.1 : 1; this.squash = Math.max(this.squash, 0.8);      // the giant fills too much of the screen to flash white
    const kick = (by === 'shot' ? 5.5 : 7) * (this.jumbo ? 0.14 : 1);
    this.vel.x += dx * kick; this.vel.z += dz * kick;
    if (this.hp <= 0) {
      this.alive = false; this.harm = false; this.state = 'whoosh'; this.t = 0; this.heading = Math.atan2(dx, dz); this.curl = rand(4, 8) * (rand() < 0.5 ? 1 : -1);
      this.life = this.jumbo ? 2.6 : 1.5; this.puff = Math.max(this.puff, 0.85);
      this.game.defeated(this, this.jumbo ? 'whoosh-big' : 'whoosh');
    } else this.game.say('boing', this.pos.x);
  }
  /** The giant doesn't squeeze round boxes. If there is no way through for it, it jumps clean over them. */
  vault(d) {
    if (!this.jumbo || this.game.over || this.puff > 0.25) return false;
    const p = this.game.player.pos, g = this.game, need = this.size * 1.75;
    if (g.paths.clear(this.pos.x, this.pos.z, p.x, p.z, this.size * 1.1) && g.market.gap(this.pos.x, this.pos.z) > need) return false;
    if (g.paths.way(this.pos, p, this.size * 1.3, true) && g.market.gap(this.pos.x, this.pos.z) > this.size * 1.2) return false;
    let best = null, cost = 1e9;
    for (let i = 0; i < 40; i++) {
      const a = (i / 20) * TAU, far = i < 20 ? 4.2 : 5.6, x = p.x + Math.sin(a) * far, z = p.z + Math.cos(a) * far, c = Math.hypot(x - this.pos.x, z - this.pos.z);
      if (c > 1.5 && c < cost && c < 11 && g.market.inside(x, z, need) && g.market.gap(x, z) > need && g.paths.clear(x, z, p.x, p.z, 0.4)) { best = { x, z }; cost = c; }
    }
    if (!best) return false;
    this.burst(this.pos, best, 0); this.leap.time = 0.85 + cost * 0.03; this.leap.top = 3.4; this.rest = 0.6; this.t = Math.min(this.t, 0.4);
    g.say('inhale', this.pos.x, 0.5); g.say('hop', this.pos.x, 1); return true;
  }
  hop(dirx, dirz, dist, time) {
    this.air = { t: 0, time, h: 0.35 + dist * 0.17 };
    this.vel.x = (dirx * dist) / time; this.vel.z = (dirz * dist) / time;
  }
  update(dt) {
    this.tick(dt);
    this.t += dt;
    if (this.state === 'whoosh') return this.whoosh(dt);
    if (!this.leaping(dt)) {
      const { dx, dz, d } = this.toPlayer(), near = this.jumbo ? 99 : 4.6;
      this.yaw += turn(this.yaw, Math.atan2(dx, dz)) * damp(this.air ? 2 : 6, dt);
      if (this.air) {
        const a = this.air; a.t += dt / a.time;
        this.y = Math.sin(Math.min(1, a.t) * Math.PI) * a.h;
        if (a.t >= 1) {
          this.air = null; this.y = 0; this.squash = 1; this.rest = this.want ? 0.1 : rand(0.22, 0.5); this.vel.multiplyScalar(0.12);
          this.game.splash(this.pos.x, this.pos.z, this.jumbo ? 16 : 5, this.jumbo ? 4 : 1.8);
          this.game.market.blast(this.pos.x, this.pos.z, this.r + (this.jumbo ? 3 : 0.7), this.jumbo ? 5 : 1.4);
          this.game.say(this.jumbo ? 'thud' : 'flop', this.pos.x);
          if (this.jumbo) this.game.shake(0.45);
        }
      } else {
        const f = Math.exp(-6 * dt); this.vel.x *= f; this.vel.z *= f;
        this.rest -= dt;
        if (this.want === 0 && d < near && this.t > 1 && (!this.jumbo || this.game.market.gap(this.pos.x, this.pos.z) > this.size * 1.75)) { this.want = 1; this.t = 0; this.rest = 0.45; this.game.say('inflate', this.pos.x); }
        if (this.want === 1 && this.t > (this.jumbo ? 7 : 3.4)) { this.want = 0; this.t = -0.6; this.rest = 1.1; this.game.say('deflate', this.pos.x); }
        if (this.rest <= 0 && !this.vault(d)) {
          const [sx, sz] = this.steer(dx, dz, 1.9), w = rand(-0.3, 0.3), c = Math.cos(w), s = Math.sin(w), calm = this.game.over ? 0.4 : 1;
          this.hop(sx * c + sz * s, sz * c - sx * s, (this.want ? (this.jumbo ? 2.5 : 1.9) : 1.25) * calm, this.want ? (this.jumbo ? 0.72 : 0.42) : 0.4);
          this.game.say('hop', this.pos.x);
        }
      }
      this.pos.x += this.vel.x * dt; this.pos.z += this.vel.z * dt;
      this.bounce(0.5);
    }
    this.puff += (this.want - this.puff) * damp(this.want ? 9 : 5, dt);
    this.grow(this.size * lerp(1, 1.62, this.puff));
  }
  grow(R) {
    const w = R / Math.sqrt(1 - this.squash * 0.24);     // a squashed fish is a wider fish
    this.R = R; this.r = w * lerp(1.1, 1.3, this.puff);
    for (const q of this.parts) { q.s = Math.sign(q.s) * w * 1.08; q.f = Math.sign(q.f) * w * 1.42; q.r = w * 0.45; }
  }
  place() {
    const R = this.R;
    const q = 1 - this.squash * 0.24 + clamp(this.y) * 0.05, wide = 1 / Math.sqrt(q);
    this.body.scale.set(R * wide, R * q, R * wide);
    const len = lerp(0.07, 0.3, this.puff), o = this.o, reach = R * q * (0.95 + 0.93 * len);
    this.group.position.set(this.pos.x, this.y + reach, this.pos.z);
    this.group.rotation.y = this.yaw;
    this.body.rotation.x = this.air ? Math.sin(this.air.t * TAU) * -0.16 : 0;
    this.dirs.forEach((n, i) => { o.position.copy(n).multiplyScalar(0.94); o.quaternion.setFromUnitVectors(this.up, n); o.scale.set(1, len, 1); o.updateMatrix(); this.spikes.setMatrixAt(i, o.matrix); });
    this.spikes.instanceMatrix.needsUpdate = true;
    const w = Math.sin(this.game.time * (this.air || this.puff > 0.5 ? 34 : 11)) * 0.45;
    this.fins.forEach((f, i) => { const s = i ? -1 : 1; f.rotation.set(0, s * (Math.PI / 2 - 0.25), s * w); });
    this.tail.rotation.y = Math.PI + w * 0.5;
  }
  /** Ricochets off whoever is in the way. */
  dodge(knock) {
    for (const o of this.game.foes) {
      if (o === this || o.gone || o.state === 'wait' || this.y > o.y + o.tall || o.y > this.y + this.tall) continue;
      for (const c of o.circles()) {
        const dx = this.pos.x - c.x, dz = this.pos.z - c.z, d = Math.hypot(dx, dz) || 1e-3, need = this.r + c.r;
        if (d >= need) continue;
        this.pos.x = c.x + (dx / d) * need; this.pos.z = c.z + (dz / d) * need;
        if (!knock) continue;
        this.heading = Math.atan2(dx, dz) + rand(-0.5, 0.5);
        if (o.alive && !o.leap && (o.bowled ?? 0) < this.game.time) { o.bowled = this.game.time + 0.5; this.game.say('knock', this.pos.x); o.hit(this.jumbo ? 3 : 1, -dx / d, -dz / d, 'fish'); }
      }
    }
  }
  /** Lets go of all its air. */
  whoosh(dt) {
    const u = this.t / this.life;
    if (u < 1) {
      this.curl += rand(-40, 40) * dt; this.curl = clamp(this.curl, -11, 11);
      this.heading += this.curl * dt;
      const v = (this.jumbo ? 15 : 13) * (1 - u * 0.45);
      this.vel.set(Math.sin(this.heading) * v, 0, Math.cos(this.heading) * v);
      this.pos.x += this.vel.x * dt; this.pos.z += this.vel.z * dt;
      let n = null;
      for (let k = 0; k < 2; k++) n = this.settle({ low: false }) ?? n;
      if (n) { const d = this.vel.x * n.x + this.vel.z * n.z; if (d < 0) this.heading = Math.atan2(this.vel.x - 2 * d * n.x, this.vel.z - 2 * d * n.z); this.game.say('boing', this.pos.x, 0.6); }
      this.y = lerp(this.y, 0.7 + Math.sin(this.t * 13) * 0.25 + (this.jumbo ? 1 : 0.35), damp(9, dt));
      this.yaw = this.heading;
      this.puff = 1 - u;
      if (rand() < dt * 70) this.game.puffs(this.pos.x - Math.sin(this.heading) * this.r, this.y + this.r, this.pos.z - Math.cos(this.heading) * this.r, 1, 0.16);
      if (rand() < dt * 40) this.game.spray(this.pos.x, this.y + this.r, this.pos.z, 1, 3);
      this.dodge(true);
      this.settle({ low: false });
      this.grow(this.size * lerp(1.62, 0.55, u));
    } else {
      // Empty: drops, flops once, and slips away.
      this.vy -= 18 * dt; this.y += this.vy * dt;
      if (this.y <= 0) { if (this.vy < -1) { this.squash = 1; this.game.say('flop', this.pos.x); this.vy = -this.vy * 0.3; } else this.vy = 0; this.y = 0; }
      this.vel.multiplyScalar(Math.exp(-3 * dt));
      this.pos.x += this.vel.x * dt; this.pos.z += this.vel.z * dt;
      this.dodge(false);
      this.settle();
      this.puff = 0;
      const out = clamp((this.t - this.life - 0.9) / 0.3);
      this.grow(this.size * 0.55 * (1 - out * 0.9));
      if (out >= 1) { this.game.splash(this.pos.x, this.pos.z, 10, 2.4); this.unmount(); }
    }
  }
}

// ---- Scallop: claps itself across the floor and spits pearls; soft only while open ----

const FAN = 1.32, DOME = 0.34;
function valve(up) {
  const A = 44, R = 14, pos = [], col = [], idx = [], coral = rgb('#e2685a'), blush = rgb('#f5c1a0'), wine = rgb('#8f2742'), pearl = rgb('#f7e6dc');
  const at = (r, a, inner) => {
    const rib = Math.cos(a * 15), rim = 0.98 + 0.035 * rib * r, x = Math.sin(a) * r * rim, z = Math.cos(a) * r * rim * 0.96;
    let y = 0.05 + DOME * Math.pow(Math.max(0, Math.sin(Math.PI * Math.pow(r, 0.72))), 0.85) * (1 - 0.3 * Math.pow(Math.abs(a) / FAN, 3)) + 0.026 * rib * r;
    if (inner) y = Math.max(0.004, y - 0.05);
    return [x, y * (up ? 1 : -1), z];
  };
  for (const inner of [0, 1]) for (let i = 0; i <= A; i++) for (let j = 0; j <= R; j++) {
    const a = lerp(-FAN, FAN, i / A), r = j / R;
    pos.push(...at(r, a, inner));
    const band = Math.sin(r * 15 + 0.6) * 0.5 + 0.5;
    col.push(...(inner ? pearl : mix3(mix3(coral, blush, smooth(0.45, 0.85, band)), wine, smooth(0.55, 0, r) * 0.6 + smooth(0, -1, Math.cos(a * 15)) * 0.35)));
  }
  const id = (inner, i, j) => inner * (A + 1) * (R + 1) + i * (R + 1) + j;
  const quad = (a, b, c, d, f) => (f ? idx.push(a, c, b, a, d, c) : idx.push(a, b, c, a, c, d));
  for (let i = 0; i < A; i++) for (let j = 0; j < R; j++) for (const inner of [0, 1]) quad(id(inner, i, j), id(inner, i, j + 1), id(inner, i + 1, j + 1), id(inner, i + 1, j), (inner === 1) !== !up);
  for (let i = 0; i < A; i++) quad(id(0, i, R), id(1, i, R), id(1, i + 1, R), id(0, i + 1, R), !up);
  for (let j = 0; j < R; j++) { quad(id(0, 0, j), id(1, 0, j), id(1, 0, j + 1), id(0, 0, j + 1), !up); quad(id(0, A, j), id(0, A, j + 1), id(1, A, j + 1), id(1, A, j), !up); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

export class Scallop extends Foe {
  constructor(game, x, z) {
    super(game, x, z);
    this.kind = 'scallop'; this.hp = 3; this.r = 0.66; this.parts = [{ f: -0.12, s: 0.62, r: 0.5 }, { f: -0.12, s: -0.62, r: 0.5 }, { f: -0.55, s: 0, r: 0.45 }]; this.points = 2; this.state = 'rest'; this.t = rand(0.5); this.open = 0.05; this.want = 0.05; this.hops = 1; this.harm = false; this.push = 1; this.shots = 0; this.lefty = rand() < 0.5;
    const a = skin({ rough: 0.4, coat: 0.6, rim: 0.3, side: THREE.DoubleSide, grain: 0.2, grainScale: 18 }), soft = skin({ rough: 0.35, coat: 0.7, rim: 0.3 });
    this.lower = mesh(once('valve-low', () => valve(false)), a, 'lower-shell');
    this.upper = group('upper-hinge', mesh(once('valve-up', () => valve(true)), a, 'upper-shell'));
    this.soft = group('soft-body', mesh(once('scallop-soft', () => sculpt({
      h: 0.035, k: 0.08, prims: [blob([0, 0, 0.46], [0.5, 0.1, 0.32], '#e58a63'), blob([0, 0.02, 0.4], [0.24, 0.15, 0.2], '#f4d9bf')],
    })), soft, 'mantle'));
    const eyeSkin = once('scallop-eye', () => new THREE.MeshStandardMaterial({ color: '#2f8dff', emissive: '#2b86ff', emissiveIntensity: 1.8, roughness: 0.2 }));
    for (let i = 0; i < 13; i++) { const q = lerp(-1.05, 1.05, i / 12), e = mesh(once('scallop-dot', () => new THREE.SphereGeometry(0.027, 10, 8)), eyeSkin, 'eye-dot', false); e.position.set(Math.sin(q) * 0.86, 0, Math.cos(q) * 0.83); this.soft.add(e); }
    this.pearl = mesh(once('pearl', () => new THREE.SphereGeometry(0.13, 20, 14)), pearlSkin(), 'pearl');
    this.pearl.position.set(0, 0.2, 0.5);
    this.soft.add(this.pearl);
    this.tilt = group('tilt', this.lower, this.upper, this.soft);
    this.tilt.scale.setScalar(1.12);
    this.tilt.position.z = -0.52;
    once('valve-low').computeBoundingBox();
    this.base = -once('valve-low').boundingBox.min.y * 1.12;
    this.mount(group('scallop', this.tilt), a, soft);
  }
  hit(dmg, dx, dz, by) {
    if (!this.alive) return;
    const shut = this.open < 0.25 && by === 'shot';
    this.vel.x += dx * (shut ? 6.5 : 4); this.vel.z += dz * (shut ? 6.5 : 4);
    this.hp -= shut ? 0.34 : dmg; this.flash = shut ? 0.35 : 1;
    if (shut) { this.game.say('ping', this.pos.x); this.game.sparkle(this.pos.x - dx * 0.5, 0.5, this.pos.z - dz * 0.5); }
    if (this.hp <= 0.02) {
      this.alive = false;
      this.game.shards(this.pos.x, 0.4, this.pos.z, 14, ['#e2685a', '#f5c1a0', '#8f2742'], 0.16, dx, dz);
      this.game.defeated(this, 'crack');
      this.unmount();
    } else if (!shut) this.game.say('slap', this.pos.x);
  }
  update(dt) {
    this.tick(dt);
    this.t += dt;
    if (!this.leaping(dt)) {
      const { dx, dz, d } = this.toPlayer();
      const face = Math.atan2(dx, dz);
      if (this.state === 'rest') {
        this.want = 0.05; this.yaw += turn(this.yaw, face) * damp(3, dt);
        if (this.t > 0.7) {
          this.t = 0;
          if (this.hops-- > 0 || this.game.over) {
            const side = this.lefty ? 1 : -1, near = d < 4.5 ? -1 : d > 7.5 ? 1 : 0.1, l = d || 1;
            if (rand() < 0.4) this.lefty = !this.lefty;
            const [sx, sz] = this.steer((dx / l) * near + (dz / l) * side * 0.8, (dz / l) * near - (dx / l) * side * 0.8, 2);
            this.state = 'hop'; this.air = 0; this.vel.set(sx * 4.4, 0, sz * 4.4); this.game.say('clap', this.pos.x);
          } else { this.state = 'aim'; this.game.say('creak', this.pos.x); }
        }
      } else if (this.state === 'hop') {
        this.air += dt / 0.46;
        this.y = Math.sin(Math.min(1, this.air) * Math.PI) * 0.62;
        this.want = Math.abs(Math.sin(this.air * TAU)) * 0.7 + 0.05;
        if (this.air >= 1) { this.y = 0; this.state = 'rest'; this.t = 0; this.squash = 1; this.vel.multiplyScalar(0.25); this.game.splash(this.pos.x, this.pos.z, 5, 1.8); this.game.say('clack', this.pos.x, 0.5); }
      } else if (this.state === 'aim') {
        this.want = 1.0; this.yaw += turn(this.yaw, face) * damp(5, dt);
        if (this.t > 0.75) { this.state = 'spit'; this.t = 0; this.shots = 3; }
      } else if (this.state === 'spit') {
        this.want = 1.0;
        if (this.shots > 0 && this.t > 0.2) {
          this.t = 0; this.shots--; this.squash = 0.6;
          const a = this.yaw + (this.shots - 1) * 0.2;
          this.game.spit(this.pos.x + Math.sin(a) * 1.15, 0.55, this.pos.z + Math.cos(a) * 1.15, a, this);
        } else if (this.shots === 0 && this.t > 0.9) { this.state = 'rest'; this.t = 0; this.hops = 1 + Math.floor(rand(2)); this.game.say('clack', this.pos.x, 0.6); }
      }
      const f = Math.exp(-(this.y > 0 ? 0.3 : 3.2) * dt); this.vel.x *= f; this.vel.z *= f;
      this.pos.x += this.vel.x * dt; this.pos.z += this.vel.z * dt;
      this.bounce(0.6, 'clack');
    }
    this.open = lerp(this.open, this.want, damp(this.want > this.open ? 11 : 20, dt));
  }
  place() {
    const q = 1 - this.squash * 0.12;
    this.group.position.set(this.pos.x, this.y + this.base * q, this.pos.z);
    this.group.scale.set(1, q, 1);
    this.group.rotation.y = this.yaw;
    this.upper.rotation.x = -this.open;
    const lift = smooth(0.15, 0.8, this.open);
    this.pearl.visible = lift > 0.05 && !(this.state === 'spit' && this.shots === 0);
    this.pearl.scale.setScalar(Math.max(0.01, lift));
    this.pearl.material.emissiveIntensity = 0.35 + (this.state === 'aim' ? this.t * 1.3 : 0);
  }
}
export const pearlSkin = () => new THREE.MeshPhysicalMaterial({ color: '#fff1ee', roughness: 0.12, clearcoat: 1, emissive: '#ffc9d6', emissiveIntensity: 0.6, envMapIntensity: 1.6 });

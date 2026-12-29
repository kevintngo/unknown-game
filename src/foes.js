// Everything that has escaped from the ice: whelks, pufferfish, eels and scallops.
import * as THREE from 'three';
import { TAU, clamp, lerp, damp, smooth, turn, rand, rgb, mix3, noise3, ball, blob, limb, sculpt, rest, roundBox, tinted, Tube, skin, mesh, group } from './lib.js';

const shared = new Map();
const once = (key, make) => { if (!shared.has(key)) shared.set(key, make()); return shared.get(key); };
const gloss = () => new THREE.MeshPhysicalMaterial({ color: '#08070b', roughness: 0.1, clearcoat: 1, envMapIntensity: 2 });

class Foe {
  constructor(game, x, z) {
    this.game = game;
    this.pos = new THREE.Vector3(x, 0, z);
    this.vel = new THREE.Vector3();
    this.y = 0; this.vy = 0;
    this.yaw = rand(TAU);
    this.alive = true; this.gone = false; this.harm = true; this.push = 1;
    this.flash = 0; this.squash = 0; this.points = 1;
    this.leap = null;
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
  get tall() { return this.kind === 'puffer' ? this.R * 2.3 : this.kind === 'whelk' ? 1.65 : 1.25; }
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
    if (l.t >= 1) { this.leap = null; this.y = 0; this.squash = 1; this.game.splash(this.pos.x, this.pos.z, 8, 2.2); this.game.say('land', this.pos.x); }
    return true;
  }
  tick(dt) {
    this.flash = Math.max(0, this.flash - dt * 7);
    this.squash *= Math.exp(-7 * dt);
    for (const s of this.skins) s.userData.flash.value = this.flash * 0.9;
  }
  toPlayer() { const p = this.game.player.pos; return { dx: p.x - this.pos.x, dz: p.z - this.pos.z, d: Math.hypot(p.x - this.pos.x, p.z - this.pos.z) }; }
  touches(x, z, r) { return this.y < 1.5 && this.circles().some((c) => Math.hypot(c.x - x, c.z - z) < c.r * 0.92 + r) ? this : null; }
  movers(list) { for (const c of this.circles()) list.push({ x: c.x, z: c.z, y: this.y, r: c.r, vx: this.vel.x, vz: this.vel.z }); }
  bounce(e, sound) {
    const n = this.settle();
    if (!n) return null;
    const v = this.vel.x * n.x + this.vel.z * n.z;
    if (v < 0) { this.vel.x -= n.x * v * (1 + e); this.vel.z -= n.z * v * (1 + e); if (v < -3 && sound) this.game.say(sound, this.pos.x, clamp(-v / 12)); }
    return n;
  }
  /** Walks round boxes instead of into them. */
  steer(dx, dz, look = 1.6) {
    const l = Math.hypot(dx, dz) || 1; let nx = dx / l, nz = dz / l;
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

// ---- Whelk: shoot it and it ducks into its shell, which skates off like a curling stone ----

const whelkShell = () => once('whelk-shell', () => {
  const prims = [];
  for (let i = 0; i < 30; i++) {
    const a = i * 0.46 + 0.6, s = Math.exp(-0.082 * i);
    prims.push(ball([Math.cos(a) * 0.36 * s, 0.34 + 1.05 * (1 - s), Math.sin(a) * 0.36 * s], 0.335 * s, '#d9622b', { k: 0.045 }));
  }
  const cream = rgb('#f2d9b0'), plum = rgb('#5b1f3d'), orange = rgb('#d9622b');
  const g = sculpt({
    h: 0.04, k: 0.045, prims,
    paint(c, x, y, z, nx, ny) {
      const a = Math.atan2(z, x), up = clamp((y - 0.2) / 1.2), wave = Math.sin(a * 9 + y * 5);
      c = mix3(orange, plum, smooth(-0.25, 0.75, ny) * 0.55 + up * 0.35);
      c = mix3(c, cream, smooth(0.35, 0.9, wave) * 0.55 * smooth(0.95, 0.2, up));
      return mix3(c, plum, smooth(-0.2, -0.8, ny) * 0.5 + (noise3(x * 6, y * 6, z * 6) - 0.5) * 0.3);
    },
  });
  g.rotateX(-0.95);
  // Centre it, so that it spins on the spot and one circle fits it.
  g.computeBoundingBox();
  const b = g.boundingBox;
  g.translate(-(b.min.x + b.max.x) / 2, 0, -(b.min.z + b.max.z) / 2);
  return rest(g);
});
const whelkBody = () => once('whelk-body', () => rest(sculpt({
  h: 0.032, k: 0.1,
  prims: [
    blob([0, 0.1, 0.16], [0.44, 0.115, 0.82], '#d8b48c'), limb([0, 0.2, 0.6], [0, 0.4, 0.94], 0.21, 0.17, '#d8b48c'),
    limb([0.09, 0.5, 0.98], [0.17, 0.86, 1.06], 0.055, 0.035, '#c99d72', { k: 0.05 }), limb([-0.09, 0.5, 0.98], [-0.17, 0.86, 1.06], 0.055, 0.035, '#c99d72', { k: 0.05 }),
    ball([0.1, 0.32, 1.06], 0.07, '#c99d72', { k: 0.06 }), ball([-0.1, 0.32, 1.06], 0.07, '#c99d72', { k: 0.06 }),
  ],
  paint: (c, x, y, z) => mix3(c, rgb('#5a3830'), smooth(0.56, 0.72, noise3(x * 11, y * 11, z * 11)) * 0.7),
})));

export class Whelk extends Foe {
  constructor(game, x, z) {
    super(game, x, z);
    this.kind = 'whelk'; this.hp = 3; this.r = 0.78; this.parts = [{ f: 0.68, s: 0, r: 0.56 }]; this.state = 'crawl'; this.t = 0; this.out = 1; this.spin = 0; this.phase = rand(TAU); this.lefty = rand() < 0.5;
    const a = skin({ rough: 0.35, coat: 0.6, grain: 0.1, grainScale: 12, rim: 0.3 }), b = skin({ rough: 0.35, coat: 0.5, rim: 0.3 });
    this.shell = mesh(whelkShell(), a, 'shell');
    this.body = group('soft-body', mesh(whelkBody(), b, 'foot'));
    for (const s of [1, -1]) { const e = mesh(once('whelk-eye', () => new THREE.SphereGeometry(0.066, 14, 10)), once('gloss', gloss), 'eye'); e.position.set(0.17 * s, 0.895, 1.06); this.body.add(e); }
    this.mount(group('whelk', this.shell, this.body), a, b);
  }
  hit(dmg, dx, dz, by) {
    if (!this.alive) return;
    this.hp -= dmg; this.flash = 1;
    const kick = by === 'shot' ? 8.5 : 5;
    this.vel.x += dx * kick; this.vel.z += dz * kick; this.spin += rand(9, 16) * (rand() < 0.5 ? 1 : -1);
    if (this.state !== 'puck') this.game.say('duck', this.pos.x);
    this.state = 'puck'; this.t = 0;
    if (this.hp <= 0) {
      this.alive = false;
      this.game.shards(this.pos.x, 0.5, this.pos.z, 16, ['#d9622b', '#8a2f3f', '#f2d9b0'], 0.17, dx, dz);
      this.game.defeated(this, 'crack');
      this.unmount();
    }
  }
  update(dt) {
    this.tick(dt);
    this.t += dt; this.phase += dt;
    this.tucked = this.state !== 'crawl' && this.out < 0.3;
    if (!this.leaping(dt)) {
      const { dx, dz, d } = this.toPlayer();
      if (this.state === 'crawl') {
        const [sx, sz] = this.steer(dx, dz), pulse = 0.65 + 0.5 * Math.max(0, Math.sin(this.phase * 5)), v = this.game.over ? 0.35 : 1.75 + this.game.wave * 0.05;
        this.yaw += turn(this.yaw, Math.atan2(sx, sz)) * damp(3.2, dt);
        this.vel.x = lerp(this.vel.x, Math.sin(this.yaw) * v * pulse, damp(8, dt)); this.vel.z = lerp(this.vel.z, Math.cos(this.yaw) * v * pulse, damp(8, dt));
        this.out = lerp(this.out, 1, damp(6, dt));
      } else {
        // Out of sight in the shell, sliding on the wet tiles.
        this.out = lerp(this.out, 0, damp(26, dt));
        const f = Math.exp(-0.85 * dt); this.vel.x *= f; this.vel.z *= f; this.spin *= Math.exp(-0.9 * dt);
        this.yaw += this.spin * dt;
        const v = Math.hypot(this.vel.x, this.vel.z);
        if (v > 3.2) for (const o of this.game.foes) {
          if (o === this || !o.alive || o.leap || (o.bowled ?? 0) > this.game.time) continue;
          if (!o.touches(this.pos.x, this.pos.z, this.r)) continue;
          const nx = (o.pos.x - this.pos.x), nz = (o.pos.z - this.pos.z), l = Math.hypot(nx, nz) || 1;
          o.bowled = this.game.time + 0.35;
          this.game.say('knock', this.pos.x);
          this.game.sparkle(this.pos.x + (nx / l) * this.r, 0.5, this.pos.z + (nz / l) * this.r);
          o.hit(v > 7 ? 2 : 1, nx / l, nz / l, 'shell');
          this.vel.multiplyScalar(0.55);
        }
        if (v > 2 && rand() < dt * 26) this.game.splash(this.pos.x, this.pos.z, 1, 1.4);
        this.harm = v > 5;
        if (this.t > 1.5 && v < 1.1) { this.state = 'crawl'; this.harm = true; }
      }
      this.pos.x += this.vel.x * dt; this.pos.z += this.vel.z * dt;
      if (this.bounce(this.state === 'puck' ? 0.8 : 0, 'clack') && this.state === 'puck') this.spin *= -0.7;
    }
  }
  place() {
    const o = this.out, q = 1 - this.squash * 0.18, crawl = Math.sin(this.phase * 5) * 0.05 * o;
    this.group.position.set(this.pos.x, this.y, this.pos.z);
    this.group.rotation.y = this.yaw;
    this.shell.position.set(0, 0.17 * o, -0.12 * o);
    this.shell.rotation.set(crawl, 0, Math.sin(this.phase * 2.5) * 0.05 * o);
    this.shell.scale.set(1, q, 1);
    this.body.visible = o > 0.4;
    this.body.scale.set(lerp(0.5, 1, o), lerp(0.35, 1, o) * q, lerp(0.15, 1, o) * (1 + crawl * 1.6));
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
    this.puff = 0; this.want = 0; this.state = 'hop'; this.t = rand(0.4); this.rest = 0; this.r = this.size; this.lefty = rand() < 0.5; this.parts = [{ f: 0, s: 1, r: 0.2 }, { f: 0, s: -1, r: 0.2 }, { f: -1, s: 0, r: 0.2 }];   // fins and tail this.grow(this.size);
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
    this.hp -= dmg; this.flash = 1; this.squash = Math.max(this.squash, 0.8);
    const kick = (by === 'shot' ? 5.5 : 7) * (this.jumbo ? 0.14 : 1);
    this.vel.x += dx * kick; this.vel.z += dz * kick;
    if (this.hp <= 0) {
      this.alive = false; this.harm = false; this.state = 'whoosh'; this.t = 0; this.heading = Math.atan2(dx, dz); this.curl = rand(4, 8) * (rand() < 0.5 ? 1 : -1);
      this.life = this.jumbo ? 2.6 : 1.5; this.puff = Math.max(this.puff, 0.85);
      this.game.defeated(this, this.jumbo ? 'whoosh-big' : 'whoosh');
    } else this.game.say('boing', this.pos.x);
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
        if (this.want === 0 && d < near && this.t > 1) { this.want = 1; this.t = 0; this.rest = 0.45; this.game.say('inflate', this.pos.x); }
        if (this.want === 1 && this.t > (this.jumbo ? 7 : 3.4)) { this.want = 0; this.t = -0.6; this.rest = 1.1; this.game.say('deflate', this.pos.x); }
        if (this.rest <= 0) {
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

// ---- Eel: comes up through a drain and winds after you ----

const EEL_N = 34, EEL_GAP = 0.165, EEL_R = 0.27;
const eelRadius = (u) => EEL_R * (u < 0.06 ? lerp(0.7, 0.96, u / 0.06) : u < 0.4 ? 1 : lerp(1, 0.07, Math.pow((u - 0.4) / 0.6, 1.25)));
const eelHead = () => once('eel-head', () => sculpt({
  h: 0.026, k: 0.07,
  prims: [
    blob([0, 0.0, 0.05], [0.25, 0.235, 0.36], '#1d3a5c'), limb([0, 0.03, 0.25], [0, 0.03, 0.56], 0.17, 0.09, '#1d3a5c'),
    limb([0, -0.1, 0.15], [0, -0.125, 0.52], 0.12, 0.07, '#d9b562', { k: 0.03 }),
    ball([0.15, 0.13, 0.24], 0.075, '#24507a', { k: 0.05 }), ball([-0.15, 0.13, 0.24], 0.075, '#24507a', { k: 0.05 }),
  ],
  paint: (c, x, y, z) => mix3(c, rgb('#0d1d33'), smooth(0.55, 0.75, noise3(x * 9, y * 9, z * 9)) * smooth(-0.05, 0.1, y) * 0.8),
}));

const HEAD_LOW = () => once('eel-low', () => { const g = eelHead(); g.computeBoundingBox(); return -g.boundingBox.min.y; });

export class Eel extends Foe {
  constructor(game, drain) {
    super(game, drain.x, drain.z);
    this.kind = 'eel'; this.hp = 7; this.r = 0.34; this.drain = drain; this.points = 2; this.t = 0; this.state = 'wait'; this.yaw = 0; this.wig = rand(TAU); this.push = 0; this.harm = false; this.shown = EEL_N; this.lefty = rand() < 0.5; this.speed = 0;
    const a = skin({ rough: 0.18, coat: 1, grain: 0.15, grainScale: 20, rim: 0.4 });
    const dark = rgb('#1d3a5c'), night = rgb('#0d1d33'), belly = rgb('#d9b562'), fin = rgb('#e2662c');
    this.tube = new Tube({
      n: EEL_N, m: 16, wide: eelRadius, tall: (u) => eelRadius(u) * 0.96, material: a, upright: true, name: 'eel-body',
      ridge: (u, ang) => (Math.abs(ang - Math.PI / 2) < 0.02 ? 0.17 * smooth(0.08, 0.2, u) * smooth(1, 0.9, u) : 0),
      tint: (u, ang) => {
        if (Math.abs(ang - Math.PI / 2) < 0.02) return mix3(dark, fin, smooth(0.06, 0.16, u));
        const s = Math.sin(ang);
        return mix3(mix3(dark, night, smooth(0.5, 0.75, noise3(u * 34, Math.cos(ang) * 2 + 5, s * 2)) * 0.9), belly, smooth(-0.2, -0.65, s));
      },
    });
    this.head = group('eel-head', mesh(eelHead(), a, 'skull'));
    for (const s of [1, -1]) {
      const e = mesh(once('eel-eye', () => new THREE.SphereGeometry(0.05, 14, 10)), once('eel-eye-skin', () => new THREE.MeshPhysicalMaterial({ color: '#f3d24a', emissive: '#c78a12', emissiveIntensity: 0.9, roughness: 0.15, clearcoat: 1 })), 'eye');
      const p = mesh(once('eel-pupil', () => new THREE.SphereGeometry(0.026, 10, 8)), once('gloss', gloss), 'pupil');
      e.position.set(0.195 * s, 0.155, 0.27); p.position.set(0.228 * s, 0.17, 0.288);
      this.head.add(e, p);
    }
    this.pts = Array.from({ length: EEL_N }, () => new THREE.Vector3(drain.x, -2.4, drain.z));
    this.path = [];
    for (let i = 0; i < 90; i++) this.path.push(new THREE.Vector3(drain.x, -0.9 - i * 0.08, drain.z + 0.28));
    this.nose = this.path[0].clone();
    this.mount(group('eel', this.tube.mesh, this.head), a);
    this.group.position.set(0, 0, 0);
    this.group.visible = false;
    this.side = new THREE.Vector3(1, 0, 0);
    this.lay();
  }
  touches(x, z, r) {
    if (this.state === 'wait') return null;
    for (let i = 0; i < this.shown; i += 2) { const p = this.pts[i]; if (p.y > 0 && Math.hypot(p.x - x, p.z - z) < eelRadius(i / (EEL_N - 1)) + r + 0.04) return this; }
    return null;
  }
  movers(list) {
    if (this.state === 'wait') return;
    for (const c of this.circles()) { list.push({ x: c.x, z: c.z, y: 0, r: c.r, vx: Math.sin(this.yaw) * this.speed * 0.4, vz: Math.cos(this.yaw) * this.speed * 0.4 }); }
  }
  circles() {
    const S = this.spots; S.length = 0;
    if (this.state !== 'wait') for (let i = 0; i < this.shown; i += 2) { const p = this.pts[i]; if (p.y > 0) S.push({ x: p.x, z: p.z, r: Math.max(0.16, eelRadius(i / (EEL_N - 1)) + 0.05), i }); }
    const p = this.pts[0], q = this.pts[2], l = Math.hypot(p.x - q.x, p.z - q.z);
    if (S.length && p.y > 0 && l > 0.05) S.push({ x: p.x + ((p.x - q.x) / l) * 0.36, z: p.z + ((p.z - q.z) / l) * 0.36, r: 0.27, i: 0 });
    return S;
  }
  settle() { return null; }
  get tall() { return this.state === 'wait' ? 0 : 0.8; }
  place() {}
  /** The drain closes once the whole body is clear of it. */
  leaveDrain(now) {
    if (this.left) return;
    const d = this.drain;
    if (!now) { for (let i = 0; i < EEL_N; i++) { const p = this.pts[i]; if (p.y < 0.01 || Math.hypot(p.x - d.x, p.z - d.z) < 1.5) return; } }
    this.left = true; d.want = 0; d.busy = false;
  }
  hit(dmg) {
    if (!this.alive || this.state === 'wait') return;
    this.hp -= dmg; this.flash = 1; this.speed *= 0.5;
    this.game.say('slap', this.pos.x);
    if (this.hp <= 0) { this.alive = false; this.harm = false; this.state = 'pop'; this.t = 0; this.game.defeated(this, 'crack'); }
  }
  record() {
    const p = this.path;
    if (p[0].distanceTo(this.nose) > 0.08) { const last = p.pop(); last.copy(this.nose); p.unshift(last); }
  }
  update(dt) {
    this.tick(dt);
    this.t += dt;
    if (this.state === 'wait') {
      this.drain.want = 1; this.drain.busy = true;
      if (this.t > 0.5) { this.state = 'rise'; this.t = 0; this.group.visible = true; this.game.splash(this.drain.x, this.drain.z, 18, 3.4); this.game.say('drain', this.pos.x); }
      return;
    }
    if (this.state === 'rise') {
      const u = clamp(this.t / 1.05), d = this.drain;
      const ax = [-0.9, 1.0, EEL_R, EEL_R], az = [0.28, 0.28, 1.0, 2.2], v = 1 - u;
      const b = (q) => v * v * v * q[0] + 3 * v * v * u * q[1] + 3 * v * u * u * q[2] + u * u * u * q[3];
      this.nose.set(d.x, b(ax), d.z + b(az));
      this.record();
      this.pos.set(this.nose.x, 0, this.nose.z);
      this.speed = 3;
      if (u >= 1) { this.state = 'hunt'; this.harm = true; this.t = 0; }
    } else if (this.state === 'hunt') {
      const { dx, dz } = this.toPlayer(), top = this.game.over ? 1.6 : 4.1 + this.game.wave * 0.06;
      this.speed = lerp(this.speed, top, damp(2, dt));
      this.wig += dt * 5.2;
      const [sx, sz] = this.steer(dx, dz, 1.5), want = Math.atan2(sx, sz);
      this.course = this.course ?? this.yaw;
      this.course += clamp(turn(this.course, want), -2.5 * dt, 2.5 * dt);
      this.yaw = this.course + Math.sin(this.wig) * 0.62;
      const x0 = this.pos.x, z0 = this.pos.z;
      this.pos.x += Math.sin(this.yaw) * this.speed * dt; this.pos.z += Math.cos(this.yaw) * this.speed * dt;
      if (this.game.market.collide(this.pos, this.r)) { const mx = this.pos.x - x0, mz = this.pos.z - z0; if (Math.hypot(mx, mz) > 1e-4) this.course += turn(this.course, Math.atan2(mx, mz)) * damp(12, dt); }
      this.nose.set(this.pos.x, EEL_R, this.pos.z);
      this.record();
      this.leaveDrain();
      if (rand() < dt * 5) this.game.splash(this.pos.x, this.pos.z, 1, 1);
    } else if (this.state === 'pop') {
      const left = Math.max(0, Math.ceil(EEL_N * (1 - this.t / 0.65)));
      while (this.shown > left && this.shown > 0) {
        const p = this.pts[this.shown - 1];
        if (this.shown % 3 === 0 && p.y > 0) { this.game.splash(p.x, p.z, 7, 2.6); this.game.say('pop', p.x, 1 - this.shown / EEL_N); }
        this.shown--;
      }
      if (this.shown < 3) { this.leaveDrain(true); this.game.splash(this.pos.x, this.pos.z, 22, 4); this.unmount(); return; }
    }
    this.lay();
  }
  /** Lays the body along the path the head took. */
  lay() {
    const P = this.path; let j = 0, a = this.nose, b = P[0], acc = 0, len = a.distanceTo(b);
    for (let i = 0; i < EEL_N; i++) {
      const want = i * EEL_GAP;
      while (acc + len < want && j < P.length - 1) { acc += len; a = P[j]; b = P[++j]; len = a.distanceTo(b); }
      const u = i / (EEL_N - 1), p = this.pts[i].lerpVectors(a, b, len > 1e-6 ? clamp((want - acc) / len) : 0);
      if (p.y >= EEL_R - 0.02) p.y -= EEL_R - eelRadius(u) * 0.96;
    }
    this.tube.update(this.pts, this.side, this.shown);
    const n = this.pts[0], q = this.pts[2];
    this.head.position.copy(n);
    if (n.y > 0.1) this.head.position.y = Math.max(n.y, HEAD_LOW() + 0.004);   // chin just off the tiles
    this.head.rotation.order = 'YXZ';
    let tip = this.state === 'rise' ? -Math.atan2(n.y - q.y, Math.hypot(n.x - q.x, n.z - q.z)) : 0;
    if (tip > 0) tip = Math.min(tip, Math.asin(clamp((this.head.position.y - HEAD_LOW()) / 0.65)));   // the snout stays off the floor too
    this.head.rotation.set(tip, this.state === 'rise' ? 0 : Math.atan2(n.x - q.x, n.z - q.z), 0);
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

// The rules: moving, shooting, waves, hits, scarf, score. No drawing to screen and no page access here.
import * as THREE from 'three';
import { TAU, clamp, lerp, damp, turn, rand, pick, rgb, tinted, skin, knitTexture, mesh, group } from './lib.js';
import { Market, ROOMS, LAST } from './market.js';
import { Hero, LIVES } from './hero.js';
import { Stack, Bouncer, Peeker, Puffer, Scallop, pearlSkin } from './foes.js';
import { Boss } from './boss.js';
import { Paths } from './paths.js';

/** The last wave of each room. When it is beaten, the way out opens. */
const ENDS = [4, 8, 12, 13];
const WAVES = [
  { stack: 2 }, { stack: 2, puffer: 2 }, { bouncer: 1, stack: 2 }, { jumbo: 1, stack: 2 },
  { crumb: 7, scallop: 1 }, { stack: 3, puffer: 3 }, { bouncer: 1, scallop: 2, crumb: 4 }, { bouncer: 2, stack: 2, crumb: 4 },
  { peeker: 3 }, { peeker: 3, scallop: 2, crumb: 4 }, { peeker: 4, bouncer: 1, puffer: 2 }, { jumbo: 1, peeker: 4, stack: 2 },
  { boss: 1 },
];
const SPEED = 5.9, RATE = 0.23, SHOT = 25, REACH = 0.42;

/** When each lamp in a new room clunks on. */
export const LAMPS = [0.25, 0.7, 1.05, 1.5];

/** A fixed pool of small flying things drawn in one go. */
class Bits {
  constructor(scene, name, count, geometry, material, o = {}) {
    Object.assign(this, { count, gravity: 14, bounce: 0.3, drag: 0.4, floor: 1, stretch: 0, fade: 0.25, next: 0 }, o);
    this.mesh = new THREE.InstancedMesh(geometry, material, count);
    this.mesh.name = name; this.mesh.frustumCulled = false; this.mesh.castShadow = !!o.shadow; this.mesh.receiveShadow = !!o.shadow;
    this.list = Array.from({ length: count }, () => ({ life: 0, p: new THREE.Vector3(), v: new THREE.Vector3(), s: 0, a: 0, b: 0, w: 0, max: 1, c: o.tinted ? new THREE.Color() : null }));
    if (o.tinted) for (let i = 0; i < count; i++) this.mesh.setColorAt(i, new THREE.Color('#ffffff'));
    this.o = new THREE.Object3D(); this.look = new THREE.Vector3();
    scene.add(this.mesh);
    this.draw(0);
  }
  add(x, y, z, vx, vy, vz, s, life, hex) {
    const i = this.next; this.next = (i + 1) % this.count;
    const q = this.list[i];
    q.p.set(x, y, z); q.v.set(vx, vy, vz); q.s = s; q.life = q.max = life; q.a = rand(TAU); q.b = rand(TAU); q.w = rand(-12, 12);
    if (hex && q.c) q.c.set(hex);
  }
  clear() { for (const q of this.list) q.life = 0; }
  draw(dt, market, movers) {
    // Only the ones in the air are handed to the graphics card, packed to the front.
    const o = this.o; let n = 0;
    for (const q of this.list) {
      if (q.life <= 0) continue;
      q.life -= dt;
      if (q.life <= 0) continue;
      q.v.y -= this.gravity * dt;
      const d = Math.exp(-this.drag * dt); q.v.x *= d; q.v.z *= d;
      q.p.addScaledVector(q.v, dt);
      const low = q.s * (this.solid ? 0.63 + 0.42 * Math.max(Math.abs(Math.sin(q.a)), Math.abs(Math.sin(q.b))) : this.floor) + (this.solid ? Market.ground(q.p.x, q.p.z) : 0);
      if (q.p.y < low) {
        q.p.y = low;
        if (q.v.y < -1.2) { q.v.y *= -this.bounce; q.v.x *= 0.7; q.v.z *= 0.7; q.w *= 0.5; } else { q.v.y = 0; const g = Math.exp(-5 * dt); q.v.x *= g; q.v.z *= g; q.w *= g; if (this.solid) { const k = 1 - Math.exp(-16 * dt); q.a += (Math.round(q.a / Math.PI) * Math.PI - q.a) * k; q.b += (Math.round(q.b / Math.PI) * Math.PI - q.b) * k; } }
      }
      if (market && q.p.y <= low + 0.01) { const c = market.carry(q.p.x, q.p.z); if (c) q.p.x += c * dt; }
      if (this.solid && market) {
        market.collide(q.p, q.s, { low: false });
        if (movers && q.p.y < 0.7) for (const m of movers) {
          const dx = q.p.x - m.x, dz = q.p.z - m.z, d = Math.hypot(dx, dz), need = m.r + q.s;
          if (m.y < 0.3 && d < need && d > 1e-4) { q.p.x = m.x + (dx / d) * need; q.p.z = m.z + (dz / d) * need; q.v.x += (dx / d) * 1.5; q.v.z += (dz / d) * 1.5; }
        }
      }
      q.a += q.w * dt; q.b += q.w * 0.7 * dt;
      const s = q.s * clamp(q.life / (this.fade * q.max));
      o.position.copy(q.p);
      if (this.stretch) { o.scale.set(s, s, s * (1 + q.v.length() * this.stretch)); o.lookAt(this.look.copy(q.p).add(q.v)); } else { o.scale.setScalar(s); if (this.yawed) o.rotation.set(q.a, q.b + q.max * 40, 0, 'YXZ'); else o.rotation.set(q.a, q.b, 0); }
      o.updateMatrix();
      if (q.c) this.mesh.setColorAt(n, q.c);
      if (this.ages) { q.s += dt * 0.5; this.ages.array[n] = 1 - clamp(q.life / q.max); }
      this.mesh.setMatrixAt(n++, o.matrix);
    }
    this.mesh.count = n;
    this.mesh.instanceMatrix.needsUpdate = true;
    if (n && this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
    if (this.ages) this.ages.needsUpdate = true;
  }
}

const smokeSkin = () => new THREE.ShaderMaterial({
  transparent: true, depthWrite: false,
  vertexShader: `varying vec2 vUv; varying float vAge; attribute float aAge;
    void main(){ vUv = uv * 2. - 1.; vAge = aAge; vec4 c = modelViewMatrix * vec4(instanceMatrix[3].xyz, 1.); float s = length(instanceMatrix[0].xyz);
      c.xy += position.xy * s; gl_Position = projectionMatrix * c; }`,
  fragmentShader: `varying vec2 vUv; varying float vAge;
    void main(){ float d = length(vUv); float a = smoothstep(1., .1, d) * (1. - vAge) * .34; if (a < .004) discard; gl_FragColor = vec4(vec3(.34, .37, .4) * (1.2 - vAge * .5), a); }`,
});

export class Game {
  constructor({ sound = () => {}, best = 0, saveBest = () => {} } = {}) {
    Object.assign(this, { sound, best, saveBest, time: 0, trauma: 0, slow: 0, freeze: 0, flash: 0 });
    this.scene = new THREE.Scene();
    this.scene.name = 'fish-market';
    this.market = new Market(this.scene);
    this.paths = new Paths(this.market);
    this.hero = new Hero();
    this.scene.add(this.hero.group);
    this.foes = []; this.shots = []; this.pearls = []; this.queue = []; this.yarn = null;
    this.player = { pos: new THREE.Vector3(), walk: new THREE.Vector3(), slide: new THREE.Vector3(), aim: 0, hurt: 0, safe: 0 };
    this.effects();
    this.reset();
    this.step(1e-4, { mx: 0, mz: 0, ax: 0.4, az: 0.8, fire: false });   // puts every part where it belongs
  }

  effects() {
    const s = this.scene;
    const drop = new THREE.MeshPhysicalMaterial({ color: '#bfe2ee', roughness: 0.05, clearcoat: 1, envMapIntensity: 2.2, emissive: '#24505f', emissiveIntensity: 0.5 });
    this.drops = new Bits(s, 'spray', 260, new THREE.IcosahedronGeometry(1, 1), drop, { bounce: 0, stretch: 0.12, fade: 0.4, gravity: 13 });
    this.beads = new Bits(s, 'foam-beads', 160, new THREE.IcosahedronGeometry(1, 1), new THREE.MeshStandardMaterial({ color: '#f2f4f1', roughness: 0.9 }), { bounce: 0.45, drag: 1.6, gravity: 9, shadow: true });
    this.embers = new Bits(s, 'sparks', 140, new THREE.IcosahedronGeometry(1, 0), new THREE.MeshBasicMaterial({ color: new THREE.Color(9, 3.6, 0.8) }), { bounce: 0.5, stretch: 0.35, gravity: 11, fade: 0.8 });
    this.chips = new Bits(s, 'shell-shards', 110, this.market.chunk, new THREE.MeshPhysicalMaterial({ color: '#ffffff', roughness: 0.35, clearcoat: 0.6 }), { bounce: 0.35, shadow: true, solid: true, tinted: true, floor: 0.6, fade: 0.12 });
    this.smoke = new Bits(s, 'smoke', 60, new THREE.PlaneGeometry(2, 2), smokeSkin(), { gravity: -0.6, bounce: 0, drag: 2.5, fade: 0.01 });
    this.smoke.ages = new THREE.InstancedBufferAttribute(new Float32Array(60), 1);
    this.smoke.mesh.geometry.setAttribute('aAge', this.smoke.ages);

    this.goo = new Bits(s, 'goo', 150, new THREE.IcosahedronGeometry(1, 2), new THREE.MeshPhysicalMaterial({ color: '#ffffff', roughness: 0.18, clearcoat: 1, envMapIntensity: 1.6 }), { bounce: 0.12, drag: 0.8, gravity: 17, stretch: 0.05, shadow: true, tinted: true, floor: 0.75, fade: 0.35 });
    this.brass = new Bits(s, 'casings', 40, new THREE.CylinderGeometry(0.6, 0.6, 1.9, 10).rotateZ(Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#d9a04a', metalness: 1, roughness: 0.25, envMapIntensity: 1.8 }), { bounce: 0.42, drag: 0.5, shadow: true, solid: true, yawed: true, fade: 0.1 });

    // Shots and pearls
    const ball = new THREE.SphereGeometry(1, 16, 12), hot = new THREE.MeshBasicMaterial({ color: new THREE.Color(8, 2.9, 0.55) });
    this.shotMesh = new THREE.InstancedMesh(ball, hot, 24); this.shotMesh.name = 'shots'; this.shotMesh.frustumCulled = false; s.add(this.shotMesh);
    this.rings = [];
    this.market.onClang = (g) => { this.say('grate', g.x, 1); this.shake(0.15); this.splash(g.x, g.z, 8, 2); };
    this.pearlMesh = new THREE.InstancedMesh(ball, pearlSkin(), 40); this.pearlMesh.name = 'pearls'; this.pearlMesh.frustumCulled = false; this.pearlMesh.castShadow = true; s.add(this.pearlMesh);

    // Muzzle flash: a ragged star of hot gas
    const cones = group('muzzle-flash'), fire = new THREE.MeshBasicMaterial({ color: new THREE.Color(5, 1.7, 0.3), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
    for (let i = 0; i < 8; i++) {
      const long = i === 0 ? 1.15 : rand(0.35, 0.7), c = new THREE.Mesh(new THREE.ConeGeometry(i === 0 ? 0.17 : 0.07, long, 8, 1, true).translate(0, long / 2, 0).rotateX(Math.PI / 2), fire);
      if (i) { const a = (i / 7) * TAU; c.rotation.set(Math.sin(a) * 0.75, Math.cos(a) * 0.75, 0); }
      cones.add(c);
    }
    cones.visible = false; this.burstMesh = cones; s.add(cones);

    // Cut pieces of scarf that stay where they fall
    const knit = knitTexture(); knit.repeat.set(3, 3);
    this.scraps = Array.from({ length: 16 }, () => {
      const g = new THREE.BoxGeometry(0.22, 0.05, 0.27, 4, 1, 6), p = g.attributes.position, c = new Float32Array(p.count * 3), t = rgb('#1f8f94'), k = rgb('#f0e4c8');
      for (let i = 0; i < p.count; i++) { c.set(p.getZ(i) > 0 ? t : k, i * 3); p.setY(i, p.getY(i) + Math.cos(p.getZ(i) * 9) * 0.025); }
      g.setAttribute('color', new THREE.BufferAttribute(c, 3)); g.computeVertexNormals(); g.computeBoundingBox();
      const m = skin({ rough: 0.95, rim: 0.2 }); m.bumpMap = knit; m.bumpScale = 2;
      const o = mesh(g, m, 'scarf-scrap'); o.visible = false; s.add(o);
      return { o, low: -g.boundingBox.min.y, v: new THREE.Vector3(), w: 0, on: false };
    });
    this.nextScrap = 0;

    // Ball of yarn
    const yg = new THREE.SphereGeometry(0.34, 40, 28), yp = yg.attributes.position, yc = new Float32Array(yp.count * 3);
    for (let i = 0; i < yp.count; i++) {
      const x = yp.getX(i) / 0.34, y = yp.getY(i) / 0.34, z = yp.getZ(i) / 0.34;
      const w = Math.max(Math.sin((x + y * 0.4) * 24) * (z > 0.2 ? 1 : 0), Math.sin((z - x * 0.5) * 24) * (z > 0.2 ? 0 : 1)) * 0.5 + 0.5, k = 1 + (w - 0.5) * 0.05;
      yp.setXYZ(i, x * 0.34 * k, y * 0.34 * k, z * 0.34 * k); yc.set([lerp(0.004, 0.02, w), lerp(0.09, 0.32, w), lerp(0.1, 0.34, w)], i * 3);
    }
    yg.setAttribute('color', new THREE.BufferAttribute(yc, 3)); yg.computeVertexNormals();
    this.yarnMesh = mesh(yg, skin({ rough: 0.9, rim: 0.8, rimHex: '#9ff4ff' }), 'yarn-ball'); this.yarnMesh.visible = false; s.add(this.yarnMesh);
  }

  /** Starts at the first wave of a room, with the score you walked in with. */
  reset(room = 0, score = 0) {
    for (const f of this.foes) if (!f.gone) f.unmount();
    this.foes.length = this.shots.length = this.pearls.length = this.queue.length = this.rings.length = 0;
    for (const b of [this.drops, this.beads, this.embers, this.chips, this.smoke, this.goo, this.brass]) b.clear();
    for (const s of this.scraps) { s.on = false; s.o.visible = false; }
    this.market.resetGrates(); this.market.resetDoors(room); this.market.tidy();
    this.yarn = null; this.yarnMesh.visible = false; this.boss = null;
    Object.assign(this, { room, bank: score, wave: room ? ENDS[room - 1] : 0, score, lives: LIVES, over: false, won: false, started: false, cool: 0, pause: room ? 1.8 : 0.9, overT: 0, moved: 0, fired: 0, wayOut: false, wayT: 0, lampT: room ? 0 : 99, healed: 0 });
    const p = this.player, x = room ? ROOMS[room].x0 + 2.2 : 0, z = room ? 1.7 : 0.6;
    p.pos.set(x, 0, z); p.walk.set(0, 0, 0); p.slide.set(0, 0, 0); p.aim = room ? 1.4 : 0.5; p.hurt = 0; p.safe = 1.2;
    this.hero.reset(x, z);
    this.market.attend(x);
    this.market.restBoard(room);
    this.boardFly = null;
    this.showScore();
  }
  /** The mouse has walked through the doorway: the shutter comes down behind it. */
  enter(room) {
    this.room = room; this.bank = this.score; this.wayOut = false; this.pause = room === LAST ? 2.6 : 2.0;
    this.market.doors[room * 2 - 1].want = 0; this.say('shutter', this.market.doors[room * 2 - 1].x);
    for (const f of this.foes) if (f.pos.x < ROOMS[room].x0 - 4 && !f.gone) f.unmount();
    this.yarn = null; this.yarnMesh.visible = false;
  }
  showScore() { this.market.write(this.score, this.best ? `Best ${this.best}` : ''); }
  say(name, x = this.player.pos.x, power = 1) { this.sound(name, clamp((x - this.player.pos.x) / 12, -1, 1), power); }
  shake(a) { this.trauma = Math.min(1, this.trauma + a); }

  // ---- Little effects ----
  /** A ripple that spreads through the puddles. */
  ring(x, z, a, wait = 0) { if (this.rings.length > 7) this.rings.shift(); this.rings.push({ x, z, a, t: -wait }); }
  /** A monster comes apart into jelly. */
  burst(x, y, z, { hex, dark, pale }, size) {
    for (let i = 0; i < 16 * size; i++) { const a = rand(TAU), v = rand(1, 5); this.goo.add(x + Math.cos(a) * 0.2 * size, y + rand(0, 0.3), z + Math.sin(a) * 0.2 * size, Math.cos(a) * v, rand(2, 7), Math.sin(a) * v, rand(0.035, 0.12) * Math.sqrt(size), rand(0.7, 1.7), pick([hex, hex, dark, pale])); }
    this.puffs(x, y, z, 3, 0.35 * size); this.ring(x, z, 0.7);
  }
  splash(x, z, n, up) { if (n > 3) this.ring(x, z, Math.min(1, n / 20)); for (let i = 0; i < n; i++) { const a = rand(TAU), v = rand(0.5, 1) * up * 0.7; this.drops.add(x + Math.cos(a) * 0.2, 0.06, z + Math.sin(a) * 0.2, Math.cos(a) * v, rand(0.5, 1.1) * up, Math.sin(a) * v, rand(0.018, 0.045), rand(0.4, 0.8)); } }
  spray(x, y, z, n, v) { for (let i = 0; i < n; i++) this.drops.add(x, y, z, rand(-v, v), rand(0, v), rand(-v, v), rand(0.018, 0.04), rand(0.4, 0.7)); }
  sparkle(x, y, z, n = 9) { for (let i = 0; i < n; i++) this.embers.add(x, y, z, rand(-4, 4), rand(1, 5), rand(-4, 4), rand(0.012, 0.026), rand(0.15, 0.4)); }
  shards(x, y, z, n, colours, size, dx = 0, dz = 0) { for (let i = 0; i < n; i++) this.chips.add(x + rand(-0.3, 0.3), y + rand(0, 0.3), z + rand(-0.3, 0.3), dx * 4 + rand(-4, 4), rand(2, 6), dz * 4 + rand(-4, 4), rand(0.4, 1) * size, rand(2.5, 4.5), pick(colours)); this.spray(x, y, z, 14, 4); }
  puffs(x, y, z, n, size) { for (let i = 0; i < n; i++) this.smoke.add(x + rand(-0.05, 0.05), y, z + rand(-0.05, 0.05), rand(-0.6, 0.6), rand(0.2, 0.9), rand(-0.6, 0.6), rand(0.7, 1.3) * size, rand(0.5, 0.9)); }

  // ---- Waves ----
  plan(n) {
    const list = Object.entries(WAVES[n - 1]).flatMap(([kind, k]) => Array(k).fill(kind));
    for (let i = list.length - 1; i > 0; i--) { const j = Math.floor(rand(i + 1)); [list[i], list[j]] = [list[j], list[i]]; }
    return list;
  }
  nextWave() { this.wave++; this.plan(this.wave).forEach((kind, i) => this.queue.push({ kind, at: this.time + 0.25 + i * Math.max(0.35, 0.85 - this.wave * 0.03) })); }
  spawn(kind) {
    if (kind === 'boss') { this.boss = new Boss(this); this.foes.push(this.boss); return; }
    if (kind === 'bouncer') {
      const far = this.market.grates.filter((g) => !g.busy).sort((a, b) => this.away(b) - this.away(a))[0];
      if (!far || this.away(far) < 2.6 || this.foes.some((o) => o.alive && o.circles().some((c) => Math.hypot(c.x - far.x, c.z - far.z) < c.r + 1.4))) { this.queue.push({ kind, at: this.time + 0.9 }); return; }
      far.busy = true;
      this.foes.push(new Bouncer(this, far));
      return;
    }
    const spots = [...this.market.heaps].sort((a, b) => this.away(b) - this.away(a)).slice(0, 5).sort(() => rand() - 0.5), { x, z } = spots[0], mid = ROOMS[this.room].mid;
    const f = kind === 'stack' ? new Stack(this, x, z) : kind === 'crumb' ? new Stack(this, x, z, { tiers: 1, size: 0.72 }) : kind === 'peeker' ? new Peeker(this, x, z) : kind === 'scallop' ? new Scallop(this, x, z) : new Puffer(this, x, z, kind === 'jumbo');
    // Find a heap with open floor in front of it, and no box to fly through on the way there.
    const wide = f.r + (f.parts.length ? 0.45 : 0.05);
    let to = null, h = null;
    for (const s of spots) {
      const open = (x, z) => { for (let u = 0.2; u <= 1; u += 0.2) { const px = lerp(s.x, x, u), pz = lerp(s.z, z, u); if (this.market.gap(px, pz, true) < wide || (u > 0.7 && this.market.gap(px, pz) < wide * u)) return false; } return true; };
      for (let i = 0; i < 24 && !to; i++) {
        const a = Math.atan2(mid - s.x, -s.z) + rand(-0.6, 0.6) * (1 + i / 12), d = s.r * 1.04 + wide + rand(0.2, 1.2), x = s.x + Math.sin(a) * d, z = s.z + Math.cos(a) * d;
        if (this.market.inside(x, z, wide) && open(x, z) && Math.hypot(x - this.player.pos.x, z - this.player.pos.z) > wide + 1.6
          && this.foes.every((o) => o.kind === 'boss' ? o.circles().every((c) => Math.hypot(c.x - x, c.z - z) > c.r + wide) : Math.hypot((o.leap?.to ?? o.pos).x - x, (o.leap?.to ?? o.pos).z - z) > o.r + wide + 0.45)) { to = { x, z }; h = s; }
      }
      if (to) break;
    }
    if (!to) { f.unmount(); this.queue.push({ kind, at: this.time + 0.5 }); return; }
    f.burst(h, to, h.r * 0.5);
    this.foes.push(f);
    for (let i = 0; i < 16; i++) { const a = rand(TAU), v = rand(1, 3.4); this.chips.add(h.x + Math.cos(a) * h.r * 0.8, h.r * 0.45, h.z + Math.sin(a) * h.r * 0.8, Math.cos(a) * v, rand(3, 6), Math.sin(a) * v, rand(0.05, 0.12), rand(1.5, 3), '#d8eef5'); }
    this.say('ice', h.x);
  }
  /** One of everything, for the view to get ready. */
  zoo() {
    const [x, z] = [0, 0], g = this.market.allGrates[0];
    return [new Stack(this, x, z), new Peeker(this, x, z), new Scallop(this, x, z), new Puffer(this, x, z), new Bouncer(this, g), new Boss(this)].map((f) => { f.group.visible = true; return f; });
  }
  away(q) { return Math.hypot(q.x - this.player.pos.x, q.z - this.player.pos.z); }

  tally(n) {
    this.score += n;
    if (this.score > this.best) { this.best = this.score; this.saveBest(this.best); }
    if (!this.over) this.showScore();
  }
  defeated(foe, sound, points = foe.points) {
    this.tally(points);
    this.say(sound, foe.pos.x);
    this.shake(foe.jumbo ? 0.7 : 0.22);
    this.freeze = Math.max(this.freeze, foe.jumbo ? 0.12 : 0.035);
  }

  spit(x, y, z, a, from) {
    if (this.pearls.length >= 40) return;
    this.pearls.push({ x, y, z, vx: Math.sin(a) * 6.4, vz: Math.cos(a) * 6.4, vy: 1.6, r: 0.15, life: 4, from });
    this.say('spit', x);
  }

  // ---- Shooting ----
  shoot() {
    const p = this.player, h = this.hero, m = h.muzzle, a = p.aim, dx = Math.sin(a), dz = Math.cos(a);
    this.cool = RATE; this.fired++;
    if (this.shots.length < 24) this.shots.push({ x: m.x, y: m.y, z: m.z, dx, dz, life: 0.9 });
    h.kick = 1; h.valveSpin = 16;
    p.slide.x -= dx * 2.3; p.slide.z -= dz * 2.3;
    this.flash = 1; this.flashRoll = rand(TAU);
    this.shake(0.13);
    this.puffs(m.x + dx * 0.25, m.y, m.z + dz * 0.25, 2, 0.2);
    for (let i = 0; i < 5; i++) this.embers.add(m.x, m.y, m.z, dx * rand(5, 12) + rand(-2, 2), rand(-0.5, 2.5), dz * rand(5, 12) + rand(-2, 2), rand(0.01, 0.022), rand(0.12, 0.3));
    this.market.blast(m.x + dx * 0.4, m.z + dz * 0.4, 1.1, 2.2);
    for (const l of this.market.lamps) l.swing = Math.min(0.05, l.swing + 0.004);
    { const c = Math.cos(a), n = Math.sin(a); this.brass.add(m.x - dx * 0.75 + c * 0.15, m.y + 0.12, m.z - dz * 0.75 - n * 0.15, c * rand(1.6, 2.6) - dx, rand(2.6, 3.8), -n * rand(1.6, 2.6) - dz, 0.05, rand(3, 5)); }
    this.say('shot', m.x);
  }
  struck(s, kind) {
    const x = s.x - s.dx * 0.15, z = s.z - s.dz * 0.15;
    if (kind === 'foam') { for (let i = 0; i < 16; i++) this.beads.add(x, s.y, z, -s.dx * rand(1, 5) + rand(-2.4, 2.4), rand(0.5, 4), -s.dz * rand(1, 5) + rand(-2.4, 2.4), rand(0.018, 0.045), rand(1, 2.4)); this.say('foam', x); }
    else { this.sparkle(x, s.y, z, 12); this.puffs(x, s.y, z, 1, 0.16); this.say(kind === 'foe' ? 'thump' : kind === 'drum' ? 'drum' : kind === 'ice' ? 'chink' : 'crate', x); }
  }

  /** The scarf lies over loose ice, not through it. */
  drape = (p) => {
    if (p.y < (this.room === 2 ? 2.4 : 1.65)) this.market.collide(p, 0.13, { low: false });
    if (p.y < 1.1) for (const f of this.foes) if (!f.gone && f.y < 0.5) for (const c of f.circles()) { const dx = p.x - c.x, dz = p.z - c.z, l = Math.hypot(dx, dz) || 1e-3, need = c.r + 0.07; if (l < need) { p.x += (dx / l) * (need - l); p.z += (dz / l) * (need - l); } }
    if (p.y > 0.5) return;
    for (const c of this.market.loose) {
      const dx = p.x - c.x, dz = p.z - c.z, need = c.s + 0.13;
      if (dx * dx + dz * dz < need * need) p.y = Math.max(p.y, c.y + c.s + 0.05);
    }
  };
  hurt(dx, dz) {
    const p = this.player;
    if (p.safe > 0 || this.over) return;
    const l = Math.hypot(dx, dz) || 1, v = new THREE.Vector3();
    for (const i of [0, 1]) {
      const s = this.scraps[this.nextScrap]; this.nextScrap = (this.nextScrap + 1) % this.scraps.length;
      this.hero.tip(i, v);
      s.on = true; s.o.visible = true; s.o.position.copy(v); s.o.position.y += 0.1; s.o.rotation.set(rand(-1, 1), rand(TAU), rand(-1, 1)); s.v.set((dx / l) * 2 + rand(-2, 2), rand(3, 5), (dz / l) * 2 + rand(-2, 2)); s.w = rand(-9, 9);
    }
    this.lives--; this.hero.lives = this.lives;
    p.hurt = 1; p.safe = 1.35; p.slide.x += (dx / l) * 8; p.slide.z += (dz / l) * 8;
    this.shake(0.55); this.freeze = 0.07;
    this.say('hurt');
    if (this.lives <= 0) this.finish();
  }
  finish() {
    this.over = true; this.overT = 0; this.queue.length = 0; this.slow = 1;
    this.say('sold');
    this.callBoard();
  }
  /** The pit is empty, and the market can open again. */
  win() {
    this.over = this.won = true; this.overT = 0; this.queue.length = 0; this.boss = null;
    for (const f of this.foes) if (f.alive) f.hit(9, 0, 1, 'end');
    this.say('won');
    this.callBoard();
  }
  callBoard() {
    // The nearest clear patch of floor, in front of the mouse if there is one.
    const p = this.player.pos, m = this.market; let spot = { x: ROOMS[this.room].mid, z: 1 }, best = 1e9;
    for (let d = 2.3; d <= 6; d += 0.4) for (let i = 0; i < 16; i++) {
      const a = (i / 16) * TAU, q = { x: p.x + Math.sin(a) * d, z: p.z + Math.cos(a) * d }, cost = d + (1 - Math.cos(a)) * 0.35;
      if (cost < best && m.gap(q.x, q.z) > 1.35 && m.inside(q.x, q.z, 1.25) && !m.carry(q.x, q.z - 1) && !m.carry(q.x, q.z + 1)) { best = cost; spot = q; }
    }
    this.boardFly = { from: m.board.position.clone(), to: new THREE.Vector3(spot.x, 0.05, spot.z), t: -0.55, spot };
  }
  flyBoard(dt) {
    const b = this.boardFly;
    if (!b || b.done) return;
    b.t += dt / 0.75;
    if (b.t < 0) return;
    if (!b.written) { b.written = true; this.market.write(this.won ? 'Open' : 'Sold', this.score && this.score === this.best ? `Best ${this.score}` : `${this.score}`); }
    const u = Math.min(1, b.t), m = this.market.board;
    m.position.lerpVectors(b.from, b.to, u); m.position.y += Math.sin(u * Math.PI) * 3.2;
    m.rotation.set(lerp(-this.market.boardLean, -Math.PI / 2 - TAU, u), 0, 0);
    if (u >= 1) {
      b.done = true; m.rotation.set(-Math.PI / 2, 0, 0); this.say('board', b.to.x); this.shake(0.4); this.splash(b.to.x, b.to.z, 22, 3);
      for (const c of this.market.loose) { const dx = c.x - b.to.x, dz = c.z - b.to.z, d = Math.hypot(dx, dz) || 1; if (d < 1.6) { c.x = b.to.x + (dx / d) * 1.6; c.z = b.to.z + (dz / d) * 1.6; } }
      this.market.blast(b.to.x, b.to.z, 2.6, 5);
      for (const c of this.scraps) { const q = c.o.position, dx = q.x - b.to.x, dz = q.z - b.to.z, d = Math.hypot(dx, dz) || 1; if (c.o.visible && d < 1.6) { q.x = b.to.x + (dx / d) * 1.6; q.z = b.to.z + (dz / d) * 1.6; } }
    }
  }

  // ---- One moment of play ----
  step(dt, input) {
    if (this.freeze > 0) { this.freeze -= dt; return; }
    if (this.slow > 0) { this.slow = Math.max(0, this.slow - dt * 0.9); dt *= lerp(1, 0.25, clamp(this.slow)); }
    this.time += dt;
    this.trauma = Math.max(0, this.trauma - dt * 1.7);
    this.flash = Math.max(0, this.flash - dt * 15);
    const p = this.player;
    p.safe -= dt; p.hurt = Math.max(0, p.hurt - dt * 1.3); this.cool -= dt;

    if (this.over) {
      this.overT += dt;
      if (this.overT > 1.6 && input.again) { if (this.won) this.reset(); else this.reset(this.room, this.bank); this.started = true; return; }
    } else if (!this.started) { if (input.mx || input.mz || input.fire) this.started = true; }

    // Move
    const l = Math.hypot(input.mx, input.mz), k = this.over ? 0 : l > 1 ? 1 / l : 1, top = SPEED * (input.fire && !this.over ? 0.78 : 1);
    p.walk.x = lerp(p.walk.x, input.mx * k * top, damp(14, dt)); p.walk.z = lerp(p.walk.z, input.mz * k * top, damp(14, dt));
    if (l < 0.05 || this.over) { if (Math.hypot(p.walk.x, p.walk.z) < 0.05) p.walk.set(0, 0, 0); } else this.moved += dt;
    const sf = Math.exp(-(this.over ? 3 : 5.2) * dt); p.slide.x *= sf; p.slide.z *= sf;
    if (Math.hypot(p.slide.x, p.slide.z) > 2.6 && rand() < dt * 30) this.splash(p.pos.x, p.pos.z, 1, 1.3);
    const belt = this.market.carry(p.pos.x, p.pos.z);
    p.pos.x += (p.walk.x + p.slide.x + belt) * dt; p.pos.z += (p.walk.z + p.slide.z) * dt;
    if (!this.over && (input.ax || input.az)) p.aim = Math.atan2(input.ax, input.az);
    if (this.over) p.aim += turn(p.aim, 0.25) * damp(3.2, dt);   // sits down facing us
    this.holdOff();
    this.passage(dt);

    if (input.fire && !this.over && this.cool <= 0) this.shoot();

    // Waves
    if (this.started && !this.over) {
      for (let i = this.queue.length - 1; i >= 0; i--) if (this.queue[i].at <= this.time) { const [q] = this.queue.splice(i, 1); this.spawn(q.kind); }
      if (!this.queue.length && !this.foes.some((f) => f.alive) && !this.wayOut) {
        if (this.pause === null) { this.pause = 1.6; if (this.wave > 0) { this.say('clear'); if (this.lives < LIVES) this.rollYarn(); } }
        this.pause -= dt;
        if (this.pause <= 0) {
          this.pause = null;
          if (this.wave < ENDS[this.room]) this.nextWave();
          else if (this.room < LAST) { const d = this.market.doors[this.room * 2]; this.wayOut = true; this.wayT = 0; d.want = 1; this.say('shutter', d.x); this.shake(0.2); }
        }
      }
    }

    this.moveFoes(dt);
    // Drawn poses come last, once everybody has been moved out of everybody else's way.
    this.hero.update(dt, { pos: p.pos, walk: p.walk, slide: p.slide, aim: p.aim, hurt: p.hurt, down: this.over && !this.won, drape: this.drape, belt });
    if (this.hero.stepped) { this.say('step', p.pos.x, 0.5); if (rand() < 0.5) { this.splash(p.pos.x, p.pos.z, 1, 0.9); this.ring(p.pos.x, p.pos.z, 0.28); } }
    this.moveShots(dt);
    this.movePearls(dt);
    this.moveYarn(dt);
    this.moveScraps(dt);
    this.flyBoard(dt);

    const movers = this.movers ?? (this.movers = []);
    movers.length = 0;
    movers.push({ x: p.pos.x, z: p.pos.z, y: 0, r: 0.52, vx: p.walk.x + p.slide.x, vz: p.walk.z + p.slide.z });
    for (const f of this.foes) f.movers(movers);
    for (const b of this.pearls) movers.push({ x: b.x, z: b.z, y: b.y - b.r, r: b.r, vx: b.vx, vz: b.vz });
    if (this.boardFly?.done) movers.push({ x: this.boardFly.to.x, z: this.boardFly.to.z, y: 0, r: 1.35, vx: 0, vz: 0 });
    this.market.update(dt, movers);

    for (const b of [this.drops, this.beads, this.embers, this.chips, this.goo, this.brass]) b.draw(dt, this.market, movers);
    this.smoke.draw(dt);
    const b = this.burstMesh;
    b.visible = this.flash > 0.35;
    if (b.visible) { b.position.copy(this.hero.muzzle); b.rotation.set(0, p.aim, this.flashRoll, 'YXZ'); b.scale.setScalar(0.5 + this.flash * 0.45); }
  }

  /** Doorways, lamps coming on, drips from the roof, ripples. */
  passage(dt) {
    const p = this.player, m = this.market, was = m.zone;
    m.attend(p.pos.x);
    if (m.zone !== was && !this.boardFly) { m.restBoard(m.zone); this.lampT = m.zone > this.room ? -0.2 : 99; }
    if (this.wayOut) { this.wayT += dt; if (p.pos.x > ROOMS[this.room + 1].x0 + 1.4) this.enter(this.room + 1); }
    const t0 = this.lampT; this.lampT += dt;
    for (const [i, at] of LAMPS.entries()) if (t0 < at && this.lampT >= at) { const l = m.lamps[Math.min(i, 2)]; this.say('lamp', l.x, 1 - i * 0.15); }
    for (let i = this.rings.length - 1; i >= 0; i--) if ((this.rings[i].t += dt) > 1.5) this.rings.splice(i, 1);
    if (rand() < dt * 0.3) { const x = p.pos.x + rand(-7, 7), z = p.pos.z + rand(-4, 3); if (m.inside(x, z, 0.5) && m.gap(x, z) > 0.2) { this.drops.add(x, 5.4, z, 0, -2, 0, 0.035, 0.8); this.ring(x, z, 0.55, 0.76); } }
  }

  moveFoes(dt) {
    const F = this.foes, p = this.player;
    for (const f of F) { f.carried = f.kind !== 'boss' && f.y > -0.05 && f.y < 0.05 && !f.leap && f.state !== 'wait' ? this.market.carry(f.pos.x, f.pos.z) : 0; f.pos.x += f.carried * dt; }
    for (let i = 0; i < F.length; i++) { F[i].update(dt); }
    for (let i = 0; i < F.length; i++) {
      const a = F[i];
      if (a.gone || !a.alive) continue;
      if (a.leap) { for (const b of F) if (b !== a && !b.leap && b.alive && !b.gone) { this.clearLanding(a, b); if (b.kind !== 'boss' && a.y < b.y + b.tall && b.y < a.y + a.tall) this.shove(a, b); }
        for (let j = i + 1; j < F.length; j++) { const b = F[j]; if (b.leap && a.y < b.y + b.tall && b.y < a.y + a.tall) this.shove(a, b); } if (a.y < 1.85) this.meet(a, true); continue; }
      for (let j = 0; j < F.length; j++) {
        const b = F[j];
        if (j === i || b.gone || b.leap || !b.alive) continue;
        this.apart(a, b);
      }
      if (this.boardFly?.done) { const t = this.boardFly.to, dx = a.pos.x - t.x, dz = a.pos.z - t.z, d = Math.hypot(dx, dz) || 1, need = 1.4 + a.r + (a.parts.length ? 0.4 : 0); if (d < need && a.kind !== 'boss') { a.pos.x = t.x + (dx / d) * need; a.pos.z = t.z + (dz / d) * need; a.settle(); } }
      this.meet(a);
    }
    for (let i = F.length - 1; i >= 0; i--) { if (F[i].gone) F.splice(i, 1); else { if (!F[i].leap && F[i].state !== 'whoosh') F[i].settle(); F[i].place(dt); } }
  }
  /** Keeps two creatures from standing in each other, circle by circle. */
  apart(a, b) {
    const sum = a.push + b.push || 1, wa = a.push / sum, wb = b.push / sum;
    let ax = 0, az = 0, bx = 0, bz = 0;
    const A = a.circles(), B = b.circles();
    for (const c of A) for (const d of B) {
      const dx = d.x + bx - c.x - ax, dz = d.z + bz - c.z - az, l = Math.hypot(dx, dz) || 1e-3, over = c.r + d.r + 0.03 - l;
      if (over <= 0) continue;
      ax -= (dx / l) * over * wa; az -= (dz / l) * over * wa; bx += (dx / l) * over * wb; bz += (dz / l) * over * wb;
    }
    if (ax || az) { a.pos.x += ax; a.pos.z += az; a.settle(); }
    if (bx || bz) { b.pos.x += bx; b.pos.z += bz; b.settle(); }
  }
  /** Moves one creature fully out of another that is passing through in the air. */
  shove(a, b) {
    let x = 0, z = 0;
    for (const c of a.circles()) for (const d of b.circles()) {
      const dx = d.x + x - c.x, dz = d.z + z - c.z, l = Math.hypot(dx, dz) || 1e-3, over = c.r + d.r + 0.03 - l;
      if (over > 0) { x += (dx / l) * over; z += (dz / l) * over; }
    }
    if (!x && !z) return;
    b.pos.x += x; b.pos.z += z;
    if (b.leap) { b.leap.from.x += x; b.leap.from.z += z; b.leap.to.x += x; b.leap.to.z += z; } else b.settle();
  }
  /** Makes room where a leaping creature is about to land. */
  clearLanding(a, b) {
    const t = a.leap.to;
    for (const c of b.circles()) {
      const dx = c.x - t.x, dz = c.z - t.z, l = Math.hypot(dx, dz) || 1e-3, over = c.r + a.r + 0.45 - l;
      if (over <= 0) continue;
      if (b.kind === 'boss') { t.x -= (dx / l) * over * 0.3; t.z -= (dz / l) * over * 0.3; } else { b.pos.x += (dx / l) * over * 0.3; b.pos.z += (dz / l) * over * 0.3; b.settle(); }
      return;
    }
  }
  /** The mouse's own circles: the body, then along the cannon. */
  bodyCircles() {
    const p = this.player, s = Math.sin(p.aim), c = Math.cos(p.aim), B = this.body ?? (this.body = [{}, {}, {}]);
    Object.assign(B[0], { x: p.pos.x, z: p.pos.z, r: this.over && !this.won ? 0.8 : REACH }); Object.assign(B[1], { x: p.pos.x + s * 0.8, z: p.pos.z + c * 0.8, r: 0.24 }); Object.assign(B[2], { x: p.pos.x + s * 1.24, z: p.pos.z + c * 1.24, r: 0.24 });
    if (this.over && !this.won) { B[1].r = B[2].r = 0; B[1].x = B[2].x = p.pos.x; B[1].z = B[2].z = p.pos.z; }
    return B;
  }
  holdOff() {
    const p = this.player, m = this.hero.head.g.matrixWorld.elements, off = this.over ? null : { x: m[12] + m[4] * 0.35 - this.hero.torso.position.x, z: m[14] + m[6] * 0.35 - this.hero.torso.position.z };
    // The head leans out ahead of the feet, and the ears stand off it.
    if (off && Math.hypot(off.x, off.z) < 0.7) { const c = { x: p.pos.x + off.x, z: p.pos.z + off.z }, x = c.x, z = c.z; if (this.market.collide(c, 0.45, { low: false })) { p.pos.x += c.x - x; p.pos.z += c.z - z; } }
    for (let k = 0; k < 2; k++) for (const i of [0, 1, 2]) {
      const c = this.bodyCircles()[i], x = c.x, z = c.z;
      const n = c.r && this.market.collide(c, i || this.over ? c.r : 0.54);      // room for the ears
      if (n) { p.pos.x += c.x - x; p.pos.z += c.z - z; const v = p.slide.x * n.x + p.slide.z * n.z; if (v < 0) { p.slide.x -= n.x * v * 1.3; p.slide.z -= n.z * v * 1.3; } }
    }
  }
  meet(f, landing = false) {
    if (f.y > 1.85 || f.state === 'wait') return;
    const p = this.player, wf = landing ? 0 : 0.4 * f.push;
    let hurts = false, hx = 0, hz = 0;
    for (const c of f.circles()) for (let i = 0; i < 3; i++) {
      const m = this.bodyCircles()[i];
      if (!m.r) continue;
      const dx = m.x - c.x, dz = m.z - c.z, d = Math.hypot(dx, dz) || 1e-3, over = m.r + c.r - d;
      if (over <= 0) continue;
      const nx = dx / d, nz = dz / d;
      p.pos.x += nx * over * (1 - wf); p.pos.z += nz * over * (1 - wf); f.pos.x -= nx * over * wf; f.pos.z -= nz * over * wf; c.x -= nx * over * wf; c.z -= nz * over * wf;
      // Only a touch on the mouse itself costs scarf; the cannon just gets shoved.
      if (i === 0 && (f.kind === 'boss' ? c.hot : f.harm) && !landing) { hurts = true; hx = dx; hz = dz; }
    }
    this.holdOff(); if (!landing) f.settle();
    if (hurts) this.hurt(hx, hz);
  }

  moveShots(dt) {
    const S = this.shots, o = this.o ?? (this.o = new THREE.Object3D());
    for (let i = S.length - 1; i >= 0; i--) {
      const s = S[i]; let dead = (s.life -= dt) <= 0;
      for (let q = 0; q < 3 && !dead; q++) {
        s.x += (s.dx * SHOT * dt) / 3; s.z += (s.dz * SHOT * dt) / 3; s.y = lerp(s.y, 0.5, damp(3, dt / 3));
        for (const f of this.foes) if (f.alive && f.touches(s.x, s.z, 0.17)) { f.hit(1, s.dx, s.dz, 'shot'); this.struck(s, 'foe'); this.freeze = Math.max(this.freeze, 0.012); dead = true; break; }
        if (dead) break;
        for (const b of this.pearls) if (Math.hypot(b.x - s.x, b.z - s.z) < b.r + 0.24) { b.life = 0; this.sparkle(b.x, b.y, b.z, 6); this.say('ping', b.x); this.score++; this.showScore(); dead = true; break; }
        if (dead) break;
        const c = { x: s.x, z: s.z }, over = this.boss?.alive && s.z < -5.4 && Math.abs(s.x - this.boss.pos.x) < 4, n = !over && this.market.collide(c, 0.1, { low: false });
        if (n) { this.struck(s, n.kind); this.market.blast(s.x, s.z, 1.3, 3); dead = true; }
      }
      if (dead) S.splice(i, 1);
    }
    this.shotMesh.count = S.length;
    for (let i = 0; i < S.length; i++) {
      const s = S[i];
      o.position.set(s.x - s.dx * 0.2, s.y, s.z - s.dz * 0.2); o.rotation.set(0, Math.atan2(s.dx, s.dz), 0); o.scale.set(0.1, 0.1, 0.36);
      o.updateMatrix(); this.shotMesh.setMatrixAt(i, o.matrix);
    }
    this.shotMesh.instanceMatrix.needsUpdate = true;
  }

  movePearls(dt) {
    const P = this.pearls, p = this.player, o = this.o;
    for (let i = P.length - 1; i >= 0; i--) {
      const b = P[i];
      b.life -= dt; b.vy -= 12 * dt; b.y += b.vy * dt; b.x += b.vx * dt; b.z += b.vz * dt;
      if (b.y < b.r) { b.y = b.r; if (b.vy < -0.8) { b.vy = -b.vy * 0.72; this.say('tick', b.x, 0.4); } else b.vy = 0; }
      const n = this.market.collide(b, b.r);
      if (n) { const v = b.vx * n.x + b.vz * n.z; if (v < 0) { b.vx -= 1.8 * v * n.x; b.vz -= 1.8 * v * n.z; this.say('tick', b.x); } }
      b.age = (b.age ?? 0) + dt;
      for (const f of this.foes) {
        if (f.gone || f.y > 0.6 || f.state === 'wait' || (f === b.from && b.age < 0.12)) continue;
        for (const c of f.circles()) {
          const dx = b.x - c.x, dz = b.z - c.z, d = Math.hypot(dx, dz) || 1e-3, need = c.r + b.r;
          if (d >= need) continue;
          const nx = dx / d, nz = dz / d, v = b.vx * nx + b.vz * nz; b.x = c.x + nx * need; b.z = c.z + nz * need;
          if (v < 0) { b.vx -= 1.8 * v * nx; b.vz -= 1.8 * v * nz; this.say('tick', b.x); }
        }
      }
      if (!this.over && b.life > 0 && Math.hypot(b.x - p.pos.x, b.z - p.pos.z) < b.r + REACH) { this.hurt(b.vx, b.vz); b.life = 0; }
      if (b.life <= 0) P.splice(i, 1);
    }
    this.pearlMesh.count = P.length;
    for (let i = 0; i < P.length; i++) {
      const b = P[i];
      o.position.set(b.x, b.y, b.z); o.scale.setScalar(Math.max(0.01, b.r * clamp(b.life * 4)));
      o.rotation.set(0, 0, 0); o.updateMatrix(); this.pearlMesh.setMatrixAt(i, o.matrix);
    }
    this.pearlMesh.instanceMatrix.needsUpdate = true;
  }

  rollYarn() {
    const h = [...this.market.heaps].sort((a, b) => this.away(a) - this.away(b))[1], a = Math.atan2(this.player.pos.x - h.x, this.player.pos.z - h.z), d = h.r + 0.5;
    this.yarn = { x: h.x + Math.sin(a) * d, z: h.z + Math.cos(a) * d, y: 0.34, vx: Math.sin(a) * 4.6, vz: Math.cos(a) * 4.6 };
    this.market.collide(this.yarn, 0.36);
    this.yarnMesh.visible = true; this.yarnMesh.quaternion.identity();
  }
  moveYarn(dt) {
    const y = this.yarn, p = this.player;
    if (!y) return;
    const f = Math.exp(-0.9 * dt); y.vx *= f; y.vz *= f;
    y.x += (y.vx + this.market.carry(y.x, y.z)) * dt; y.z += y.vz * dt;
    const n = this.market.collide(y, 0.36);
    if (n) { const v = y.vx * n.x + y.vz * n.z; if (v < 0) { y.vx -= 1.6 * v * n.x; y.vz -= 1.6 * v * n.z; } }
    const v = Math.hypot(y.vx, y.vz), m = this.yarnMesh;
    m.position.set(y.x, 0.352, y.z);
    if (v > 0.01) { this.axis ??= new THREE.Vector3(); this.turnQ ??= new THREE.Quaternion(); m.quaternion.premultiply(this.turnQ.setFromAxisAngle(this.axis.set(y.vz / v, 0, -y.vx / v), (v * dt) / 0.34)); }
    if (!this.over && Math.hypot(y.x - p.pos.x, y.z - p.pos.z) < 0.36 + REACH) {
      this.yarn = null; m.visible = false; this.lives = Math.min(LIVES, this.lives + 1); this.hero.lives = this.lives; this.healed = 1; this.say('knit');
    }
  }
  moveScraps(dt) {
    for (const s of this.scraps) {
      if (!s.on) continue;
      const o = s.o; s.v.y -= 9 * dt; s.v.multiplyScalar(Math.exp(-1.6 * dt)); o.position.addScaledVector(s.v, dt);
      this.market.collide(o.position, 0.2);
      if (o.position.y < 2.1) for (const c of this.bodyCircles()) { const dx = o.position.x - c.x, dz = o.position.z - c.z, d = Math.hypot(dx, dz) || 1e-3, need = c.r + 0.24; if (c.r && d < need) { o.position.x = c.x + (dx / d) * need; o.position.z = c.z + (dz / d) * need; } }
      if (o.position.y <= s.low + 0.1) { const k = damp(18, dt); o.rotation.x += turn(o.rotation.x, 0) * k; o.rotation.z += turn(o.rotation.z, 0) * k; } else { o.rotation.x += s.w * dt; o.rotation.y += s.w * 0.4 * dt; }
      const low = s.low + Math.abs(Math.sin(o.rotation.x)) * 0.17 + Math.abs(Math.sin(o.rotation.z)) * 0.15;
      if (o.position.y < low) { o.position.y = low; s.v.set(s.v.x * 0.6, 0, s.v.z * 0.6); if (Math.abs(o.rotation.x) + Math.abs(o.rotation.z) < 0.02) { o.rotation.x = o.rotation.z = 0; o.position.y = s.low; s.on = false; } }
    }
  }
}

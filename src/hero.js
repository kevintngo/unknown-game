// The mouse: body, planted feet, cannon, tail, and the scarf that doubles as the health bar.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { TAU, clamp, lerp, damp, smooth, turn, rand, rgb, mix3, ball, blob, limb, sculpt, tinted, roundBox, Tube, skin, knitTexture, mesh, group } from './lib.js';

const FUR = '#7b7d88', FUR_DARK = '#4b4d59', BELLY = '#e9e2d6', PINK = '#e08f88', TEAL = '#0b7f86', CREAM = '#ecdcb8';
export const LIVES = 6;
const PER_LIFE = 2;                       // scarf pieces lost with each hit
const PIECES = 3 + LIVES * PER_LIFE;      // the first three stay under the wrap
const PIECE = 0.135;
const NECK = 1.06;

function buildHead() {
  const belly = rgb(BELLY), pink = rgb(PINK);
  const head = mesh(sculpt({
    h: 0.026, k: 0.1,
    prims: [
      blob([0, 0.3, 0.02], [0.33, 0.29, 0.33], FUR),
      limb([0, 0.24, 0.22], [0, 0.18, 0.5], 0.19, 0.075, FUR),
      ball([0.14, 0.18, 0.24], 0.13, FUR), ball([-0.14, 0.18, 0.24], 0.13, FUR),
      ball([0.215, 0.35, 0.27], 0.07, FUR_DARK, { cut: true, k: 0.04 }), ball([-0.215, 0.35, 0.27], 0.07, FUR_DARK, { cut: true, k: 0.04 }),
    ],
    paint(c, x, y, z) {
      c = mix3(c, belly, smooth(0.19, 0.08, y) * smooth(0.05, 0.25, z));
      return mix3(c, pink, smooth(0.5, 0.58, z) * 0.7);
    },
  }), skin({ rough: 0.85, grain: 0.5, grainScale: 42, stretch: 2, rim: 0.5, sheen: 0.4 }), 'head');
  const g = group('head-joint', head);
  const nose = mesh(tinted(new THREE.SphereGeometry(0.052, 16, 12), '#d4717a'), skin({ rough: 0.3, rim: 0.1 }), 'nose');
  nose.position.set(0, 0.2, 0.575);
  g.add(nose);

  // Ears: a shallow dish, fur behind and pink inside.
  const profile = [];
  for (let i = 0; i <= 10; i++) { const u = i / 10; profile.push(new THREE.Vector2(0.27 * u, 0.1 * u * u)); }
  for (let i = 10; i >= 0; i--) { const u = i / 10; profile.push(new THREE.Vector2(0.285 * u + (i === 10 ? 0.004 : 0), 0.1 * u * u - 0.035 * (1 - u * 0.5))); }
  const smoothDish = new THREE.LatheGeometry(profile, 32), p = smoothDish.attributes.position, nr = smoothDish.attributes.normal;
  const inner = rgb('#f0aaa2'), deep = rgb('#d07f80'), back = rgb(FUR), ec = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    const r = Math.hypot(p.getX(i), p.getZ(i)) / 0.28, row = i % profile.length;
    ec.set(row <= 10 ? mix3(deep, inner, smooth(0.05, 0.8, r)) : back, i * 3);
  }
  smoothDish.setAttribute('color', new THREE.BufferAttribute(ec, 3));
  if (nr.getY(0) < 0) for (let i = 0; i < nr.count; i++) nr.setXYZ(i, -nr.getX(i), -nr.getY(i), -nr.getZ(i));
  smoothDish.rotateX(Math.PI / 2);          // now opens towards +z
  smoothDish.translate(0, 0.2, 0);          // hinge at its lower edge
  const earSkin = skin({ rough: 0.8, rim: 0.12, side: THREE.DoubleSide });
  const ears = [1, -1].map((s) => {
    const e = group(s > 0 ? 'ear-left' : 'ear-right', mesh(smoothDish, earSkin, 'ear'));
    e.position.set(0.205 * s, 0.49, -0.02);
    e.rotation.set(-0.3, 0.42 * s, -0.5 * s);
    g.add(e);
    return e;
  });

  const eyeSkin = new THREE.MeshPhysicalMaterial({ color: '#07060a', roughness: 0.08, clearcoat: 1, clearcoatRoughness: 0.02, envMapIntensity: 2.2 });
  const glint = new THREE.MeshBasicMaterial({ color: '#ffffff' });
  const eyes = [1, -1].map((s) => {
    const e = group('eye', mesh(new THREE.SphereGeometry(0.075, 20, 14), eyeSkin, 'eyeball'), mesh(new THREE.SphereGeometry(0.02, 8, 6), glint, 'glint', false));
    e.children[1].position.set(0.022 * s, 0.045, 0.05);
    e.position.set(0.212 * s, 0.355, 0.262);
    g.add(e);
    return e;
  });

  const hairs = [];
  for (const s of [1, -1]) for (let i = 0; i < 3; i++) {
    const h = new THREE.CylinderGeometry(0.0015, 0.005, 0.42, 4);
    h.translate(0, 0.21, 0);
    h.rotateZ(-s * (1.35 + i * 0.17));
    h.rotateY(-s * 0.25);
    h.translate(0.085 * s, 0.2 - i * 0.02, 0.42);
    hairs.push(h);
  }
  g.add(mesh(mergeGeometries(hairs), new THREE.MeshStandardMaterial({ color: '#f2efe8', roughness: 0.5 }), 'whiskers', false));
  return { g, ears, eyes };
}

function buildBody() {
  const belly = rgb(BELLY);
  return mesh(sculpt({
    h: 0.032, k: 0.16,
    prims: [
      blob([0, 0.52, -0.01], [0.35, 0.36, 0.31], FUR), ball([0, 0.84, 0], 0.225, FUR),
      ball([0.2, 0.36, -0.05], 0.19, FUR), ball([-0.2, 0.36, -0.05], 0.19, FUR),
      ball([0.2, 0.87, 0.03], 0.1, FUR), ball([-0.2, 0.87, 0.03], 0.1, FUR),
    ],
    paint: (c, x, y, z) => mix3(c, belly, smooth(0.12, 0.24, z - Math.abs(x) * 0.35 + (y - 0.5) * 0.05)),
  }), skin({ rough: 0.85, grain: 0.5, grainScale: 38, stretch: 2, rim: 0.45, sheen: 0.4 }), 'body');
}

const lathe = (pts, seg = 28) => new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), seg).rotateX(Math.PI / 2);

/** Origin at the hands' rear grip, barrel along +z. */
function buildCannon() {
  const brass = new THREE.MeshPhysicalMaterial({ color: '#c78f3c', metalness: 1, roughness: 0.28, clearcoat: 0.3, envMapIntensity: 1.6 });
  const dark = new THREE.MeshStandardMaterial({ color: '#6d4a22', metalness: 1, roughness: 0.4 });
  const wood = skin({ rough: 0.5, grain: 0.7, grainScale: 26, stretch: 6, rim: 0.15, coat: 0.4 });
  const g = group('cannon');
  g.add(mesh(lathe([[0, -0.1], [0.09, -0.1], [0.13, -0.06], [0.13, 0.02], [0.105, 0.05], [0.105, 0.2], [0.135, 0.21], [0.135, 0.29], [0.105, 0.3], [0.1, 0.62], [0.125, 0.63], [0.125, 0.68], [0.1, 0.69], [0.105, 0.8], [0.155, 0.86], [0.17, 0.9], [0.17, 0.95], [0.115, 0.95], [0.1, 0.8], [0, 0.78]]), brass, 'barrel'));
  const wheel = [new THREE.TorusGeometry(0.085, 0.017, 8, 24).rotateX(Math.PI / 2)];
  for (let i = 0; i < 4; i++) wheel.push(new THREE.CylinderGeometry(0.009, 0.009, 0.16, 6).rotateX(Math.PI / 2).rotateY((i * Math.PI) / 4));
  const valve = mesh(mergeGeometries(wheel), new THREE.MeshStandardMaterial({ color: '#b3372c', metalness: 0.2, roughness: 0.35 }), 'valve');
  valve.position.set(0, 0.215, 0.25);
  g.add(valve);
  const stem = mesh(new THREE.CylinderGeometry(0.024, 0.034, 0.1, 12), dark, 'stem');
  stem.position.set(0, 0.165, 0.25);
  g.add(stem);
  const pipe = new THREE.CatmullRomCurve3([[0.1, 0.02, 0.1], [0.165, 0.03, 0.17], [0.17, 0.02, 0.45], [0.1, 0.02, 0.56]].map((p) => new THREE.Vector3(...p)));
  g.add(mesh(new THREE.TubeGeometry(pipe, 24, 0.021, 8), dark, 'pipe'));
  g.add(mesh(sculpt({ h: 0.02, k: 0.05, prims: [limb([0, -0.08, -0.01], [0, -0.23, -0.08], 0.05, 0.055, '#7a4524')] }), wood, 'grip'));
  g.add(mesh(sculpt({ h: 0.02, k: 0.05, prims: [limb([0, -0.13, 0.38], [0, -0.13, 0.56], 0.055, 0.05, '#7a4524')] }), wood, 'foregrip'));
  return { g, valve };
}

export class Hero {
  constructor() {
    this.group = group('mouse');
    this.torso = group('torso');
    this.torso.rotation.order = 'YXZ';
    this.head = buildHead();
    this.head.g.position.set(0, NECK, 0.02);
    this.cannon = buildCannon();
    this.torso.add(buildBody(), this.head.g, this.cannon.g);

    const pink = rgb(PINK), fur = rgb(FUR);
    const furry = skin({ rough: 0.85, grain: 0.5, grainScale: 38, rim: 0.45, sheen: 0.4 });
    const bare = skin({ rough: 0.5, rim: 0.3, grain: 0.25, grainScale: 60 });
    this.bare = bare;
    const fist = sculpt({ h: 0.016, k: 0.03, prims: [ball([0, 0, 0], 0.056, PINK), ball([0.03, 0.03, 0.035], 0.026, PINK), ball([0, 0.035, 0.045], 0.026, PINK), ball([-0.03, 0.03, 0.035], 0.026, PINK), ball([0.045, 0, 0], 0.024, PINK)] });
    this.arms = [1, -1].map((s) => {
      const tube = new Tube({ n: 9, m: 10, wide: (u) => lerp(0.095, 0.05, u) * (u === 0 ? 0.6 : 1), tint: (u) => mix3(fur, pink, smooth(0.72, 0.85, u)), material: furry, name: s > 0 ? 'arm-left' : 'arm-right' });
      const hand = mesh(fist, bare, 'hand');
      this.torso.add(tube.mesh, hand);
      return { s, tube, hand, elbow: [new THREE.Vector3(0, -9, 0), new THREE.Vector3(0, -9, 0), new THREE.Vector3(0, -9, 0)], pts: Array.from({ length: 9 }, () => new THREE.Vector3()) };
    });

    const sole = sculpt({
      h: 0.022, k: 0.05,
      prims: [limb([0, 0.05, -0.1], [0, 0.045, 0.13], 0.05, 0.06, PINK), limb([0, 0.04, 0.13], [0, 0.032, 0.27], 0.04, 0.027, PINK), limb([0.03, 0.04, 0.12], [0.075, 0.032, 0.235], 0.036, 0.026, PINK), limb([-0.03, 0.04, 0.12], [-0.075, 0.032, 0.235], 0.036, 0.026, PINK)],
    });
    sole.computeBoundingBox();
    sole.translate(0, -sole.boundingBox.min.y, 0);
    this.feet = [1, -1].map((s) => {
      const foot = mesh(sole, bare, 'foot');
      const tube = new Tube({ n: 7, m: 10, wide: (u) => lerp(0.13, 0.05, u) * (u === 0 ? 0.5 : 1), tint: (u) => mix3(fur, pink, smooth(0.6, 0.85, u)), material: furry, name: 'leg' });
      this.group.add(foot, tube.mesh);
      return { s, foot, tube, at: new THREE.Vector3(), from: new THREE.Vector3(), to: new THREE.Vector3(), t: -1, yaw: 0, pts: Array.from({ length: 7 }, () => new THREE.Vector3()) };
    });

    // Tail
    this.tailN = 16;
    this.tail = new Tube({ n: this.tailN, m: 8, wide: (u) => lerp(0.055, 0.012, u) * (u === 0 ? 0.6 : 1), tint: (u) => mix3(pink, rgb('#c97f80'), u), material: bare, name: 'tail' });
    this.tailPts = Array.from({ length: this.tailN }, () => new THREE.Vector3());

    // Scarf
    const knit = knitTexture();
    const teal = rgb(TEAL), cream = rgb(CREAM);
    const wool = (ru, rv) => {
      const t = knit.clone(); t.repeat.set(ru, rv); t.needsUpdate = true;
      const m = skin({ rough: 0.95, rim: 0.25 });
      m.bumpMap = t; m.bumpScale = 2.2;
      return m;
    };
    this.wraps = group('scarf-wrap');
    for (const [y, r, tube, tiltX, tiltZ] of [[0.98, 0.265, 0.098, 0.1, 0.06], [1.1, 0.275, 0.092, -0.08, -0.08]]) {
      const g = new THREE.TorusGeometry(r, tube, 14, 192), p = g.attributes.position, c = new Float32Array(p.count * 3);
      for (let i = 0; i < p.count; i++) c.set(Math.floor((Math.atan2(p.getY(i), p.getX(i)) / TAU + 0.5) * 16 - 1e-4) % 2 ? teal : cream, i * 3);
      g.setAttribute('color', new THREE.BufferAttribute(c, 3));
      g.rotateX(Math.PI / 2);
      const m = mesh(g, wool(36, 5), 'wrap');
      m.position.set(0, y, 0.02);
      m.rotation.set(tiltX, 0, tiltZ);
      this.wraps.add(m);
    }
    this.torso.add(this.wraps);
    const endWool = wool(6, 26);
    this.scarf = [1, -1].map((s, i) => {
      const n = PIECES + 1;
      const tube = new Tube({
        n: PIECES * 2, m: 12, wide: (u, k) => 0.115 * (k === 0 ? 0.5 : 1), tall: (u, k) => 0.04 * (k === 0 ? 0.5 : 1),
        tint: (u, a, k) => ((k >> 1) % 2 ? teal : cream), material: endWool, flat: true, name: 'scarf-end',
      });
      this.group.add(tube.mesh);
      return { s, i, tube, rings: Array.from({ length: PIECES * 2 }, () => new THREE.Vector3()), pts: Array.from({ length: n }, () => new THREE.Vector3()), old: Array.from({ length: n }, () => new THREE.Vector3()) };
    });
    this.group.add(this.torso);

    this.v = new THREE.Vector3(); this.w = new THREE.Vector3(); this.side = new THREE.Vector3();
    this.muzzle = new THREE.Vector3();
    this.reset(0, 0);
  }

  reset(x, z) {
    Object.assign(this, { yaw: 0, kick: 0, leanX: 0, leanZ: 0, time: 0, blink: 2, earFlick: 0, down: 0, travel: 0, bob: 0, valveSpin: 0, lives: LIVES });
    this.torso.position.set(x, 0, z);
    for (const f of this.feet) { f.at.set(x + f.s * 0.17, 0, z); f.t = -1; f.yaw = 0; }
    for (let i = 0; i < this.tailN; i++) this.tailPts[i].set(x + Math.sin(i * 0.3) * 0.1, 0.1, z - 0.35 - i * 0.1);
    for (const e of this.scarf) for (let i = 0; i < e.pts.length; i++) {
      e.pts[i].set(x + e.s * 0.1, NECK - i * 0.05, z - 0.45 - i * 0.1);
      e.old[i].copy(e.pts[i]);
    }
    this.wraps.visible = true;
  }

  shown() { return this.lives > 0 ? 4 + (this.lives - 1) * PER_LIFE + 1 : 0; }

  /** Where the cut piece leaves the scarf, for the scrap that falls. */
  tip(i, out) { return out.copy(this.scarf[i].pts[Math.max(0, this.shown() - 1)]); }

  update(dt, s) {
    const { pos, walk, slide, aim, aimPitch = 0, belt = 0 } = s;
    this.time += dt;
    this.kick *= Math.exp(-9 * dt);
    this.down = lerp(this.down, s.down ? 1 : 0, damp(7, dt));
    const down = this.down;
    this.yaw += turn(this.yaw, aim) * damp(28, dt);
    const speed = Math.hypot(walk.x, walk.z), skid = Math.hypot(slide.x, slide.z);

    // Lean into a run, back against the cannon.
    const sn = Math.sin(this.yaw), cs = Math.cos(this.yaw);
    const fwd = walk.x * sn + walk.z * cs, right = walk.x * cs - walk.z * sn;
    const sfwd = slide.x * sn + slide.z * cs;
    this.leanX = lerp(this.leanX, clamp(fwd * 0.045 + sfwd * 0.05, -0.32, 0.26) - this.kick * 0.2, damp(16, dt));
    this.leanZ = lerp(this.leanZ, clamp(-right * 0.04, -0.2, 0.2), damp(12, dt));
    const breathe = Math.sin(this.time * 3.2) * 0.008;
    this.torso.rotation.set(this.leanX * (1 - down) - down * 0.5, this.yaw, this.leanZ);

    // Feet stay where they were put down; only a skid drags them.
    const facing = speed > 0.5 ? (Math.abs(turn(this.yaw, Math.atan2(walk.x, walk.z))) > 1.9 ? Math.atan2(-walk.x, -walk.z) : Math.atan2(walk.x, walk.z)) : this.yaw;
    const stepTime = clamp(0.5 / Math.max(speed, 0.1), 0.085, 0.17), brace = clamp(skid / 5) * 0.09;
    let lifted = 0;
    this.stepped = false;
    for (const f of this.feet) {
      const other = this.feet[f.s > 0 ? 1 : 0];
      f.at.x += (slide.x + belt) * dt; f.at.z += slide.z * dt; f.from.x += (slide.x + belt) * dt; f.from.z += slide.z * dt;
      const fs = Math.sin(facing), fc = Math.cos(facing), spread = 0.17 + brace, ahead = down * 0.4;
      const rx = pos.x + fc * f.s * spread + fs * ahead, rz = pos.z - fs * f.s * spread + fc * ahead;
      if (f.t < 0) {
        const off = Math.hypot(rx - f.at.x, rz - f.at.z);
        const need = speed > 0.5 ? speed * stepTime * 0.42 : 0.07;
        const twist = Math.abs(turn(f.yaw, facing + f.s * 0.12));
        if (((off > need || twist > 0.5) && (other.t < 0 || other.t > 0.85)) || off > 0.55) { f.t = 0; f.from.copy(f.at); }
      }
      if (f.t >= 0) {
        f.t += dt / stepTime;
        const t = Math.min(f.t, 1), reach = speed * stepTime * (0.5 + (1 - t));
        const d = speed > 0.01 ? reach / speed : 0;
        f.to.set(rx + walk.x * d, 0, rz + walk.z * d);
        const e = t * t * (3 - 2 * t);
        f.at.set(lerp(f.from.x, f.to.x, e), Math.sin(t * Math.PI) * clamp(0.04 + speed * 0.012, 0, 0.1), lerp(f.from.z, f.to.z, e));
        // Never step across the other foot.
        const side = ((f.at.x - other.at.x) * fc - (f.at.z - other.at.z) * fs) * f.s;
        if (side < 0.27) { f.at.x += fc * f.s * (0.27 - side); f.at.z -= fs * f.s * (0.27 - side); }
        f.yaw += turn(f.yaw, facing + f.s * (0.12 + brace * 3)) * clamp(t * 1.2);
        lifted = Math.max(lifted, Math.sin(t * Math.PI));
        if (f.t >= 1) { f.t = -1; f.at.y = 0; this.stepped = speed > 1; }
      }
      f.foot.position.copy(f.at);
      f.foot.rotation.set(-down * 0.5 + (f.t >= 0 ? Math.sin(Math.min(f.t, 1) * TAU) * -0.25 : 0), f.yaw, 0);
      if (f.at.y < 0.05 && !s.down) f.foot.rotation.x = 0;
      f.foot.position.y += down * 0.07;                 // sitting: resting on the heels
    }
    this.bob = lerp(this.bob, lifted * clamp(speed / 6) * 0.07, damp(25, dt));
    this.torso.position.set(pos.x, this.bob + breathe + 0.03 - down * 0.09, pos.z);
    this.torso.updateMatrixWorld(true);

    // Legs
    // Hips face the way the feet do, so a quick turn never crosses the legs.
    const [fa, fb] = this.feet, hy = lerp(fa.yaw + turn(fa.yaw, fb.yaw) / 2, this.yaw, down), hs = Math.sin(hy), hc = Math.cos(hy);
    for (const f of this.feet) {
      const hip = this.v.set(this.torso.position.x + hc * f.s * 0.17 + hs * down * 0.12, this.torso.position.y + 0.235 + down * 0.03, this.torso.position.z - hs * f.s * 0.17 + hc * down * 0.12);
      const fy = Math.sin(f.yaw), fz = Math.cos(f.yaw);
      for (let i = 0; i < 7; i++) {
        const u = i / 6, b = Math.sin(u * Math.PI) * 0.06;
        f.pts[i].set(lerp(hip.x, f.at.x - fy * 0.06, u) + fy * b, lerp(hip.y, f.at.y + 0.07, u), lerp(hip.z, f.at.z - fz * 0.06, u) + fz * b);
      }
      f.tube.update(f.pts, this.side.set(Math.cos(this.yaw), 0, -Math.sin(this.yaw)));
    }

    // Cannon and arms
    const c = this.cannon.g;
    c.position.set(0.07, 0.7 - down * 0.2, 0.515 - this.kick * 0.13);
    c.rotation.set(-this.leanX * 0.8 - this.kick * 0.16 + aimPitch + down * 0.75, 0, 0);
    this.valveSpin *= Math.exp(-3 * dt);
    this.cannon.valve.rotation.y += this.valveSpin * dt;
    c.updateMatrix();
    for (const a of this.arms) {
      const grip = a.s > 0 ? this.v.set(0.075, -0.13, 0.46) : this.v.set(-0.06, -0.15, -0.045);
      grip.applyMatrix4(c.matrix);
      a.hand.position.copy(grip);
      a.hand.rotation.set(0.3, a.s > 0 ? -0.6 : 0.5, a.s * 0.4);
      const sx = a.s * 0.25, sy = 0.86, sz = 0.06;
      const ex = lerp(sx, grip.x, 0.45) + a.s * 0.17, ey = lerp(sy, grip.y, 0.5) - 0.1, ez = lerp(sz, grip.z, 0.42) + 0.02;
      for (let i = 0; i < 9; i++) {
        const u = i / 8, p = (1 - u) * (1 - u), q = 2 * u * (1 - u), r = u * u;
        a.pts[i].set(sx * p + ex * q + grip.x * r, sy * p + ey * q + grip.y * r, sz * p + ez * q + grip.z * r);
      }
      a.elbow.forEach((e, i) => e.copy(a.pts[2 + i * 2]).applyMatrix4(this.torso.matrixWorld));
      a.tube.update(a.pts, this.side.set(1, 0, 0));
    }
    c.updateMatrixWorld(true);
    this.muzzle.set(0, 0, 0.97).applyMatrix4(c.matrixWorld);

    // Face
    const h = this.head;
    h.g.rotation.set(-this.leanX * 0.7 + down * 0.24 + this.kick * 0.08, Math.sin(this.time * 0.9) * 0.05 * (1 - clamp(speed)), -this.leanZ * 0.8 + down * 0.2);
    this.blink -= dt;
    if (this.blink < -0.12) this.blink = rand(1.6, 4.2);
    const lid = this.blink < 0 ? Math.abs(this.blink + 0.06) / 0.06 : 1;
    const squint = lerp(1, 0.72, clamp(this.kick)) * lerp(1, 0.12, down);
    for (const e of h.eyes) e.scale.set(1, Math.max(0.08, lid * squint), 1);
    const flat = clamp(s.hurt ?? 0) * 0.7 + clamp(speed / 6) * 0.22 + this.kick * 0.25 + down * 0.5, fold = Math.min(flat, 0.5);
    this.earFlick -= dt;
    if (this.earFlick < -0.25) this.earFlick = rand(1.5, 5);
    h.ears.forEach((e, i) => {
      const side = i ? -1 : 1, flick = i === 0 && this.earFlick < 0 ? Math.sin(this.earFlick * 50) * 0.12 : 0;
      e.rotation.set(-0.3 - fold, 0.42 * side + flick, -0.5 * side - fold * 0.25 * side);
    });

    // Tail drags behind on the tiles
    const root = this.v.set(0, 0.27, -0.27).applyMatrix4(this.torso.matrixWorld), tp = this.tailPts, seg = 0.115;
    const back = this.w.set(-Math.sin(this.yaw), -0.12, -Math.cos(this.yaw));
    tp[0].copy(root); tp[1].copy(root).addScaledVector(back, seg);
    for (let i = 2; i < this.tailN; i++) {
      const u = i / this.tailN;
      const sway = Math.sin(this.time * 2.4 - i * 0.55) * 0.12 * dt * (1 + speed);
      tp[i].x += Math.cos(this.yaw) * sway; tp[i].z -= Math.sin(this.yaw) * sway;
      tp[i].y = lerp(tp[i].y, i > 11 ? 0.03 + (i - 11) * 0.035 : 0.06, damp(9, dt));
      const d = this.w.copy(tp[i]).sub(tp[i - 1]), l = d.length() || 1;
      tp[i].copy(tp[i - 1]).addScaledVector(d, seg / l);
      this.pushOut(tp[i], 0.05);
      tp[i].y = Math.max(tp[i].y, lerp(0.055, 0.014, u));
    }
    this.tail.update(tp, this.side.set(Math.cos(this.yaw), 0, -Math.sin(this.yaw)));

    // Scarf ends stream in the wind of the run
    const shown = this.shown();
    this.wraps.visible = this.lives > 0;
    const steps = 2, hdt = Math.min(dt, 1 / 30) / steps;
    for (const e of this.scarf) {
      e.tube.mesh.visible = shown > 0;
      if (!shown) continue;
      const P = e.pts, O = e.old;
      const anchor = this.v.set(e.s * 0.128, NECK + 0.02, -0.235).applyMatrix4(this.torso.matrixWorld);
      const out = this.w.set(e.s * 0.145, NECK - 0.02, -0.235 - PIECE).applyMatrix4(this.torso.matrixWorld);
      for (let q = 0; q < steps; q++) {
        for (let i = 2; i < P.length; i++) {
          const p = P[i], o = O[i], drag = Math.exp(-3.2 * hdt);
          const vx = (p.x - o.x) * drag, vy = (p.y - o.y) * drag, vz = (p.z - o.z) * drag;
          o.copy(p);
          const f = i / P.length, flap = Math.sin(this.time * (7 + speed) - i * 0.75 + e.i * 1.7) * (1.6 + speed * 1.3 + skid) * f;
          const lift = 2.2 + clamp(speed / 6 + skid / 8) * 7.5 + Math.sin(this.time * 2.1 + e.i * 2 + i * 0.2) * 1.4;
          p.x += vx + (-sn * 3.4 + cs * (flap + e.s * 1.1) - (walk.x + slide.x) * 1.1) * hdt * hdt * 9;
          p.z += vz + (-cs * 3.4 - sn * (flap + e.s * 1.1) - (walk.z + slide.z) * 1.1) * hdt * hdt * 9;
          p.y += vy + (-9 + lift) * hdt * hdt * 3;
        }
        P[0].copy(anchor); P[1].copy(out);
        for (let it = 0; it < 4; it++) for (let i = 2; i < P.length; i++) {
          const a = P[i - 1], b = P[i], d = this.side.copy(b).sub(a), l = d.length() || 1, off = (l - PIECE) / l;
          const wa = i === 2 ? 0 : 0.5;
          a.addScaledVector(d, off * wa); b.addScaledVector(d, -off * (1 - wa));
          // A little stiffness keeps the wool from folding on itself.
          const c0 = P[i - 2], d2 = this.side.copy(b).sub(c0), l2 = d2.length() || 1;
          if (l2 < PIECE * 1.8) b.addScaledVector(d2, ((PIECE * 1.8 - l2) / l2) * 0.75);
        }
        for (let i = 2; i < P.length; i++) this.pushOut(P[i], 0.12);
      }
    }
    if (shown) for (let k = 0; k < 3; k++) { this.untangle(shown); for (const e of this.scarf) for (let i = 2; i < shown; i++) { this.pushOut(e.pts[i], 0.12); if (s.drape) s.drape(e.pts[i]); } }
    for (const e of this.scarf) {
      if (!shown) continue;
      const P = e.pts;
      // Two rings to a piece, so each knitted stripe has a clean edge.
      for (let i = 0; i < PIECES; i++) { e.rings[i * 2].lerpVectors(P[i], P[i + 1], 0.03); e.rings[i * 2 + 1].lerpVectors(P[i], P[i + 1], 0.97); }
      e.tube.update(e.rings, this.side.set(cs, 0, -sn), (shown - 1) * 2);
    }
  }

  /** Keeps soft things outside the leaning body, the head and the cannon, and off the floor. */
  pushOut(p, r) {
    const m = this.torso.matrixWorld.elements, bx = m[12], by = m[13], bz = m[14], ux = m[4], uy = m[5], uz = m[6];
    const ball = (cx, cy, cz, need) => { const x = p.x - cx, y = p.y - cy, z = p.z - cz, l = Math.hypot(x, y, z); if (l < need && l > 1e-5) { const k = need / l; p.set(cx + x * k, cy + y * k, cz + z * k); } };
    const h = clamp((p.x - bx) * ux + (p.y - by) * uy + (p.z - bz) * uz, 0.32, 0.92);
    ball(bx + ux * h, by + uy * h, bz + uz * h, lerp(0.4, 0.3, smooth(0.45, 0.92, h)) + r);
    const g = this.cannon.g.matrixWorld.elements, ax = g[8], ay = g[9], az = g[10], u = clamp((p.x - g[12]) * ax + (p.y - g[13]) * ay + (p.z - g[14]) * az, -0.1, 0.95);
    ball(g[12] + ax * u, g[13] + ay * u, g[14] + az * u, 0.17 + r);
    for (const a of this.arms) for (const e of a.elbow) ball(e.x, e.y, e.z, 0.085 + r);
    const n = NECK + 0.34;
    ball(bx + ux * n, by + uy * n, bz + uz * n, 0.37 + r);
    const f = this.head.g.matrixWorld.elements;                                            // cheeks and snout
    ball(f[12] + f[4] * 0.2 + f[8] * 0.28, f[13] + f[5] * 0.2 + f[9] * 0.28, f[14] + f[6] * 0.2 + f[10] * 0.28, 0.22 + r);
    if (p.y < 0.05) p.y = 0.05;
  }

  /** Keeps the two scarf ends from passing through each other or themselves. */
  untangle(shown) {
    const [A, B] = this.scarf, d = this.w, need = 0.21;
    const part = (p, q) => { const l = d.copy(q).sub(p).length(); if (l < need && l > 1e-5) { const k = ((need - l) / l) * 0.5; p.addScaledVector(d, -k); q.addScaledVector(d, k); } };
    for (let i = 2; i < shown; i++) {
      for (let j = 2; j < shown; j++) part(A.pts[i], B.pts[j]);
      for (let j = i + 3; j < shown; j++) { part(A.pts[i], A.pts[j]); part(B.pts[i], B.pts[j]); }
    }
  }
}

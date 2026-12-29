// Four rooms in a row: the fish market after closing, the packing hall, the cold store and the sump.
// Walls, shutters, crates, boxes, belts, ice, lamps and the price paddle.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { TAU, clamp, lerp, smooth, rand, pick, rgb, mix3, noise3, slab, limb, ball, blob, sculpt, rest, roundBox, tinted, skin, mesh, group } from './lib.js';

export const FRONT = 7.4;
const CRATE = { w: 3.1, h: 1.6, d: 2.1 };
const FOAM = { w: 2.7, h: 1.35, d: 1.9, wall: 0.17 };
const PALLET = { w: 2.9, h: 1.72, d: 2.2 };
const DRUM = { r: 0.62, h: 1.75 };

/** Every room is the market's size; each one stands this far to the right of the last. */
export const PITCH = 37;
export const HX = PITCH, COLD = PITCH * 2, SUMP = PITCH * 3;
export const ROOMS = [0, 1, 2, 3].map((i) => ({ index: i, mid: PITCH * i, x0: PITCH * i - 13, x1: PITCH * i + 13, back: i === 3 ? -5.7 : -7.6 }));
export const LAST = ROOMS.length - 1;
/** The doorway from one room to the next, with a roller shutter at each end. `a` and `b` count from the middle of the room on the left. */
export const DOOR = { z0: -0.1, z1: 3.5, h: 3.3, a: 16.4, b: 20.6 };
const MIDWAY = 18.6;
export const roomOf = (x) => clamp(Math.floor((x - MIDWAY) / PITCH) + 1, 0, LAST);
/** The pit at the back of the last room. */
export const PIT = { x: SUMP, w: 12, z0: -10.5, z1: -6.35 };
/** Conveyor belts let into the hall floor. They carry whatever stands on them. */
export const BELTS = [{ z0: -5.0, z1: -2.6, v: 1.7 }, { z0: 4.4, z1: 6.8, v: -1.7 }];
const at = (room, list) => list.map((o) => ({ ...o, x: o.x + PITCH * room }));

// Everything solid on the floor: centre, half sizes, turn. The game, the floor shading and the ice all use these lists.
const CRATES = [
  { x: -11.2, z: -8.6, a: 0.06, stack: 2, ice: true }, { x: -7.1, z: -9.0, a: -0.04, stack: 1, ice: true, fish: true },
  { x: 6.6, z: -8.9, a: 0.05, stack: 2 }, { x: 10.6, z: -8.5, a: -0.12, stack: 1, ice: true, fish: true },
  { x: -14.2, z: -2.4, a: 1.5, stack: 1, ice: true, fish: true }, { x: 14.3, z: -2.0, a: 1.62, stack: 2 }, { x: 14.3, z: 5.4, a: 1.5, stack: 1, ice: true, fish: true },
  { x: 6.2, z: -2.9, a: 0.32, stack: 2, ice: true }, { x: -6.9, z: 3.1, a: -0.42, stack: 1, ice: true, fish: true },
  { x: -10.4, z: 9.0, a: 0.05, stack: 1, ice: true }, { x: 2.6, z: 9.3, a: -0.05, stack: 1, ice: true }, { x: 10.6, z: 9.0, a: 0.1, stack: 1 },
  ...at(1, [{ x: 14.4, z: -7.4, a: 1.55, stack: 2, red: true }, { x: 3.0, z: 9.4, a: 0.06, stack: 1, ice: true, fish: true, red: true }]),
  ...at(2, [{ x: -14.3, z: -2.0, a: 1.55, stack: 2 }, { x: 14.3, z: -2.1, a: 1.6, stack: 1, ice: true }, { x: 5.2, z: 9.3, a: 0.05, stack: 1, ice: true }, { x: -9.4, z: 9.2, a: -0.06, stack: 2 }]),
  ...at(3, [{ x: -14.3, z: -2.2, a: 1.5, stack: 1, red: true }, { x: -9.6, z: -8.2, a: 0.2, stack: 1, red: true }, { x: 14.4, z: 2.6, a: 1.6, stack: 2, red: true }, { x: -3.4, z: 9.3, a: 0.04, stack: 1, red: true, ice: true }]),
];
const FOAMS = [
  { x: -5.6, z: -3.3, a: 0.5, ice: true, fish: true }, { x: 7.9, z: 3.3, a: -0.35, ice: true, fish: true },
  { x: -14.2, z: 2.6, a: 1.35, ice: true }, { x: -13.6, z: 7.2, a: 0.7 }, { x: 13.7, z: -5.5, a: 1.2, ice: true },
  { x: 0.9, z: -8.75, a: 0, ice: true, board: 0 }, { x: -5.4, z: 9.2, a: -0.12, ice: true }, { x: 6.8, z: 9.3, a: 0.16, ice: true }, { x: -1.6, z: 9.2, a: 0.1 }, { x: 14.3, z: 9.3, a: 0.9, ice: true },
  ...at(1, [{ x: 0.9, z: -8.75, a: 0, ice: true, board: 1 }, { x: -2.6, z: -8.9, a: 0.08, ice: true, fish: true }, { x: -1.8, z: 9.3, a: 0.1, ice: true, fish: true }, { x: 7.0, z: 9.3, a: -0.12 }]),
  ...at(2, [{ x: 0.9, z: -8.75, a: 0, ice: true, board: 2 }, { x: -1.4, z: 9.2, a: -0.08, ice: true, fish: true }, { x: 14.2, z: 5.6, a: 1.4, ice: true, fish: true }]),
  ...at(3, [{ x: 9.4, z: -7.3, a: 0, ice: true, board: 3 }, { x: 4.6, z: 9.2, a: 0.12 }]),
];
// Pallets of waxed cartons and steel drums stand in the hall.
const PALLETS = at(1, [{ x: -4.6, z: 1.7, a: 0.3 }, { x: 6.9, z: -0.5, a: -0.35 }, { x: -10.6, z: 9.4, a: 0.05 }, { x: 11.2, z: 9.4, a: -0.08 }]);
const DRUMS = [
  ...at(1, [
    { x: 1.3, z: -1.1 }, { x: 2.7, z: -0.85 }, { x: 1.9, z: 0.25, c: 1 }, { x: -14.6, z: -1.5, c: 1 }, { x: -14.3, z: -6.0 }, { x: -14.9, z: -7.3, c: 1 }, { x: 14.3, z: -1.75 }, { x: 14.9, z: 3.72, c: 1 },
    { x: 11.5, z: -8.7, c: 1 }, { x: -6.9, z: 8.8 }, { x: -5.4, z: 9.3, c: 1 }, { x: -14.4, z: 8.1 },
  ]),
  ...at(3, [{ x: 13.9, z: -5.0, c: 1 }, { x: 15.2, z: -4.3 }, { x: 14.1, z: 6.6 }, { x: 14.6, z: 8.0, c: 1 }, { x: -14.2, z: 5.6, c: 1 }, { x: -14.6, z: 7.0 }, { x: 8.6, z: 8.9 }, { x: 10.0, z: 9.2, c: 1 }, { x: -8.4, z: 8.9, c: 1 }]),
];
// Blocks of clear ice in the cold store. Something is frozen into each of them.
export const BLOCK = { w: 1.55, d: 1.35, h: 2.25 };
const BLOCKS = at(2, [
  { x: -5.4, z: -2.6, a: 0.25 }, { x: 5.6, z: 1.9, a: -0.35 }, { x: -4.2, z: 3.5, a: -0.2 }, { x: 4.6, z: -3.7, a: 0.4 }, { x: 9.4, z: -1.0, a: 0.1 },
  { x: -12.4, z: -9.0, a: 0.1 }, { x: -10.2, z: -9.3, a: -0.15 }, { x: -7.8, z: -8.9, a: 0.2 }, { x: -5.2, z: -9.2, a: -0.05 }, { x: -2.6, z: -9.0, a: 0.12 }, { x: 4.4, z: -9.0, a: 0.15 }, { x: 6.8, z: -9.3, a: -0.2 }, { x: 9.2, z: -8.9, a: 0.1 }, { x: 11.8, z: -9.2, a: -0.1 },
  { x: -14.4, z: 5.4, a: 1.4 }, { x: 14.4, z: -5.6, a: 1.7 }, { x: -5.6, z: 8.9, a: 0.1 }, { x: 9.4, z: 9.0, a: -0.15 }, { x: 11.9, z: 8.8, a: 0.2 },
]);
export const STUMPS = at(3, [{ x: -6.6, z: 0.4 }, { x: 6.6, z: 0.4 }]), STUMP = { r: 0.8, h: 0.95 };
const TANK = { x: HX - 8.5, z: -9.15, len: 7.2, r: 1.12, y: 2.05 }, CABINET = { x: HX + 8.5, z: -9.5, w: 2.7, h: 4.3, d: 1.5 }, BOOTS = [{ x: HX + 4.0, z: -8.85, a: 0.22 }, { x: HX + 5.45, z: -8.7, a: -0.12 }];
const GRATE = { w: 2.1, d: 1.5, t: 0.09 };
export const HOLE = { w: 2.14, d: 1.68 };   // the slot behind the grate lets it swing up
export const DRAINS = [{ x: -1.6, z: -5.2 }, { x: 2.7, z: 4.9 }, ...at(1, [{ x: -8.6, z: 1.1 }, { x: 9.8, z: 2.6 }]), ...at(2, [{ x: 0.4, z: 2.6 }])];
const ROPES = [{ x: -4.5, z: -6.6, r: 0.95 }, { x: -11.8, z: 5.2, r: 1.1 }, { x: 11.6, z: -2.5, r: 0.95 }, { x: HX - 11.8, z: -1.5, r: 0.85 }, { x: SUMP + 11.8, z: 1.4, r: 0.95 }];
// Heaps of ice the enemies burst out of.
const HEAPS = [
  { x: -11.3, z: -5.7, r: 1.35 }, { x: 11.0, z: -5.9, r: 1.4 }, { x: -11.6, z: 0.6, r: 1.15 }, { x: 10.9, z: 6.3, r: 1.3 },
  { x: -3.6, z: 6.6, r: 1.15 }, { x: 3.6, z: -6.7, r: 1.1 }, { x: 6.5, z: 6.5, r: 1.0 },
  ...at(1, [{ x: -10.6, z: -6.35, r: 1.12 }, { x: -3.9, z: -6.35, r: 1.12 }, { x: 5.0, z: -6.35, r: 1.12 }, { x: 11.2, z: -6.35, r: 1.12 }, { x: 11.6, z: -0.6, r: 1.05 }, { x: 4.5, z: 3.1, r: 1.0 }, { x: -1.3, z: -1.2, r: 0.95 }]),
  ...at(2, [{ x: -11.3, z: -5.7, r: 1.3 }, { x: 11.2, z: -5.6, r: 1.3 }, { x: -1.6, z: -6.3, r: 1.1 }, { x: 11.3, z: 5.8, r: 1.2 }, { x: -11.3, z: 5.9, r: 1.2 }, { x: 1.4, z: 6.3, r: 1.05 }, { x: -9.9, z: -2.1, r: 0.95 }]),
  ...at(3, [{ x: -11.2, z: -4.0, r: 1.3 }, { x: 11.0, z: -3.6, r: 1.3 }, { x: -11.2, z: 5.8, r: 1.25 }, { x: 11.2, z: 5.6, r: 1.25 }, { x: -5.2, z: 6.2, r: 1.05 }, { x: 5.4, z: 6.2, r: 1.05 }]),
];
export const heapsIn = (room) => HEAPS.filter((h) => roomOf(h.x) === room);
/** What each room's floor sheet covers. */
export const SHEETS = ROOMS.map((r) => (r.index ? { x: r.mid - 20, z: -11, w: 37, d: 22.5 } : { x: -17, z: -11, w: 34, d: 22.5 }));

/** A floor sheet, with real openings where the drains are. */
export function floorGeometry(room = 0) {
  const { x, w } = SHEETS[room], s = new THREE.Shape([[x, -14], [x + w, -14], [x + w, 11], [x, 11]].map(([a, b]) => new THREE.Vector2(a, b)));
  for (const d of DRAINS) {
    if (roomOf(d.x) !== room) continue;
    const w = HOLE.w / 2, h = HOLE.d / 2;
    s.holes.push(new THREE.Path([[-w, -h], [-w, h], [w, h], [w, -h]].map(([x, y]) => new THREE.Vector2(d.x + x, -d.z + y))));
  }
  if (room === LAST) s.holes.push(new THREE.Path([[-PIT.w / 2, -PIT.z1], [-PIT.w / 2, -PIT.z0], [PIT.w / 2, -PIT.z0], [PIT.w / 2, -PIT.z1]].map(([a, y]) => new THREE.Vector2(PIT.x + a, y))));
  return new THREE.ShapeGeometry(s).rotateX(-Math.PI / 2);
}

const BOARD_X = [0.35, HX + 0.35, COLD + 0.35, SUMP + 8.85], FLAT = new THREE.Quaternion();
const made = new Map(), once = (k, f) => { if (!made.has(k)) made.set(k, f()); return made.get(k); };
const LOW = 0.6;      // half height of an ice chunk of size 1

/** Ice: dark and clear when you look into it, bright along the edges and facets. */
function icy() {
  const m = new THREE.MeshPhysicalMaterial({ color: '#a9c6cf', roughness: 0.09, clearcoat: 1, clearcoatRoughness: 0.03, envMapIntensity: 2.4, flatShading: true });
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vIce;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvIce = position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vIce;').replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      { float n = clamp(dot(normal, normalize(vViewPosition)), 0., 1.), f = pow(1. - n, 2.5);
        float cloud = .5 + .5 * sin(vIce.x * 7. + 3. * sin(vIce.z * 5.) + vIce.y * 6.);
        diffuseColor.rgb = mix(diffuseColor.rgb * vec3(.7, .86, .92), vec3(.9, .96, .98), clamp(f * .9 + cloud * cloud * .5, 0., 1.));
        totalEmissiveRadiance += vec3(.13, .21, .24) * (.24 + f * .6); }`);
  };
  return m;
}

export class Market {
  constructor(scene) {
    this.group = group('market');
    scene.add(this.group);
    this.rooms = ROOMS.map((r, i) => { const g = group(['fish-market', 'packing-hall', 'cold-store', 'sump'][i]); this.group.add(g); return { ...r, group: g, lamps: [], loose: [], heaps: heapsIn(i) }; });
    this.solids = [];
    this.zone = 0;
    this.build();
    this.attend(0);
  }
  home(x) { return this.rooms[roomOf(x)].group; }
  get loose() { return this.rooms[this.zone].loose; }
  get lamps() { return this.rooms[this.zone].lamps; }
  get heaps() { return this.rooms[this.zone].heaps; }
  get grates() { return this.allGrates.filter((g) => roomOf(g.x) === this.zone); }

  /** Which room the mouse is in decides what is drawn and what moves. */
  attend(x) {
    const z = this.zone = roomOf(x), ahead = this.doors[z * 2];
    this.rooms.forEach((r, i) => { r.group.visible = i === z || (i === z + 1 && !!ahead && (ahead.open > 0 || ahead.want > 0)) || (i === z - 1 && x < r.mid + 27.5); });
  }
  /** Inside the room the mouse is in, at least `m` from its edges. */
  inside(x, z, m) { const r = this.rooms[this.zone]; return x > r.x0 + m && x < r.x1 - m && z > r.back + m && z < FRONT - m; }
  /** How fast the floor moves here. */
  carry(x, z) { if (x > ROOMS[1].x0 - 3.5 && x < ROOMS[1].x1 + 3.5) for (const b of BELTS) if (z > b.z0 && z < b.z1) return b.v; return 0; }

  addSolid(x, z, w, d, a, kind, h, more) {
    const b = { x, z, hw: w / 2, hd: d / 2, c: Math.cos(a), s: Math.sin(a), a, kind, h, far: Math.hypot(w, d) / 2 + 2.8, ...more };
    this.solids.push(b);
    return b;
  }
  addRound(x, z, r, kind, h) { return this.addSolid(x, z, r * 1.8, r * 1.8, 0, kind, h, { round: r }); }

  /** Signed distance to the nearest solid thing; negative inside. */
  gap(x, z, skipHeaps) {
    let best = 1e9;
    for (const b of this.solids) {
      if (b.off) continue;
      const dx = x - b.x, dz = z - b.z;
      if (b.round) { best = Math.min(best, Math.hypot(dx, dz) - b.round); continue; }
      const lx = dx * b.c - dz * b.s, lz = dx * b.s + dz * b.c, qx = Math.abs(lx) - b.hw, qz = Math.abs(lz) - b.hd;
      best = Math.min(best, Math.hypot(Math.max(qx, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qz), 0));
    }
    for (const r of ROPES) best = Math.min(best, Math.hypot(x - r.x, z - r.z) - r.r);
    if (!skipHeaps) for (const h of HEAPS) best = Math.min(best, Math.hypot(x - h.x, z - h.z) - h.r * 1.04);
    return best;
  }

  /** Pushes a round thing out of walls and boxes. Returns the push direction, or null. */
  collide(p, r, { low = true, hit, drains = true, brim = 1.04, ice = false } = {}) {
    let out = null;
    const push = (nx, nz, depth, kind) => { p.x += nx * depth; p.z += nz * depth; out = { x: nx, z: nz, kind }; if (hit) hit(out); };
    // Ice on a belt rides on under the rails, all the way through the walls.
    const lane = ice && this.carry(p.x, p.z) ? BELTS.find((b) => p.z > b.z0 && p.z < b.z1) : null, away = lane && (p.x < ROOMS[1].x0 || p.x > ROOMS[1].x1);
    if (away) { if (p.z < lane.z0 + r) push(0, 1, lane.z0 + r - p.z, 'belt'); if (p.z > lane.z1 - r) push(0, -1, p.z - lane.z1 + r, 'belt'); return out; }
    // Ice heaps and rope first, so that walls and boxes have the last word.
    const round = (o, or, kind) => {
      const dx = p.x - o.x, dz = p.z - o.z, l = Math.hypot(dx, dz) || 1e-4;
      if (l < or + r) push(dx / l, dz / l, or + r - l, kind);
    };
    if (low) { for (const o of ROPES) round(o, o.r, 'rope'); for (const h of HEAPS) round(h, h.r * brim, 'ice'); }
    if (!lane) {
      if (p.x < ROOMS[0].x0 + r) push(1, 0, ROOMS[0].x0 + r - p.x, 'crate');
      if (p.x > ROOMS[LAST].x1 - r) push(-1, 0, p.x - ROOMS[LAST].x1 + r, 'crate');
    }
    const back = ROOMS[roomOf(p.x)].back;
    if (p.z < back + r) push(0, 1, back + r - p.z, 'crate');
    if (p.z > FRONT - r) push(0, -1, p.z - FRONT + r, 'crate');
    for (const b of this.solids) {
      if (b.off || (b.low && !(low && drains)) || (lane && (b.block || b.rail))) continue;
      const dx = p.x - b.x, dz = p.z - b.z;
      if (Math.abs(dx) > b.far || Math.abs(dz) > b.far) continue;
      if (b.round) { round(b, b.round, b.kind); continue; }
      const lx = dx * b.c - dz * b.s, lz = dx * b.s + dz * b.c, qx = Math.abs(lx) - b.hw, qz = Math.abs(lz) - b.hd;
      if (qx > r || qz > r) continue;
      let nx, nz, depth;
      if (qx <= 0 && qz <= 0) {
        if (qx > qz) { nx = Math.sign(lx) || 1; nz = 0; depth = r - qx; } else { nx = 0; nz = Math.sign(lz) || 1; depth = r - qz; }
      } else {
        const ex = Math.max(qx, 0) * Math.sign(lx), ez = Math.max(qz, 0) * Math.sign(lz), l = Math.hypot(ex, ez);
        if (l >= r) continue;
        nx = ex / l; nz = ez / l; depth = r - l;
      }
      push(nx * b.c + nz * b.s, -nx * b.s + nz * b.c, depth, b.kind);
    }
    return out;
  }

  build() {
    this.crates();
    this.foam();
    this.ropes();
    this.walls();
    this.shutters();
    this.drains();
    this.cargo();
    this.machines();
    this.frozen();
    this.pit();
    this.ice();
    // The strips between the rooms are closed, apart from the doorway.
    for (const r of ROOMS.slice(0, LAST)) for (const [z, d] of [[DOOR.z0 - 10, 20], [DOOR.z1 + 10, 20]]) this.addSolid(r.x1 + (PITCH - 26) / 2, z, PITCH - 26, d, 0, 'crate', 7, { block: true });
    this.hangLamps();
    this.priceBoard();
  }

  crates() {
    const { w, h, d } = CRATE, parts = [], t = 0.1;
    const add = (x, y, z, a, b, c) => parts.push(roundBox(a, b, c, 0.028).translate(x, y, z));
    for (const sx of [1, -1]) for (const sz of [1, -1]) add(sx * (w / 2 - 0.13), h / 2, sz * (d / 2 - 0.13), 0.26, h, 0.26);
    const rows = [[0.12, 0.24], [h * 0.5, 0.16], [h - 0.13, 0.26]];
    for (const s of [1, -1]) {
      for (const [y, tall] of rows) { add(0, y, s * (d / 2 - t / 2 - 0.02), w - 0.4, tall, t); add(s * (w / 2 - t / 2 - 0.02), y, 0, t, tall, d - 0.4); }
      for (let i = 0; i < 11; i++) add(lerp(-w / 2 + 0.36, w / 2 - 0.36, i / 10), h / 2, s * (d / 2 - t / 2 - 0.03), 0.075, h - 0.3, t * 0.7);
      for (let i = 0; i < 7; i++) add(s * (w / 2 - t / 2 - 0.03), h / 2, lerp(-d / 2 + 0.36, d / 2 - 0.36, i / 6), t * 0.7, h - 0.3, 0.075);
    }
    add(0, 0.06, 0, w - 0.3, 0.1, d - 0.3);
    const g = mergeGeometries(parts);
    const paint = (list) => list.map((c) => skin({ white: c, rough: 0.4, grain: 0.07, grainScale: 9, rim: 0.12 }));
    const blues = paint(['#3b79ab', '#33709f', '#4683b3']), reds = paint(['#a13a2c', '#8f3227', '#ad4733']);
    CRATES.forEach((c, n) => {
      for (let i = 0; i < c.stack; i++) {
        const m = mesh(g, (c.red ? reds : blues)[(n + i) % 3], 'crate');
        const a = c.a + (i ? 0.05 : 0);
        m.position.set(c.x + (i ? 0.05 : 0), i * (h + 0.004), c.z);
        m.rotation.y = a;
        this.home(c.x).add(m);
      }
      c.h = h * c.stack;
      this.addSolid(c.x, c.z, w, d, c.a, 'crate', c.h);
    });
  }

  foam() {
    const { w, h, d, wall } = FOAM, white = '#f6f8f4', grey = '#c9d0cd';
    const crumble = (s) => (x, y, z) => (noise3(x * 6 + s, y * 6, z * 6) - 0.5) * 0.008 + Math.max(0, noise3(x * 1.9 + s, y * 1.9, z * 1.9 + 9) - 0.76) * 0.42;
    const paint = (c, x, y, z) => mix3(c, rgb(grey), clamp(smooth(0.35, 0, y) * 0.55 + (noise3(x * 2, y * 2, z * 2) - 0.45) * 0.35));
    const make = (s) => rest(sculpt({
      h: 0.075, k: 0.03, warp: crumble(s), paint,
      prims: [slab([0, h / 2, 0], [w / 2, h / 2, d / 2], 0.09, white), slab([0, h / 2 + wall, 0], [w / 2 - wall, h / 2, d / 2 - wall], 0.09, white, { cut: true, k: 0.04 })],
    }));
    const lid = rest(sculpt({ h: 0.075, k: 0.03, warp: crumble(77), paint, prims: [slab([0, 0.1, 0], [w / 2 + 0.03, 0.1, d / 2 + 0.03], 0.07, white)] }));
    const kinds = [make(3), make(41), make(18)], m = skin({ rough: 0.8, grain: 0.05, grainScale: 20, rim: 0.2 });
    m.emissive.set('#5b7078'); m.emissiveIntensity = 0.09;   // light soaks into foam
    FOAMS.forEach((f, i) => {
      const b = mesh(kinds[i % 3], m, 'foam-box');
      b.position.set(f.x, 0, f.z);
      b.rotation.y = f.a;
      this.home(f.x).add(b);
      this.addSolid(f.x, f.z, w, d, f.a, 'foam', h);
      if (!f.ice) {
        const l = mesh(lid, m, 'foam-lid');
        lid.computeBoundingBox(); kinds[i % 3].computeBoundingBox();
        l.position.set(f.x, kinds[i % 3].boundingBox.max.y + 0.01, f.z);
        l.rotation.y = f.a + 0.09;
        this.home(f.x).add(l);
      }
    });
  }

  ropes() {
    FOAMS.filter((f) => f.board >= 0).forEach((f) => this.addSolid(BOARD_X[f.board], f.z + FOAM.d / 2 + 0.22, 2.0, 0.44, 0, 'crate', 1.3));   // the price paddle's foot
    const straw = [rgb('#b98d55'), rgb('#8c6538'), rgb('#cfa86e')];
    const m = skin({ rough: 0.95, rim: 0.12, side: THREE.DoubleSide });
    for (const r of ROPES) {
      const pts = [], thick = 0.12, turns = 3;
      // Flat spiral, then a second layer resting on the first.
      for (let layer = 0; layer < 2; layer++) {
        const N = 110, wraps = layer ? 2 : turns, y = thick + layer * thick * 2.08;
        for (let i = 0; i <= N; i++) {
          const u = i / N, k = layer ? 1 - u : u, a = u * wraps * TAU + layer * 0.4, rad = lerp(r.r - thick, r.r - thick - turns * thick * 2.12, layer ? k * 0.7 + 0.3 : k);
          pts.push(new THREE.Vector3(Math.cos(a) * rad, y, Math.sin(a) * rad));
        }
      }
      const curve = new THREE.CatmullRomCurve3(pts), g = new THREE.TubeGeometry(curve, 720, thick, 9), c = new Float32Array(g.attributes.position.count * 3);
      const p = g.attributes.position, nr = g.attributes.normal, uv = g.attributes.uv;
      for (let i = 0; i < p.count; i++) {
        const strand = (uv.getX(i) * 190 + uv.getY(i) * 3) % 1, bump = Math.sin(strand * Math.PI);
        for (const [f, q] of [['X', 0], ['Y', 1], ['Z', 2]]) p[`set${f}`](i, p[`get${f}`](i) - nr[`get${f}`](i) * (1 - bump) * 0.028);
        c.set(mix3(straw[1], mix3(straw[0], straw[2], rand()), bump), i * 3);
      }
      g.setAttribute('color', new THREE.BufferAttribute(c, 3));
      g.computeVertexNormals();
      const o = mesh(g, m, 'rope');
      g.computeBoundingBox();
      o.position.set(r.x, -g.boundingBox.min.y, r.z);
      this.home(r.x).add(o);
    }
  }

  walls() {
    // One tiny tile picture, repeated: glazed squares with worn grout.
    const S = 256, N = 4, col = new Uint8Array(S * S * 4), bump = new Uint8Array(S * S * 4);
    const enc = (v) => Math.round(255 * Math.pow(clamp(v), 1 / 2.2));
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const u = (x / S) * N, v = (y / S) * N, i = Math.floor(u), j = Math.floor(v), fu = u - i, fv = v - j;
      const edge = Math.min(fu, 1 - fu, fv, 1 - fv), t = smooth(0.02, 0.06, edge), id = noise3(i * 7.3, j * 5.1, 2);
      const tile = mix3(rgb('#8ba596'), rgb('#b9c1ab'), id), g = noise3(x * 0.05, y * 0.05, 4);
      const c = mix3(rgb('#2c352f'), mix3(tile, rgb('#5a665a'), smooth(0.55, 0.9, g) * 0.6), t), o = (y * S + x) * 4;
      col.set([enc(c[0]), enc(c[1]), enc(c[2]), 255], o);
      const b = Math.round(255 * clamp(smooth(0.02, 0.09, edge) * 0.85 + g * 0.1));
      bump.set([b, b, b, 255], o);
    }
    const tex = (d, srgb) => {
      const t = new THREE.DataTexture(d, S, S);
      t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter;
      t.generateMipmaps = true; t.anisotropy = 4; if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true;
      return t;
    };
    const map = tex(col, true), bumpMap = tex(bump);
    const glazed = (color) => new THREE.MeshStandardMaterial({ map, bumpMap, bumpScale: 3, roughness: 0.28, metalness: 0, color });
    const skins = ['#ffffff', '#c4584a', '#6f93a8', '#4f6157'].map(glazed), cream = skins[0], steel = this.steel = new THREE.MeshStandardMaterial({ color: '#8b959b', metalness: 0.85, roughness: 0.38 });
    const scaled = (g, sx, sy) => { const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * sx, uv.getY(i) * sy); return g; };
    const put = (m, w, h, d, x, z, name, room = roomOf(x)) => {
      const g = scaled(new THREE.BoxGeometry(w, h, d), Math.max(w, d) / 4, h / 4), o = mesh(g, m, name, false);
      o.position.set(x, h / 2, z);
      this.rooms[room].group.add(o);
    };
    const H = 7, back = -10.6, side = 16.2, knee = 1.5, end = 13.6;
    // A side wall with the doorway in it. South of the door it is only knee high, so that nothing blocks the view.
    const gated = (m, x, room) => {
      put(m, 0.4, H, DOOR.z0 - back - 0.02, x, (DOOR.z0 + back) / 2, 'wall-door-north', room);
      put(m, 0.4, knee, end - DOOR.z1, x, (DOOR.z1 + end) / 2, 'wall-door-south', room);
      put(steel, 0.46, 0.08, end - DOOR.z1, x, (DOOR.z1 + end) / 2, 'wall-cap', room);
      this.rooms[room].group.children.at(-1).position.y = knee + 0.041;
    };
    put(cream, 0.4, H, 24, -side - 0.2, 1.6, 'wall-left');
    put(skins[LAST], 0.4, H, 24, ROOMS[LAST].mid + side + 0.2, 1.6, 'wall-right');
    ROOMS.forEach((r, i) => {
      put(skins[i], side * 2, H, 0.4, r.mid, back - 0.2, 'wall-back');
      if (i === LAST) return;
      gated(skins[i], r.mid + DOOR.a, i);
      gated(skins[i + 1], r.mid + DOOR.b, i + 1);
      const between = DOOR.b - DOOR.a - 0.41, mid = r.mid + (DOOR.a + DOOR.b) / 2;
      put(skins[i + 1], between, H, 0.4, mid, DOOR.z0 - 0.2, 'wall-way-north', i + 1);
      put(skins[i + 1], between, knee, 0.4, mid, DOOR.z1 + 0.2, 'wall-way-south', i + 1);
    });
    for (const [x, name] of [[-3.4, 'pillar-left'], [4.75, 'pillar-right']]) { put(cream, 1.3, H, 0.75, x, back + 0.375 + 0.002, name); this.addSolid(x, back + 0.377, 1.3, 0.75, 0, 'crate', H); }
  }

  /** Two roller shutters to a doorway: the first keeps you in until the room is cleared, the second closes behind you. */
  shutters() {
    const pitch = 0.165, wide = DOOR.z1 - DOOR.z0 - 0.16, count = Math.ceil(DOOR.h / pitch), mid = (DOOR.z0 + DOOR.z1) / 2;
    const zinc = skin({ white: '#93a4a8', rough: 0.36, metal: 0.8, grain: 0.05, grainScale: 14, rim: 0.2 }), dark = skin({ white: '#2c5b63', rough: 0.45, grain: 0.06, grainScale: 9, rim: 0.2 });
    const slat = new THREE.CapsuleGeometry(pitch * 0.44, wide - pitch * 0.9, 3, 10).rotateX(Math.PI / 2).scale(0.55, 1, 1);
    this.doors = ROOMS.slice(0, LAST).flatMap((r, i) => [[r.mid + DOOR.a, i, 0], [r.mid + DOOR.b, i + 1, 1]]).map(([x, room, start]) => {
      const g = group('shutter'), slats = new THREE.InstancedMesh(slat, zinc, count);
      slats.name = 'slats'; slats.castShadow = slats.receiveShadow = true; slats.frustumCulled = false;
      const box = mesh(roundBox(0.8, 0.8, DOOR.z1 - DOOR.z0 + 0.24, 0.08), dark, 'shutter-box'); box.position.set(x, DOOR.h + 0.42, mid + 0.13);
      const bar = mesh(roundBox(0.12, 0.16, wide, 0.03), dark, 'shutter-foot');
      g.add(slats, box, bar);
      for (const z of [DOOR.z0 + 0.035, DOOR.z1 - 0.035]) { const r = mesh(roundBox(0.3, DOOR.h, 0.07, 0.02), dark, 'shutter-rail'); r.position.set(x, DOOR.h / 2, z); g.add(r); }
      this.rooms[room].group.add(g);
      const solid = this.addSolid(x, mid, 0.44, DOOR.z1 - DOOR.z0, 0, 'drum', DOOR.h, { door: true });
      return { x, slats, bar, pitch, count, open: start, want: start, start, solid };
    });
    this.resetDoors(0);
  }
  /** Everything shut and ready for a start in this room. */
  resetDoors(room) { this.doors.forEach((d, i) => { d.open = d.want = i === room * 2 - 1 ? 0 : d.start; this.hangShutter(d); }); }
  hangShutter(d) {
    const o = this.o ?? (this.o = new THREE.Object3D()), lift = d.open * (DOOR.h - 0.2), mid = (DOOR.z0 + DOOR.z1) / 2; let n = 0;
    o.rotation.set(0, 0, 0); o.scale.setScalar(1);
    for (let i = 0; i < d.count; i++) { const y = 0.24 + i * d.pitch + lift; if (y > DOOR.h - 0.07) break; o.position.set(d.x, y, mid); o.updateMatrix(); d.slats.setMatrixAt(n++, o.matrix); }
    d.slats.count = n; d.slats.instanceMatrix.needsUpdate = true;
    d.bar.position.set(d.x, 0.082 + lift, mid);
    d.solid.off = d.open > 0.62;
  }

  /** Pallets of waxed cartons, and steel drums. */
  cargo() {
    const { w, h, d } = PALLET, wood = skin({ white: '#8a6a45', rough: 0.85, grain: 0.5, grainScale: 14, stretch: 5, rim: 0.1 }), parts = [], add = (x, y, z, a, b, c) => parts.push(roundBox(a, b, c, 0.015).translate(x, y, z));
    for (const x of [-1, 0, 1]) add(x * (w / 2 - 0.12), 0.11, 0, 0.22, 0.22, d);
    for (let i = 0; i < 6; i++) add(0, 0.255, lerp(-d / 2 + 0.16, d / 2 - 0.16, i / 5), w, 0.065, 0.3);
    const base = mergeGeometries(parts), carton = roundBox(1.34, 0.68, 0.98, 0.03), tape = new THREE.BoxGeometry(1.344, 0.684, 0.12);
    const card = ['#b98a52', '#a87a46', '#c4965e'].map((c) => skin({ white: c, rough: 0.7, grain: 0.2, grainScale: 20, coat: 0.25, rim: 0.12 })), strip = new THREE.MeshStandardMaterial({ color: '#c9402f', roughness: 0.4 });
    for (const p of PALLETS) {
      const g = group('pallet', mesh(base, wood, 'pallet-boards'));
      for (let y = 0; y < 2; y++) for (const sx of [1, -1]) for (const sz of [1, -1]) {
        const c = group('carton', mesh(carton, pick(card), 'card'), mesh(tape, strip, 'tape', false)), t = rand(-0.025, 0.025);
        c.position.set(sx * 0.705, 0.29 + 0.343 + y * 0.69, sz * 0.525); c.rotation.y = t; g.add(c);
      }
      g.position.set(p.x, 0, p.z); g.rotation.y = p.a;
      this.home(p.x).add(g);
      this.addSolid(p.x, p.z, w, d, p.a, 'crate', h);
    }
    const { r, h: H } = DRUM, side = [[0, 0.03], [r - 0.05, 0.03], [r - 0.05, 0], [r, 0], [r, 0.06], [r - 0.03, 0.09], [r - 0.03, H / 3 - 0.05], [r, H / 3], [r - 0.03, H / 3 + 0.05], [r - 0.03, (H * 2) / 3 - 0.05], [r, (H * 2) / 3], [r - 0.03, (H * 2) / 3 + 0.05], [r - 0.03, H - 0.09], [r, H - 0.06], [r, H], [r - 0.05, H], [r - 0.05, H - 0.05], [0, H - 0.05]];
    const shell = new THREE.LatheGeometry(side.map(([a, b]) => new THREE.Vector2(a, b)), 40), bung = new THREE.CylinderGeometry(0.075, 0.085, 0.05, 14), paints = ['#1f6f74', '#c26a1c'].map((c) => skin({ white: c, rough: 0.35, metal: 0.25, grain: 0.1, grainScale: 6, coat: 0.5, rim: 0.2 }));
    for (const q of DRUMS) {
      const cap = mesh(bung, this.steel, 'bung'); cap.position.set(0.33, H - 0.026, 0.1);
      const g = group('drum', mesh(shell, paints[q.c ? 1 : 0], 'drum-shell'), cap);
      g.position.set(q.x, 0, q.z); g.rotation.y = q.x * 7;
      this.home(q.x).add(g);
      this.addRound(q.x, q.z, r, 'drum', H);
    }
  }

  /** What stands along the back of the hall, and where the belts go through the walls. */
  machines() {
    const G = this.rooms[1].group, steel = this.steel, red = skin({ white: '#8e2c22', rough: 0.38, grain: 0.08, grainScale: 5, coat: 0.5, rim: 0.2 }), black = new THREE.MeshBasicMaterial({ color: '#010304' });
    const put = (geo, m, x, y, z, name, cast = true) => { const o = mesh(geo, m, name, cast); o.position.set(x, y, z); G.add(o); return o; };
    const bar = (a, b, r, m, name) => { const p = new THREE.Vector3(...a), q = new THREE.Vector3(...b), l = p.distanceTo(q), o = mesh(new THREE.CylinderGeometry(r, r, l, 14), m, name); o.position.copy(p).lerp(q, 0.5); o.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), q.sub(p).normalize()); G.add(o); return o; };

    // The brine tank, on two cradles
    const t = TANK, dome = [];
    for (let i = 0; i <= 10; i++) { const a = (i / 10) * Math.PI / 2; dome.push(new THREE.Vector2(Math.cos(a) * t.r, Math.sin(a) * 0.42)); }
    const half = t.len / 2, body = [new THREE.Vector2(0, -half - 0.42), ...dome.slice(0, 10).reverse().map((v) => new THREE.Vector2(v.x, -half - v.y))];
    for (const x of [-1, -0.5, 0, 0.5, 1]) { const y = x * (half - 0.12); body.push(new THREE.Vector2(t.r, y - 0.07), new THREE.Vector2(t.r + 0.045, y - 0.05), new THREE.Vector2(t.r + 0.045, y + 0.05), new THREE.Vector2(t.r, y + 0.07)); }
    body.push(...dome.slice(0, 10).map((v) => new THREE.Vector2(v.x, half + v.y)), new THREE.Vector2(0, half + 0.42));
    put(new THREE.LatheGeometry(body, 48).rotateZ(Math.PI / 2), red, t.x, t.y, t.z, 'tank');
    for (const s of [-1, 1]) put(sculpt({ h: 0.07, k: 0.05, prims: [slab([0, 0.55, 0], [0.22, 0.55, 1.0], 0.05, '#5c666b'), { ...limb([-1, t.y, 0], [1, t.y, 0], t.r + 0.06, t.r + 0.06, '#5c666b', { cut: true, k: 0.03 }) }] }), skin({ rough: 0.5, metal: 0.6, rim: 0.15 }), t.x + s * 2.3, 0, t.z, 'cradle');
    this.addSolid(t.x, t.z, t.len + 0.9, 2.3, 0, 'drum', 3.2);
    const face = new THREE.MeshStandardMaterial({ color: '#f2e7c9', emissive: '#ffcf87', emissiveIntensity: 0.55, roughness: 0.4 }), hand = new THREE.MeshBasicMaterial({ color: '#40100b' });
    this.needles = [[-1.9, 0.3], [0.2, -0.6], [1.9, 0.9]].map(([dx, a]) => {
      const z = t.z + t.r + 0.2, y = t.y + 0.15, dial = put(new THREE.CylinderGeometry(0.33, 0.33, 0.1, 28).rotateX(Math.PI / 2), steel, t.x + dx, y, z, 'gauge');
      bar([t.x + dx, y, t.z + t.r - 0.1], [t.x + dx, y, z - 0.05], 0.07, steel, 'gauge-stem');
      const f = mesh(new THREE.CircleGeometry(0.28, 28), face, 'dial', false); f.position.z = 0.052; dial.add(f);
      const n = mesh(new THREE.BoxGeometry(0.03, 0.22, 0.01).translate(0, 0.08, 0), hand, 'needle', false); n.position.z = 0.062; n.rotation.z = a; dial.add(n);
      return { n, a, t: rand(9) };
    });
    // Pipes from the tank along the wall to the cabinet
    const run = (pts, r) => put(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)), false, 'catmullrom', 0.08), 90, r, 12), steel, 0, 0, 0, 'pipe');
    const px = t.x + 1.2, c = CABINET;
    run([[px, t.y + t.r - 0.1, t.z], [px, 4.0, t.z], [px, 4.3, t.z - 0.3], [px, 4.35, -10.3], [px + 0.4, 4.35, -10.38], [c.x - 1.0, 4.35, -10.38], [c.x - 0.7, 4.35, -10.3], [c.x - 0.6, 4.35, c.z], [c.x - 0.6, c.h - 0.1, c.z]], 0.13);
    run([[px + 1.4, t.y + t.r - 0.1, t.z], [px + 1.4, 3.6, t.z], [px + 1.4, 3.82, t.z - 0.3], [px + 1.4, 3.85, -10.3], [px + 1.8, 3.85, -10.4], [c.x - 1.75, 3.85, -10.4], [c.x - 1.62, 3.85, -10.2], [c.x - 1.6, 3.85, c.z], [c.x - 1.25, 3.85, c.z]], 0.09);
    // The cabinet that runs the belts
    const cab = put(roundBox(c.w, c.h, c.d, 0.09), skin({ white: '#2f5a58', rough: 0.4, grain: 0.06, grainScale: 6, coat: 0.4, rim: 0.2 }), c.x, c.h / 2, c.z, 'cabinet');
    this.addSolid(c.x, c.z, c.w, c.d, 0, 'drum', c.h);
    for (let i = 0; i < 6; i++) { const v = mesh(roundBox(1.7, 0.07, 0.08, 0.02), steel, 'vent'); v.position.set(-0.2, -1.4 + i * 0.17, c.d / 2 + 0.03); cab.add(v); }
    this.pips = [['#ff3b2f', 0], ['#ffb02e', 1], ['#5dff9b', 2], ['#ffb02e', 3], ['#5dff9b', 4]].map(([hex, i]) => {
      const m = new THREE.MeshBasicMaterial({ color: new THREE.Color(hex) }), p = mesh(new THREE.SphereGeometry(0.075, 14, 10), m, 'pip', false); p.position.set(-0.7 + i * 0.3, 0.75, c.d / 2 + 0.02); cab.add(p);
      return { m, base: new THREE.Color(hex), t: rand(6) };
    });
    const plate = mesh(roundBox(1.7, 0.46, 0.05, 0.02), steel, 'panel'); plate.position.set(-0.1, 0.75, c.d / 2 + 0.0); cab.add(plate);
    // Rubber boots somebody left behind
    const rubber = skin({ rough: 0.32, coat: 0.7, rim: 0.25, grain: 0.03, grainScale: 6 }), Y = '#d99a12', sole = '#4a2f18';
    const boot = once('boot', () => rest(sculpt({
      h: 0.07, k: 0.12,
      prims: [limb([0, 0.55, -0.25], [0, 2.35, -0.3], 0.42, 0.5, Y), blob([0, 0.42, 0.25], [0.42, 0.36, 0.78], Y), slab([0, 0.12, 0.17], [0.42, 0.12, 0.86], 0.1, sole, { k: 0.03 }), limb([0, 2.3, -0.3], [0, 2.42, -0.3], 0.54, 0.54, Y, { k: 0.04 }),
        limb([0, 1.0, -0.28], [0, 2.95, -0.3], 0.36, 0.44, '#1b1208', { cut: true, k: 0.04, paintCut: true }), slab([0, 2.85, -0.3], [0.7, 0.36, 0.7], 0.02, Y, { cut: true, k: 0.03 })],
    })));
    for (const b of BOOTS) { const o = put(boot, rubber, b.x, 0, b.z, 'boot'); o.rotation.y = b.a; this.addSolid(b.x, b.z + 0.15, 1.05, 2.0, b.a, 'foam', 2.5); }

    // Belt ends: a steel hood on each wall, and a rail that keeps riders in the room
    for (const b of BELTS) for (const s of [-1, 1]) {
      const wall = HX + s * 16.2, z = (b.z0 + b.z1) / 2, wide = b.z1 - b.z0 + 0.3, out = 0.7, x = wall - s * out / 2;
      put(roundBox(out, 0.1, wide + 0.2, 0.03), red, x, 1.15, z, 'hood-top');
      for (const e of [-1, 1]) put(roundBox(out, 1.098, 0.1, 0.03), red, x, 0.55, z + e * (wide / 2 + 0.05), 'hood-side');
      put(new THREE.PlaneGeometry(wide, 1.09).rotateY(-s * Math.PI / 2), black, wall - s * 0.02, 0.55, z, 'hatch', false);
      const rx = HX + s * 13.16, post = b.z1 - b.z0 + 0.36;
      for (const e of [-1, 1]) put(new THREE.CylinderGeometry(0.075, 0.09, 1.12, 14), red, rx, 0.56, z + e * post / 2, 'rail-post');
      for (const y of [0.62, 0.98]) bar([rx, y, z - post / 2], [rx, y, z + post / 2], 0.055, steel, 'rail');
      this.addSolid(rx, z, 0.2, post + 0.18, 0, 'drum', 1.1, { rail: true });
    }
  }

  /** Clear ice with a dark shape in it. The eyes in there are awake, and they follow the mouse. */
  frozen() {
    const { w, h, d } = BLOCK, geo = roundBox(w, h, d, 0.11, 4).translate(0, h / 2, 0);
    this.stare = { value: new THREE.Vector3() }; this.awake = { value: 0 };
    const m = new THREE.MeshPhysicalMaterial({ color: '#8fc0d4', roughness: 0.07, clearcoat: 1, clearcoatRoughness: 0.03, envMapIntensity: 2.2 });
    m.onBeforeCompile = (s) => {
      s.uniforms.uStare = this.stare; s.uniforms.uAwake = this.awake;
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vIn, vRay, vLook; varying float vId; uniform vec3 uStare;')
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          { mat4 im = modelMatrix * instanceMatrix; vec3 o = im[3].xyz; mat3 r = transpose(mat3(im)); vIn = position; vRay = r * (cameraPosition - (im * vec4(position, 1.)).xyz); vLook = r * (uStare - o); vId = fract(o.x * .37 + o.z * .71); }`);
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
        varying vec3 vIn, vRay, vLook; varying float vId; uniform float uAwake;
        float nearTo(vec3 p, vec3 v, vec3 c){ vec3 q = c - p; return length(q - v * max(dot(q, v), 0.)); }
        float wob(vec2 p){ return .5 + .25 * (sin(p.x * 5.1 + 1.9 * sin(p.y * 3.3)) + sin(p.y * 6.7 + 1.6 * sin(p.x * 4.1))); }
        /** A crack is a sheet inside the block: where the eye's ray meets it, its broken edge catches the light. */
        float sheet(vec3 p, vec3 v, vec3 n, float d){ float k = dot(v, n), t = (d - dot(p, n)) / (abs(k) < .02 ? .02 : k); vec3 q = p + v * t; vec3 h = vec3(${(w / 2).toFixed(3)}, ${(h / 2).toFixed(3)}, ${(d / 2).toFixed(3)}), e = h - abs(q - vec3(0., h.y, 0.));
          if (t < 0. || min(e.x, min(e.y, e.z)) < 0.) return 0.; float f = wob(q.xy * 1.3 + q.zx + d * 9.); return smoothstep(.56, .6, f) * (.16 + .84 * smoothstep(.68, .58, f)); }`)
        .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        { vec3 v = normalize(-normalize(vRay) * vec3(1., 1.15, 1.)), aim = normalize(vec3(vLook.x, 0., vLook.z) + 1e-4), look = aim * .1;
          float lean = (vId - .5) * .25, body = min(nearTo(vIn, v, vec3(lean * .4, .62, 0.)) / .46, min(nearTo(vIn, v, vec3(lean, 1.12, 0.)) / .4, nearTo(vIn, v, vec3(lean * 1.4, 1.56, .02)) / .34));
          vec3 side = normalize(cross(vec3(0., 1., 0.), look));
          // Its hands are flat against whichever side of the ice is nearest to the mouse.
          float reach = min(${(w / 2 - 0.09).toFixed(3)} / max(abs(aim.x), .001), ${(d / 2 - 0.09).toFixed(3)} / max(abs(aim.z), .001)), hands = 9.;
          for (int i = 0; i < 2; i++) { float s = i == 0 ? 1. : -1.; vec3 palm = aim * min(reach, .78) + side * s * .3 + vec3(0., 1.2 + s * (vId - .5) * .3, 0.); hands = min(hands, nearTo(vIn, v, palm) / .1);
            for (int j = 0; j < 4; j++) { float a = (float(j) - 1.5) * .42; vec3 f = side * sin(a) + vec3(0., cos(a), 0.); hands = min(hands, min(nearTo(vIn, v, palm + f * .13) / .042, nearTo(vIn, v, palm + f * .2) / .036)); }
            for (int j = 0; j < 6; j++) hands = min(hands, nearTo(vIn, v, mix(vec3(lean, 1.2, 0.) + side * s * .3, palm, .3 + float(j) * .13)) / .085); }
          float dark = max(smoothstep(1.12, .8, body), smoothstep(1.25, .85, hands)), halo = smoothstep(1.9, 1., body), cloud = wob(vIn.xz * .7 + vIn.y * .5 + vId * 9.);
          float rim = pow(1. - clamp(dot(normal, normalize(vViewPosition)), 0., 1.), 2.), crack = 0.;
          crack += sheet(vIn, v, normalize(vec3(.8, .35, vId - .3)), vId * .5 + .1); crack += sheet(vIn, v, normalize(vec3(vId - .7, .5, .75)), .75 - vId * .4); crack += sheet(vIn, v, normalize(vec3(-.5, .8, .3 - vId)), 1.35 + vId * .3);
          crack *= 1. - dark * .75;
          float frost = smoothstep(${(h - 0.2).toFixed(2)}, ${h.toFixed(2)}, vIn.y) * (.25 + .75 * smoothstep(.45, .7, wob(vIn.xz * 2.1 + vId * 5.))) * smoothstep(.12, .6, max(abs(vIn.x) / ${(w / 2).toFixed(3)}, abs(vIn.z) / ${(d / 2).toFixed(3)}));
          diffuseColor.rgb = mix(diffuseColor.rgb * mix(.16, .42, cloud), vec3(.004, .008, .016), dark * .96);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.82, .92, .97), clamp(frost * .8 + rim * .35 + crack * .5, 0., 1.));
          vec3 at = vec3(lean * 1.4, 1.56, .02) + look * 2.4; side *= .11;
          float e = min(nearTo(vIn, v, at + side), nearTo(vIn, v, at - side)), lit = uAwake * step(.12, fract(uAwake * 3.7 + vId * 5.));
          totalEmissiveRadiance += vec3(.05, .19, .25) * (.35 + .45 * cloud + .5 * vIn.y / ${h.toFixed(2)}) * (1. - dark * .97) * (1. - halo * .35) + vec3(.16, .34, .4) * (crack * .5 + rim * .3) + vec3(1.5, 2.3, .5) * (smoothstep(.055, .025, e) + .09 * exp(-e * 11.)) * lit; }`);
    };
    const im = new THREE.InstancedMesh(geo, m, BLOCKS.length), o = new THREE.Object3D();
    im.name = 'ice-block'; im.castShadow = im.receiveShadow = true; im.frustumCulled = false;
    BLOCKS.forEach((b, i) => { o.position.set(b.x, 0, b.z); o.rotation.y = b.a; o.updateMatrix(); im.setMatrixAt(i, o.matrix); this.addSolid(b.x, b.z, w, d, b.a, 'ice', h); });
    this.rooms[2].group.add(im);
  }

  /** The last room: a flooded pit behind a kerb, two broken pillars, and pipes that empty into it. */
  pit() {
    const G = this.rooms[LAST].group, put = (geo, m, x, y, z, name, cast = true) => { const o = mesh(geo, m, name, cast); o.position.set(x, y, z); G.add(o); return o; };
    const stone = skin({ rough: 0.7, grain: 0.5, grainScale: 5, rim: 0.12, coat: 0.25 }), P = PIT, midZ = (P.z0 + P.z1) / 2, deep = P.z1 - P.z0;
    const rock = (w, h, d, seed) => { const g = sculpt({ h: 0.11, k: 0.05, warp: (x, y, z) => (noise3(x * 2 + seed, y * 2, z * 2) - 0.5) * 0.09, prims: [slab([0, h / 2, 0], [w / 2, h / 2, d / 2], 0.08, '#59605a')], paint: (c, x, y, z, nx, ny) => mix3(mix3(c, rgb('#23302a'), smooth(0.4, -0.2, ny) * 0.6), rgb('#3f5a35'), smooth(0.55, 0.7, noise3(x * 1.6 + seed, y * 2, z * 1.6)) * 0.7) }); return rest(g); };
    // A kerb of heavy blocks along the front and down both sides
    for (let i = 0; i < 6; i++) put(rock(P.w / 6 - 0.03, 0.42, 0.5, i * 7), stone, P.x - P.w / 2 + (i + 0.5) * (P.w / 6), 0, P.z1 + 0.3, 'kerb');
    for (const s of [-1, 1]) for (let i = 0; i < 2; i++) put(rock(0.5, 0.42, deep / 2 - 0.03, 50 + i * 7 + s), stone, P.x + s * (P.w / 2 + 0.3), 0, P.z0 + (i + 0.5) * (deep / 2), 'kerb');
    const shaft = put(new THREE.BoxGeometry(P.w, 5, deep), new THREE.MeshStandardMaterial({ color: '#0d1512', roughness: 0.6, side: THREE.BackSide }), P.x, -2.5 - 0.004, midZ, 'pit-shaft', false); shaft.receiveShadow = false;
    this.tide = { value: 0 };
    const water = new THREE.MeshPhysicalMaterial({ color: '#0a1a14', roughness: 0.06, clearcoat: 1, envMapIntensity: 1.8 });
    water.onBeforeCompile = (s) => {
      s.uniforms.uTide = this.tide;
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vWet;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvWet = position.xz;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vWet; uniform float uTide;')
        .replace('#include <normal_fragment_maps>', `{ vec2 w = vec2(0.); float a = .16; vec2 q = vWet * 1.3; for (int i = 0; i < 4; i++) { float n = float(i); vec2 d = vec2(cos(n * 2.3), sin(n * 2.3)); w += d * a * cos(dot(q, d) * (1.4 + n) + uTide * (1.1 + n * .4)); a *= .7; } normal = normalize((viewMatrix * vec4(w.x, 1., w.y, 0.)).xyz); }`);
    };
    put(new THREE.PlaneGeometry(P.w - 0.02, deep - 0.02).rotateX(-Math.PI / 2), water, P.x, -0.55, midZ, 'pit-water', false);
    for (const q of STUMPS) {
      put(rest(sculpt({ h: 0.075, k: 0.04, warp: (x, y, z) => (noise3(x * 3 + q.x, y * 3, z * 3) - 0.5) * 0.1, prims: [limb([0, -0.4, 0], [0, STUMP.h - 0.28, 0], STUMP.r - 0.06, STUMP.r - 0.1, '#6a6f66'), slab([0, 0.1, 0], [STUMP.r - 0.02, 0.1, STUMP.r - 0.02], 0.06, '#59605a'), slab([0.3, STUMP.h + 0.35, 0.1], [1.2, 0.42, 1.2], 0.02, '#8b8f80', { cut: true, k: 0.03, rot: [0.12, 0.3, 0.2], paintCut: true }), slab([0, -0.5, 0], [2, 0.5, 2], 0.01, '#59605a', { cut: true, k: 0.01 })], paint: (c, x, y, z) => mix3(c, rgb('#3f5a35'), smooth(0.52, 0.68, noise3(x * 2, y * 3, z * 2 + 4)) * 0.6) })), stone, q.x, 0, q.z, 'stump');
      this.addRound(q.x, q.z, STUMP.r, 'crate', STUMP.h);
    }
    // Two big outfall pipes high on the back wall
    const iron = skin({ white: '#5a4334', rough: 0.55, metal: 0.5, grain: 0.4, grainScale: 7, rim: 0.15 }), ring = [[0.72, 0], [0.95, 0], [1.0, 0.1], [1.0, 0.3], [0.88, 0.36], [0.88, 1.1], [0.72, 1.1], [0.72, 0]].map(([a, b]) => new THREE.Vector2(a, b));
    for (const s of [-1, 1]) {
      const x = P.x + s * 7.6;
      put(new THREE.LatheGeometry(ring, 36).rotateX(-Math.PI / 2), iron, x, 3.3, -9.45, 'outfall');
      put(new THREE.CircleGeometry(0.72, 28), new THREE.MeshBasicMaterial({ color: '#010304' }), x, 3.3, -10.5, 'outfall-dark', false);
    }
  }

  /** The day's last fish: mackerel and the odd red one, flat on their sides on the ice. */
  layFish(list) {
    const shape = (back, flank, belly, mark, seed) => sculpt({
      h: 0.034, k: 0.07,
      prims: [blob([0.1, 0, 0], [0.8, 0.165, 0.205], flank), blob([0.62, 0, 0.01], [0.38, 0.12, 0.16], flank), limb([-0.55, 0, 0], [-0.8, 0, 0], 0.09, 0.05, flank),
        ...[1, -1].flatMap((s) => [limb([-0.8, 0, 0], [-1.0, 0, 0.17 * s], 0.04, 0.026, back, { k: 0.04 }), limb([-0.8, 0, 0], [-0.96, 0, 0.1 * s], 0.036, 0.026, back, { k: 0.04 })]),
        blob([-0.05, 0, -0.2], [0.2, 0.024, 0.05], back, { k: 0.04 }), blob([-0.32, 0, 0.17], [0.12, 0.024, 0.05], back, { k: 0.04 }), blob([0.36, 0.13, 0.08], [0.14, 0.03, 0.06], back, { k: 0.03, rot: [0, 0.4, -0.12] })],
      paint(c, x, y, z) {
        c = mix3(rgb(back), rgb(flank), smooth(-0.1, 0.02, z)); c = mix3(c, rgb(belly), smooth(0.02, 0.14, z));
        if (mark) c = mix3(c, rgb('#0c1f2c'), smooth(0.35, 0.8, Math.sin(x * 26 + Math.sin(z * 24 + seed) * 1.4)) * smooth(0.02, -0.05, z) * smooth(0.62, 0.5, x) * 0.9);
        c = mix3(c, rgb('#2b2320'), smooth(0.022, 0.0, Math.abs(Math.hypot(x - 0.42, z * 1.1) - 0.2)) * (x > 0.42 ? 0 : 0.5));
        const e = Math.hypot(x - 0.76, z + 0.025);
        if (y > 0 && e < 0.052) return e < 0.03 ? rgb('#06070a') : rgb('#e8d9a0');
        return c;
      },
    });
    const kinds = [shape('#1d5566', '#a9bcc0', '#eef0ea', true, 2), shape('#a82a1c', '#dd6a4a', '#f3cdb4', false, 5)];
    const m = skin({ rough: 0.2, metal: 0.25, coat: 1, grain: 0.12, grainScale: 34, rim: 0.35, env: 1.5 }), o = new THREE.Object3D();
    for (const { index: room } of ROOMS) for (const kind of [0, 1]) {
      const mine = list.filter((f) => f.room === room && f.kind === kind), im = new THREE.InstancedMesh(kinds[kind], m, mine.length);
      if (!mine.length) continue;
      im.name = kind ? 'red-fish' : 'mackerel'; im.castShadow = im.receiveShadow = true; im.frustumCulled = false;
      mine.forEach((f, i) => { o.position.set(f.x, f.y, f.z); o.rotation.set(0, f.a, 0); o.updateMatrix(); im.setMatrixAt(i, o.matrix); });
      this.rooms[room].group.add(im);
    }
  }

  drains() {
    const iron = new THREE.MeshStandardMaterial({ color: '#3a3431', metalness: 0.75, roughness: 0.5 });
    const { w: W, d: D, t } = GRATE, parts = [];
    for (const s of [1, -1]) { parts.push(roundBox(W, t, 0.16, 0.02).translate(0, t / 2, s * (D / 2 - 0.08))); parts.push(roundBox(0.16, t, D, 0.02).translate(s * (W / 2 - 0.08), t / 2, 0)); }
    parts.push(roundBox(W, t, 0.1, 0.02).translate(0, t / 2, 0));
    for (let i = 0; i < 9; i++) parts.push(roundBox(0.09, t * 0.9, D - 0.2, 0.02).translate(lerp(-W / 2 + 0.29, W / 2 - 0.29, i / 8), t / 2, 0));
    const g = mergeGeometries(parts), pit = new THREE.MeshBasicMaterial({ color: '#010304', side: THREE.BackSide });
    this.allGrates = DRAINS.map((d) => {
      // A real shaft under a real hole in the floor (see view.js), so eels have somewhere to come from.
      const hole = mesh(new THREE.BoxGeometry(HOLE.w, 3, HOLE.d), pit, 'drain-shaft', false);
      hole.position.set(d.x, -1.5 - 0.004, d.z);
      const lid = this.addSolid(d.x, d.z, HOLE.w, HOLE.d, 0, 'drain', 0.1, { low: true, off: true });
      hole.receiveShadow = false;
      const o = mesh(g, iron, 'grate');
      this.home(d.x).add(hole, o);
      return { ...d, mesh: o, rattle: 0, taken: false, fly: null, lid, home: new THREE.Vector3(d.x, -t - 0.002, d.z - HOLE.d / 2 + D / 2 + 0.02) };
    });
  }
  /** The grate somersaults back into its frame. */
  returnGrate(g) { g.fly = { t: 0, from: g.mesh.position.clone(), turn: g.mesh.quaternion.clone() }; }
  resetGrates() { for (const g of this.allGrates) Object.assign(g, { rattle: 0, taken: false, fly: null, busy: false }); }
  moveGrates(dt) {
    for (const g of this.allGrates) {
      const m = g.mesh;
      if (g.fly) {
        const f = g.fly, u = Math.min(1, (f.t += dt / 0.85)), e = u * u * (3 - 2 * u);
        m.position.lerpVectors(f.from, g.home, e); m.position.y += Math.sin(u * Math.PI) * 2.6;
        m.quaternion.copy(f.turn).slerp(FLAT, clamp(e * 1.15)); m.rotateX((1 - e) * TAU);
        if (u >= 1) { g.fly = null; g.taken = false; g.busy = false; this.onClang?.(g); }
      } else if (!g.taken) {
        m.position.copy(g.home); m.quaternion.identity();
        if (g.rattle) { const k = Math.abs(Math.sin(performance.now() * 0.021)) * 0.1; m.rotation.x = -k; m.position.y += Math.sin(k) * GRATE.d / 2; m.position.z += (Math.cos(k) - 1) * GRATE.d / 2; }
      }
      g.lid.off = !g.taken && !g.rattle;
    }
  }

  /** Where the surface of an ice heap is, for things that sit in it. */
  static ground(x, z) { let y = 0; for (const h of HEAPS) if (Math.abs(x - h.x) < h.r && Math.abs(z - h.z) < h.r) y = Math.max(y, Market.heapHeight(h, x, z)); return y; }
  static heapHeight(h, x, z) {
    const u = Math.hypot(x - h.x, z - h.z) / h.r;
    return u >= 1 ? 0 : h.r * 0.55 * Math.pow(1 - u * u, 1.4);
  }

  ice() {
    const chunk = new THREE.IcosahedronGeometry(1, 1), p = chunk.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = 0.78 + 0.3 * noise3(x * 1.7 + 5, y * 1.7, z * 1.7);
      p.setXYZ(i, clamp(x * k, -0.72, 0.72), clamp(y * k, -0.62, 0.62), clamp(z * k, -0.72, 0.72));
    }
    chunk.computeVertexNormals();
    this.chunk = chunk;
    this.iceSkin = icy();
    const spots = [];
    const scatter = (n, x, y, z, s) => { for (let i = 0; i < n; i++) spots.push([x(i), y, z(i), s()]); };
    // Heaps on the floor
    for (const h of HEAPS) {
      const count = Math.round(150 * h.r * h.r);
      for (let i = 0; i < count; i++) {
        const u = Math.sqrt((i + 0.5) / count) * 1.02, a = i * 2.39996 + rand(0.4), x = h.x + Math.cos(a) * u * h.r, z = h.z + Math.sin(a) * u * h.r, s = rand(0.075, 0.17);
        if (this.gap(x, z, true) < s * 1.1) continue;
        spots.push([x, Math.max(Market.heapHeight(h, x, z), s * 0.75), z, s]);
      }
      const N = 20, dome = new THREE.CircleGeometry(1, 40, 0, TAU);
      const g = new THREE.RingGeometry(0.001, 1, 36, N), q = g.attributes.position;
      dome.dispose();
      for (let i = 0; i < q.count; i++) {
        const x = q.getX(i) * h.r * 0.97, z = -q.getY(i) * h.r * 0.97;
        q.setXYZ(i, x, Math.max(0.004, Market.heapHeight(h, h.x + x, h.z + z) - 0.05), z);
      }
      g.computeVertexNormals();
      const m = mesh(g, this.iceSkin, 'ice-heap');
      m.position.set(h.x, 0, h.z);
      this.home(h.x).add(m);
    }
    // Ice in boxes and crates, with the day's last fish lying in it
    const catchOf = [], R = { long: 1.04, wide: 0.25, thick: 0.17 };
    const fill = (c, w, d, y) => {
      const co = Math.cos(c.a), si = Math.sin(c.a), bed = mesh(new THREE.PlaneGeometry(w - 0.02, d - 0.02).rotateX(-Math.PI / 2), this.iceSkin, 'ice-bed', false);
      bed.position.set(c.x, y - 0.1, c.z); bed.rotation.y = c.a;
      this.home(c.x).add(bed);
      const lie = c.fish ? [-0.46, 0, 0.46].map((lz, i) => ({ lx: rand(-0.06, 0.06), lz, y: y + 0.15, flip: i % 2, kind: (i + Math.abs(Math.round(c.x))) % 3 ? 0 : 1 })) : [];
      for (const f of lie) catchOf.push({ x: c.x + f.lx * co + f.lz * si, y: f.y, z: c.z - f.lx * si + f.lz * co, a: c.a + (f.flip ? Math.PI : 0), kind: f.kind, room: roomOf(c.x) });
      const nx = Math.round(w / 0.2), nz = Math.round(d / 0.2);
      for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
        const s = rand(0.08, 0.16), lx = clamp(((i + rand(0.1, 0.9)) / nx - 0.5) * w, -w / 2 + s, w / 2 - s), lz = clamp(((j + rand(0.1, 0.9)) / nz - 0.5) * d, -d / 2 + s, d / 2 - s);
        let top = y - 0.06 + (noise3(lx * 1.6 + c.x, 0, lz * 1.6) - 0.4) * 0.22;
        // Under a fish the ice is pressed down to where the fish lies.
        for (const f of lie) { const u = Math.hypot((lx - f.lx) / (R.long + s + 0.1), (lz - f.lz) / (R.wide + s)); if (u < 1) top = Math.min(top, f.y - R.thick - s * 0.75); }
        spots.push([c.x + lx * co + lz * si, top, c.z - lx * si + lz * co, s]);
      }
    };
    for (const f of FOAMS) if (f.ice) fill(f, FOAM.w - FOAM.wall * 2 - 0.12, FOAM.d - FOAM.wall * 2 - 0.12, FOAM.h * 0.74);
    for (const c of CRATES) if (c.ice) fill(c, CRATE.w - 0.62, CRATE.d - 0.62, c.h - 0.36);
    this.layFish(catchOf);
    // Drifts along the edges
    const taken = [];
    for (const Q of ROOMS) for (let i = 0; i < 1500; i++) {
      const s = Math.pow(rand(), 2) * 0.1 + 0.045, along = rand(-14.5, 14.5), r = rand();
      const l = r < 0.4 ? along : r < 0.7 ? -rand(12.6, 15.4) : rand(12.6, 15.4), x = Q.mid + l, z = r < 0.2 ? rand(-10.2, -7.7) : r < 0.4 ? rand(7.6, 10.6) : rand(-10, 9.6);
      if (this.gap(x, z) < s * 1.05 || noise3(x * 0.5, 3, z * 0.5) < 0.46) continue;
      if (Math.abs(l) < 13 + s && z > Q.back - s && z < FRONT + s) continue;      // the arena itself only holds loose ice
      if (Math.abs(l) > 12 && z > DOOR.z0 - 0.3 && z < DOOR.z1 + 0.3) continue;
      if (Q.index === LAST && z < PIT.z1 + 0.7 && Math.abs(l) < PIT.w / 2 + 0.5) continue;
      if (Q.index === 1 && BELTS.some((b) => z > b.z0 - 0.3 && z < b.z1 + 0.3)) continue;
      if (taken.some((t) => Math.hypot(t[0] - x, t[1] - z) < t[2] + s)) continue;
      taken.push([x, z, s]);
      spots.push([x, s * 0.63, z, s]);
    }
    const o = this.o ?? (this.o = new THREE.Object3D());
    this.rooms.forEach((room, k) => {
      const mine = spots.filter((q) => roomOf(q[0]) === k), im = new THREE.InstancedMesh(chunk, this.iceSkin, mine.length);
      im.name = 'crushed-ice';
      im.castShadow = im.receiveShadow = true;
      mine.forEach(([x, y, z, s], i) => {
        o.position.set(x, y, z); o.scale.setScalar(s); o.rotation.set(y > s ? rand(TAU) : 0, rand(TAU), y > s ? rand(TAU) : 0); o.updateMatrix();
        im.setMatrixAt(i, o.matrix);
      });
      im.frustumCulled = false;
      room.group.add(im);

      // Loose cubes that everything kicks about
      const COUNT = [130, 105, 120, 90][k], L = room.loose;
      room.cubes = new THREE.InstancedMesh(chunk, this.iceSkin, COUNT);
      room.cubes.name = 'loose-ice';
      room.cubes.castShadow = room.cubes.receiveShadow = true;
      room.cubes.frustumCulled = false;
      let guard = 0;
      while (L.length < COUNT && guard++ < 6000) {
        const near = pick(room.heaps), a = rand(TAU), d = near.r + Math.pow(rand(), 1.6) * 4.5, s = rand(0.09, 0.19);
        const x = near.x + Math.cos(a) * d, z = near.z + Math.sin(a) * d;
        if (x < room.x0 + 0.2 || x > room.x1 - 0.2 || z < room.back + 0.2 || z > FRONT - 0.2 || this.gap(x, z) < s * 2.1) continue;
        if (L.some((l) => Math.hypot(l.x - x, l.z - z) < (l.s + s) * 1.45) || Math.hypot(x, z) < 1 || DRAINS.some((q) => Math.hypot(q.x - x, q.z - z) < 1.6)) continue;
        L.push({ x, z, y: s * LOW, s, vx: 0, vy: 0, vz: 0, a: rand(TAU), va: 0 });
      }
      room.start = L.map((c) => ({ ...c }));
      room.cubes.count = L.length;
      room.group.add(room.cubes);
      this.drawCubes(room);
    });
  }
  /** Sweeps the loose ice back to where it was at the start. */
  tidy() { for (const r of this.rooms) { r.start.forEach((c, i) => Object.assign(r.loose[i], c)); this.drawCubes(r); } }

  drawCubes(room) {
    const o = this.o;
    o.rotation.set(0, 0, 0);
    room.loose.forEach((c, i) => { o.position.set(c.x, c.y, c.z); o.scale.setScalar(c.s); o.rotation.set(0, c.a, 0); o.updateMatrix(); room.cubes.setMatrixAt(i, o.matrix); });
    room.cubes.instanceMatrix.needsUpdate = true;
  }

  /** Knocks loose ice away from a point. */
  blast(x, z, radius, power) {
    for (const c of this.loose) {
      const dx = c.x - x, dz = c.z - z, d = Math.hypot(dx, dz);
      if (d > radius || d < 1e-3) continue;
      const f = (1 - d / radius) * power;
      c.vx += (dx / d) * f; c.vz += (dz / d) * f; c.vy += f * 0.35; c.va += rand(-1, 1) * f * 2;
    }
  }

  update(dt, movers) {
    this.tide.value += dt;
    for (const r of this.rooms) if (r.group.visible) this.kick(r, dt, movers);
    this.moveGrates(dt);
    for (const d of this.doors) if (d.open !== d.want) { d.open += clamp(d.want - d.open, -dt / 0.9, dt / 1.5); this.hangShutter(d); }
    for (const r of this.rooms) for (const l of r.lamps) {
      l.swing *= Math.exp(-0.5 * dt); l.t += dt;
      l.g.rotation.z = Math.sin(l.t * 1.7) * (0.012 + l.swing);
      l.g.rotation.x = Math.cos(l.t * 1.3) * 0.01;
    }
  }

  kick(room, dt, movers) {
    const L = room.loose;
    for (let i = 0; i < L.length; i++) {
      const c = L[i], r = c.s;
      for (const m of movers) {
        if (m.y > 0.35) continue;
        const dx = c.x - m.x, dz = c.z - m.z, d = Math.hypot(dx, dz), need = r + m.r;
        if (d < need && d > 1e-4) {
          const nx = dx / d, nz = dz / d, into = (m.vx - c.vx) * nx + (m.vz - c.vz) * nz;
          c.x = m.x + nx * need; c.z = m.z + nz * need;
          if (into > 0) { c.vx += nx * into * 1.25; c.vz += nz * into * 1.25; c.va += rand(-2, 2) * into; }
        }
      }
      for (let j = i + 1; j < L.length; j++) {
        const q = L[j], dx = q.x - c.x, dz = q.z - c.z, need = r + q.s;
        if (Math.abs(dx) > need || Math.abs(dz) > need) continue;
        const d = Math.hypot(dx, dz);
        if (d < need && d > 1e-4) {
          const nx = dx / d, nz = dz / d, push = (need - d) / 2, rv = (c.vx - q.vx) * nx + (c.vz - q.vz) * nz;
          c.x -= nx * push; c.z -= nz * push; q.x += nx * push; q.z += nz * push;
          if (rv > 0) { c.vx -= nx * rv * 0.9; c.vz -= nz * rv * 0.9; q.vx += nx * rv * 0.9; q.vz += nz * rv * 0.9; }
        }
      }
      const base = c.s * LOW;
      c.vy -= 16 * dt; c.y += c.vy * dt;
      if (c.y <= base) { c.y = base; c.vy = c.vy < -1 ? -c.vy * 0.35 : 0; }
      const f = Math.exp(-(c.y > base ? 0.1 : 1.1) * dt);
      c.vx *= f; c.vz *= f; c.va *= f;
      const belt = c.y <= base ? this.carry(c.x, c.z) : 0;
      if (belt) c.vx += (belt - c.vx) * (1 - Math.exp(-7 * dt));
      c.x += c.vx * dt; c.z += c.vz * dt; c.a += c.va * dt;
      if (room.index === 1 && c.x > HX + 16.0) c.x -= 32; else if (room.index === 1 && c.x < HX - 16.0 && this.carry(c.x + 1, c.z)) c.x += 32;   // round again under the floor
      {
        const n = this.collide(c, r, { brim: 1.13, ice: true });
        if (n) this.collide(c, r, { brim: 1.13, ice: true });
        if (n) { const v = c.vx * n.x + c.vz * n.z; if (v < 0) { c.vx -= n.x * v * 1.6; c.vz -= n.z * v * 1.6; } }
      }
    }
    // A few more rounds, so that a pushed row of ice ends up side by side.
    for (let k = 0; k < 4; k++) {
      let moved = false;
      for (let i = 0; i < L.length; i++) for (let j = i + 1; j < L.length; j++) {
        const c = L[i], q = L[j], need = c.s + q.s, dx = q.x - c.x, dz = q.z - c.z;
        if (Math.abs(dx) > need || Math.abs(dz) > need) continue;
        const d = Math.hypot(dx, dz) || 1e-3, push = (need - d) / 2;
        if (push <= 1e-3) continue;
        c.x -= (dx / d) * push; c.z -= (dz / d) * push; q.x += (dx / d) * push; q.z += (dz / d) * push; c.stir = q.stir = moved = true;
      }
      if (!moved) break;
      for (const c of L) if (c.stir) {
        c.stir = false;
        for (const m of movers) { if (m.y > 0.35) continue; const dx = c.x - m.x, dz = c.z - m.z, d = Math.hypot(dx, dz) || 1e-3, need = c.s + m.r; if (d < need) { c.x = m.x + (dx / d) * need; c.z = m.z + (dz / d) * need; } }
        if (this.collide(c, c.s, { brim: 1.13, ice: true })) this.collide(c, c.s, { brim: 1.13, ice: true });
      }
    }
    this.drawCubes(room);
  }

  hangLamps() {
    const enamel = new THREE.MeshPhysicalMaterial({ color: '#12262b', roughness: 0.25, metalness: 0.2, clearcoat: 1, clearcoatRoughness: 0.1 });
    const inside = new THREE.MeshStandardMaterial({ color: '#f3ead6', emissive: '#ffe6bd', emissiveIntensity: 1.1, side: THREE.BackSide });
    const bulb = new THREE.MeshBasicMaterial({ color: new THREE.Color(9, 7.4, 5.2) });
    const profile = [[0.1, 0.62], [0.16, 0.6], [0.18, 0.42], [0.3, 0.36], [0.62, 0.24], [0.86, 0.05], [0.95, 0], [0.97, -0.05]];
    const shade = new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), 40);
    const inner = new THREE.LatheGeometry(profile.slice(2).map(([r, y]) => new THREE.Vector2(r - 0.03, y - 0.03)), 40);
    enamel.side = THREE.DoubleSide;
    for (const [x, y, z, length] of [[-8.7, 6.7, -3.4, 6], [9.1, 6.8, -3.9, 6], [0.4, 7.2, -3.2, 6], [HX - 8.4, 6.7, -1.6, 6], [HX + 8.6, 6.8, -2.2, 6], [HX + 0.4, 7.2, -3.4, 6],
      [COLD - 7.6, 6.6, -0.6, 6], [COLD + 7.8, 6.7, -2.6, 6], [COLD + 0.4, 7.2, -3.4, 6], [SUMP - 8.8, 6.6, 0.6, 6], [SUMP + 8.8, 6.6, 0.6, 6], [SUMP + 9.2, 7.2, -4.2, 6]]) {
      const cable = mesh(new THREE.CylinderGeometry(0.03, 0.03, length, 6), enamel, 'cable', false);
      cable.position.y = 0.6 + length / 2;
      const b = mesh(new THREE.SphereGeometry(0.2, 16, 12), bulb, 'bulb', false);
      b.position.y = 0.12;
      const g = group('lamp', mesh(shade, enamel, 'shade', false), mesh(inner, inside, 'lining', false), b, cable);
      const pivot = group('lamp-hang', g);
      pivot.position.set(x, y + length, z);
      g.position.y = -length;
      const room = this.rooms[roomOf(x)], lit = { inside: inside.clone(), bulb: bulb.clone() };
      g.children[1].material = lit.inside; b.material = lit.bulb;
      room.group.add(pivot);
      room.lamps.push({ g: pivot, x, y, z, swing: 0, t: rand(9), lit });
    }
  }

  priceBoard() {
    const card = roundBox(2.0, 1.25, 0.09, 0.03), stick = roundBox(0.2, 0.7, 0.07, 0.03).translate(0, -0.93, 0);
    const wood = skin({ white: '#8a5a33', rough: 0.7, grain: 0.7, grainScale: 18, stretch: 5, rim: 0.1 });
    this.board = group('price-paddle', mesh(card, wood, 'board'), mesh(stick, wood, 'handle'));
    const face = new THREE.PlaneGeometry(1.88, 1.13);
    this.faceSkin = new THREE.MeshLambertMaterial({ color: '#e9e2cf' });      // chalky, so that no light can wash the writing out
    const f = mesh(face, this.faceSkin, 'face', false);
    f.position.z = 0.0475;
    this.board.add(f);
    if (typeof Path2D !== 'undefined') {
      this.canvas = document.createElement('canvas');
      this.canvas.width = 768; this.canvas.height = 464;
      this.faceTex = new THREE.CanvasTexture(this.canvas);
      this.faceTex.colorSpace = THREE.SRGBColorSpace;
      this.faceTex.anisotropy = 8;
      this.faceSkin.map = this.faceTex;
      this.faceSkin.color.set('#ffffff');
    }
    this.group.add(this.board);
    this.restBoard();
    this.write('');
  }

  /** Stands the paddle against the crate at the back, facing the room. */
  restBoard(room = 0) {
    // Leans on the foam box at the back: foot on the floor, top edge touching the box front.
    const box = FOAMS.find((f) => f.board === room), lean = 0.32, foot = 1.28, front = box.z + FOAM.d / 2 + Math.abs(Math.sin(box.a)) * FOAM.w / 2;
    const contact = (FOAM.h / Math.cos(lean));
    this.board.rotation.set(-lean, 0, 0);
    this.board.position.set(BOARD_X[room], foot * Math.cos(lean) + 0.05 * Math.sin(lean), front + 0.12 + (contact - foot) * Math.sin(lean));
    this.boardHome = this.board.position.clone();
    this.boardLean = lean;
  }

  write(big, small = '') {
    if (!this.canvas) return;
    const c = this.canvas.getContext('2d'), W = this.canvas.width, H = this.canvas.height;
    c.fillStyle = '#e9e2cf'; c.fillRect(0, 0, W, H);
    for (let i = 0; i < 160; i++) { c.fillStyle = `rgba(110,95,60,${Math.random() * 0.05})`; c.fillRect(Math.random() * W, Math.random() * H, 90 * Math.random(), 3); }
    c.strokeStyle = '#17324a'; c.lineCap = c.lineJoin = 'round';
    const text = (s, cx, cy, size, weight) => {
      const adv = [...s].map((ch) => (GLYPHS[ch]?.[0] ?? 6) + 3), total = adv.reduce((a, b) => a + b, -3), k = size / 16;
      c.save(); c.translate(cx - (total * k) / 2, cy - size / 2); c.scale(k, k); c.lineWidth = weight / k;
      [...s].forEach((ch, i) => { if (GLYPHS[ch]) c.stroke(new Path2D(GLYPHS[ch][1])); c.translate(adv[i], 0); });
      c.restore();
    };
    text(String(big), W / 2, small ? H * 0.38 : H * 0.5, small ? 214 : 280, 34);
    if (small) text(small, W / 2, H * 0.82, 88, 14);
    this.faceTex.needsUpdate = true;
  }
}

// Hand-lettered strokes in a box 16 high: [width, path].
const GLYPHS = {
  0: [10, 'M5 0.5C1.5 0.8 0.4 4 0.5 8.2C0.6 12.6 2 15.6 5 15.5C8.2 15.4 9.6 12 9.5 7.8C9.4 3.6 8.2 0.4 5 0.5'],
  1: [6, 'M0.6 3.6C2.2 2.8 3.4 1.6 4 0.4C3.8 5 3.9 11 4.1 15.6'],
  2: [10, 'M0.8 3.8C1.4 1.4 3.2 0.3 5.2 0.5C7.8 0.7 9 2.6 8.6 5C8 8.6 3.6 11.4 0.6 15.2C3.4 14.7 6.4 14.8 9.6 15.2'],
  3: [10, 'M1 1.8C3 0.2 7.8 -0.2 8.4 3.4C8.8 6.2 6 7.4 3.8 7.4C7 7.2 9.6 8.6 9.3 11.6C8.9 15.8 3.4 16.6 0.6 13.6'],
  4: [10, 'M6.6 0.4C4.8 4 2.6 7.6 0.5 10.8C3.6 10.4 6.8 10.4 9.8 10.6M7.3 6.4C7 9.4 7 12.6 7.2 15.7'],
  5: [10, 'M9 0.8C6.6 0.7 4.2 0.7 1.8 1C1.6 3 1.4 5 1.2 7C5 5.2 9.3 6.4 9.3 10.4C9.3 15 4 17 0.6 14'],
  6: [10, 'M7.8 0.6C3.6 2.2 0.6 6 0.6 10.6C0.6 14 2.6 15.7 5 15.6C7.8 15.5 9.4 13.4 9.2 11C9 8.4 6.8 7.2 4.6 7.6C2.6 8 1.2 9.4 0.8 11.2'],
  7: [10, 'M0.6 1C3.6 0.7 6.6 0.7 9.4 0.8C7.2 5.2 4.8 10.2 3.4 15.6M2.6 8.2C4.4 7.9 6.2 7.9 7.8 8'],
  8: [10, 'M8.6 2.8C7.8 0.4 2 -0.4 1.4 3.4C1 6.8 9.2 7.8 9.2 11.8C9.2 16.6 0.8 16.8 0.7 12.2C0.6 8.4 8.8 6.6 8.6 2.8'],
  9: [10, 'M8.8 4C8.2 1.4 5.8 0 3.4 0.7C0.8 1.5 0 4.6 1.2 6.8C2.8 9.4 7.4 8.4 8.8 4.4C9.2 8.4 8.4 12.4 6.8 15.6'],
  S: [9, 'M8.4 2.6C7 -0.2 1.4 0 1 3.8C0.7 7.4 8.6 7.4 8.4 11.8C8.2 16.4 1.8 16.6 0.5 12.8'],
  B: [9, 'M1.2 0.6C1.1 5.6 1.1 10.6 1.2 15.4M1.2 0.7C5 0 8 0.8 7.8 3.8C7.6 6.6 4.4 7.4 1.4 7.5C5.4 7.2 8.8 8.4 8.6 11.6C8.4 15 4.8 15.8 1.2 15.3'],
  o: [7.5, 'M3.8 6.4C1.4 6.4 0.4 8.6 0.5 11.2C0.6 14 1.8 15.6 3.8 15.5C6.2 15.4 7.2 13.2 7 10.6C6.8 8 5.8 6.4 3.8 6.4'],
  l: [2.5, 'M1.2 0.2C1.1 5 1.1 10.4 1.3 15.5'],
  O: [11, 'M5.6 0.5C1.8 0.6 0.4 4 0.5 8.2C0.6 12.8 2.4 15.6 5.6 15.5C9.2 15.4 10.6 12 10.5 7.8C10.4 3.4 9 0.4 5.6 0.5'],
  p: [7.5, 'M1 6.6C1.2 11 1.1 15.4 1 20M1.1 9C2 6.6 4.6 5.6 6.2 7.6C7.6 9.6 7 13.6 5 15C3.4 16 1.8 14.8 1.2 13'],
  n: [7, 'M1 6.6C1.2 9.6 1.2 12.6 1.1 15.5M1.2 9.4C2.4 6.8 4.6 5.8 5.6 7.4C6.4 8.8 6 12.4 6.3 15.5'],
  d: [7.5, 'M6.5 8.6C5.4 6.4 2.8 5.9 1.4 7.9C0 10 0.2 13.8 2.2 15.1C4.2 16.2 6.2 14.4 6.6 11.6M6.7 0.3C6.6 5.4 6.6 10.6 7 15.5'],
  e: [7, 'M0.8 10.8C3 11.2 6.4 10.6 6.2 8.4C6 6.2 2.8 5.8 1.4 8C-0.2 10.6 0.6 15.2 3.6 15.5C5 15.6 6 14.8 6.6 13.6'],
  s: [6, 'M5.4 7.6C4.4 5.8 1.2 6 1 8.4C0.8 10.8 5.6 10.6 5.4 13.2C5.2 16 1.4 16 0.5 13.8'],
  t: [5.5, 'M2.6 2.2C2.4 6 2.2 10 2.6 13.4C2.8 15.4 4.2 15.8 5.4 14.8M0.4 6.6C2 6.3 3.6 6.3 5 6.5'],
  ' ': [4, 'M0 0'],
};

// The fish market after closing: walls, crates, boxes, rope, ice, lamps and the price paddle.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { TAU, clamp, lerp, smooth, rand, pick, rgb, mix3, noise3, slab, limb, ball, sculpt, rest, roundBox, tinted, skin, mesh, group } from './lib.js';

export const ARENA = { x: 13, back: -7.6, front: 7.4 };
const GAP = 0.03;
const CRATE = { w: 3.1, h: 1.6, d: 2.1 };
const FOAM = { w: 2.7, h: 1.35, d: 1.9, wall: 0.17 };

// Everything solid on the floor: centre, half sizes, turn. The game, the floor shading and the ice all use this list.
const CRATES = [
  { x: -11.2, z: -8.6, a: 0.06, stack: 2, ice: true }, { x: -7.1, z: -9.0, a: -0.04, stack: 1, ice: true },
  { x: 6.6, z: -8.9, a: 0.05, stack: 2 }, { x: 10.6, z: -8.5, a: -0.12, stack: 1, ice: true },
  { x: -14.2, z: -2.4, a: 1.5, stack: 1, ice: true }, { x: 14.3, z: -1.2, a: 1.62, stack: 2 }, { x: 14.2, z: 4.6, a: 1.5, stack: 1, ice: true },
  { x: 6.2, z: -2.9, a: 0.32, stack: 2, inside: true, ice: true }, { x: -6.9, z: 3.1, a: -0.42, stack: 1, inside: true, ice: true },
  { x: -10.4, z: 9.0, a: 0.05, stack: 1, ice: true }, { x: 2.6, z: 9.3, a: -0.05, stack: 1, ice: true }, { x: 10.6, z: 9.0, a: 0.1, stack: 1 },
];
const FOAMS = [
  { x: -5.6, z: -3.3, a: 0.5, inside: true, ice: true }, { x: 7.9, z: 3.3, a: -0.35, inside: true, ice: true },
  { x: -14.2, z: 2.6, a: 1.35, ice: true }, { x: -13.6, z: 7.2, a: 0.7 }, { x: 13.6, z: -5.4, a: 1.2, ice: true },
  { x: 0.9, z: -8.75, a: 0, ice: true }, { x: -5.4, z: 9.2, a: -0.12, ice: true }, { x: 6.8, z: 9.3, a: 0.16, ice: true }, { x: -1.6, z: 9.2, a: 0.1 }, { x: 13.7, z: 7.9, a: 0.9, ice: true },
];
const GRATE = { w: 2.1, d: 1.5, t: 0.09 };
export const HOLE = { w: 2.14, d: 1.68 };   // the slot behind the grate lets it swing up
export const DRAINS = [{ x: -1.6, z: -5.2, a: 0.0 }, { x: 2.7, z: 4.9, a: 0.0 }];
const ROPES = [{ x: -4.5, z: -6.6, r: 0.95 }, { x: -11.8, z: 5.2, r: 1.1 }, { x: 11.6, z: 1.4, r: 0.95 }];
// Heaps of ice the enemies burst out of.
export const HEAPS = [
  { x: -11.3, z: -5.7, r: 1.35 }, { x: 11.0, z: -5.9, r: 1.4 }, { x: -11.6, z: 0.6, r: 1.15 }, { x: 10.9, z: 6.3, r: 1.3 },
  { x: -3.6, z: 6.6, r: 1.15 }, { x: 3.6, z: -6.7, r: 1.1 }, { x: 6.5, z: 6.5, r: 1.0 },
];

/** The floor sheet, with real openings where the drains are. */
export function floorGeometry() {
  const s = new THREE.Shape([[-17, -14], [17, -14], [17, 11], [-17, 11]].map(([x, y]) => new THREE.Vector2(x, y)));
  for (const d of DRAINS) {
    const w = HOLE.w / 2, h = HOLE.d / 2;
    s.holes.push(new THREE.Path([[-w, -h], [-w, h], [w, h], [w, -h]].map(([x, y]) => new THREE.Vector2(d.x + x, -d.z + y))));
  }
  return new THREE.ShapeGeometry(s).rotateX(-Math.PI / 2);
}

const BOARD_X = 0.35;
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
    this.solids = [];
    this.lamps = [];
    this.build();
  }

  addSolid(x, z, w, d, a, kind, h) {
    this.solids.push({ x, z, hw: w / 2, hd: d / 2, c: Math.cos(a), s: Math.sin(a), a, kind, h });
  }

  /** Signed distance to the nearest solid thing; negative inside. */
  gap(x, z, skipHeaps) {
    let best = 1e9;
    for (const b of this.solids) {
      if (b.off) continue;
      const dx = x - b.x, dz = z - b.z, lx = dx * b.c - dz * b.s, lz = dx * b.s + dz * b.c;
      const qx = Math.abs(lx) - b.hw, qz = Math.abs(lz) - b.hd;
      best = Math.min(best, Math.hypot(Math.max(qx, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qz), 0));
    }
    for (const r of ROPES) best = Math.min(best, Math.hypot(x - r.x, z - r.z) - r.r);
    if (!skipHeaps) for (const h of HEAPS) best = Math.min(best, Math.hypot(x - h.x, z - h.z) - h.r * 1.04);
    return best;
  }

  /** Pushes a round thing out of walls and boxes. Returns the push direction, or null. */
  collide(p, r, { low = true, hit, drains = true, brim = 1.04 } = {}) {
    let out = null;
    const push = (nx, nz, depth, kind) => { p.x += nx * depth; p.z += nz * depth; out = { x: nx, z: nz, kind }; if (hit) hit(out); };
    // Ice heaps and rope first, so that walls and boxes have the last word.
    const round = (o, or, kind) => {
      const dx = p.x - o.x, dz = p.z - o.z, l = Math.hypot(dx, dz) || 1e-4;
      if (l < or + r) push(dx / l, dz / l, or + r - l, kind);
    };
    if (low) { for (const o of ROPES) round(o, o.r, 'rope'); for (const h of HEAPS) round(h, h.r * brim, 'ice'); }
    if (p.x < -ARENA.x + r) push(1, 0, -ARENA.x + r - p.x, 'crate');
    if (p.x > ARENA.x - r) push(-1, 0, p.x - ARENA.x + r, 'crate');
    if (p.z < ARENA.back + r) push(0, 1, ARENA.back + r - p.z, 'crate');
    if (p.z > ARENA.front - r) push(0, -1, p.z - ARENA.front + r, 'crate');
    for (const b of this.solids) {
      if (b.off || (b.low && !(low && drains))) continue;
      const dx = p.x - b.x, dz = p.z - b.z, lx = dx * b.c - dz * b.s, lz = dx * b.s + dz * b.c;
      const qx = Math.abs(lx) - b.hw, qz = Math.abs(lz) - b.hd;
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
    this.drains();
    this.ice();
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
    const blues = ['#3b79ab', '#33709f', '#4683b3'].map((c) => skin({ white: c, rough: 0.4, grain: 0.07, grainScale: 9, rim: 0.12 }));
    CRATES.forEach((c, n) => {
      for (let i = 0; i < c.stack; i++) {
        const m = mesh(g, blues[(n + i) % 3], 'crate');
        const a = c.a + (i ? 0.05 : 0);
        m.position.set(c.x + (i ? 0.05 : 0), i * (h + 0.004), c.z);
        m.rotation.y = a;
        this.group.add(m);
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
      this.group.add(b);
      this.addSolid(f.x, f.z, w, d, f.a, 'foam', h);
      if (!f.ice) {
        const l = mesh(lid, m, 'foam-lid');
        lid.computeBoundingBox(); kinds[i % 3].computeBoundingBox();
        l.position.set(f.x, kinds[i % 3].boundingBox.max.y + 0.01, f.z);
        l.rotation.y = f.a + 0.09;
        this.group.add(l);
      }
    });
  }

  ropes() {
    this.addSolid(BOARD_X, FOAMS[5].z + FOAM.d / 2 + 0.22, 2.0, 0.44, 0, 'crate', 1.3);   // the price paddle's foot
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
      this.group.add(o);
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
    const m = new THREE.MeshStandardMaterial({ map, bumpMap, bumpScale: 3, roughness: 0.28, metalness: 0 });
    const scaled = (g, sx, sy) => { const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * sx, uv.getY(i) * sy); return g; };
    const put = (w, h, d, x, z, name) => {
      const g = scaled(new THREE.BoxGeometry(w, h, d), Math.max(w, d) / 4, h / 4), o = mesh(g, m, name, false);
      o.position.set(x, h / 2, z);
      this.group.add(o);
    };
    const H = 7, back = -10.6, side = 16.2;
    put(side * 2, H, 0.4, 0, back - 0.2, 'wall-back');
    put(0.4, H, 24, -side - 0.2, 1.6, 'wall-left');
    put(0.4, H, 24, side + 0.2, 1.6, 'wall-right');
    for (const [x, name] of [[-3.4, 'pillar-left'], [4.75, 'pillar-right']]) { put(1.3, H, 0.75, x, back + 0.375 + 0.002, name); this.addSolid(x, back + 0.377, 1.3, 0.75, 0, 'crate', H); }
  }

  drains() {
    const iron = new THREE.MeshStandardMaterial({ color: '#3a3431', metalness: 0.75, roughness: 0.5 });
    const { w: W, d: D, t } = GRATE, parts = [];
    for (const s of [1, -1]) { parts.push(roundBox(W, t, 0.16, 0.02).translate(0, t / 2, s * (D / 2 - 0.08))); parts.push(roundBox(0.16, t, D, 0.02).translate(s * (W / 2 - 0.08), t / 2, 0)); }
    parts.push(roundBox(W, t, 0.1, 0.02).translate(0, t / 2, 0));
    for (let i = 0; i < 9; i++) parts.push(roundBox(0.09, t * 0.9, D - 0.2, 0.02).translate(lerp(-W / 2 + 0.29, W / 2 - 0.29, i / 8), t / 2, 0));
    const g = mergeGeometries(parts), pit = new THREE.MeshBasicMaterial({ color: '#010304', side: THREE.BackSide });
    this.grates = DRAINS.map((d) => {
      // A real shaft under a real hole in the floor (see view.js), so eels have somewhere to come from.
      const hole = mesh(new THREE.BoxGeometry(HOLE.w, 3, HOLE.d), pit, 'drain-shaft', false);
      hole.position.set(d.x, -1.5 - 0.004, d.z);
      const lid = { x: d.x, z: d.z, hw: HOLE.w / 2, hd: HOLE.d / 2, c: 1, s: 0, a: 0, kind: 'drain', h: 0.1, low: true, off: true };
      this.solids.push(lid);
      hole.receiveShadow = false;
      const o = mesh(g, iron, 'grate');
      this.group.add(hole, o);
      return { ...d, mesh: o, open: 0, want: 0, depth: D, lid };
    });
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
      this.group.add(m);
    }
    // Ice in boxes and crates
    const fill = (c, w, d, y) => {
      const co = Math.cos(c.a), si = Math.sin(c.a), bed = mesh(new THREE.PlaneGeometry(w - 0.02, d - 0.02).rotateX(-Math.PI / 2), this.iceSkin, 'ice-bed', false);
      bed.position.set(c.x, y - 0.1, c.z); bed.rotation.y = c.a;
      this.group.add(bed);
      const nx = Math.round(w / 0.2), nz = Math.round(d / 0.2);
      for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
        const s = rand(0.08, 0.16), lx = clamp(((i + rand(0.1, 0.9)) / nx - 0.5) * w, -w / 2 + s, w / 2 - s), lz = clamp(((j + rand(0.1, 0.9)) / nz - 0.5) * d, -d / 2 + s, d / 2 - s);
        spots.push([c.x + lx * co + lz * si, y - 0.06 + (noise3(lx * 1.6 + c.x, 0, lz * 1.6) - 0.4) * 0.22, c.z - lx * si + lz * co, s]);
      }
    };
    for (const f of FOAMS) if (f.ice) fill(f, FOAM.w - FOAM.wall * 2 - 0.12, FOAM.d - FOAM.wall * 2 - 0.12, FOAM.h * 0.74);
    for (const c of CRATES) if (c.ice) fill(c, CRATE.w - 0.62, CRATE.d - 0.62, c.h - 0.36);
    // Drifts along the edges
    const taken = [];
    for (let i = 0; i < 1500; i++) {
      const s = Math.pow(rand(), 2) * 0.1 + 0.045, along = rand(-14.5, 14.5), r = rand();
      const x = r < 0.4 ? along : r < 0.7 ? -rand(12.6, 15.4) : rand(12.6, 15.4), z = r < 0.2 ? rand(-10.2, -7.7) : r < 0.4 ? rand(7.6, 10.6) : rand(-10, 9.6);
      if (this.gap(x, z) < s * 1.05 || Math.abs(x) > 16 || noise3(x * 0.5, 3, z * 0.5) < 0.46) continue;
      if (Math.abs(x) < ARENA.x + s && z > ARENA.back - s && z < ARENA.front + s) continue;      // the arena itself only holds loose ice
      if (taken.some((t) => Math.hypot(t[0] - x, t[1] - z) < t[2] + s)) continue;
      taken.push([x, z, s]);
      spots.push([x, s * 0.63, z, s]);
    }
    const im = new THREE.InstancedMesh(chunk, this.iceSkin, spots.length), o = new THREE.Object3D();
    im.name = 'crushed-ice';
    im.castShadow = im.receiveShadow = true;
    spots.forEach(([x, y, z, s], i) => {
      o.position.set(x, y, z); o.scale.setScalar(s); o.rotation.set(y > s ? rand(TAU) : 0, rand(TAU), y > s ? rand(TAU) : 0); o.updateMatrix();
      im.setMatrixAt(i, o.matrix);
    });
    im.frustumCulled = false;
    this.group.add(im);

    // Loose cubes that everything kicks about
    this.loose = [];
    const COUNT = 130;
    this.cubes = new THREE.InstancedMesh(chunk, this.iceSkin, COUNT);
    this.cubes.name = 'loose-ice';
    this.cubes.castShadow = this.cubes.receiveShadow = true;
    this.cubes.frustumCulled = false;
    let guard = 0;
    while (this.loose.length < COUNT && guard++ < 6000) {
      const near = pick(HEAPS), a = rand(TAU), d = near.r + Math.pow(rand(), 1.6) * 4.5, s = rand(0.09, 0.19);
      const x = near.x + Math.cos(a) * d, z = near.z + Math.sin(a) * d;
      if (Math.abs(x) > ARENA.x - 0.2 || z < ARENA.back + 0.2 || z > ARENA.front - 0.2 || this.gap(x, z) < s * 2.1) continue;
      if (this.loose.some((l) => Math.hypot(l.x - x, l.z - z) < (l.s + s) * 1.45) || Math.hypot(x, z) < 1 || DRAINS.some((q) => Math.hypot(q.x - x, q.z - z) < 1.6)) continue;
      this.loose.push({ x, z, y: s * LOW, s, vx: 0, vy: 0, vz: 0, a: rand(TAU), va: 0 });
    }
    this.cubes.count = this.loose.length;
    this.group.add(this.cubes);
    this.o = o;
    this.drawCubes();
  }

  drawCubes() {
    const o = this.o;
    o.rotation.set(0, 0, 0);
    this.loose.forEach((c, i) => { o.position.set(c.x, c.y, c.z); o.scale.setScalar(c.s); o.rotation.set(0, c.a, 0); o.updateMatrix(); this.cubes.setMatrixAt(i, o.matrix); });
    this.cubes.instanceMatrix.needsUpdate = true;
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
    const L = this.loose;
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
      c.x += c.vx * dt; c.z += c.vz * dt; c.a += c.va * dt;
      {
        const n = this.collide(c, r, { brim: 1.13 });
        if (n) this.collide(c, r, { brim: 1.13 });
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
        if (this.collide(c, c.s, { brim: 1.13 })) this.collide(c, c.s, { brim: 1.13 });
      }
    }
    this.drawCubes();
    for (const g of this.grates) {
      g.open = lerp(g.open, g.want, 1 - Math.exp(-(g.want > g.open ? 12 : 5) * dt));
      if (g.want === 0 && g.open < 0.004) g.open = 0;
      g.lid.off = g.open === 0 && g.want === 0;
      // Sits flush in the floor and swings up on its far top edge.
      const a = g.open * 1.05, t = GRATE.t + 0.002, hinge = g.z + HOLE.d / 2 - 0.02 - g.depth, half = g.depth / 2;
      g.mesh.rotation.x = -a;
      g.mesh.position.set(g.x, Math.sin(a) * half - Math.cos(a) * t, hinge + Math.cos(a) * half - Math.sin(a) * t);
    }
    for (const l of this.lamps) {
      l.swing *= Math.exp(-0.5 * dt); l.t += dt;
      l.g.rotation.z = Math.sin(l.t * 1.7) * (0.012 + l.swing);
      l.g.rotation.x = Math.cos(l.t * 1.3) * 0.01;
    }
  }

  hangLamps() {
    const enamel = new THREE.MeshPhysicalMaterial({ color: '#12262b', roughness: 0.25, metalness: 0.2, clearcoat: 1, clearcoatRoughness: 0.1 });
    const inside = new THREE.MeshStandardMaterial({ color: '#f3ead6', emissive: '#ffe6bd', emissiveIntensity: 1.1, side: THREE.BackSide });
    const bulb = new THREE.MeshBasicMaterial({ color: new THREE.Color(9, 7.4, 5.2) });
    const profile = [[0.1, 0.62], [0.16, 0.6], [0.18, 0.42], [0.3, 0.36], [0.62, 0.24], [0.86, 0.05], [0.95, 0], [0.97, -0.05]];
    const shade = new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), 40);
    const inner = new THREE.LatheGeometry(profile.slice(2).map(([r, y]) => new THREE.Vector2(r - 0.03, y - 0.03)), 40);
    enamel.side = THREE.DoubleSide;
    for (const [x, y, z, length] of [[-8.7, 6.7, -3.4, 6], [9.1, 6.8, -3.9, 6], [0.4, 7.2, -3.2, 6]]) {
      const cable = mesh(new THREE.CylinderGeometry(0.03, 0.03, length, 6), enamel, 'cable', false);
      cable.position.y = 0.6 + length / 2;
      const b = mesh(new THREE.SphereGeometry(0.2, 16, 12), bulb, 'bulb', false);
      b.position.y = 0.12;
      const g = group('lamp', mesh(shade, enamel, 'shade', false), mesh(inner, inside, 'lining', false), b, cable);
      const pivot = group('lamp-hang', g);
      pivot.position.set(x, y + length, z);
      g.position.y = -length;
      this.group.add(pivot);
      this.lamps.push({ g: pivot, x, y, z, swing: 0, t: rand(9) });
    }
  }

  priceBoard() {
    const card = roundBox(2.0, 1.25, 0.09, 0.03), stick = roundBox(0.2, 0.7, 0.07, 0.03).translate(0, -0.93, 0);
    const wood = skin({ white: '#8a5a33', rough: 0.7, grain: 0.7, grainScale: 18, stretch: 5, rim: 0.1 });
    this.board = group('price-paddle', mesh(card, wood, 'board'), mesh(stick, wood, 'handle'));
    const face = new THREE.PlaneGeometry(1.88, 1.13);
    this.faceSkin = new THREE.MeshStandardMaterial({ color: '#e9e2cf', roughness: 0.75 });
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
  restBoard() {
    // Leans on the foam box at the back: foot on the floor, top edge touching the box front.
    const box = FOAMS[5], lean = 0.32, foot = 1.28, front = box.z + FOAM.d / 2 + Math.abs(Math.sin(box.a)) * FOAM.w / 2;
    const contact = (FOAM.h / Math.cos(lean));
    this.board.rotation.set(-lean, 0, 0);
    this.board.position.set(BOARD_X, foot * Math.cos(lean) + 0.05 * Math.sin(lean), front + 0.12 + (contact - foot) * Math.sin(lean));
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
  d: [7.5, 'M6.5 8.6C5.4 6.4 2.8 5.9 1.4 7.9C0 10 0.2 13.8 2.2 15.1C4.2 16.2 6.2 14.4 6.6 11.6M6.7 0.3C6.6 5.4 6.6 10.6 7 15.5'],
  e: [7, 'M0.8 10.8C3 11.2 6.4 10.6 6.2 8.4C6 6.2 2.8 5.8 1.4 8C-0.2 10.6 0.6 15.2 3.6 15.5C5 15.6 6 14.8 6.6 13.6'],
  s: [6, 'M5.4 7.6C4.4 5.8 1.2 6 1 8.4C0.8 10.8 5.6 10.6 5.4 13.2C5.2 16 1.4 16 0.5 13.8'],
  t: [5.5, 'M2.6 2.2C2.4 6 2.2 10 2.6 13.4C2.8 15.4 4.2 15.8 5.4 14.8M0.4 6.6C2 6.3 3.6 6.3 5 6.5'],
  ' ': [4, 'M0 0'],
};

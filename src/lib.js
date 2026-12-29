// Shared maths, a seeded random source, and the sculpting tools every shape is made with.
// Nothing here touches the page, so the same code runs in the clearance check.
import * as THREE from 'three';

export const TAU = Math.PI * 2;
export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, x) => {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
export const damp = (rate, dt) => 1 - Math.exp(-rate * dt);
export const turn = (from, to) => {
  let d = (to - from) % TAU;
  if (d > Math.PI) d -= TAU;
  if (d < -Math.PI) d += TAU;
  return d;
};

let seed = 20261228;
export const reseed = (s) => { seed = s >>> 0; };
export function rand(a = 1, b) {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  const r = ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  return b === undefined ? r * a : a + r * (b - a);
}
export const pick = (list) => list[Math.floor(rand(list.length))];

const colour = new THREE.Color();
export const rgb = (hex) => { colour.set(hex); return [colour.r, colour.g, colour.b]; };
export const mix3 = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];

const hash3 = (x, y, z) => {
  const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453;
  return s - Math.floor(s);
};
export function noise3(x, y, z) {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
  const f = (t) => t * t * (3 - 2 * t);
  const u = f(x - xi), v = f(y - yi), w = f(z - zi);
  const l = (dx, dy, dz) => hash3(xi + dx, yi + dy, zi + dz);
  return lerp(
    lerp(lerp(l(0, 0, 0), l(1, 0, 0), u), lerp(l(0, 1, 0), l(1, 1, 0), u), v),
    lerp(lerp(l(0, 0, 1), l(1, 0, 1), u), lerp(l(0, 1, 1), l(1, 1, 1), u), v), w);
}

// ---- Sculpting: blend simple solids into one smooth skin ----

const makeRot = (e) => {
  if (!e) return null;
  const m = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...e)).transpose().elements;
  return [m[0], m[4], m[8], m[1], m[5], m[9], m[2], m[6], m[10]];
};
export const ball = (p, r, c, o = {}) => ({ kind: 0, p, r: [r, r, r], c: rgb(c), ...o, ext: r });
export const blob = (p, r, c, o = {}) => ({ kind: 1, p, r, c: rgb(c), ...o, m: makeRot(o.rot), ext: Math.max(...r) });
export const limb = (a, b, ra, rb, c, o = {}) => ({ kind: 2, p: a, b, ra, rb, c: rgb(c), ...o, ext: Math.max(ra, rb) });
export const slab = (p, r, round, c, o = {}) => ({ kind: 3, p, r, round, c: rgb(c), ...o, m: makeRot(o.rot), ext: Math.hypot(...r) });

function solid(q, x, y, z) {
  let px = x - q.p[0], py = y - q.p[1], pz = z - q.p[2];
  if (q.kind === 0) return Math.hypot(px, py, pz) - q.r[0];
  if (q.kind === 2) {
    const bx = q.b[0] - q.p[0], by = q.b[1] - q.p[1], bz = q.b[2] - q.p[2];
    const h = clamp((px * bx + py * by + pz * bz) / (bx * bx + by * by + bz * bz));
    return Math.hypot(px - bx * h, py - by * h, pz - bz * h) - lerp(q.ra, q.rb, h);
  }
  if (q.m) {
    const m = q.m;
    [px, py, pz] = [m[0] * px + m[1] * py + m[2] * pz, m[3] * px + m[4] * py + m[5] * pz, m[6] * px + m[7] * py + m[8] * pz];
  }
  if (q.kind === 1) {
    const k0 = Math.hypot(px / q.r[0], py / q.r[1], pz / q.r[2]);
    const k1 = Math.hypot(px / (q.r[0] * q.r[0]), py / (q.r[1] * q.r[1]), pz / (q.r[2] * q.r[2]));
    return k1 < 1e-9 ? -Math.min(...q.r) : (k0 * (k0 - 1)) / k1;
  }
  const dx = Math.abs(px) - q.r[0] + q.round, dy = Math.abs(py) - q.r[1] + q.round, dz = Math.abs(pz) - q.r[2] + q.round;
  return Math.hypot(Math.max(dx, 0), Math.max(dy, 0), Math.max(dz, 0)) + Math.min(Math.max(dx, dy, dz), 0) - q.round;
}

/** Turns a list of solids into one mesh with smooth normals and blended vertex colours. */
export function sculpt({ prims, h = 0.04, k = 0.08, paint, warp }) {
  const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
  for (const q of prims) {
    if (q.cut) continue;
    for (const p of q.kind === 2 ? [q.p, q.b] : [q.p]) for (let i = 0; i < 3; i++) {
      const e = (q.kind === 1 && !q.m ? q.r[i] : q.kind === 3 && !q.m ? q.r[i] : q.ext) + h * 2.5 + (warp ? 0.05 : 0);
      lo[i] = Math.min(lo[i], p[i] - e);
      hi[i] = Math.max(hi[i], p[i] + e);
    }
  }
  const tint = [0, 0, 0];
  const field = (x, y, z, wantColour) => {
    let d = 1e9;
    for (const q of prims) {
      const e = solid(q, x, y, z), kk = q.k ?? k;
      if (q.cut) {
        const t = clamp(0.5 - 0.5 * (e + d) / kk);
        d = lerp(d, -e, t) + kk * t * (1 - t);
        if (wantColour && q.paintCut) for (let i = 0; i < 3; i++) tint[i] = lerp(tint[i], q.c[i], t);
        continue;
      }
      if (d > 1e8) { d = e; if (wantColour) { tint[0] = q.c[0]; tint[1] = q.c[1]; tint[2] = q.c[2]; } continue; }
      const t = clamp(0.5 + 0.5 * (d - e) / kk);
      d = lerp(d, e, t) - kk * t * (1 - t);
      if (wantColour) {
        const s = smooth(0.25, 0.75, t);
        for (let i = 0; i < 3; i++) tint[i] = lerp(tint[i], q.c[i], s);
      }
    }
    return warp ? d + warp(x, y, z) : d;
  };
  const n = [0, 1, 2].map((i) => Math.ceil((hi[i] - lo[i]) / h) + 1);
  const sx = 1, sy = n[0], sz = n[0] * n[1];
  const grid = new Float32Array(n[0] * n[1] * n[2]);
  for (let c = 0, o = 0; c < n[2]; c++) for (let b = 0; b < n[1]; b++) for (let a = 0; a < n[0]; a++, o++) {
    grid[o] = field(lo[0] + a * h, lo[1] + b * h, lo[2] + c * h, false);
  }
  const cell = new Int32Array(grid.length).fill(-1);
  const pos = [], nor = [], col = [], idx = [];
  const corner = [0, 1, sy, sy + 1, sz, sz + 1, sz + sy, sz + sy + 1];
  const edges = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
  for (let c = 0; c < n[2] - 1; c++) for (let b = 0; b < n[1] - 1; b++) for (let a = 0; a < n[0] - 1; a++) {
    const o = a + b * sy + c * sz;
    let mask = 0;
    for (let i = 0; i < 8; i++) if (grid[o + corner[i]] < 0) mask |= 1 << i;
    if (mask === 0 || mask === 255) continue;
    let x = 0, y = 0, z = 0, m = 0;
    for (const [i, j] of edges) {
      const fi = grid[o + corner[i]], fj = grid[o + corner[j]];
      if (fi < 0 === fj < 0) continue;
      const t = fi / (fi - fj);
      x += lerp(i & 1, j & 1, t); y += lerp((i >> 1) & 1, (j >> 1) & 1, t); z += lerp(i >> 2, j >> 2, t); m++;
    }
    x = lo[0] + (a + x / m) * h; y = lo[1] + (b + y / m) * h; z = lo[2] + (c + z / m) * h;
    const e = h * 0.4;
    let nx = field(x + e, y, z) - field(x - e, y, z), ny = field(x, y + e, z) - field(x, y - e, z), nz = field(x, y, z + e) - field(x, y, z - e);
    const l = Math.hypot(nx, ny, nz) || 1;
    nx /= l; ny /= l; nz /= l;
    const d = field(x, y, z, true);
    x -= nx * d; y -= ny * d; z -= nz * d;
    cell[o] = pos.length / 3;
    pos.push(x, y, z); nor.push(nx, ny, nz);
    const out = paint ? paint([...tint], x, y, z, nx, ny, nz) : tint;
    col.push(out[0], out[1], out[2]);
  }
  const quad = (p, q, r, s, flip) => {
    if (p < 0 || q < 0 || r < 0 || s < 0) return;
    if (flip) idx.push(p, r, q, p, s, r); else idx.push(p, q, r, p, r, s);
  };
  for (let c = 1; c < n[2] - 1; c++) for (let b = 1; b < n[1] - 1; b++) for (let a = 1; a < n[0] - 1; a++) {
    const o = a + b * sy + c * sz, inside = grid[o] < 0;
    if (inside !== grid[o + sx] < 0) quad(cell[o - sy - sz], cell[o - sz], cell[o], cell[o - sy], !inside);
    if (inside !== grid[o + sy] < 0) quad(cell[o - sz - sx], cell[o - sx], cell[o], cell[o - sz], !inside);
    if (inside !== grid[o + sz] < 0) quad(cell[o - sx - sy], cell[o - sy], cell[o], cell[o - sx], !inside);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  return g;
}

/** Moves a shape so its lowest point sits exactly at height 0. */
export function rest(geometry) {
  geometry.computeBoundingBox();
  geometry.translate(0, -geometry.boundingBox.min.y, 0);
  return geometry;
}

export function tinted(geometry, hex) {
  const c = rgb(hex), n = geometry.attributes.position.count, a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) a.set(c, i * 3);
  geometry.setAttribute('color', new THREE.BufferAttribute(a, 3));
  return geometry;
}

export function roundBox(w, h, d, r = 0.05, s = 3) {
  const g = new THREE.BoxGeometry(w, h, d, s, s, s), p = g.attributes.position, nr = g.attributes.normal;
  const v = new THREE.Vector3(), core = new THREE.Vector3();
  const half = [w / 2, h / 2, d / 2];
  // Pull the inner grid lines out to the edge so that all the bend happens in the rounding.
  const spread = (x, H) => {
    const t = x / H;
    if (Math.abs(t) > 0.999) return x;
    return Math.sign(t) * (H - r) * (Math.abs(t) < 1e-6 ? 0 : 1);
  };
  for (let i = 0; i < p.count; i++) {
    v.set(spread(p.getX(i), half[0]), spread(p.getY(i), half[1]), spread(p.getZ(i), half[2]));
    core.set(clamp(v.x, -half[0] + r, half[0] - r), clamp(v.y, -half[1] + r, half[1] - r), clamp(v.z, -half[2] + r, half[2] - r));
    v.sub(core);
    if (v.lengthSq() < 1e-12) v.set(nr.getX(i), nr.getY(i), nr.getZ(i));
    v.normalize();
    nr.setXYZ(i, v.x, v.y, v.z);
    p.setXYZ(i, core.x + v.x * r, core.y + v.y * r, core.z + v.z * r);
  }
  return g;
}

/** A skin around a moving line of points: tails, arms, scarves, eels. */
export class Tube {
  constructor({ n, m = 10, wide, tall = wide, tint, material, upright = false, ridge, flat = false, name }) {
    Object.assign(this, { n, m, wide, tall, upright, ridge, flat });
    const g = new THREE.BufferGeometry(), count = n * (m + 1);
    this.pos = new Float32Array(count * 3);
    this.nor = new Float32Array(count * 3);
    const col = new Float32Array(count * 3), uv = new Float32Array(count * 2), idx = [];
    for (let i = 0; i < n; i++) for (let j = 0; j <= m; j++) {
      const o = i * (m + 1) + j;
      col.set(tint(i / (n - 1), (j / m) * TAU, i), o * 3);
      uv.set([j / m, i / (n - 1)], o * 2);
      if (i < n - 1 && j < m) { const a = o, b = o + 1, c = o + m + 1, d = c + 1; idx.push(a, b, c, b, d, c); }
    }
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('normal', new THREE.BufferAttribute(this.nor, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    g.setIndex(idx);
    this.mesh = new THREE.Mesh(g, material);
    this.mesh.name = name;
    g.boundingSphere = new THREE.Sphere();
    this.mesh.castShadow = this.mesh.receiveShadow = true;
    this.t = new THREE.Vector3(); this.a = new THREE.Vector3(); this.b = new THREE.Vector3(); this.v = new THREE.Vector3();
  }

  /** `across` is the direction the shape is wide in at its first point. */
  update(points, across, shown = this.n) {
    const { t, a, b, v, n, m } = this;
    a.copy(across);
    for (let i = 0; i < n; i++) {
      const k = Math.min(i, shown - 1), p = points[k];
      t.copy(points[Math.min(k + 1, shown - 1)]).sub(points[Math.max(k - 1, 0)]);
      if (t.lengthSq() < 1e-10) t.set(0, 0, 1);
      t.normalize();
      if (this.upright) a.set(t.z, 0, -t.x);
      a.addScaledVector(t, -a.dot(t));
      if (this.flat && p.y < 0.2) { a.y *= smooth(0.06, 0.2, p.y); a.normalize(); }   // lies flat when it reaches the floor
      if (a.lengthSq() < 1e-6) a.set(1, 0, 0).addScaledVector(t, -t.x);
      a.normalize();
      b.crossVectors(t, a);
      const u = i / (n - 1), closed = i >= shown ? 0 : 1;
      const w = Math.max(this.wide(u, i), 1e-4) * closed, h = Math.max(this.tall(u, i), 1e-4) * closed;
      for (let j = 0; j <= m; j++) {
        const ang = (j / m) * TAU, c = Math.cos(ang), s = Math.sin(ang), o = (i * (m + 1) + j) * 3;
        const extra = this.ridge && closed ? this.ridge(u, ang) : 0;
        v.copy(a).multiplyScalar(c * w).addScaledVector(b, s * (h + extra));
        this.pos[o] = p.x + v.x; this.pos[o + 1] = p.y + v.y; this.pos[o + 2] = p.z + v.z;
        v.copy(a).multiplyScalar(c * (h || 1)).addScaledVector(b, s * (w || 1)).normalize();
        this.nor[o] = v.x; this.nor[o + 1] = v.y; this.nor[o + 2] = v.z;
      }
    }
    const at = this.mesh.geometry.attributes;
    at.position.needsUpdate = at.normal.needsUpdate = true;
    const s = this.mesh.geometry.boundingSphere; s.center.copy(points[0]); s.radius = 0;
    for (const p of points) s.radius = Math.max(s.radius, s.center.distanceTo(p));
    s.radius += 0.5;
  }
}

// ---- Materials ----

/** Vertex-coloured skin with fine surface grain and a rim of light so it reads against the floor. */
export function skin({ rough = 0.75, metal = 0, grain = 0, grainScale = 30, stretch = 1, rim = 0.25, rimHex = '#9fd0ff', coat = 0, sheen = 0, env = 1, side = THREE.FrontSide, white, glow = false } = {}) {
  const M = coat || sheen ? THREE.MeshPhysicalMaterial : THREE.MeshStandardMaterial;
  const m = new M({ vertexColors: !white, roughness: rough, metalness: metal, side, envMapIntensity: env });
  if (white) m.color.set(white);
  if (coat) { m.clearcoat = coat; m.clearcoatRoughness = 0.15; }
  if (sheen) { m.sheen = sheen; m.sheenRoughness = 0.5; m.sheenColor.set('#8f9bb0'); }
  const [r, g, b] = rgb(rimHex);
  m.userData.flash = { value: 0 };
  m.onBeforeCompile = (s) => {
    s.uniforms.uFlash = m.userData.flash;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vObj;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvObj = position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vObj; uniform float uFlash;
      float gh(vec3 p){ p = fract(p * .3183099 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
      float gn(vec3 x){ vec3 i = floor(x), f = fract(x); f = f*f*(3.-2.*f);
        return mix(mix(mix(gh(i), gh(i+vec3(1,0,0)), f.x), mix(gh(i+vec3(0,1,0)), gh(i+vec3(1,1,0)), f.x), f.y),
                   mix(mix(gh(i+vec3(0,0,1)), gh(i+vec3(1,0,1)), f.x), mix(gh(i+vec3(0,1,1)), gh(i+vec3(1,1,1)), f.x), f.y), f.z); }`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      ${grain ? `{ vec3 gp = vObj * vec3(1., ${(1 / stretch).toFixed(3)}, 1.) * ${grainScale.toFixed(1)};
        float g0 = gn(gp) + .5 * gn(gp * 2.1);
        vec3 dx = dFdx(-vViewPosition), dy = dFdy(-vViewPosition);
        float hx = dFdx(g0), hy = dFdy(g0);
        vec3 r1 = cross(dy, normal), r2 = cross(normal, dx);
        float det = dot(dx, r1);
        vec3 gr = sign(det) * (hx * r1 + hy * r2) * ${(grain / grainScale).toFixed(5)};
        normal = normalize(abs(det) * normal - gr);
        diffuseColor.rgb *= .93 + .1 * g0; }` : ''}`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      { float f = pow(1. - clamp(dot(normal, normalize(vViewPosition)), 0., 1.), 3.);
        totalEmissiveRadiance += vec3(${r.toFixed(3)}, ${g.toFixed(3)}, ${b.toFixed(3)}) * f * ${(rim * 0.42).toFixed(3)} + vec3(1., .85, .6) * uFlash; }
      ${glow ? '{ float g = max(vColor.r, max(vColor.g, vColor.b)); if (g > 1.02) { totalEmissiveRadiance += vColor.rgb * smoothstep(1., 1.6, g) * .62; diffuseColor.rgb *= .3; } }' : ''}`);
  };
  m.customProgramCacheKey = () => ['skin', grain, grainScale, stretch, rim, rimHex, glow].join();
  return m;
}

/** Small repeating height pattern of knitted stitches. */
export function knitTexture() {
  const S = 32, d = new Uint8Array(S * S * 4);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const u = x / S, v = y / S, arm = Math.abs(u - 0.5) * 2;
    const strand = Math.pow(Math.abs(Math.sin((v + arm * 0.45) * Math.PI * 2)), 0.6) * Math.pow(Math.sin(Math.min(1, arm * 1.02) * Math.PI), 0.5);
    const c = Math.round(255 * clamp(strand));
    d.set([c, c, c, 255], (y * S + x) * 4);
  }
  const t = new THREE.DataTexture(d, S, S);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.needsUpdate = true;
  return t;
}

export function mesh(geometry, material, name, cast = true) {
  const m = new THREE.Mesh(geometry, material);
  m.name = name;
  m.castShadow = cast;
  m.receiveShadow = true;
  return m;
}
export const group = (name, ...children) => {
  const g = new THREE.Group();
  g.name = name;
  if (children.length) g.add(...children);
  return g;
};

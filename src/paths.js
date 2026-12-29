// Finds the way round boxes. A room is a small grid, flooded outwards from the spot somebody wants to reach.
import { ROOMS, FRONT } from './market.js';

const S = 0.5, NEAR = [[1, 0, 2], [-1, 0, 2], [0, 1, 2], [0, -1, 2], [1, 1, 3], [1, -1, 3], [-1, 1, 3], [-1, -1, 3]];

export class Paths {
  constructor(market) { this.market = market; this.grids = new Map(); this.floods = new Map(); }
  /** Where a round thing of this size fits. Lifting a grate or opening a door makes a new grid. */
  grid(room, r) {
    const m = this.market, key = `${room} ${r} ${m.solids.reduce((n, b, i) => (b.low || b.door ? (n * 2 + (b.off ? 1 : 0)) % 999983 : n), 1)}`;
    let g = this.grids.get(key); if (g) return g;
    const { x0, x1, back } = ROOMS[room], w = Math.ceil((x1 - x0) / S), h = Math.ceil((FRONT - back) / S), open = new Uint8Array(w * h);
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const x = x0 + (i + 0.5) * S, z = back + (j + 0.5) * S; open[j * w + i] = x - x0 > r && x1 - x > r && z - back > r && FRONT - z > r && m.gap(x, z) > r ? 1 : 0; }
    g = { key, x0, z0: back, w, h, open }; if (this.grids.size > 40) this.grids.clear(); this.grids.set(key, g); return g;
  }
  /** The open cell nearest to a point. */
  cell(g, x, z, ok = (c) => g.open[c]) {
    const i0 = Math.floor((x - g.x0) / S), j0 = Math.floor((z - g.z0) / S); let best = -1, d0 = 1e9;
    for (let j = j0 - 3; j <= j0 + 3; j++) for (let i = i0 - 3; i <= i0 + 3; i++) {
      if (i < 0 || j < 0 || i >= g.w || j >= g.h || !ok(j * g.w + i)) continue;
      const d = Math.hypot(g.x0 + (i + 0.5) * S - x, g.z0 + (j + 0.5) * S - z); if (d < d0) { d0 = d; best = j * g.w + i; }
    }
    return best;
  }
  flood(g, goal) {
    const key = `${g.key} ${goal}`; let f = this.floods.get(key); if (f) return f;
    f = new Uint16Array(g.w * g.h).fill(65535); f[goal] = 0; const ring = [[goal], [], [], []];
    for (let d = 0, idle = 0; idle < 4; d++) {
      const list = ring[d % 4]; idle = list.length ? 0 : idle + 1; ring[d % 4] = [];
      for (const c of list) {
        if (f[c] !== d) continue; const i = c % g.w, j = (c - i) / g.w;
        for (const [a, b, n] of NEAR) {
          const x = i + a, z = j + b, q = z * g.w + x; if (x < 0 || z < 0 || x >= g.w || z >= g.h || !g.open[q] || (n === 3 && !(g.open[c + a] && g.open[c + b * g.w]))) continue;
          if (d + n < f[q]) { f[q] = d + n; ring[(d + n) % 4].push(q); }
        }
      }
    }
    if (this.floods.size > 60) this.floods.clear(); this.floods.set(key, f); return f;
  }
  clear(ax, az, bx, bz, r) { const l = Math.hypot(bx - ax, bz - az), n = Math.ceil(l / 0.35); for (let i = 1; i <= n; i++) if (this.market.gap(ax + ((bx - ax) * i) / n, az + ((bz - az) * i) / n) < r) return false; return true; }
  /** Could a shot get from one to the other? */
  sight(a, b) { const l = Math.hypot(b.x - a.x, b.z - a.z), n = Math.ceil(l / 0.3); for (let i = 1; i < n; i++) if (this.market.collide({ x: a.x + ((b.x - a.x) * i) / n, z: a.z + ((b.z - a.z) * i) / n }, 0.1, { low: false })) return false; return true; }
  /** Which way to walk now to get from one point to another: a unit direction, or null if there is no way. */
  way(from, to, r, only) {
    const room = this.market.zone;
    for (const size of only ? [r] : [r + 0.05, r * 0.8]) {
      const R = Math.round(size * 10) / 10, g = this.grid(room, R), goal = this.cell(g, to.x, to.z); if (goal < 0) continue;
      if (only && Math.hypot(g.x0 + ((goal % g.w) + 0.5) * S - to.x, g.z0 + (Math.floor(goal / g.w) + 0.5) * S - to.z) > 0.8) return null;      // it would end short of there
      const f = this.flood(g, goal); let c = this.cell(g, from.x, from.z, (q) => f[q] < 65535); if (c < 0) continue;
      const at = (q) => [g.x0 + ((q % g.w) + 0.5) * S, g.z0 + (Math.floor(q / g.w) + 0.5) * S]; let aim = at(c);
      // Look a few cells ahead, as far as there is a straight line to it.
      for (let k = 0; k < 7 && f[c] > 0; k++) {
        const i = c % g.w, j = (c - i) / g.w; let next = c;
        for (const [a, b, n] of NEAR) { const x = i + a, z = j + b, q = z * g.w + x; if (x >= 0 && z >= 0 && x < g.w && z < g.h && f[q] < f[next] && (n === 2 || (g.open[c + a] && g.open[c + b * g.w]))) next = q; }
        if (next === c) break; c = next; const p = at(c); if (k > 0 && !this.clear(from.x, from.z, p[0], p[1], R * 0.9)) break; aim = p;
      }
      const dx = aim[0] - from.x, dz = aim[1] - from.z, l = Math.hypot(dx, dz); if (l > 0.05) return [dx / l, dz / l];
    }
    return null;
  }
}

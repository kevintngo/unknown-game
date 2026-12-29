// Plays the game on its own: used for the clearance check and for ?auto in the browser.
import { clamp } from '../src/lib.js';
import { ROOMS } from '../src/market.js';

export class Autopilot {
  constructor(game, { brave = false } = {}) { this.game = game; this.brave = brave; this.t = 0; this.spin = 1; this.aim = 0; }
  read(dt) {
    const g = this.game, p = g.player.pos;
    this.t += dt;
    if (g.over) return { mx: 0, mz: 0, ax: 0, az: 0, fire: false, again: g.overT > 4 };
    let near = null, d0 = 1e9, mx = 0, mz = 0;
    for (const f of g.foes) {
      if (!f.alive || f.state === 'wait' || f.kind === 'boss') continue;
      const dx = f.pos.x - p.x, dz = f.pos.z - p.z, d = Math.hypot(dx, dz) - f.r;
      if (d < d0) { d0 = d; near = f; }
      const w = clamp((4.6 - d) / 3) * (this.brave ? 0.2 : 1.6); mx -= (dx / (d + f.r || 1)) * w; mz -= (dz / (d + f.r || 1)) * w;
    }
    for (const b of g.pearls) { const dx = b.x - p.x, dz = b.z - p.z, d = Math.hypot(dx, dz) || 1; if (d < 3 && !this.brave) { mx += (b.vz / 6) * (1 - d / 3) * 1.6; mz -= (b.vx / 6) * (1 - d / 3) * 1.6; } }
    const mid = ROOMS[g.room].mid, boss = g.boss?.alive ? g.boss : null;
    if (g.wayOut) { const x = p.x - mid; if (x < 11.5) { const w = g.paths.way(p, { x: mid + 12.5, z: 1.7 }, 0.72); if (w) return { mx: w[0], mz: w[1], ax: w[0], az: w[1], fire: false, again: false }; } return { mx: x < 11.5 && Math.abs(p.z - 1.7) > 1 ? clamp(11 - x, -1, 1) : 1, mz: clamp((1.7 - p.z) * 1.4, -1, 1), ax: 1, az: 0, fire: false, again: false }; }
    if (boss && !near) near = { pos: { x: boss.pos.x, z: -6.6 } }, d0 = 5;
    if (boss) for (const h of boss.hands) { const dx = h.at.x - p.x, dz = h.at.z - p.z, d = Math.hypot(dx, dz) || 1; if (d < 3.4 && !this.brave) { mx -= (dx / d) * (3.4 - d); mz -= (dz / d) * (3.4 - d); } }
    if (boss?.pull > 0) mz += 2;
    if (g.yarn && !near) { const w = g.paths.way(p, g.yarn, 0.72); if (w) { mx += w[0] * 3; mz += w[1] * 3; } }
    // Nothing to shoot from here: go and find it
    if (near && near.r && (d0 > 8.5 || (d0 > 0.6 && !g.paths.sight(p, near.pos)))) { const w = g.paths.way(p, near.pos, 0.72); if (w) { mx = mx * 0.4 + w[0] * 1.6; mz = mz * 0.4 + w[1] * 1.6; } }
    if (Math.sin(this.t * 0.37) > 0.93) this.spin = -this.spin;
    mx += (-p.z * 0.16 * this.spin) - (p.x - mid) * 0.1; mz += ((p.x - mid) * 0.16 * this.spin) - p.z * 0.14;
    const l = Math.hypot(mx, mz); if (l > 1) { mx /= l; mz /= l; }
    const ax = near ? near.pos.x - p.x : mx, az = near ? near.pos.z - p.z : mz;
    return { mx, mz, ax, az, fire: !!near && d0 < 11, again: false };
  }
}

// Plays the game on its own: used for the clearance check and for ?auto in the browser.
import { clamp } from '../src/lib.js';

export class Autopilot {
  constructor(game, { brave = false } = {}) { this.game = game; this.brave = brave; this.t = 0; this.spin = 1; this.aim = 0; }
  read(dt) {
    const g = this.game, p = g.player.pos;
    this.t += dt;
    if (g.over) return { mx: 0, mz: 0, ax: 0, az: 0, fire: false, again: g.overT > 4 };
    let near = null, d0 = 1e9, mx = 0, mz = 0;
    for (const f of g.foes) {
      if (!f.alive || (f.kind === 'eel' && f.state === 'wait')) continue;
      const dx = f.pos.x - p.x, dz = f.pos.z - p.z, d = Math.hypot(dx, dz) - f.r;
      if (d < d0) { d0 = d; near = f; }
      const w = clamp((4.6 - d) / 3) * (this.brave ? 0.2 : 1.6); mx -= (dx / (d + f.r || 1)) * w; mz -= (dz / (d + f.r || 1)) * w;
    }
    for (const b of g.pearls) { const dx = b.x - p.x, dz = b.z - p.z, d = Math.hypot(dx, dz) || 1; if (d < 3 && !this.brave) { mx += (b.vz / 6) * (1 - d / 3) * 1.6; mz -= (b.vx / 6) * (1 - d / 3) * 1.6; } }
    if (g.yarn && !near) { mx += g.yarn.x - p.x; mz += g.yarn.z - p.z; }
    if (Math.sin(this.t * 0.37) > 0.93) this.spin = -this.spin;
    mx += (-p.z * 0.16 * this.spin) - p.x * 0.1; mz += (p.x * 0.16 * this.spin) - p.z * 0.14;
    const l = Math.hypot(mx, mz); if (l > 1) { mx /= l; mz /= l; }
    const ax = near ? near.pos.x - p.x : mx, az = near ? near.pos.z - p.z : mz;
    return { mx, mz, ax, az, fire: !!near && d0 < 11, again: false };
  }
}

// Keyboard and mouse, two thumbs, or a gamepad: move, aim, shoot.
import * as THREE from 'three';
import { clamp } from './lib.js';

export class Input {
  constructor(canvas) {
    this.keys = new Set(); this.pointer = { x: 0.3, y: 0.1, down: false }; this.again = false; this.mode = matchMedia('(pointer: coarse)').matches ? 'touch' : 'mouse';
    this.sticks = [null, null]; this.p = new THREE.Vector3(); this.aim = { x: 0.5, z: 0.8 };
    this.rings = [0, 1].map(() => { const r = document.createElement('div'); r.className = 'thumb'; r.append(document.createElement('i')); document.body.append(r); return r; });
    const used = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'Enter']);
    addEventListener('keydown', (e) => { if (e.metaKey || e.ctrlKey || e.altKey) return; if (used.has(e.code)) e.preventDefault(); if (!e.repeat && (e.code === 'Space' || e.code === 'Enter')) this.again = true; this.keys.add(e.code); this.onAny?.(); });
    addEventListener('keyup', (e) => this.keys.delete(e.code));
    addEventListener('blur', () => { this.keys.clear(); this.pointer.down = false; this.lift(0); this.lift(1); });
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    const at = (e) => { this.pointer.x = (e.clientX / innerWidth) * 2 - 1; this.pointer.y = 1 - (e.clientY / innerHeight) * 2; };
    canvas.addEventListener('pointerdown', (e) => {
      this.onAny?.(); this.again = true;
      if (e.pointerType === 'touch') {
        this.mode = 'touch'; const i = e.clientX < innerWidth / 2 ? 0 : 1;
        if (this.sticks[i]) return;
        this.sticks[i] = { id: e.pointerId, x0: e.clientX, y0: e.clientY, x: 0, y: 0 }; this.show(i);
      } else { this.mode = 'mouse'; at(e); if (e.button === 0) this.pointer.down = true; }
      canvas.setPointerCapture?.(e.pointerId);
    });
    canvas.addEventListener('pointermove', (e) => {
      if (e.pointerType !== 'touch') { this.mode = 'mouse'; at(e); return; }
      const i = this.sticks.findIndex((s) => s?.id === e.pointerId); if (i < 0) return;
      const s = this.sticks[i], R = 56; let dx = e.clientX - s.x0, dy = e.clientY - s.y0; const l = Math.hypot(dx, dy);
      if (l > R) { s.x0 += dx * (1 - R / l); s.y0 += dy * (1 - R / l); dx *= R / l; dy *= R / l; }
      s.x = dx / R; s.y = dy / R; this.show(i);
    });
    const up = (e) => { if (e.pointerType !== 'touch') { this.pointer.down = false; return; } const i = this.sticks.findIndex((s) => s?.id === e.pointerId); if (i >= 0) this.lift(i); };
    canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up);
  }
  show(i) { const s = this.sticks[i], r = this.rings[i]; r.classList.add('on'); r.style.translate = `${s.x0}px ${s.y0}px`; r.firstChild.style.translate = `${s.x * 34}px ${s.y * 34}px`; }
  lift(i) { this.sticks[i] = null; this.rings[i].classList.remove('on'); }

  read(view, game) {
    const k = this.keys, has = (...c) => c.some((x) => k.has(x)), pl = game.player.pos;
    let mx = (has('KeyD', 'ArrowRight') ? 1 : 0) - (has('KeyA', 'ArrowLeft') ? 1 : 0), mz = (has('KeyS', 'ArrowDown') ? 1 : 0) - (has('KeyW', 'ArrowUp') ? 1 : 0), fire = this.pointer.down || k.has('Space');
    const [a, b] = this.sticks;
    if (a && Math.hypot(a.x, a.y) > 0.14) { mx = a.x * 1.15; mz = a.y * 1.15; }
    const pad = navigator.getGamepads?.().find((g) => g && g.connected);
    let turned = false;
    if (pad) {
      const [lx, ly, rx, ry] = pad.axes, dead = 0.2;
      if (Math.hypot(lx, ly) > dead) { mx = lx; mz = ly; this.mode = 'pad'; }
      if (Math.hypot(rx, ry) > 0.35) { this.aim = { x: rx, z: ry }; turned = true; this.mode = 'pad'; }
      if (this.mode === 'pad') { fire ||= turned || pad.buttons[7]?.pressed || pad.buttons[5]?.pressed; }
      const go = pad.buttons[0]?.pressed || pad.buttons[9]?.pressed; if (go && !this.padGo) { this.again = true; this.onAny?.(); } this.padGo = go;
    }
    if (this.mode === 'touch') {
      if (b && Math.hypot(b.x, b.y) > 0.22) { this.aim = this.assist(game, b.x, b.y); fire = true; } else if (Math.hypot(mx, mz) > 0.2 && !b) this.aim = { x: mx, z: mz };
      else if (b) { const n = this.nearest(game); if (n) this.aim = { x: n.pos.x - pl.x, z: n.pos.z - pl.z }; fire = true; }
    } else if (this.mode === 'mouse') { view.aimPoint(this.pointer.x, this.pointer.y, this.p); const x = this.p.x - pl.x, z = this.p.z - pl.z; if (Math.hypot(x, z) > 0.45) this.aim = { x, z }; }
    else if (this.mode === 'pad' && turned) this.aim = this.assist(game, this.aim.x, this.aim.z);
    const again = this.again; this.again = false;
    return { mx: clamp(mx, -1, 1), mz: clamp(mz, -1, 1), ax: this.aim.x, az: this.aim.z, fire, again };
  }
  nearest(game) { let best = null, d0 = 1e9; for (const f of game.foes) { if (!f.alive) continue; const d = Math.hypot(f.pos.x - game.player.pos.x, f.pos.z - game.player.pos.z); if (d < d0) { d0 = d; best = f; } } return best; }
  /** Thumbs are less exact than a mouse: lean towards a target that is nearly lined up. */
  assist(game, x, z) {
    const l = Math.hypot(x, z) || 1; let best = 0.955, out = { x, z };
    for (const f of game.foes) { if (!f.alive) continue; const dx = f.pos.x - game.player.pos.x, dz = f.pos.z - game.player.pos.z, d = Math.hypot(dx, dz) || 1, c = (dx * x + dz * z) / (d * l); if (c > best) { best = c; out = { x: dx, z: dz }; } }
    return out;
  }
}

import { Game } from './game.js';
import { LIVES } from './hero.js';
import { View } from './view.js';
import { Input } from './input.js';
import { Sound } from './sound.js';

const canvas = document.getElementById('game'), hint = document.getElementById('hint'), query = new URLSearchParams(location.search);
const keep = { get: () => { try { return Number(localStorage.getItem('unknown-game-best')) || 0; } catch { return 0; } }, set: (n) => { try { localStorage.setItem('unknown-game-best', n); } catch { /* private window */ } } };
const sound = new Sound();

function begin() {
  const small = matchMedia('(pointer: coarse)').matches && Math.min(screen.width, screen.height) < 900;
  const game = new Game({ best: keep.get(), saveBest: keep.set, sound: (name, pan, power) => sound.play(name, pan, power) });
  const view = new View(game, canvas, { small, calm: matchMedia('(prefers-reduced-motion: reduce)').matches });
  const input = new Input(canvas);
  let pilot = null, last = performance.now(), hinted = '';
  input.onAny = () => sound.start();
  addEventListener('resize', () => view.resize());
  addEventListener('keydown', (e) => { if (e.code === 'KeyM' && !e.repeat) sound.mute(); });
  const from = Number(query.get('room')); if (from > 0 && from < 4) game.reset(from);   // ?room=1, 2 or 3 starts further on
  if (query.has('auto')) import('../tools/autopilot.js').then((m) => { pilot = new m.Autopilot(game); });

  // Three hearts, half a heart to a hit. A torn one wears a plaster until some yarn turns up.
  const row = document.getElementById('hearts'), pattern = document.getElementById('heart').content.firstElementChild;
  const hearts = [0, 1, 2].map(() => { const h = pattern.cloneNode(true); row.append(h); return h; }); let shown = LIVES;
  const beat = () => {
    if (game.lives === shown) return;
    hearts.forEach((h, i) => {
      const now = Math.max(0, Math.min(2, game.lives - i * 2)), was = Math.max(0, Math.min(2, shown - i * 2));
      h.classList.toggle('half', now === 1); h.classList.toggle('none', now === 0); h.classList.remove('hit', 'knit');
      if (now !== was) { void h.getBoundingClientRect(); h.classList.add(now < was ? 'hit' : 'knit'); }
    });
    shown = game.lives; row.setAttribute('aria-label', `${shown / 2} of 3 hearts`);
  };
  const tell = () => {
    beat();
    const touch = input.mode === 'touch', pad = input.mode === 'pad';
    const text = game.over ? (game.overT > 1.6 ? (touch ? 'Tap to go again' : pad ? 'Press A to go again' : 'Click to go again') : '')
      : game.wayOut && game.wayT > 5 && game.market.zone === game.room ? 'The shutter on the right is open'
      : game.moved > 0.6 && game.fired > 2 ? '' : touch ? 'Left thumb to run, right thumb to shoot' : pad ? 'Left stick to run, right stick to shoot' : 'WASD to run, hold the mouse button to shoot';
    if (text !== hinted) { hinted = text; if (text) hint.textContent = text; hint.classList.toggle('on', !!text); }
  };
  // How the fight is going, for the band: more of it joins in as a room gets harder.
  const mood = () => {
    const boss = game.boss, awake = !!boss && !(boss.state === 'wake' && boss.t < 2.5) && boss.alive, busy = game.foes.some((f) => f.alive);
    return { zone: game.market.zone, heat: busy ? 0.45 + 0.17 * ((game.wave - 1) % 4) : 0.12, boss: awake, phase: boss?.phase ?? 0, over: game.over, won: game.won, overT: game.overT };
  };
  const advance = (dt) => {
    const i = pilot ? pilot.read(dt) : input.read(view, game), n = dt > 1 / 55 ? 2 : 1;
    for (let k = 0; k < n; k++) { game.step(dt / n, i); i.again = false; }
    view.update(dt); tell(); sound.mood(mood());
  };
  const frame = (now) => {
    const ms = now - last; last = now;
    if (!window.__hold) { advance(Math.min(ms / 1000, 1 / 24)); view.pace(ms); view.draw(); }
    requestAnimationFrame(frame);
  };
  advance(1 / 60); view.draw();
  document.body.classList.add('ready');
  requestAnimationFrame((t) => { last = t; frame(t); });
  if (query.has('debug')) window.__play = { game, view, input, sound, mood, advance, draw: () => view.draw() };
}

try { begin(); } catch (error) {
  console.error(error);
  hint.textContent = 'This game needs a browser with WebGL 2 turned on.';
  hint.classList.add('on'); document.body.classList.add('ready');
}

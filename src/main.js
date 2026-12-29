import { Game } from './game.js';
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
  if (query.has('auto')) import('../tools/autopilot.js').then((m) => { pilot = new m.Autopilot(game); });

  const tell = () => {
    const touch = input.mode === 'touch', pad = input.mode === 'pad';
    const text = game.over ? (game.overT > 1.6 ? (touch ? 'Tap to go again' : pad ? 'Press A to go again' : 'Click to go again') : '')
      : game.moved > 0.6 && game.fired > 2 ? '' : touch ? 'Left thumb to run, right thumb to shoot' : pad ? 'Left stick to run, right stick to shoot' : 'WASD to run, hold the mouse button to shoot';
    if (text !== hinted) { hinted = text; if (text) hint.textContent = text; hint.classList.toggle('on', !!text); }
  };
  const advance = (dt) => {
    const i = pilot ? pilot.read(dt) : input.read(view, game), n = dt > 1 / 55 ? 2 : 1;
    for (let k = 0; k < n; k++) { game.step(dt / n, i); i.again = false; }
    view.update(dt); tell();
  };
  const frame = (now) => {
    const ms = now - last; last = now;
    if (!window.__hold) { advance(Math.min(ms / 1000, 1 / 24)); view.pace(ms); view.draw(); }
    requestAnimationFrame(frame);
  };
  advance(1 / 60); view.draw();
  document.body.classList.add('ready');
  requestAnimationFrame((t) => { last = t; frame(t); });
  if (query.has('debug')) window.__play = { game, view, input, advance, draw: () => view.draw() };
}

try { begin(); } catch (error) {
  console.error(error);
  hint.textContent = 'This game needs a browser with WebGL 2 turned on.';
  hint.classList.add('on'); document.body.classList.add('ready');
}

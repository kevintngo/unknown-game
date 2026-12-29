// For the clearance check: the real game, played by the autopilot, without a screen.
// tools/check.sh runs all the parts side by side; each is a short stretch of play.
import { Game } from '../src/game.js';
import { floorGeometry, ROOMS } from '../src/market.js';
import { reseed } from '../src/lib.js';
import { Autopilot } from './autopilot.js';

export const PARTS = {
  stacks: { wave: 1 }, puffers: { wave: 2 }, shield: { wave: 3 }, jumbo: { wave: 4 }, doorway: { wave: 4, through: 0.6 },
  crumbs: { wave: 5 }, belts: { wave: 7 }, hall: { wave: 8 }, peekers: { wave: 9 }, cold: { wave: 11 },
  boss: { wave: 13, seconds: 16 }, rage: { wave: 13, seconds: 14, skip: 4, hp: 38 }, beaten: { wave: 13, seconds: 11, skip: 3.4, hp: 1 }, sold: { wave: 2, over: 4 },
};
const roomOfWave = (n) => (n <= 4 ? 0 : n <= 8 ? 1 : n <= 12 ? 2 : 3);

export function build(THREE) {
  const name = process.env.PART ?? 'stacks', part = PARTS[name], room = roomOfWave(part.wave), seconds = part.seconds ?? 10;
  reseed(7 + part.wave);
  const game = new Game(), pilot = new Autopilot(game), floors = ROOMS.map((_, i) => { const f = new THREE.Mesh(floorGeometry(i), new THREE.MeshStandardMaterial()); f.name = `floor-${i}`; game.scene.add(f); return f; });
  game.reset(room);
  Object.assign(game, { started: true, wave: part.wave - 1, pause: 0.1 });
  if (part.through) { game.wave = 4; game.player.pos.set(11, 0, 1.7); game.hero.reset(11, 1.7); }
  let t = 0;
  const step = (dt) => {
    t += dt;
    if (!part.over && !game.over) game.lives = game.hero.lives = 6;
    if (part.over && t > part.over && !game.over) { game.player.safe = 0; game.lives = game.hero.lives = 1; game.hurt(1, 0.3); }
    game.step(dt, pilot.read(dt));
    floors.forEach((f, i) => { f.visible = game.market.rooms[i].group.visible; });
  };
  for (let k = 0; k < (part.skip ?? 0) * 60; k++) step(1 / 60);
  if (part.hp && game.boss) { game.boss.hp = part.hp; if (part.hp === 1) game.boss.lose(1); }
  return { scene: game.scene, duration: seconds, step };
}

// For the clearance check: the real game, played by the autopilot, without a screen.
// tools/check.sh runs all the parts side by side; each is a short stretch of play.
import { Game } from '../src/game.js';
import { floorGeometry } from '../src/market.js';
import { reseed } from '../src/lib.js';
import { Autopilot } from './autopilot.js';

const PARTS = {
  whelks: { wave: 1 }, puffers: { wave: 2 }, eel: { wave: 3 }, scallops: { wave: 4 }, jumbo: { wave: 5 }, crowd: { wave: 9 }, sold: { wave: 2, over: 4 },
};

export function build(THREE) {
  const name = process.env.PART ?? 'whelks', part = PARTS[name], seconds = 10;
  reseed(7 + part.wave);
  const game = new Game(), pilot = new Autopilot(game);
  const floor = new THREE.Mesh(floorGeometry(), new THREE.MeshStandardMaterial());
  floor.name = 'floor';
  game.scene.add(floor);
  Object.assign(game, { started: true, wave: part.wave - 1, pause: 0.1 });
  let t = 0;
  return {
    scene: game.scene, duration: seconds,
    step(dt) {
      t += dt;
      if (part.over && t > part.over && !game.over) { game.player.safe = 0; game.lives = game.hero.lives = 1; game.hurt(1, 0.3); }
      game.step(dt, pilot.read(dt));
    },
  };
}

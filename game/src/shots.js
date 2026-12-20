// shots.js — deterministic scenes behind ?shot=<name>, so the game can be photographed honestly.

import { TILE, TUNING, PALETTE, VIEW_W, VIEW_H } from './config.js';

// Every scene builds the seed-7 undercroft and stages one honest frame of play.
export function applyShot(game, name) {
  const maker = SHOTS[name];
  if (!maker) return false;
  maker(game);
  game.state = maker.state ?? game.state;
  return true;
}

function placePlayerAt(game, tx, ty, aim) {
  const { player } = game;
  player.x = tx * TILE + TILE / 2;
  player.y = ty * TILE + TILE / 2;
  player.aim = aim;
  player.vx = player.vy = 0;
  player.noise = 0;
}

function faceNearestOpen(game, fromTx, fromTy) {
  // Aim along the freest direction, so a staged frame never stares into a wall.
  const world = game.world;
  const dirs = [[1, 0], [0, 1], [-1, 0], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
  let best = 0, bestRun = -1;
  for (let i = 0; i < dirs.length; i++) {
    let run = 0;
    while (run < 8) {
      const tx = fromTx + dirs[i][0] * (run + 1);
      const ty = fromTy + dirs[i][1] * (run + 1);
      if (!world.grid[ty * world.cols + tx]) break;
      run++;
    }
    if (run > bestRun) { bestRun = run; best = Math.atan2(dirs[i][1], dirs[i][0]); }
  }
  return best;
}

const SHOTS = {
  // The title frame.
  start: {
    state: 'title',
    make(game) { /* attract mode draws over a dark frame */ },
  },

  // Cover frame: torch beam at a junction, the thing at the cone's very edge.
  play: {
    state: 'playing',
    make(game) {
      const { world, player, creature, pickups } = game;
      // A junction: walk the corridors for a spot with open floor on three sides.
      const spot = findJunction(world);
      placePlayerAt(game, spot.tx, spot.ty, faceNearestOpen(game, spot.tx, spot.ty));
      player.torchOn = true;
      player.battery = 62;
      player.hp = 2;
      game.fusesCarried = 1;
      game.elapsed = 94;
      // Stage the creature just at the beam's rim, three tiles out, half seen.
      const rim = player.aim + TUNING.torchHalfAngle * 0.82;
      creature.x = player.x + Math.cos(rim) * TUNING.torchRange * 0.94;
      creature.y = player.y + Math.sin(rim) * TUNING.torchRange * 0.94;
      creature.state = 'stalk';
      // Pull one unclaimed fuse and a battery into frame for the readouts to explain.
      const fuse = pickups.fuses.find(f => !f.taken);
      if (fuse) {
        const fd = 4.5 * TILE;
        fuse.x = player.x + Math.cos(player.aim + 0.5) * fd;
        fuse.y = player.y + Math.sin(player.aim + 0.5) * fd;
      }
      const cell = pickups.batteries.find(b => !b.taken);
      if (cell) {
        cell.x = player.x + Math.cos(player.aim - 0.6) * 2.4 * TILE;
        cell.y = player.y + Math.sin(player.aim - 0.6) * 2.4 * TILE;
      }
      game.breakerFrame = false;
    },
  },

  // The stalk frame: torch off, only its eyes hold the dark.
  stalk: {
    state: 'playing',
    make(game) {
      const { player, creature } = game;
      const spot = findJunction(game.world);
      placePlayerAt(game, spot.tx, spot.ty, faceNearestOpen(game, spot.tx, spot.ty));
      player.torchOn = false;
      player.battery = 38;
      player.hp = 2;
      game.fusesCarried = 1;
      game.elapsed = 141;
      creature.x = player.x + Math.cos(player.aim) * 3.2 * TILE;
      creature.y = player.y + Math.sin(player.aim) * 3.2 * TILE;
      creature.state = 'hunt';
      creature.blink = 2;   // eyes open for the frame
    },
  },

  // The death frame: its verdict.
  end: {
    state: 'dead',
    make(game) {
      game.player.hp = 0;
      game.elapsed = 213;
    },
  },

  // The escape frame: out, with the run's tally.
  escape: {
    state: 'escaped',
    make(game) {
      game.player.battery = 24;
      game.player.hp = 2;
      game.elapsed = 258;
    },
  },
};

// A corridor tile with three open sides makes the best staged junction.
function findJunction(world) {
  const at = (tx, ty) => world.grid[ty * world.cols + tx];
  for (let ty = 2; ty < world.rows - 2; ty++) {
    for (let tx = 2; tx < world.cols - 2; tx++) {
      if (!at(tx, ty)) continue;
      const open = [[1, 0], [-1, 0], [0, 1], [0, -1]].filter(([dx, dy]) => at(tx + dx, ty + dy)).length;
      if (open >= 3) return { tx, ty };
    }
  }
  return { tx: world.playerStart.x / TILE | 0, ty: world.playerStart.y / TILE | 0 };
}

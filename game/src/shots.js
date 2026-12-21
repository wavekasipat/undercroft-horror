// shots.js — deterministic scenes behind ?shot=<name>, so the game can be photographed honestly.

import { TILE, TUNING, PALETTE, VIEW_W, VIEW_H } from './config.js';
import { hasLineOfSight, inTorchCone } from './visibility.js';

// Every scene builds the seed-7 undercroft and stages one honest frame of play.
export function applyShot(game, name) {
  const maker = SHOTS[name];
  if (!maker) return false;
  maker.make(game);
  game.state = maker.state ?? game.state;
  return true;
}

// The camera zoom a shot asks for (the staged frames fill the frame with the beam).
export function shotZoom(name) {
  return (SHOTS[name] && SHOTS[name].zoom) ?? 1;
}

function placePlayerAt(game, tx, ty, aim) {
  const { player } = game;
  player.x = tx * TILE + TILE / 2;
  player.y = ty * TILE + TILE / 2;
  player.aim = aim;
  player.vx = player.vy = 0;
  player.noise = 0;
}

// The direction with the longest run of open floor from a tile.
function bestOpenAim(game, tx, ty) {
  const world = game.world;
  const dirs = [[1, 0], [0, 1], [-1, 0], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
  let best = 0, bestRun = -1;
  for (let i = 0; i < dirs.length; i++) {
    let run = 0;
    while (run < 10) {
      const nx = tx + dirs[i][0] * (run + 1);
      const ny = ty + dirs[i][1] * (run + 1);
      if (nx < 0 || ny < 0 || nx >= world.cols || ny >= world.rows || !world.grid[ny * world.cols + nx]) break;
      run++;
    }
    if (run > bestRun) { bestRun = run; best = Math.atan2(dirs[i][1], dirs[i][0]); }
  }
  return best;
}

// How far the floor stays open from a point along an angle, marching the grid.
function openDistance(world, x, y, angle, max) {
  for (let d = 6; d <= max; d += 6) {
    const px = x + Math.cos(angle) * d, py = y + Math.sin(angle) * d;
    const tx = (px / TILE) | 0, ty = (py / TILE) | 0;
    if (tx < 0 || ty < 0 || tx >= world.cols || ty >= world.rows || !world.grid[ty * world.cols + tx]) return d - 6;
  }
  return max;
}

function isFloorTile(world, px, py) {
  const tx = (px / TILE) | 0, ty = (py / TILE) | 0;
  if (tx < 0 || ty < 0 || tx >= world.cols || ty >= world.rows) return false;
  return world.grid[ty * world.cols + tx] === 1;
}

const SHOTS = {
  // The title frame.
  start: {
    state: 'title',
    make(game) { /* attract mode draws over a dark frame */ },
  },

  // Cover frame: the largest room, torch on, the thing half-lit in the beam. The camera
  // leans in (zoom 2.4) so the beam, the half-seen thing and the props fill the frame.
  play: {
    state: 'playing',
    zoom: 2.4,
    make(game) {
      const { world, player, creature, pickups } = game;
      // The biggest room gives the most props and the longest sightline.
      const room = world.rooms.reduce((a, b) => (b.w * b.h > a.w * a.h ? b : a));
      const tx = room.cx, ty = room.cy;
      const aim = bestOpenAim(game, tx, ty);
      placePlayerAt(game, tx, ty, aim);
      player.torchOn = true;
      player.battery = 62;
      player.hp = 2;
      game.fusesCarried = 1;
      game.elapsed = 94;
      // March the real open distance so everything staged sits inside the light.
      const open = openDistance(world, player.x, player.y, aim, TUNING.torchRange);
      // The largest distance where the thing is truly in the beam with a clear sightline.
      let stage = 60;
      for (let d = 150; d >= 60; d -= 10) {
        const cx = player.x + Math.cos(aim + 0.13) * d;
        const cy = player.y + Math.sin(aim + 0.13) * d;
        const lit = hasLineOfSight(world.walls, player.x, player.y, cx, cy) &&
          inTorchCone(player.x, player.y, aim, TUNING.torchHalfAngle, TUNING.torchRange, cx, cy) &&
          isFloorTile(world, cx, cy);
        if (lit) { stage = d; break; }
      }
      creature.x = player.x + Math.cos(aim + 0.13) * stage;
      creature.y = player.y + Math.sin(aim + 0.13) * stage;
      creature.state = 'stalk';
      const fuse = pickups.fuses.find(f => !f.taken);
      if (fuse) {
        fuse.x = player.x + Math.cos(aim - 0.28) * open * 0.45;
        fuse.y = player.y + Math.sin(aim - 0.28) * open * 0.45;
      }
      const cell = pickups.batteries.find(b => !b.taken);
      if (cell) {
        cell.x = player.x + Math.cos(aim + 0.5) * 92;
        cell.y = player.y + Math.sin(aim + 0.5) * 92;
      }
    },
  },

  // The stalk frame: torch off, the thing holds the dark just past the player's glow —
  // its eyes and the edge of its silhouette are all the dark gives up. Zoomed close.
  stalk: {
    state: 'playing',
    zoom: 2.6,
    make(game) {
      const { player, creature } = game;
      const room = game.world.rooms.reduce((a, b) => (b.w * b.h > a.w * a.h ? b : a));
      const aim = bestOpenAim(game, room.cx, room.cy);
      placePlayerAt(game, room.cx, room.cy, aim);
      player.torchOn = false;
      player.battery = 38;
      player.hp = 2;
      game.fusesCarried = 1;
      game.elapsed = 141;
      const open = openDistance(game.world, player.x, player.y, aim, 5.5 * TILE);
      const stalkAngle = aim + 0.20;   // just off the line of sight: half-seen, not shown
      // Close enough that the courier's own glow catches the rim of it — the dark keeps the rest.
      creature.x = player.x + Math.cos(stalkAngle) * Math.max(open * 0.34, 88);
      creature.y = player.y + Math.sin(stalkAngle) * Math.max(open * 0.34, 88);
      creature.state = 'hunt';
      creature.blink = 2;   // eyes open for the frame
      player.stagedSneak = true;   // holding breath: the whisper readout lives too
    },
  },

  // The death frame: its verdict.
  end: {
    state: 'dead',
    make(game) {
      game.player.hp = 0;
      game.elapsed = 213;
      game.hurtPulse = 0.85;   // the last hit still stings the edge of the frame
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

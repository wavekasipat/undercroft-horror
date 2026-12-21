// creature.js — the Warden: it lurks, stalks, hunts, and hates the light.

import { TILE, MAP_W, MAP_H, TUNING, PALETTE, ESCALATION } from './config.js';
import { hasLineOfSight, inTorchCone } from './visibility.js';
import { bfsPath } from './world.js';
import { makeNoise } from './rng.js';

const STATE = { LURK: 'lurk', STALK: 'stalk', HUNT: 'hunt', RECOIL: 'recoil' };

export class Creature {
  constructor(world) {
    this.x = world.creatureSpawn.x;
    this.y = world.creatureSpawn.y;
    this.state = STATE.LURK;
    this.fear = 0;
    this.recoilLeft = 0;
    this.stuckTime = 0;
    this.awayTime = 0;
    this.path = null;
    this.pathT = 0;
    this.sway = makeNoise(417);
    this.lastSeenSting = -99;
    this.blink = 0;
  }

  stage(fusesIn) {
    let cur = ESCALATION[0];
    for (const e of ESCALATION) if (fusesIn >= e.at) cur = e;
    return cur;
  }

  update(dt, game) {
    const { player } = game;
    const breaker = game.pickups.breaker;
    const stage = this.stage(breaker.fusesIn);
    const speed = (TUNING.creatureBaseSpeed * stage.speedMul) * (this.state === STATE.HUNT ? 1.35 : 1);
    const distToPlayer = Math.hypot(player.x - this.x, player.y - this.y);
    const los = hasLineOfSight(game.world.walls, this.x, this.y, player.x, player.y);
    const lit = player.torchOn && player.battery > 0 &&
      inTorchCone(player.x, player.y, player.aim, TUNING.torchHalfAngle, TUNING.torchRange, this.x, this.y) && los;

    // Fear rises while the beam holds it, melts in the dark.
    if (lit) this.fear = Math.min(1.4, this.fear + TUNING.creatureFearRate * dt);
    else this.fear = Math.max(0, this.fear - TUNING.creatureFearDecay * dt);
    if (this.fear >= 1 && this.state !== STATE.RECOIL) {
      this.state = STATE.RECOIL;
      this.recoilLeft = TUNING.creatureRecoilSec * stage.recoilMul;
    }
    if (this.recoilLeft > 0) this.recoilLeft -= dt;

    // First sight each encounter gets a sting.
    if (lit && los && game.tNow - this.lastSeenSting > 9) {
      this.lastSeenSting = game.tNow;
      game.audio.creatureSeen();
    }

    // State transitions: light drives it off, noise and sight draw it in.
    const heard = player.noise > 0 && distToPlayer < TUNING.noiseWalk * player.noise * stage.huntMul;
    const sees = los && distToPlayer < 9 * TILE && (lit || !player.torchOn || player.battery <= 0);
    if (this.state === STATE.RECOIL) {
      if (this.recoilLeft <= 0 && this.fear < 0.6) this.state = STATE.STALK;
    } else if (sees || (heard && distToPlayer < 8 * TILE)) {
      this.state = STATE.HUNT;
    } else if (this.state === STATE.HUNT && distToPlayer > 13 * TILE) {
      this.state = STATE.STALK;
    } else if (this.state === STATE.LURK && distToPlayer < 11 * TILE) {
      this.state = STATE.STALK;
    } else if (this.state === STATE.STALK && distToPlayer > 16 * TILE) {
      this.state = STATE.LURK;
    }

    // Where it wants to be.
    let targetX, targetY;
    if (this.state === STATE.RECOIL) {
      // Flee through the nearest dark: directly away, walls be damned (steering handles it).
      targetX = this.x + (this.x - player.x);
      targetY = this.y + (this.y - player.y);
    } else if (this.state === STATE.HUNT) {
      targetX = player.x; targetY = player.y;
    } else if (this.state === STATE.STALK) {
      // Circle the player at a distance, drifting closer each stage.
      const ring = (9 - stage.huntMul * 1.4) * TILE;
      const orbit = this.sway(game.tNow * 0.11) * Math.PI * 2;
      targetX = player.x + Math.cos(orbit) * ring;
      targetY = player.y + Math.sin(orbit) * ring;
    } else {
      // LURK: drift toward the breaker side of the map, near where the player must go.
      targetX = breaker.x + Math.cos(this.sway(game.tNow * 0.05) * 6) * 5 * TILE;
      targetY = breaker.y + Math.sin(this.sway(game.tNow * 0.05) * 6) * 5 * TILE;
    }

    // Direct steering first; when walls block it, fall back to a tile path.
    const before = { x: this.x, y: this.y };
    this.steer(dt, speed, targetX, targetY, game);
    const moved = Math.hypot(this.x - before.x, this.y - before.y);
    this.stuckTime = moved < speed * dt * 0.25 ? this.stuckTime + dt : 0;
    if (this.stuckTime > 1.2) {
      if (!this.path || this.pathT >= this.path.length) {
        this.path = bfsPath(game.world, this.x, this.y, targetX, targetY);
        this.pathT = 0;
      }
      if (this.path && this.pathT < this.path.length) {
        const node = this.path[this.pathT];
        this.steer(dt, speed, node.x, node.y, game);
        if (Math.hypot(this.x - node.x, this.y - node.y) < 8) this.pathT++;
      } else {
        this.stuckTime = 0;
      }
    }

    // Never let the pressure drop: relocate if it lingers too far away.
    if (distToPlayer > TUNING.creatureRelocDist) {
      this.awayTime += dt;
      if (this.awayTime > TUNING.creatureRelocSec) { this.relocate(game); this.awayTime = 0; }
    } else {
      this.awayTime = 0;
    }

    // The touch: one hit, then it drags itself back into the dark.
    if (distToPlayer < TUNING.creatureTouchRange && player.invuln <= 0) {
      game.hitPlayer(this);
    }
    if (game.shotMode) this.blink = 2;   // staged frames keep the eyes open
    this.blink = (this.blink + dt * (0.4 + this.sway(game.tNow * 0.7) * 0.5)) % 4;
  }

  steer(dt, speed, tx, ty, game) {
    const dx = tx - this.x, dy = ty - this.y;
    const d = Math.hypot(dx, dy) || 1;
    const step = speed * dt;
    const nx = this.x + (dx / d) * step;
    const ny = this.y + (dy / d) * step;
    if (isWalkable(game.world, nx, this.y)) this.x = nx;
    if (isWalkable(game.world, this.x, ny)) this.y = ny;
  }

  relocate(game) {
    // Drop it into a dark room 8-14 tiles out, so the hunt resumes from an angle.
    const candidates = game.world.rooms.filter(room => {
      const cx = room.cx * TILE + TILE / 2, cy = room.cy * TILE + TILE / 2;
      const d = Math.hypot(cx - game.player.x, cy - game.player.y);
      return d > 8 * TILE && d < 14 * TILE;
    });
    const room = candidates.length ? candidates[Math.floor(Math.random() * candidates.length)] : game.world.rooms[1];
    this.x = room.cx * TILE + TILE / 2;
    this.y = room.cy * TILE + TILE / 2;
    this.state = STATE.STALK;
    this.fear = 0;
  }

  hitAt(x, y) { this.x = x; this.y = y; }

  // Eyes: pale glints that survive the dark, only when the player could see them.
  // Eye pixel offsets from the creature's origin, shared by the glow punches and the dots.
  static EYE_OFFSETS = [[-5, -40], [5, -40]];

  eyeGlints(player, tNow) {
    const out = [];
    const dist = Math.hypot(player.x - this.x, player.y - this.y);
    if (dist > 12 * TILE) return out;
    const lit = player.torchOn && player.battery > 0 &&
      inTorchCone(player.x, player.y, player.aim, TUNING.torchHalfAngle, TUNING.torchRange, this.x, this.y);
    if (lit) return out;   // fully drawn in the beam instead
    const closeness = 1 - Math.min(1, dist / (12 * TILE));
    for (const [ox, oy] of Creature.EYE_OFFSETS) {
      out.push({ x: this.x + ox, y: this.y + oy, radius: 9 + closeness * 6, alpha: 0.9 });
    }
    return out;
  }

  // Over the darkness: the eye glints, and — close enough for the courier's own glow to
  // reach it — the bare rim of the thing. The dark gives up an edge, nothing more.
  drawEyes(ctx, camX, camY, game) {
    const lit = playerLit(this, game) &&
      hasLineOfSight(game.world.walls, this.x, this.y, game.player.x, game.player.y);
    if (lit) return;   // the full silhouette carries the eyes in the beam
    const dist = Math.hypot(game.player.x - this.x, game.player.y - this.y);
    if (dist < TUNING.ambientGlow * 2.3) this.drawRim(ctx, camX, camY, game.tNow);
    ctx.fillStyle = PALETTE.eye;
    for (const [ox, oy] of Creature.EYE_OFFSETS) {
      ctx.fillRect(this.x - camX + ox - 2, this.y - camY + oy - 2, 4, 4);
    }
  }

  // Rim-only silhouette drawn over the darkness sheet: the eye invents the rest.
  drawRim(ctx, camX, camY, tNow) {
    const swayPhase = this.sway(tNow * 1.7) - 0.5;
    ctx.save();
    ctx.translate(this.x - camX, this.y - camY);
    ctx.scale(1.9, 1.9);
    ctx.strokeStyle = 'rgba(201, 212, 221, 0.3)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(-5, 8);
    ctx.bezierCurveTo(-7 + swayPhase * 2, -4, -4 + swayPhase * 3, -14, -3, -20);
    ctx.lineTo(3, -20);
    ctx.bezierCurveTo(4 + swayPhase * 3, -14, 7 + swayPhase * 2, -4, 5, 8);
    ctx.closePath();
    ctx.stroke();
    ctx.strokeStyle = 'rgba(201, 212, 221, 0.22)';
    ctx.beginPath();
    ctx.moveTo(-5, -10); ctx.lineTo(-9 + swayPhase * 2, 4);
    ctx.moveTo(5, -10); ctx.lineTo(9 - swayPhase * 2, 4);
    ctx.stroke();
    ctx.restore();
  }

  draw(ctx, camX, camY, game, tNow) {
    const sx = this.x - camX, sy = this.y - camY;
    const lit = playerLit(this, game) &&
      hasLineOfSight(game.world.walls, this.x, this.y, game.player.x, game.player.y);
    if (!lit) return;   // in the dark it is only the eye glints
    const swayPhase = this.sway(tNow * 1.7) - 0.5;
    ctx.save();
    ctx.translate(sx, sy);
    ctx.scale(1.9, 1.9);
    // A tall, thin silhouette: body, thin arms, a head too small for it.
    ctx.fillStyle = 'rgba(26, 31, 38, 0.97)';
    ctx.strokeStyle = 'rgba(201, 212, 221, 0.85)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(-5, 8);
    ctx.bezierCurveTo(-7 + swayPhase * 2, -4, -4 + swayPhase * 3, -14, -3, -20);
    ctx.lineTo(3, -20);
    ctx.bezierCurveTo(4 + swayPhase * 3, -14, 7 + swayPhase * 2, -4, 5, 8);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Arms, long and slack.
    ctx.strokeStyle = 'rgba(201, 212, 221, 0.7)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(-5, -10); ctx.lineTo(-9 + swayPhase * 2, 4);
    ctx.moveTo(5, -10); ctx.lineTo(9 - swayPhase * 2, 4);
    ctx.stroke();
    // Head and eyes.
    ctx.fillStyle = '#39424e';
    ctx.beginPath(); ctx.arc(0, -21, 3.6, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = PALETTE.eye;
    ctx.fillRect(-2.4, -22, 1.6, 1.6);
    ctx.fillRect(0.9, -22, 1.6, 1.6);
    ctx.restore();
  }
}

function playerLit(creature, game) {
  const player = game.player;
  return player.torchOn && player.battery > 0 &&
    inTorchCone(player.x, player.y, player.aim, TUNING.torchHalfAngle, TUNING.torchRange, creature.x, creature.y);
}

function isWalkable(world, px, py) {
  const tx = (px / TILE) | 0, ty = (py / TILE) | 0;
  if (tx < 0 || ty < 0 || tx >= MAP_W || ty >= MAP_H) return false;
  return world.grid[ty * MAP_W + tx] === 1;
}

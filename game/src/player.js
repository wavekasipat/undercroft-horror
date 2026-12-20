// player.js — the courier in the dark: movement, torch, battery and health.

import { TILE, TUNING, PALETTE } from './config.js';
import { isFloor } from './world.js';

export class Player {
  constructor(world) {
    this.world = world;
    this.x = world.playerStart.x;
    this.y = world.playerStart.y;
    this.vx = 0; this.vy = 0;
    this.aim = 0;
    this.torchOn = true;
    this.battery = 100;
    this.hp = TUNING.hpMax;
    this.invuln = 0;
    this.sneaking = false;
    this.noise = 0;              // 0..1, how loud the player was this frame
    this.stepPhase = 0;
  }

  update(dt, input, game) {
    const speed = input.sneak ? TUNING.playerSneak : TUNING.playerWalk;
    let mx = (input.right ? 1 : 0) - (input.left ? 1 : 0);
    let my = (input.down ? 1 : 0) - (input.up ? 1 : 0);
    if (mx && my) { mx *= 0.7071; my *= 0.7071; }
    this.vx += (mx * speed - this.vx) * Math.min(1, (TUNING.playerAccel * dt) / 100);
    this.vy += (my * speed - this.vy) * Math.min(1, (TUNING.playerAccel * dt) / 100);
    this.sneaking = input.sneak;

    this.moveWithCollision(dt);
    this.aim = input.aim;

    // Torch: drain while lit, dead cells give nothing.
    if (this.torchOn && this.battery > 0) {
      this.battery = Math.max(0, this.battery - TUNING.torchDrainPerSec * dt);
      if (this.battery === 0) { this.torchOn = false; game.audio.torchDies(); }
    }
    this.invuln = Math.max(0, this.invuln - dt);
    const moving = Math.hypot(this.vx, this.vy);
    this.noise = moving > 4 ? (input.sneak ? 0.3 : 1) : 0;
    this.stepPhase += moving * dt * 0.09;
  }

  moveWithCollision(dt) {
    this.slideAxis(this.vx * dt, 0);
    this.slideAxis(0, this.vy * dt);
  }

  slideAxis(dx, dy) {
    const r = TUNING.playerRadius;
    const nx = this.x + dx, ny = this.y + dy;
    if (dx !== 0) {
      const edge = this.x + Math.sign(dx) * r;
      if (isFloor(this.world, edge, this.y - r + 2) && isFloor(this.world, edge, this.y + r - 2)) this.x = nx;
    }
    if (dy !== 0) {
      const edge = this.y + Math.sign(dy) * r;
      if (isFloor(this.world, this.x - r + 2, edge) && isFloor(this.world, this.x + r - 2, edge)) this.y = ny;
    }
  }

  draw(ctx, camX, camY, tNow) {
    const sx = this.x - camX, sy = this.y - camY;
    ctx.save();
    ctx.translate(sx, sy);
    // Body: a small courier silhouette with a shoulder torch.
    ctx.fillStyle = PALETTE.bone;
    ctx.globalAlpha = 0.9;
    ctx.beginPath();
    ctx.arc(0, 0, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
    // Torch barrel points where the beam points.
    ctx.rotate(this.aim);
    ctx.fillStyle = '#0d0f13';
    ctx.fillRect(6, -2.5, 10, 5);
    ctx.fillStyle = this.torchOn && this.battery > 0 ? PALETTE.amberHot : '#222';
    ctx.fillRect(15, -2, 2, 4);
    ctx.restore();
  }
}

// pickups.js — fuses, battery cells, the breaker and the exit hatch.

import { TILE, TUNING, PALETTE } from './config.js';
import { hasLineOfSight } from './visibility.js';

export class Pickups {
  constructor(world) {
    this.world = world;
    this.fuses = world.fuses.map(f => ({ ...f }));
    this.batteries = world.batteries.map(b => ({ ...b }));
    this.breaker = world.breaker;
    this.swayT = 0;
  }

  nearestInteractable(player) {
    let best = null, bestD = Infinity;
    for (const fuse of this.fuses) {
      if (fuse.taken) continue;
      const d = Math.hypot(fuse.x - player.x, fuse.y - player.y);
      if (d < TUNING.interactionRange && d < bestD) { best = { kind: 'fuse', item: fuse, label: 'TAKE FUSE' }; bestD = d; }
    }
    for (const cell of this.batteries) {
      if (cell.taken) continue;
      const d = Math.hypot(cell.x - player.x, cell.y - player.y);
      if (d < TUNING.interactionRange && d < bestD) { best = { kind: 'battery', item: cell, label: 'TAKE BATTERY' }; bestD = d; }
    }
    const bd = Math.hypot(this.breaker.x - player.x, this.breaker.y - player.y);
    if (bd < TUNING.interactionRange && bd < bestD) {
      if (this.breaker.powered) best = null;
      else best = { kind: 'breaker', label: this.breaker.fusesIn >= TUNING.fuseCount ? 'RESTORE POWER' : `INSERT FUSES (${this.breaker.fusesIn}/${TUNING.fuseCount})` };
    }
    return best;
  }

  interact(player, game) {
    const target = this.nearestInteractable(player);
    if (!target) return;
    if (target.kind === 'fuse') {
      target.item.taken = true;
      game.fusesCarried++;
      game.audio.pickupFuse();
    } else if (target.kind === 'battery') {
      target.item.taken = true;
      player.battery = Math.min(100, player.battery + TUNING.batteryPickup);
      game.audio.pickupBattery();
    } else if (target.kind === 'breaker') {
      const insert = Math.min(game.fusesCarried, TUNING.fuseCount - this.breaker.fusesIn);
      if (insert <= 0) { game.audio.breakerRefuse(); return; }
      this.breaker.fusesIn += insert;
      game.fusesCarried -= insert;
      if (this.breaker.fusesIn >= TUNING.fuseCount) {
        this.breaker.powered = true;
        game.audio.powerRestored();
      } else {
        game.audio.pickupFuse();
      }
    }
  }

  update(dt, player, game) {
    this.swayT += dt;
    // Batteries brush-pickup on touch.
    for (const cell of this.batteries) {
      if (cell.taken) continue;
      if (Math.hypot(cell.x - player.x, cell.y - player.y) < TUNING.playerRadius + 9) {
        cell.taken = true;
        player.battery = Math.min(100, player.battery + TUNING.batteryPickup);
        game.audio.pickupBattery();
      }
    }
    // The powered hatch pulls the player through to the escape.
    if (this.breaker.powered && Math.hypot(this.breaker.x - player.x, this.breaker.y - player.y) < 24) {
      game.escape();
    }
  }

  fuseCount() { return this.fuses.filter(f => !f.taken).length; }

  // Faint hums so a dark room still hints at what it holds.
  emissiveGlows(tNow) {
    const glows = [];
    const pulse = 0.35 + 0.15 * Math.sin(tNow * 2.2);
    for (const fuse of this.fuses) {
      if (!fuse.taken) glows.push({ x: fuse.x, y: fuse.y, radius: 11, alpha: pulse });
    }
    if (!this.breaker.powered) glows.push({ x: this.breaker.x, y: this.breaker.y, radius: 10, alpha: 0.22 });
    return glows;
  }

  drawGlints(ctx, camX, camY, tNow, player) {
    for (const fuse of this.fuses) {
      if (fuse.taken) continue;
      this.drawFuse(ctx, fuse.x - camX, fuse.y - camY, tNow, true);
    }
    for (const cell of this.batteries) {
      if (cell.taken) continue;
      this.drawBattery(ctx, cell.x - camX, cell.y - camY);
    }
    this.drawBreaker(ctx, this.breaker.x - camX, this.breaker.y - camY, tNow);
  }

  drawFuse(ctx, x, y, tNow, isPickup) {
    ctx.save();
    ctx.translate(x, y);
    const bob = Math.sin(tNow * 2.1 + x) * 1.5;
    ctx.translate(0, bob);
    ctx.fillStyle = '#1a130a';
    ctx.fillRect(-4, -9, 8, 18);
    ctx.fillStyle = isPickup ? PALETTE.amber : '#5a4a20';
    ctx.fillRect(-3, -5, 6, 10);
    ctx.fillStyle = '#3a3f47';
    ctx.fillRect(-5, -11, 10, 3);
    ctx.fillRect(-5, 8, 10, 3);
    ctx.restore();
  }

  drawBattery(ctx, x, y) {
    ctx.save();
    ctx.translate(x, y);
    ctx.fillStyle = '#14181e';
    ctx.fillRect(-5, -8, 10, 16);
    ctx.fillStyle = PALETTE.amber;
    ctx.fillRect(-5, -8, 10, 4);
    ctx.fillStyle = '#454f5b';
    ctx.fillRect(-2, -11, 4, 3);
    ctx.restore();
  }

  drawBreaker(ctx, x, y, tNow) {
    ctx.save();
    ctx.translate(x, y);
    ctx.fillStyle = '#181c23';
    ctx.fillRect(-12, -14, 24, 28);
    ctx.strokeStyle = '#39414d';
    ctx.strokeRect(-12, -14, 24, 28);
    // Fuse slots show progress; the lever drops when powered.
    for (let i = 0; i < TUNING.fuseCount; i++) {
      ctx.fillStyle = i < this.breaker.fusesIn ? PALETTE.amber : '#2a3038';
      ctx.fillRect(-8 + i * 6, -9, 4, 12);
    }
    ctx.fillStyle = this.breaker.powered ? PALETTE.amberHot : '#22262d';
    if (this.breaker.powered) ctx.fillRect(-4, 6 + Math.sin(tNow * 3) * 0.8, 8, 4);
    else ctx.fillRect(-4, 8, 8, 4);
    ctx.restore();
  }
}

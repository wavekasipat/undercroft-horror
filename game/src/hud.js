// hud.js — the readouts a courier needs: battery, integrity, fuses, objective, prompts.

import { VIEW_W, VIEW_H, TUNING, PALETTE } from './config.js';

export function drawHud(ctx, game) {
  if (game.state !== 'playing') return;
  const { player, pickups, fusesCarried } = game;
  const breaker = pickups.breaker;

  // Battery bar, bottom left.
  const bx = 26, by = VIEW_H - 58, bw = 190, bh = 14;
  ctx.fillStyle = 'rgba(6, 8, 11, 0.85)';
  ctx.fillRect(bx - 2, by - 2, bw + 4, bh + 4);
  ctx.strokeStyle = 'rgba(255, 180, 84, 0.55)';
  ctx.strokeRect(bx - 2.5, by - 2.5, bw + 5, bh + 5);
  const cells = 10;
  for (let i = 0; i < cells; i++) {
    const filled = player.battery > (i * 100) / cells;
    ctx.fillStyle = filled ? PALETTE.amber : 'rgba(60, 55, 40, 0.5)';
    ctx.fillRect(bx + 2 + i * (bw - 4) / cells, by + 2, (bw - 4) / cells - 2, bh - 4);
  }
  ctx.font = 'bold 13px "Courier New", monospace';
  ctx.fillStyle = PALETTE.text;
  ctx.textAlign = 'left';
  ctx.fillText(`BATTERY ${Math.round(player.battery)}%`, bx, by - 8);

  // Integrity pips beside the battery.
  for (let i = 0; i < TUNING.hpMax; i++) {
    ctx.fillStyle = i < player.hp ? PALETTE.text : 'rgba(90, 84, 70, 0.4)';
    ctx.fillRect(bx + bw + 16 + i * 12, by, 8, bh);
  }
  ctx.fillStyle = PALETTE.textDim;
  ctx.fillText('INTEGRITY', bx + bw + 16, by - 8);

  // Fuse tally, top right.
  const fuseText = `FUSES ${fusesCarried}/${TUNING.fuseCount}`;
  ctx.textAlign = 'right';
  ctx.font = 'bold 15px "Courier New", monospace';
  ctx.fillStyle = PALETTE.text;
  ctx.fillText(fuseText, VIEW_W - 26, 38);
  ctx.font = '12px "Courier New", monospace';
  ctx.fillStyle = PALETTE.textDim;
  ctx.fillText(breaker.powered ? 'POWER RESTORED - REACH THE HATCH' : breaker.fusesIn > 0 ? 'BREAKER HOLDS SOME FUSES' : 'POWER THE BREAKER TO ESCAPE', VIEW_W - 26, 58);

  // Objective, top left.
  ctx.textAlign = 'left';
  ctx.fillStyle = PALETTE.text;
  ctx.font = 'bold 14px "Courier New", monospace';
  ctx.fillText(breaker.powered ? 'ESCAPE THROUGH THE HATCH' : 'RESTORE THE POWER', 26, 38);

  // Interaction prompt.
  const target = pickups.nearestInteractable(player);
  if (target) {
    ctx.textAlign = 'center';
    ctx.font = 'bold 15px "Courier New", monospace';
    ctx.fillStyle = PALETTE.amber;
    ctx.fillText(`[E] ${target.label}`, VIEW_W / 2, VIEW_H - 92);
  }

  // Warden proximity, bottom center: how close the dark is, from the heartbeat's own measure.
  const dist = Math.hypot(game.creature.x - player.x, game.creature.y - player.y);
  const near = TUNING.heartbeatNear, far = TUNING.heartbeatFar;
  const prox = 1 - Math.min(1, Math.max(0, (dist - near) / (far - near)));
  const wx = VIEW_W / 2 - 74, wy = VIEW_H - 56, ww = 148, wh = 10;
  ctx.fillStyle = 'rgba(6, 8, 11, 0.85)';
  ctx.fillRect(wx - 2, wy - 2, ww + 4, wh + 4);
  ctx.strokeStyle = prox > 0.66 ? 'rgba(140, 47, 47, 0.8)' : 'rgba(255, 180, 84, 0.4)';
  ctx.strokeRect(wx - 2.5, wy - 2.5, ww + 5, wh + 5);
  for (let i = 0; i < 12; i++) {
    const seg = (i + 1) / 12;
    const on = prox > 0 && seg <= prox;
    ctx.fillStyle = on ? (seg > 0.72 ? PALETTE.blood : PALETTE.amber) : 'rgba(60, 55, 40, 0.5)';
    ctx.fillRect(wx + 2 + i * (ww - 4) / 12, wy + 2, (ww - 4) / 12 - 2, wh - 4);
  }
  ctx.font = 'bold 12px "Courier New", monospace';
  ctx.textAlign = 'center';
  ctx.fillStyle = prox > 0.66 ? '#c96a5a' : PALETTE.textDim;
  ctx.fillText(prox > 0.9 ? 'WARDEN - HERE' : prox > 0.66 ? 'WARDEN - CLOSE' : 'WARDEN', VIEW_W / 2, wy - 8);

  // Sneak whisper.
  if (player.sneaking) {
    ctx.textAlign = 'center';
    ctx.font = 'italic 11px "Courier New", monospace';
    ctx.fillStyle = 'rgba(138, 131, 113, 0.8)';
    ctx.fillText('quiet... it listens', VIEW_W / 2, VIEW_H - 20);
  }
}

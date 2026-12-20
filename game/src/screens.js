// screens.js — title, death and escape: the frames that bookend a run.

import { VIEW_W, VIEW_H, PALETTE, TUNING } from './config.js';

export function drawTitle(ctx, tNow) {
  ctx.fillStyle = 'rgba(3, 4, 7, 0.88)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  const cx = VIEW_W / 2;
  ctx.textAlign = 'center';
  ctx.font = 'bold 84px Georgia, "Times New Roman", serif';
  ctx.fillStyle = PALETTE.text;
  ctx.fillText('UNDERCROFT', cx, VIEW_H / 2 - 70);
  ctx.font = 'italic 17px Georgia, serif';
  ctx.fillStyle = PALETTE.textDim;
  ctx.fillText('the power went out on the night crew. something came up from below.', cx, VIEW_H / 2 - 28);
  ctx.font = '14px "Courier New", monospace';
  ctx.fillStyle = PALETTE.text;
  ctx.fillText('WASD move    MOUSE aim the torch    CLICK / F torch on-off', cx, VIEW_H / 2 + 26);
  ctx.fillText('E interact    SHIFT sneak    M mute    R restart', cx, VIEW_H / 2 + 50);
  ctx.fillText('find 3 fuses, feed the breaker, escape through the hatch', cx, VIEW_H / 2 + 74);
  const alpha = 0.55 + 0.45 * Math.sin(tNow * 2.4);
  ctx.font = 'bold 19px "Courier New", monospace';
  ctx.fillStyle = `rgba(255, 180, 84, ${alpha})`;
  ctx.fillText('CLICK TO DESCEND', cx, VIEW_H / 2 + 130);
}

export function drawDeath(ctx, game, tNow) {
  ctx.fillStyle = 'rgba(4, 2, 3, 0.9)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  const cx = VIEW_W / 2;
  // It looms over the verdict: tall, dark, and patient.
  ctx.save();
  ctx.translate(cx, VIEW_H / 2 - 118);
  const sway = Math.sin(tNow * 0.8) * 6;
  ctx.fillStyle = 'rgba(10, 12, 16, 0.98)';
  ctx.beginPath();
  ctx.moveTo(-46, 90);
  ctx.bezierCurveTo(-60 + sway, 20, -38 + sway * 1.5, -40, -26, -86);
  ctx.lineTo(26, -86);
  ctx.bezierCurveTo(38 + sway * 1.5, -40, 60 + sway, 20, 46, 90);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(201, 212, 221, 0.35)';
  ctx.stroke();
  ctx.fillStyle = PALETTE.eye;
  ctx.fillRect(-12, -66, 7, 5);
  ctx.fillRect(6, -66, 7, 5);
  ctx.restore();

  ctx.textAlign = 'center';
  ctx.font = 'bold 62px Georgia, "Times New Roman", serif';
  ctx.fillStyle = '#b04a3a';
  ctx.fillText('THE DARK TOOK YOU', cx, VIEW_H / 2 + 40);
  ctx.font = 'italic 16px Georgia, serif';
  ctx.fillStyle = PALETTE.textDim;
  ctx.fillText(`it was closer than you thought. ${game.pickups.breaker.fusesIn} of ${TUNING.fuseCount} fuses seated.`, cx, VIEW_H / 2 + 74);
  ctx.font = 'bold 18px "Courier New", monospace';
  ctx.fillStyle = PALETTE.amber;
  ctx.fillText('PRESS R TO GO BACK DOWN', cx, VIEW_H / 2 + 116);
}

export function drawEscape(ctx, game) {
  ctx.fillStyle = 'rgba(6, 6, 3, 0.9)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  const cx = VIEW_W / 2;
  ctx.textAlign = 'center';
  ctx.font = 'bold 58px Georgia, "Times New Roman", serif';
  ctx.fillStyle = PALETTE.amber;
  ctx.fillText('YOU ESCAPED', cx, VIEW_H / 2 - 60);
  ctx.font = 'italic 16px Georgia, serif';
  ctx.fillStyle = PALETTE.text;
  ctx.fillText('the hatch seals behind you. the undercroft keeps its new tenant.', cx, VIEW_H / 2 - 24);
  const mins = Math.floor(game.elapsed / 60);
  const secs = Math.floor(game.elapsed % 60);
  ctx.font = '16px "Courier New", monospace';
  ctx.fillStyle = PALETTE.textDim;
  ctx.fillText(`time below: ${mins}m ${String(secs).padStart(2, '0')}s    battery left: ${Math.round(game.player.battery)}%    integrity: ${game.player.hp}/${TUNING.hpMax}`, cx, VIEW_H / 2 + 16);
  ctx.font = 'bold 18px "Courier New", monospace';
  ctx.fillStyle = PALETTE.amber;
  ctx.fillText('PRESS R FOR ANOTHER SHIFT', cx, VIEW_H / 2 + 64);
}

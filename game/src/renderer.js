// renderer.js — draws the world once to a static canvas, then layers entities, darkness and light.

import { TILE, MAP_W, MAP_H, VIEW_W, VIEW_H, PALETTE, TUNING } from './config.js';
import { makeRng, makeNoise } from './rng.js';
import { computeVisibility, hasLineOfSight, inTorchCone } from './visibility.js';

export class Renderer {
  constructor(world) {
    this.world = world;
    this.worldCanvas = document.createElement('canvas');
    this.worldCanvas.width = MAP_W * TILE;
    this.worldCanvas.height = MAP_H * TILE;
    this.lightCanvas = document.createElement('canvas');
    this.lightCanvas.width = VIEW_W;
    this.lightCanvas.height = VIEW_H;
    this.lightCtx = this.lightCanvas.getContext('2d');
    this.grainTile = makeGrainTile();
    this.flickerNoise = makeNoise(911);
    paintWorld(this.worldCanvas.getContext('2d'), world);
  }

  // One frame: static world slice, entities, darkness pass, warm beam wash, vignette, grain.
  // A camera zoom (S) tightens the frame: the world slice covers a smaller window and every
  // world-space layer is scaled by S, screen-space layers (light sheet, vignette, grain) are not.
  drawFrame(ctx, game, tNow) {
    const { player, creature, pickups } = game;
    if (!game.camera) game.camera = { x: player.x - VIEW_W / 2, y: player.y - VIEW_H / 2, zoom: 1 };
    const S = game.camera.zoom ?? 1;
    const camera = game.camera;
    const camX = Math.round(camera.x), camY = Math.round(camera.y);

    ctx.fillStyle = PALETTE.void;
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    ctx.drawImage(this.worldCanvas, camX, camY, VIEW_W / S, VIEW_H / S, 0, 0, VIEW_W, VIEW_H);

    ctx.save();
    ctx.scale(S, S);
    pickups.drawGlints(ctx, camX, camY, tNow, player);
    creature.draw(ctx, camX, camY, game, tNow);
    player.draw(ctx, camX, camY, tNow);
    drawMotes(ctx, game, camX, camY, tNow);   // dust adrift in whatever light there is
    ctx.restore();

    this.drawDarkness(ctx, game, camX, camY, tNow);
    ctx.save();
    ctx.scale(S, S);
    creature.drawEyes(ctx, camX, camY, game);   // emissive: over the darkness, never under it
    ctx.restore();
    drawVignette(ctx, game);
    drawGrain(ctx, this.grainTile, tNow);
  }

  // The darkness sheet with holes cut for every light, clipped to what walls allow.
  // Screen space: every world offset and radius is scaled by the camera zoom S.
  drawDarkness(ctx, game, camX, camY, tNow) {
    const lc = this.lightCtx;
    const { player, creature, pickups } = game;
    const S = game.camera.zoom ?? 1;
    lc.globalCompositeOperation = 'source-over';
    lc.clearRect(0, 0, VIEW_W, VIEW_H);
    lc.fillStyle = 'rgba(10, 13, 22, 0.925)';
    lc.fillRect(0, 0, VIEW_W, VIEW_H);
    lc.globalCompositeOperation = 'destination-out';

    const visPoly = computeVisibility(this.world.walls, player.x, player.y, TUNING.torchRange + TUNING.ambientGlow);
    lc.save();
    lc.beginPath();
    polyToPath(lc, visPoly, camX, camY, S);
    lc.clip();

    // The player's own faint glow, always.
    punchRadial(lc, (player.x - camX) * S, (player.y - camY) * S, TUNING.ambientGlow * S, 0.75);

    if (player.torchOn && player.battery > 0) {
      const flicker = 1 - TUNING.torchFlicker * this.flickerNoise(tNow * 13.7);
      const range = TUNING.torchRange * flicker;
      const half = TUNING.torchHalfAngle * (0.96 + 0.04 * this.flickerNoise(tNow * 7.3 + 40));
      punchCone(lc, (player.x - camX) * S, (player.y - camY) * S, player.aim, half, range * S);
    }
    lc.restore();

    // Emissive dots: eyes catch light even in the black; pickups hum faintly.
    for (const glint of creature.eyeGlints(player, tNow)) {
      punchRadial(lc, (glint.x - camX) * S, (glint.y - camY) * S, glint.radius * S, glint.alpha);
    }
    for (const glow of pickups.emissiveGlows(tNow)) {
      punchRadial(lc, (glow.x - camX) * S, (glow.y - camY) * S, glow.radius * S, glow.alpha);
    }
    if (game.state === 'escaped' || game.pickups.breaker.powered) {
      punchRadial(lc, (game.pickups.breaker.x - camX) * S, (game.pickups.breaker.y - camY) * S, 90 * S, 0.5);
    }

    ctx.drawImage(this.lightCanvas, 0, 0);

    // Warm wash inside the beam, drawn additively over the scene.
    if (player.torchOn && player.battery > 0 && game.state === 'playing') {
      const flicker = 1 - TUNING.torchFlicker * this.flickerNoise(tNow * 13.7);
      const range = TUNING.torchRange * flicker;
      ctx.save();
      ctx.beginPath();
      polyToPath(ctx, visPoly, camX, camY, S);
      ctx.clip();
      ctx.globalCompositeOperation = 'lighter';
      const wx = (player.x - camX) * S, wy = (player.y - camY) * S;
      const grad = ctx.createRadialGradient(wx, wy, 12 * S, wx, wy, range * S);
      grad.addColorStop(0, 'rgba(255, 190, 110, 0.30)');
      grad.addColorStop(0.45, 'rgba(255, 165, 70, 0.16)');
      grad.addColorStop(1, 'rgba(120, 70, 20, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(wx, wy);
      ctx.arc(wx, wy, range * S, player.aim - TUNING.torchHalfAngle, player.aim + TUNING.torchHalfAngle);
      ctx.closePath();
      ctx.fill();
      ctx.globalCompositeOperation = 'source-over';
      ctx.restore();
    }
  }
}

function polyToPath(ctx, points, camX, camY, s = 1) {
  if (!points.length) return;
  ctx.moveTo((points[0][0] - camX) * s, (points[0][1] - camY) * s);
  for (let i = 1; i < points.length; i++) ctx.lineTo((points[i][0] - camX) * s, (points[i][1] - camY) * s);
  ctx.closePath();
}

function punchRadial(lc, x, y, radius, alpha) {
  const grad = lc.createRadialGradient(x, y, 1, x, y, radius);
  grad.addColorStop(0, `rgba(255, 255, 255, ${alpha})`);
  grad.addColorStop(1, 'rgba(255, 255, 255, 0)');
  lc.fillStyle = grad;
  lc.beginPath();
  lc.arc(x, y, radius, 0, Math.PI * 2);
  lc.fill();
}

function punchCone(lc, x, y, aim, halfAngle, range) {
  const grad = lc.createRadialGradient(x, y, 8, x, y, range);
  grad.addColorStop(0, 'rgba(255, 255, 255, 1)');
  grad.addColorStop(0.7, 'rgba(255, 255, 255, 0.9)');
  grad.addColorStop(1, 'rgba(255, 255, 255, 0)');
  lc.fillStyle = grad;
  lc.beginPath();
  lc.moveTo(x, y);
  lc.arc(x, y, range, aim - halfAngle, aim + halfAngle);
  lc.closePath();
  lc.fill();
}

// Dust motes adrift in whatever light there is: inside the beam they catch the torch,
// near the courier only their own faint glow reaches them. Deterministic drift, so a
// staged frame photographs honestly.
const MOTE_COUNT = 34;
function drawMotes(ctx, game, camX, camY, tNow) {
  const { player } = game;
  const torch = player.torchOn && player.battery > 0;
  const rng = makeRng(0xd057 ^ game.seed);
  const glowR = TUNING.ambientGlow * 1.5;
  for (let i = 0; i < MOTE_COUNT; i++) {
    const drift = (tNow * 9 + i * 47) % 230;
    let x, y, a;
    if (torch) {
      const ang = player.aim + (rng.next() - 0.5) * TUNING.torchHalfAngle * 1.5;
      const r = TUNING.torchRange * (0.18 + 0.75 * rng.next());
      x = player.x + Math.cos(ang) * r;
      y = player.y + Math.sin(ang) * r + drift * 0.35 - 40;
      if (!inTorchCone(player.x, player.y, player.aim, TUNING.torchHalfAngle, TUNING.torchRange, x, y)) continue;
      if (!hasLineOfSight(game.world.walls, player.x, player.y, x, y)) continue;
      a = 0.13 + 0.3 * (1 - r / TUNING.torchRange);
    } else {
      const ang = rng.next() * Math.PI * 2;
      const r = glowR * (0.25 + 0.7 * rng.next());
      x = player.x + Math.cos(ang) * r;
      y = player.y + Math.sin(ang) * r + drift * 0.2 - 23;
      a = 0.05 + 0.07 * (1 - r / glowR);
    }
    ctx.fillStyle = `rgba(255, 205, 140, ${a.toFixed(3)})`;
    const s = 1.1 + rng.next() * 1.3;
    ctx.fillRect(x - camX, y - camY, s, s);
  }
}

// The static world — floor, walls, props — painted once per map.
function paintWorld(ctx, world) {
  const rng = makeRng(world.seed ^ 0x5f3759df);
  ctx.fillStyle = PALETTE.wallDeep;
  ctx.fillRect(0, 0, MAP_W * TILE, MAP_H * TILE);

  for (let ty = 0; ty < MAP_H; ty++) {
    for (let tx = 0; tx < MAP_W; tx++) {
      if (!world.grid[ty * MAP_W + tx]) continue;
      const px = tx * TILE, py = ty * TILE;
      const shade = 0.85 + rng.next() * 0.3;
      ctx.fillStyle = shadeFloor(PALETTE.floorDeep, shade);
      ctx.fillRect(px, py, TILE, TILE);
      // Tile seams and the odd crack or stain.
      ctx.strokeStyle = 'rgba(0, 0, 0, 0.35)';
      ctx.strokeRect(px + 0.5, py + 0.5, TILE - 1, TILE - 1);
      if (rng.chance(0.06)) {
        ctx.strokeStyle = 'rgba(0, 0, 0, 0.5)';
        ctx.beginPath();
        ctx.moveTo(px + rng.range(4, 12), py + rng.range(4, 28));
        ctx.lineTo(px + rng.range(14, 28), py + rng.range(8, 26));
        ctx.stroke();
      }
      if (rng.chance(0.05)) {
        ctx.fillStyle = 'rgba(12, 14, 10, 0.55)';
        ctx.beginPath();
        ctx.arc(px + rng.range(6, 26), py + rng.range(6, 26), rng.range(3, 8), 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  // Walls get a lit top edge so corridors read as depth, not flat fill.
  const at = (x, y) => (x < 0 || y < 0 || x >= MAP_W || y >= MAP_H) ? 0 : world.grid[y * MAP_W + x];
  for (let ty = 0; ty < MAP_H; ty++) {
    for (let tx = 0; tx < MAP_W; tx++) {
      if (at(tx, ty)) continue;
      const px = tx * TILE, py = ty * TILE;
      ctx.fillStyle = PALETTE.wallFace;
      ctx.fillRect(px, py, TILE, TILE);
      ctx.fillStyle = 'rgba(0, 0, 0, 0.4)';
      if (rng.chance(0.3)) ctx.fillRect(px + rng.range(2, 18), py + rng.range(2, 18), rng.range(4, 10), rng.range(3, 8));
      if (at(tx, ty + 1)) { ctx.fillStyle = PALETTE.wallEdge; ctx.fillRect(px, py + TILE - 3, TILE, 3); }
      if (at(tx, ty - 1)) { ctx.fillStyle = 'rgba(0, 0, 0, 0.5)'; ctx.fillRect(px, py, TILE, 2); }
      if (at(tx - 1, ty)) { ctx.fillStyle = 'rgba(255, 255, 255, 0.03)'; ctx.fillRect(px, py, 2, TILE); }
      if (at(tx + 1, ty)) { ctx.fillStyle = 'rgba(255, 255, 255, 0.03)'; ctx.fillRect(px + TILE - 2, py, 2, TILE); }
    }
  }

  for (const prop of world.props) drawProp(ctx, prop);
}

function shadeFloor(hex, k) {
  const n = parseInt(hex.slice(1), 16);
  const r = Math.min(255, ((n >> 16) & 255) * k) | 0;
  const g = Math.min(255, ((n >> 8) & 255) * k) | 0;
  const b = Math.min(255, (n & 255) * k) | 0;
  return `rgb(${r},${g},${b})`;
}

function drawProp(ctx, prop) {
  ctx.save();
  ctx.translate(prop.x, prop.y);
  ctx.rotate(prop.rot);
  switch (prop.type) {
    case 'crate':
      ctx.fillStyle = '#241d15';
      ctx.fillRect(-11, -11, 22, 22);
      ctx.strokeStyle = '#3a2f20';
      ctx.strokeRect(-11, -11, 22, 22);
      ctx.beginPath(); ctx.moveTo(-11, -11); ctx.lineTo(11, 11); ctx.moveTo(11, -11); ctx.lineTo(-11, 11); ctx.stroke();
      break;
    case 'barrel':
      ctx.fillStyle = '#1d222a';
      ctx.beginPath(); ctx.arc(0, 0, 10, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#39414d';
      ctx.beginPath(); ctx.arc(0, 0, 10, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath(); ctx.arc(0, 0, 5, 0, Math.PI * 2); ctx.stroke();
      break;
    case 'shelf':
      ctx.fillStyle = '#201a12';
      ctx.fillRect(-16, -7, 32, 14);
      ctx.fillStyle = '#2e2618';
      ctx.fillRect(-16, -7, 32, 3);
      ctx.fillRect(-16, 4, 32, 3);
      break;
    case 'desk':
      ctx.fillStyle = '#26201a';
      ctx.fillRect(-14, -9, 28, 18);
      ctx.fillStyle = '#171310';
      ctx.fillRect(-14, -9, 28, 4);
      break;
    case 'bed':
      ctx.fillStyle = '#1a2026';
      ctx.fillRect(-16, -10, 32, 20);
      ctx.fillStyle = '#232b33';
      ctx.fillRect(-16, -10, 12, 20);
      break;
    case 'pipes':
      ctx.strokeStyle = '#2c333d';
      ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(-26, -4); ctx.lineTo(26, -4); ctx.stroke();
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(-26, 3); ctx.lineTo(14, 3); ctx.stroke();
      break;
    case 'rubble':
      ctx.fillStyle = '#191d23';
      for (let i = 0; i < 5; i++) {
        ctx.beginPath();
        ctx.arc(-12 + i * 6, (i % 2) * 8 - 4, 3 + (i % 3), 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    case 'stain':
      ctx.fillStyle = 'rgba(10, 8, 6, 0.6)';
      ctx.beginPath();
      ctx.ellipse(0, 0, 14, 9, 0.4, 0, Math.PI * 2);
      ctx.fill();
      break;
    case 'bones':
      ctx.strokeStyle = '#4a4d45';
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(-8, 0); ctx.lineTo(8, 2); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-4, -3); ctx.lineTo(-2, 4); ctx.stroke();
      break;
    case 'chair':
      ctx.fillStyle = '#221c14';
      ctx.fillRect(-7, -7, 14, 14);
      ctx.fillRect(-7, -12, 4, 6);
      break;
  }
  ctx.restore();
}

function drawVignette(ctx, game) {
  const grad = ctx.createRadialGradient(VIEW_W / 2, VIEW_H / 2, VIEW_H * 0.42, VIEW_W / 2, VIEW_H / 2, VIEW_H * 0.82);
  grad.addColorStop(0, 'rgba(0, 0, 0, 0)');
  grad.addColorStop(1, 'rgba(0, 0, 0, 0.55)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  if (game.hurtPulse > 0) {
    const edge = ctx.createRadialGradient(VIEW_W / 2, VIEW_H / 2, VIEW_H * 0.3, VIEW_W / 2, VIEW_H / 2, VIEW_H * 0.75);
    edge.addColorStop(0, 'rgba(0, 0, 0, 0)');
    edge.addColorStop(1, `rgba(140, 47, 47, ${0.45 * game.hurtPulse})`);
    ctx.fillStyle = edge;
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  }
}

function makeGrainTile() {
  const tile = document.createElement('canvas');
  tile.width = 160; tile.height = 160;
  const tctx = tile.getContext('2d');
  const img = tctx.createImageData(160, 160);
  for (let i = 0; i < img.data.length; i += 4) {
    const v = 90 + Math.random() * 165 | 0;
    img.data[i] = img.data[i + 1] = img.data[i + 2] = v;
    img.data[i + 3] = 14;
  }
  tctx.putImageData(img, 0, 0);
  return tile;
}

function drawGrain(ctx, tile, tNow) {
  const ox = Math.floor(makeNoise(tNow)(tNow * 61) * 160);
  const oy = Math.floor(makeNoise(tNow + 5)(tNow * 53) * 160);
  ctx.save();
  ctx.globalAlpha = 0.5;
  const pattern = ctx.createPattern(tile, 'repeat');
  ctx.fillStyle = pattern;
  ctx.translate(-ox, -oy);
  ctx.fillRect(0, 0, VIEW_W + 160, VIEW_H + 160);
  ctx.restore();
}

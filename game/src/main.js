// main.js — bootstrap, input, and the loop: title, below, dead, escaped.

import { VIEW_W, VIEW_H, TILE, TUNING, PALETTE } from './config.js';
import { buildWorld } from './world.js';
import { Renderer } from './renderer.js';
import { Player } from './player.js';
import { Creature } from './creature.js';
import { Pickups } from './pickups.js';
import { GameAudio } from './audio.js';
import { drawHud } from './hud.js';
import { drawTitle, drawDeath, drawEscape } from './screens.js';
import { applyShot, shotZoom } from './shots.js';

class Game {
  constructor(seed) {
    this.seed = seed;
    this.rebuild(seed);
    this.state = 'title';
    this.tNow = 0;
    this.elapsed = 0;
    this.hurtPulse = 0;
    this.fusesCarried = 0;
    this.audio = new GameAudio();
  }

  rebuild(seed) {
    this.world = buildWorld(seed);
    this.player = new Player(this.world);
    this.creature = new Creature(this.world);
    this.pickups = new Pickups(this.world);
    this.renderer = new Renderer(this.world);
    this.elapsed = 0;
    this.fusesCarried = 0;
    this.hurtPulse = 0;
    this.shake = 0;
  }

  restart() {
    const seed = this.seed;
    this.rebuild(seed);
    this.state = 'playing';
    if (this.audio && this.audio.ctx) this.audio.lastBeat = 0;
  }

  hitPlayer(creature) {
    const { player } = this;
    player.hp -= 1;
    player.invuln = TUNING.invulnSec;
    this.hurtPulse = 1;
    this.shake = 1;
    this.audio.playerHurt();
    // Drag its body away from the light: retreat, then vanish into a far room.
    const away = Math.atan2(creature.y - player.y, creature.x - player.x);
    creature.hitAt(player.x + Math.cos(away) * 7 * TILE, player.y + Math.sin(away) * 7 * TILE);
    creature.fear = 1.2;
    creature.state = 'recoil';
    creature.recoilLeft = TUNING.creatureRecoilSec;
    if (player.hp <= 0) {
      player.hp = 0;
      this.state = 'dead';
    }
  }

  escape() {
    this.state = 'escaped';
    this.audio.escapeSting();
  }
}

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const params = new URLSearchParams(window.location.search);
const seedParam = params.get('seed');
const shotParam = params.get('shot');
const seed = seedParam ? (parseInt(seedParam, 10) || 7) : ((Math.random() * 1e9) | 0);

const game = new Game(seed);
game.state = 'title';
window.__game = game;   // debugging handle; read-only in practice
window.__mainLoaded = 'v4-dust-and-rim';
window.addEventListener('error', (e) => {
  (window.__errs = window.__errs || []).push(String(e.message) + ' @ ' + String(e.filename || '').split('/').pop() + ':' + e.lineno);
});

// Input: keys, mouse, the click that starts it all.
const input = { up: false, down: false, left: false, right: false, sneak: false, aim: 0, mouse: { x: VIEW_W / 2, y: VIEW_H / 2 } };
let started = false;

const KEYMAP = {
  KeyW: 'up', ArrowUp: 'up',
  KeyS: 'down', ArrowDown: 'down',
  KeyA: 'left', ArrowLeft: 'left',
  KeyD: 'right', ArrowRight: 'right',
  ShiftLeft: 'sneak', ShiftRight: 'sneak',
};

window.addEventListener('keydown', (e) => {
  const slot = KEYMAP[e.code];
  if (slot) { input[slot] = true; e.preventDefault(); }
  if (e.code === 'KeyF' && game.state === 'playing') { game.player.torchOn = !game.player.torchOn; }
  if (e.code === 'KeyM') { game.audio.setMuted(!game.audio.muted); }
  if (e.code === 'KeyE' && game.state === 'playing') { game.pickups.interact(game.player, game); }
  if (e.code === 'KeyR' && (game.state === 'dead' || game.state === 'escaped' || game.state === 'playing')) { game.restart(); }
  if (e.code === 'Space' && game.state === 'title') { begin(); }
});

window.addEventListener('keyup', (e) => {
  const slot = KEYMAP[e.code];
  if (slot) input[slot] = false;
});

function screenToWorld(mx, my) {
  const scaleX = canvas.width / canvas.clientWidth;
  const scaleY = canvas.height / canvas.clientHeight;
  return { x: mx * scaleX + camera().x, y: my * scaleY + camera().y };
}

function camera() { return game.camera; }

canvas.addEventListener('mousemove', (e) => {
  const rect = canvas.getBoundingClientRect();
  input.mouse.x = e.clientX - rect.left;
  input.mouse.y = e.clientY - rect.top;
});

canvas.addEventListener('mousedown', (e) => {
  if (game.state === 'title') { begin(); return; }
  if (game.state === 'playing') {
    game.audio.init();
    if (e.button === 0 && e.offsetX !== undefined) {
      // Left click toggles the torch; it is also the interact fallback.
      game.player.torchOn = !game.player.torchOn;
    } else if (e.button === 2) {
      game.pickups.interact(game.player, game);
    }
  }
});

canvas.addEventListener('contextmenu', (e) => e.preventDefault());

function begin() {
  started = true;
  game.audio.init();
  game.state = 'playing';
}

// Camera: follows the courier, leans toward the mouse, kicks when hurt. A staged shot may
// zoom (camera.zoom): the visible window then covers VIEW/zoom world pixels.
function updateCamera(dt) {
  const zoom = (game.camera && game.camera.zoom) ?? 1;
  const vw = VIEW_W / zoom, vh = VIEW_H / zoom;
  // In a staged shot the frame leans toward where the torch points.
  const lookAhead = game.shotMode ? Math.min(130, vw * 0.18) : 0;
  const aimX = game.shotMode ? Math.cos(game.player.aim) * lookAhead : 0;
  const aimY = game.shotMode ? Math.sin(game.player.aim) * lookAhead : 0;
  const targetX = game.player.x + aimX + (input.mouse.x - VIEW_W / 2) * 0.08;
  const targetY = game.player.y + aimY + (input.mouse.y - VIEW_H / 2) * 0.08;
  if (!game.camera) game.camera = { x: targetX - vw / 2, y: targetY - vh / 2, zoom };
  game.camera.x += (targetX - vw / 2 - game.camera.x) * Math.min(1, 6 * dt);
  game.camera.y += (targetY - vh / 2 - game.camera.y) * Math.min(1, 6 * dt);
  const cam = game.camera;
  cam.x = Math.max(0, Math.min(game.world.cols * TILE - vw, cam.x));
  cam.y = Math.max(0, Math.min(game.world.rows * TILE - vh, cam.y));
  if (game.shake > 0) {
    cam.x += (Math.random() - 0.5) * 10 * game.shake;
    cam.y += (Math.random() - 0.5) * 10 * game.shake;
    game.shake = Math.max(0, game.shake - dt * 2.2);
  }
}

// The shot protocol: a staged, frozen scene instead of live play.
if (shotParam) {
  const ok = applyShot(game, shotParam);
  if (ok) {
    started = true;
    game.shotMode = true;   // staged frames keep their composed aim; the mouse never overrides it
    input.sneak = !!game.player.stagedSneak;   // a staged sneak stands (the whisper reads)
    // Start the camera already zoomed and centered on the courier, so frame one is composed.
    game.camera = {
      x: game.player.x - VIEW_W / 2,
      y: game.player.y - VIEW_H / 2,
      zoom: shotZoom(shotParam),
    };
  }
}

let last = performance.now();
function frame(now) {
  window.__frames = (window.__frames || 0) + 1;
  requestAnimationFrame(frame);
  try {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    game.tNow += dt;
    const live = started && (game.state === 'playing');

    updateCamera(live ? dt : 0.016);

    if (live) {
      game.elapsed += dt;
      if (!game.shotMode) {
        const world01 = screenToWorldCoords(input.mouse.x, input.mouse.y);
        input.aim = Math.atan2(world01.y - game.player.y, world01.x - game.player.x);
      } else {
        input.aim = game.player.aim;   // the staged aim stands
      }
      game.player.update(dt, input, game);
      if (!game.shotMode) game.creature.update(dt, game);   // staged frames keep their composed stalker
      game.pickups.update(dt, game.player, game);
      game.hurtPulse = Math.max(0, game.hurtPulse - dt * 0.8);
      // Sound that tracks the chase.
      game.audio.creak(game.tNow);
      game.audio.heartbeatFor(game.tNow, Math.hypot(game.creature.x - game.player.x, game.creature.y - game.player.y),
        TUNING.heartbeatNear, TUNING.heartbeatFar);
    }

    game.renderer.drawFrame(ctx, game, game.tNow);
    if (game.state === 'title') drawTitle(ctx, game.tNow);
    else drawHud(ctx, game);
    if (game.state === 'dead') drawDeath(ctx, game, game.tNow);
    if (game.state === 'escaped') drawEscape(ctx, game);
  } catch (e) {
    if (!window.__frameErr) window.__frameErr = e.message + ' :: ' + String(e.stack || '').split('\n')[1];
  }
}

// Mouse to world without the camera getter dance.
function screenToWorldCoords(mx, my) {
  return { x: mx + game.camera.x, y: my + game.camera.y };
}

requestAnimationFrame(frame);

// world.js — builds the undercroft: rooms, corridors, props, and where everything sits.

import { TILE, MAP_W, MAP_H, TUNING } from './config.js';
import { makeRng } from './rng.js';

export function buildWorld(seed) {
  // Try seeds until every fuse and the breaker are reachable from the player start.
  for (let attempt = 0; attempt < 24; attempt++) {
    const world = tryBuild(seed + attempt * 7919);
    if (world) return world;
  }
  return tryBuild(seed, { force: true });
}

function tryBuild(seed, opts = {}) {
  const rng = makeRng(seed);
  const grid = new Uint8Array(MAP_W * MAP_H);      // 0 wall, 1 floor
  const rooms = [];

  const fits = (x, y, w, h) => {
    if (x < 2 || y < 2 || x + w > MAP_W - 2 || y + h > MAP_H - 2) return false;
    for (let ty = y - 1; ty < y + h + 1; ty++)
      for (let tx = x - 1; tx < x + w + 1; tx++)
        if (grid[ty * MAP_W + tx]) return false;
    return true;
  };

  const carveRoom = (x, y, w, h) => {
    const room = { x, y, w, h, cx: x + (w >> 1), cy: y + (h >> 1) };
    rooms.push(room);
    for (let ty = y; ty < y + h; ty++)
      for (let tx = x; tx < x + w; tx++) grid[ty * MAP_W + tx] = 1;
    return room;
  };

  const carveCorridor = (ax, ay, bx, by) => {
    const widen = rng.chance(0.55) ? 1 : 0;
    let x = ax, y = ay;
    const stepX = () => { grid[y * MAP_W + x] = 1; if (widen && y + 1 < MAP_H - 1) grid[(y + 1) * MAP_W + x] = 1; };
    const stepY = () => { grid[y * MAP_W + x] = 1; if (widen && x + 1 < MAP_W - 1) grid[y * MAP_W + x + 1] = 1; };
    if (rng.chance(0.5)) { while (x !== bx) { x += Math.sign(bx - x); stepX(); } while (y !== by) { y += Math.sign(by - y); stepY(); } }
    else { while (y !== by) { y += Math.sign(by - y); stepY(); } while (x !== bx) { x += Math.sign(bx - x); stepX(); } }
  };

  // 7-9 rooms, placed until they fit.
  const roomCount = rng.int(7, 9);
  let guard = 300;
  while (rooms.length < roomCount && guard-- > 0) {
    const w = rng.int(5, 10), h = rng.int(5, 9);
    const x = rng.int(2, MAP_W - w - 2), y = rng.int(2, MAP_H - h - 2);
    if (fits(x, y, w, h)) carveRoom(x, y, w, h);
  }
  if (rooms.length < 5) return null;

  // Chain rooms nearest-first so the graph is connected, then a loop for sightlines.
  const connected = [rooms[0]];
  const rest = rooms.slice(1);
  while (rest.length) {
    let bestI = 0, bestD = Infinity, bestFrom = null;
    for (let i = 0; i < rest.length; i++) {
      for (const c of connected) {
        const d = Math.abs(rest[i].cx - c.cx) + Math.abs(rest[i].cy - c.cy);
        if (d < bestD) { bestD = d; bestI = i; bestFrom = c; }
      }
    }
    const r = rest.splice(bestI, 1)[0];
    carveCorridor(bestFrom.cx, bestFrom.cy, r.cx, r.cy);
    connected.push(r);
  }
  if (rooms.length > 3) {
    const [a, b] = [rooms[0], rooms[rooms.length - 1]];
    if (rng.chance(0.7)) carveCorridor(a.cx, a.cy, b.cx, b.cy);
  }

  // Distances from the start room decide who holds the breaker and the fuses.
  const start = rooms[0];
  const dist = bfsDistance(grid, start.cx, start.cy);
  for (const room of rooms.slice(1)) {
    if (dist[room.cy * MAP_W + room.cx] === undefined) return null;   // unreachable room
  }

  const farRooms = rooms.slice(1).sort((r1, r2) => dist[r2.cy * MAP_W + r2.cx] - dist[r1.cy * MAP_W + r1.cx]);
  const breakerRoom = farRooms[0];
  const fuseRooms = [farRooms[1], farRooms[2], farRooms[3] ?? farRooms[1]];
  if (new Set(fuseRooms).size < Math.min(3, farRooms.length)) return null;

  // Props: decor only (no collision), laid down per room for the lived-in look.
  const props = [];
  const PROP_TYPES = ['crate', 'barrel', 'shelf', 'desk', 'bed', 'pipes', 'rubble', 'stain', 'bones', 'chair'];
  for (const room of rooms) {
    const n = rng.int(3, 7);
    for (let i = 0; i < n; i++) {
      const tx = rng.int(room.x, room.x + room.w - 1);
      const ty = rng.int(room.y, room.y + room.h - 1);
      props.push({ type: rng.pick(PROP_TYPES), x: tx * TILE + TILE / 2, y: ty * TILE + TILE / 2, rot: rng.range(-0.3, 0.3), variant: rng.int(0, 2) });
    }
  }

  const tileCenter = (room, jitter = true) => ({
    x: room.cx * TILE + TILE / 2 + (jitter ? rng.range(-0.6, 0.6) * TILE : 0),
    y: room.cy * TILE + TILE / 2 + (jitter ? rng.range(-0.6, 0.6) * TILE : 0),
  });

  const playerStart = tileCenter(start, false);
  const breaker = { ...tileCenter(breakerRoom), fusesIn: 0, powered: false };
  const fuses = fuseRooms.map((room, i) => ({ id: i, ...tileCenter(room), taken: false }));
  const batteries = [];
  for (let i = 0; i < TUNING.batteryCount; i++) {
    const room = rng.pick(rooms.slice(1));
    batteries.push({ ...tileCenter(room), taken: false });
  }

  // The creature wakes in a mid-distance room, never the start.
  const midRooms = rooms.slice(1).filter(r => dist[r.cy * MAP_W + r.cx] > 6);
  const creatureSpawn = tileCenter((midRooms.length ? midRooms : rooms.slice(1))[0] ?? rooms[rooms.length - 1]);

  const walls = collectWallSegments(grid);

  return {
    seed, grid, rooms, props, walls,
    cols: MAP_W, rows: MAP_H,
    playerStart, breaker, fuses, batteries,
    creatureSpawn,
    spawnPoint: creatureSpawn,
  };
}

export function bfsDistance(grid, sx, sy) {
  const dist = new Int16Array(MAP_W * MAP_H).fill(-1);
  const queue = [sy * MAP_W + sx];
  dist[queue[0]] = 0;
  for (let head = 0; head < queue.length; head++) {
    const idx = queue[head];
    const x = idx % MAP_W, y = (idx / MAP_W) | 0;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx, ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= MAP_W || ny >= MAP_H) continue;
      const nIdx = ny * MAP_W + nx;
      if (grid[nIdx] && dist[nIdx] === -1) { dist[nIdx] = dist[idx] + 1; queue.push(nIdx); }
    }
  }
  return dist;
}

export function isFloor(world, px, py) {
  const tx = (px / TILE) | 0, ty = (py / TILE) | 0;
  if (tx < 0 || ty < 0 || tx >= MAP_W || ty >= MAP_H) return false;
  return world.grid[ty * MAP_W + tx] === 1;
}

export function bfsPath(world, fromX, fromY, toX, toY) {
  // Tile-granular path, used by the creature when direct steering is blocked.
  const start = ((fromY / TILE) | 0) * MAP_W + ((fromX / TILE) | 0);
  const goal = ((toY / TILE) | 0) * MAP_W + ((toX / TILE) | 0);
  if (start === goal) return null;
  const prev = new Int32Array(MAP_W * MAP_H).fill(-1);
  const seen = new Uint8Array(MAP_W * MAP_H);
  const queue = [start];
  seen[start] = 1;
  for (let head = 0; head < queue.length; head++) {
    const idx = queue[head];
    if (idx === goal) break;
    const x = idx % MAP_W, y = (idx / MAP_W) | 0;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx, ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= MAP_W || ny >= MAP_H) continue;
      const nIdx = ny * MAP_W + nx;
      if (world.grid[nIdx] && !seen[nIdx]) { seen[nIdx] = 1; prev[nIdx] = idx; queue.push(nIdx); }
    }
  }
  if (!seen[goal]) return null;
  const path = [];
  let cur = goal;
  while (cur !== start && cur !== -1) { path.push({ x: (cur % MAP_W) * TILE + TILE / 2, y: ((cur / MAP_W) | 0) * TILE + TILE / 2 }); cur = prev[cur]; }
  return path.reverse();
}

// One wall segment per floor/wall boundary edge; these block light and sight.
function collectWallSegments(grid) {
  const segments = [];
  const at = (x, y) => (x < 0 || y < 0 || x >= MAP_W || y >= MAP_H) ? 0 : grid[y * MAP_W + x];
  for (let y = 0; y < MAP_H; y++) {
    for (let x = 0; x < MAP_W; x++) {
      if (!at(x, y)) continue;
      const px = x * TILE, py = y * TILE;
      if (!at(x, y - 1)) segments.push([px, py, px + TILE, py]);
      if (!at(x, y + 1)) segments.push([px, py + TILE, px + TILE, py + TILE]);
      if (!at(x - 1, y)) segments.push([px, py, px, py + TILE]);
      if (!at(x + 1, y)) segments.push([px + TILE, py, px + TILE, py + TILE]);
    }
  }
  return segments;
}

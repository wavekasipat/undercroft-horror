// visibility.js — raycast visibility polygon and line-of-sight, so walls truly block the torch.

import { TILE } from './config.js';

// Build the polygon the player can see: rays to every nearby wall corner, sorted by angle.
export function computeVisibility(walls, ox, oy, radius) {
  const corners = [];
  for (const [x1, y1, x2, y2] of walls) {
    for (const [px, py] of [[x1, y1], [x2, y2]]) {
      const dx = px - ox, dy = py - oy;
      if (dx * dx + dy * dy <= radius * radius) corners.push([px, py, Math.atan2(dy, dx)]);
    }
  }
  const points = [];
  const hits = [];
  for (const [, , angle] of corners) {
    for (const da of [-0.0006, 0, 0.0006]) {
      const a = angle + da;
      const hit = castRay(walls, ox, oy, Math.cos(a), Math.sin(a), radius);
      if (hit) hits.push({ a, ...hit });
    }
  }
  hits.sort((p, q) => p.a - q.a);
  for (const h of hits) {
    const last = points[points.length - 1];
    if (!last || Math.abs(last[0] - h.x) > 0.5 || Math.abs(last[1] - h.y) > 0.5) points.push([h.x, h.y]);
  }
  return points;
}

function castRay(walls, ox, oy, dx, dy, maxDist) {
  let bestT = maxDist;
  for (const [x1, y1, x2, y2] of walls) {
    const sx = x1 - ox, sy = y1 - oy;
    const ex = x2 - ox, ey = y2 - oy;
    const den = dx * (sy - ey) - dy * (sx - ex);
    if (Math.abs(den) < 1e-9) continue;
    const t = (sx * ey - sy * ex) / den;
    const u = (sx * dy - sy * dx) / den;
    if (t > 0.0001 && u >= 0 && u <= 1 && t < bestT) bestT = t;
  }
  return bestT < maxDist ? { x: ox + dx * bestT, y: oy + dy * bestT } : { x: ox + dx * maxDist, y: oy + dy * maxDist };
}

// True if nothing blocks the segment between two world points.
export function hasLineOfSight(walls, ax, ay, bx, by) {
  const minX = Math.min(ax, bx), maxX = Math.max(ax, bx);
  const minY = Math.min(ay, by), maxY = Math.max(ay, by);
  const dx = bx - ax, dy = by - ay;
  for (const [x1, y1, x2, y2] of walls) {
    if (Math.max(x1, x2) < minX || Math.min(x1, x2) > maxX || Math.max(y1, y2) < minY || Math.min(y1, y2) > maxY) continue;
    const den = dx * (y1 - y2) - dy * (x1 - x2);
    if (Math.abs(den) < 1e-9) continue;
    const t = ((x1 - ax) * (y1 - y2) - (y1 - ay) * (x1 - x2)) / den;
    const u = ((x1 - ax) * dy - (y1 - ay) * dx) / den;
    if (t > 0.0001 && t < 0.9999 && u >= 0 && u <= 1) return false;
  }
  return true;
}

// Is a world point inside the torch cone (angle + range), used for fear and reveals?
export function inTorchCone(px, py, aim, halfAngle, range, tx, ty) {
  const dx = tx - px, dy = ty - py;
  const dist = Math.hypot(dx, dy);
  if (dist > range) return false;
  if (dist < 6) return true;
  let diff = Math.atan2(dy, dx) - aim;
  while (diff > Math.PI) diff -= 2 * Math.PI;
  while (diff < -Math.PI) diff += 2 * Math.PI;
  return Math.abs(diff) <= halfAngle;
}

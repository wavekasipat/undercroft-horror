// config.js — every tuning constant and the palette in one place.

export const TILE = 32;               // world pixels per tile
export const MAP_W = 48;              // map width in tiles
export const MAP_H = 36;              // map height in tiles
export const VIEW_W = 1280;           // viewport pixels
export const VIEW_H = 800;

// The palette: dark blue-black, one amber accent, pale greys for the thing.
export const PALETTE = {
  void:        '#030407',   // page / full darkness
  floorDeep:   '#14171d',
  floorLit:    '#3a352c',   // warm floor under the beam
  wallDeep:    '#181c23',
  wallFace:    '#262c36',
  wallEdge:    '#4a5464',
  amber:       '#ffb454',   // torch light, UI
  amberHot:    '#ffe3ae',   // beam core
  amberDeep:   '#7a4d1c',   // falloff
  bone:        '#c9d4dd',   // creature silhouette
  eye:         '#e8f1f4',   // eye glint
  blood:       '#8c2f2f',   // hurt pulse only
  text:        '#e8d9b8',
  textDim:     '#8a8371',
};

export const TUNING = {
  playerRadius: 11,
  playerWalk: 132,        // px/s
  playerSneak: 78,
  playerAccel: 900,
  torchRange: 258,        // px, cone length
  torchHalfAngle: 0.48,   // radians each side of aim
  torchDrainPerSec: 1.8,  // battery %/s with torch on
  torchFlicker: 0.08,
  ambientGlow: 46,        // px radius of the player's own faint glow
  batteryPickup: 35,
  batteryCount: 5,
  fuseCount: 3,
  hpMax: 3,
  invulnSec: 2.0,
  hitKnockback: 190,
  creatureBaseSpeed: 62,
  creatureSpeedPerFuse: 14,
  creatureFearRate: 0.55,   // fear/sec while held in the beam
  creatureFearDecay: 0.25,
  creatureRecoilSec: 2.4,
  creatureRecoilShrink: 0.55, // recoil time lost per fuse collected
  creatureTouchRange: 20,
  creatureRelocDist: 26 * TILE,
  creatureRelocSec: 12,
  noiseWalk: 5.5 * TILE,    // noise radius the creature hears
  noiseSneak: 1.8 * TILE,
  heartbeatNear: 3.0 * TILE,
  heartbeatFar: 14 * TILE,
  interactionRange: 1.35 * TILE,
};

// Creature escalation stages: the fear it feels melts as the player gets closer to leaving.
export const ESCALATION = [
  { at: 0, speedMul: 1.00, recoilMul: 1.00, huntMul: 1.00 },
  { at: 1, speedMul: 1.22, recoilMul: 0.72, huntMul: 1.25 },
  { at: 2, speedMul: 1.45, recoilMul: 0.50, huntMul: 1.55 },
  { at: 3, speedMul: 1.70, recoilMul: 0.33, huntMul: 1.90 },
];

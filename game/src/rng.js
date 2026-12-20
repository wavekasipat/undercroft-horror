// rng.js — one seeded PRNG (mulberry32) so a seed rebuilds the same undercroft.

export function makeRng(seed) {
  let a = seed >>> 0;
  const next = () => {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return {
    next,
    range: (lo, hi) => lo + next() * (hi - lo),
    int: (lo, hi) => Math.floor(lo + next() * (hi - lo + 1)),
    pick: (arr) => arr[Math.floor(next() * arr.length)],
    chance: (p) => next() < p,
  };
}

// Cheap 1D value noise for flicker and sway; smooth enough at game rates.
export function makeNoise(seed) {
  const rng = makeRng(seed);
  const table = Array.from({ length: 512 }, () => rng.next());
  return (t) => {
    const i = Math.floor(t) & 511;
    const j = (i + 1) & 511;
    const f = t - Math.floor(t);
    const u = f * f * (3 - 2 * f);
    return table[i] * (1 - u) + table[j] * u;
  };
}

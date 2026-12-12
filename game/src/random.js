// Deterministic randomness for Lantern Hollow. A seed from the URL (?seed=N)
// always grows the same hedge maze and hides the sun shards in the same
// corners, so a run can be replayed, screenshotted and tested exactly.

// mulberry32: a tiny, well-distributed 32-bit generator. Returns a function
// producing floats in [0, 1).
export function makeRng(seed) {
  let state = (seed >>> 0) || 0x9e3779b9;
  return function next() {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Mix a base seed with a level index so each of the three mazes differs
// while the whole run stays reproducible from the one URL seed.
export function levelSeed(baseSeed, levelIndex) {
  let h = (baseSeed >>> 0) ^ Math.imul(levelIndex + 1, 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return (h ^ (h >>> 16)) >>> 0;
}

// A stable per-cell hash in [0, 1): leaf speckles and stone cracks are drawn
// from this, so decoration never flickers between frames.
export function cellHash(x, y, salt = 0) {
  let h = Math.imul(x + 1, 0x27d4eb2f) ^ Math.imul(y + 1, 0x165667b1) ^ Math.imul(salt + 1, 0x9fb21c65);
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
  return ((h ^ (h >>> 13)) >>> 0) / 4294967296;
}

export function shuffleInPlace(items, rng) {
  for (let i = items.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = items[i];
    items[i] = items[j];
    items[j] = tmp;
  }
  return items;
}

export function readSeedFromUrl(search) {
  const params = new URLSearchParams(search || '');
  const raw = params.get('seed');
  if (raw === null) return null;
  const value = Number.parseInt(raw, 10);
  return Number.isFinite(value) ? value >>> 0 : null;
}

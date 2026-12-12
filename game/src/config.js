// Lantern Hollow — shared constants: the three hedge mazes Pip must cross,
// the dusk palette every renderer draws from, and movement tuning.

export const LEVELS = [
  { name: 'Dusk Gate', cols: 15, rows: 11, shards: 3, blurb: 'The garden gate at last light.' },
  { name: 'Firefly Thicket', cols: 21, rows: 15, shards: 3, blurb: 'Deeper hedges, thicker dark.' },
  { name: 'Ember Deep', cols: 25, rows: 19, shards: 4, blurb: 'The last hollow before home.' },
];

export const VIEW = {
  canvasWidth: 892,
  canvasHeight: 548,
  minimapWidth: 272,
  minimapHeight: 206,
  margin: 18,
};

// Cells per second while Pip glides between two cells. Fast enough that a
// held key feels responsive, slow enough that the lantern trail reads.
export const GLIDE_CELLS_PER_SECOND = 9;

// How far Pip's lantern reveals the minimap, in cells (a diamond radius).
export const LANTERN_RADIUS = 2;

export const PALETTE = {
  skyTop: '#2b2348',
  skyMid: '#5b3a63',
  skyLow: '#c96f4a',
  horizonGlow: '#ffb36b',
  floorA: '#4a4360',
  floorB: '#423c57',
  floorEdge: 'rgba(255,214,170,0.10)',
  hedgeDark: '#1d3a2a',
  hedgeMid: '#2c5a3c',
  hedgeLight: '#4c8a52',
  leafSpeck: '#79b96a',
  shardCore: '#fff3b0',
  shardGlow: '#ffc94d',
  exitLocked: '#8d93a8',
  exitOpen: '#57e389',
  exitStone: '#6e7390',
  exitStoneDark: '#4c5069',
  pipBody: '#ffe9a3',
  pipWing: 'rgba(220,240,255,0.75)',
  lanternFlame: '#ffcf6e',
  ink: '#f6ead8',
  inkDim: '#cbb9d9',
};

export const DIRECTIONS = [
  { name: 'north', dx: 0, dy: -1, wall: 0, opposite: 2 },
  { name: 'east', dx: 1, dy: 0, wall: 1, opposite: 3 },
  { name: 'south', dx: 0, dy: 1, wall: 2, opposite: 0 },
  { name: 'west', dx: -1, dy: 0, wall: 3, opposite: 1 },
];

export function directionByName(name) {
  return DIRECTIONS.find((d) => d.name === name) || null;
}

export function formatClock(totalMs) {
  const seconds = Math.max(0, Math.floor(totalMs / 1000));
  const mm = String(Math.floor(seconds / 60)).padStart(2, '0');
  const ss = String(seconds % 60).padStart(2, '0');
  return `${mm}:${ss}`;
}

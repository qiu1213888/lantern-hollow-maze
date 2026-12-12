// Lantern Hollow — game state and rules.
//
// Pip the firefly crosses three hedge mazes at dusk. Each maze hides sun
// shards; collecting them all lights the EXIT gate, and stepping through
// the gate ends the level. The run is timed and step-counted across all
// three mazes, and the side map inks in wherever Pip's lantern has been.
//
// Movement is one cell at a time with a smooth glide; a direction pressed
// mid-glide is buffered (one deep) so fast play never drops a turn, and
// clicking a cell walks the shortest open route there automatically.

import { LEVELS, LANTERN_RADIUS, GLIDE_CELLS_PER_SECOND, formatClock } from './config.js';
import { levelSeed, readSeedFromUrl } from './random.js';
import { generateMaze, placeShards, findPath, canStep, cellKey, mazeFingerprint } from './maze.js';
import { drawScene, drawMinimap, computeLayout } from './render.js';
import { bindInput, makeCellPicker } from './input.js';
import {
  ensureAudio, setMuted, isMuted, startAmbience,
  playStep, playBump, playShard, playGateOpen, playLevelClear, playVictory,
} from './audio.js';

const board = document.getElementById('board');
const boardCtx = board.getContext('2d');
const minimapCtx = document.getElementById('minimap').getContext('2d');
const el = {
  levelName: document.getElementById('level-name'),
  time: document.getElementById('hud-time'),
  steps: document.getElementById('hud-steps'),
  shards: document.getElementById('hud-shards'),
  gate: document.getElementById('hud-gate'),
  mapPercent: document.getElementById('map-percent'),
  mapBarFill: document.getElementById('map-bar-fill'),
  message: document.getElementById('message'),
  title: document.getElementById('overlay-title'),
  banner: document.getElementById('overlay-banner'),
  bannerTitle: document.getElementById('banner-title'),
  bannerText: document.getElementById('banner-text'),
  win: document.getElementById('overlay-win'),
  winTime: document.getElementById('win-time'),
  winSteps: document.getElementById('win-steps'),
  winShards: document.getElementById('win-shards'),
  winBest: document.getElementById('win-best'),
  muteButton: document.getElementById('btn-mute'),
};

const params = new URLSearchParams(window.location.search);
const fixedSeed = readSeedFromUrl(window.location.search);
const shotMode = params.get('shot');

const state = {
  phase: 'title', // title | playing | banner | win
  seed: fixedSeed ?? Math.floor(Math.random() * 900000) + 1000,
  levelIndex: 0,
  maze: null,
  shards: [],
  player: { x: 0, y: 0, px: 0, py: 0, facing: { dx: 1, dy: 0 } },
  explored: new Set(),
  gateOpen: false,
  levelSteps: 0,
  levelTimeMs: 0,
  totalSteps: 0,
  totalTimeMs: 0,
  totalShards: 0,
  bestTimeMs: null,
  glide: null, // { fromX, fromY, toX, toY, t }
  pathQueue: [],
  queuedDir: null,
  layout: null,
};

function setMessage(text) {
  el.message.textContent = text;
}

function shardsCollected() {
  return state.shards.filter((s) => s.taken).length;
}

function exploredPercent() {
  const total = state.maze.cols * state.maze.rows;
  return Math.round((state.explored.size / total) * 100);
}

function loadLevel(index) {
  const spec = LEVELS[index];
  const seed = levelSeed(state.seed, index);
  state.levelIndex = index;
  state.maze = generateMaze(spec.cols, spec.rows, seed);
  state.shards = placeShards(state.maze, spec.shards, seed);
  state.player = {
    x: state.maze.start.x,
    y: state.maze.start.y,
    px: state.maze.start.x,
    py: state.maze.start.y,
    facing: { dx: 1, dy: 0 },
  };
  state.explored = new Set();
  state.gateOpen = false;
  state.levelSteps = 0;
  state.levelTimeMs = 0;
  state.glide = null;
  state.pathQueue = [];
  state.queuedDir = null;
  state.layout = computeLayout(state.maze);
  revealAround(state.player.x, state.player.y);
  el.levelName.textContent = `Level ${index + 1} · ${spec.name} — ${spec.blurb}`;
  setMessage(`Level ${index + 1}: collect ${spec.shards} sun shards ◆ to light the EXIT gate.`);
  updateHud();
}

// The lantern inks a diamond of map around Pip; hedges glow through a
// little, so the map fills generously as Pip roams.
function revealAround(cx, cy) {
  for (let dy = -LANTERN_RADIUS; dy <= LANTERN_RADIUS; dy++) {
    for (let dx = -LANTERN_RADIUS; dx <= LANTERN_RADIUS; dx++) {
      if (Math.abs(dx) + Math.abs(dy) > LANTERN_RADIUS) continue;
      const x = cx + dx;
      const y = cy + dy;
      if (x >= 0 && y >= 0 && x < state.maze.cols && y < state.maze.rows) {
        state.explored.add(cellKey(x, y));
      }
    }
  }
}

function updateHud() {
  el.time.textContent = formatClock(state.totalTimeMs + state.levelTimeMs);
  el.steps.textContent = String(state.totalSteps + state.levelSteps);
  const got = shardsCollected();
  el.shards.textContent = '●'.repeat(got) + '○'.repeat(state.shards.length - got);
  el.gate.textContent = state.gateOpen ? 'Gate open → EXIT' : 'Gate locked';
  el.gate.classList.toggle('gate-open', state.gateOpen);
  const pct = exploredPercent();
  el.mapPercent.textContent = `${pct}%`;
  el.mapBarFill.style.width = `${pct}%`;
}

function showOnly(overlay) {
  for (const node of [el.title, el.banner, el.win]) {
    node.hidden = node !== overlay;
  }
}

function startRun(newSeed = null) {
  if (newSeed !== null) state.seed = newSeed;
  state.totalSteps = 0;
  state.totalTimeMs = 0;
  state.totalShards = 0;
  loadLevel(0);
  state.phase = 'playing';
  showOnly(null);
  ensureAudio();
  startAmbience();
  updateHud();
}

function restartLevel() {
  if (state.phase !== 'playing' && state.phase !== 'banner') return;
  loadLevel(state.levelIndex);
  state.phase = 'playing';
  showOnly(null);
  updateHud();
}

// ---- movement -----------------------------------------------------------

function isExitCell(x, y) {
  return x === state.maze.exit.x && y === state.maze.exit.y;
}

// Try to begin gliding one cell in `dir`. Returns false (with a soft bump)
// when a hedge or the still-locked gate bars the way.
function beginStep(dir, { quiet = false } = {}) {
  const { x, y } = state.player;
  state.player.facing = { dx: dir.dx, dy: dir.dy };
  if (!canStep(state.maze, x, y, dir)) {
    if (!quiet) playBump();
    return false;
  }
  const nx = x + dir.dx;
  const ny = y + dir.dy;
  // Stepping onto the gate's threshold is allowed even while it is chained
  // (the arch can sit on the only route to a shard); it just does not open
  // until every shard is home — arriveAtCell says so.
  if (isExitCell(nx, ny) && !state.gateOpen && !quiet) {
    const left = state.shards.length - shardsCollected();
    setMessage(`The EXIT gate is chained — ${left} sun shard${left === 1 ? '' : 's'} still to find ◆`);
  }
  state.glide = { fromX: x, fromY: y, toX: nx, toY: ny, t: 0 };
  return true;
}

function directionToward(from, to) {
  const dx = Math.sign(to.x - from.x);
  const dy = Math.sign(to.y - from.y);
  return { dx, dy, wall: dx === 1 ? 1 : dx === -1 ? 3 : dy === 1 ? 2 : 0 };
}

// Everything that happens when Pip arrives on a cell: count the step, ink
// the map, pick up a shard, or slip through the lit gate.
function arriveAtCell(x, y, { instant = false } = {}) {
  state.player.x = x;
  state.player.y = y;
  state.player.px = x;
  state.player.py = y;
  state.levelSteps += 1;
  revealAround(x, y);

  const shard = state.shards.find((s) => !s.taken && s.x === x && s.y === y);
  if (shard) {
    shard.taken = true;
    const got = shardsCollected();
    if (!instant) playShard(got, state.shards.length);
    if (got >= state.shards.length && !state.gateOpen) {
      state.gateOpen = true;
      revealAround(state.maze.exit.x, state.maze.exit.y);
      if (!instant) playGateOpen();
      setMessage('✦ Every shard gathered — the EXIT gate is lit green. Head for the arch!');
    } else {
      setMessage(`Sun shard ${got} of ${state.shards.length} ◆ — the gate glows a little brighter.`);
    }
  }

  if (isExitCell(x, y) && !state.gateOpen) {
    const left = state.shards.length - shardsCollected();
    setMessage(`Chained shut — ${left} sun shard${left === 1 ? '' : 's'} still to find ◆`);
  }
  updateHud();
  if (isExitCell(x, y) && state.gateOpen) {
    completeLevel(instant);
  }
}

function completeLevel(instant = false) {
  state.totalSteps += state.levelSteps;
  state.totalTimeMs += state.levelTimeMs;
  state.totalShards += shardsCollected();
  state.levelSteps = 0;
  state.levelTimeMs = 0;
  state.pathQueue = [];
  state.queuedDir = null;
  state.glide = null;

  const isLast = state.levelIndex >= LEVELS.length - 1;
  if (isLast) {
    state.phase = 'win';
    if (state.bestTimeMs === null || state.totalTimeMs < state.bestTimeMs) {
      state.bestTimeMs = state.totalTimeMs;
    }
    el.winTime.textContent = formatClock(state.totalTimeMs);
    el.winSteps.textContent = String(state.totalSteps);
    el.winShards.textContent = String(state.totalShards);
    el.winBest.textContent = formatClock(state.bestTimeMs);
    showOnly(el.win);
    if (!instant) playVictory();
    setMessage('Home before full dark — all three hollows crossed ✦');
    updateHud();
    return;
  }

  const next = state.levelIndex + 1;
  if (instant) {
    loadLevel(next);
    state.phase = 'playing';
    showOnly(null);
    return;
  }
  state.phase = 'banner';
  el.bannerTitle.textContent = `${LEVELS[state.levelIndex].name} crossed!`;
  el.bannerText.textContent = `Through the gate in ${formatClock(state.totalTimeMs)} so far — next, ${LEVELS[next].name}…`;
  showOnly(el.banner);
  playLevelClear();
  updateHud();
  window.setTimeout(() => {
    if (state.phase !== 'banner') return;
    loadLevel(next);
    state.phase = 'playing';
    showOnly(null);
    updateHud();
  }, 1500);
}

function onDirection(dir) {
  ensureAudio();
  if (state.phase !== 'playing') return;
  state.pathQueue = [];
  if (state.glide) {
    state.queuedDir = dir;
    return;
  }
  beginStep(dir);
}

// Click-to-walk: shortest open route, treating the chained gate as blocked.
function walkToCell(x, y, { stopBeforeExit = false, maxSteps = Infinity, instant = false } = {}) {
  if (state.phase !== 'playing') return [];
  const blocked = state.gateOpen ? null : new Set([cellKey(state.maze.exit.x, state.maze.exit.y)]);
  const from = { x: state.player.x, y: state.player.y };
  // Prefer a route that keeps off the chained gate; if the gate cell is
  // the only way through, walk across its threshold instead of refusing.
  let path = findPath(state.maze, from, { x, y }, blocked) ?? findPath(state.maze, from, { x, y });
  if (!path) {
    setMessage('No open way there — the hedges say otherwise.');
    return [];
  }
  if (stopBeforeExit && path.length > 0 && isExitCell(path[path.length - 1].x, path[path.length - 1].y)) {
    path = path.slice(0, -1);
  }
  if (path.length > maxSteps) path = path.slice(0, maxSteps);

  if (instant) {
    for (const cell of path) {
      if (state.phase !== 'playing') break;
      state.player.facing = {
        dx: Math.sign(cell.x - state.player.x),
        dy: Math.sign(cell.y - state.player.y),
      };
      arriveAtCell(cell.x, cell.y, { instant: true });
    }
    return path;
  }
  state.pathQueue = path;
  state.queuedDir = null;
  return path;
}

function update(dtMs) {
  if (state.phase !== 'playing') return;
  state.levelTimeMs += dtMs;

  if (state.glide) {
    const glide = state.glide;
    glide.t += (dtMs / 1000) * GLIDE_CELLS_PER_SECOND;
    const t = Math.min(1, glide.t);
    state.player.px = glide.fromX + (glide.toX - glide.fromX) * t;
    state.player.py = glide.fromY + (glide.toY - glide.fromY) * t;
    if (glide.t >= 1) {
      state.glide = null;
      playStep();
      arriveAtCell(glide.toX, glide.toY);
    }
  }

  if (state.phase === 'playing' && !state.glide) {
    if (state.queuedDir) {
      const dir = state.queuedDir;
      state.queuedDir = null;
      beginStep(dir);
    } else if (state.pathQueue.length > 0) {
      const next = state.pathQueue[0];
      const dir = directionToward(state.player, next);
      if (beginStep(dir, { quiet: true })) {
        state.pathQueue.shift();
      } else {
        state.pathQueue = [];
      }
    }
  }
  updateHud();
}

// ---- screenshot staging (?shot=title|play|gate|win) --------------------
// Poses are reached with the game's own start / walk / collect / complete
// calls — the same code a player drives — just stepped instantly, with the
// clock set from the steps actually walked. Nothing is faked or composited.

function stageShot(mode) {
  if (mode === 'title') return;
  startRun(state.seed);
  const pace = () => {
    state.levelTimeMs = state.levelSteps * 850;
  };

  if (mode === 'play') {
    const first = state.shards[0];
    walkToCell(first.x, first.y, { instant: true });
    const second = state.shards.find((s) => !s.taken);
    if (second) walkToCell(second.x, second.y, { instant: true, maxSteps: 9 });
    pace();
    setMessage('One shard home ◆ — the map fills wherever the lantern has been.');
  } else if (mode === 'gate') {
    for (const shard of [...state.shards]) {
      walkToCell(shard.x, shard.y, { instant: true });
    }
    walkToCell(state.maze.exit.x, state.maze.exit.y, { instant: true, stopBeforeExit: true });
    pace();
  } else if (mode === 'win') {
    for (let level = 0; level < LEVELS.length; level++) {
      for (const shard of [...state.shards]) {
        walkToCell(shard.x, shard.y, { instant: true });
      }
      state.levelTimeMs = state.levelSteps * 820;
      walkToCell(state.maze.exit.x, state.maze.exit.y, { instant: true });
    }
  }
  updateHud();
}

// ---- wiring --------------------------------------------------------------

function toggleMute() {
  ensureAudio();
  const nowMuted = setMuted(!isMuted());
  el.muteButton.textContent = nowMuted ? '🔇 Muted (M)' : '🔊 Sound on (M)';
}

bindInput({
  canvas: board,
  onDirection,
  onCellClick: (x, y) => {
    ensureAudio();
    walkToCell(x, y);
  },
  onStart: () => {
    if (state.phase === 'title') startRun(state.seed);
    else if (state.phase === 'win') startRun(fixedSeed ?? Math.floor(Math.random() * 900000) + 1000);
  },
  onRestart: restartLevel,
  onToggleMute: toggleMute,
  cellFromEvent: makeCellPicker(board, () => state.layout, () => state.maze),
});

document.getElementById('btn-start').addEventListener('click', () => startRun(state.seed));
document.getElementById('btn-again').addEventListener('click', () =>
  startRun(fixedSeed ?? Math.floor(Math.random() * 900000) + 1000));
document.getElementById('btn-restart').addEventListener('click', restartLevel);
el.muteButton.addEventListener('click', toggleMute);

loadLevel(0);
if (shotMode) stageShot(shotMode);
updateHud();

let lastFrame = performance.now();
function frame(now) {
  const dt = Math.min(50, now - lastFrame);
  lastFrame = now;
  update(dt);
  state.layout = drawScene(boardCtx, state, now);
  drawMinimap(minimapCtx, state);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// Test hook: lets headless checks read the true state and drive the same
// start / walk calls a player uses. Harmless in normal play.
window.__game = {
  version: 'lantern-hollow-1',
  start: () => startRun(state.seed),
  restart: restartLevel,
  walkTo: (x, y) => walkToCell(x, y),
  fingerprint: () => mazeFingerprint(state.maze, state.shards),
  snapshot() {
    return {
      phase: state.phase,
      seed: state.seed,
      levelIndex: state.levelIndex,
      levelName: LEVELS[state.levelIndex].name,
      cols: state.maze.cols,
      rows: state.maze.rows,
      walls: state.maze.walls,
      start: state.maze.start,
      exit: state.maze.exit,
      shards: state.shards.map((s) => ({ x: s.x, y: s.y, taken: s.taken })),
      player: { x: state.player.x, y: state.player.y, px: state.player.px, py: state.player.py },
      gliding: Boolean(state.glide),
      gateOpen: state.gateOpen,
      steps: state.totalSteps + state.levelSteps,
      levelSteps: state.levelSteps,
      elapsedMs: state.totalTimeMs + state.levelTimeMs,
      exploredCount: state.explored.size,
      exploredPercent: exploredPercent(),
      message: el.message.textContent,
      totals: { steps: state.totalSteps, timeMs: state.totalTimeMs, shards: state.totalShards },
      bestTimeMs: state.bestTimeMs,
      fingerprint: mazeFingerprint(state.maze, state.shards),
    };
  },
};

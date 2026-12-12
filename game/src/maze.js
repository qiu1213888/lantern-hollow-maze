// Maze generation and route-finding for Lantern Hollow.
//
// A maze is a grid of cells; each cell records four walls as
// [north, east, south, west] booleans. Generation is a recursive-backtracker
// walk (iterative, so big grids cannot overflow the stack): every cell is
// reachable from every other, so a solution always exists, and the winding
// dead ends are where the sun shards like to hide.

import { DIRECTIONS } from './config.js';
import { makeRng, shuffleInPlace } from './random.js';

export function cellKey(x, y) {
  return `${x},${y}`;
}

export function inBounds(maze, x, y) {
  return x >= 0 && y >= 0 && x < maze.cols && y < maze.rows;
}

export function generateMaze(cols, rows, seed) {
  const rng = makeRng(seed);
  const walls = [];
  for (let y = 0; y < rows; y++) {
    const row = [];
    for (let x = 0; x < cols; x++) row.push([true, true, true, true]);
    walls.push(row);
  }

  const visited = new Set([cellKey(0, rows - 1)]);
  const stack = [{ x: 0, y: rows - 1 }];
  while (stack.length > 0) {
    const current = stack[stack.length - 1];
    const options = [];
    for (const dir of DIRECTIONS) {
      const nx = current.x + dir.dx;
      const ny = current.y + dir.dy;
      if (nx < 0 || ny < 0 || nx >= cols || ny >= rows) continue;
      if (!visited.has(cellKey(nx, ny))) options.push({ dir, nx, ny });
    }
    if (options.length === 0) {
      stack.pop();
      continue;
    }
    const pick = options[Math.floor(rng() * options.length)];
    walls[current.y][current.x][pick.dir.wall] = false;
    walls[pick.ny][pick.nx][pick.dir.opposite] = false;
    visited.add(cellKey(pick.nx, pick.ny));
    stack.push({ x: pick.nx, y: pick.ny });
  }

  // Braid the maze: knock through a wall at about half the dead ends so
  // loops appear. A pure tree maze forces one enormous snake of a route
  // (and makes the exit cell a cut vertex that can strand a shard behind
  // the locked gate); loops give route choices and a wrong turn an exit.
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      const open = walls[y][x].filter((w) => !w).length;
      if (open !== 1 || rng() > 0.8) continue;
      const closed = DIRECTIONS.filter((dir) => {
        const nx = x + dir.dx;
        const ny = y + dir.dy;
        return walls[y][x][dir.wall] && nx >= 0 && ny >= 0 && nx < cols && ny < rows;
      });
      if (closed.length === 0) continue;
      const dir = closed[Math.floor(rng() * closed.length)];
      walls[y][x][dir.wall] = false;
      walls[y + dir.dy][x + dir.dx][dir.opposite] = false;
    }
  }

  // A second, sparser pass knocks through roughly one interior hedge in
  // twelve wherever it stands. Without it the spanning tree's routes snake
  // for hundreds of steps; with it a level plays in a few dozen decisions
  // while wrong turns still cost time.
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      for (const dir of [DIRECTIONS[1], DIRECTIONS[2]]) {
        const nx = x + dir.dx;
        const ny = y + dir.dy;
        if (nx >= cols || ny >= rows || !walls[y][x][dir.wall]) continue;
        if (rng() > 0.16) continue;
        walls[y][x][dir.wall] = false;
        walls[ny][nx][dir.opposite] = false;
      }
    }
  }

  return {
    cols,
    rows,
    walls,
    start: { x: 0, y: rows - 1 },
    exit: { x: cols - 1, y: 0 },
  };
}

// Open neighbours of a cell: the directions with no hedge in the way.
export function openNeighbours(maze, x, y) {
  const result = [];
  for (const dir of DIRECTIONS) {
    if (maze.walls[y][x][dir.wall]) continue;
    const nx = x + dir.dx;
    const ny = y + dir.dy;
    if (inBounds(maze, nx, ny)) result.push({ dir, x: nx, y: ny });
  }
  return result;
}

export function canStep(maze, x, y, dir) {
  if (!inBounds(maze, x, y) || maze.walls[y][x][dir.wall]) return false;
  return inBounds(maze, x + dir.dx, y + dir.dy);
}

// Breadth-first distances from one cell to everywhere reachable.
// `blocked` may name extra cells (e.g. a still-locked exit gate).
export function distanceMap(maze, from, blocked = null) {
  const dist = new Map([[cellKey(from.x, from.y), 0]]);
  const queue = [{ x: from.x, y: from.y }];
  for (let head = 0; head < queue.length; head++) {
    const cell = queue[head];
    const d = dist.get(cellKey(cell.x, cell.y));
    for (const next of openNeighbours(maze, cell.x, cell.y)) {
      const key = cellKey(next.x, next.y);
      if (dist.has(key)) continue;
      if (blocked && blocked.has(key)) continue;
      dist.set(key, d + 1);
      queue.push({ x: next.x, y: next.y });
    }
  }
  return dist;
}

// Shortest route between two cells as a list of cells to step onto
// (excluding the starting cell, including the goal), or null if cut off.
export function findPath(maze, from, to, blocked = null) {
  if (from.x === to.x && from.y === to.y) return [];
  const parent = new Map([[cellKey(from.x, from.y), null]]);
  const queue = [{ x: from.x, y: from.y }];
  for (let head = 0; head < queue.length; head++) {
    const cell = queue[head];
    for (const next of openNeighbours(maze, cell.x, cell.y)) {
      const key = cellKey(next.x, next.y);
      if (parent.has(key)) continue;
      if (blocked && blocked.has(key) && !(next.x === to.x && next.y === to.y)) continue;
      parent.set(key, cell);
      if (next.x === to.x && next.y === to.y) {
        const path = [];
        let cursor = { x: next.x, y: next.y };
        while (cursor && !(cursor.x === from.x && cursor.y === from.y)) {
          path.push(cursor);
          cursor = parent.get(cellKey(cursor.x, cursor.y));
        }
        return path.reverse();
      }
      queue.push({ x: next.x, y: next.y });
    }
  }
  return null;
}

// Hide `count` sun shards: far from the start, far from the exit, and spread
// apart from each other, preferring dead ends so a wrong turn can pay off.
// Deterministic for a given maze and seed.
export function placeShards(maze, count, seed) {
  const rng = makeRng(seed ^ 0x51ab3);
  const fromStart = distanceMap(maze, maze.start);
  const fromExit = distanceMap(maze, maze.exit);
  const candidates = [];
  for (let y = 0; y < maze.rows; y++) {
    for (let x = 0; x < maze.cols; x++) {
      if ((x === maze.start.x && y === maze.start.y) || (x === maze.exit.x && y === maze.exit.y)) continue;
      const dStart = fromStart.get(cellKey(x, y)) ?? 0;
      const dExit = fromExit.get(cellKey(x, y)) ?? 0;
      const degree = openNeighbours(maze, x, y).length;
      candidates.push({ x, y, dStart, dExit, deadEnd: degree === 1 });
    }
  }
  shuffleInPlace(candidates, rng);
  const longest = Math.max(...candidates.map((c) => c.dStart), 1);
  const chosen = [];
  while (chosen.length < count && candidates.length > 0) {
    let best = null;
    let bestScore = -Infinity;
    // Distances from already-chosen shards, computed once per round.
    const chosenMaps = chosen.map((s) => distanceMap(maze, s));
    for (const c of candidates) {
      if (chosen.some((s) => s.x === c.x && s.y === c.y)) continue;
      let spread = longest;
      for (const map of chosenMaps) {
        spread = Math.min(spread, map.get(cellKey(c.x, c.y)) ?? 0);
      }
      // Distances are capped in the score: shards should be a trek, not
      // always the single farthest cell in the hollow, or every level
      // becomes a hundred-step commute between extremes.
      const cap = longest * 0.55;
      const score =
        Math.min(c.dStart, cap) * 1.4 +
        Math.min(c.dExit, cap) * 0.5 +
        Math.min(spread, cap) * 1.8 +
        (c.deadEnd ? longest * 0.35 : 0);
      if (score > bestScore) {
        bestScore = score;
        best = c;
      }
    }
    if (!best) break;
    chosen.push({ x: best.x, y: best.y, taken: false });
  }
  return chosen;
}

// A compact fingerprint of walls + shards, used by the determinism test hook.
export function mazeFingerprint(maze, shards) {
  let bits = '';
  for (let y = 0; y < maze.rows; y++) {
    for (let x = 0; x < maze.cols; x++) {
      bits += maze.walls[y][x].map((w) => (w ? '1' : '0')).join('');
    }
  }
  const shardPart = shards.map((s) => cellKey(s.x, s.y)).sort().join(';');
  let hash = 0x811c9dc5;
  const text = `${maze.cols}x${maze.rows}:${bits}:${shardPart}`;
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
}

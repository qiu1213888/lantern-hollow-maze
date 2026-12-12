// Canvas rendering for Lantern Hollow. Everything is drawn with code —
// dusk sky, stone-slab floors, leafy hedge walls, a stone exit arch, sun
// shards, drifting fireflies and Pip the lantern firefly. No image assets.
// The minimap on the side panel only inks in cells Pip's lantern has
// actually reached, so the map visibly fills as the maze is explored.

import { PALETTE, VIEW } from './config.js';
import { cellHash } from './random.js';
import { cellKey } from './maze.js';

export function computeLayout(maze) {
  const availW = VIEW.canvasWidth - VIEW.margin * 2;
  const availH = VIEW.canvasHeight - VIEW.margin * 2;
  const cell = Math.floor(Math.min(availW / maze.cols, availH / maze.rows));
  return {
    cell,
    originX: Math.round((VIEW.canvasWidth - cell * maze.cols) / 2),
    originY: Math.round((VIEW.canvasHeight - cell * maze.rows) / 2),
  };
}

export function cellCentre(layout, x, y) {
  return {
    px: layout.originX + (x + 0.5) * layout.cell,
    py: layout.originY + (y + 0.5) * layout.cell,
  };
}

function drawSky(ctx, nowMs) {
  const grad = ctx.createLinearGradient(0, 0, 0, VIEW.canvasHeight);
  grad.addColorStop(0, PALETTE.skyTop);
  grad.addColorStop(0.55, PALETTE.skyMid);
  grad.addColorStop(1, PALETTE.skyLow);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, VIEW.canvasWidth, VIEW.canvasHeight);

  // A low harvest moon (kept clear of the exit corner) and early stars.
  const moonX = 66;
  const moonY = 58;
  const halo = ctx.createRadialGradient(moonX, moonY, 4, moonX, moonY, 74);
  halo.addColorStop(0, 'rgba(255,226,170,0.55)');
  halo.addColorStop(1, 'rgba(255,226,170,0)');
  ctx.fillStyle = halo;
  ctx.fillRect(moonX - 80, moonY - 80, 160, 160);
  ctx.fillStyle = '#ffe9bd';
  ctx.beginPath();
  ctx.arc(moonX, moonY, 21, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(214,178,130,0.5)';
  ctx.beginPath();
  ctx.arc(moonX - 7, moonY - 4, 4, 0, Math.PI * 2);
  ctx.arc(moonX + 8, moonY + 7, 3, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = 'rgba(255,244,214,0.8)';
  for (let i = 0; i < 70; i++) {
    const sx = cellHash(i, 7, 31) * VIEW.canvasWidth;
    const sy = cellHash(i, 13, 47) * VIEW.canvasHeight * 0.5;
    const twinkle = 0.45 + 0.55 * Math.abs(Math.sin(nowMs / 900 + i * 1.7));
    ctx.globalAlpha = twinkle * (1 - sy / (VIEW.canvasHeight * 0.62));
    ctx.fillRect(sx, sy, 2, 2);
  }
  ctx.globalAlpha = 1;
}

function drawFloor(ctx, maze, layout) {
  const { cell, originX, originY } = layout;
  ctx.save();
  ctx.shadowColor = 'rgba(10,6,24,0.55)';
  ctx.shadowBlur = 26;
  ctx.shadowOffsetY = 8;
  ctx.fillStyle = PALETTE.floorA;
  ctx.fillRect(originX - 6, originY - 6, cell * maze.cols + 12, cell * maze.rows + 12);
  ctx.restore();

  for (let y = 0; y < maze.rows; y++) {
    for (let x = 0; x < maze.cols; x++) {
      const px = originX + x * cell;
      const py = originY + y * cell;
      ctx.fillStyle = (x + y) % 2 === 0 ? PALETTE.floorA : PALETTE.floorB;
      ctx.fillRect(px, py, cell, cell);
      ctx.strokeStyle = PALETTE.floorEdge;
      ctx.lineWidth = 1;
      ctx.strokeRect(px + 0.5, py + 0.5, cell - 1, cell - 1);
      // A pebble or two per slab, fixed by the cell hash.
      const r = cellHash(x, y, 5);
      if (r > 0.55) {
        ctx.fillStyle = 'rgba(255,220,190,0.13)';
        ctx.beginPath();
        ctx.arc(px + cell * (0.25 + r * 0.5), py + cell * (0.3 + cellHash(x, y, 6) * 0.45), Math.max(1.4, cell * 0.045), 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
}

// One hedge segment between two grid points, with leaf speckles along it.
function hedgeSegment(ctx, x1, y1, x2, y2, cell, salt) {
  const thickness = Math.max(7, cell * 0.34);
  ctx.lineCap = 'round';
  ctx.strokeStyle = PALETTE.hedgeDark;
  ctx.lineWidth = thickness;
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();
  ctx.strokeStyle = PALETTE.hedgeMid;
  ctx.lineWidth = thickness * 0.66;
  ctx.beginPath();
  ctx.moveTo(x1, y1 - thickness * 0.1);
  ctx.lineTo(x2, y2 - thickness * 0.1);
  ctx.stroke();

  const speckles = 5;
  for (let i = 0; i < speckles; i++) {
    const t = (i + 0.5) / speckles;
    const jitter = (cellHash(salt, i, 11) - 0.5) * thickness * 0.7;
    const horizontal = y1 === y2;
    const sx = x1 + (x2 - x1) * t + (horizontal ? 0 : jitter);
    const sy = y1 + (y2 - y1) * t + (horizontal ? jitter : 0) - thickness * 0.12;
    ctx.fillStyle = cellHash(salt, i, 12) > 0.5 ? PALETTE.hedgeLight : PALETTE.leafSpeck;
    ctx.globalAlpha = 0.5 + cellHash(salt, i, 13) * 0.5;
    ctx.beginPath();
    ctx.arc(sx, sy, Math.max(1.6, thickness * (0.1 + cellHash(salt, i, 14) * 0.1)), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawHedges(ctx, maze, layout) {
  const { cell, originX, originY } = layout;
  for (let y = 0; y < maze.rows; y++) {
    for (let x = 0; x < maze.cols; x++) {
      const walls = maze.walls[y][x];
      const px = originX + x * cell;
      const py = originY + y * cell;
      if (walls[0]) hedgeSegment(ctx, px, py, px + cell, py, cell, x * 131 + y * 17 + 1);
      if (walls[3]) hedgeSegment(ctx, px, py, px, py + cell, cell, x * 57 + y * 149 + 2);
      if (x === maze.cols - 1 && walls[1]) hedgeSegment(ctx, px + cell, py, px + cell, py + cell, cell, x * 71 + y * 37 + 3);
      if (y === maze.rows - 1 && walls[2]) hedgeSegment(ctx, px, py + cell, px + cell, py + cell, cell, x * 97 + y * 23 + 4);
    }
  }
}

function drawShard(ctx, layout, shard, nowMs) {
  const { px, py } = cellCentre(layout, shard.x, shard.y);
  const cell = layout.cell;
  const bob = Math.sin(nowMs / 420 + shard.x * 1.3 + shard.y) * cell * 0.05;
  const glow = ctx.createRadialGradient(px, py + bob, 1, px, py + bob, cell * 0.62);
  glow.addColorStop(0, 'rgba(255,201,77,0.75)');
  glow.addColorStop(1, 'rgba(255,201,77,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(px - cell * 0.62, py + bob - cell * 0.62, cell * 1.24, cell * 1.24);

  const r = cell * 0.3;
  ctx.save();
  ctx.translate(px, py + bob);
  ctx.rotate(Math.sin(nowMs / 700 + shard.x) * 0.16);
  ctx.fillStyle = PALETTE.shardGlow;
  ctx.beginPath();
  ctx.moveTo(0, -r);
  ctx.lineTo(r * 0.62, 0);
  ctx.lineTo(0, r);
  ctx.lineTo(-r * 0.62, 0);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = PALETTE.shardCore;
  ctx.beginPath();
  ctx.moveTo(0, -r * 0.55);
  ctx.lineTo(r * 0.34, 0);
  ctx.lineTo(0, r * 0.55);
  ctx.lineTo(-r * 0.34, 0);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

// The exit: a stone arch with an EXIT sign. Grey and chained while shards
// are missing; green-lit and open once the last shard is home.
function drawExitGate(ctx, layout, maze, gateOpen, shardsLeft, nowMs) {
  const { px, py } = cellCentre(layout, maze.exit.x, maze.exit.y);
  const cell = layout.cell;
  // The whole arch, sign included, fits inside the exit cell: the gate sits
  // in the top row, so anything taller would clip off the board.
  const w = cell * 0.98;
  const h = cell * 0.9;
  const baseY = py + cell * 0.48;
  const topY = baseY - h;

  if (gateOpen) {
    const pulse = 0.55 + 0.25 * Math.sin(nowMs / 360);
    const glow = ctx.createRadialGradient(px, py, 2, px, py, cell * 1.15);
    glow.addColorStop(0, `rgba(87,227,137,${pulse})`);
    glow.addColorStop(1, 'rgba(87,227,137,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(px - cell * 1.15, py - cell * 1.15, cell * 2.3, cell * 2.3);
  }

  // Pillars and lintel.
  ctx.fillStyle = PALETTE.exitStoneDark;
  ctx.fillRect(px - w / 2, topY, w * 0.2, h);
  ctx.fillRect(px + w / 2 - w * 0.2, topY, w * 0.2, h);
  ctx.fillStyle = PALETTE.exitStone;
  ctx.fillRect(px - w / 2 - 2, topY - cell * 0.04, w + 4, cell * 0.34);
  ctx.fillStyle = 'rgba(255,255,255,0.14)';
  ctx.fillRect(px - w / 2, topY, w * 0.07, h);
  ctx.fillRect(px + w / 2 - w * 0.2, topY, w * 0.07, h);

  // The doorway itself.
  const doorW = w * 0.56;
  const doorTop = topY + cell * 0.3;
  ctx.fillStyle = gateOpen ? '#123d26' : '#232336';
  ctx.beginPath();
  ctx.moveTo(px - doorW / 2, baseY);
  ctx.lineTo(px - doorW / 2, doorTop + doorW / 2);
  ctx.arc(px, doorTop + doorW / 2, doorW / 2, Math.PI, 0);
  ctx.lineTo(px + doorW / 2, baseY);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = gateOpen ? PALETTE.exitOpen : PALETTE.exitLocked;
  ctx.lineWidth = Math.max(2, cell * 0.07);
  ctx.stroke();

  if (!gateOpen) {
    // A chain across the door and the shard count still owed.
    ctx.strokeStyle = '#c9cede';
    ctx.lineWidth = Math.max(2, cell * 0.06);
    ctx.setLineDash([cell * 0.12, cell * 0.09]);
    ctx.beginPath();
    ctx.moveTo(px - doorW / 2, baseY - h * 0.42);
    ctx.lineTo(px + doorW / 2, baseY - h * 0.58);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = '#ffd98a';
    ctx.font = `700 ${Math.max(11, cell * 0.34)}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillText(`◆×${shardsLeft}`, px, baseY - h * 0.18);
  } else {
    ctx.fillStyle = 'rgba(190,255,214,0.9)';
    ctx.beginPath();
    ctx.moveTo(px - doorW * 0.2, baseY);
    ctx.lineTo(px, doorTop + doorW * 0.35);
    ctx.lineTo(px + doorW * 0.2, baseY);
    ctx.closePath();
    ctx.fill();
  }

  // EXIT sign plate across the lintel, inside the cell so it never clips.
  const signW = Math.max(cell * 1.04, 34);
  const signH = Math.max(cell * 0.34, 15);
  ctx.fillStyle = gateOpen ? PALETTE.exitOpen : '#3a3f57';
  ctx.beginPath();
  ctx.roundRect(px - signW / 2, topY - cell * 0.06, signW, signH, 5);
  ctx.fill();
  ctx.strokeStyle = gateOpen ? '#baffd4' : PALETTE.exitLocked;
  ctx.lineWidth = 1.6;
  ctx.stroke();
  ctx.font = `800 ${Math.max(10, cell * 0.3)}px system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = gateOpen ? '#0d2b18' : '#e8eaf2';
  ctx.fillText('EXIT', px, topY - cell * 0.06 + signH / 2 + 0.5);
  ctx.textBaseline = 'alphabetic';
}

function drawStartMarker(ctx, layout, maze) {
  const { px, py } = cellCentre(layout, maze.start.x, maze.start.y);
  const label = 'START';
  ctx.font = `700 ${Math.max(9, layout.cell * 0.24)}px system-ui, sans-serif`;
  const textW = ctx.measureText(label).width;
  ctx.fillStyle = 'rgba(24,17,46,0.72)';
  ctx.beginPath();
  ctx.roundRect(px - textW / 2 - 5, py + layout.cell * 0.16, textW + 10, Math.max(14, layout.cell * 0.34), 5);
  ctx.fill();
  ctx.fillStyle = 'rgba(246,234,216,0.92)';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, px, py + layout.cell * 0.16 + Math.max(14, layout.cell * 0.34) / 2 + 0.5);
  ctx.textBaseline = 'alphabetic';
}

function drawPip(ctx, layout, player, nowMs) {
  const px = layout.originX + (player.px + 0.5) * layout.cell;
  const py = layout.originY + (player.py + 0.5) * layout.cell + Math.sin(nowMs / 300) * 2;
  const cell = layout.cell;

  const glow = ctx.createRadialGradient(px, py, 1, px, py, cell * 1.5);
  glow.addColorStop(0, 'rgba(255,207,110,0.5)');
  glow.addColorStop(0.5, 'rgba(255,180,90,0.16)');
  glow.addColorStop(1, 'rgba(255,180,90,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(px - cell * 1.5, py - cell * 1.5, cell * 3, cell * 3);

  const flap = Math.sin(nowMs / 55) * 0.5;
  ctx.fillStyle = PALETTE.pipWing;
  for (const side of [-1, 1]) {
    ctx.save();
    ctx.translate(px + side * cell * 0.12, py - cell * 0.14);
    ctx.rotate(side * (0.7 + flap * 0.35));
    ctx.beginPath();
    ctx.ellipse(side * cell * 0.2, 0, cell * 0.24, cell * 0.1, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Body, belly light, eyes looking the way Pip last moved.
  ctx.fillStyle = '#8a5a33';
  ctx.beginPath();
  ctx.ellipse(px, py, cell * 0.24, cell * 0.3, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = PALETTE.pipBody;
  ctx.beginPath();
  ctx.ellipse(px, py + cell * 0.1, cell * 0.17, cell * 0.2, 0, 0, Math.PI * 2);
  ctx.fill();
  const lookX = player.facing.dx * cell * 0.05;
  const lookY = player.facing.dy * cell * 0.04;
  ctx.fillStyle = '#2b1c10';
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.arc(px + side * cell * 0.09 + lookX, py - cell * 0.14 + lookY, Math.max(1.8, cell * 0.045), 0, Math.PI * 2);
    ctx.fill();
  }

  // The little lantern, swung ahead of Pip.
  const lx = px + player.facing.dx * cell * 0.34 + cell * 0.16;
  const ly = py + player.facing.dy * cell * 0.3 + cell * 0.18;
  ctx.strokeStyle = '#5a3d22';
  ctx.lineWidth = Math.max(1.6, cell * 0.045);
  ctx.beginPath();
  ctx.moveTo(px + cell * 0.14, py + cell * 0.05);
  ctx.lineTo(lx, ly - cell * 0.16);
  ctx.stroke();
  ctx.fillStyle = '#6e4a26';
  ctx.fillRect(lx - cell * 0.11, ly - cell * 0.16, cell * 0.22, cell * 0.3);
  ctx.fillStyle = PALETTE.lanternFlame;
  ctx.beginPath();
  ctx.arc(lx, ly, cell * 0.085, 0, Math.PI * 2);
  ctx.fill();
}

function drawFireflies(ctx, nowMs) {
  for (let i = 0; i < 26; i++) {
    const baseX = cellHash(i, 21, 61) * VIEW.canvasWidth;
    const baseY = cellHash(i, 29, 67) * VIEW.canvasHeight;
    const x = baseX + Math.sin(nowMs / 1600 + i * 2.1) * 26;
    const y = baseY + Math.cos(nowMs / 2100 + i * 1.3) * 18;
    const blink = Math.max(0, Math.sin(nowMs / 700 + i * 2.7));
    ctx.globalAlpha = blink * 0.85;
    ctx.fillStyle = '#ffe98a';
    ctx.beginPath();
    ctx.arc(x, y, 2.1, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

// Gentle darkening away from the lantern; the maze stays readable, the
// corners just fall into dusk.
function drawLanternShade(ctx, layout, player) {
  const px = layout.originX + (player.px + 0.5) * layout.cell;
  const py = layout.originY + (player.py + 0.5) * layout.cell;
  const radius = layout.cell * 7.5;
  const shade = ctx.createRadialGradient(px, py, radius * 0.35, px, py, radius);
  shade.addColorStop(0, 'rgba(16,10,34,0)');
  shade.addColorStop(1, 'rgba(16,10,34,0.34)');
  ctx.fillStyle = shade;
  ctx.fillRect(0, 0, VIEW.canvasWidth, VIEW.canvasHeight);
}

export function drawScene(ctx, state, nowMs) {
  const { maze, shards, player, gateOpen } = state;
  const layout = computeLayout(maze);
  drawSky(ctx, nowMs);
  drawFloor(ctx, maze, layout);
  for (const shard of shards) {
    if (!shard.taken) drawShard(ctx, layout, shard, nowMs);
  }
  drawHedges(ctx, maze, layout);
  // Gate and home marker sit on top of the hedges so the way out is never
  // hidden behind leaves — it must read at a glance, even shrunk.
  const shardsLeft = shards.filter((s) => !s.taken).length;
  drawExitGate(ctx, layout, maze, gateOpen, shardsLeft, nowMs);
  drawStartMarker(ctx, layout, maze);
  drawPip(ctx, layout, player, nowMs);
  drawLanternShade(ctx, layout, player);
  drawFireflies(ctx, nowMs);
  return layout;
}

// The explored-so-far map. Unexplored cells stay blank parchment-dark;
// explored floors, hedges, shards, the gate and Pip are inked in.
export function drawMinimap(ctx, state) {
  const { maze, shards, player, explored, gateOpen } = state;
  const W = VIEW.minimapWidth;
  const H = VIEW.minimapHeight;
  ctx.clearRect(0, 0, W, H);
  ctx.fillStyle = '#241d3d';
  ctx.fillRect(0, 0, W, H);

  const cell = Math.min((W - 16) / maze.cols, (H - 16) / maze.rows);
  const ox = (W - cell * maze.cols) / 2;
  const oy = (H - cell * maze.rows) / 2;

  for (let y = 0; y < maze.rows; y++) {
    for (let x = 0; x < maze.cols; x++) {
      if (!explored.has(cellKey(x, y))) continue;
      ctx.fillStyle = (x + y) % 2 === 0 ? '#574d78' : '#4e4470';
      ctx.fillRect(ox + x * cell, oy + y * cell, cell, cell);
    }
  }

  ctx.strokeStyle = '#7fc97f';
  ctx.lineWidth = Math.max(1.4, cell * 0.22);
  ctx.lineCap = 'round';
  ctx.beginPath();
  for (let y = 0; y < maze.rows; y++) {
    for (let x = 0; x < maze.cols; x++) {
      if (!explored.has(cellKey(x, y))) continue;
      const walls = maze.walls[y][x];
      const px = ox + x * cell;
      const py = oy + y * cell;
      if (walls[0]) { ctx.moveTo(px, py); ctx.lineTo(px + cell, py); }
      if (walls[3]) { ctx.moveTo(px, py); ctx.lineTo(px, py + cell); }
      if (x === maze.cols - 1 && walls[1]) { ctx.moveTo(px + cell, py); ctx.lineTo(px + cell, py + cell); }
      if (y === maze.rows - 1 && walls[2]) { ctx.moveTo(px, py + cell); ctx.lineTo(px + cell, py + cell); }
    }
  }
  ctx.stroke();

  for (const shard of shards) {
    if (shard.taken || !explored.has(cellKey(shard.x, shard.y))) continue;
    ctx.fillStyle = PALETTE.shardGlow;
    ctx.beginPath();
    ctx.arc(ox + (shard.x + 0.5) * cell, oy + (shard.y + 0.5) * cell, Math.max(2.4, cell * 0.3), 0, Math.PI * 2);
    ctx.fill();
  }

  if (explored.has(cellKey(maze.exit.x, maze.exit.y)) || gateOpen) {
    const ex = ox + (maze.exit.x + 0.5) * cell;
    const ey = oy + (maze.exit.y + 0.5) * cell;
    ctx.fillStyle = gateOpen ? PALETTE.exitOpen : PALETTE.exitLocked;
    ctx.fillRect(ex - cell * 0.42, ey - cell * 0.42, cell * 0.84, cell * 0.84);
    ctx.fillStyle = '#10240f';
    ctx.font = `800 ${Math.max(8, cell * 0.72)}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillText('E', ex, ey + cell * 0.27);
  }

  const px = ox + (player.px + 0.5) * cell;
  const py = oy + (player.py + 0.5) * cell;
  ctx.fillStyle = 'rgba(255,233,163,0.35)';
  ctx.beginPath();
  ctx.arc(px, py, Math.max(5, cell * 0.75), 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#fff3b0';
  ctx.beginPath();
  ctx.arc(px, py, Math.max(2.6, cell * 0.34), 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#8a5a33';
  ctx.lineWidth = 1.4;
  ctx.stroke();
}

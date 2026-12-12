// Keyboard and mouse input for Lantern Hollow. Arrow keys and WASD step Pip
// one cell at a time (the game buffers one extra press while a glide is in
// flight, so fast tapping never drops a turn); clicking any maze cell sends
// Pip walking the shortest open route to it. Enter starts, R restarts the
// level, M mutes.

import { directionByName } from './config.js';

const KEY_DIRECTIONS = {
  ArrowUp: 'north',
  KeyW: 'north',
  ArrowRight: 'east',
  KeyD: 'east',
  ArrowDown: 'south',
  KeyS: 'south',
  ArrowLeft: 'west',
  KeyA: 'west',
};

export function bindInput({ canvas, onDirection, onCellClick, onStart, onRestart, onToggleMute, cellFromEvent }) {
  window.addEventListener('keydown', (event) => {
    if (event.metaKey || event.ctrlKey || event.altKey) return;
    const dirName = KEY_DIRECTIONS[event.code];
    if (dirName) {
      event.preventDefault();
      onDirection(directionByName(dirName));
      return;
    }
    if (event.code === 'Enter' || event.code === 'Space') {
      event.preventDefault();
      onStart();
    } else if (event.code === 'KeyR') {
      onRestart();
    } else if (event.code === 'KeyM') {
      onToggleMute();
    }
  });

  canvas.addEventListener('pointerdown', (event) => {
    const cell = cellFromEvent(event);
    if (cell) onCellClick(cell.x, cell.y);
  });
}

// Convert a pointer event on the (CSS-scaled) canvas to maze cell coords,
// or null when the click lands outside the hedge rectangle.
export function makeCellPicker(canvas, getLayout, getMaze) {
  return function cellFromEvent(event) {
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    const px = (event.clientX - rect.left) * scaleX;
    const py = (event.clientY - rect.top) * scaleY;
    const layout = getLayout();
    const maze = getMaze();
    const x = Math.floor((px - layout.originX) / layout.cell);
    const y = Math.floor((py - layout.originY) / layout.cell);
    if (x < 0 || y < 0 || x >= maze.cols || y >= maze.rows) return null;
    return { x, y };
  };
}

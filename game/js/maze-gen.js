// Maze generation for the living hedge-library.
// A recursive-backtracker maze, braided with extra loops so a wrong turn
// costs time instead of ending the run, plus "bell walls": hedge segments
// the library rotates open or shut each time its bell tolls.

import { shuffle } from "./rng.js";

export const DIRS = [
  { name: "north", dx: 0, dy: -1, bit: 1, opp: 4 },
  { name: "east", dx: 1, dy: 0, bit: 2, opp: 8 },
  { name: "south", dx: 0, dy: 1, bit: 4, opp: 1 },
  { name: "west", dx: -1, dy: 0, bit: 8, opp: 2 },
];

export function cellIndex(maze, x, y) { return y * maze.w + x; }
export function inBounds(maze, x, y) { return x >= 0 && y >= 0 && x < maze.w && y < maze.h; }
export function hasWall(maze, x, y, dir) { return (maze.walls[cellIndex(maze, x, y)] & dir.bit) !== 0; }

export function openNeighbours(maze, x, y) {
  const out = [];
  for (const dir of DIRS) {
    const nx = x + dir.dx, ny = y + dir.dy;
    if (inBounds(maze, nx, ny) && !hasWall(maze, x, y, dir)) out.push({ x: nx, y: ny, dir });
  }
  return out;
}

function carve(maze, x, y, dir) {
  maze.walls[cellIndex(maze, x, y)] &= ~dir.bit;
  maze.walls[cellIndex(maze, x + dir.dx, y + dir.dy)] &= ~dir.opp;
}

function seal(maze, x, y, dir) {
  maze.walls[cellIndex(maze, x, y)] |= dir.bit;
  maze.walls[cellIndex(maze, x + dir.dx, y + dir.dy)] |= dir.opp;
}

export function generateMaze(w, h, rng, braidChance = 0.16) {
  const maze = { w, h, walls: new Uint8Array(w * h).fill(15), bellWalls: [] };
  const seen = new Uint8Array(w * h);
  const stack = [{ x: 0, y: h - 1 }];
  seen[cellIndex(maze, 0, h - 1)] = 1;
  while (stack.length) {
    const cur = stack[stack.length - 1];
    const options = DIRS.filter((dir) => {
      const nx = cur.x + dir.dx, ny = cur.y + dir.dy;
      return inBounds(maze, nx, ny) && !seen[cellIndex(maze, nx, ny)];
    });
    if (!options.length) { stack.pop(); continue; }
    const dir = options[Math.floor(rng() * options.length)];
    carve(maze, cur.x, cur.y, dir);
    const next = { x: cur.x + dir.dx, y: cur.y + dir.dy };
    seen[cellIndex(maze, next.x, next.y)] = 1;
    stack.push(next);
  }
  // Braid: knock through some dead-end walls to make loops worth choosing between.
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const open = openNeighbours(maze, x, y).length;
    if (open === 1 && rng() < braidChance) {
      const closed = DIRS.filter((dir) => inBounds(maze, x + dir.dx, y + dir.dy) && hasWall(maze, x, y, dir));
      if (closed.length) carve(maze, x, y, closed[Math.floor(rng() * closed.length)]);
    }
  }
  chooseBellWalls(maze, rng);
  return maze;
}

// Bell walls start shut; each toll swings a few of them. They are chosen on
// interior edges so rotating one always changes a real route decision.
function chooseBellWalls(maze, rng) {
  const candidates = [];
  for (let y = 1; y < maze.h - 1; y++) for (let x = 1; x < maze.w - 1; x++) {
    for (const dir of [DIRS[0], DIRS[1]]) {
      if (hasWall(maze, x, y, dir)) candidates.push({ x, y, dir, open: false, swing: 0 });
    }
  }
  maze.bellWalls = shuffle(rng, candidates).slice(0, Math.max(6, Math.floor(maze.w * maze.h / 55)));
}

// Swing every bell wall: open ones close, shut ones open. A wall never
// closes onto the keeper's own cell edge, so the bell cannot crush you.
export function tollTheBell(maze, keeper) {
  let changed = 0;
  for (const wall of maze.bellWalls) {
    const touchesKeeper =
      (wall.x === keeper.x && wall.y === keeper.y) ||
      (wall.x + wall.dir.dx === keeper.x && wall.y + wall.dir.dy === keeper.y);
    if (wall.open && touchesKeeper) continue;
    if (wall.open) seal(maze, wall.x, wall.y, wall.dir);
    else carve(maze, wall.x, wall.y, wall.dir);
    wall.open = !wall.open;
    wall.swing = 1;
    changed++;
  }
  return changed;
}

export function bfsDistances(maze, sx, sy) {
  const dist = new Int32Array(maze.w * maze.h).fill(-1);
  const queue = [{ x: sx, y: sy }];
  dist[cellIndex(maze, sx, sy)] = 0;
  for (let head = 0; head < queue.length; head++) {
    const cur = queue[head];
    for (const n of openNeighbours(maze, cur.x, cur.y)) {
      const i = cellIndex(maze, n.x, n.y);
      if (dist[i] === -1) { dist[i] = dist[cellIndex(maze, cur.x, cur.y)] + 1; queue.push(n); }
    }
  }
  return dist;
}

export function bfsPath(maze, sx, sy, tx, ty) {
  if (sx === tx && sy === ty) return [];
  const prev = new Int32Array(maze.w * maze.h).fill(-2);
  const queue = [{ x: sx, y: sy }];
  prev[cellIndex(maze, sx, sy)] = -1;
  for (let head = 0; head < queue.length; head++) {
    const cur = queue[head];
    if (cur.x === tx && cur.y === ty) break;
    for (const n of openNeighbours(maze, cur.x, cur.y)) {
      const i = cellIndex(maze, n.x, n.y);
      if (prev[i] === -2) { prev[i] = cellIndex(maze, cur.x, cur.y); queue.push(n); }
    }
  }
  const target = cellIndex(maze, tx, ty);
  if (prev[target] === -2) return null;
  const path = [];
  for (let at = target; at !== -1; at = prev[at]) path.push({ x: at % maze.w, y: Math.floor(at / maze.w) });
  path.reverse();
  return path.slice(1);
}

export function farthestCell(maze, sx, sy) {
  const dist = bfsDistances(maze, sx, sy);
  let best = { x: sx, y: sy }, bestD = -1;
  for (let y = 0; y < maze.h; y++) for (let x = 0; x < maze.w; x++) {
    const d = dist[cellIndex(maze, x, y)];
    if (d > bestD) { bestD = d; best = { x, y }; }
  }
  return { ...best, distance: bestD };
}

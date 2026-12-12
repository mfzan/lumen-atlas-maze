// The four wraith kinds that haunt the hedge-library. Each hunts differently,
// so the right route changes with what is on the floor:
//  - chaser    pathfinds straight at the keeper once it smells lantern light
//  - patroller walks a fixed round of shelves, dangerous on a schedule
//  - ambusher  blinks through the hedges to a cell near the keeper, with a warning ring
//  - guardian  haunts the dawn door and the brass key, shoving the keeper back

import { bfsPath, openNeighbours } from "./maze-gen.js";

export const WRAITH_KINDS = {
  chaser: { name: "Ink Chaser", colour: "#b388ff", eye: "#2a1454", speed: 2.05, glyph: "C" },
  patroller: { name: "Shelf Patroller", colour: "#7fd4c1", eye: "#0d3a33", speed: 1.65, glyph: "P" },
  ambusher: { name: "Hedge Ambusher", colour: "#ff8fa3", eye: "#57182a", speed: 1.85, glyph: "A" },
  guardian: { name: "Door Guardian", colour: "#ffd166", eye: "#5a3c05", speed: 1.75, glyph: "G" },
};

export function spawnWraiths(floor, rng) {
  const spots = [];
  const { maze, start, door, key } = floor;
  for (let y = 0; y < maze.h; y++) for (let x = 0; x < maze.w; x++) {
    const farFromStart = Math.abs(x - start.x) + Math.abs(y - start.y) > 7;
    if (farFromStart) spots.push({ x, y });
  }
  return floor.spec.wraiths.map((kind, i) => {
    let home;
    if (kind === "guardian") home = i % 2 === 0 ? { ...door } : { ...key };
    else home = spots[Math.floor(rng() * spots.length)] || { x: maze.w - 1, y: 0 };
    return {
      kind, home,
      cell: { ...home }, px: home.x + 0.5, py: home.y + 0.5,
      path: [], stepT: 0, blinkT: 5 + rng() * 5, blinkWarn: 0, blinkTarget: null,
      patrolIndex: 0, wobble: rng() * 6.28, stun: 0,
    };
  });
}

function patrolPoints(floor, wraith) {
  const { maze } = floor;
  const hx = wraith.home.x, hy = wraith.home.y;
  return [
    { x: hx, y: hy },
    { x: Math.min(maze.w - 1, hx + 4), y: hy },
    { x: Math.min(maze.w - 1, hx + 4), y: Math.min(maze.h - 1, hy + 4) },
    { x: hx, y: Math.min(maze.h - 1, hy + 4) },
  ];
}

function retarget(floor, wraith, keeper) {
  const { maze, door, key } = floor;
  const from = wraith.cell;
  if (wraith.kind === "chaser") {
    const smell = Math.abs(keeper.x - from.x) + Math.abs(keeper.y - from.y);
    if (smell <= 9) return bfsPath(maze, from.x, from.y, keeper.x, keeper.y);
    const wander = openNeighbours(maze, from.x, from.y);
    return wander.length ? [wander[Math.floor(Math.random() * wander.length)]] : [];
  }
  if (wraith.kind === "patroller") {
    const points = patrolPoints(floor, wraith);
    const goal = points[wraith.patrolIndex % points.length];
    if (from.x === goal.x && from.y === goal.y) wraith.patrolIndex++;
    const next = points[wraith.patrolIndex % points.length];
    return bfsPath(maze, from.x, from.y, next.x, next.y) || [];
  }
  if (wraith.kind === "guardian") {
    const guardPost = key.got ? door : (Math.abs(keeper.x - key.x) < Math.abs(keeper.x - door.x) ? key : door);
    const near = Math.abs(keeper.x - from.x) + Math.abs(keeper.y - from.y) <= 4;
    const goal = near ? keeper : guardPost;
    return bfsPath(maze, from.x, from.y, goal.x, goal.y) || [];
  }
  // ambusher drifts toward the keeper between blinks
  return bfsPath(maze, from.x, from.y, keeper.x, keeper.y) || [];
}

export function updateWraiths(floor, wraiths, keeper, dt, events) {
  for (const wraith of wraiths) {
    wraith.wobble += dt * 3;
    if (wraith.stun > 0) { wraith.stun -= dt; continue; }

    if (wraith.kind === "ambusher") {
      wraith.blinkT -= dt;
      if (wraith.blinkT <= 1.1 && wraith.blinkWarn === 0) {
        // Telegraph the blink: a warning ring blooms beside the keeper.
        const ring = openNeighbours(floor.maze, keeper.x, keeper.y)
          .filter((n) => !(n.x === wraith.cell.x && n.y === wraith.cell.y));
        if (ring.length) {
          wraith.blinkTarget = ring[Math.floor(Math.random() * ring.length)];
          wraith.blinkWarn = 1.1;
          events.onBlinkWarn?.(wraith);
        } else wraith.blinkT = 2;
      }
      if (wraith.blinkWarn > 0) {
        wraith.blinkWarn -= dt;
        if (wraith.blinkWarn <= 0 && wraith.blinkTarget) {
          wraith.cell = { x: wraith.blinkTarget.x, y: wraith.blinkTarget.y };
          wraith.px = wraith.cell.x + 0.5;
          wraith.py = wraith.cell.y + 0.5;
          wraith.path = [];
          wraith.blinkTarget = null;
          wraith.blinkT = 6.5 + Math.random() * 3;
          events.onBlink?.(wraith);
        }
        continue;
      }
    }

    if (!wraith.path.length) wraith.path = retarget(floor, wraith, keeper) || [];
    const next = wraith.path[0];
    if (!next) continue;
    const speed = WRAITH_KINDS[wraith.kind].speed;
    const tx = next.x + 0.5, ty = next.y + 0.5;
    const dx = tx - wraith.px, dy = ty - wraith.py;
    const dist = Math.hypot(dx, dy);
    const step = speed * dt;
    if (dist <= step) {
      wraith.px = tx; wraith.py = ty;
      wraith.cell = { x: next.x, y: next.y };
      wraith.path.shift();
      // Chasers and guardians re-plan often so bell-wall swings matter.
      if (wraith.kind === "chaser" || wraith.kind === "guardian") wraith.path = [];
    } else {
      wraith.px += (dx / dist) * step;
      wraith.py += (dy / dist) * step;
    }
  }
}

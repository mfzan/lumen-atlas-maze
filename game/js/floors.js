// The five floors of the hedge-library, and everything placed on them:
// 12 star-ink, a brass key for the dawn door, torches, a portal pair,
// thorn traps, and relics drawn from six kinds with real effects.

import { bfsDistances, cellIndex, farthestCell, generateMaze } from "./maze-gen.js";
import { mulberry32, shuffle } from "./rng.js";

export const FLOORS = [
  { name: "Floor 1 · The Seedling Stacks", w: 17, h: 13, seconds: 170, wraiths: ["patroller", "chaser"], traps: 3, relics: 1 },
  { name: "Floor 2 · The Fern Galleries", w: 19, h: 14, seconds: 185, wraiths: ["chaser", "patroller", "ambusher"], traps: 5, relics: 1 },
  { name: "Floor 3 · The Rotating Reading Room", w: 21, h: 15, seconds: 200, wraiths: ["chaser", "ambusher", "guardian", "patroller"], traps: 7, relics: 2 },
  { name: "Floor 4 · The Thorn Catalogue", w: 23, h: 16, seconds: 215, wraiths: ["chaser", "chaser", "ambusher", "guardian"], traps: 9, relics: 2 },
  { name: "Floor 5 · The Dawn Door Vault", w: 25, h: 17, seconds: 235, wraiths: ["guardian", "chaser", "ambusher", "patroller", "chaser"], traps: 11, relics: 2 },
];

export const RELIC_KINDS = [
  { id: "swift", icon: "≫", name: "Swift Boots", blurb: "+18% keeper speed" },
  { id: "lantern", icon: "◎", name: "Wide Lantern", blurb: "+1 lantern light radius" },
  { id: "magnet", icon: "✦", name: "Ink Magnet", blurb: "star-ink drifts to you" },
  { id: "aegis", icon: "⬡", name: "Aegis Leaf", blurb: "blocks one wraith touch" },
  { id: "mute", icon: "♪", name: "Bell Mute", blurb: "bell walls toll half as often" },
  { id: "compass", icon: "➤", name: "Dawn Compass", blurb: "always points to the dawn door" },
];

export const STAR_INK_PER_FLOOR = 12;

export function buildFloor(floorIndex, runSeed) {
  const spec = FLOORS[floorIndex];
  const rng = mulberry32((runSeed ^ Math.imul(floorIndex + 1, 0x9e3779b1)) >>> 0);
  const maze = generateMaze(spec.w, spec.h, rng, 0.13 + floorIndex * 0.02);
  const start = { x: 0, y: spec.h - 1 };
  const door = farthestCell(maze, start.x, start.y);
  const dist = bfsDistances(maze, start.x, start.y);
  const taken = new Set([cellIndex(maze, start.x, start.y), cellIndex(maze, door.x, door.y)]);

  const farCells = [];
  const midCells = [];
  for (let y = 0; y < spec.h; y++) for (let x = 0; x < spec.w; x++) {
    const d = dist[cellIndex(maze, x, y)];
    if (d >= Math.floor(door.distance * 0.45)) farCells.push({ x, y, d });
    else if (d >= 5) midCells.push({ x, y, d });
  }
  const claim = (pool) => {
    const shuffled = shuffle(rng, pool);
    for (const cell of shuffled) {
      const i = cellIndex(maze, cell.x, cell.y);
      if (!taken.has(i)) { taken.add(i); return { x: cell.x, y: cell.y }; }
    }
    return { x: 1, y: 1 };
  };

  // The brass key hides far from both start and door: a real detour.
  const key = claim(farCells.filter((c) => Math.abs(c.x - door.x) + Math.abs(c.y - door.y) > 5));
  const ink = Array.from({ length: STAR_INK_PER_FLOOR }, () => ({ ...claim(midCells.concat(farCells)), got: false, bob: rng() * 6.28 }));
  const torches = Array.from({ length: 3 }, () => ({ ...claim(midCells), lit: false }));
  const portalA = claim(midCells);
  const portalB = claim(farCells);
  const traps = Array.from({ length: spec.traps }, () => ({ ...claim(midCells.concat(farCells)), sprung: false }));
  const relicKinds = shuffle(rng, RELIC_KINDS).slice(0, spec.relics);
  const relics = relicKinds.map((kind) => ({ ...claim(farCells), kind, got: false }));

  return {
    spec, maze, start, door: { x: door.x, y: door.y }, doorDistance: door.distance,
    key: { ...key, got: false }, ink, torches,
    portals: [{ ...portalA, twin: 1 }, { ...portalB, twin: 0 }],
    traps, relics, rng,
  };
}

export function applyRelic(keeper, kindId) {
  if (kindId === "swift") keeper.speedBonus += 0.18;
  else if (kindId === "lantern") keeper.lightBonus += 1;
  else if (kindId === "magnet") keeper.magnet = true;
  else if (kindId === "aegis") keeper.shield += 1;
  else if (kindId === "mute") keeper.bellMute = true;
  else if (kindId === "compass") keeper.compass = true;
}

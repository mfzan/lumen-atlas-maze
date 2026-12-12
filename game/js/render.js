// Canvas rendering: the hedge-library itself. Book-spine hedge walls,
// parchment floors, lantern light over fog, and every creature and prize
// drawn as layered vector shapes — no image assets anywhere.

import { DIRS, cellIndex, hasWall } from "./maze-gen.js";
import { WRAITH_KINDS } from "./wraiths.js";
import { clamp } from "./rng.js";

export const VIEW = { x: 0, y: 0, w: 884, h: 720 };
export const PANEL = { x: 884, y: 0, w: 396, h: 720 };
export const CELL = 46;

const BOOK_COLOURS = ["#8a4b3a", "#3a6b8a", "#7a6a2f", "#5d4a8a", "#2f7a5d", "#9a5a7a", "#b07a3a"];

export function cameraFor(G) {
  const maze = G.floor.maze;
  const viewW = VIEW.w / CELL, viewH = VIEW.h / CELL;
  const cx = clamp(G.keeper.px - viewW / 2, 0, Math.max(0, maze.w - viewW));
  const cy = clamp(G.keeper.py - viewH / 2, 0, Math.max(0, maze.h - viewH));
  return { cx, cy, viewW, viewH };
}

function projector(cam) {
  return (wx, wy) => ({ x: VIEW.x + (wx - cam.cx) * CELL, y: VIEW.y + (wy - cam.cy) * CELL });
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawFloorTiles(ctx, G, cam, project) {
  const { maze } = G.floor;
  const x0 = Math.max(0, Math.floor(cam.cx)), x1 = Math.min(maze.w - 1, Math.ceil(cam.cx + cam.viewW));
  const y0 = Math.max(0, Math.floor(cam.cy)), y1 = Math.min(maze.h - 1, Math.ceil(cam.cy + cam.viewH));
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const at = project(x, y);
    const checker = (x + y) % 2 === 0;
    ctx.fillStyle = checker ? "#e8dcc0" : "#dccdaa";
    ctx.fillRect(at.x, at.y, CELL + 1, CELL + 1);
    // faint ink grid, like ruled atlas paper
    ctx.strokeStyle = "rgba(122,96,58,.16)";
    ctx.lineWidth = 1;
    ctx.strokeRect(at.x + 0.5, at.y + 0.5, CELL - 1, CELL - 1);
    if ((x * 7 + y * 13) % 11 === 0) {
      ctx.fillStyle = "rgba(122,96,58,.28)";
      ctx.font = "11px Georgia, serif";
      ctx.fillText("✎", at.x + 5, at.y + 15);
    }
  }
}

function drawHedgeSegment(ctx, ax, ay, bx, by, seed, highlighted) {
  ctx.lineCap = "round";
  ctx.strokeStyle = highlighted ? "#c9962e" : "#1e4630";
  ctx.lineWidth = 15;
  ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.stroke();
  ctx.strokeStyle = highlighted ? "#e8b64c" : "#2e6b47";
  ctx.lineWidth = 10;
  ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.stroke();
  // book spines tucked into the hedge: coloured ticks along the wall
  const length = Math.hypot(bx - ax, by - ay);
  const ticks = Math.max(2, Math.floor(length / 11));
  for (let i = 0; i < ticks; i++) {
    const t = (i + 0.5) / ticks;
    const x = ax + (bx - ax) * t, y = ay + (by - ay) * t;
    ctx.fillStyle = BOOK_COLOURS[(seed + i * 3) % BOOK_COLOURS.length];
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(Math.atan2(by - ay, bx - ax));
    ctx.fillRect(-2.4, -4.6, 4.8, 9.2);
    ctx.fillStyle = "rgba(255,240,200,.75)";
    ctx.fillRect(-2.4, -1, 4.8, 1.4);
    ctx.restore();
  }
  // leaf puffs
  ctx.fillStyle = highlighted ? "rgba(255,214,120,.9)" : "rgba(74,150,96,.9)";
  for (let i = 0; i <= 3; i++) {
    const t = i / 3;
    ctx.beginPath();
    ctx.arc(ax + (bx - ax) * t, ay + (by - ay) * t, 5.2, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawWalls(ctx, G, cam, project) {
  const { maze } = G.floor;
  const x0 = Math.max(0, Math.floor(cam.cx) - 1), x1 = Math.min(maze.w - 1, Math.ceil(cam.cx + cam.viewW));
  const y0 = Math.max(0, Math.floor(cam.cy) - 1), y1 = Math.min(maze.h - 1, Math.ceil(cam.cy + cam.viewH));
  const bellSet = new Set(maze.bellWalls.map((w) => `${w.x},${w.y},${w.dir.name}`));
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    for (const dir of [DIRS[0], DIRS[3]]) { // north + west cover every edge once
      if (!hasWall(maze, x, y, dir)) continue;
      const a = project(x, y);
      const b = dir.name === "north" ? project(x + 1, y) : project(x, y + 1);
      const isBell = bellSet.has(`${x},${y},${dir.name}`) ||
        bellSet.has(`${x + dir.dx},${y + dir.dy},${DIRS.find((d) => d.bit === dir.opp).name}`);
      drawHedgeSegment(ctx, a.x, a.y, b.x, b.y, x * 31 + y * 17, isBell && G.bellWarn > 0);
    }
    // outer east/south rim
    if (x === maze.w - 1 && hasWall(maze, x, y, DIRS[1])) {
      const a = project(x + 1, y), b = project(x + 1, y + 1);
      drawHedgeSegment(ctx, a.x, a.y, b.x, b.y, x * 13 + y * 7, false);
    }
    if (y === maze.h - 1 && hasWall(maze, x, y, DIRS[2])) {
      const a = project(x, y + 1), b = project(x + 1, y + 1);
      drawHedgeSegment(ctx, a.x, a.y, b.x, b.y, x * 7 + y * 13, false);
    }
  }
  // open bell walls show as brass hinges so the swing reads before it shuts
  for (const wall of maze.bellWalls) {
    if (!wall.open) continue;
    const a = project(wall.x, wall.y);
    const b = wall.dir.name === "north" ? project(wall.x + 1, wall.y) : project(wall.x, wall.y + 1);
    ctx.strokeStyle = G.bellWarn > 0 ? "#ffcf5e" : "rgba(201,150,46,.85)";
    ctx.lineWidth = 4;
    ctx.setLineDash([7, 6]);
    ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = "#c9962e";
    ctx.beginPath(); ctx.arc(a.x, a.y, 5, 0, Math.PI * 2); ctx.fill();
  }
}

function star(ctx, cx, cy, r, rot) {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const rad = i % 2 === 0 ? r : r * 0.45;
    const a = rot + (i * Math.PI) / 5 - Math.PI / 2;
    const x = cx + Math.cos(a) * rad, y = cy + Math.sin(a) * rad;
    if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  }
  ctx.closePath();
}

function drawPickups(ctx, G, project, now) {
  const floor = G.floor;
  // thorn traps
  for (const trap of floor.traps) {
    const at = project(trap.x + 0.5, trap.y + 0.5);
    ctx.strokeStyle = trap.sprung ? "rgba(90,70,50,.5)" : "#5d3a5e";
    ctx.lineWidth = 2.4;
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + 0.4;
      ctx.beginPath();
      ctx.moveTo(at.x, at.y + 6);
      ctx.quadraticCurveTo(at.x + Math.cos(a) * 9, at.y + Math.sin(a) * 7, at.x + Math.cos(a) * 15, at.y + Math.sin(a) * 13 - 4);
      ctx.stroke();
    }
    ctx.fillStyle = trap.sprung ? "#8a7a68" : "#a04a7a";
    ctx.beginPath(); ctx.arc(at.x, at.y + 3, 4, 0, Math.PI * 2); ctx.fill();
  }
  // portals: twin swirling rings
  for (const portal of floor.portals) {
    const at = project(portal.x + 0.5, portal.y + 0.5);
    for (let ring = 0; ring < 3; ring++) {
      ctx.strokeStyle = ["#6ee7ff", "#b388ff", "#ffe29a"][ring];
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(at.x, at.y, 15 - ring * 4.4, now * (1.4 + ring * 0.5), now * (1.4 + ring * 0.5) + Math.PI * 1.45);
      ctx.stroke();
    }
    ctx.fillStyle = "#eafcff";
    ctx.font = "bold 12px Georgia, serif";
    ctx.textAlign = "center";
    ctx.fillText("◉", at.x, at.y + 4);
    ctx.textAlign = "left";
  }
  // torches
  for (const torch of floor.torches) {
    const at = project(torch.x + 0.5, torch.y + 0.5);
    ctx.strokeStyle = "#6b4a2a"; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(at.x, at.y + 13); ctx.lineTo(at.x, at.y - 4); ctx.stroke();
    const flick = Math.sin(now * 11 + torch.x * 3 + torch.y) * 2;
    const grad = ctx.createRadialGradient(at.x, at.y - 10, 1, at.x, at.y - 10, 17);
    grad.addColorStop(0, "rgba(255,236,170,.95)");
    grad.addColorStop(0.5, "rgba(255,166,66,.75)");
    grad.addColorStop(1, "rgba(255,120,40,0)");
    ctx.fillStyle = grad;
    ctx.beginPath(); ctx.arc(at.x + flick * 0.4, at.y - 10, 16, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#fff3c4";
    ctx.beginPath(); ctx.ellipse(at.x + flick * 0.4, at.y - 10, 4.5, 8, 0, 0, Math.PI * 2); ctx.fill();
  }
  // star-ink
  for (const ink of floor.ink) {
    if (ink.got) continue;
    const bob = Math.sin(now * 3 + ink.bob) * 3;
    const at = project(ink.x + 0.5, ink.y + 0.5);
    const glow = ctx.createRadialGradient(at.x, at.y + bob, 1, at.x, at.y + bob, 18);
    glow.addColorStop(0, "rgba(255,224,130,.8)");
    glow.addColorStop(1, "rgba(255,224,130,0)");
    ctx.fillStyle = glow;
    ctx.beginPath(); ctx.arc(at.x, at.y + bob, 18, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#ffcf4d";
    ctx.strokeStyle = "#9a6a12"; ctx.lineWidth = 1.4;
    star(ctx, at.x, at.y + bob, 10, now * 1.6 + ink.bob);
    ctx.fill(); ctx.stroke();
    ctx.fillStyle = "#27406e";
    ctx.beginPath(); ctx.arc(at.x, at.y + bob, 3, 0, Math.PI * 2); ctx.fill();
  }
  // relics on little pedestals
  for (const relic of floor.relics) {
    if (relic.got) continue;
    const at = project(relic.x + 0.5, relic.y + 0.5);
    ctx.fillStyle = "#4a3a68";
    roundRect(ctx, at.x - 13, at.y + 7, 26, 9, 3); ctx.fill();
    ctx.fillStyle = "#6a5596";
    roundRect(ctx, at.x - 10, at.y + 2, 20, 7, 3); ctx.fill();
    const pulse = 1 + Math.sin(now * 4) * 0.12;
    ctx.fillStyle = "#ffe9a8";
    ctx.strokeStyle = "#9a6a12"; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.arc(at.x, at.y - 8, 11 * pulse, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = "#5a3c05";
    ctx.font = "bold 13px Georgia, serif";
    ctx.textAlign = "center";
    ctx.fillText(relic.kind.icon, at.x, at.y - 3.5);
    ctx.textAlign = "left";
  }
  // brass key
  if (!floor.key.got) {
    const at = project(floor.key.x + 0.5, floor.key.y + 0.5);
    const bob = Math.sin(now * 3.4) * 2.5;
    ctx.save();
    ctx.translate(at.x, at.y + bob);
    ctx.rotate(-0.6);
    ctx.strokeStyle = "#c9962e"; ctx.lineWidth = 4.5;
    ctx.beginPath(); ctx.arc(-7, 0, 6.5, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-1, 0); ctx.lineTo(14, 0); ctx.stroke();
    ctx.lineWidth = 3.6;
    ctx.beginPath(); ctx.moveTo(9, 0); ctx.lineTo(9, 6); ctx.moveTo(14, 0); ctx.lineTo(14, 7); ctx.stroke();
    ctx.restore();
    ctx.fillStyle = "rgba(90,60,5,.9)";
    ctx.font = "bold 10px Georgia, serif";
    ctx.textAlign = "center";
    ctx.fillText("KEY", at.x, at.y + 20);
    ctx.textAlign = "left";
  }
}

function drawDawnDoor(ctx, G, project, now) {
  const door = G.floor.door;
  const at = project(door.x + 0.5, door.y + 0.5);
  const unlocked = G.floor.key.got;
  const glow = ctx.createRadialGradient(at.x, at.y, 2, at.x, at.y, 52);
  glow.addColorStop(0, unlocked ? "rgba(255,214,120,.85)" : "rgba(160,170,210,.45)");
  glow.addColorStop(1, "rgba(255,214,120,0)");
  ctx.fillStyle = glow;
  ctx.beginPath(); ctx.arc(at.x, at.y, 52, 0, Math.PI * 2); ctx.fill();
  // arch
  ctx.fillStyle = unlocked ? "#f7c948" : "#8a93ad";
  ctx.beginPath();
  ctx.moveTo(at.x - 17, at.y + 20);
  ctx.lineTo(at.x - 17, at.y - 6);
  ctx.quadraticCurveTo(at.x, at.y - 30, at.x + 17, at.y - 6);
  ctx.lineTo(at.x + 17, at.y + 20);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = unlocked ? "#fff3c4" : "#3c4560";
  ctx.beginPath();
  ctx.moveTo(at.x - 11, at.y + 20);
  ctx.lineTo(at.x - 11, at.y - 4);
  ctx.quadraticCurveTo(at.x, at.y - 22, at.x + 11, at.y - 4);
  ctx.lineTo(at.x + 11, at.y + 20);
  ctx.closePath(); ctx.fill();
  if (unlocked) {
    ctx.strokeStyle = "rgba(255,190,80,.85)"; ctx.lineWidth = 2.4;
    for (let i = 0; i < 5; i++) {
      const a = -Math.PI / 2 + (i - 2) * 0.42 + Math.sin(now * 2) * 0.03;
      ctx.beginPath();
      ctx.moveTo(at.x, at.y - 4);
      ctx.lineTo(at.x + Math.cos(a) * 30, at.y - 4 + Math.sin(a) * 30);
      ctx.stroke();
    }
    ctx.fillStyle = "#ff9d2e";
    ctx.beginPath(); ctx.arc(at.x, at.y - 4, 6.5, 0, Math.PI * 2); ctx.fill();
  } else {
    ctx.fillStyle = "#e8ecf7";
    ctx.font = "bold 15px Georgia, serif";
    ctx.textAlign = "center";
    ctx.fillText("🔒", at.x, at.y + 6);
    ctx.textAlign = "left";
  }
  ctx.fillStyle = unlocked ? "#7a4d05" : "#2c3550";
  ctx.font = "bold 10.5px Georgia, serif";
  ctx.textAlign = "center";
  ctx.fillText(unlocked ? "DAWN DOOR · OPEN" : "DAWN DOOR", at.x, at.y + 33);
  ctx.textAlign = "left";
}

function drawWraith(ctx, wraith, project, now) {
  const kind = WRAITH_KINDS[wraith.kind];
  const at = project(wraith.px, wraith.py);
  const bob = Math.sin(wraith.wobble) * 3;
  const blinkFade = wraith.blinkWarn > 0 ? 0.45 + Math.sin(now * 22) * 0.3 : 1;
  ctx.save();
  ctx.globalAlpha = blinkFade;
  const glow = ctx.createRadialGradient(at.x, at.y + bob, 2, at.x, at.y + bob, 30);
  glow.addColorStop(0, kind.colour + "cc");
  glow.addColorStop(1, kind.colour + "00");
  ctx.fillStyle = glow;
  ctx.beginPath(); ctx.arc(at.x, at.y + bob, 30, 0, Math.PI * 2); ctx.fill();
  // ghost body with a wavy hem
  ctx.fillStyle = kind.colour;
  ctx.beginPath();
  ctx.moveTo(at.x - 13, at.y + 13 + bob);
  ctx.quadraticCurveTo(at.x - 15, at.y - 12 + bob, at.x, at.y - 16 + bob);
  ctx.quadraticCurveTo(at.x + 15, at.y - 12 + bob, at.x + 13, at.y + 13 + bob);
  for (let i = 0; i < 4; i++) {
    const x = at.x + 13 - (i + 0.5) * 6.5;
    ctx.quadraticCurveTo(x, at.y + 8 + bob + Math.sin(now * 7 + i * 1.7 + wraith.wobble) * 2.4, x - 3.25, at.y + 13 + bob);
  }
  ctx.closePath(); ctx.fill();
  // eyes + mouth
  ctx.fillStyle = kind.eye;
  ctx.beginPath(); ctx.ellipse(at.x - 5, at.y - 5 + bob, 2.8, 4, 0, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.ellipse(at.x + 5, at.y - 5 + bob, 2.8, 4, 0, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.ellipse(at.x, at.y + 3 + bob, 3, 4.2, 0, 0, Math.PI * 2); ctx.fill();
  // kind crown marks: horns / cap / antenna / crown
  ctx.strokeStyle = kind.eye; ctx.lineWidth = 2.6; ctx.lineCap = "round";
  if (wraith.kind === "chaser") {
    ctx.beginPath(); ctx.moveTo(at.x - 10, at.y - 13 + bob); ctx.quadraticCurveTo(at.x - 16, at.y - 22 + bob, at.x - 11, at.y - 24 + bob); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(at.x + 10, at.y - 13 + bob); ctx.quadraticCurveTo(at.x + 16, at.y - 22 + bob, at.x + 11, at.y - 24 + bob); ctx.stroke();
  } else if (wraith.kind === "patroller") {
    ctx.fillStyle = kind.eye;
    roundRect(ctx, at.x - 11, at.y - 19 + bob, 22, 6, 3); ctx.fill();
  } else if (wraith.kind === "ambusher") {
    ctx.beginPath(); ctx.moveTo(at.x, at.y - 15 + bob); ctx.lineTo(at.x + 6, at.y - 25 + bob); ctx.stroke();
    ctx.fillStyle = "#fff";
    ctx.beginPath(); ctx.arc(at.x + 7, at.y - 26 + bob, 3.4, 0, Math.PI * 2); ctx.fill();
  } else {
    ctx.fillStyle = "#fff3c4";
    ctx.beginPath();
    ctx.moveTo(at.x - 10, at.y - 14 + bob); ctx.lineTo(at.x - 10, at.y - 23 + bob);
    ctx.lineTo(at.x - 3, at.y - 17 + bob); ctx.lineTo(at.x, at.y - 25 + bob);
    ctx.lineTo(at.x + 3, at.y - 17 + bob); ctx.lineTo(at.x + 10, at.y - 23 + bob);
    ctx.lineTo(at.x + 10, at.y - 14 + bob); ctx.closePath(); ctx.fill();
  }
  ctx.restore();
  // blink warning ring at the target cell
  if (wraith.blinkTarget) {
    const ring = project(wraith.blinkTarget.x + 0.5, wraith.blinkTarget.y + 0.5);
    ctx.strokeStyle = `rgba(255,90,120,${0.55 + Math.sin(now * 18) * 0.4})`;
    ctx.lineWidth = 3.4;
    ctx.beginPath(); ctx.arc(ring.x, ring.y, 17 + Math.sin(now * 18) * 3, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = "#ff5a78";
    ctx.font = "bold 15px Georgia, serif";
    ctx.textAlign = "center";
    ctx.fillText("!", ring.x, ring.y + 5);
    ctx.textAlign = "left";
  }
}

function drawKeeper(ctx, G, project, now) {
  const keeper = G.keeper;
  const at = project(keeper.px, keeper.py);
  const bob = Math.sin(now * (keeper.moving ? 13 : 3.2)) * (keeper.moving ? 2 : 1.2);
  const invulnBlink = keeper.invuln > 0 && Math.floor(now * 12) % 2 === 0;
  ctx.save();
  if (invulnBlink) ctx.globalAlpha = 0.45;
  // lantern light pool
  const pool = ctx.createRadialGradient(at.x, at.y, 4, at.x, at.y, CELL * (keeper.light + 0.9));
  pool.addColorStop(0, "rgba(255,224,150,.34)");
  pool.addColorStop(0.65, "rgba(255,200,110,.13)");
  pool.addColorStop(1, "rgba(255,200,110,0)");
  ctx.fillStyle = pool;
  ctx.beginPath(); ctx.arc(at.x, at.y, CELL * (keeper.light + 0.9), 0, Math.PI * 2); ctx.fill();
  // moth wings
  const flap = Math.sin(now * (keeper.moving ? 18 : 6)) * 0.35;
  ctx.fillStyle = "rgba(246,231,196,.92)";
  ctx.strokeStyle = "#b08d4f"; ctx.lineWidth = 1.6;
  for (const side of [-1, 1]) {
    ctx.save();
    ctx.translate(at.x, at.y - 2 + bob);
    ctx.rotate(side * (0.55 + flap));
    ctx.beginPath();
    ctx.ellipse(side * 15, -4, 15, 7.5, side * -0.35, 0, Math.PI * 2);
    ctx.fill(); ctx.stroke();
    ctx.fillStyle = "rgba(176,141,79,.55)";
    ctx.beginPath(); ctx.arc(side * 19, -6, 3.2, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
    ctx.fillStyle = "rgba(246,231,196,.92)";
  }
  // cloak
  ctx.fillStyle = "#27406e";
  ctx.beginPath();
  ctx.moveTo(at.x, at.y - 17 + bob);
  ctx.quadraticCurveTo(at.x + 13, at.y - 8 + bob, at.x + 11, at.y + 16 + bob);
  ctx.quadraticCurveTo(at.x, at.y + 11 + bob, at.x - 11, at.y + 16 + bob);
  ctx.quadraticCurveTo(at.x - 13, at.y - 8 + bob, at.x, at.y - 17 + bob);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = "#e8c57a"; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(at.x, at.y - 15 + bob); ctx.lineTo(at.x, at.y + 13 + bob); ctx.stroke();
  // face + hood
  ctx.fillStyle = "#f2c99a";
  ctx.beginPath(); ctx.arc(at.x, at.y - 10 + bob, 7.6, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = "#1b2c4e"; ctx.lineWidth = 4.6;
  ctx.beginPath(); ctx.arc(at.x, at.y - 11 + bob, 8.6, Math.PI * 0.95, Math.PI * 2.05); ctx.stroke();
  ctx.fillStyle = "#22304d";
  ctx.beginPath(); ctx.arc(at.x - 2.8, at.y - 10 + bob, 1.4, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(at.x + 2.8, at.y - 10 + bob, 1.4, 0, Math.PI * 2); ctx.fill();
  // antennae
  ctx.strokeStyle = "#b08d4f"; ctx.lineWidth = 1.8;
  ctx.beginPath(); ctx.moveTo(at.x - 3, at.y - 17 + bob); ctx.quadraticCurveTo(at.x - 9, at.y - 26 + bob, at.x - 12, at.y - 24 + bob); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(at.x + 3, at.y - 17 + bob); ctx.quadraticCurveTo(at.x + 9, at.y - 26 + bob, at.x + 12, at.y - 24 + bob); ctx.stroke();
  // lantern in hand
  const lx = at.x + 15, ly = at.y + 5 + bob + Math.sin(now * 5) * 1.6;
  const lampGlow = ctx.createRadialGradient(lx, ly, 1, lx, ly, 24);
  lampGlow.addColorStop(0, "rgba(255,240,190,.95)");
  lampGlow.addColorStop(1, "rgba(255,190,90,0)");
  ctx.fillStyle = lampGlow;
  ctx.beginPath(); ctx.arc(lx, ly, 24, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "#8a5a1e";
  roundRect(ctx, lx - 5.5, ly - 8, 11, 15, 2.5); ctx.fill();
  ctx.fillStyle = "#ffe9a8";
  roundRect(ctx, lx - 3.6, ly - 5.6, 7.2, 10, 1.8); ctx.fill();
  ctx.strokeStyle = "#8a5a1e"; ctx.lineWidth = 1.8;
  ctx.beginPath(); ctx.arc(lx, ly - 9.5, 3.6, Math.PI, 0); ctx.stroke();
  if (keeper.shield > 0) {
    ctx.strokeStyle = "rgba(140,230,255,.85)"; ctx.lineWidth = 2.6;
    ctx.setLineDash([6, 5]);
    ctx.beginPath(); ctx.arc(at.x, at.y + bob, 24, now * 1.8, now * 1.8 + Math.PI * 2); ctx.stroke();
    ctx.setLineDash([]);
  }
  ctx.restore();
}

function drawFog(ctx, G, cam, project) {
  const { maze } = G.floor;
  const x0 = Math.max(0, Math.floor(cam.cx)), x1 = Math.min(maze.w - 1, Math.ceil(cam.cx + cam.viewW));
  const y0 = Math.max(0, Math.floor(cam.cy)), y1 = Math.min(maze.h - 1, Math.ceil(cam.cy + cam.viewH));
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const i = cellIndex(maze, x, y);
    const at = project(x, y);
    if (!G.explored.has(i)) {
      ctx.fillStyle = "rgba(13,18,38,.93)";
      ctx.fillRect(at.x, at.y, CELL + 1, CELL + 1);
      if ((x * 5 + y * 9) % 7 === 0) {
        ctx.fillStyle = "rgba(190,205,255,.20)";
        ctx.font = "13px Georgia, serif";
        ctx.fillText("✦", at.x + 17, at.y + 27);
      }
    } else if (!G.visible.has(i)) {
      ctx.fillStyle = "rgba(24,32,64,.52)";
      ctx.fillRect(at.x, at.y, CELL + 1, CELL + 1);
    }
  }
  // vignette
  const vig = ctx.createRadialGradient(VIEW.w / 2, VIEW.h / 2, VIEW.h * 0.42, VIEW.w / 2, VIEW.h / 2, VIEW.h * 0.86);
  vig.addColorStop(0, "rgba(8,10,24,0)");
  vig.addColorStop(1, "rgba(8,10,24,.42)");
  ctx.fillStyle = vig;
  ctx.fillRect(VIEW.x, VIEW.y, VIEW.w, VIEW.h);
}

export function drawWorld(ctx, G, now) {
  ctx.save();
  ctx.beginPath();
  ctx.rect(VIEW.x, VIEW.y, VIEW.w, VIEW.h);
  ctx.clip();
  ctx.fillStyle = "#141d38";
  ctx.fillRect(VIEW.x, VIEW.y, VIEW.w, VIEW.h);
  const cam = cameraFor(G);
  const project = projector(cam);
  drawFloorTiles(ctx, G, cam, project);
  drawPickups(ctx, G, project, now);
  drawWalls(ctx, G, cam, project);
  drawDawnDoor(ctx, G, project, now); // arch + label sit above the hedge line
  for (const wraith of G.wraiths) {
    const i = cellIndex(G.floor.maze, wraith.cell.x, wraith.cell.y);
    if (G.visible.has(i) || G.explored.has(i)) drawWraith(ctx, wraith, project, now);
  }
  drawKeeper(ctx, G, project, now);
  G.particles.draw(ctx, (x, y) => project(x, y), CELL);
  drawFog(ctx, G, cam, project);
  if (G.danger > 0.04) {
    const pulse = G.danger * (0.55 + Math.sin(now * 9) * 0.2);
    const dread = ctx.createRadialGradient(VIEW.w / 2, VIEW.h / 2, VIEW.h * 0.34, VIEW.w / 2, VIEW.h / 2, VIEW.h * 0.82);
    dread.addColorStop(0, "rgba(190,30,60,0)");
    dread.addColorStop(1, `rgba(190,30,60,${(pulse * 0.5).toFixed(3)})`);
    ctx.fillStyle = dread;
    ctx.fillRect(VIEW.x, VIEW.y, VIEW.w, VIEW.h);
  }
  // redraw keeper lantern sparkle above fog edge
  if (G.keeper.compass) {
    const door = G.floor.door;
    const at = project(G.keeper.px, G.keeper.py);
    const angle = Math.atan2(door.y + 0.5 - G.keeper.py, door.x + 0.5 - G.keeper.px);
    ctx.save();
    ctx.translate(at.x + Math.cos(angle) * 34, at.y + Math.sin(angle) * 34);
    ctx.rotate(angle);
    ctx.fillStyle = "#ffd166";
    ctx.beginPath(); ctx.moveTo(9, 0); ctx.lineTo(-6, -5); ctx.lineTo(-6, 5); ctx.closePath(); ctx.fill();
    ctx.restore();
  }
  ctx.restore();
}

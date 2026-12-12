// The atlas panel and every overlay screen: ink map that fills as you
// explore, timer / score / steps, objectives, legend, upgrade cards,
// and the title, help, pause, dawn and lost-in-the-hedges screens.

import { PANEL, VIEW } from "./render.js";
import { cellIndex, hasWall, DIRS } from "./maze-gen.js";
import { WRAITH_KINDS } from "./wraiths.js";
import { STAR_INK_PER_FLOOR } from "./floors.js";

export function formatTime(seconds) {
  const s = Math.max(0, Math.ceil(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

function panelBox(ctx, x, y, w, h, fill = "rgba(24,32,58,.92)") {
  ctx.fillStyle = fill;
  ctx.strokeStyle = "rgba(232,197,122,.55)";
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 12);
  ctx.fill(); ctx.stroke();
}

function drawMinimap(ctx, G, x, y, w, h) {
  const { maze, door, key } = G.floor;
  panelBox(ctx, x, y, w, h, "rgba(16,22,44,.96)");
  ctx.fillStyle = "#e8c57a";
  ctx.font = "bold 14px Georgia, serif";
  ctx.fillText("✎ INK MAP — fills as you explore", x + 14, y + 22);
  const mapX = x + 14, mapY = y + 32, mapW = w - 28, mapH = h - 46;
  const cw = mapW / maze.w, ch = mapH / maze.h;
  ctx.fillStyle = "#0d142e";
  ctx.fillRect(mapX, mapY, mapW, mapH);
  for (let cy = 0; cy < maze.h; cy++) for (let cx = 0; cx < maze.w; cx++) {
    const i = cellIndex(maze, cx, cy);
    if (!G.explored.has(i)) continue;
    ctx.fillStyle = G.visible.has(i) ? "#e8dcc0" : "#9aa7c9";
    ctx.fillRect(mapX + cx * cw, mapY + cy * ch, cw + 0.6, ch + 0.6);
    ctx.strokeStyle = "rgba(30,70,48,.9)";
    ctx.lineWidth = Math.max(1, cw * 0.16);
    for (const dir of DIRS) {
      if (!hasWall(maze, cx, cy, dir)) continue;
      ctx.beginPath();
      if (dir.name === "north") { ctx.moveTo(mapX + cx * cw, mapY + cy * ch); ctx.lineTo(mapX + (cx + 1) * cw, mapY + cy * ch); }
      if (dir.name === "south") { ctx.moveTo(mapX + cx * cw, mapY + (cy + 1) * ch); ctx.lineTo(mapX + (cx + 1) * cw, mapY + (cy + 1) * ch); }
      if (dir.name === "west") { ctx.moveTo(mapX + cx * cw, mapY + cy * ch); ctx.lineTo(mapX + cx * cw, mapY + (cy + 1) * ch); }
      if (dir.name === "east") { ctx.moveTo(mapX + (cx + 1) * cw, mapY + cy * ch); ctx.lineTo(mapX + (cx + 1) * cw, mapY + (cy + 1) * ch); }
      ctx.stroke();
    }
  }
  const dot = (cx, cy, colour, r, glyph) => {
    ctx.fillStyle = colour;
    ctx.beginPath(); ctx.arc(mapX + (cx + 0.5) * cw, mapY + (cy + 0.5) * ch, r, 0, Math.PI * 2); ctx.fill();
    if (glyph) {
      ctx.fillStyle = "#10182e";
      ctx.font = `bold ${Math.max(8, r * 1.5)}px Georgia, serif`;
      ctx.textAlign = "center";
      ctx.fillText(glyph, mapX + (cx + 0.5) * cw, mapY + (cy + 0.5) * ch + r * 0.55);
      ctx.textAlign = "left";
    }
  };
  for (const ink of G.floor.ink) {
    if (!ink.got && G.explored.has(cellIndex(maze, ink.x, ink.y))) dot(ink.x, ink.y, "#ffcf4d", 2.6);
  }
  for (const portal of G.floor.portals) {
    if (G.explored.has(cellIndex(maze, portal.x, portal.y))) dot(portal.x, portal.y, "#6ee7ff", 3.4, "◉");
  }
  if (!key.got && G.explored.has(cellIndex(maze, key.x, key.y))) dot(key.x, key.y, "#ffd166", 5, "🗝");
  // the dawn door is always worth finding: a gold sun on the ink map
  dot(door.x, door.y, key.got ? "#ffb02e" : "#8a93ad", 6.5, "☀");
  for (const wraith of G.wraiths) {
    if (G.visible.has(cellIndex(maze, wraith.cell.x, wraith.cell.y))) {
      dot(wraith.cell.x, wraith.cell.y, WRAITH_KINDS[wraith.kind].colour, 4, WRAITH_KINDS[wraith.kind].glyph);
    }
  }
  dot(G.keeper.x, G.keeper.y, "#ffffff", 5.5, "✦");
  ctx.strokeStyle = "#27406e"; ctx.lineWidth = 1.6;
  ctx.beginPath(); ctx.arc(mapX + (G.keeper.x + 0.5) * cw, mapY + (G.keeper.y + 0.5) * ch, 5.5, 0, Math.PI * 2); ctx.stroke();
}

export function drawPanel(ctx, G, now) {
  const x = PANEL.x;
  const grad = ctx.createLinearGradient(x, 0, x + PANEL.w, PANEL.h);
  grad.addColorStop(0, "#1b2547");
  grad.addColorStop(1, "#10182e");
  ctx.fillStyle = grad;
  ctx.fillRect(x, 0, PANEL.w, PANEL.h);
  ctx.strokeStyle = "rgba(232,197,122,.6)"; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(x + 1, 0); ctx.lineTo(x + 1, PANEL.h); ctx.stroke();

  ctx.fillStyle = "#ffe9a8";
  ctx.font = "bold 27px Georgia, serif";
  ctx.fillText("✦ LUMEN ATLAS", x + 20, 40);
  ctx.fillStyle = "#b9c6e8";
  ctx.font = "italic 14.5px Georgia, serif";
  ctx.fillText("map the living hedge-library", x + 22, 62);
  ctx.fillStyle = "#e8c57a";
  ctx.font = "bold 15.5px Georgia, serif";
  ctx.fillText(G.floor.spec.name, x + 20, 88);

  // hearts + shield
  ctx.font = "21px Georgia, serif";
  let hearts = "";
  for (let i = 0; i < 3; i++) hearts += i < G.hearts ? "♥ " : "♡ ";
  ctx.fillStyle = "#ff8fa3";
  ctx.fillText(hearts, x + 20, 118);
  if (G.keeper.shield > 0) {
    ctx.fillStyle = "#8ce6ff";
    ctx.font = "bold 15px Georgia, serif";
    ctx.fillText(`⬡ shield ×${G.keeper.shield}`, x + 118, 117);
  }
  ctx.fillStyle = G.floor.key.got ? "#ffd166" : "#7d89ad";
  ctx.font = "bold 15px Georgia, serif";
  ctx.fillText(G.floor.key.got ? "🗝 brass key held" : "🗝 find the brass key", x + 232, 117);

  // stat tiles: timer, score, steps, ink
  const tiles = [
    { label: "⏳ DAWN IN", value: formatTime(G.timeLeft), warn: G.timeLeft < 30 },
    { label: "★ SCORE", value: String(G.score) },
    { label: "👣 STEPS", value: String(G.steps) },
    { label: "✦ STAR-INK", value: `${G.inkThisFloor}/${STAR_INK_PER_FLOOR}` },
  ];
  tiles.forEach((tile, i) => {
    const tx = x + 20 + (i % 2) * 184, ty = 132 + Math.floor(i / 2) * 66;
    panelBox(ctx, tx, ty, 172, 56, tile.warn ? "rgba(92,32,44,.95)" : "rgba(24,32,58,.92)");
    ctx.fillStyle = "#9fb2dd";
    ctx.font = "bold 12px Georgia, serif";
    ctx.fillText(tile.label, tx + 12, ty + 20);
    ctx.fillStyle = tile.warn ? "#ffb3c1" : "#fff3c4";
    ctx.font = "bold 26px Georgia, serif";
    ctx.fillText(tile.value, tx + 12, ty + 48);
  });

  drawMinimap(ctx, G, x + 20, 272, 356, 238);

  // bell meter + objective
  const bellFrac = G.bellWarn > 0 ? 1 : 1 - G.bellT / G.bellPeriod;
  panelBox(ctx, x + 20, 522, 356, 74);
  ctx.fillStyle = G.bellWarn > 0 ? "#ffb3c1" : "#e8c57a";
  ctx.font = "bold 14.5px Georgia, serif";
  ctx.fillText(G.bellWarn > 0 ? "🔔 THE BELL TOLLS — WALLS SWING!" : `🔔 bell walls swing in ${Math.ceil(G.bellT)}s`, x + 34, 546);
  ctx.fillStyle = "rgba(255,255,255,.16)";
  ctx.beginPath(); ctx.roundRect(x + 34, 556, 328, 10, 5); ctx.fill();
  ctx.fillStyle = G.bellWarn > 0 ? "#ff5a78" : "#e8b64c";
  ctx.beginPath(); ctx.roundRect(x + 34, 556, 328 * Math.min(1, Math.max(0, bellFrac)), 10, 5); ctx.fill();
  ctx.fillStyle = "#dbe5ff";
  ctx.font = "14px Georgia, serif";
  ctx.fillText(G.objective, x + 34, 586);

  // legend
  ctx.fillStyle = "#9fb2dd";
  ctx.font = "bold 12.5px Georgia, serif";
  ctx.fillText("WRAITHS ON THIS FLOOR", x + 20, 622);
  const kinds = [...new Set(G.wraiths.map((w) => w.kind))];
  kinds.forEach((kind, i) => {
    const lx = x + 20 + (i % 2) * 184, ly = 634 + Math.floor(i / 2) * 24;
    ctx.fillStyle = WRAITH_KINDS[kind].colour;
    ctx.beginPath(); ctx.arc(lx + 8, ly - 4, 7, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#10182e";
    ctx.font = "bold 9px Georgia, serif";
    ctx.textAlign = "center";
    ctx.fillText(WRAITH_KINDS[kind].glyph, lx + 8, ly - 1);
    ctx.textAlign = "left";
    ctx.fillStyle = "#dbe5ff";
    ctx.font = "13px Georgia, serif";
    ctx.fillText(WRAITH_KINDS[kind].name, lx + 20, ly);
  });
  ctx.fillStyle = "#7d89ad";
  ctx.font = "12.5px Georgia, serif";
  ctx.fillText("WASD / arrows · click to pathfind · P pause · H help · M mute", x + 20, 704);
}

export function drawBanner(ctx, G, now) {
  if (G.bellWarn > 0) {
    const pulse = 0.75 + Math.sin(now * 14) * 0.25;
    ctx.save();
    ctx.globalAlpha = pulse;
    ctx.fillStyle = "rgba(92,18,36,.88)";
    ctx.beginPath(); ctx.roundRect(VIEW.w / 2 - 300, 18, 600, 52, 14); ctx.fill();
    ctx.strokeStyle = "#ffcf5e"; ctx.lineWidth = 2.4; ctx.stroke();
    ctx.fillStyle = "#fff3c4";
    ctx.font = "bold 25px Georgia, serif";
    ctx.textAlign = "center";
    ctx.fillText("🔔 BELL TOLLS — HEDGE WALLS ARE SWINGING!", VIEW.w / 2, 52);
    ctx.restore();
    ctx.textAlign = "left";
  }
  if (G.message && G.messageT > 0) {
    ctx.save();
    ctx.globalAlpha = Math.min(1, G.messageT);
    ctx.fillStyle = "rgba(16,22,44,.92)";
    const w = Math.min(760, 40 + G.message.length * 10.5);
    ctx.beginPath(); ctx.roundRect(VIEW.w / 2 - w / 2, VIEW.h - 74, w, 48, 13); ctx.fill();
    ctx.strokeStyle = "rgba(232,197,122,.8)"; ctx.lineWidth = 1.8; ctx.stroke();
    ctx.fillStyle = "#ffe9a8";
    ctx.font = "bold 19px Georgia, serif";
    ctx.textAlign = "center";
    ctx.fillText(G.message, VIEW.w / 2, VIEW.h - 43);
    ctx.restore();
    ctx.textAlign = "left";
  }
  if (G.floorBannerT > 0) {
    ctx.save();
    ctx.globalAlpha = Math.min(1, G.floorBannerT);
    ctx.fillStyle = "rgba(16,22,44,.9)";
    ctx.beginPath(); ctx.roundRect(VIEW.w / 2 - 330, 92, 660, 76, 16); ctx.fill();
    ctx.strokeStyle = "#e8c57a"; ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = "#ffe9a8";
    ctx.font = "bold 30px Georgia, serif";
    ctx.textAlign = "center";
    ctx.fillText(G.floor.spec.name, VIEW.w / 2, 128);
    ctx.fillStyle = "#b9c6e8";
    ctx.font = "italic 16px Georgia, serif";
    ctx.fillText("find the brass key · gather star-ink · reach the dawn door ☀", VIEW.w / 2, 152);
    ctx.restore();
    ctx.textAlign = "left";
  }
}

function dimScreen(ctx, alpha = 0.72) {
  ctx.fillStyle = `rgba(8,11,26,${alpha})`;
  ctx.fillRect(0, 0, 1280, 720);
}

export function drawTitle(ctx, G, now) {
  dimScreen(ctx, 0.58);
  ctx.textAlign = "center";
  ctx.fillStyle = "#ffe9a8";
  ctx.font = "bold 74px Georgia, serif";
  ctx.fillText("✦ LUMEN ATLAS ✦", 640, 168);
  ctx.fillStyle = "#dbe5ff";
  ctx.font = "italic 25px Georgia, serif";
  ctx.fillText("You are the moth-lantern keeper. Map the living hedge-library —", 640, 212);
  ctx.fillText("its walls rotate at every bell, but your ink map remembers.", 640, 244);
  const lines = [
    "5 floors · 4 wraith kinds · 12 star-ink a floor · 6 relic kinds · a dawn-door exit",
    "Find the brass key, dodge chasers, patrollers, ambushers and guardians,",
    "ride portals, mind the thorns, and choose an upgrade between floors.",
    "",
    "WASD / arrow keys to walk · click a corridor to pathfind there",
    "P pause · H help · M mute · R restart",
  ];
  ctx.font = "20px Georgia, serif";
  lines.forEach((line, i) => {
    ctx.fillStyle = i === 0 ? "#ffcf4d" : "#eef3ff";
    if (i === 0) ctx.font = "bold 21px Georgia, serif"; else ctx.font = "20px Georgia, serif";
    ctx.fillText(line, 640, 306 + i * 32);
  });
  const pulse = 1 + Math.sin(now * 4) * 0.04;
  ctx.save();
  ctx.translate(640, 566);
  ctx.scale(pulse, pulse);
  ctx.fillStyle = "#f7c948";
  ctx.beginPath(); ctx.roundRect(-210, -34, 420, 68, 16); ctx.fill();
  ctx.fillStyle = "#4a2f05";
  ctx.font = "bold 27px Georgia, serif";
  ctx.fillText("▶  ENTER THE LIBRARY", 0, 9);
  ctx.restore();
  ctx.fillStyle = "#9fb2dd";
  ctx.font = "15px Georgia, serif";
  ctx.fillText("press Enter or click · seed " + G.seed + " · best score " + G.best, 640, 640);
  ctx.textAlign = "left";
}

export function drawHelp(ctx) {
  dimScreen(ctx, 0.8);
  panelBox(ctx, 290, 92, 700, 536, "rgba(20,28,54,.98)");
  ctx.fillStyle = "#ffe9a8";
  ctx.font = "bold 34px Georgia, serif";
  ctx.textAlign = "center";
  ctx.fillText("Keeper's Handbook", 640, 148);
  ctx.textAlign = "left";
  const rows = [
    ["☀ Dawn door", "locked until you hold the brass key 🗝"],
    ["✦ Star-ink", "12 a floor, +100 each; combos pay more"],
    ["🔔 Bell walls", "brass hinges swing open/shut at each toll"],
    ["◉ Portals", "step in one ring, step out of its twin"],
    ["✿ Thorn traps", "cost a heart and slow you briefly"],
    ["◎ Relics", "6 kinds: speed, light, magnet, shield, mute, compass"],
    ["C Ink Chaser", "pathfinds at your lantern light"],
    ["P Shelf Patroller", "walks a fixed round — time your crossing"],
    ["A Hedge Ambusher", "blinks beside you; the red ring warns first"],
    ["G Door Guardian", "haunts the key and the dawn door"],
    ["⏳ Dawn timer", "reach the door before dawn or the run ends"],
  ];
  rows.forEach(([left, right], i) => {
    const y = 192 + i * 36;
    ctx.fillStyle = "#ffcf4d";
    ctx.font = "bold 17px Georgia, serif";
    ctx.fillText(left, 340, y);
    ctx.fillStyle = "#eef3ff";
    ctx.font = "17px Georgia, serif";
    ctx.fillText(right, 560, y);
  });
  ctx.fillStyle = "#9fb2dd";
  ctx.font = "italic 16px Georgia, serif";
  ctx.textAlign = "center";
  ctx.fillText("WASD / arrows walk · click pathfinds · P pause · M mute · H or Esc closes this page", 640, 602);
  ctx.textAlign = "left";
}

export function drawPause(ctx) {
  dimScreen(ctx, 0.62);
  ctx.textAlign = "center";
  ctx.fillStyle = "#ffe9a8";
  ctx.font = "bold 56px Georgia, serif";
  ctx.fillText("⏸ Paused", 640, 330);
  ctx.fillStyle = "#dbe5ff";
  ctx.font = "21px Georgia, serif";
  ctx.fillText("the hedges hold their breath · P or Esc to continue", 640, 376);
  ctx.textAlign = "left";
}

export const UPGRADE_POOL = [
  { id: "speed", icon: "≫", name: "Mothwing Stride", blurb: "+16% walk speed\nfor the rest of the run" },
  { id: "light", icon: "◎", name: "Brighter Lantern", blurb: "+1 light radius\nsee farther into the fog" },
  { id: "magnet", icon: "✦", name: "Ink Magnet", blurb: "star-ink drifts\nto you from nearby" },
  { id: "shield", icon: "⬡", name: "Aegis Leaf", blurb: "+1 shield\nblocks a wraith touch" },
  { id: "heart", icon: "♥", name: "Second Dawn", blurb: "restore 1 heart\n(up to full)" },
  { id: "time", icon: "⏳", name: "Borrowed Minutes", blurb: "+45 seconds\non every later floor" },
];

export function upgradeCardRects() {
  return [0, 1, 2].map((i) => ({ x: 190 + i * 310, y: 268, w: 280, h: 252 }));
}

export function drawUpgrade(ctx, G, now) {
  dimScreen(ctx, 0.66);
  ctx.textAlign = "center";
  ctx.fillStyle = "#ffe9a8";
  ctx.font = "bold 44px Georgia, serif";
  ctx.fillText(`☀ Floor ${G.floorIndex + 1} mapped!`, 560, 138);
  ctx.fillStyle = "#dbe5ff";
  ctx.font = "21px Georgia, serif";
  ctx.fillText(`score ${G.score} · time ${formatTime(G.elapsed)} · steps ${G.steps} · star-ink ${G.inkTotal}`, 560, 176);
  ctx.fillStyle = "#ffcf4d";
  ctx.font = "bold 23px Georgia, serif";
  ctx.fillText("Choose one upgrade  (click or press 1 · 2 · 3)", 560, 226);
  upgradeCardRects().forEach((rect, i) => {
    const card = G.upgradeChoices[i];
    const hover = G.hoverCard === i;
    const lift = hover ? -8 : Math.sin(now * 2.4 + i * 1.4) * 3;
    ctx.save();
    ctx.translate(0, lift);
    ctx.fillStyle = hover ? "#2c3a6e" : "#1d294f";
    ctx.strokeStyle = hover ? "#ffd166" : "rgba(232,197,122,.75)";
    ctx.lineWidth = hover ? 3.4 : 2;
    ctx.beginPath(); ctx.roundRect(rect.x, rect.y, rect.w, rect.h, 18); ctx.fill(); ctx.stroke();
    ctx.fillStyle = "#ffe9a8";
    ctx.font = "54px Georgia, serif";
    ctx.fillText(card.icon, rect.x + rect.w / 2, rect.y + 82);
    ctx.font = "bold 25px Georgia, serif";
    ctx.fillText(card.name, rect.x + rect.w / 2, rect.y + 132);
    ctx.fillStyle = "#dbe5ff";
    ctx.font = "18px Georgia, serif";
    card.blurb.split("\n").forEach((line, j) => ctx.fillText(line, rect.x + rect.w / 2, rect.y + 168 + j * 26));
    ctx.fillStyle = "#f7c948";
    ctx.beginPath(); ctx.arc(rect.x + rect.w / 2, rect.y + rect.h - 34, 17, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#4a2f05";
    ctx.font = "bold 19px Georgia, serif";
    ctx.fillText(String(i + 1), rect.x + rect.w / 2, rect.y + rect.h - 27);
    ctx.restore();
  });
  ctx.fillStyle = "#9fb2dd";
  ctx.font = "italic 17px Georgia, serif";
  ctx.fillText("next: " + (G.nextFloorName || ""), 640, 592);
  ctx.textAlign = "left";
}

function gradeFor(G) {
  if (G.score >= 9000) return "S — Master Cartographer";
  if (G.score >= 7000) return "A — Dawn Keeper";
  if (G.score >= 5200) return "B — Hedge Scholar";
  if (G.score >= 3600) return "C — Lantern Apprentice";
  return "D — Lucky Moth";
}

export function drawEnd(ctx, G, now, won) {
  dimScreen(ctx, won ? 0.42 : 0.74);
  if (won) {
    const grad = ctx.createRadialGradient(640, 330, 40, 640, 330, 560);
    grad.addColorStop(0, "rgba(255,205,110,.5)");
    grad.addColorStop(1, "rgba(255,205,110,0)");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 1280, 720);
    // sun rays
    ctx.save();
    ctx.translate(640, 318);
    ctx.rotate(now * 0.05);
    ctx.fillStyle = "rgba(255,214,120,.16)";
    for (let i = 0; i < 12; i++) {
      ctx.rotate(Math.PI / 6);
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(520, -26); ctx.lineTo(520, 26); ctx.closePath(); ctx.fill();
    }
    ctx.restore();
  }
  panelBox(ctx, 340, 104, 600, 512, won ? "rgba(52,40,18,.94)" : "rgba(40,20,34,.96)");
  ctx.textAlign = "center";
  ctx.fillStyle = won ? "#ffd166" : "#ff8fa3";
  ctx.font = "64px Georgia, serif";
  ctx.fillText(won ? "☀" : "☾", 640, 196);
  ctx.font = "bold 46px Georgia, serif";
  ctx.fillText(won ? "THE DAWN DOOR OPENS" : "LOST IN THE HEDGES", 640, 254);
  ctx.fillStyle = "#eef3ff";
  ctx.font = "italic 20px Georgia, serif";
  ctx.fillText(won
    ? "Five floors mapped. The library lets its keeper go."
    : G.loseReason || "The hedges close over the lantern light.", 640, 290);
  const stats = [
    ["★ Final score", String(G.score)],
    ["⏳ Run time", formatTime(G.elapsed)],
    ["👣 Steps taken", String(G.steps)],
    ["✦ Star-ink gathered", `${G.inkTotal} / ${STAR_INK_PER_FLOOR * 5}`],
    ["◎ Relics found", String(G.relicsTotal)],
    ["🗺 Floors mapped", `${G.floorsCleared} / 5`],
    ["🏆 Keeper grade", gradeFor(G)],
    ["♥ Best score", String(Math.max(G.best, G.score))],
  ];
  stats.forEach(([label, value], i) => {
    const y = 336 + i * 33;
    ctx.fillStyle = "#b9c6e8";
    ctx.font = "18px Georgia, serif";
    ctx.textAlign = "left";
    ctx.fillText(label, 430, y);
    ctx.fillStyle = "#fff3c4";
    ctx.font = "bold 19px Georgia, serif";
    ctx.textAlign = "right";
    ctx.fillText(value, 850, y);
  });
  ctx.textAlign = "center";
  ctx.fillStyle = "#f7c948";
  ctx.beginPath(); ctx.roundRect(470, 618 - 44, 340, 54, 14); ctx.fill();
  ctx.fillStyle = "#4a2f05";
  ctx.font = "bold 22px Georgia, serif";
  ctx.fillText("↻  MAP IT AGAIN  (R)", 640, 618 - 9);
  ctx.textAlign = "left";
}

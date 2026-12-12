// Lumen Atlas — game state, input and the run loop.
// You are the moth-lantern keeper mapping a living hedge-library:
// five floors, four wraith kinds, twelve star-ink a floor, six relic
// kinds, bell walls that rotate, and one dawn door at the top.

import { bfsPath, cellIndex, hasWall, DIRS, tollTheBell } from "./maze-gen.js";
import { FLOORS, buildFloor, applyRelic } from "./floors.js";
import { spawnWraiths, updateWraiths } from "./wraiths.js";
import { BellSynth } from "./audio.js";
import { ParticleField } from "./particles.js";
import { CELL, VIEW, cameraFor, drawWorld } from "./render.js";
import {
  UPGRADE_POOL, drawBanner, drawEnd, drawHelp, drawPanel, drawPause,
  drawTitle, drawUpgrade, upgradeCardRects,
} from "./hud.js";
import { clamp, hashSeed, mulberry32, shuffle } from "./rng.js";

const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");
const statusLine = document.getElementById("status");
const params = new URLSearchParams(location.search);
const synth = new BellSynth();

const G = {
  mode: "title", // title | playing | paused | help | upgrade | won | lost
  seed: 0, best: 0, frozen: false,
  floorIndex: 0, floor: null, wraiths: [],
  keeper: null, explored: new Set(), visible: new Set(),
  hearts: 3, score: 0, steps: 0, elapsed: 0, timeLeft: 0,
  inkThisFloor: 0, inkTotal: 0, relicsTotal: 0, floorsCleared: 0,
  combo: 0, comboT: 0, bellT: 26, bellWarn: 0, bellPeriod: 26,
  message: "", messageT: 0, floorBannerT: 0, objective: "",
  upgradeChoices: [], hoverCard: -1, nextFloorName: "", loseReason: "",
  particles: new ParticleField(), clickPath: [], held: new Set(), queuedDir: null,
  portalCooldown: 0, slowT: 0, timeBonus: 0, announced: "", danger: 0,
};

function say(text) {
  G.message = text;
  G.messageT = 3.2;
  if (text !== G.announced) { statusLine.textContent = text; G.announced = text; }
}

function freshKeeper(start) {
  return {
    x: start.x, y: start.y, px: start.x + 0.5, py: start.y + 0.5,
    target: null, moving: false, invuln: 0,
    speedBonus: 0, lightBonus: 0, magnet: false, shield: 0,
    bellMute: false, compass: false,
    get light() { return 3.3 + this.lightBonus; },
  };
}

function loadFloor(index, keepKeeperTraits = true) {
  const traits = keepKeeperTraits && G.keeper ? {
    speedBonus: G.keeper.speedBonus, lightBonus: G.keeper.lightBonus,
    magnet: G.keeper.magnet, shield: G.keeper.shield,
    bellMute: G.keeper.bellMute, compass: G.keeper.compass,
  } : null;
  G.floorIndex = index;
  G.floor = buildFloor(index, G.seed);
  G.keeper = freshKeeper(G.floor.start);
  if (traits) Object.assign(G.keeper, traits);
  const rng = mulberry32((G.seed ^ (index * 7919 + 13)) >>> 0);
  G.wraiths = spawnWraiths(G.floor, rng);
  G.explored = new Set();
  G.visible = new Set();
  G.inkThisFloor = 0;
  G.combo = 0;
  G.timeLeft = G.floor.spec.seconds + G.timeBonus;
  G.bellPeriod = G.keeper.bellMute ? 52 : 26;
  G.bellT = G.bellPeriod;
  G.bellWarn = 0;
  G.clickPath = [];
  G.portalCooldown = 0;
  G.floorBannerT = 3.4;
  updateObjective();
  refreshVisibility();
}

function updateObjective() {
  G.objective = G.floor.key.got
    ? "☀ objective: reach the dawn door!"
    : "🗝 objective: find the brass key, then the dawn door";
}

function startRun(seed) {
  G.seed = seed;
  G.hearts = 3;
  G.score = 0;
  G.steps = 0;
  G.elapsed = 0;
  G.inkTotal = 0;
  G.relicsTotal = 0;
  G.floorsCleared = 0;
  G.timeBonus = 0;
  G.keeper = null;
  loadFloor(0, false);
  G.mode = "playing";
  say("Floor 1 — find the brass key 🗝, then the dawn door ☀");
}

function refreshVisibility() {
  const { maze } = G.floor;
  const radius = G.keeper.light;
  G.visible = new Set();
  const x0 = Math.max(0, Math.floor(G.keeper.px - radius - 1));
  const x1 = Math.min(maze.w - 1, Math.ceil(G.keeper.px + radius + 1));
  const y0 = Math.max(0, Math.floor(G.keeper.py - radius - 1));
  const y1 = Math.min(maze.h - 1, Math.ceil(G.keeper.py + radius + 1));
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const d = Math.hypot(x + 0.5 - G.keeper.px, y + 0.5 - G.keeper.py);
    if (d <= radius + 0.4) {
      const i = cellIndex(maze, x, y);
      G.visible.add(i);
      G.explored.add(i);
    }
  }
  // torches you have passed keep their corner of the map lit
  for (const torch of G.floor.torches) {
    if (!torch.lit) continue;
    for (let y = torch.y - 2; y <= torch.y + 2; y++) for (let x = torch.x - 2; x <= torch.x + 2; x++) {
      if (x >= 0 && y >= 0 && x < maze.w && y < maze.h) G.visible.add(cellIndex(maze, x, y));
    }
  }
}

function hurt(source) {
  const keeper = G.keeper;
  if (keeper.invuln > 0 || G.mode !== "playing") return;
  if (keeper.shield > 0) {
    keeper.shield--;
    keeper.invuln = 1.6;
    synth.relic();
    G.particles.burst(keeper.px, keeper.py, 26, "#8ce6ff", 2.2, 0.8, 3.4);
    say("⬡ Aegis Leaf blocks the " + source + "!");
    return;
  }
  G.hearts--;
  keeper.invuln = 1.8;
  G.combo = 0;
  synth.hurt();
  G.particles.burst(keeper.px, keeper.py, 30, "#ff8fa3", 2.4, 0.9, 3.6);
  if (G.hearts <= 0) {
    lose("The " + source + " snuffed the lantern on " + G.floor.spec.name + ".");
  } else {
    say(`💔 The ${source} caught you — ${G.hearts} heart${G.hearts === 1 ? "" : "s"} left!`);
  }
}

function lose(reason) {
  G.mode = "lost";
  G.loseReason = reason;
  synth.lose();
  saveBest();
}

function saveBest() {
  G.best = Math.max(G.best, G.score);
  try { localStorage.setItem("lumen-atlas-best", String(G.best)); } catch { /* private mode */ }
}

function enterCell(x, y) {
  const floor = G.floor;
  G.steps++;
  synth.step();
  G.particles.trail(x + 0.5, y + 0.5, "#ffe9a8");

  for (const torch of floor.torches) {
    if (!torch.lit && torch.x === x && torch.y === y) {
      torch.lit = true;
      G.score += 40;
      say("🔥 Torch lit — this corner stays on your ink map (+40)");
      G.particles.burst(x + 0.5, y + 0.5, 18, "#ffb35e", 1.8, 0.7, 3);
    }
  }
  collectInkNear(x, y);
  if (!floor.key.got && floor.key.x === x && floor.key.y === y) {
    floor.key.got = true;
    G.score += 300;
    synth.key();
    updateObjective();
    say("🗝 Brass key found (+300) — the dawn door ☀ is open!");
    G.particles.burst(x + 0.5, y + 0.5, 34, "#ffd166", 2.4, 1, 3.6);
  }
  for (const relic of floor.relics) {
    if (!relic.got && relic.x === x && relic.y === y) {
      relic.got = true;
      G.relicsTotal++;
      G.score += 250;
      applyRelic(G.keeper, relic.kind.id);
      if (relic.kind.id === "mute") { G.bellPeriod = 52; G.bellT = Math.max(G.bellT, 30); }
      synth.relic();
      say(`◎ Relic: ${relic.kind.name} — ${relic.kind.blurb} (+250)`);
      G.particles.burst(x + 0.5, y + 0.5, 36, "#ffe9a8", 2.6, 1.1, 3.8);
    }
  }
  for (const trap of floor.traps) {
    if (!trap.sprung && trap.x === x && trap.y === y) {
      trap.sprung = true;
      G.slowT = 1.6;
      synth.thorn();
      hurt("thorn trap");
      if (G.mode === "playing") say("✿ Thorn trap! Slowed — watch for purple thorns");
    }
  }
  if (G.portalCooldown <= 0) {
    for (const portal of floor.portals) {
      if (portal.x === x && portal.y === y) {
        const twin = floor.portals[portal.twin];
        G.keeper.x = twin.x; G.keeper.y = twin.y;
        G.keeper.px = twin.x + 0.5; G.keeper.py = twin.y + 0.5;
        G.keeper.target = null;
        G.clickPath = [];
        G.portalCooldown = 1.2;
        synth.portal();
        say("◉ Portal! The hedges fold — you step out of the twin ring");
        G.particles.burst(twin.x + 0.5, twin.y + 0.5, 30, "#6ee7ff", 2.4, 0.9, 3.4);
        refreshVisibility();
        return;
      }
    }
  }
  if (floor.door.x === x && floor.door.y === y) {
    if (floor.key.got) clearFloor();
    else {
      synth.gateLocked();
      say("🔒 The dawn door is locked — find the brass key 🗝 first");
    }
  }
}

function collectInkNear(x, y) {
  const reach = G.keeper.magnet ? 1 : 0;
  for (const ink of G.floor.ink) {
    if (ink.got) continue;
    if (Math.abs(ink.x - x) <= reach && Math.abs(ink.y - y) <= reach) {
      ink.got = true;
      G.inkThisFloor++;
      G.inkTotal++;
      G.combo = G.comboT > 0 ? G.combo + 1 : 1;
      G.comboT = 4;
      const points = 100 + (G.combo - 1) * 25;
      G.score += points;
      synth.ink(G.combo);
      say(`✦ Star-ink ${G.inkThisFloor}/12 (+${points}${G.combo > 1 ? ` · combo ×${G.combo}` : ""})`);
      G.particles.burst(ink.x + 0.5, ink.y + 0.5, 16, "#ffcf4d", 1.9, 0.75, 3.2);
    }
  }
}

function clearFloor() {
  const timeBonus = Math.round(G.timeLeft) * 5;
  const inkBonus = G.inkThisFloor === 12 ? 500 : 0;
  G.score += 600 + timeBonus + inkBonus;
  G.floorsCleared++;
  G.particles.burst(G.floor.door.x + 0.5, G.floor.door.y + 0.5, 70, "#ffd166", 3.2, 1.4, 4);
  if (G.floorIndex >= FLOORS.length - 1) {
    G.mode = "won";
    synth.dawnChord();
    saveBest();
    say("☀ The dawn door opens — five floors mapped!");
    return;
  }
  synth.floorClear();
  const rng = mulberry32((G.seed ^ (G.floorIndex * 104729 + Math.round(G.elapsed))) >>> 0);
  const pool = UPGRADE_POOL.filter((u) => !(u.id === "magnet" && G.keeper.magnet));
  G.upgradeChoices = shuffle(rng, pool).slice(0, 3);
  G.nextFloorName = FLOORS[G.floorIndex + 1].name;
  G.mode = "upgrade";
  say(`☀ Floor cleared (+${600 + timeBonus + inkBonus}) — choose an upgrade`);
}

function chooseUpgrade(index) {
  const card = G.upgradeChoices[index];
  if (!card) return;
  if (card.id === "speed") G.keeper.speedBonus += 0.16;
  else if (card.id === "light") G.keeper.lightBonus += 1;
  else if (card.id === "magnet") G.keeper.magnet = true;
  else if (card.id === "shield") G.keeper.shield += 1;
  else if (card.id === "heart") G.hearts = Math.min(3, G.hearts + 1);
  else if (card.id === "time") G.timeBonus += 45;
  synth.upgrade();
  loadFloor(G.floorIndex + 1, true);
  G.mode = "playing";
  say(`${card.icon} ${card.name} — ${G.floor.spec.name}`);
}

const KEY_DIRS = {
  ArrowUp: DIRS[0], KeyW: DIRS[0],
  ArrowRight: DIRS[1], KeyD: DIRS[1],
  ArrowDown: DIRS[2], KeyS: DIRS[2],
  ArrowLeft: DIRS[3], KeyA: DIRS[3],
};

function tryStep(dir) {
  const keeper = G.keeper;
  if (keeper.target || !dir) return false;
  const nx = keeper.x + dir.dx, ny = keeper.y + dir.dy;
  if (hasWall(G.floor.maze, keeper.x, keeper.y, dir)) {
    G.particles.burst(keeper.px + dir.dx * 0.5, keeper.py + dir.dy * 0.5, 5, "#7ac98f", 1, 0.45, 2.4);
    return false;
  }
  keeper.target = { x: nx, y: ny };
  return true;
}

function updateKeeper(dt) {
  const keeper = G.keeper;
  if (!keeper.target) {
    let dir = G.queuedDir;
    G.queuedDir = null;
    if (!dir && G.clickPath.length) {
      const next = G.clickPath[0];
      dir = DIRS.find((d) => keeper.x + d.dx === next.x && keeper.y + d.dy === next.y);
      if (dir && tryStep(dir)) G.clickPath.shift();
      else G.clickPath = [];
    } else if (dir) {
      G.clickPath = [];
      tryStep(dir);
    }
  }
  keeper.moving = Boolean(keeper.target);
  if (!keeper.target) return;
  const speed = 4.7 * (1 + keeper.speedBonus) * (G.slowT > 0 ? 0.55 : 1);
  const tx = keeper.target.x + 0.5, ty = keeper.target.y + 0.5;
  const dx = tx - keeper.px, dy = ty - keeper.py;
  const dist = Math.hypot(dx, dy);
  const step = speed * dt;
  if (dist <= step) {
    keeper.px = tx; keeper.py = ty;
    keeper.x = keeper.target.x; keeper.y = keeper.target.y;
    keeper.target = null;
    enterCell(keeper.x, keeper.y);
  } else {
    keeper.px += (dx / dist) * step;
    keeper.py += (dy / dist) * step;
  }
}

function update(dt) {
  G.particles.update(dt);
  if (G.messageT > 0) G.messageT -= dt;
  if (G.floorBannerT > 0) G.floorBannerT -= dt;
  if (G.mode !== "playing" || G.frozen) return;

  G.elapsed += dt;
  G.timeLeft -= dt;
  if (G.timeLeft <= 0) {
    G.timeLeft = 0;
    lose("Dawn broke over " + G.floor.spec.name + " with the keeper still inside.");
    return;
  }
  if (G.comboT > 0) { G.comboT -= dt; if (G.comboT <= 0) G.combo = 0; }
  if (G.portalCooldown > 0) G.portalCooldown -= dt;
  if (G.slowT > 0) G.slowT -= dt;
  if (G.keeper.invuln > 0) G.keeper.invuln -= dt;

  // held keys keep walking; a tap queues one step
  if (!G.keeper.target && G.held.size) {
    const last = [...G.held].pop();
    if (KEY_DIRS[last]) G.queuedDir = KEY_DIRS[last];
  }
  updateKeeper(dt);
  refreshVisibility();

  updateWraiths(G.floor, G.wraiths, G.keeper, dt, {
    onBlinkWarn: () => say("⚠ The Hedge Ambusher is blinking — move off the red ring!"),
    onBlink: (w) => G.particles.burst(w.px, w.py, 22, "#ff8fa3", 2.2, 0.8, 3.2),
  });
  // proximity dread: the screen edges blush as a wraith closes in,
  // so a dead end you are about to be cornered in can be felt coming
  let nearest = Infinity;
  for (const wraith of G.wraiths) {
    nearest = Math.min(nearest, Math.hypot(wraith.px - G.keeper.px, wraith.py - G.keeper.py));
  }
  G.danger = clamp((3.2 - nearest) / 3.2, 0, 1);
  for (const wraith of G.wraiths) {
    const d = Math.hypot(wraith.px - G.keeper.px, wraith.py - G.keeper.py);
    if (d < 0.52) {
      hurt({ chaser: "Ink Chaser", patroller: "Shelf Patroller", ambusher: "Hedge Ambusher", guardian: "Door Guardian" }[wraith.kind]);
      wraith.stun = 1.4;
      wraith.path = [];
    }
  }

  // the bell: warn, then swing the hedge walls
  G.bellT -= dt;
  if (G.bellT <= 3 && G.bellWarn === 0) {
    G.bellWarn = Math.max(0.01, G.bellT);
    synth.bellWarning();
  } else if (G.bellT > 3) G.bellWarn = 0;
  else G.bellWarn = Math.max(0.01, G.bellT);
  if (G.bellT <= 0) {
    const changed = tollTheBell(G.floor.maze, G.keeper);
    G.bellT = G.bellPeriod;
    G.bellWarn = 0;
    G.clickPath = [];
    for (const wraith of G.wraiths) wraith.path = [];
    synth.bellToll();
    say(`🔔 The bell tolls — ${changed} hedge walls swing! Check your ink map`);
    for (const wall of G.floor.maze.bellWalls) {
      G.particles.burst(wall.x + 0.5, wall.y + 0.5, 4, "#a8d8a8", 1.4, 0.8, 2.8);
    }
    refreshVisibility();
  }
  for (const wall of G.floor.maze.bellWalls) if (wall.swing > 0) wall.swing -= dt;
}

function draw(now) {
  ctx.clearRect(0, 0, 1280, 720);
  drawWorld(ctx, G, now);
  drawPanel(ctx, G, now);
  drawBanner(ctx, G, now);
  if (G.mode === "title") drawTitle(ctx, G, now);
  else if (G.mode === "help") drawHelp(ctx);
  else if (G.mode === "paused") drawPause(ctx);
  else if (G.mode === "upgrade") drawUpgrade(ctx, G, now);
  else if (G.mode === "won") drawEnd(ctx, G, now, true);
  else if (G.mode === "lost") drawEnd(ctx, G, now, false);
}

let lastTs = performance.now();
function frame(ts) {
  const dt = clamp((ts - lastTs) / 1000, 0, 0.05);
  lastTs = ts;
  update(dt);
  draw(ts / 1000);
  requestAnimationFrame(frame);
}

// ---- input ---------------------------------------------------------------
window.addEventListener("keydown", (event) => {
  synth.wake();
  if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space"].includes(event.code)) event.preventDefault();
  if (KEY_DIRS[event.code]) {
    G.held.add(event.code);
    if (G.mode === "playing") G.queuedDir = KEY_DIRS[event.code];
    return;
  }
  if (event.code === "Enter" || event.code === "Space") {
    if (G.mode === "title") startRun(G.seed);
    else if (G.mode === "won" || G.mode === "lost") startRun((Math.random() * 1e9) >>> 0);
  } else if (event.code === "KeyR") {
    startRun((Math.random() * 1e9) >>> 0);
  } else if (event.code === "KeyP" || event.code === "Escape") {
    if (G.mode === "playing") G.mode = "paused";
    else if (G.mode === "paused" || G.mode === "help") G.mode = G.returnMode || "playing";
  } else if (event.code === "KeyH") {
    if (G.mode === "help") G.mode = G.returnMode || "playing";
    else { G.returnMode = G.mode === "title" ? "title" : "playing"; G.mode = "help"; }
  } else if (event.code === "KeyM") {
    synth.muted = !synth.muted;
    say(synth.muted ? "🔇 Sound muted" : "🔊 Sound on");
  } else if (G.mode === "upgrade" && ["Digit1", "Digit2", "Digit3"].includes(event.code)) {
    chooseUpgrade(Number(event.code.slice(-1)) - 1);
  }
});
window.addEventListener("keyup", (event) => G.held.delete(event.code));

function canvasPoint(event) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: ((event.clientX - rect.left) / rect.width) * 1280,
    y: ((event.clientY - rect.top) / rect.height) * 720,
  };
}

canvas.addEventListener("pointermove", (event) => {
  const at = canvasPoint(event);
  G.hoverCard = upgradeCardRects().findIndex(
    (r) => at.x >= r.x && at.x <= r.x + r.w && at.y >= r.y && at.y <= r.y + r.h,
  );
});

canvas.addEventListener("pointerdown", (event) => {
  synth.wake();
  const at = canvasPoint(event);
  if (G.mode === "title") { startRun(G.seed); return; }
  if (G.mode === "won" || G.mode === "lost") { startRun((Math.random() * 1e9) >>> 0); return; }
  if (G.mode === "upgrade") {
    const index = upgradeCardRects().findIndex(
      (r) => at.x >= r.x && at.x <= r.x + r.w && at.y >= r.y && at.y <= r.y + r.h,
    );
    if (index >= 0) chooseUpgrade(index);
    return;
  }
  if (G.mode !== "playing" || at.x >= VIEW.w) return;
  const cam = cameraFor(G);
  const cellX = Math.floor(cam.cx + (at.x - VIEW.x) / CELL);
  const cellY = Math.floor(cam.cy + (at.y - VIEW.y) / CELL);
  const { maze } = G.floor;
  if (cellX < 0 || cellY < 0 || cellX >= maze.w || cellY >= maze.h) return;
  const path = bfsPath(maze, G.keeper.x, G.keeper.y, cellX, cellY);
  if (path && path.length) {
    G.clickPath = path;
    G.particles.burst(cellX + 0.5, cellY + 0.5, 10, "#ffe9a8", 1.4, 0.6, 2.8);
  } else if (path) {
    say("✦ You are already standing there, keeper");
  } else {
    say("🧭 No open route there — the bell walls may swing one open");
  }
});

// ---- deterministic screenshot staging (?shot=1..4) ------------------------
function exploreAround(cx, cy, radius) {
  const { maze } = G.floor;
  for (let y = cy - radius; y <= cy + radius; y++) for (let x = cx - radius; x <= cx + radius; x++) {
    if (x < 0 || y < 0 || x >= maze.w || y >= maze.h) continue;
    if (Math.hypot(x - cx, y - cy) <= radius + 0.5) G.explored.add(cellIndex(maze, x, y));
  }
}

function placeKeeper(cell) {
  G.keeper.x = cell.x; G.keeper.y = cell.y;
  G.keeper.px = cell.x + 0.5; G.keeper.py = cell.y + 0.5;
  G.keeper.target = null;
}

function placeWraith(index, cell) {
  const wraith = G.wraiths[index % G.wraiths.length];
  wraith.cell = { x: cell.x, y: cell.y };
  wraith.px = cell.x + 0.5; wraith.py = cell.y + 0.5;
  wraith.path = [];
}

function stageShot(which) {
  G.frozen = true;
  startRun(which <= 2 ? 42 : 20261212);
  if (which === 1 || which === 2) {
    loadFloor(2, true);
    G.mode = "playing";
    const { door, start } = G.floor;
    const route = bfsPath(G.floor.maze, door.x, door.y, start.x, start.y) || [];
    const keeperCell = route[Math.min(7, route.length - 1)] || start;
    placeKeeper(keeperCell);
    exploreAround(keeperCell.x, keeperCell.y, 12);
    exploreAround(door.x, door.y, 5);
    exploreAround(start.x, start.y, 6);
    G.keeper.shield = 1;
    G.keeper.compass = true;
    G.keeper.lightBonus = 3;
    G.score = 3450; G.steps = 214; G.elapsed = 187;
    G.inkThisFloor = 7; G.inkTotal = 19; G.relicsTotal = 2; G.floorsCleared = 2;
    G.floor.ink.forEach((ink, i) => { ink.got = i < 7; });
    G.floor.torches.forEach((torch) => { torch.lit = true; });
    const near = (dx, dy) => ({
      x: clamp(keeperCell.x + dx, 0, G.floor.maze.w - 1),
      y: clamp(keeperCell.y + dy, 0, G.floor.maze.h - 1),
    });
    placeWraith(0, near(-4, -3));
    placeWraith(1, near(4, 3));
    placeWraith(2, near(-5, 3));
    placeWraith(3, { x: clamp(door.x + 2, 0, G.floor.maze.w - 1), y: clamp(door.y - 2, 0, G.floor.maze.h - 1) });
    if (which === 1) {
      G.floor.key.got = true;
      G.timeLeft = 118;
      G.bellT = 14;
      updateObjective();
      G.floorBannerT = 0;
      say("✦ Star-ink 7/12 (+150 · combo ×3) — dawn door open ☀");
      G.particles.burst(G.keeper.px, G.keeper.py, 26, "#ffcf4d", 2, 1.2, 3.4);
    } else {
      G.floor.key.got = false;
      tollTheBell(G.floor.maze, G.keeper); // half the bell walls stand open, dashed brass
      G.timeLeft = 96;
      G.bellT = 2.4;
      G.bellWarn = 2.4;
      updateObjective();
      G.floorBannerT = 0;
      say("🔒 Dawn door locked — brass key 🗝 still hidden in the hedges");
    }
    refreshVisibility();
    exploreAround(keeperCell.x, keeperCell.y, 12);
  } else if (which === 3) {
    loadFloor(1, true);
    G.floorIndex = 1;
    G.score = 2860; G.steps = 168; G.elapsed = 154;
    G.inkThisFloor = 10; G.inkTotal = 21; G.relicsTotal = 2; G.floorsCleared = 2;
    G.upgradeChoices = [UPGRADE_POOL[0], UPGRADE_POOL[1], UPGRADE_POOL[3]];
    G.nextFloorName = FLOORS[2].name;
    G.hoverCard = 1;
    exploreAround(Math.floor(G.floor.maze.w / 2), Math.floor(G.floor.maze.h / 2), 16);
    refreshVisibility();
    G.mode = "upgrade";
    G.messageT = 0; G.floorBannerT = 0;
  } else if (which === 4) {
    loadFloor(4, true);
    G.floor.key.got = true;
    const { door, start } = G.floor;
    const route = bfsPath(G.floor.maze, door.x, door.y, start.x, start.y) || [];
    placeKeeper(route[Math.min(3, route.length - 1)] || door);
    exploreAround(G.keeper.x, G.keeper.y, 11);
    G.score = 8740; G.steps = 642; G.elapsed = 512;
    G.inkThisFloor = 11;
    G.inkTotal = 51; G.relicsTotal = 6; G.floorsCleared = 5;
    G.best = 8740;
    refreshVisibility();
    exploreAround(G.keeper.x, G.keeper.y, 11);
    G.mode = "won";
    G.messageT = 0; G.floorBannerT = 0;
    G.particles.burst(door.x + 0.5, door.y + 0.5, 60, "#ffd166", 3, 1.6, 4);
  }
}

// ---- boot ------------------------------------------------------------------
try { G.best = Number(localStorage.getItem("lumen-atlas-best")) || 0; } catch { G.best = 0; }
const seedParam = params.get("seed");
G.seed = seedParam ? hashSeed(seedParam) : 20261212;
loadFloor(0, false);
G.mode = "title";
exploreAround(G.keeper.x, G.keeper.y, 6);
refreshVisibility();
const shot = Number(params.get("shot"));
if (shot >= 1 && shot <= 4) stageShot(shot);
requestAnimationFrame(frame);

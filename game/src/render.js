// Emberwild's painting: one canvas, flat hand-drawn shapes with dark outlines,
// a day/night light layer, and a HUD in the same art as the world. Every
// frame is drawn from the simulation state, so screenshots are the game.
import { PALETTE, PLAYER, WOLF, ITEMS, RECIPES, HOTBAR, DAY } from './config.js';
import { daylight, isNight, clockText, dayName, nearestNode, nodeVerb, SCREEN_TITLE, SCREEN_WIN, SCREEN_OVER } from './game.js';

const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';
const lightCanvas = document.createElement('canvas');
const lightCtx = lightCanvas.getContext('2d');

let buttons = []; // {x, y, w, h, action, arg} in screen pixels, rebuilt each frame
let hover = { x: -1, y: -1 };

export function setHover(x, y) { hover = { x, y }; }

/** Which button (if any) sits under a screen-space click. */
export function hitButton(x, y) {
  for (const b of buttons) {
    if (x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h) return b;
  }
  return null;
}

/** This frame's clickable buttons (playtest hook). */
export function getButtons() {
  return buttons;
}

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function text(ctx, str, x, y, size, color, weight = 700, align = 'left') {
  ctx.font = `${weight} ${size}px ${FONT}`;
  ctx.textAlign = align;
  ctx.textBaseline = 'alphabetic';
  ctx.lineWidth = Math.max(3, size / 5);
  ctx.strokeStyle = 'rgba(20, 20, 12, 0.85)';
  ctx.strokeText(str, x, y);
  ctx.fillStyle = color;
  ctx.fillText(str, x, y);
}

function bar(ctx, x, y, w, h, frac, fill, label) {
  rr(ctx, x, y, w, h, h / 2);
  ctx.fillStyle = 'rgba(10, 14, 10, 0.75)';
  ctx.fill();
  if (frac > 0) {
    rr(ctx, x + 2, y + 2, Math.max(0, (w - 4) * frac), h - 4, (h - 4) / 2);
    ctx.fillStyle = fill;
    ctx.fill();
  }
  ctx.lineWidth = 2;
  ctx.strokeStyle = 'rgba(255, 248, 231, 0.9)';
  rr(ctx, x, y, w, h, h / 2);
  ctx.stroke();
  text(ctx, label, x + w / 2, y + h / 2 + 5, 13, PALETTE.text, 800, 'center');
}

// ---------- world painting ----------

function drawGround(ctx, state, cam) {
  const { width, height } = state.world;
  const tile = 130;
  const x0 = Math.max(0, Math.floor(cam.x / tile) * tile);
  const y0 = Math.max(0, Math.floor(cam.y / tile) * tile);
  const x1 = Math.min(width, cam.x + cam.w);
  const y1 = Math.min(height, cam.y + cam.h);
  for (let y = y0; y < y1; y += tile) {
    for (let x = x0; x < x1; x += tile) {
      const odd = ((x / tile) + (y / tile)) % 2 === 0;
      ctx.fillStyle = odd ? PALETTE.grassA : PALETTE.grassB;
      ctx.fillRect(x, y, tile, tile);
    }
  }
  // Worn dirt path across the clearing.
  ctx.fillStyle = PALETTE.path;
  for (const p of state.world.path) {
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
    ctx.fill();
  }
  for (const p of state.world.ponds) {
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
    ctx.fillStyle = PALETTE.pondDeep;
    ctx.fill();
    ctx.beginPath();
    ctx.arc(p.x - p.radius * 0.12, p.y - p.radius * 0.12, p.radius * 0.82, 0, Math.PI * 2);
    ctx.fillStyle = PALETTE.pond;
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.radius * 0.55, Math.PI * 1.1, Math.PI * 1.6);
    ctx.stroke();
  }
  for (const g of state.world.grass) {
    if (g.x < cam.x - 20 || g.x > cam.x + cam.w + 20 || g.y < cam.y - 20 || g.y > cam.y + cam.h + 20) continue;
    ctx.strokeStyle = g.tint > 0.5 ? PALETTE.grassC : '#5da744';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(g.x - 6 * g.size, g.y);
    ctx.lineTo(g.x - 8 * g.size, g.y - 12 * g.size);
    ctx.moveTo(g.x, g.y);
    ctx.lineTo(g.x, g.y - 14 * g.size);
    ctx.moveTo(g.x + 6 * g.size, g.y);
    ctx.lineTo(g.x + 8 * g.size, g.y - 11 * g.size);
    ctx.stroke();
  }
  for (const f of state.world.flowers) {
    if (f.x < cam.x - 20 || f.x > cam.x + cam.w + 20 || f.y < cam.y - 20 || f.y > cam.y + cam.h + 20) continue;
    ctx.fillStyle = f.color;
    ctx.beginPath();
    ctx.arc(f.x, f.y - 4, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#3f7a2e';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(f.x, f.y);
    ctx.lineTo(f.x, f.y - 4);
    ctx.stroke();
  }
}

function drawTree(ctx, t, tNow) {
  const sway = Math.sin(tNow * 0.9 + t.sway) * 2;
  const s = t.size;
  ctx.fillStyle = PALETTE.treeTrunk;
  ctx.fillRect(t.x - 5 * s, t.y - 6 * s, 10 * s, 22 * s);
  const layers = [
    [0, -34, 26, PALETTE.treeDark],
    [-16, -18, 20, PALETTE.treeMid],
    [16, -18, 20, PALETTE.treeMid],
    [0, -48, 20, PALETTE.treeLight],
  ];
  for (const [dx, dy, r, color] of layers) {
    ctx.beginPath();
    ctx.arc(t.x + dx * s + sway, t.y + dy * s, r * s, 0, Math.PI * 2);
    ctx.fillStyle = color;
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = 'rgba(20, 50, 20, 0.35)';
    ctx.stroke();
  }
  if (t.hitsLeft < t.maxHits) {
    // Chop marks: the tree is visibly wounded.
    ctx.strokeStyle = '#fff2c8';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(t.x - 8 * s, t.y + 2);
    ctx.lineTo(t.x + 2 * s, t.y + 8);
    ctx.moveTo(t.x + 8 * s, t.y + 2);
    ctx.lineTo(t.x - 2 * s, t.y + 8);
    ctx.stroke();
  }
}

function drawRock(ctx, r) {
  ctx.save();
  ctx.translate(r.x, r.y);
  ctx.rotate(r.rot);
  ctx.beginPath();
  ctx.moveTo(-20 * r.size, 8 * r.size);
  ctx.lineTo(-12 * r.size, -14 * r.size);
  ctx.lineTo(8 * r.size, -18 * r.size);
  ctx.lineTo(20 * r.size, 2 * r.size);
  ctx.lineTo(12 * r.size, 12 * r.size);
  ctx.lineTo(-12 * r.size, 12 * r.size);
  ctx.closePath();
  ctx.fillStyle = PALETTE.rock;
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = PALETTE.rockDark;
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-8 * r.size, -8 * r.size);
  ctx.lineTo(4 * r.size, -12 * r.size);
  ctx.lineTo(12 * r.size, -2 * r.size);
  ctx.strokeStyle = 'rgba(255,255,255,0.45)';
  ctx.stroke();
  ctx.restore();
}

function drawBush(ctx, b) {
  ctx.beginPath();
  ctx.arc(b.x - 12 * b.size, b.y + 2, 13 * b.size, 0, Math.PI * 2);
  ctx.arc(b.x + 12 * b.size, b.y + 2, 13 * b.size, 0, Math.PI * 2);
  ctx.arc(b.x, b.y - 10 * b.size, 15 * b.size, 0, Math.PI * 2);
  ctx.fillStyle = PALETTE.bushLeaf;
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = 'rgba(20, 50, 20, 0.4)';
  ctx.stroke();
  for (let i = 0; i < b.hitsLeft; i += 1) {
    const a = (i / 3) * Math.PI * 2 + 0.6;
    ctx.beginPath();
    ctx.arc(b.x + Math.cos(a) * 13 * b.size, b.y - 4 + Math.sin(a) * 8 * b.size, 4.5, 0, Math.PI * 2);
    ctx.fillStyle = PALETTE.berry;
    ctx.fill();
  }
}

function drawCampfire(ctx, f, tNow) {
  ctx.fillStyle = 'rgba(0,0,0,0.25)';
  ctx.beginPath();
  ctx.ellipse(f.x, f.y + 14, 34, 10, 0, 0, Math.PI * 2);
  ctx.fill();
  for (let i = 0; i < 7; i += 1) {
    const a = (i / 7) * Math.PI * 2;
    ctx.beginPath();
    ctx.arc(f.x + Math.cos(a) * 26, f.y + Math.sin(a) * 10 + 6, 7, 0, Math.PI * 2);
    ctx.fillStyle = PALETTE.rockDark;
    ctx.fill();
  }
  ctx.strokeStyle = '#6b4423';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(f.x - 16, f.y + 8);
  ctx.lineTo(f.x + 16, f.y - 2);
  ctx.moveTo(f.x + 16, f.y + 8);
  ctx.lineTo(f.x - 16, f.y - 2);
  ctx.stroke();
  const flick = Math.sin(tNow * 9 + f.x) * 3 + Math.sin(tNow * 13) * 2;
  for (const [r, color, dy] of [[16, PALETTE.fireEdge, 0], [11, PALETTE.fireMid, -4], [6, PALETTE.fireCore, -8]]) {
    ctx.beginPath();
    ctx.moveTo(f.x - r, f.y - 2);
    ctx.quadraticCurveTo(f.x - r * 0.4, f.y - r * 1.6 + flick, f.x, f.y - r * 2.1 + flick);
    ctx.quadraticCurveTo(f.x + r * 0.4, f.y - r * 1.6 + flick, f.x + r, f.y - 2);
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.fill();
  }
}

function drawShelter(ctx, s) {
  ctx.fillStyle = 'rgba(0,0,0,0.25)';
  ctx.beginPath();
  ctx.ellipse(s.x, s.y + 12, 52, 12, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(s.x - 52, s.y + 10);
  ctx.lineTo(s.x, s.y - 58);
  ctx.lineTo(s.x + 52, s.y + 10);
  ctx.closePath();
  ctx.fillStyle = '#8a6b45';
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = '#5d4429';
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(s.x - 34, s.y + 10);
  ctx.lineTo(s.x, s.y - 34);
  ctx.lineTo(s.x + 34, s.y + 10);
  ctx.closePath();
  ctx.fillStyle = '#a8845c';
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(s.x - 13, s.y + 10);
  ctx.lineTo(s.x, s.y - 16);
  ctx.lineTo(s.x + 13, s.y + 10);
  ctx.closePath();
  ctx.fillStyle = '#2c1f14';
  ctx.fill();
  // A little flag on top: home.
  ctx.strokeStyle = '#5d4429';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(s.x, s.y - 58);
  ctx.lineTo(s.x, s.y - 76);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(s.x, s.y - 76);
  ctx.lineTo(s.x + 18, s.y - 71);
  ctx.lineTo(s.x, s.y - 66);
  ctx.closePath();
  ctx.fillStyle = PALETTE.playerCloak;
  ctx.fill();
}

function drawDrop(ctx, d, tNow) {
  const bob = Math.sin(tNow * 3 + d.bob) * 3;
  ctx.fillStyle = 'rgba(0,0,0,0.25)';
  ctx.beginPath();
  ctx.ellipse(d.x, d.y + 8, 12, 4, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(d.x, d.y + bob - 4, 9, 0, Math.PI * 2);
  ctx.fillStyle = '#e07856';
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = '#8a3b2a';
  ctx.stroke();
  ctx.fillStyle = '#fff';
  ctx.fillRect(d.x - 6, d.y + bob - 7, 5, 4);
}

function drawWolf(ctx, w, tNow) {
  const run = Math.sin(tNow * 10 + w.x) * 3;
  ctx.fillStyle = 'rgba(0,0,0,0.28)';
  ctx.beginPath();
  ctx.ellipse(w.x, w.y + 12, 22, 7, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.save();
  ctx.translate(w.x, w.y);
  ctx.scale(w.facing, 1);
  if (w.hitFlash > 0) ctx.globalAlpha = 0.6;
  // Tail.
  ctx.strokeStyle = PALETTE.wolfDark;
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.moveTo(-18, -2);
  ctx.quadraticCurveTo(-30, -6 + run, -28, 4);
  ctx.stroke();
  // Body.
  ctx.beginPath();
  ctx.ellipse(0, 0, 22, 12, 0, 0, Math.PI * 2);
  ctx.fillStyle = PALETTE.wolf;
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = PALETTE.wolfDark;
  ctx.stroke();
  // Legs.
  ctx.strokeStyle = PALETTE.wolfDark;
  ctx.lineWidth = 4;
  for (const lx of [-12, -4, 6, 14]) {
    ctx.beginPath();
    ctx.moveTo(lx, 8);
    ctx.lineTo(lx + (lx % 2 === 0 ? run : -run) * 0.5, 16);
    ctx.stroke();
  }
  // Head + ears.
  ctx.beginPath();
  ctx.arc(20, -6, 11, 0, Math.PI * 2);
  ctx.fillStyle = PALETTE.wolf;
  ctx.fill();
  ctx.strokeStyle = PALETTE.wolfDark;
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(14, -14);
  ctx.lineTo(17, -24);
  ctx.lineTo(22, -15);
  ctx.closePath();
  ctx.fillStyle = PALETTE.wolfDark;
  ctx.fill();
  // Snout + eye.
  ctx.beginPath();
  ctx.ellipse(30, -3, 7, 5, 0, 0, Math.PI * 2);
  ctx.fillStyle = PALETTE.wolfDark;
  ctx.fill();
  ctx.beginPath();
  ctx.arc(23, -9, 2.6, 0, Math.PI * 2);
  ctx.fillStyle = PALETTE.wolfEye;
  ctx.fill();
  ctx.restore();
}

function drawPlayer(ctx, state, tNow) {
  const p = state.player;
  const bob = p.moving ? Math.sin(tNow * 11) * 2.5 : Math.sin(tNow * 2) * 1;
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.beginPath();
  ctx.ellipse(p.x, p.y + 16, 18, 6, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.save();
  ctx.translate(p.x, p.y + bob * 0.4);
  // Swing arc while the axe is mid-swing.
  const swingAge = state.time - p.swingAt;
  if (swingAge < 0.28) {
    const a0 = -1.2 + (swingAge / 0.28) * 2.4;
    ctx.strokeStyle = 'rgba(255,255,255,0.75)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(0, 0, 44, a0 - 0.5, a0 + 0.5);
    ctx.stroke();
  }
  // Cloak body.
  ctx.beginPath();
  ctx.moveTo(0, -26);
  ctx.quadraticCurveTo(15, -14, 13, 12);
  ctx.lineTo(-13, 12);
  ctx.quadraticCurveTo(-15, -14, 0, -26);
  ctx.closePath();
  ctx.fillStyle = PALETTE.playerCloak;
  ctx.fill();
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = '#7e2a22';
  ctx.stroke();
  // Belt + satchel.
  ctx.fillStyle = '#5b3a24';
  ctx.fillRect(-13, 2, 26, 5);
  ctx.fillStyle = '#c98f4e';
  ctx.fillRect(p.facing > 0 ? 6 : -13, 4, 7, 9);
  // Head.
  ctx.beginPath();
  ctx.arc(0, -30, 11, 0, Math.PI * 2);
  ctx.fillStyle = PALETTE.playerSkin;
  ctx.fill();
  ctx.strokeStyle = '#7e2a22';
  ctx.lineWidth = 2;
  ctx.stroke();
  // Hair / hood.
  ctx.beginPath();
  ctx.arc(0, -32, 11, Math.PI * 1.05, Math.PI * 1.95);
  ctx.fillStyle = PALETTE.playerHair;
  ctx.fill();
  // Eyes look where the player faces.
  ctx.fillStyle = '#241a12';
  ctx.beginPath();
  ctx.arc(p.facing * 3 - 3.5, -30, 1.8, 0, Math.PI * 2);
  ctx.arc(p.facing * 3 + 3.5, -30, 1.8, 0, Math.PI * 2);
  ctx.fill();
  // Axe in hand when owned and selected.
  if (state.inv.axe > 0) {
    ctx.save();
    ctx.translate(p.facing * 14, 2);
    ctx.rotate(p.facing * (swingAge < 0.28 ? -1.6 + (swingAge / 0.28) * 1.6 : -0.5));
    ctx.strokeStyle = '#6b4423';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(0, -22);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(2, -22, 8, -Math.PI * 0.6, Math.PI * 0.5);
    ctx.fillStyle = '#c8ccd2';
    ctx.fill();
    ctx.restore();
  }
  ctx.restore();
  // Hurt flash ring.
  if (state.time - p.hurtAt < 0.3) {
    ctx.beginPath();
    ctx.arc(p.x, p.y, 30, 0, Math.PI * 2);
    ctx.strokeStyle = `rgba(255,60,40,${0.8 - (state.time - p.hurtAt) * 2})`;
    ctx.lineWidth = 4;
    ctx.stroke();
  }
}

// ---------- light & darkness ----------

function drawDarkness(ctx, state, cam, W, H, tNow) {
  const light = daylight(state);
  const alpha = (1 - light) * 0.66;
  if (alpha <= 0.01) {
    if (light < 1) {
      // Dusk warmth, no darkness yet.
      ctx.fillStyle = PALETTE.dusk;
      ctx.fillRect(0, 0, W, H);
    }
    return;
  }
  if (lightCanvas.width !== W || lightCanvas.height !== H) {
    lightCanvas.width = W;
    lightCanvas.height = H;
  }
  lightCtx.clearRect(0, 0, W, H);
  lightCtx.fillStyle = `rgba(8, 14, 44, ${alpha})`;
  lightCtx.fillRect(0, 0, W, H);
  lightCtx.globalCompositeOperation = 'destination-out';
  const hole = (wx, wy, r) => {
    const sx = wx - cam.x;
    const sy = wy - cam.y;
    const g = lightCtx.createRadialGradient(sx, sy, r * 0.15, sx, sy, r);
    g.addColorStop(0, 'rgba(0,0,0,0.95)');
    g.addColorStop(0.7, 'rgba(0,0,0,0.55)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    lightCtx.fillStyle = g;
    lightCtx.beginPath();
    lightCtx.arc(sx, sy, r, 0, Math.PI * 2);
    lightCtx.fill();
  };
  const flick = 1 + Math.sin(tNow * 7) * 0.04;
  hole(state.player.x, state.player.y, 200);
  for (const f of state.campfires) hole(f.x, f.y - 6, 270 * flick);
  for (const s of state.shelters) hole(s.x, s.y - 10, 130);
  lightCtx.globalCompositeOperation = 'source-over';
  ctx.drawImage(lightCanvas, 0, 0);
}

// ---------- HUD & panels ----------

function drawHud(ctx, state, W, H) {
  const p = state.player;
  buttons = [];
  // Top-left: health + hunger.
  rr(ctx, 14, 12, 268, 66, 12);
  ctx.fillStyle = PALETTE.hudPanel;
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = PALETTE.hudBorder;
  ctx.stroke();
  text(ctx, '❤', 26, 40, 18, '#ff6b6b');
  bar(ctx, 48, 20, 210, 18, p.health / PLAYER.maxHealth, '#e0492f', `${Math.ceil(p.health)} / 100`);
  text(ctx, '🍖', 26, 66, 18, '#ffb02e');
  bar(ctx, 48, 46, 210, 18, p.hunger / PLAYER.maxHunger, '#ff9a3c', `${Math.ceil(p.hunger)} / 100`);

  // Top-center: objective.
  const shelterDone = state.shelters.length > 0;
  const objective = shelterDone
    ? (state.day >= DAY.winDay ? 'Shelter ready — hold on!' : `Shelter built ✓ — survive to dawn of Day ${DAY.winDay}`)
    : `Build a shelter before dawn of Day ${DAY.winDay} — wood ${state.inv.wood}/12 · stone ${state.inv.stone}/8`;
  ctx.font = `700 15px ${FONT}`;
  const ow = ctx.measureText(objective).width + 28;
  rr(ctx, (W - ow) / 2, 12, ow, 30, 15);
  ctx.fillStyle = PALETTE.hudPanel;
  ctx.fill();
  ctx.strokeStyle = PALETTE.hudBorder;
  ctx.lineWidth = 2;
  ctx.stroke();
  text(ctx, objective, W / 2, 32, 15, shelterDone ? '#9be37a' : PALETTE.text, 700, 'center');

  // Top-right: day + clock.
  rr(ctx, W - 178, 12, 164, 66, 12);
  ctx.fillStyle = PALETTE.hudPanel;
  ctx.fill();
  ctx.strokeStyle = PALETTE.hudBorder;
  ctx.lineWidth = 2;
  ctx.stroke();
  text(ctx, dayName(state), W - 96, 38, 18, PALETTE.text, 800, 'center');
  text(ctx, clockText(state), W - 96, 62, 15, PALETTE.textDim, 700, 'center');
  const sunMoon = isNight(state) ? '🌙' : '☀️';
  text(ctx, sunMoon, W - 168, 52, 26, '#fff', 400, 'left');

  // Bottom-center: hotbar.
  const slot = 58;
  const gap = 8;
  const bw = 5 * slot + 4 * gap;
  const bx = (W - bw) / 2;
  const by = H - slot - 14;
  HOTBAR.forEach((item, i) => {
    const x = bx + i * (slot + gap);
    const selected = state.player.selected === i;
    rr(ctx, x, by, slot, slot, 10);
    ctx.fillStyle = selected ? 'rgba(255, 220, 130, 0.9)' : PALETTE.hudPanel;
    ctx.fill();
    ctx.lineWidth = selected ? 3 : 2;
    ctx.strokeStyle = selected ? '#ffd23e' : PALETTE.hudBorder;
    ctx.stroke();
    const count = state.inv[item];
    const icon = { axe: '🪓', berries: '🫐', meat: '🍖', campfire: '🔥', shelter: '⛺' }[item];
    text(ctx, icon, x + slot / 2, by + 32, 24, '#fff', 400, 'center');
    if (count > 0) text(ctx, String(count), x + slot - 8, by + slot - 8, 14, PALETTE.text, 800, 'right');
    else text(ctx, '–', x + slot - 8, by + slot - 8, 14, '#8a8268', 800, 'right');
    text(ctx, String(i + 1), x + 8, by + 15, 11, PALETTE.textDim, 700, 'left');
  });
  // Hotbar hints.
  const hints = '1 Axe · 2 Eat berries (Q) · 3 Eat meat (F) · 4 Place campfire · 5 Place shelter';
  text(ctx, hints, W / 2, by - 8, 13, PALETTE.textDim, 600, 'center');

  // Bottom-left: recent messages.
  let my = H - 100;
  for (let i = state.messages.length - 1; i >= 0; i -= 1) {
    const m = state.messages[i];
    const age = state.time - m.at;
    if (age > 6) continue;
    ctx.globalAlpha = Math.min(1, (6 - age) / 1.5);
    text(ctx, m.text, 16, my, 14, m.kind === 'bad' ? '#ffb0a0' : m.kind === 'good' ? '#b8f09a' : PALETTE.text, 600);
    ctx.globalAlpha = 1;
    my -= 20;
  }

  // Interact prompt + gather progress.
  const node = nearestNode(state);
  if (node && !state.inventoryOpen && !state.craftOpen) {
    const label = `${nodeVerb(node)}  [E]`;
    ctx.font = `700 15px ${FONT}`;
    const w = ctx.measureText(label).width + 24;
    rr(ctx, (W - w) / 2, H - 128, w, 30, 15);
    ctx.fillStyle = PALETTE.hudPanel;
    ctx.fill();
    ctx.strokeStyle = PALETTE.hudBorder;
    ctx.lineWidth = 2;
    ctx.stroke();
    text(ctx, label, W / 2, H - 108, 15, PALETTE.text, 700, 'center');
  }
  if (state.player.gatherTarget) {
    const g = state.player.gatherTarget;
    const frac = state.player.gatherProgress;
    bar(ctx, W / 2 - 60, H - 168, 120, 12, frac, '#ffd23e', '');
  }

  // Help hint, top-right under the clock.
  text(ctx, 'B bag · C craft · H help', W - 16, 96, 12, PALETTE.textDim, 600, 'right');

  if (state.inventoryOpen) drawInventory(ctx, state, W, H);
  if (state.craftOpen) drawCrafting(ctx, state, W, H);
  if (state.helpOpen) drawHelp(ctx, W, H);
}

function drawInventory(ctx, state, W, H) {
  const w = 420;
  const h = 300;
  const x = (W - w) / 2;
  const y = (H - h) / 2;
  rr(ctx, x, y, w, h, 14);
  ctx.fillStyle = 'rgba(24, 30, 24, 0.94)';
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = PALETTE.hudBorder;
  ctx.stroke();
  text(ctx, '🎒 Backpack  [B to close]', x + 22, y + 36, 19, PALETTE.text, 800);
  const entries = Object.keys(ITEMS);
  const cell = 86;
  entries.forEach((key, i) => {
    const cx = x + 22 + (i % 4) * (cell + 8);
    const cy = y + 56 + Math.floor(i / 4) * (cell + 8);
    rr(ctx, cx, cy, cell, cell, 10);
    ctx.fillStyle = 'rgba(255,248,231,0.08)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(245,233,200,0.5)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    const icon = { wood: '🪵', stone: '🪨', berries: '🫐', meat: '🍖', axe: '🪓', campfire: '🔥', shelter: '⛺' }[key];
    text(ctx, icon, cx + cell / 2, cy + 38, 28, '#fff', 400, 'center');
    text(ctx, ITEMS[key].name, cx + cell / 2, cy + 60, 12, PALETTE.text, 700, 'center');
    text(ctx, `× ${state.inv[key]}`, cx + cell / 2, cy + 78, 13, '#ffd23e', 800, 'center');
  });
  text(ctx, 'Wood & stone build things. Berries & meat keep you fed.', x + 22, y + h - 22, 13, PALETTE.textDim, 600);
  text(ctx, `Gathered: ${state.stats.wood} wood · ${state.stats.stone} stone · ${state.stats.berries} berries · ${state.stats.kills} wolves beaten`, x + 22, y + h - 44, 13, PALETTE.textDim, 600);
}

function drawCrafting(ctx, state, W, H) {
  const w = 480;
  const h = 320;
  const x = (W - w) / 2;
  const y = (H - h) / 2;
  rr(ctx, x, y, w, h, 14);
  ctx.fillStyle = 'rgba(24, 30, 24, 0.94)';
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = PALETTE.hudBorder;
  ctx.stroke();
  text(ctx, '🔨 Crafting  [C to close]', x + 22, y + 36, 19, PALETTE.text, 800);
  RECIPES.forEach((r, i) => {
    const ry = y + 56 + i * 82;
    rr(ctx, x + 18, ry, w - 36, 70, 10);
    ctx.fillStyle = 'rgba(255,248,231,0.07)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(245,233,200,0.4)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    const icon = { axe: '🪓', campfire: '🔥', shelter: '⛺' }[r.id];
    text(ctx, icon, x + 44, ry + 42, 26, '#fff', 400, 'left');
    text(ctx, r.name, x + 78, ry + 28, 16, PALETTE.text, 800);
    text(ctx, r.desc, x + 78, ry + 50, 12, PALETTE.textDim, 600);
    const costText = Object.entries(r.cost).map(([k, v]) => `${v} ${ITEMS[k].name.toLowerCase()}`).join(' + ');
    const afford = Object.entries(r.cost).every(([k, v]) => state.inv[k] >= v);
    const owned = r.once && state.inv[r.id] > 0;
    text(ctx, costText, x + 78, ry + 66, 12, afford ? '#9be37a' : '#ff9a8a', 700);
    const btn = { x: x + w - 118, y: ry + 14, w: 92, h: 42, action: 'craft', arg: r.id };
    rr(ctx, btn.x, btn.y, btn.w, btn.h, 9);
    ctx.fillStyle = owned ? '#555' : afford ? '#3f9a3f' : '#6b5a4a';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,248,231,0.7)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    text(ctx, owned ? 'Owned ✓' : 'Craft', btn.x + btn.w / 2, btn.y + 28, 15, '#fff', 800, 'center');
    if (!owned) buttons.push(btn);
  });
  text(ctx, 'Place a campfire with [4], a shelter with [5] — or click the hotbar.', x + 22, y + h - 18, 12, PALETTE.textDim, 600);
}

function drawHelp(ctx, W, H) {
  const w = 460;
  const h = 330;
  const x = (W - w) / 2;
  const y = (H - h) / 2;
  rr(ctx, x, y, w, h, 14);
  ctx.fillStyle = 'rgba(24, 30, 24, 0.95)';
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = PALETTE.hudBorder;
  ctx.stroke();
  text(ctx, 'How to survive', x + 22, y + 36, 19, PALETTE.text, 800);
  const lines = [
    ['Move', 'WASD or arrow keys'],
    ['Gather / attack', 'Click a tree, rock or bush — or press E nearby'],
    ['Attack', 'Click toward a wolf, or press Space'],
    ['Eat', 'Q berries · F meat · or keys 2 / 3'],
    ['Backpack', 'B or Tab'],
    ['Crafting', 'C — axe, campfire, shelter'],
    ['Place', '4 campfire · 5 shelter (from your kits)'],
    ['Goal', 'Build a shelter and live to dawn of Day 4'],
    ['Night', 'Wolves hunt in packs — stay by your fire'],
  ];
  lines.forEach(([k, v], i) => {
    text(ctx, k, x + 22, y + 66 + i * 28, 14, '#ffd23e', 800);
    text(ctx, v, x + 150, y + 66 + i * 28, 14, PALETTE.text, 600);
  });
  const btn = { x: x + w / 2 - 60, y: y + h - 52, w: 120, h: 36, action: 'close-help', arg: null };
  rr(ctx, btn.x, btn.y, btn.w, btn.h, 9);
  ctx.fillStyle = '#3f9a3f';
  ctx.fill();
  text(ctx, 'Got it', btn.x + btn.w / 2, btn.y + 24, 15, '#fff', 800, 'center');
  buttons.push(btn);
}

// ---------- screens ----------

function drawTitle(ctx, state, W, H, tNow) {
  ctx.fillStyle = 'rgba(10, 18, 12, 0.55)';
  ctx.fillRect(0, 0, W, H);
  const cx = W / 2;
  text(ctx, '🌲 EMBERWILD 🌲', cx, H * 0.24, 64, '#ffd23e', 900, 'center');
  text(ctx, 'A three-day survival game — gather, craft, and outlast the night.', cx, H * 0.24 + 44, 20, PALETTE.text, 600, 'center');
  const panelW = 560;
  const panelH = 250;
  const px = cx - panelW / 2;
  const py = H * 0.24 + 78;
  rr(ctx, px, py, panelW, panelH, 14);
  ctx.fillStyle = 'rgba(20, 28, 22, 0.88)';
  ctx.fill();
  ctx.strokeStyle = PALETTE.hudBorder;
  ctx.lineWidth = 2;
  ctx.stroke();
  const rows = [
    ['🌞 Day', 'Chop wood, mine stone, pick berries'],
    ['🌙 Night', 'Wolves hunt in packs — light a campfire'],
    ['🔨 Craft', 'Axe · campfire · shelter (press C)'],
    ['🏆 Win', 'Shelter standing at dawn of Day 4'],
    ['🎮 Play', 'WASD move · click / E gather · Space attack · B bag'],
  ];
  rows.forEach(([k, v], i) => {
    text(ctx, k, px + 26, py + 40 + i * 40, 17, '#ffd23e', 800);
    text(ctx, v, px + 150, py + 40 + i * 40, 17, PALETTE.text, 600);
  });
  const pulse = 0.75 + Math.sin(tNow * 3) * 0.25;
  ctx.globalAlpha = pulse;
  text(ctx, '▶  Click anywhere to start', cx, py + panelH + 52, 24, '#ffd23e', 800, 'center');
  ctx.globalAlpha = 1;
  const btn = { x: cx - 110, y: py + panelH + 70, w: 220, h: 46, action: 'start', arg: null };
  rr(ctx, btn.x, btn.y, btn.w, btn.h, 12);
  ctx.fillStyle = '#3f9a3f';
  ctx.fill();
  ctx.strokeStyle = PALETTE.hudBorder;
  ctx.lineWidth = 2;
  ctx.stroke();
  text(ctx, 'Start Day 1', cx, btn.y + 31, 19, '#fff', 800, 'center');
  buttons.push(btn);
}

function drawEnd(ctx, state, W, H, won) {
  ctx.fillStyle = won ? 'rgba(20, 40, 16, 0.6)' : 'rgba(40, 10, 10, 0.6)';
  ctx.fillRect(0, 0, W, H);
  const cx = W / 2;
  text(ctx, won ? '🏆 YOU SURVIVED!' : '💀 THE WILD CLAIMS YOU', cx, H * 0.3, 52, won ? '#ffd23e' : '#ff8a7a', 900, 'center');
  text(ctx, won
    ? 'Three nights behind you, a shelter of your own, and a fire still burning.'
    : 'Your health reached zero. The island keeps its secrets — for now.', cx, H * 0.3 + 44, 18, PALETTE.text, 600, 'center');
  const panelW = 480;
  const panelH = 170;
  const px = cx - panelW / 2;
  const py = H * 0.3 + 78;
  rr(ctx, px, py, panelW, panelH, 14);
  ctx.fillStyle = 'rgba(20, 28, 22, 0.9)';
  ctx.fill();
  ctx.strokeStyle = PALETTE.hudBorder;
  ctx.lineWidth = 2;
  ctx.stroke();
  const s = state.stats;
  const rows = [
    `Days survived: ${state.day}  ·  Wolves beaten: ${s.kills}`,
    `Gathered: ${s.wood} wood · ${s.stone} stone · ${s.berries} berries`,
    `Crafted: ${s.crafted} item${s.crafted === 1 ? '' : 's'}  ·  Shelter: ${state.shelters.length > 0 ? 'built ✓' : 'never built'}`,
  ];
  rows.forEach((r, i) => text(ctx, r, cx, py + 42 + i * 38, 17, PALETTE.text, 600, 'center'));
  text(ctx, 'Press R or click to play again', cx, py + panelH + 44, 20, '#ffd23e', 800, 'center');
  const btn = { x: cx - 110, y: py + panelH + 62, w: 220, h: 46, action: 'restart', arg: null };
  rr(ctx, btn.x, btn.y, btn.w, btn.h, 12);
  ctx.fillStyle = '#3f9a3f';
  ctx.fill();
  ctx.strokeStyle = PALETTE.hudBorder;
  ctx.lineWidth = 2;
  ctx.stroke();
  text(ctx, 'Play again', cx, btn.y + 31, 19, '#fff', 800, 'center');
  buttons.push(btn);
}

// ---------- frame ----------

/** Paint one frame. `tNow` is wall-clock seconds, for sway and flicker. */
export function draw(ctx, state, W, H, tNow) {
  buttons = [];
  ctx.clearRect(0, 0, W, H);
  const p = state.player;
  const shakeX = state.shake > 0 ? (Math.random() - 0.5) * state.shake : 0;
  const shakeY = state.shake > 0 ? (Math.random() - 0.5) * state.shake : 0;
  const cam = {
    x: Math.max(0, Math.min(state.world.width - W, p.x - W / 2 + shakeX)),
    y: Math.max(0, Math.min(state.world.height - H, p.y - H / 2 + shakeY)),
    w: W, h: H,
  };
  ctx.save();
  ctx.translate(-cam.x, -cam.y);
  drawGround(ctx, state, cam);
  // Y-sorted draw: things lower on screen overlap things higher up.
  const drawables = [];
  for (const t of state.world.trees) if (t.hitsLeft > 0) drawables.push({ y: t.y, fn: () => drawTree(ctx, t, tNow) });
  for (const r of state.world.rocks) if (r.hitsLeft > 0) drawables.push({ y: r.y, fn: () => drawRock(ctx, r) });
  for (const b of state.world.bushes) drawables.push({ y: b.y, fn: () => drawBush(ctx, b) });
  for (const f of state.campfires) drawables.push({ y: f.y, fn: () => drawCampfire(ctx, f, tNow) });
  for (const s of state.shelters) drawables.push({ y: s.y, fn: () => drawShelter(ctx, s) });
  for (const d of state.drops) drawables.push({ y: d.y, fn: () => drawDrop(ctx, d, tNow) });
  for (const w of state.wolves) drawables.push({ y: w.y, fn: () => drawWolf(ctx, w, tNow) });
  drawables.push({ y: p.y, fn: () => drawPlayer(ctx, state, tNow) });
  drawables.sort((a, b) => a.y - b.y);
  for (const d of drawables) d.fn();
  // Gather target highlight.
  if (state.player.gatherTarget) {
    const g = state.player.gatherTarget;
    ctx.beginPath();
    ctx.arc(g.x, g.y, 34, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(255, 210, 62, 0.8)';
    ctx.lineWidth = 3;
    ctx.setLineDash([8, 6]);
    ctx.stroke();
    ctx.setLineDash([]);
  }
  ctx.restore();

  drawDarkness(ctx, state, cam, W, H, tNow);

  // World border: the island's edge.
  ctx.strokeStyle = 'rgba(40, 60, 30, 0.5)';
  ctx.lineWidth = 4;
  ctx.strokeRect(-cam.x, -cam.y, state.world.width, state.world.height);

  if (state.screen === SCREEN_TITLE) {
    drawTitle(ctx, state, W, H, tNow);
  } else {
    drawHud(ctx, state, W, H);
    if (state.screen === SCREEN_WIN) drawEnd(ctx, state, W, H, true);
    if (state.screen === SCREEN_OVER) drawEnd(ctx, state, W, H, false);
  }

  // Red flash after taking a hit.
  if (state.flash > 0) {
    ctx.fillStyle = `rgba(200, 30, 20, ${state.flash * 0.35})`;
    ctx.fillRect(0, 0, W, H);
  }
  // Night vignette for mood.
  if (isNight(state)) {
    const g = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.42, W / 2, H / 2, Math.max(W, H) * 0.75);
    g.addColorStop(0, 'rgba(0,0,0,0)');
    g.addColorStop(1, 'rgba(0,0,20,0.35)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
  }
}

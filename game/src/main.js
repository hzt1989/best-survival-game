// Emberwild's front door: canvas setup, the frame loop, click routing (world
// vs. panel buttons), and the ?shot= scenes. The simulation lives in game.js;
// this file only moves input into it and paint out of it.
import { newGame, startGame, step, applyInput, SCREEN_TITLE, SCREEN_PLAY, SCREEN_WIN, SCREEN_OVER } from './game.js';
import { draw, hitButton, setHover, getButtons } from './render.js';
import { createInput } from './input.js';
import { stageShot } from './shots.js';

const canvas = document.getElementById('game');
const statusEl = document.getElementById('status');
const ctx = canvas.getContext('2d');
const params = new URLSearchParams(location.search);
const shotName = params.get('shot');
const seedParam = params.get('seed');
const seed = seedParam ? Number(seedParam) || 7 : (Math.random() * 0xffffffff) >>> 0;

let state;
let frozen = false; // screenshot scenes render one staged frame, then hold still
if (shotName) {
  state = stageShot(shotName);
  frozen = true;
} else {
  state = newGame(seed);
}

const input = createInput(canvas);
let dpr = 1;
let W = 0;
let H = 0;

function resize() {
  dpr = Math.min(2, window.devicePixelRatio || 1);
  W = window.innerWidth;
  H = window.innerHeight;
  canvas.width = Math.round(W * dpr);
  canvas.height = Math.round(H * dpr);
  canvas.style.width = `${W}px`;
  canvas.style.height = `${H}px`;
}
window.addEventListener('resize', resize);
resize();

/** Screen pixels -> world pixels, for aiming clicks at trees and wolves. */
function toWorld(sx, sy) {
  const p = state.player;
  const camX = Math.max(0, Math.min(state.world.width - W, p.x - W / 2));
  const camY = Math.max(0, Math.min(state.world.height - H, p.y - H / 2));
  return { x: sx + camX, y: sy + camY };
}

function describeState() {
  const p = state.player;
  return `Emberwild, day ${state.day}, health ${Math.ceil(p.health)}, hunger ${Math.ceil(p.hunger)}, ` +
    `wood ${state.inv.wood}, stone ${state.inv.stone}, berries ${state.inv.berries}, wolves near: ${state.wolves.length}.`;
}

let last = performance.now();
let acc = 0;
const STEP = 1 / 60;
let frames = 0;

function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  const tNow = now / 1000;
  const frameInput = input.poll();

  if (state.screen === SCREEN_TITLE || state.screen === SCREEN_WIN || state.screen === SCREEN_OVER) {
    if (frameInput.clicked) {
      const btn = hitButton(frameInput.clickX, frameInput.clickY);
      if (btn && btn.action === 'start') {
        startGame(state);
      } else if (btn && btn.action === 'restart') {
        state = newGame((Math.random() * 0xffffffff) >>> 0);
      } else if (state.screen === SCREEN_TITLE) {
        startGame(state);
      } else if (frameInput.confirm || state.screen !== SCREEN_TITLE) {
        state = newGame((Math.random() * 0xffffffff) >>> 0);
      }
    } else if (frameInput.confirm && state.screen !== SCREEN_TITLE) {
      state = newGame((Math.random() * 0xffffffff) >>> 0);
    }
    setHover(frameInput.mouseX, frameInput.mouseY);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    draw(ctx, state, W, H, tNow);
    frames += 1;
    if (frames === 3) window.__shotReady = true;
    return;
  }

  // In play: panel buttons eat the click, otherwise it aims at the world.
  if (frameInput.clicked) {
    const btn = hitButton(frameInput.clickX, frameInput.clickY);
    if (btn) {
      if (btn.action === 'craft') input.queueCraft(btn.arg);
      if (btn.action === 'close-help') state.helpOpen = false;
      frameInput.attack = false;
      frameInput.clicked = false;
    } else if (!frozen) {
      const world = toWorld(frameInput.clickX, frameInput.clickY);
      frameInput.aimX = world.x;
      frameInput.aimY = world.y;
    }
  }
  // Hotbar clicks: the slots are drawn by render.js; clicking one selects it.
  if (frameInput.clicked && !frozen) {
    const slot = 58;
    const gap = 8;
    const bw = 5 * slot + 4 * gap;
    const bx = (W - bw) / 2;
    const by = H - slot - 14;
    if (frameInput.clickY >= by && frameInput.clickY <= by + slot && frameInput.clickX >= bx && frameInput.clickX <= bx + bw) {
      const idx = Math.floor((frameInput.clickX - bx) / (slot + gap));
      if (idx >= 0 && idx < 5) {
        frameInput.hotbar = idx;
        frameInput.attack = false;
        if (idx === 1) frameInput.eatBerries = true;
        if (idx === 2) frameInput.eatMeat = true;
        if (idx === 3) frameInput.placeCampfire = true;
        if (idx === 4) frameInput.placeShelter = true;
      }
    }
  }
  setHover(frameInput.mouseX, frameInput.mouseY);

  if (!frozen) {
    applyInput(state, frameInput);
    acc += dt;
    while (acc >= STEP) {
      step(state, STEP, frameInput);
      acc -= STEP;
      if (state.screen !== SCREEN_PLAY) break;
    }
  }
  if (frames % 30 === 0) statusEl.textContent = describeState();
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  draw(ctx, state, W, H, tNow);
  frames += 1;
  if (frames === 3) window.__shotReady = true;
}

requestAnimationFrame(frame);

// Test hook: the playtest drives the real game through this handle.
window.__game = {
  get state() { return state; },
  newGame,
  startGame,
};
window.__buttons = getButtons;

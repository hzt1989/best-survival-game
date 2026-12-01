// The screenshot scenes behind ?shot=day|night|inventory|craft. Each one plays
// the real rules forward from a fresh world with a simple autopilot — walk to
// the nearest needed resource, gather it, craft when affordable, fight a wolf
// that gets close — so the frame is what a real game looks like a minute in,
// and the same seed always gives the same frame.
import { newGame, startGame, step, applyInput, hourOf, isNight, SCREEN_PLAY, spawnWolfAt } from './game.js';
import { PLAYER } from './config.js';

const STEP = 1 / 60;
const SEED = 7;

function dist(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

/** Where the autopilot wants to go next, given what the run still needs. */
function pickTarget(state) {
  const p = state.player;
  const want = [];
  if (state.inv.wood < 12) want.push(state.world.trees);
  if (state.inv.stone < 8) want.push(state.world.rocks);
  if (state.inv.berries < 6) want.push(state.world.bushes);
  for (const list of want) {
    let best = null;
    let bestD = Infinity;
    for (const node of list) {
      if (node.hitsLeft <= 0) continue;
      const d = dist(p.x, p.y, node.x, node.y);
      if (d < bestD) { bestD = d; best = node; }
    }
    if (best) return best;
  }
  return null;
}

/** Steer toward a point: set the movement keys for this frame. */
function moveToward(input, p, tx, ty) {
  const dx = tx - p.x;
  const dy = ty - p.y;
  const len = Math.hypot(dx, dy) || 1;
  input.right = dx / len > 0.35;
  input.left = dx / len < -0.35;
  input.down = dy / len > 0.35;
  input.up = dy / len < -0.35;
}

/** One autopilot step: steer, gather, craft, place, fight. */
function autopilot(state, input, goals) {
  const p = state.player;
  // A wolf in reach gets an axe swing first.
  let threat = null;
  let threatD = 110;
  for (const w of state.wolves) {
    const d = dist(p.x, p.y, w.x, w.y);
    if (d < threatD) { threatD = d; threat = w; }
  }
  if (threat) {
    input.attack = true;
    input.aimX = threat.x;
    input.aimY = threat.y;
    return;
  }
  // Night is for the fire, not for gathering: stand in the light, where the
  // pack will not follow, and wait the dark out.
  if (isNight(state)) {
    const fire = state.campfires[0];
    if (fire) {
      if (dist(p.x, p.y, fire.x, fire.y - 40) > 70) moveToward(input, p, fire.x, fire.y - 40);
      return;
    }
    let near = null;
    let nearD = 420;
    for (const w of state.wolves) {
      const d = dist(p.x, p.y, w.x, w.y);
      if (d < nearD) { nearD = d; near = w; }
    }
    if (near) {
      // Run straight away from the nearest wolf.
      const dx = p.x - near.x;
      const dy = p.y - near.y;
      const len = Math.hypot(dx, dy) || 1;
      moveToward(input, p, p.x + (dx / len) * 100, p.y + (dy / len) * 100);
      return;
    }
  }
  // Craft what the scene needs as soon as it is affordable.
  if (goals.axe && state.inv.axe === 0 && state.inv.wood >= 3 && state.inv.stone >= 2) {
    input.craftId = 'axe';
    return;
  }
  if (goals.campfire && state.campfires.length === 0 && state.inv.campfire === 0 && state.inv.wood >= 5 && state.inv.stone >= 3) {
    input.craftId = 'campfire';
    return;
  }
  if (goals.campfire && state.inv.campfire > 0 && state.campfires.length === 0) {
    input.placeCampfire = true;
    return;
  }
  if (goals.shelter && state.shelters.length === 0 && state.inv.shelter === 0 && state.inv.wood >= 12 && state.inv.stone >= 8) {
    input.craftId = 'shelter';
    return;
  }
  if (goals.shelter && state.inv.shelter > 0 && state.shelters.length === 0) {
    input.placeShelter = true;
    return;
  }
  // Walk to the nearest needed resource and gather it.
  const target = pickTarget(state);
  if (!target) return;
  const d = dist(p.x, p.y, target.x, target.y);
  if (d > 46) {
    moveToward(input, p, target.x, target.y);
  } else {
    input.holdGather = true;
    input.interact = true;
  }
}

/** Run the simulation forward `seconds` with the autopilot in charge. */
export function autoplay(state, seconds, goals) {
  const steps = Math.round(seconds / STEP);
  for (let i = 0; i < steps; i += 1) {
    const input = {
      up: false, down: false, left: false, right: false, holdGather: false,
      interact: false, attack: false, aimX: 0, aimY: 0,
      clicked: false, clickX: 0, clickY: 0,
      toggleInventory: false, toggleCraft: false, toggleHelp: false,
      closePanels: false, hotbar: null, eatBerries: false, eatMeat: false,
      placeCampfire: false, placeShelter: false, craftId: null, confirm: false,
      mouseX: 0, mouseY: 0,
    };
    autopilot(state, input, goals);
    applyInput(state, input);
    step(state, STEP, input);
    if (state.screen !== SCREEN_PLAY) break;
  }
}

/**
 * Set a fresh world to the named scene and return it. Any unknown name is the
 * day scene. The returned state is frozen mid-play for the screenshot.
 */
export function stageShot(name) {
  const state = newGame(SEED);
  startGame(state);
  state.screen = SCREEN_PLAY;
  if (name === 'night') {
    // Gather through the day, light a fire, then let the pack come.
    autoplay(state, 62, { axe: true, campfire: true, shelter: false });
    autoplay(state, 11, { axe: true, campfire: true, shelter: false });
    // Make sure the frame has wolves closing in on the firelight.
    if (state.wolves.length === 0) {
      const p = state.player;
      spawnWolfAt(state, p.x - 260, p.y - 120);
      spawnWolfAt(state, p.x + 280, p.y - 60);
    }
    // Stand just clear of the fire so its flame reads in the frame.
    const fire = state.campfires[0];
    if (fire) {
      state.player.x = fire.x - 84;
      state.player.y = fire.y + 14;
    }
    return state;
  }
  if (name === 'inventory') {
    autoplay(state, 48, { axe: true, campfire: true, shelter: false });
    state.inv.berries = Math.max(state.inv.berries, 4);
    state.inventoryOpen = true;
    return state;
  }
  if (name === 'craft') {
    // Dusk: shelter up, fire lit, one wolf circling the light's edge.
    autoplay(state, 60, { axe: true, campfire: true, shelter: true });
    if (state.campfires.length === 0 && state.inv.campfire > 0) {
      applyInput(state, { up: false, down: false, left: false, right: false, holdGather: false, interact: false, attack: false, aimX: 0, aimY: 0, clicked: false, clickX: 0, clickY: 0, toggleInventory: false, toggleCraft: false, toggleHelp: false, closePanels: false, hotbar: null, eatBerries: false, eatMeat: false, placeCampfire: true, placeShelter: false, craftId: null, confirm: false, mouseX: 0, mouseY: 0 });
    }
    // Compose the frame: shelter and fire side by side, the player between
    // them, a wolf waiting at the edge of the light.
    const shelter = state.shelters[0];
    const fire = state.campfires[0];
    if (shelter && fire) {
      fire.x = shelter.x + 110;
      fire.y = shelter.y + 24;
      state.player.x = shelter.x + 6;
      state.player.y = shelter.y + 64;
    }
    const anchor = fire ?? shelter ?? state.player;
    const wolfNear = state.wolves.some((w) => dist(w.x, w.y, anchor.x, anchor.y) < 380);
    if (!wolfNear) {
      spawnWolfAt(state, anchor.x + 230, anchor.y - 60);
    }
    return state;
  }
  // 'day' (and the default): a bright morning, pockets filling up.
  autoplay(state, 40, { axe: true, campfire: false, shelter: false });
  return state;
}

export { PLAYER };

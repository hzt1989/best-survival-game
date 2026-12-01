// Emberwild's simulation: the player, the wolves, the resources, the clock
// and the win/lose rules. No drawing here — render.js paints whatever this
// file's state describes, so the same step function drives live play and the
// scripted screenshot scenes.
import { DAY, PLAYER, WOLF, NODE, FOOD, RECIPES, ITEMS, WORLD } from './config.js';
import { generateWorld } from './world.js';
import { makeRng, range } from './random.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_WIN = 'win';
export const SCREEN_OVER = 'over';

export const EVENT_NONE = 0;
export const EVENT_WIN = 1;
export const EVENT_OVER = 2;

const STEP = 1 / 60;

/** A fresh run: day 1 morning, empty pockets, no wolves yet. */
export function newGame(seed) {
  const rng = makeRng(seed);
  const world = generateWorld(seed, rng);
  return {
    seed,
    rng,
    world,
    screen: SCREEN_TITLE,
    time: 0, // seconds since the run started (day 1, 08:00)
    day: 1,
    player: {
      x: world.spawn.x, y: world.spawn.y,
      vx: 0, vy: 0, facing: 1, moving: false,
      health: PLAYER.maxHealth, hunger: PLAYER.maxHunger,
      swingAt: -9, hurtAt: -9, gatherAt: -9, gatherTarget: null, gatherProgress: 0,
      selected: 0, // hotbar slot index
    },
    inv: { wood: 0, stone: 0, berries: 0, meat: 0, axe: 0, campfire: 0, shelter: 0 },
    wolves: [],
    campfires: [], // {x, y, lit}
    shelters: [], // {x, y}
    drops: [], // {x, y, kind, amount, bob}
    messages: [], // {text, at, kind}
    stats: { wood: 0, stone: 0, berries: 0, kills: 0, crafted: 0 },
    inventoryOpen: false,
    craftOpen: false,
    helpOpen: false,
    wonAt: 0,
    lostAt: 0,
    shake: 0,
    flash: 0, // red vignette timer after taking a hit
  };
}

/** Hour of day, 0–24, from elapsed seconds. Day 1 starts at 08:00. */
export function hourOf(state) {
  return (DAY.startHour + (state.time / DAY.lengthSeconds) * 24) % 24;
}

export function isNight(state) {
  const h = hourOf(state);
  return h >= 18 || h < 6;
}

/** 0 = deep night, 1 = full noon. Drives the light overlay. */
export function daylight(state) {
  const h = hourOf(state);
  if (h >= 6 && h < 9) return (h - 6) / 3; // dawn
  if (h >= 9 && h < 16) return 1; // day
  if (h >= 16 && h < 18) return 1 - (h - 16) / 2; // dusk
  if (h >= 18 && h < 20) return 1 - (h - 18) / 2; // nightfall
  return 0; // night
}

export function dayName(state) {
  return `Day ${state.day}`;
}

export function clockText(state) {
  const h = hourOf(state);
  const hh = Math.floor(h);
  const mm = Math.floor((h - hh) * 60);
  const ampm = hh >= 12 ? 'PM' : 'AM';
  const h12 = hh % 12 === 0 ? 12 : hh % 12;
  return `${h12}:${String(mm).padStart(2, '0')} ${ampm}`;
}

function say(state, text, kind = 'info') {
  state.messages.push({ text, at: state.time, kind });
  if (state.messages.length > 4) state.messages.shift();
}

function dist(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

/** The resource node nearest the player within reach, if any. */
export function nearestNode(state) {
  const p = state.player;
  let best = null;
  let bestD = PLAYER.reach + 40;
  for (const list of [state.world.trees, state.world.rocks, state.world.bushes]) {
    for (const node of list) {
      if (node.hitsLeft <= 0) continue;
      const d = dist(p.x, p.y, node.x, node.y);
      if (d < bestD) { bestD = d; best = node; }
    }
  }
  return best;
}

export function nodeVerb(node) {
  return node.kind === 'tree' ? 'Chop tree' : node.kind === 'rock' ? 'Mine rock' : 'Pick berries';
}

/** Wolf count the current night may hold. */
function wolfCap(state) {
  if (!isNight(state)) return WOLF.dayStrays;
  const nightIndex = Math.min(state.day - 1, WOLF.packByNight.length - 1);
  return WOLF.packByNight[nightIndex];
}

function spawnWolf(state, nearPlayer) {
  const p = state.player;
  const angle = state.rng() * Math.PI * 2;
  const radius = nearPlayer ? range(state.rng, 380, 520) : range(state.rng, 520, 700);
  const x = Math.max(40, Math.min(WORLD.width - 40, p.x + Math.cos(angle) * radius));
  const y = Math.max(40, Math.min(WORLD.height - 40, p.y + Math.sin(angle) * radius));
  state.wolves.push({
    x, y, vx: 0, vy: 0, facing: 1,
    health: WOLF.maxHealth, biteAt: -9, state: 'stalk', wanderAt: 0, wx: x, wy: y,
    hitFlash: 0,
  });
}

/** Place one wolf at an exact spot (screenshot staging only). */
export function spawnWolfAt(state, x, y) {
  state.wolves.push({
    x, y, vx: 0, vy: 0, facing: x < state.player.x ? 1 : -1,
    health: WOLF.maxHealth, biteAt: -9, state: 'stalk', wanderAt: 0, wx: x, wy: y,
    hitFlash: 0,
  });
}

function hurtPlayer(state, amount, fromX, fromY) {
  const p = state.player;
  if (state.time - p.hurtAt < PLAYER.hurtCooldown) return;
  p.hurtAt = state.time;
  p.health = Math.max(0, p.health - amount);
  state.flash = 0.55;
  state.shake = 7;
  const dx = p.x - fromX;
  const dy = p.y - fromY;
  const d = Math.hypot(dx, dy) || 1;
  p.x += (dx / d) * 26;
  p.y += (dy / d) * 26;
  if (p.health <= 0) {
    state.screen = SCREEN_OVER;
    state.lostAt = state.time;
  }
}

function gatherTick(state, dt) {
  const p = state.player;
  const node = p.gatherTarget;
  if (!node || node.hitsLeft <= 0) { p.gatherTarget = null; p.gatherProgress = 0; return; }
  const chopTime = state.inv.axe > 0 ? PLAYER.chopSecondsAxe : PLAYER.chopSeconds;
  const need = node.kind === 'bush' ? 0.45 : chopTime;
  p.gatherProgress += dt / need;
  if (p.gatherProgress >= 1) {
    p.gatherProgress = 0;
    node.hitsLeft -= 1;
    const item = NODE[node.kind].yield;
    state.inv[item] += NODE[node.kind].perHit;
    state.stats[item] += NODE[node.kind].perHit;
    if (node.kind === 'bush' && node.hitsLeft <= 0) node.regrowAt = state.time + NODE.bush.regrowSeconds;
    if (node.hitsLeft <= 0) {
      say(state, node.kind === 'tree' ? 'Tree felled — +1 wood each chop' : node.kind === 'rock' ? 'Rock broken apart' : 'Bush picked clean — berries regrow', 'good');
      p.gatherTarget = null;
    }
  }
}

function swing(state) {
  const p = state.player;
  if (state.time - p.swingAt < PLAYER.swingCooldown) return;
  p.swingAt = state.time;
  const damage = state.inv.axe > 0 ? PLAYER.hitDamageAxe : PLAYER.hitDamage;
  // Aim at the mouse cursor's world position when the player clicked, else facing.
  const tx = p.aimX ?? p.x + p.facing * 60;
  const ty = p.aimY ?? p.y;
  let hitSomething = false;
  for (const wolf of state.wolves) {
    if (dist(p.x, p.y, wolf.x, wolf.y) < PLAYER.reach + 24 && dist(tx, ty, wolf.x, wolf.y) < 90) {
      wolf.health -= damage;
      wolf.hitFlash = 0.25;
      hitSomething = true;
      if (wolf.health <= 0) {
        state.stats.kills += 1;
        state.drops.push({ x: wolf.x, y: wolf.y, kind: 'meat', amount: 1, bob: 0 });
        say(state, 'Wolf down! It dropped meat.', 'good');
      }
    }
  }
  const node = nearestNode(state);
  if (!hitSomething && node && dist(tx, ty, node.x, node.y) < 80) {
    p.gatherTarget = node;
    p.gatherProgress = 0;
    hitSomething = true;
  }
  if (!hitSomething) {
    // A whiffed swing still clears the gather target.
    p.gatherTarget = null;
    p.gatherProgress = 0;
  }
}

function eat(state, kind) {
  const p = state.player;
  if (state.inv[kind] <= 0) return;
  state.inv[kind] -= 1;
  if (kind === 'berries') {
    p.hunger = Math.min(PLAYER.maxHunger, p.hunger + FOOD.berryHunger);
    say(state, 'Ate berries (+18 hunger)', 'good');
  } else if (kind === 'meat') {
    p.hunger = Math.min(PLAYER.maxHunger, p.hunger + FOOD.meatHunger);
    p.health = Math.min(PLAYER.maxHealth, p.health + FOOD.meatHealth);
    say(state, 'Ate raw meat (+36 hunger, +6 health)', 'good');
  }
}

function canAfford(state, cost) {
  return Object.entries(cost).every(([k, v]) => state.inv[k] >= v);
}

export function craft(state, recipeId) {
  const recipe = RECIPES.find((r) => r.id === recipeId);
  if (!recipe) return false;
  if (recipe.once && state.inv[recipe.id] > 0) return false;
  if (!canAfford(state, recipe.cost)) {
    const missing = Object.entries(recipe.cost)
      .filter(([k, v]) => state.inv[k] < v)
      .map(([k, v]) => `${v - state.inv[k]} more ${ITEMS[k].name.toLowerCase()}`)
      .join(', ');
    say(state, `Need ${missing} for ${recipe.name}.`, 'bad');
    return false;
  }
  for (const [k, v] of Object.entries(recipe.cost)) state.inv[k] -= v;
  state.inv[recipe.id] += 1;
  state.stats.crafted += 1;
  say(state, `Crafted ${recipe.name}!`, 'good');
  return true;
}

function place(state, kind) {
  const p = state.player;
  if (state.inv[kind] <= 0) return false;
  if (kind === 'campfire') {
    state.inv.campfire -= 1;
    state.campfires.push({ x: p.x + p.facing * 44, y: p.y + 26, lit: true });
    say(state, 'Campfire lit — wolves keep their distance.', 'good');
    return true;
  }
  if (kind === 'shelter') {
    state.inv.shelter -= 1;
    state.shelters.push({ x: p.x + p.facing * 60, y: p.y + 30 });
    say(state, 'Shelter built! Survive until dawn of Day 4.', 'good');
    return true;
  }
  return false;
}

/** Apply one player action. `input` is the frame's key/mouse state. */
export function applyInput(state, input) {
  const p = state.player;
  if (input.toggleInventory) state.inventoryOpen = !state.inventoryOpen;
  if (input.toggleCraft) state.craftOpen = !state.craftOpen;
  if (input.toggleHelp) state.helpOpen = !state.helpOpen;
  if (input.closePanels) { state.inventoryOpen = false; state.craftOpen = false; state.helpOpen = false; }
  if (input.hotbar !== null && input.hotbar >= 0 && input.hotbar < 5) p.selected = input.hotbar;
  if (input.eatBerries) eat(state, 'berries');
  if (input.eatMeat) eat(state, 'meat');
  if (input.placeCampfire) place(state, 'campfire');
  if (input.placeShelter) place(state, 'shelter');
  if (input.interact) {
    const node = nearestNode(state);
    // Only (re)start gathering when the target actually changes: holding E
    // re-sends interact every frame, and resetting progress each time would
    // mean no chop ever lands.
    if (node && p.gatherTarget !== node) { p.gatherTarget = node; p.gatherProgress = 0; }
  }
  if (input.attack) {
    p.aimX = input.aimX;
    p.aimY = input.aimY;
    swing(state);
  }
  if (input.craftId) craft(state, input.craftId);
}

/** One fixed simulation step. Returns an event flag (win / over / none). */
export function step(state, dt, input) {
  const p = state.player;
  if (state.screen !== SCREEN_PLAY) return EVENT_NONE;
  const prevHour = hourOf(state);
  state.time += dt;

  // --- clock: a new day begins at dawn (06:00), not at midnight ---
  const newHour = hourOf(state);
  if (prevHour < 6 && newHour >= 6) {
    state.day += 1;
    if (state.day === DAY.winDay && state.shelters.length > 0) {
      state.screen = SCREEN_WIN;
      state.wonAt = state.time;
      return EVENT_WIN;
    }
    say(state, state.day < DAY.winDay ? `Dawn of Day ${state.day} — ${DAY.winDay - state.day} more night${DAY.winDay - state.day > 1 ? 's' : ''} to survive.` : `Dawn of Day ${state.day} — build your shelter!`, state.day >= DAY.winDay ? 'bad' : 'good');
  }

  // --- movement ---
  const mx = (input.right ? 1 : 0) - (input.left ? 1 : 0);
  const my = (input.down ? 1 : 0) - (input.up ? 1 : 0);
  const len = Math.hypot(mx, my) || 1;
  const moving = mx !== 0 || my !== 0;
  p.moving = moving;
  if (moving) {
    p.vx = (mx / len) * PLAYER.speed;
    p.vy = (my / len) * PLAYER.speed;
    if (mx !== 0) p.facing = mx > 0 ? 1 : -1;
    p.x = Math.max(24, Math.min(WORLD.width - 24, p.x + p.vx * dt));
    p.y = Math.max(24, Math.min(WORLD.height - 24, p.y + p.vy * dt));
    p.gatherTarget = null;
    p.gatherProgress = 0;
  }

  // --- hunger & health ---
  p.hunger = Math.max(0, p.hunger - PLAYER.hungerDrain * dt);
  if (p.hunger <= 0) {
    p.health = Math.max(0, p.health - PLAYER.starveDamage * dt);
    if (p.health <= 0) {
      state.screen = SCREEN_OVER;
      state.lostAt = state.time;
      return EVENT_OVER;
    }
  }
  const nearFire = state.campfires.some((f) => dist(p.x, p.y, f.x, f.y) < 170);
  if (nearFire && isNight(state) && p.health < PLAYER.maxHealth && p.hunger > 0) {
    p.health = Math.min(PLAYER.maxHealth, p.health + PLAYER.campfireHeal * dt);
  }

  // --- gathering ---
  if (p.gatherTarget && !moving) gatherTick(state, dt);
  else if (!moving && input.holdGather) {
    const node = nearestNode(state);
    if (node) { p.gatherTarget = node; gatherTick(state, dt); }
  }

  // --- berry regrowth ---
  for (const bush of state.world.bushes) {
    if (bush.hitsLeft <= 0 && bush.regrowAt > 0 && state.time >= bush.regrowAt) {
      bush.hitsLeft = bush.maxHits;
      bush.regrowAt = 0;
    }
  }

  // --- wolves ---
  const cap = wolfCap(state);
  if (state.wolves.length < cap && state.rng() < dt * (isNight(state) ? 0.5 : 0.06)) {
    spawnWolf(state, isNight(state));
  }
  for (let i = state.wolves.length - 1; i >= 0; i -= 1) {
    const w = state.wolves[i];
    if (w.health <= 0) { state.wolves.splice(i, 1); continue; }
    if (w.hitFlash > 0) w.hitFlash -= dt;
    const dPlayer = dist(w.x, w.y, p.x, p.y);
    const aggro = isNight(state) ? WOLF.aggroNight : WOLF.aggroDay;
    const nearestFire = state.campfires.reduce((best, f) => {
      const d = dist(w.x, w.y, f.x, f.y);
      return d < best ? d : best;
    }, Infinity);
    const speed = isNight(state) ? WOLF.speedNight : WOLF.speedDay;
    let tx = w.x;
    let ty = w.y;
    if (dPlayer < aggro) {
      // Hunt, unless a campfire stands between wolf and prey.
      if (nearestFire > WOLF.fireRepelRadius) { tx = p.x; ty = p.y; }
      else {
        // Circle the firelight at its edge, waiting.
        const fx = state.campfires[0].x;
        const fy = state.campfires[0].y;
        const a = Math.atan2(w.y - fy, w.x - fx) + dt * 0.5;
        tx = fx + Math.cos(a) * (WOLF.fireRepelRadius + 10);
        ty = fy + Math.sin(a) * (WOLF.fireRepelRadius + 10);
      }
      if (dPlayer < 34 && state.time - w.biteAt > WOLF.biteCooldown) {
        w.biteAt = state.time;
        hurtPlayer(state, WOLF.biteDamage, w.x, w.y);
        if (state.screen === SCREEN_OVER) return EVENT_OVER;
      }
    } else {
      // Wander.
      if (state.time > w.wanderAt) {
        w.wanderAt = state.time + range(state.rng, 2, 5);
        w.wx = w.x + range(state.rng, -160, 160);
        w.wy = w.y + range(state.rng, -160, 160);
      }
      tx = w.wx; ty = w.wy;
    }
    const dx = tx - w.x;
    const dy = ty - w.y;
    const d = Math.hypot(dx, dy);
    if (d > 6) {
      w.x += (dx / d) * speed * dt;
      w.y += (dy / d) * speed * dt;
      w.facing = dx > 0 ? 1 : -1;
    }
    w.x = Math.max(24, Math.min(WORLD.width - 24, w.x));
    w.y = Math.max(24, Math.min(WORLD.height - 24, w.y));
  }

  // --- drops: drift toward the player when close, picked up on touch ---
  for (let i = state.drops.length - 1; i >= 0; i -= 1) {
    const drop = state.drops[i];
    drop.bob += dt;
    const d = dist(p.x, p.y, drop.x, drop.y);
    if (d < 120) {
      drop.x += ((p.x - drop.x) / d) * 130 * dt;
      drop.y += ((p.y - drop.y) / d) * 130 * dt;
    }
    if (d < 30) {
      state.inv[drop.kind] += drop.amount;
      state.stats[drop.kind] += drop.amount;
      say(state, `Picked up ${drop.amount} ${ITEMS[drop.kind].name.toLowerCase()}.`, 'good');
      state.drops.splice(i, 1);
    }
  }

  // --- win the moment the shelter stands on day 4 or later ---
  if (state.day >= DAY.winDay && state.shelters.length > 0) {
    state.screen = SCREEN_WIN;
    state.wonAt = state.time;
    return EVENT_WIN;
  }

  if (state.shake > 0) state.shake = Math.max(0, state.shake - dt * 22);
  if (state.flash > 0) state.flash = Math.max(0, state.flash - dt);
  return EVENT_NONE;
}

/** Start a run from the title screen. */
export function startGame(state) {
  state.screen = SCREEN_PLAY;
  say(state, 'Day 1 — gather wood and stone before dark. Wolves hunt at night!', 'info');
}

// Full playthrough of the real rules, in Node: autopilot plays from Day 1
// morning until the win screen (shelter built, dawn of Day 4), then a second
// run starves to prove the lose screen. No DOM, no shortcuts — the same
// step()/applyInput() the browser runs.
import { newGame, startGame, step, applyInput, SCREEN_WIN, SCREEN_OVER, SCREEN_PLAY } from './game/src/game.js';
import { autoplay } from './game/src/shots.js';

let failures = 0;
function check(name, ok, extra = '') {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${extra ? ' — ' + extra : ''}`);
  if (!ok) failures += 1;
}

// --- Win path: gather, craft axe + campfire + shelter, survive 3 nights ---
const win = newGame(7);
startGame(win);
let seconds = 0;
while (win.screen === SCREEN_PLAY && seconds < 900) {
  autoplay(win, 5, { axe: true, campfire: true, shelter: true });
  seconds += 5;
  // Eat when hungry so starvation never ends the run early.
  if (win.player.hunger < 40 && win.inv.berries > 0) {
    applyInput(win, { up: false, down: false, left: false, right: false, holdGather: false, interact: false, attack: false, aimX: 0, aimY: 0, clicked: false, clickX: 0, clickY: 0, toggleInventory: false, toggleCraft: false, toggleHelp: false, closePanels: false, hotbar: null, eatBerries: true, eatMeat: false, placeCampfire: false, placeShelter: false, craftId: null, confirm: false, mouseX: 0, mouseY: 0 });
  }
  if (win.player.hunger < 40 && win.inv.meat > 0) {
    applyInput(win, { up: false, down: false, left: false, right: false, holdGather: false, interact: false, attack: false, aimX: 0, aimY: 0, clicked: false, clickX: 0, clickY: 0, toggleInventory: false, toggleCraft: false, toggleHelp: false, closePanels: false, hotbar: null, eatBerries: false, eatMeat: true, placeCampfire: false, placeShelter: false, craftId: null, confirm: false, mouseX: 0, mouseY: 0 });
  }
}
check('win path reaches the win screen', win.screen === SCREEN_WIN, `screen=${win.screen} day=${win.day} time=${win.time.toFixed(0)}s sim=${seconds}s`);
check('shelter was built', win.shelters.length > 0);
check('axe was crafted', win.inv.axe > 0, `axe=${win.inv.axe}`);
check('campfire was built', win.campfires.length > 0);
check('gathering produced resources', win.stats.wood >= 12 && win.stats.stone >= 8, `wood=${win.stats.wood} stone=${win.stats.stone} berries=${win.stats.berries}`);
check('win arrived on day 4', win.day >= 4, `day=${win.day}`);

// --- Lose path: starve with no food ---
const lose = newGame(11);
startGame(lose);
lose.player.hunger = 0;
lose.player.health = 6;
let t = 0;
while (lose.screen === SCREEN_PLAY && t < 30) {
  const idle = { up: false, down: false, left: false, right: false, holdGather: false, interact: false, attack: false, aimX: 0, aimY: 0, clicked: false, clickX: 0, clickY: 0, toggleInventory: false, toggleCraft: false, toggleHelp: false, closePanels: false, hotbar: null, eatBerries: false, eatMeat: false, placeCampfire: false, placeShelter: false, craftId: null, confirm: false, mouseX: 0, mouseY: 0 };
  step(lose, 1 / 60, idle);
  t += 1 / 60;
}
check('starving reaches the game-over screen', lose.screen === SCREEN_OVER, `screen=${lose.screen} after ${t.toFixed(1)}s`);

// --- Night danger: wolves spawn and bite at night ---
const night = newGame(7);
startGame(night);
night.time = 62; // 17:55, just before nightfall
let bites = 0;
let wolvesSeen = 0;
for (let i = 0; i < 60 * 25; i += 1) {
  const idle = { up: false, down: false, left: false, right: false, holdGather: false, interact: false, attack: false, aimX: 0, aimY: 0, clicked: false, clickX: 0, clickY: 0, toggleInventory: false, toggleCraft: false, toggleHelp: false, closePanels: false, hotbar: null, eatBerries: false, eatMeat: false, placeCampfire: false, placeShelter: false, craftId: null, confirm: false, mouseX: 0, mouseY: 0 };
  const before = night.player.health;
  step(night, 1 / 60, idle);
  if (night.player.health < before) bites += 1;
  wolvesSeen = Math.max(wolvesSeen, night.wolves.length);
  if (night.screen !== SCREEN_PLAY) break;
}
check('wolves spawn at night', wolvesSeen >= 2, `max wolves at once=${wolvesSeen}`);
check('wolves bite (player takes damage)', bites > 0, `bites=${bites}`);

console.log(failures === 0 ? 'ALL PLAYTHROUGH CHECKS PASSED' : `${failures} CHECK(S) FAILED`);
process.exit(failures === 0 ? 0 : 1);

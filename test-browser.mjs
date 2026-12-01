// Browser playtest + screenshots for Emberwild. Drives the real game in
// headless Chromium through real keyboard/mouse events, watches for console
// errors, failed requests and any request leaving localhost, then renders
// the four ?shot= scenes to screenshots/.
import { chromium } from 'playwright-core';
import { readFileSync, statSync, existsSync } from 'node:fs';

const BASE = 'http://127.0.0.1:8080';
const OUT = '/home/hatch/workspace/makefun/survival-game-entry/screenshots';
const SHOTS = JSON.parse(readFileSync('/home/hatch/workspace/makefun/survival-game-entry/shots.json', 'utf8'));

const failures = [];
function check(name, ok, extra = '') {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${extra ? ' — ' + extra : ''}`);
  if (!ok) failures.push(name);
}

const browser = await chromium.launch({
  executablePath: '/opt/hatch/bin/hatch-chromium-sandbox',
  args: ['--no-sandbox', '--disable-gpu', '--disable-dev-shm-usage'],
});
const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
const page = await ctx.newPage();
const errors = [];
const external = [];
const failed = [];
page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
page.on('requestfailed', (r) => failed.push(r.url() + ' :: ' + (r.failure()?.errorText ?? '')));
page.on('request', (r) => {
  const u = r.url();
  if (!u.startsWith('http://127.0.0.1:8080') && !u.startsWith('data:')) external.push(u);
});

const stateOf = () => page.evaluate(() => {
  const s = window.__game.state;
  return {
    screen: s.screen, x: s.player.x, y: s.player.y,
    health: s.player.health, hunger: s.player.hunger,
    inv: { ...s.inv }, wolves: s.wolves.length,
    inventoryOpen: s.inventoryOpen, craftOpen: s.craftOpen,
    day: s.day, time: s.time,
  };
});

await page.goto(BASE + '/', { waitUntil: 'networkidle' });
await page.waitForFunction(() => window.__shotReady === true, { timeout: 15000 });
let s = await stateOf();
check('title screen shows', s.screen === 'title', `screen=${s.screen}`);

// Click to start.
await page.mouse.click(640, 600);
await page.waitForTimeout(300);
s = await stateOf();
check('click starts the game', s.screen === 'play', `screen=${s.screen}`);

// Walk toward the nearest tree with real keys, steering from live state.
async function steerTo(kind, timeoutMs = 20000) {
  const start = Date.now();
  const held = new Set();
  const setKeys = (want) => {
    for (const k of ['KeyW', 'KeyA', 'KeyS', 'KeyD']) {
      if (want.has(k) && !held.has(k)) { page.keyboard.down(k); held.add(k); }
      if (!want.has(k) && held.has(k)) { page.keyboard.up(k); held.delete(k); }
    }
  };
  while (Date.now() - start < timeoutMs) {
    const st = await page.evaluate((kind) => {
      const s = window.__game.state;
      const lists = { tree: s.world.trees, rock: s.world.rocks, bush: s.world.bushes };
      let best = null;
      let bestD = Infinity;
      for (const n of lists[kind]) {
        if (n.hitsLeft <= 0) continue;
        const d = Math.hypot(s.player.x - n.x, s.player.y - n.y);
        if (d < bestD) { bestD = d; best = n; }
      }
      return best ? { dx: best.x - s.player.x, dy: best.y - s.player.y, d: bestD } : null;
    }, kind);
    if (!st) return false;
    if (st.d < 46) { setKeys(new Set()); return true; }
    const want = new Set();
    const len = Math.hypot(st.dx, st.dy) || 1;
    if (st.dx / len > 0.35) want.add('KeyD');
    if (st.dx / len < -0.35) want.add('KeyA');
    if (st.dy / len > 0.35) want.add('KeyS');
    if (st.dy / len < -0.35) want.add('KeyW');
    setKeys(want);
    await page.waitForTimeout(120);
  }
  setKeys(new Set());
  return false;
}

const reached = await steerTo('tree');
check('walks to a tree with WASD', reached);
const before = (await stateOf()).inv.wood;
await page.keyboard.down('KeyE');
await page.waitForTimeout(4500);
await page.keyboard.up('KeyE');
s = await stateOf();
check('holding E chops wood', s.inv.wood > before, `wood ${before} -> ${s.inv.wood}`);

// Swing the axe with Space (no axe yet — bare hands still swing).
const swingBefore = await page.evaluate(() => window.__game.state.player.swingAt);
await page.keyboard.press('Space');
await page.waitForTimeout(150);
const swingAfter = await page.evaluate(() => window.__game.state.player.swingAt);
check('Space swings', swingAfter > swingBefore);

// Backpack and crafting panels open and close.
await page.keyboard.press('KeyB');
await page.waitForTimeout(150);
s = await stateOf();
check('B opens the backpack', s.inventoryOpen === true);
await page.keyboard.press('KeyB');
await page.waitForTimeout(150);
s = await stateOf();
check('B closes the backpack', s.inventoryOpen === false);
await page.keyboard.press('KeyC');
await page.waitForTimeout(150);
s = await stateOf();
check('C opens crafting', s.craftOpen === true);

// Craft the axe by clicking its Craft button (needs 3 wood + 2 stone; gather stone first if short).
let st = await stateOf();
if (st.inv.wood < 3 || st.inv.stone < 2) {
  // Top up from the test: chop one more tree, then mine a rock.
  await page.keyboard.press('KeyC'); // close crafting while gathering
  await steerTo('tree');
  await page.keyboard.down('KeyE');
  await page.waitForTimeout(5000);
  await page.keyboard.up('KeyE');
  await steerTo('rock');
  await page.keyboard.down('KeyE');
  await page.waitForTimeout(5000);
  await page.keyboard.up('KeyE');
  await page.keyboard.press('KeyC');
  await page.waitForTimeout(200);
}
const btn = await page.evaluate(() => {
  const b = window.__buttons().find((x) => x.action === 'craft' && x.arg === 'axe');
  return b ? { x: b.x + b.w / 2, y: b.y + b.h / 2 } : null;
});
check('axe Craft button is on screen', btn !== null);
if (btn) {
  await page.mouse.click(btn.x, btn.y);
  await page.waitForTimeout(200);
  s = await stateOf();
  check('clicking Craft makes the axe', s.inv.axe === 1, `axe=${s.inv.axe} wood=${s.inv.wood} stone=${s.inv.stone}`);
}
// Hotbar: press 2 with no berries does nothing harmful; press 1 selects the axe.
await page.keyboard.press('Digit1');
await page.waitForTimeout(100);
s = await stateOf();
check('hotbar key 1 selects the axe slot', (await page.evaluate(() => window.__game.state.player.selected)) === 0);
await page.keyboard.press('Escape');
await page.waitForTimeout(100);
s = await stateOf();
check('Escape closes panels', s.craftOpen === false);

check('no console/page errors during play', errors.length === 0, errors.join(' | ').slice(0, 400));
check('no failed requests', failed.length === 0, failed.join(' | ').slice(0, 400));
check('no requests leaving localhost', external.length === 0, external.join(' | ').slice(0, 400));

// Screenshots: the four staged scenes, real renders.
for (const shot of SHOTS) {
  await page.goto(BASE + '/' + shot.query, { waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.__shotReady === true, { timeout: 15000 });
  await page.waitForTimeout(400);
  const path = `${OUT}/${shot.name}`;
  await page.screenshot({ path, type: 'jpeg', quality: 82 });
  const size = statSync(path).size;
  const st = await stateOf();
  console.log(`SHOT  ${shot.name}: ${size} bytes, screen=${st.screen} day=${st.day} wolves=${st.wolves.length} inv=${JSON.stringify(st.inv)}`);
  check(`${shot.name} is within 256 KiB`, size <= 262144, `${size} bytes`);
}
check('no console/page errors in shot scenes', errors.length === 0, errors.join(' | ').slice(0, 400));

await browser.close();
console.log(failures.length === 0 ? 'ALL BROWSER CHECKS PASSED' : `${failures.length} CHECK(S) FAILED: ${failures.join(', ')}`);
process.exit(failures.length === 0 ? 0 : 1);

// The island: one seeded pass lays down ponds, trees, rocks, berry bushes and
// decoration, keeping everything clear of the spawn clearing in the middle so
// the player never opens inside a tree.
import { WORLD, NODE } from './config.js';
import { int, range } from './random.js';

const SPAWN = { x: WORLD.width / 2, y: WORLD.height / 2 };
const CLEAR_RADIUS = 170;

function farFromSpawn(x, y) {
  const dx = x - SPAWN.x;
  const dy = y - SPAWN.y;
  return dx * dx + dy * dy > CLEAR_RADIUS * CLEAR_RADIUS;
}

function scatter(rng, count, margin, test) {
  const placed = [];
  let guard = 0;
  while (placed.length < count && guard < count * 40) {
    guard += 1;
    const x = range(rng, margin, WORLD.width - margin);
    const y = range(rng, margin, WORLD.height - margin);
    if (!farFromSpawn(x, y) && test !== 'anywhere') continue;
    if (placed.some((p) => (p.x - x) ** 2 + (p.y - y) ** 2 < 62 * 62)) continue;
    placed.push({ x, y });
  }
  return placed;
}

/** Build a fresh island from `seed`. Every list is plain data; the simulation owns it. */
export function generateWorld(seed, rng) {
  const ponds = scatter(rng, WORLD.ponds, 220).map((p) => ({
    ...p,
    radius: range(rng, 90, 140),
    seed: rng(),
  }));
  const inPond = (x, y) => ponds.some((p) => (p.x - x) ** 2 + (p.y - y) ** 2 < (p.radius + 30) ** 2);

  const trees = scatter(rng, WORLD.trees, 60)
    .filter((p) => !inPond(p.x, p.y))
    .map((p) => ({
      kind: 'tree', x: p.x, y: p.y,
      hitsLeft: NODE.tree.hits, maxHits: NODE.tree.hits,
      size: range(rng, 0.85, 1.25), sway: rng() * Math.PI * 2,
    }));
  const rocks = scatter(rng, WORLD.rocks, 60)
    .filter((p) => !inPond(p.x, p.y))
    .map((p) => ({
      kind: 'rock', x: p.x, y: p.y,
      hitsLeft: NODE.rock.hits, maxHits: NODE.rock.hits,
      size: range(rng, 0.8, 1.3), rot: rng() * Math.PI,
    }));
  const bushes = scatter(rng, WORLD.bushes, 60)
    .filter((p) => !inPond(p.x, p.y))
    .map((p) => ({
      kind: 'bush', x: p.x, y: p.y,
      hitsLeft: NODE.bush.hits, maxHits: NODE.bush.hits,
      size: range(rng, 0.9, 1.2), regrowAt: 0,
    }));
  const grass = scatter(rng, WORLD.grassTufts, 40, 'anywhere').map((p) => ({
    x: p.x, y: p.y, size: range(rng, 0.7, 1.4), tint: rng(),
  }));
  const flowers = scatter(rng, WORLD.flowers, 40, 'anywhere').map((p) => ({
    x: p.x, y: p.y, color: ['#ff8fb0', '#ffd23e', '#c9a7ff', '#ffffff'][int(rng, 0, 3)],
  }));
  // A worn dirt path crosses the clearing, so the opening frame reads as a place.
  const path = [];
  for (let x = 120; x < WORLD.width; x += 46) {
    path.push({ x, y: SPAWN.y + Math.sin(x / 260) * 90 + range(rng, -8, 8), r: range(rng, 26, 40) });
  }

  return { seed, width: WORLD.width, height: WORLD.height, spawn: { ...SPAWN }, ponds, trees, rocks, bushes, grass, flowers, path };
}

/** Distance from a point to the nearest pond edge, for footstep splashes later. */
export function pondAt(world, x, y) {
  return world.ponds.find((p) => (p.x - x) ** 2 + (p.y - y) ** 2 < p.radius * p.radius) ?? null;
}

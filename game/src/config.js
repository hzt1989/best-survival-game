// Emberwild — tuning and content tables. One place for every number the game
// balances on, so the rules (day length, hunger drain, recipe costs, wolf
// strength) can be read and changed without touching the simulation.
export const WORLD = {
  width: 2600,
  height: 1800,
  trees: 95,
  rocks: 48,
  bushes: 42,
  grassTufts: 150,
  flowers: 70,
  ponds: 3,
};

export const DAY = {
  /** Real seconds in one full day/night cycle. */
  lengthSeconds: 150,
  /** Daytime runs 06:00–18:00 of the 150 s cycle, night 18:00–06:00. */
  daySeconds: 90,
  /** The game opens on the morning of day 1. */
  startHour: 8,
  /** Win when the shelter stands and dawn of this day arrives. */
  winDay: 4,
};

export const PLAYER = {
  radius: 16,
  speed: 205,
  maxHealth: 100,
  maxHunger: 100,
  /** Hunger points lost per second. */
  hungerDrain: 0.42,
  /** Health lost per second while starving. */
  starveDamage: 2.2,
  /** Health regained per second while standing by a lit campfire at night. */
  campfireHeal: 1.6,
  /** Reach for gathering and melee, in pixels. */
  reach: 78,
  /** Seconds a chop takes with bare hands / with the axe. */
  chopSeconds: 1.15,
  chopSecondsAxe: 0.62,
  /** Melee damage with bare hands / with the axe. */
  hitDamage: 6,
  hitDamageAxe: 13,
  /** Seconds between swings. */
  swingCooldown: 0.42,
  /** Invulnerability after taking a hit, in seconds. */
  hurtCooldown: 0.7,
};

export const FOOD = {
  berryHunger: 18,
  meatHunger: 36,
  meatHealth: 6,
};

export const WOLF = {
  radius: 15,
  /** Day wanderers are slower; the night pack hunts. */
  speedDay: 120,
  speedNight: 168,
  maxHealth: 30,
  biteDamage: 8,
  biteCooldown: 1.1,
  /** How far a wolf notices the player, day / night. */
  aggroDay: 250,
  aggroNight: 430,
  /** Wolves will not step inside a campfire's light. */
  fireRepelRadius: 185,
  /** Most wolves out at once, by night: night 1, 2, 3. */
  packByNight: [3, 4, 5],
  /** One stray wolf may wander in daylight. */
  dayStrays: 1,
};

/** What each resource node yields, and how many hits it takes. */
export const NODE = {
  tree: { hits: 3, yield: 'wood', perHit: 1, regrowSeconds: 0 },
  rock: { hits: 3, yield: 'stone', perHit: 1, regrowSeconds: 0 },
  bush: { hits: 3, yield: 'berries', perHit: 1, regrowSeconds: 50 },
};

export const RECIPES = [
  {
    id: 'axe',
    name: 'Wooden Axe',
    desc: 'Chops twice as fast, hits twice as hard.',
    cost: { wood: 3, stone: 2 },
    once: true,
  },
  {
    id: 'campfire',
    name: 'Campfire Kit',
    desc: 'Place with [4]. Light keeps wolves away and heals you at night.',
    cost: { wood: 5, stone: 3 },
    once: false,
  },
  {
    id: 'shelter',
    name: 'Shelter Kit',
    desc: 'Place with [5]. A shelter standing at dawn of Day 4 wins the game.',
    cost: { wood: 12, stone: 8 },
    once: false,
  },
];

export const ITEMS = {
  wood: { name: 'Wood', color: '#a9713f' },
  stone: { name: 'Stone', color: '#9aa3ad' },
  berries: { name: 'Berries', color: '#d94f6a' },
  meat: { name: 'Raw Meat', color: '#e07856' },
  axe: { name: 'Wooden Axe', color: '#c98f4e' },
  campfire: { name: 'Campfire Kit', color: '#ff9a3c' },
  shelter: { name: 'Shelter Kit', color: '#8a6b45' },
};

/** Hotbar slots, left to right; number keys 1–5 select them. */
export const HOTBAR = ['axe', 'berries', 'meat', 'campfire', 'shelter'];

/** The flat, hand-drawn palette the whole game is painted in. */
export const PALETTE = {
  grassA: '#79c25e',
  grassB: '#6db654',
  grassC: '#86cc6b',
  dirt: '#b98d5e',
  path: '#c9a06e',
  treeTrunk: '#7a5230',
  treeDark: '#2f7a33',
  treeMid: '#3f9a3f',
  treeLight: '#63bd55',
  rock: '#9aa3ad',
  rockDark: '#6f7a86',
  bushLeaf: '#2e7d32',
  berry: '#e0445e',
  pond: '#5fb3d9',
  pondDeep: '#3f8fb8',
  playerCloak: '#e2574c',
  playerSkin: '#f2c89b',
  playerHair: '#5b3a24',
  wolf: '#8d99a8',
  wolfDark: '#5f6b7a',
  wolfEye: '#ffb02e',
  fireCore: '#ffd23e',
  fireMid: '#ff8a2a',
  fireEdge: '#e0492f',
  night: 'rgba(10, 16, 48, 0.62)',
  dusk: 'rgba(255, 122, 61, 0.10)',
  hudPanel: 'rgba(20, 28, 22, 0.72)',
  hudBorder: '#f5e9c8',
  text: '#fff8e7',
  textDim: '#d8cfae',
};

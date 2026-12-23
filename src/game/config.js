// All balance numbers live here. World units: the playfield always has WORLD_AREA
// square units, so phones and tablets get the same orb density and difficulty.
export const WORLD_AREA = 313600;
export const ORB_R = 12;
export const BOSS_EVERY = 5;

export const BLAST = { radius: 47, grow: 0.26, hold: 0.95, shrink: 0.18 };

export function stageSpec(n) {
  const boss = n % BOSS_EVERY === 0;
  const count = Math.min(130, Math.round(46 + n * 2.6));
  const ratio = Math.min(0.96, 0.1 + 0.042 * n);
  return {
    n,
    boss,
    count,
    target: boss ? 1 : Math.max(4, Math.floor(count * ratio)),
    bossHp: boss ? Math.round(5 + n * 0.8 + (n * n) / 9) : 0,
    speed: 34 + Math.min(70, n * 2.4),
    // Later stages squeeze every blast, so cards have to outgrow the stage.
    squeeze: 1 / (1 + Math.max(0, n - 4) * 0.032),
    armored: n < 8 ? 0 : Math.min(0.75, (n - 7) * 0.03),
    armorHp: 2 + Math.floor(Math.max(0, n - 20) / 12),
    baseScore: 10 * Math.pow(1.26, n - 1),
  };
}

// value(level) is what the simulation reads; max caps how often a card can appear.
export const PERKS = {
  radius: { max: 12, value: (l) => 1 + 0.12 * l },
  linger: { max: 8, value: (l) => 1 + 0.2 * l },
  bolt: { max: 8, value: (l) => 0.09 * l },
  shard: { max: 8, value: (l) => 0.09 * l },
  gold: { max: 8, value: (l) => 0.04 + 0.05 * l },
  combo: { max: 10, value: (l) => 0.05 + 0.04 * l },
  tap: { max: 3, value: (l) => 1 + l },
  gravity: { max: 6, value: (l) => 130 * l },
  bomb: { max: 8, value: (l) => 0.03 + 0.035 * l },
  echo: { max: 6, value: (l) => 0.14 * l },
  crowd: { max: 6, value: (l) => 1 + 0.12 * l },
  heart: { max: Infinity, value: (l) => l },
};

export const RARITIES = [
  { id: 'common', levels: 1, weight: 70 },
  { id: 'rare', levels: 2, weight: 24 },
  { id: 'epic', levels: 3, weight: 6 },
];

// Single-level cards: getting two or three at once would break the pacing.
export const SINGLE_LEVEL = new Set(['tap', 'heart']);

export const LAB = {
  radius: { max: 10, cost: (l) => 40 + l * 45, value: (l) => 1 + 0.015 * l },
  heart: { max: 2, cost: (l) => 250 + l * 650, value: (l) => 2 + l },
  head: { max: 3, cost: (l) => 180 + l * 320, value: (l) => l },
  dust: { max: 10, cost: (l) => 60 + l * 60, value: (l) => 1 + 0.12 * l },
};

export const THEMES = [
  { id: 'night', stage: 1 },
  { id: 'comic', stage: 10 },
  { id: 'soda', stage: 16 },
  { id: 'lava', stage: 22 },
];

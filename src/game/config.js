// All balance numbers live here. World units: the playfield always has WORLD_AREA
// square units, so phones and tablets get the same orb density and difficulty.
export const WORLD_AREA = 313600;
export const ORB_R = 12;
export const BOSS_EVERY = 5;

export const BLAST = { radius: 47, grow: 0.26, hold: 0.95, shrink: 0.18 };

// Orbs travel in formations. The gaps between groups are wider than a blast, so a
// chain has to be carried across by the player.
export const LAYOUTS = ['islands', 'rings', 'lanes', 'wheel'];
const OPENING = ['scatter', 'islands', 'islands', 'rings', 'scatter', 'lanes', 'wheel'];

// First stage in which each special orb shows up.
export const DEBUT = { crown: 2, water: 4, split: 7 };

// Pops within one chain that earn another bomb, and how many bombs fit in the hand.
// Each bomb earned in a stage makes the next one dearer, so throwing them away hurts.
export const CHARGE = { base: 8, perStage: 0.3, max: 18, hold: 3, dearer: 1.35, perStageDearer: 0.02 };

export const CLUTCH = { chain: 8, left: 0.5 };

export const WATER_REACH = 105;

export function stageSpec(n) {
  const boss = n % BOSS_EVERY === 0;
  const count = Math.min(108, Math.round(48 + n * 2.2));
  const ratio = Math.min(0.95, 0.2 + 0.06 * n);
  return {
    n,
    boss,
    count,
    layout: boss ? 'scatter' : OPENING[n - 1] ?? LAYOUTS[(n * 7 + Math.floor(n / 5)) % LAYOUTS.length],
    target: boss ? 1 : Math.floor(count * ratio),
    bossHp: boss ? Math.round(6 + n * 0.3) : 0,
    shieldGap: boss ? Math.max(2.5, 3.7 - n * 0.045) : 0,
    speed: 34 + Math.min(50, n * 1.8),
    charge: Math.min(CHARGE.max, Math.round(CHARGE.base + n * CHARGE.perStage)),
    waters: n < DEBUT.water ? 0 : Math.min(18, 2 + Math.floor((n - DEBUT.water) / 2)),
    crowns: n < DEBUT.crown ? 0 : 1,
    split: n < DEBUT.split ? 0 : 0.045,
    // Later stages squeeze every blast, so cards have to outgrow the stage.
    squeeze: 1 / (1 + Math.max(0, n - 4) * 0.055 + Math.max(0, n - 25) * 0.04),
    armored: n < 8 ? 0 : Math.min(0.7, (n - 7) * 0.035),
    armorHp: 2 + Math.floor(Math.max(0, n - 20) / 12),
    baseScore: 10 * Math.pow(1.26, n - 1),
  };
}

// value(level) is what the simulation reads; max caps how often a card can appear.
export const PERKS = {
  radius: { max: 12, value: (l) => 1 + 0.07 * l },
  linger: { max: 8, value: (l) => 1 + 0.15 * l },
  bolt: { max: 6, value: (l) => 0.035 * l },
  shard: { max: 6, value: (l) => 0.035 * l },
  gold: { max: 8, value: (l) => 0.04 + 0.05 * l },
  combo: { max: 10, value: (l) => 0.05 + 0.04 * l },
  tap: { max: 2, value: (l) => 1 + l },
  gravity: { max: 6, value: (l) => 32 * l },
  bomb: { max: 8, value: (l) => 0.03 + 0.035 * l },
  echo: { max: 6, value: (l) => 0.1 * l },
  crowd: { max: 6, value: (l) => 1 + 0.05 * l },
  heart: { max: Infinity, value: (l) => l },
};

export const RARITIES = [
  { id: 'common', levels: 1, weight: 70 },
  { id: 'rare', levels: 2, weight: 24 },
  { id: 'epic', levels: 3, weight: 6 },
];

// Two cards at FUSE_LEVEL open a card that changes the rules instead of a number.
export const FUSE_LEVEL = 3;
export const FUSIONS = {
  storm: { of: ['bolt', 'linger'], every: 18, strikes: 2 },
  meteor: { of: ['shard', 'bomb'], shards: 10 },
  hole: { of: ['gravity', 'radius'], pull: 260, reach: 4 },
  jackpot: { of: ['gold', 'combo'], charge: 4, score: 3 },
  relay: { of: ['echo', 'crowd'], charge: 0.75 },
};

// Single-level cards: getting two or three at once would break the pacing.
export const SINGLE_LEVEL = new Set(['tap', 'heart']);

export const LAB = {
  radius: { max: 10, cost: (l) => 40 + l * 45, value: (l) => 1 + 0.015 * l },
  heart: { max: 2, cost: (l) => 250 + l * 650, value: (l) => 3 + l },
  head: { max: 3, cost: (l) => 180 + l * 320, value: (l) => l },
  dust: { max: 10, cost: (l) => 60 + l * 60, value: (l) => 1 + 0.12 * l },
};

export const THEMES = [
  { id: 'night', stage: 1 },
  { id: 'comic', stage: 10 },
  { id: 'soda', stage: 16 },
  { id: 'lava', stage: 22 },
];

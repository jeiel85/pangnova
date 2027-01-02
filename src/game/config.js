// All balance numbers live here. World units: the playfield always has WORLD_AREA
// square units, so phones and tablets get the same orb density and difficulty.
export const WORLD_AREA = 313600;
export const ORB_R = 15;
export const BOSS_EVERY = 5;

// Blasts shrink by `fade` with every link of a chain, so where the first bomb lands decides
// how far it carries. Fever switches this off.
export const BLAST = { radius: 45, fade: 0.72, grow: 0.2, hold: 0.7, shrink: 0.18 };

// First stage in which each special orb shows up.
export const DEBUT = { crown: 2, water: 4, split: 7 };

// Bombs refill slowly, so each one is worth waiting for. A bomb that takes `big` orbs is
// handed back, and again at every further multiple.
export const AMMO = { hold: 3, reload: 2.2, big: 14, bigPerStage: 0.5, bigMax: 30 };

// The nth pop of one bomb adds n to the gauge (up to `steep`), so one good throw is worth
// several careless ones, and it leaks while the clock runs. A full gauge stops the clock
// and lifts every limit.
export const FEVER = { need: 1300, perStage: 80, max: 4500, leak: 0.04, steep: 9, boss: 25, time: 5, crowd: 1.7, scale: 1.12, gap: 0.09 };

export const COMBO_TIME = 1.1;

// Orbs appear one by one at random spots and are replaced the same way.
export const SPAWN = { intro: 0.9, refill: 34, rest: 0.35 };

// One surprise at a random moment of most stages.
export const SURPRISE = { from: 2, chance: 0.7, kinds: ['rain', 'flood', 'giant'], gold: 14, flood: 34, giantHp: 7, giantR: 44 };

// Most stages change how the orbs behave, never where they stand: that stays random.
// `target` keeps the goal fair for the change.
// From `pairFrom` on two of them can come together.
export const TWIST = { from: 3, chance: 0.75, pairFrom: 16, pairChance: 0.55, never: [['tiny', 'jumbo']] };
export const TWISTS = {
  dash: { speed: 2.4, target: 1.36 },
  tiny: { count: 1.55, size: 0.72, target: 1.48 },
  jumbo: { count: 0.72, size: 1.6, target: 0.78 },
  dark: { target: 0.92 },
  boom: { bomb: 0.16, target: 1.1 },
};

// Every fifth stage is a boss, and the three kinds take turns.
//   shield  plates all round but for one turning gap: a question of where
//   iris    the plates open and shut: a question of when
//   runner  no plates, but it darts off every few hits: a question of where next
export const BOSSES = {
  shield: { size: 1, speed: 1, hp: 1 },
  iris: { size: 1.06, speed: 1.5, hp: 0.85, open: 2, shut: 1.3, slide: 0.28 },
  runner: { size: 0.78, speed: 2.6, hp: 1.15, hits: 2, dash: 0.3 },
};

export const WATER_REACH = 105;

export const TARGET = { rise: 180, step: 1.5 };
// How fast later stages shrink every blast. Cards grow fastest around the fifteenth stage, so
// from there on the squeeze has to keep up, or tapping anywhere starts to work again.
export const SQUEEZE = { step: 0.05, late: 16, lateStep: 0.09 };

export function stageSpec(n) {
  const boss = n % BOSS_EVERY === 0 ? Object.keys(BOSSES)[(n / BOSS_EVERY - 1) % 3] : null;
  const count = Math.min(78, Math.round(52 + n));
  return {
    n,
    boss,
    count,
    target: boss ? 1 : Math.round(36 + TARGET.rise * (1 - Math.exp((1 - n) / 5)) + TARGET.step * (n - 1)),
    time: boss ? 22 : 13,
    bossHp: boss ? Math.round((15 + n * 0.8) * BOSSES[boss].hp) : 0,
    shieldGap: boss ? Math.max(2.5, 3.7 - n * 0.045) : 0,
    speed: 34 + Math.min(40, n * 1.5),
    waters: n < DEBUT.water ? 0 : Math.min(12, 2 + Math.floor((n - DEBUT.water) / 3)),
    crowns: n < DEBUT.crown ? 0 : 1,
    split: n < DEBUT.split ? 0 : 0.045,
    // Later stages squeeze every blast, so cards have to outgrow the stage.
    squeeze: 1 / (1 + Math.max(0, n - 2) * SQUEEZE.step + Math.max(0, n - SQUEEZE.late) * SQUEEZE.lateStep),
    armored: n < 8 ? 0 : Math.min(0.45, (n - 7) * 0.025),
    armorHp: 2 + Math.floor(Math.max(0, n - 20) / 12),
    baseScore: 10 * Math.pow(1.26, n - 1),
  };
}

// value(level) is what the simulation reads; max caps how often a card can appear.
export const PERKS = {
  radius: { max: 12, value: (l) => 1 + 0.07 * l },
  linger: { max: 8, value: (l) => 1 + 0.09 * l },
  bolt: { max: 6, value: (l) => 0.06 * l },
  shard: { max: 6, value: (l) => 0.06 * l },
  gold: { max: 8, value: (l) => 0.04 + 0.05 * l },
  combo: { max: 10, value: (l) => 0.05 + 0.04 * l },
  tap: { max: 2, value: (l) => l },
  gravity: { max: 6, value: (l) => 22 * l },
  bomb: { max: 8, value: (l) => 0.03 + 0.018 * l },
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
  relay: { of: ['echo', 'crowd'], reload: 0.75 },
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

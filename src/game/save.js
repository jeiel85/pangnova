// Persistent progress. Storage content is validated field by field so that a
// damaged or older save never breaks the game.
import { LAB, THEMES } from './config.js';

const KEY = 'pangnova.save.v1';

export const defaultSave = () => ({
  bestScore: 0, bestStage: 0, bestShot: 0, dust: 0, runs: 0,
  bestChain: 0, // the record of 1.0 to 1.2, which counted whole chains; kept and shown, never beaten
  lab: { radius: 0, heart: 0, head: 0, dust: 0 },
  theme: 'night', sound: true, music: true, haptics: true, calm: false, lang: null,
});

const count = (v, max = Number.MAX_SAFE_INTEGER) =>
  (Number.isFinite(v) && v >= 0 ? Math.min(max, Math.floor(v)) : 0);

export function parseSave(text) {
  const save = defaultSave();
  let raw;
  try {
    raw = JSON.parse(text);
  } catch {
    return save;
  }
  if (!raw || typeof raw !== 'object') return save;
  for (const k of ['bestScore', 'bestStage', 'bestShot', 'bestChain', 'dust', 'runs']) save[k] = count(raw[k]);
  for (const k of Object.keys(LAB)) save.lab[k] = count(raw.lab?.[k], LAB[k].max);
  for (const k of ['sound', 'music', 'haptics', 'calm']) if (typeof raw[k] === 'boolean') save[k] = raw[k];
  if (THEMES.some((t) => t.id === raw.theme && t.stage <= Math.max(1, save.bestStage))) save.theme = raw.theme;
  if (raw.lang === 'ko' || raw.lang === 'en') save.lang = raw.lang;
  return save;
}

export const loadSave = (storage) => parseSave(storage.getItem(KEY) ?? 'null');

export function writeSave(storage, save) {
  try {
    storage.setItem(KEY, JSON.stringify(save));
    return true;
  } catch (err) {
    console.error('Could not save progress', err);
    return false;
  }
}

export function buyLab(save, id) {
  const level = save.lab[id];
  const item = LAB[id];
  if (level >= item.max || save.dust < item.cost(level)) return false;
  save.dust -= item.cost(level);
  save.lab[id] += 1;
  return true;
}

export function recordRun(save, sim) {
  const dust = sim.dustEarned();
  const newBest = sim.score > save.bestScore;
  save.dust += dust;
  save.runs += 1;
  save.bestScore = Math.max(save.bestScore, sim.score);
  save.bestStage = Math.max(save.bestStage, sim.stage);
  save.bestShot = Math.max(save.bestShot, sim.bestShot);
  return { dust, newBest };
}

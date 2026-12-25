import assert from 'node:assert/strict';
import test from 'node:test';
import { buyLab, defaultSave, loadSave, parseSave, recordRun, writeSave } from '../src/game/save.js';
import { STRINGS, detectLang, formatNumber } from '../src/i18n.js';
import { FUSIONS, LAB, PERKS, THEMES } from '../src/game/config.js';

test('damaged saves fall back to defaults', () => {
  for (const bad of ['', '{', 'null', '3', '[]', '{"dust":-5,"lab":7,"sound":"x"}']) assert.deepEqual(parseSave(bad), defaultSave());
  assert.equal(parseSave('{"lab":{"heart":99}}').lab.heart, LAB.heart.max);
  assert.equal(parseSave('{"theme":"lava","bestStage":3}').theme, 'night');
});

test('save round trip', () => {
  const m = new Map();
  const storage = { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v) };
  const s = { ...defaultSave(), dust: 12, bestStage: 30, theme: 'lava', lang: 'en' };
  assert.equal(writeSave(storage, s), true);
  assert.deepEqual(loadSave(storage), s);
});

test('lab purchases need enough dust', () => {
  const s = { ...defaultSave(), dust: 40 };
  assert.equal(buyLab(s, 'heart'), false);
  assert.equal(buyLab(s, 'radius'), true);
  assert.equal(s.dust, 0);
  assert.equal(s.lab.radius, 1);
});

test('recording a run keeps the best values', () => {
  const s = { ...defaultSave(), bestScore: 500, bestStage: 9 };
  const r = recordRun(s, { score: 400, stage: 4, bestChain: 20, dustEarned: () => 7 });
  assert.deepEqual(r, { dust: 7, newBest: false });
  assert.deepEqual([s.bestScore, s.bestStage, s.bestChain, s.dust, s.runs], [500, 9, 20, 7, 1]);
});

test('numbers use the units of each language', () => {
  assert.equal(formatNumber(9999, 'ko'), '9,999');
  assert.equal(formatNumber(12345, 'ko'), '1.23만');
  assert.equal(formatNumber(99999999, 'ko'), '9,999만');
  assert.equal(formatNumber(1.5e8, 'ko'), '1.5억');
  assert.equal(formatNumber(1234567, 'en'), '1.23M');
});

test('both languages cover the same strings', () => {
  const shape = (o) => Object.entries(o).map(([k, v]) => [k, Array.isArray(v) ? v.length : typeof v === 'object' ? shape(v) : typeof v]).sort();
  assert.deepEqual(shape(STRINGS.ko), shape(STRINGS.en));
  for (const s of Object.values(STRINGS)) {
    assert.deepEqual(Object.keys(s.perk).sort(), [...Object.keys(PERKS), ...Object.keys(FUSIONS)].sort());
    assert.deepEqual(Object.keys(s.themeName), THEMES.map((x) => x.id));
  }
  assert.equal(detectLang('ko-KR'), 'ko');
  assert.equal(detectLang('ja'), 'en');
});

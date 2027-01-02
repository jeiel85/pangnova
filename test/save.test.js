import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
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

// Written by the real 1.3.2 and 1.2.0 code. An update must lose nothing.
test('saves from earlier versions carry over whole', () => {
  const old = (v) => readFileSync(new URL(`saves/${v}.json`, import.meta.url), 'utf8');
  const rest = { bestScore: 128400000, bestStage: 23, runs: 2, lab: { radius: 3, heart: 1, head: 1, dust: 1 }, theme: 'soda', sound: true, music: false, haptics: true, calm: true, lang: 'en' };
  const now = parseSave(old('1.3.2'));
  assert.deepEqual(now, { ...rest, dust: JSON.parse(old('1.3.2')).dust, bestShot: 64, bestChain: 0 });
  assert.ok(now.dust > 0);
  // 1.2.0 counted whole chains; 1.3 dropped that record, 2.0 keeps it beside the new one.
  const before = parseSave(old('1.2.0'));
  assert.deepEqual(before, { ...rest, dust: JSON.parse(old('1.2.0')).dust, bestShot: 0, bestChain: 311 });
  recordRun(before, { score: 1, stage: 1, bestShot: 30, dustEarned: () => 0 });
  assert.deepEqual([before.bestShot, before.bestChain], [30, 311]);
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
  const r = recordRun(s, { score: 400, stage: 4, bestShot: 20, dustEarned: () => 7 });
  assert.deepEqual(r, { dust: 7, newBest: false });
  assert.deepEqual([s.bestScore, s.bestStage, s.bestShot, s.dust, s.runs], [500, 9, 20, 7, 1]);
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

// scripts/fonts.py keeps KS X 1001 Hangul and these signs; anything else would fall back.
test('the bundled text font has every letter the game uses', () => {
  const kept = new Set([...Array(95).keys()].map((i) => String.fromCharCode(32 + i)).concat([...'×·…–—’‘“”→←↑↓%°±©\n']));
  const euckr = new TextDecoder('euc-kr');
  for (let hi = 0xb0; hi < 0xc9; hi++) for (let lo = 0xa1; lo < 0xff; lo++) kept.add(euckr.decode(new Uint8Array([hi, lo])));
  const words = JSON.stringify(STRINGS).replace(/\\n/g, '');
  assert.deepEqual([...new Set(words)].filter((c) => !kept.has(c)), []);
});

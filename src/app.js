// Controller: input, game flow, and wiring between the simulation and the views.
import { App as Native } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';
import { Sim } from './game/sim.js';
import { DEBUT, FEVER } from './game/config.js';
import { buyLab, loadSave, recordRun, writeSave } from './game/save.js';
import { Scene } from './view/scene.js';
import { Demo } from './view/demo.js';
import { Hud } from './view/hud.js';
import { Audio } from './platform/audio.js';
import { buzz, haptics } from './platform/haptics.js';
import { detectLang, formatNumber, getLang, list, setLang, t } from './i18n.js';
import paperlogy from './fonts/LICENSE-Paperlogy.txt?raw';
import pretendard from './fonts/LICENSE-Pretendard.txt?raw';
import capacitorLicense from '@capacitor/core/LICENSE?raw';
import privacyKo from '../docs/privacy.ko.txt?raw';
import privacyEn from '../docs/privacy.en.txt?raw';

const canvas = document.getElementById('game');
const save = loadSave(localStorage);
setLang(save.lang ?? detectLang(navigator.language));
document.documentElement.lang = getLang();

const audio = new Audio();
const hud = new Hud(act);
let scene;
let sim = null;
// title: stage 1 is on the table and waits for the first bomb | play | pick | over | menu | pause
let mode = 'title';
let cards = [];
const held = new Map(); // fingers on the field, by pointer id
let shownScore = 0;
let idle = 0; // seconds until the next ripple on a waiting screen
let timeScale = 1;
let slow = 0;
let lastSecond = 0;
let timers = [];
let seedCounter = 0;
let lead = null; // the bomb whose count is on the board
let leadAt = 0;
let counted = false; // the count changed in this frame
let ui = {};

const after = (sec, fn) => timers.push({ left: sec, fn });
const persist = () => writeSave(localStorage, save);
const newSeed = () => (Date.now() + seedCounter++ * 7919) >>> 0;
const unit = () => Math.min(window.innerWidth * 0.01, window.innerHeight * 0.0062);

// The strip above the field holds the numbers, the one below holds the bombs. The title uses
// the same layout, so nothing moves when the first bomb lands.
function field() {
  const u = unit();
  const css = getComputedStyle(document.documentElement);
  const inset = (k) => parseFloat(css.getPropertyValue(k)) || 0;
  const top = inset('--inset-top') + u * 25;
  const bottom = inset('--inset-bottom') + u * 15;
  ui.dial = { x: window.innerWidth / 2, y: top - u * 12, r: u * 10.5, part: 1 };
  ui.lamps = { x: window.innerWidth / 2, y: window.innerHeight - bottom + u * 8, r: u * 4.1, n: 3, full: 3, part: 0 };
  return { x: 0, y: top, w: window.innerWidth, h: window.innerHeight - top - bottom };
}

function layout() {
  const f = field();
  if (sim) scene.layout(f, sim);
}

function applySettings() {
  audio.sound = save.sound;
  audio.music = save.music;
  audio.theme = save.theme;
  audio.apply();
  haptics.enabled = save.haptics;
  scene.calm = save.calm;
  scene.setTheme(save.theme);
}

// Raises words out of the pins. Words on separate lines share the height.
function letter(text, { at = 0.42, tall = 150, wide = 0.84 } = {}) {
  const rows = String(text).toUpperCase().split('\n');
  const each = tall / (rows.length > 1 ? rows.length * 0.78 : 1);
  scene.say(text === '' ? [] : rows.map((row, i) => ({
    text: row, x: sim.w / 2, y: sim.h * at + (i - (rows.length - 1) / 2) * each * 1.16, width: sim.w * wide, height: each,
  })));
}
const stack = (words) => (getLang() === 'en' ? words.replace(' ', '\n') : words);

// Puts stage n on the table. Nothing else happens until the first bomb.
function deal(n, again = false) {
  timers = [];
  lead = null;
  slow = 0;
  const f = field();
  sim.setAspect(f.w / f.h);
  sim.startStage(n, again);
  scene.reset(sim);
  layout();
}

function newRun() {
  const f = field();
  sim = new Sim({ aspect: f.w / f.h, seed: newSeed(), lab: save.lab });
  shownScore = 0;
  deal(1);
}

function goHome() {
  mode = 'title';
  hud.playing(false);
  hud.banner(null);
  newRun();
  showTitle();
}

function showTitle() {
  mode = 'title';
  scene.dim = 0;
  scene.windows = [];
  letter(t('board'), { at: 0.3, tall: getLang() === 'en' ? 210 : 170, wide: 0.86 });
  hud.title(save);
}

// The first bomb on the title is the first bomb of the run.
function begin(x, y) {
  mode = 'play';
  hud.hide();
  hud.playing(true);
  letter('');
  const thrown = sim.tap(x, y);
  if (!thrown) throw new Error('The first bomb did not go off');
}

function startRun() {
  hud.playing(true);
  newRun();
  startStage(1);
}

function startStage(n, again = false) {
  mode = 'play';
  deal(n, again);
  hud.hide();
  scene.dim = 0;
  scene.windows = [];
  const { boss, twists, target, time } = sim.spec;
  const debut = Object.keys(DEBUT).find((k) => DEBUT[k] === n);
  const odd = twists.map((id) => list('twist')[id]);
  const tip = save.runs < 2 && n === 3 && t('feverHint');
  const lines = [...odd.map((o) => o[1]), debut && list('debut')[debut], boss ? list('bossGoal')[boss] : t('goal', { n: target, s: time }), tip].filter(Boolean);
  letter(boss ? t('boss') : odd.length ? odd.map((o) => stack(o[0])).join('\n') : `${t('stage')}\n${n}`, { tall: 150 + 40 * Math.max(0, odd.length - 1) });
  hud.banner('', lines.join('<br>'));
  after(lines.length > 1 || boss ? 1.9 : 1, () => { if (!sim.started) letter(''); });
}

function endRun() {
  mode = 'over';
  timers = [];
  const result = recordRun(save, sim);
  persist();
  hud.banner(null);
  hud.playing(false);
  scene.dim = 0.3;
  sim.leave(); // an empty table for the score
  letter(formatNumber(sim.score), { at: 0.3, tall: 130, wide: 0.9 });
  hud.over(sim, result);
}

function showLab() {
  mode = 'menu';
  scene.dim = 1;
  letter('');
  hud.lab(save, swatch);
}

const rooms = {};
function swatch(theme) {
  if (!rooms[theme]) {
    const demo = new Demo('room', theme);
    for (let i = 0; i < 48; i++) demo.update(1 / 60);
    rooms[theme] = scene.picture(demo, 180);
  }
  return rooms[theme];
}

function act(name, arg) {
  audio.unlock();
  if (name !== 'card') audio.click();
  switch (name) {
    case 'play': if (mode === 'title') begin(sim.w / 2, sim.h / 2); else startRun(); break;
    case 'home': if (mode === 'menu' && !sim.started) { newRun(); showTitle(); } else goHome(); break;
    case 'lab': showLab(); break;
    case 'settings':
      mode = 'menu';
      scene.dim = 1;
      letter('');
      hud.settings(save, __VERSION__);
      break;
    case 'buy':
      if (buyLab(save, arg)) { persist(); audio.card(); buzz('win', 0.4); }
      hud.lab(save, swatch);
      break;
    case 'theme': save.theme = arg; persist(); applySettings(); hud.lab(save, swatch); break;
    case 'toggle':
      save[arg] = !save[arg];
      persist();
      applySettings();
      if (mode === 'pause') hud.pause(save); else hud.settings(save, __VERSION__);
      break;
    case 'lang':
      save.lang = getLang() === 'ko' ? 'en' : 'ko';
      setLang(save.lang);
      document.documentElement.lang = save.lang;
      persist();
      hud.settings(save, __VERSION__);
      break;
    case 'privacy': hud.text(t('privacy'), getLang() === 'ko' ? privacyKo : privacyEn); break;
    case 'licenses':
      hud.text(t('licenses'), `Paperlogy\n${paperlogy}\n\nPretendard\n${pretendard}\n\nCapacitor\n${capacitorLicense}`);
      break;
    case 'pause': pause(); break;
    case 'resume': mode = 'play'; scene.dim = 0; hud.hide(); break;
    case 'quit': endRun(); break;
    case 'card': {
      const c = cards[Number(arg)];
      if (mode !== 'pick' || !c) break;
      sim.applyPerk(c.id, c.levels);
      audio.card();
      buzz('thump', 0.5);
      startStage(sim.stage + 1);
      break;
    }
    default: throw new Error(`Unknown action ${name}`);
  }
}

function pause() {
  if (mode !== 'play') return;
  mode = 'pause';
  held.clear();
  hud.banner(null);
  scene.dim = 0.9;
  hud.pause(save);
}

function pick() {
  mode = 'pick';
  hud.banner(null);
  letter('');
  scene.dim = 0.8;
  cards = sim.offer();
  const lenses = hud.pick(cards, sim);
  scene.windows = cards.map((c, i) => ({ el: lenses[i], demo: new Demo(c.id, save.theme) }));
}

// Bombs overlap: show the one that is doing best, until it goes quiet.
function count(shot) {
  const now = performance.now();
  if (lead && shot !== lead && shot.kills <= lead.kills && now - leadAt < 350) return;
  lead = shot;
  leadAt = now;
  counted = true;
}

function handle(e) {
  scene.consume(e, sim);
  if (mode !== 'play') return;
  const pan = e.x === undefined ? 0 : ((e.x / sim.w) * 2 - 1) * 0.7;
  switch (e.type) {
    case 'tap':
      audio.boom(sim.fever > 0 ? 0.35 : 0.8, pan);
      buzz('thump', sim.fever > 0 ? 0.35 : 0.85);
      hud.banner(null);
      if (!lead) letter('');
      break;
    case 'pop':
      // The scale starts over with every bomb, so a long climb is heard as one good shot.
      audio.pop(e.shot?.kills ?? e.chain, e.kind, e.kind === 'normal' ? scene.stuff : 'jelly', pan);
      buzz('pop', Math.min(1, 0.22 + (e.shot?.kills ?? 1) / 36));
      if (e.shot) count(e.shot);
      break;
    case 'bossHit':
      audio.pop(Math.min(e.chain, 20), e.kind, 'rubber', pan);
      audio.block(pan);
      buzz('thump', 0.5);
      break;
    case 'flee': audio.flee(pan); break;
    case 'zap': audio.zap(pan); break;
    case 'big':
      if (sim.fever > 0) break; // bombs are free just now
      audio.big();
      buzz('win', 0.8);
      hud.flash(t('big', { n: e.shot.kills }), 'var(--gold)');
      break;
    case 'feverEnd':
      hud.flash(t('feverTotal', { n: e.shot.kills }), 'var(--gold)');
      break;
    case 'crack':
      audio.crack(pan);
      if (e.giant) buzz('pop', 0.7);
      break;
    case 'block': audio.block(pan); break;
    case 'bomb':
      if (e.taps === 1) audio.reload();
      break;
    case 'fever':
      audio.fever();
      buzz('rise');
      slow = 0.3;
      hud.flash(t('feverOn'), 'var(--gold)');
      break;
    case 'surprise':
      audio.surprise();
      buzz('pop', 0.8);
      hud.flash(list('surprise')[e.kind], 'var(--white)');
      break;
    case 'splash': audio.splash(pan); buzz('drop', 0.5); break;
    case 'crown':
      audio.crown();
      buzz('win', 0.9);
      hud.flash(t('crown', { n: e.mult }), 'var(--gold)');
      break;
    case 'rage':
      audio.boom(1);
      buzz('thump');
      hud.flash(t('rage'), 'var(--white)');
      break;
    case 'bossDead': audio.boom(1); buzz('thump'); break;
    case 'goal':
      audio.goal();
      buzz('win');
      slow = 0.45;
      break;
    case 'comboOff': if (sim.fever <= 0) { lead = null; letter(''); } break;
    case 'clear':
      audio.clear();
      letter(t('cleared'), { tall: 130 });
      hud.banner('', e.bonus ? `${t('saved')} +${formatNumber(e.bonus)}` : '');
      after(1.05, pick);
      break;
    case 'fail': {
      audio.fail();
      buzz('drop');
      const alive = e.hearts > 0;
      letter(`-${e.missing}`, { tall: 130 });
      hud.banner(t(sim.spec.boss ? 'bossMissed' : 'missed', { n: e.missing }), alive ? t('retry') : '');
      after(1.5, () => (alive ? startStage(sim.stage, true) : endRun()));
      break;
    }
    default:
  }
}

// Time is up but the last blasts may still reach the goal: play that in slow motion.
function suspense() {
  return mode === 'play' && sim.phase === 'play' && sim.time <= 0 && sim.fever <= 0 && !sim.goalMet && sim.remaining <= 8;
}

// Drops the resolution a step when frames keep coming late, so a slow phone stays smooth.
const pace = { late: 0, seen: 0 };
function watchPace(gap) {
  if (gap > 0.1 || document.hidden) return;
  pace.seen += 1;
  if (gap > 0.021) pace.late += 1;
  if (pace.seen < 90) return;
  if (pace.late > 36 && scene.quality > 0.55) { scene.quality -= 0.15; layout(); }
  pace.seen = 0;
  pace.late = 0;
}

let prev = performance.now();
const timing = { ms: 0 };
let manual = false; // dev: captures step the clock themselves
function frame(now) {
  requestAnimationFrame(frame);
  const gap = (now - prev) / 1000;
  prev = now;
  if (manual) return;
  watchPace(gap);
  const t0 = performance.now();
  advance(Math.min(0.05, gap));
  timing.ms = performance.now() - t0;
}

function draw(real) {
  scene.tick(real);
  const fever = sim.fever > 0;
  const on = mode === 'play' || mode === 'pause' || mode === 'pick';
  Object.assign(ui.dial, { part: fever ? sim.fever / FEVER.time : sim.time / sim.spec.time, hot: fever, late: !fever && sim.started && sim.time < 5 && sim.phase === 'play' });
  Object.assign(ui.lamps, { n: sim.hold, full: sim.taps, part: sim.reload / sim.reloadTime, hot: fever });
  scene.render(sim, on ? ui : {});
}

function advance(real) {
  const playing = mode === 'play' || mode === 'pause' || mode === 'pick';
  Object.assign(audio, { playing, heat: playing ? scene.heat : 0, chain: mode === 'play' ? scene.chain : 0, hush: mode === 'pause' || slow > 0 || suspense() });
  audio.tick();
  if (mode === 'pause') { draw(real); return; }
  slow = Math.max(0, slow - real);
  const wanted = slow > 0 ? 0.25 : suspense() ? 0.45 : 1;
  timeScale += (wanted - timeScale) * Math.min(1, real * 14);
  const dt = real * timeScale;
  audio.fast = mode === 'play' && sim.fever > 0;
  // During a fever a finger that stays down keeps throwing.
  if (mode === 'play' && sim.fever > 0) for (const p of held.values()) sim.tap(p.x, p.y);
  const steps = Math.max(1, Math.ceil(dt * 90));
  for (let i = 0; i < steps; i++) sim.step(dt / steps);
  const events = sim.events;
  sim.events = [];
  counted = false;
  for (const e of events) handle(e);
  // A fever pops several orbs a frame; raising the number once is enough.
  if (counted && lead?.kills > 2 && sim.phase === 'play') letter(lead.kills, { at: 0.46, tall: 120 + Math.min(70, lead.kills), wide: 0.72 });
  if (mode === 'title' || mode === 'over') {
    idle -= real;
    if (idle <= 0) { idle = 1.6 + Math.random() * 2; scene.ripple(sim); }
  }
  scene.update(dt, sim);
  const due = [];
  timers = timers.filter((x) => { x.left -= real; if (x.left > 0) return true; due.push(x); return false; });
  for (const x of due) x.fn();
  if (mode === 'play') {
    shownScore += (sim.score - shownScore) * Math.min(1, real * 12);
    if (sim.score - shownScore < 1) shownScore = sim.score;
    hud.update(sim, shownScore);
    const second = sim.phase === 'play' && sim.started && sim.fever <= 0 ? Math.ceil(sim.time) : 0;
    if (second !== lastSecond && second > 0 && second <= 3) audio.second();
    lastSecond = second;
  }
  draw(real);
}

canvas.addEventListener('pointerdown', (e) => {
  audio.unlock();
  const p = scene.toWorld(e.clientX, e.clientY);
  if (mode === 'title') {
    if (p.y >= 0 && p.y <= sim.h) begin(p.x, p.y);
    return;
  }
  if (mode !== 'play' || sim.phase !== 'play') return;
  canvas.setPointerCapture(e.pointerId);
  held.set(e.pointerId, p);
  if (!sim.tap(p.x, p.y) && sim.fever <= 0 && sim.time > 0) { audio.empty(); scene.knock = 1; }
});
canvas.addEventListener('pointermove', (e) => {
  if (held.has(e.pointerId)) held.set(e.pointerId, scene.toWorld(e.clientX, e.clientY));
});
for (const type of ['pointerup', 'pointercancel']) canvas.addEventListener(type, (e) => held.delete(e.pointerId));
window.addEventListener('contextmenu', (e) => e.preventDefault());
window.addEventListener('resize', layout);
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { pause(); audio.suspend(); } else audio.resume();
});

function onBack() {
  if (mode === 'play') pause();
  else if (mode === 'pause') act('resume');
  else if (mode === 'menu' || mode === 'over') act('home');
  else if (mode === 'title') Native.exitApp();
}

async function boot() {
  try {
    scene = new Scene(canvas);
  } catch (err) {
    console.error(err);
    hud.message(t('noGl'));
    return;
  }
  applySettings();
  // The pins need the display font; fall back to the system font if it fails.
  await Promise.all([document.fonts.load('40px Display', 'P1'), document.fonts.load('40px Text', '팡')]).catch((err) => console.warn('Font load failed', err));
  goHome();
  if (Capacitor.isNativePlatform()) Native.addListener('backButton', onBack);
  requestAnimationFrame(frame);
}
boot();

// Hooks for scripts/. `vite build --mode device` keeps them, a normal build drops them.
if (import.meta.env.MODE !== 'production') {
  window.__pn = { timing, set manual(v) { manual = v; }, advance, get sim() { return sim; }, get mode() { return mode; }, scene, save, act, startStage, applySettings, hud, audio, begin, goHome, pick };
}

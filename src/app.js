// Controller: input, game flow, and wiring between the simulation and the views.
import '@fontsource/black-han-sans/latin-400.css';
import '@fontsource/black-han-sans/korean-400.css';
import { App as Native } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';
import { Sim } from './game/sim.js';
import { DEBUT } from './game/config.js';
import { buyLab, loadSave, recordRun, writeSave } from './game/save.js';
import { Scene } from './view/scene.js';
import { Hud } from './view/hud.js';
import { Audio } from './platform/audio.js';
import { buzz, haptics } from './platform/haptics.js';
import { detectLang, formatNumber, getLang, list, setLang, t } from './i18n.js';
import fontLicense from '@fontsource/black-han-sans/LICENSE?raw';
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
let mode = 'title'; // title | play | pick | over | menu | pause
let cards = [];
const held = new Map(); // fingers on the field, by pointer id
let shownScore = 0;
let timeScale = 1;
let slow = 0;
let lastSecond = 0;
let timers = [];
let seedCounter = 0;
let lead = null; // the bomb whose count is on screen
let leadAt = 0;
let counted = false; // the count changed in this frame

const after = (sec, fn) => timers.push({ left: sec, fn });
const persist = () => writeSave(localStorage, save);
const newSeed = () => (Date.now() + seedCounter++ * 7919) >>> 0;

function field() {
  const u = Math.min(window.innerWidth * 0.01, window.innerHeight * 0.0062);
  const css = getComputedStyle(document.getElementById('hud'));
  const top = parseFloat(css.paddingTop) || 0;
  const y = mode === 'title' ? 0 : top + u * 30;
  return { x: 0, y, w: window.innerWidth, h: window.innerHeight - y };
}

function layout() {
  const f = field();
  if (sim) scene.layout(f, sim);
}

function applySettings() {
  audio.sound = save.sound;
  audio.music = save.music;
  audio.apply();
  haptics.enabled = save.haptics;
  scene.calm = save.calm;
  scene.setTheme(save.theme);
}

// Title screen background: the game playing itself, silently.
function startAttract() {
  mode = 'title';
  const f = field();
  sim = new Sim({ aspect: f.w / f.h, seed: newSeed(), lab: { radius: 6 } });
  sim.startStage(9 + Math.floor(Math.random() * 5) * 5 % 4);
  timers = [];
  scene.reset(sim);
  layout();
  attractTap();
}

function attractTap() {
  after(0.8, () => {
    if (sim.phase === 'clear' || sim.phase === 'fail') { startAttract(); return; }
    sim.tap(sim.w * Math.random(), sim.h * (0.25 + Math.random() * 0.6));
    attractTap();
  });
}

function goHome() {
  hud.el.hud.hidden = true;
  hud.banner(null);
  hud.hint(null);
  hud.comboOff();
  audio.playing = true;
  startAttract();
  hud.title(save);
}

function startRun() {
  mode = 'play';
  hud.el.hud.hidden = false;
  const f = field();
  sim = new Sim({ aspect: f.w / f.h, seed: newSeed(), lab: save.lab });
  shownScore = 0;
  hud.hide();
  audio.playing = true;
  startStage(1);
}

function startStage(n, again = false) {
  mode = 'play';
  timers = [];
  lead = null;
  slow = 0;
  const f = field();
  sim.setAspect(f.w / f.h);
  sim.startStage(n, again);
  scene.reset(sim);
  layout();
  hud.hide();
  hud.comboOff();
  const boss = sim.spec.boss;
  const debut = Object.keys(DEBUT).find((k) => DEBUT[k] === n);
  const goal = boss ? t('bossGoal') : t('goal', { n: sim.spec.target, s: sim.spec.time });
  const [name, about] = list('twist')[sim.spec.twist] ?? [];
  const lines = [about, debut && list('debut')[debut], goal].filter(Boolean);
  hud.banner(boss ? t('boss') : name ?? `${t('stage')} ${n}`, lines.join('<br>'), boss);
  after(lines.length > 1 || boss ? 1.6 : 0.8, () => hud.banner(null));
  hud.hint(save.runs < 2 && n < 4 ? t(['hint', 'bigHint', 'feverHint'][n - 1], { n: sim.big }) : null);
}

function endRun() {
  mode = 'over';
  timers = [];
  const result = recordRun(save, sim);
  persist();
  hud.banner(null);
  hud.hint(null);
  hud.comboOff();
  shownScore = sim.score;
  hud.over(sim, result);
}

function act(name, arg) {
  audio.unlock();
  if (name !== 'card') audio.click();
  switch (name) {
    case 'play': startRun(); break;
    case 'home':
      if (mode === 'menu') { mode = 'title'; hud.title(save); } else goHome();
      break;
    case 'lab':
      if (mode === 'over') goHome();
      mode = 'menu';
      hud.lab(save);
      break;
    case 'settings': mode = 'menu'; hud.settings(save, __VERSION__); break;
    case 'buy':
      if (buyLab(save, arg)) { persist(); audio.card(); buzz('medium'); }
      hud.lab(save);
      break;
    case 'theme': save.theme = arg; persist(); applySettings(); hud.lab(save); break;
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
      hud.text(t('licenses'), `Black Han Sans\n${fontLicense}\n\nCapacitor\n${capacitorLicense}`);
      break;
    case 'pause': pause(); break;
    case 'resume': mode = 'play'; hud.hide(); break;
    case 'quit': endRun(); break;
    case 'card': {
      const c = cards[Number(arg)];
      if (mode !== 'pick' || !c) break;
      sim.applyPerk(c.id, c.levels);
      audio.card();
      buzz('medium');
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
  hud.pause(save);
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
  if (mode !== 'play') return; // attract mode stays silent
  switch (e.type) {
    case 'tap':
      audio.boom(0.7);
      buzz('heavy');
      hud.banner(null);
      after(1.2, () => hud.hint(null));
      break;
    case 'pop':
      // The scale starts over with every bomb, so a long climb is heard as one good shot.
      audio.pop(e.shot?.kills ?? e.chain, e.kind);
      buzz('light');
      if (e.shot) count(e.shot);
      break;
    case 'bossHit':
      audio.pop(e.chain, e.kind);
      buzz('light');
      break;
    case 'big':
      audio.crown();
      buzz('heavy');
      hud.flash(t('big', { n: e.shot.kills }), 'var(--lemon)');
      break;
    case 'feverEnd':
      hud.flash(t('feverTotal', { n: e.shot.kills }), 'var(--lemon)');
      break;
    case 'crack':
      audio.crack();
      if (e.giant) buzz('medium');
      break;
    case 'block': audio.block(); break;
    case 'bomb':
      if (e.taps === 1) audio.reload();
      break;
    case 'fever':
      audio.fever();
      buzz('success');
      slow = 0.3;
      hud.flash(t('feverOn'), 'var(--lemon)');
      break;
    case 'surprise':
      audio.surprise();
      buzz('medium');
      hud.flash(list('surprise')[e.kind], 'var(--sky)');
      break;
    case 'splash': audio.splash(); buzz('medium'); break;
    case 'crown':
      audio.crown();
      buzz('heavy');
      hud.flash(t('crown', { n: e.mult }), 'var(--lemon)');
      break;
    case 'rage':
      audio.boom(1);
      buzz('heavy');
      hud.flash(t('rage'), 'var(--coral)');
      break;
    case 'bossDead': audio.boom(1); buzz('heavy'); break;
    case 'goal':
      audio.goal();
      buzz('success');
      slow = 0.45;
      break;
    case 'comboOff': hud.comboOff(); break;
    case 'clear':
      audio.clear();
      hud.comboOff();
      hud.banner(t('cleared'), e.bonus ? `${t('saved')} +${formatNumber(e.bonus)}` : '');
      after(1, () => {
        hud.banner(null);
        mode = 'pick';
        cards = sim.offer();
        hud.pick(cards, sim);
      });
      break;
    case 'fail': {
      audio.fail();
      buzz('fail');
      hud.comboOff();
      const alive = e.hearts > 0;
      const total = sim.spec.boss ? sim.spec.bossHp : sim.spec.target;
      const short = t(sim.spec.boss ? 'bossMissed' : 'missed', { n: e.missing });
      hud.banner(e.missing <= total * 0.15 ? `${t('soClose')}<br>${short}` : short, alive ? t('retry') : '', true);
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

let prev = performance.now();
const timing = { ms: 0 };
let manual = false; // dev: captures step the clock themselves
function frame(now) {
  requestAnimationFrame(frame);
  const real = Math.min(0.05, (now - prev) / 1000);
  prev = now;
  const t0 = performance.now();
  if (!manual) advance(real);
  timing.ms = performance.now() - t0;
}

function advance(real) {
  audio.heat = scene.heat;
  audio.tick();
  if (mode === 'pause') { scene.render(sim); return; }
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
  // A fever pops several orbs a frame; drawing the number once is enough.
  if (counted) hud.combo(lead.kills);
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
  scene.render(sim);
}

canvas.addEventListener('pointerdown', (e) => {
  audio.unlock();
  if (mode !== 'play' || sim.phase !== 'play') return;
  canvas.setPointerCapture(e.pointerId);
  const p = scene.toWorld(e.clientX, e.clientY);
  held.set(e.pointerId, p);
  if (!sim.tap(p.x, p.y) && sim.fever <= 0 && sim.time > 0) { audio.block(); hud.empty(); }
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
    hud.show(`<h2>${t('noGl')}</h2>`);
    return;
  }
  applySettings();
  // The word texture needs the display font; fall back to the system font if it fails.
  await document.fonts.load('40px "Black Han Sans"', '팡P').catch((err) => console.warn('Font load failed', err));
  goHome();
  if (Capacitor.isNativePlatform()) Native.addListener('backButton', onBack);
  requestAnimationFrame(frame);
}
boot();

if (import.meta.env.DEV) {
  window.__pn = { timing, set manual(v) { manual = v; }, advance, get sim() { return sim; }, get mode() { return mode; }, scene, save, act, startStage, applySettings, hud, audio };
}

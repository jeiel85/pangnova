// Controller: input, game flow, and wiring between the simulation and the views.
import '@fontsource/black-han-sans/latin-400.css';
import '@fontsource/black-han-sans/korean-400.css';
import { App as Native } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';
import { Sim } from './game/sim.js';
import { CLUTCH, DEBUT } from './game/config.js';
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
let aim = null;
let shownScore = 0;
let timeScale = 1;
let slow = 0;
let lesson = 0; // how often this session explained live bombs
let timers = [];
let seedCounter = 0;

const after = (sec, fn) => timers.push({ left: sec, fn });
const persist = () => writeSave(localStorage, save);
const newSeed = () => (Date.now() + seedCounter++ * 7919) >>> 0;

function field() {
  const u = Math.min(window.innerWidth * 0.01, window.innerHeight * 0.0062);
  const css = getComputedStyle(document.getElementById('hud'));
  const top = parseFloat(css.paddingTop) || 0;
  const y = mode === 'title' ? 0 : top + u * 23;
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
  scene.reset();
  layout();
  attractTap();
}

function attractTap() {
  after(1.4, () => {
    if (sim.phase === 'aim') sim.tap(sim.w * (0.3 + Math.random() * 0.4), sim.h * (0.35 + Math.random() * 0.3));
    after(6, startAttract);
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

function startStage(n) {
  mode = 'play';
  timers = [];
  aim = null;
  slow = 0;
  const f = field();
  sim.setAspect(f.w / f.h);
  sim.startStage(n);
  scene.reset();
  layout();
  hud.hide();
  hud.comboOff();
  const boss = sim.spec.boss;
  const debut = Object.keys(DEBUT).find((k) => DEBUT[k] === n);
  const goal = boss ? t('bossGoal') : t('goal', { n: sim.spec.target });
  hud.banner(boss ? t('boss') : `${t('stage')} ${n}`, debut ? list('debut')[debut] : goal, boss);
  after(debut || boss ? 1.6 : 0.8, () => hud.banner(null));
  hud.hint(save.runs < 2 && n < 3 ? t('hint') : null);
}

function endRun() {
  mode = 'over';
  timers = [];
  aim = null;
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
      scene.setWords(list('words'));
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
  aim = null;
  hud.pause(save);
}

function handle(e) {
  scene.consume(e, sim);
  if (mode !== 'play') return; // attract mode stays silent
  switch (e.type) {
    case 'tap':
      audio.boom(0.7);
      buzz('heavy');
      hud.hint(null);
      hud.banner(null);
      break;
    case 'pop':
    case 'bossHit':
      audio.pop(e.chain, e.kind);
      buzz('light');
      hud.combo(e.chain);
      break;
    case 'crack': audio.crack(); break;
    case 'block': audio.block(); break;
    case 'bomb':
      audio.bomb();
      hud.gain();
      if (save.runs < 3 && lesson < 4) { lesson += 1; hud.hint(t('live')); }
      break;
    case 'splash': audio.splash(); buzz('medium'); break;
    case 'crown':
      audio.crown();
      buzz('heavy');
      hud.flash(t('crown', { n: e.mult }), 'var(--lemon)');
      break;
    case 'clutch':
      audio.goal();
      buzz('heavy');
      hud.flash(t('clutch'), 'var(--mint)');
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
    case 'reload':
      hud.comboOff();
      hud.hint(t('again'));
      break;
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
      hud.banner(t(sim.spec.boss ? 'bossMissed' : 'missed', { n: e.missing }), alive ? t('retry') : '', true);
      after(1.5, () => (alive ? startStage(sim.stage) : endRun()));
      break;
    }
    default:
  }
}

// Slow motion while a chain hangs by a thread: either a bomb can still save it, or
// only a few orbs are missing.
function suspense() {
  if (mode !== 'play' || sim.phase !== 'chain' || sim.goalMet) return false;
  if (sim.taps > 0) return sim.chain >= CLUTCH.chain && sim.chainLeft < CLUTCH.left;
  return sim.popped > 0 && sim.remaining <= 3 && sim.blasts.length <= 2 && !sim.zaps.length;
}

let prev = performance.now();
function frame(now) {
  requestAnimationFrame(frame);
  const real = Math.min(0.05, (now - prev) / 1000);
  prev = now;
  audio.heat = scene.heat;
  audio.tick();
  if (mode === 'pause') { scene.render(sim, null); return; }
  slow = Math.max(0, slow - real);
  const wanted = slow > 0 ? 0.25 : suspense() ? 0.45 : 1;
  timeScale += (wanted - timeScale) * Math.min(1, real * 14);
  const dt = real * timeScale;
  const steps = Math.max(1, Math.ceil(dt * 90));
  for (let i = 0; i < steps; i++) sim.step(dt / steps);
  const events = sim.events;
  sim.events = [];
  for (const e of events) handle(e);
  scene.update(dt);
  const due = [];
  timers = timers.filter((x) => { x.left -= real; if (x.left > 0) return true; due.push(x); return false; });
  for (const x of due) x.fn();
  if (mode === 'play') {
    shownScore += (sim.score - shownScore) * Math.min(1, real * 12);
    if (sim.score - shownScore < 1) shownScore = sim.score;
    hud.update(sim, shownScore);
  }
  scene.render(sim, mode === 'play' && sim.phase !== 'clear' ? aim : null);
}

const canAim = () => mode === 'play' && sim.taps > 0 && (sim.phase === 'aim' || sim.phase === 'chain');
canvas.addEventListener('pointerdown', (e) => {
  audio.unlock();
  if (!canAim() || aim) return;
  canvas.setPointerCapture(e.pointerId);
  aim = { ...scene.toWorld(e.clientX, e.clientY), id: e.pointerId };
});
canvas.addEventListener('pointermove', (e) => {
  if (aim?.id === e.pointerId) Object.assign(aim, scene.toWorld(e.clientX, e.clientY));
});
canvas.addEventListener('pointerup', (e) => {
  if (aim?.id !== e.pointerId) return;
  const p = aim;
  aim = null;
  if (canAim()) sim.tap(p.x, p.y);
});
canvas.addEventListener('pointercancel', () => { aim = null; });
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
  scene.setWords(list('words'));
  goHome();
  if (Capacitor.isNativePlatform()) Native.addListener('backButton', onBack);
  requestAnimationFrame(frame);
}
boot();

if (import.meta.env.DEV) {
  window.__pn = { get sim() { return sim; }, get mode() { return mode; }, scene, save, act, startStage, applySettings, hud, audio };
}

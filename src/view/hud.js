// View: DOM side (numbers in play, menus). Reports taps on `data-act` buttons to one callback.
import { ICON } from './icons.js';
import { FUSE_LEVEL, FUSIONS, LAB, THEMES } from '../game/config.js';
import { formatNumber, getLang, list, t } from '../i18n.js';

const $ = (id) => document.getElementById(id);

// "Goes with X": shown until the fusion is owned, with the levels still missing.
function recipe(id, sim) {
  const hit = Object.entries(FUSIONS).find(([f, { of }]) => of.includes(id) && !sim.fusions.has(f));
  if (!hit) return '';
  const other = hit[1].of.find((p) => p !== id);
  return t('fuse', { name: list('perk')[other][0], a: Math.min(FUSE_LEVEL, sim.perks[other]), b: FUSE_LEVEL, to: list('perk')[hit[0]][0] });
}

const beads = (have, max, add = 0) => `<span class="beads" aria-hidden="true">${Array.from({ length: max }, (_, i) => `<i class="${i < have ? 'on' : i < have + add ? 'add' : ''}"></i>`).join('')}</span>`;
const stat = (label, value, cls = '') => `<div class="${cls}"><b>${value}</b>${label}</div>`;

export class Hud {
  constructor(onAction) {
    this.cache = {};
    this.el = { hud: $('hud'), screen: $('screen'), cheer: $('cheer'), banner: $('banner'), dial: document.querySelector('.dial') };
    $('hPause').innerHTML = ICON.pause;
    $('hPause').addEventListener('click', () => onAction('pause'));
    this.el.screen.addEventListener('click', (e) => {
      const b = e.target.closest('[data-act]');
      if (b && !b.disabled) onAction(b.dataset.act, b.dataset.arg);
    });
  }

  set(id, value, apply) {
    if (this.cache[id] === value) return;
    this.cache[id] = value;
    apply(value);
  }

  playing(on) {
    this.el.hud.hidden = !on;
    this.el.cheer.replaceChildren(); // a shout from the last run has no place on the next screen
    $('hPause').setAttribute('aria-label', t('paused'));
  }

  update(sim, shownScore) {
    const { boss } = sim.spec;
    const fever = sim.fever > 0;
    this.set('stage', `${boss}${sim.stage}${getLang()}`, () => { $('hStage').textContent = `${t(boss ? 'boss' : 'stage')} ${sim.stage}`; });
    this.set('score', formatNumber(shownScore), (v) => { $('hScore').textContent = v; });
    this.set('hearts', sim.hearts, (v) => {
      $('hHearts').innerHTML = v > 4 ? `<span>${ICON.heart}</span>${v}` : Array.from({ length: Math.max(3, v) }, (_, i) => `<span class="${i < v ? '' : 'off'}">${ICON.heart}</span>`).join('');
      $('hHearts').setAttribute('aria-label', `${list('perk').heart[0]} ${v}`);
    });
    this.set('mult', sim.mult, (v) => {
      $('hMult').hidden = v < 2;
      $('hMult').textContent = `×${v}`;
    });
    this.set('goal', sim.remaining || (boss ? 0 : `+${sim.popped - sim.spec.target}`), (v) => { $('hGoal').textContent = v; });
    this.set('time', fever ? t('fever') : sim.time < 5 ? sim.time.toFixed(1) : `${Math.ceil(sim.time)}`, (v) => { $('hTime').textContent = v; });
    this.set('late', sim.time < 5 && !fever, (v) => this.el.dial.classList.toggle('late', v));
  }

  // One line under the clock that comes and goes.
  flash(text, color) {
    const el = this.el.cheer;
    const line = document.createElement('span');
    line.textContent = text;
    el.replaceChildren(line);
    line.style.fontSize = `${Math.min(1, (window.innerWidth * 0.86) / line.offsetWidth)}em`;
    el.style.color = color;
    el.animate([
      { opacity: 0, transform: 'translateY(-60%) scale(.8)' },
      { opacity: 1, transform: 'none', offset: 0.14 },
      { opacity: 1, transform: 'none', offset: 0.74 },
      { opacity: 0, transform: 'translateY(-30%)' },
    ], { duration: 1000, easing: 'ease-out' });
  }

  banner(title, sub = '') {
    const el = this.el.banner;
    el.hidden = !title && !sub;
    if (el.hidden) return;
    el.innerHTML = `${title ? `<b>${title}</b>` : ''}${sub}`;
    el.animate([{ opacity: 0, transform: 'translateY(40%)' }, { opacity: 1, transform: 'none' }], { duration: 180, easing: 'ease-out' });
  }

  // `cls`: low = sits at the bottom, mid = centred, through = the field behind takes taps
  show(html, cls = '') {
    const { screen } = this.el;
    screen.innerHTML = html;
    screen.className = cls;
    screen.hidden = false;
    screen.scrollTop = 0;
  }

  hide() {
    this.el.screen.hidden = true;
    this.el.screen.innerHTML = '';
  }

  title(save) {
    const old = save.bestChain > 0 ? `<p class="note">${t('oldChain', { n: save.bestChain.toLocaleString('en-US') })}</p>` : '';
    this.show(`
      <button class="ask" data-act="play">${t('ask')}</button>
      ${save.runs ? `<div class="stats">${stat(t('bestScore'), formatNumber(save.bestScore))}${stat(t('bestStage'), save.bestStage)}${stat(t('bestShot'), save.bestShot)}</div>${old}` : ''}
      <div class="row"><button class="btn quiet" data-act="lab">${t('lab')}</button><button class="btn quiet" data-act="settings">${t('settings')}</button></div><h1>${t('title')}</h1>`, 'low through');
  }

  pick(cards, sim) {
    this.show(`<h2>${t('pick')}</h2>${cards.map((c, i) => {
      const [name, desc] = list('perk')[c.id];
      const fusion = c.rarity === 'fusion';
      const foot = fusion ? [FUSIONS[c.id].of.map((p) => list('perk')[p][0]).join(' + ')] : [c.id !== 'heart' && `Lv.${c.level + c.levels}`, recipe(c.id, sim)];
      const grade = fusion ? t('fusion') : `${t(c.rarity)} +${c.levels}`;
      return `<button class="card ${c.rarity}" data-act="card" data-arg="${i}"><span class="slab"></span><span class="lens"></span><b>${name}<i>${grade}</i></b><em>${desc}</em><small>${foot.filter(Boolean).join(' · ')}</small></button>`;
    }).join('')}`, 'mid cards');
    return [...this.el.screen.querySelectorAll('.lens')];
  }

  over(sim, result) {
    this.show(`
      ${result.newBest ? `<div class="new">${t('newBest')}</div>` : ''}
      <div class="stats">${stat(t('stage'), sim.stage)}${stat(t('bestShot'), sim.bestShot)}${stat(t('dust'), `+${result.dust}`, 'gold')}</div>
      <button class="btn main" data-act="play">${t('restart')}</button>
      <div class="row"><button class="btn quiet" data-act="lab">${t('lab')}</button><button class="btn quiet" data-act="home">${t('home')}</button></div><h2 class="sr">${t('over')} ${formatNumber(sim.score)}</h2>`, 'low');
  }

  // `swatch(id)` returns a canvas with the theme's room in it.
  lab(save, swatch) {
    const items = Object.entries(LAB).map(([id, it]) => {
      const l = save.lab[id];
      const [name, desc] = list('labItem')[id];
      const full = l >= it.max;
      const can = !full && save.dust >= it.cost(l);
      return `<div class="item"><p>${name}<small>${desc}</small>${beads(l, it.max, can ? 1 : 0)}</p><button class="btn price" data-act="buy" data-arg="${id}" aria-label="${name} ${l}/${it.max}${full ? '' : `, ${t('dust')} ${it.cost(l)}`}" ${can ? '' : 'disabled'}>${full ? t('max') : `${ICON.star} ${it.cost(l)}`}</button></div>`;
    }).join('');
    const reach = Math.max(1, save.bestStage);
    const themes = THEMES.map(({ id, stage }) => `<button data-act="theme" data-arg="${id}" aria-pressed="${save.theme === id}" ${stage > reach ? 'disabled' : ''}><i></i>${stage > reach ? t('locked', { n: stage }) : list('themeName')[id]}</button>`).join('');
    const top = this.el.screen.scrollTop;
    this.show(`<div class="sheet"><div class="head"><h2>${t('lab')}</h2><b aria-label="${t('dust')} ${save.dust}">${ICON.star} ${save.dust.toLocaleString('en-US')}</b></div>${items}</div>
      <div class="sheet"><h2>${t('themes')}</h2><div class="themes">${themes}</div></div>
      <button class="btn quiet" data-act="home">${t('close')}</button>`, 'mid shade');
    for (const b of this.el.screen.querySelectorAll('.themes button')) b.firstElementChild.append(swatch(b.dataset.arg));
    this.el.screen.scrollTop = top;
  }

  toggles(save) {
    return ['sound', 'music', 'haptics', 'calm'].map((k) => `<div class="item"><p id="l-${k}">${t(k)}</p><button class="switch" data-act="toggle" data-arg="${k}" role="switch" aria-checked="${save[k]}" aria-labelledby="l-${k}"></button></div>`).join('');
  }

  settings(save, version) {
    this.show(`<div class="sheet"><h2>${t('settings')}</h2>${this.toggles(save)}<div class="item"><p>${t('language')}</p><button class="btn quiet" data-act="lang">${getLang() === 'ko' ? '한국어' : 'English'}</button></div></div>
      <button class="btn quiet" data-act="home">${t('close')}</button>
      <div class="links"><button data-act="privacy">${t('privacy')}</button><button data-act="licenses">${t('licenses')}</button></div><p class="note">${version}</p>`, 'mid shade');
  }

  pause(save) {
    this.show(`<div class="sheet"><h2>${t('paused')}</h2>${this.toggles(save)}</div><button class="btn main" data-act="resume">${t('resume')}</button><button class="btn quiet" data-act="quit">${t('quit')}</button>`, 'mid shade');
  }

  text(title, body) {
    this.show(`<h2>${title}</h2><div class="text"></div><button class="btn quiet" data-act="settings">${t('close')}</button>`, 'mid shade');
    this.el.screen.querySelector('.text').textContent = body;
  }

  message(text) { this.show(`<p class="note">${text}</p>`, 'mid'); }
}

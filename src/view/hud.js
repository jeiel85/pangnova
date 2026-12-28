// View: DOM side (HUD, overlays). Reports taps on `data-act` buttons to one callback.
import { ICON } from './icons.js';
import { THEME_LOOK } from './themes.js';
import { FEVER, FUSE_LEVEL, FUSIONS, LAB, THEMES } from '../game/config.js';
import { formatNumber, getLang, list, t } from '../i18n.js';

const $ = (id) => document.getElementById(id);
const pips = (icon, on, total, color) =>
  Array.from({ length: Math.max(on, total) }, (_, i) => `<span class="${i < on ? '' : 'off'}" style="color:${color}">${ICON[icon]}</span>`).join('');

// "Goes with X": shown until the fusion is owned, with the levels still missing.
function recipe(id, sim) {
  const hit = Object.entries(FUSIONS).find(([f, { of }]) => of.includes(id) && !sim.fusions.has(f));
  if (!hit) return '';
  const other = hit[1].of.find((p) => p !== id);
  return `<i>${t('fuse', { name: list('perk')[other][0], a: Math.min(FUSE_LEVEL, sim.perks[other]), b: FUSE_LEVEL, to: list('perk')[hit[0]][0] })}</i>`;
}

export class Hud {
  constructor(onAction) {
    this.cache = {};
    this.el = { hud: $('hud'), screen: $('screen'), combo: $('combo'), cheer: $('cheer'), hint: $('hint'), banner: $('banner') };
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

  update(sim, shownScore) {
    const boss = sim.spec.boss;
    this.set('stage', `${boss}${sim.stage}${getLang()}`, () => {
      const el = $('hStage');
      el.textContent = `${boss ? t('boss') : t('stage')} ${sim.stage}`;
      el.classList.toggle('boss', boss);
    });
    this.set('score', formatNumber(shownScore), (v) => { $('hScore').textContent = v; });
    this.set('hearts', sim.hearts, (v) => {
      $('hHearts').innerHTML = v > 4 ? `${pips('heart', 1, 1, 'var(--coral)')}<b>${v}</b>` : pips('heart', v, 3, 'var(--coral)');
    });
    const max = sim.hold;
    const fever = sim.fever > 0;
    this.set('taps', `${fever ? max : sim.taps}/${max}`, () => { $('hTaps').innerHTML = pips('bomb', fever ? max : sim.taps, max, 'var(--lemon)'); });
    this.set('charge', fever || sim.taps >= max ? 1 : sim.reload / sim.reloadTime, (v) => { $('hCharge').style.transform = `scaleX(${v})`; });
    this.set('fever', fever ? sim.fever / FEVER.time : sim.charge / sim.chargeNeed, (v) => { $('hFever').style.transform = `scaleX(${v})`; });
    this.set('feverOn', `${fever}${getLang()}`, () => {
      this.el.hud.classList.toggle('fever', fever);
      $('hFeverName').textContent = t('fever');
    });
    this.set('time', sim.time < 5 ? sim.time.toFixed(1) : Math.ceil(sim.time), (v) => { $('hTime').textContent = v; });
    this.set('late', sim.time < 5 && !fever, (v) => $('hTime').classList.toggle('late', v));
    this.set('mult', sim.mult, (v) => {
      $('hMult').hidden = v < 2;
      $('hMult').textContent = `×${v}`;
    });
    const total = boss ? sim.spec.bossHp : sim.spec.target;
    const done = total - sim.remaining;
    this.set('fill', done / total, (v) => {
      $('hFill').style.transform = `scaleX(${v})`;
      $('hFill').parentNode.classList.toggle('full', v >= 1);
    });
    this.set('goal', `${done}/${total}`, (v) => { $('hGoal').textContent = v; });
  }

  combo(kills) {
    const { combo } = this.el;
    combo.querySelector('b').textContent = kills;
    combo.querySelector('span').textContent = t('shot');
    combo.classList.add('on');
    combo.firstElementChild.animate(
      [{ transform: `scale(${1.25 + Math.min(0.5, kills / 100)}) rotate(${(kills % 2 ? 1 : -1) * 4}deg)` }, { transform: 'scale(1)' }],
      { duration: 140, easing: 'ease-out' },
    );
  }

  // Pressed with no bomb left.
  empty() {
    $('hTaps').animate([0, -6, 6, -4, 0].map((x) => ({ transform: `translateX(${x}px)` })), { duration: 220 });
  }

  flash(text, color) {
    const el = this.el.cheer;
    const line = document.createElement('span');
    line.textContent = text;
    el.replaceChildren(line);
    // Shrink to the screen, with room for the tilt and the outline.
    line.style.fontSize = `${Math.min(1, (window.innerWidth * 0.84) / line.offsetWidth)}em`;
    el.style.color = color;
    el.animate([
      { opacity: 0, transform: 'scale(1.8)' },
      { opacity: 1, transform: 'scale(1) rotate(-3deg)', offset: 0.2 },
      { opacity: 1, transform: 'scale(1.04) rotate(-3deg)', offset: 0.7 },
      { opacity: 0, transform: 'scale(1.1) rotate(-3deg)' },
    ], { duration: 800 });
  }

  comboOff() { this.el.combo.classList.remove('on'); }

  hint(text) {
    this.el.hint.hidden = !text;
    this.el.hint.textContent = text ?? '';
  }

  banner(title, sub = '', bad = false) {
    const el = this.el.banner;
    el.hidden = !title;
    if (!title) return;
    el.classList.toggle('bad', bad);
    el.innerHTML = `<b>${title}</b>${sub}`;
    el.animate([{ transform: 'scaleY(0)' }, { transform: 'scaleY(1.15)', offset: 0.7 }, { transform: 'none' }], { duration: 220 });
  }

  show(html, dim = true) {
    this.el.screen.innerHTML = html;
    this.el.screen.classList.toggle('dim', dim);
    this.el.screen.hidden = false;
    this.el.screen.scrollTop = 0;
  }

  hide() { this.el.screen.hidden = true; }

  title(save) {
    this.show(`
      <h1 class="${t('title').length > 4 ? 'long' : ''}">${t('title')}</h1>
      <p class="tag">${t('tagline')}</p>
      <div class="gap"></div>
      <div class="stats"><div>${t('best')}<b>${formatNumber(save.bestScore)}</b></div><div>${t('bestStage')}<b>${save.bestStage}</b></div><div>${t('bestShot')}<b>${save.bestShot}</b></div></div>
      <button class="btn main" data-act="play">${t('play')}</button>
      <div class="row"><button class="btn" data-act="lab">${t('lab')}</button><button class="btn" data-act="settings">${t('settings')}</button></div>`, false);
  }

  pick(cards, sim) {
    this.show(`<h2>${t('pick')}</h2>${cards.map((c, i) => {
      const [name, desc] = list('perk')[c.id];
      const level = c.level ? t('levels', { a: c.level, b: c.level + c.levels }) : t('newCard');
      const foot = c.rarity === 'fusion'
        ? FUSIONS[c.id].of.map((p) => list('perk')[p][0]).join(' + ')
        : `${c.id === 'heart' ? '+1' : level}${recipe(c.id, sim)}`;
      return `<button class="card ${c.rarity}" data-act="card" data-arg="${i}"><span class="ico">${ICON[PERK_ICON[c.id]]}</span><b>${name}</b><em>${desc}</em><small>${t(c.rarity)} · ${foot}</small></button>`;
    }).join('')}`);
  }

  over(sim, result) {
    this.show(`
      <h2>${t('over')}</h2>
      ${result.newBest ? `<div class="new">${t('newBest')}</div>` : ''}
      <div class="score-big">${formatNumber(sim.score)}</div>
      <div class="stats"><div>${t('stage')}<b>${sim.stage}</b></div><div>${t('bestShot')}<b>${sim.bestShot}</b></div><div>${t('dust')}<b style="color:var(--lemon)">+${result.dust}</b></div></div>
      <button class="btn main" data-act="play">${t('restart')}</button>
      <div class="row"><button class="btn" data-act="lab">${t('lab')}</button><button class="btn" data-act="home">${t('home')}</button></div>`);
  }

  lab(save) {
    const items = Object.entries(LAB).map(([id, it]) => {
      const l = save.lab[id];
      const [name, desc] = list('labItem')[id];
      const full = l >= it.max;
      return `<div class="item"><p>${name} ${l}/${it.max}<small>${desc}</small></p><button class="btn" data-act="buy" data-arg="${id}" ${full || save.dust < it.cost(l) ? 'disabled' : ''}>${full ? t('max') : `${ICON.star} ${it.cost(l)}`}</button></div>`;
    }).join('');
    const themes = THEMES.map(({ id, stage }) => {
      const open = stage <= Math.max(1, save.bestStage);
      const c = THEME_LOOK[id].css;
      return `<div class="item"><span class="swatch" style="background:radial-gradient(${c.dot} 45%,${c.base} 48%)"></span><p>${list('themeName')[id]}${open ? '' : `<small>${t('locked', { n: stage })}</small>`}</p><button class="btn" data-act="theme" data-arg="${id}" ${!open || save.theme === id ? 'disabled' : ''}>${save.theme === id ? t('using') : t('use')}</button></div>`;
    }).join('');
    const top = this.el.screen.scrollTop;
    this.show(`<h2>${t('lab')}</h2><div class="stats"><div>${t('dust')}<b style="color:var(--lemon)">${ICON.star} ${save.dust.toLocaleString('en-US')}</b></div></div><p style="text-align:center">${t('labIntro')}</p><div class="list">${items}</div><h2>${t('themes')}</h2><div class="list">${themes}</div><button class="btn" data-act="home">${t('close')}</button>`);
    this.el.screen.scrollTop = top;
  }

  toggles(save) {
    const row = (k) => `<div class="item"><p>${t(k)}</p><button class="btn" data-act="toggle" data-arg="${k}" role="switch" aria-checked="${save[k]}" aria-label="${t(k)}" style="${save[k] ? '' : 'background:#4a3a72;color:#cbbcf0'}">${save[k] ? 'ON' : 'OFF'}</button></div>`;
    return ['sound', 'music', 'haptics', 'calm'].map(row).join('');
  }

  settings(save, version) {
    this.show(`<h2>${t('settings')}</h2><div class="list">${this.toggles(save)}<div class="item"><p>${t('language')}</p><button class="btn" data-act="lang">${getLang() === 'ko' ? '한국어' : 'English'}</button></div></div>
      <div class="row"><button class="btn" data-act="privacy">${t('privacy')}</button><button class="btn" data-act="licenses">${t('licenses')}</button></div>
      <button class="btn" data-act="home">${t('close')}</button><p style="text-align:center;opacity:.7">v${version}</p>`);
  }

  pause(save) {
    this.show(`<h2>${t('paused')}</h2><div class="list">${this.toggles(save)}</div><button class="btn main" data-act="resume">${t('resume')}</button><button class="btn" data-act="quit">${t('quit')}</button>`);
  }

  text(title, body) {
    this.show(`<h2>${title}</h2><div class="text"></div><button class="btn" data-act="settings">${t('close')}</button>`);
    this.el.screen.querySelector('.text').textContent = body;
  }
}

const PERK_ICON = {
  radius: 'blast', linger: 'clock', bolt: 'bolt', shard: 'shard', gold: 'star', combo: 'combo',
  tap: 'tap', gravity: 'gravity', bomb: 'bomb', echo: 'echo', crowd: 'crowd', heart: 'heart',
  storm: 'storm', meteor: 'meteor', hole: 'hole', jackpot: 'jackpot', relay: 'relay',
};

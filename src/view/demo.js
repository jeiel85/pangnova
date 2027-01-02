// A card acted out: a scrap of playfield that keeps throwing one bomb with the card in
// effect. Cards with nothing to throw are shown in raised pins instead.
import { Sim } from '../game/sim.js';
import { PATH } from './icons.js';
import { Stage } from './stage.js';
import { THEME_LOOK } from './themes.js';

const SIDE = 230;
const LOOP = 2.1;
const SHOW = {
  radius: { perks: { radius: 7 } },
  linger: { perks: { linger: 14 } },
  bolt: { first: ['bolt'] },
  shard: { first: ['shard'] },
  gold: { first: Array(6).fill('gold') },
  gravity: { perks: { gravity: 9 } },
  bomb: { first: ['bomb', 'bomb', 'bomb'] },
  echo: { perks: { echo: 10 } },
  crowd: { count: 27 },
  storm: { first: ['bolt', 'bolt', 'bolt'], count: 18 },
  meteor: { fusion: 'meteor' },
  hole: { fusion: 'hole' },
  jackpot: { first: Array(12).fill('gold') },
  tap: { pins: { text: '+1' } },
  combo: { pins: { text: '×2' } },
  heart: { pins: { path: PATH.heart } },
  relay: { pins: { path: PATH.again } },
  room: { count: 10 }, // no card: what a theme looks like
};

export class Demo {
  constructor(card, theme) {
    this.show = SHOW[card] ?? {};
    this.sim = new Sim({ aspect: 1, area: SIDE * SIDE, seed: 1 + Math.floor(Math.random() * 1e6) });
    Object.assign(this.sim.perks, this.show.perks);
    if (this.show.fusion) this.sim.fusions.add(this.show.fusion);
    this.stage = new Stage();
    this.stage.wave.cover(0, 0, this.sim.w, this.sim.h);
    this.stage.look = THEME_LOOK[theme];
    this.restart();
  }

  restart() {
    const { sim, show } = this;
    sim.startStage(1);
    Object.assign(sim, { surprise: null, time: 1e9 });
    sim.spec.target = Infinity;
    sim.orbs = show.pins ? [] : Array.from({ length: show.count ?? 12 }, (_, i) => sim.makeOrb(sim.spec, show.first?.[i] ?? 'normal'));
    for (const o of sim.orbs) o.birth = Math.random() * 0.4;
    this.stage.reset();
    const { pins } = show;
    this.stage.say(pins ? [{ ...pins, x: SIDE / 2, y: SIDE / 2, width: SIDE * 0.62, height: SIDE * 0.5 }] : []);
    this.t = 0;
  }

  update(dt) {
    const { sim, show } = this;
    const was = this.t;
    this.t += dt;
    if (this.t > LOOP) this.restart();
    if (was < 0.5 && this.t >= 0.5) {
      if (show.pins) this.stage.wave.kick(SIDE / 2, SIDE / 2, 50, 120);
      else {
        // Near the special orb if there is one, so the card shows its work at once.
        const aim = show.first ? sim.orbs[0] : { x: SIDE / 2, y: SIDE / 2 };
        sim.tap(SIDE / 2 + (aim.x - SIDE / 2) * 0.6, SIDE / 2 + (aim.y - SIDE / 2) * 0.6);
      }
    }
    sim.charge = 0; // never a fever in here
    sim.spawnT = Infinity;
    const steps = Math.max(1, Math.ceil(dt * 90));
    for (let i = 0; i < steps; i++) sim.step(dt / steps);
    for (const e of sim.events.splice(0)) this.stage.consume(e, sim);
    this.stage.update(dt, sim);
  }
}

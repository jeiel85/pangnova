// Formations: groups of orbs that keep a shape while the shape itself moves.
// A group only knows where each of its slots is; the simulation moves the orbs.
const TAU = Math.PI * 2;
const PAD = 16;

const shuffle = (list, rng) => {
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list;
};

// Deals orbs to n groups as evenly as possible.
const deal = (orbs, n) => {
  const hands = Array.from({ length: n }, () => []);
  orbs.forEach((o, i) => hands[i % n].push(o));
  return hands;
};

const seat = (group, orbs, place) => {
  orbs.forEach((o, i) => {
    o.group = group;
    o.slot = place(i);
    const p = group.slot(o);
    o.x = p.x;
    o.y = p.y;
  });
  return group;
};

const BUILD = {
  scatter: () => [],

  // Round clusters that drift inside their own cell of a grid.
  islands(orbs, { w, h, rng }) {
    const n = Math.max(6, Math.min(8, Math.round(orbs.length / 12)));
    const cols = w > h ? Math.ceil(n / 2) : 2;
    const rows = Math.ceil(n / cols);
    const cell = { w: w / cols, h: h / rows };
    return deal(orbs, n).map((hand, k) => {
      const home = { x: ((k % cols) + 0.5) * cell.w, y: (Math.floor(k / cols) + 0.5) * cell.h };
      const phase = rng() * TAU;
      const g = {
        t: phase,
        speed: 0.5 + rng() * 0.4,
        spin: rng() < 0.5 ? 0.5 : -0.5,
        slot(o) {
          const a = o.slot.a + this.t * this.spin;
          return {
            x: home.x + Math.sin(this.t) * cell.w * 0.1 + Math.cos(a) * o.slot.d,
            y: home.y + Math.cos(this.t * 0.8) * cell.h * 0.12 + Math.sin(a) * o.slot.d,
          };
        },
      };
      // Sunflower spacing keeps a cluster round for any number of orbs.
      return seat(g, hand, (i) => ({ a: i * 2.39996, d: 15 * Math.sqrt(i + 0.3) }));
    });
  },

  // Two broken ellipses that turn against each other.
  rings(orbs, { w, h }) {
    const parts = [[2, 0.2, 0.26, 0.62], [5, 0.455, -0.16, 0.6]].flatMap(([n, size, speed, fill]) =>
      Array.from({ length: n }, (_, k) => ({ size, speed, from: (k / n) * TAU, span: (TAU / n) * fill })));
    return deal(orbs, parts.length).map((hand, k) => {
      const { size, speed, from, span } = parts[k];
      const g = {
        t: from,
        speed,
        slot(o) {
          const a = o.slot.a + this.t;
          const m = 1 + o.slot.m;
          return { x: w / 2 + Math.cos(a) * w * size * m, y: h / 2 + Math.sin(a) * h * size * m };
        },
      };
      return seat(g, hand, (i) => ({ a: (i / hand.length) * span, m: i % 2 ? 0.05 : -0.05 }));
    });
  },

  // Convoys that run in opposite directions and wrap around.
  lanes(orbs, { w, h, rng }) {
    const n = Math.max(4, Math.min(5, Math.round(h / 155)));
    const per = w > h ? 3 : 2;
    const span = w + PAD * 2;
    const lead = Array.from({ length: n }, () => ({ t: rng() * span, speed: 26 + rng() * 22 }));
    return deal(orbs, n * per).map((hand, k) => {
      const row = Math.floor(k / per);
      const y = ((row + 0.5) / n) * h;
      const g = {
        t: lead[row].t + ((k % per) / per) * span,
        speed: (row % 2 ? -1 : 1) * lead[row].speed,
        slot(o) {
          const x = ((((o.slot.x + this.t) % span) + span) % span) - PAD;
          // Crossing the edge must jump, not glide back over the field.
          if (Math.abs(x - o.x) > w / 2) o.x = x;
          return { x, y: y + o.slot.y };
        },
      };
      return seat(g, hand, (i) => ({ x: ((i / hand.length) * span * 0.5) / per, y: ((i % 3) - 1) * 17 }));
    });
  },

  // Four blades that sweep around the centre, each broken in two.
  wheel(orbs, { w, h }) {
    const n = 4;
    return deal(orbs, n * 2).map((hand, k) => {
      const outer = k % 2;
      const g = {
        t: (Math.floor(k / 2) / n) * TAU + (outer ? 0.45 : 0),
        speed: outer ? 0.2 : -0.24,
        slot(o) {
          const c = Math.cos(this.t);
          const q = Math.sin(this.t);
          return { x: w / 2 + c * w * o.slot.d + q * o.slot.s, y: h / 2 + q * h * o.slot.d - c * o.slot.s };
        },
      };
      const [from, to] = outer ? [0.34, 0.46] : [0.13, 0.22];
      return seat(g, hand, (i) => ({ d: from + ((to - from) * i) / Math.max(1, hand.length - 1), s: ((i % 3) - 1) * 18 }));
    });
  },
};

export const arrange = (layout, orbs, world) => BUILD[layout](shuffle([...orbs], world.rng), world);

export function stepGroups(groups, dt) {
  for (const g of groups) g.t += g.speed * dt;
}

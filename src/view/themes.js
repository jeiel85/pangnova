export const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);

// A theme is a room: what the pins are made of and how the lamps are set.
//   pin / letter  colour of the pins and of raised lettering
//   gap           what shows between the pins
//   amb / key     room light and the lamp at the upper left
//   fever         the same room with every light on
//   bulb          1: lettering is lit from inside, 0: it is painted on
const room = (o) => ({
  pin: rgb(o.pin), letter: rgb(o.letter), gap: rgb(o.gap), amb: o.amb, key: o.key,
  fever: { amb: o.feverAmb, key: o.feverKey, gap: rgb(o.feverGap), letter: rgb(o.feverLetter) },
  candy: o.candy.map(rgb), gauge: rgb(o.gauge), bulb: o.bulb ?? 1,
});

export const THEME_LOOK = {
  night: room({
    pin: '#b9a6ff', letter: '#ff9d2e', gap: '#07041a', amb: [0.050, 0.038, 0.125], key: [0.125, 0.10, 0.26],
    feverAmb: [0.78, 0.66, 0.92], feverKey: [0.55, 0.50, 0.55], feverGap: '#8a5cc4', feverLetter: '#ff1f6b',
    candy: ['#ff3d62', '#ff8a1c', '#22d98c', '#1fb0ff', '#a860ff'], gauge: '#ff5aa0',
  }),
  comic: room({
    pin: '#ffc21a', letter: '#1c1030', gap: '#8a3a00', amb: [0.98, 0.95, 0.80], key: [0.62, 0.58, 0.50], bulb: 0,
    feverAmb: [1.9, 1.55, 1.3], feverKey: [0.8, 0.6, 0.5], feverGap: '#ff5a2a', feverLetter: '#d4002a',
    candy: ['#ff1f4b', '#ffffff', '#00a86b', '#1276ff', '#8a2cf0'], gauge: '#ff2f5a',
  }),
  soda: room({
    pin: '#8ff5e6', letter: '#ffd23a', gap: '#01292c', amb: [0.12, 0.25, 0.26], key: [0.34, 0.50, 0.48],
    feverAmb: [0.34, 0.58, 0.56], feverKey: [0.42, 0.50, 0.48], feverGap: '#0f8f88', feverLetter: '#ff1f66',
    candy: ['#ff4f86', '#ffa01f', '#d3f04a', '#6fdcff', '#ffffff'], gauge: '#ffe14a',
  }),
  lava: room({
    pin: '#6b5a60', letter: '#ffb02e', gap: '#ff3a08', amb: [0.17, 0.09, 0.08], key: [0.34, 0.26, 0.24],
    feverAmb: [0.95, 0.55, 0.30], feverKey: [0.6, 0.4, 0.25], feverGap: '#ffb020', feverLetter: '#fff6d8',
    candy: ['#ff2f26', '#ff9500', '#ffd60a', '#ff66ac', '#f7f0e4'], gauge: '#ffb020',
  }),
};
export const GOLD = rgb('#ffc62e');
export const WHITE = [1, 1, 1];
export const STEEL = rgb('#b4bfd6');
export const EMBER = rgb('#ff7a1c');
export const WATER = rgb('#4aa8ff');
export const ICE = rgb('#9fe6ff');

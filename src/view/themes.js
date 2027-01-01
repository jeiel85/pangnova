export const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);

// A theme is a room: what the pins are made of and how the lamps are set.
//   pin / letter  colour of the pins and of raised lettering
//   gap           what shows between the pins
//   amb / key     room light and the lamp at the upper left
//   fever         the same room with every light on
const room = (o) => ({
  pin: rgb(o.pin), letter: rgb(o.letter), gap: rgb(o.gap), amb: o.amb, key: o.key,
  fever: { amb: o.feverAmb, key: o.feverKey, gap: rgb(o.feverGap) },
  candy: o.candy.map(rgb), gauge: rgb(o.gauge), css: o.css,
});

export const THEME_LOOK = {
  night: room({
    pin: '#b9a6ff', letter: '#fff3c9', gap: '#07041a', amb: [0.050, 0.038, 0.125], key: [0.125, 0.10, 0.26],
    feverAmb: [0.78, 0.66, 0.92], feverKey: [0.55, 0.50, 0.55], feverGap: '#8a5cc4',
    candy: ['#ff3d62', '#ff8a1c', '#22d98c', '#1fb0ff', '#a860ff'], gauge: '#ff5aa0', css: { base: '#0d0726', dot: '#4a3a9c' },
  }),
  comic: room({
    pin: '#fff0d2', letter: '#ff4a3a', gap: '#8f5b2c', amb: [0.50, 0.45, 0.38], key: [0.42, 0.40, 0.34],
    feverAmb: [0.98, 0.88, 0.62], feverKey: [0.5, 0.45, 0.3], feverGap: '#e0a040',
    candy: ['#ef2440', '#ff7300', '#0fa863', '#0a7ee0', '#8434f5'], gauge: '#ff5a2a', css: { base: '#8f5b2c', dot: '#ffe9c2' },
  }),
  soda: room({
    pin: '#8ff5e6', letter: '#ffffff', gap: '#01292c', amb: [0.12, 0.25, 0.26], key: [0.34, 0.50, 0.48],
    feverAmb: [0.72, 0.96, 0.92], feverKey: [0.5, 0.55, 0.52], feverGap: '#2fb5a8',
    candy: ['#ff4f86', '#ffa01f', '#d3f04a', '#6fdcff', '#ffffff'], gauge: '#ffe14a', css: { base: '#01292c', dot: '#2fb5a8' },
  }),
  lava: room({
    pin: '#6b5a60', letter: '#ffd27a', gap: '#ff3a08', amb: [0.17, 0.09, 0.08], key: [0.34, 0.26, 0.24],
    feverAmb: [0.95, 0.55, 0.30], feverKey: [0.6, 0.4, 0.25], feverGap: '#ffb020',
    candy: ['#ff2f26', '#ff9500', '#ffd60a', '#ff66ac', '#f7f0e4'], gauge: '#ffb020', css: { base: '#8f1a04', dot: '#3a2c30' },
  }),
};
export const GOLD = rgb('#ffc62e');
export const WHITE = [1, 1, 1];
export const STEEL = rgb('#b4bfd6');
export const EMBER = rgb('#ff7a1c');
export const WATER = rgb('#4aa8ff');
export const ICE = rgb('#9fe6ff');

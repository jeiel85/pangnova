const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
const theme = (base, base2, dot1, hot, ink, candy) => ({
  base: rgb(base), base2: rgb(base2), dot1: rgb(dot1), hot: rgb(hot), ink: rgb(ink),
  candy: candy.map(rgb), css: { base, dot: dot1 },
});

export const THEME_LOOK = {
  night: theme('#1d1440', '#2a1858', '#37237a', '#ff3d77', '#120a2b', ['#ff4d6d', '#ff8a1f', '#2fd98a', '#29b8ff', '#b46bff']),
  comic: theme('#fff1cf', '#ffe3a8', '#ffcb6b', '#ff5436', '#1b1420', ['#f2334b', '#ff7a00', '#12a865', '#0b86e0', '#8a3ffc']),
  soda: theme('#00666b', '#00868a', '#0ea3a3', '#ffe14a', '#04282c', ['#ff5d8f', '#ffa62b', '#c8f560', '#8be9ff', '#ffffff']),
  lava: theme('#2b0710', '#4a0d12', '#731a17', '#ffae00', '#190409', ['#ff3b30', '#ff9500', '#ffd60a', '#ff6fae', '#f5f0e6']),
};
export const GOLD = rgb('#ffd21f');
export const WHITE = [1, 1, 1];
export const STEEL = rgb('#aab4c8');
export const COAL = rgb('#3a3350');
export const WATER = rgb('#2f6bff');
export const ICE = rgb('#bff3ff');

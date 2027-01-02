// The few signs the interface needs. PATH entries are also drawn with pins, so they are solid.
export const PATH = {
  heart: 'M12 21.500C5 16 1.500 12.500 1.500 8A5.500 5.500 0 0 1 12 5.500 5.500 5.500 0 0 1 22.500 8c0 4.500-3.500 8-10.500 13.500z',
  star: 'M12 1.200 15.100 8.300 22.800 9 17 14.100 18.700 21.700 12 17.700 5.300 21.700 7 14.100 1.200 9 8.900 8.300z',
  pause: 'M5 4h5v16H5zM14 4h5v16h-5z',
  again: 'M12 2.500A9.500 9.500 0 1 0 21.500 12h-4.300A5.200 5.200 0 1 1 12 6.800V11l8-6.300L12-1.500z',
};
export const ICON = Object.fromEntries(
  Object.entries(PATH).map(([k, d]) => [k, `<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="${d}"/></svg>`]),
);

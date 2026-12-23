const svg = (body) => `<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">${body}</svg>`;
const star = (n, r1, r2, c = 12) => {
  const pts = [];
  for (let i = 0; i < n * 2; i++) {
    const a = (i * Math.PI) / n - Math.PI / 2;
    const r = i % 2 ? r2 : r1;
    pts.push(`${(c + Math.cos(a) * r).toFixed(1)},${(c + Math.sin(a) * r).toFixed(1)}`);
  }
  return pts.join(' ');
};
const line = 'fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"';

export const ICON = {
  blast: svg(`<polygon points="${star(10, 11.5, 7.6)}"/>`),
  clock: svg(`<g ${line}><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.5 2.5"/></g>`),
  bolt: svg('<path d="M14 1 4 14h6l-1 9 11-14h-7z"/>'),
  shard: svg(`<polygon points="${star(4, 11.5, 3.6)}"/><circle cx="4" cy="4" r="2"/><circle cx="20" cy="4" r="2"/><circle cx="4" cy="20" r="2"/><circle cx="20" cy="20" r="2"/>`),
  star: svg(`<polygon points="${star(5, 11.5, 5.2, 12)}"/>`),
  combo: svg(`<path ${line} d="M3 18 9 11l4 4 8-10M15 5h6v6"/>`),
  tap: svg(`<circle cx="12" cy="12" r="4.5"/><g ${line}><path d="M12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.2 1.2M17.8 17.8 19 19M5 19l1.2-1.2M17.8 6.2 19 5"/></g>`),
  gravity: svg(`<circle cx="12" cy="12" r="3"/><path ${line} d="M12 3a9 9 0 0 1 9 9M12 21a9 9 0 0 1-9-9M6.5 6.5A8 8 0 0 0 5 9M17.500 17.500A8 8 0 0 0 19 15"/>`),
  bomb: svg(`<circle cx="10" cy="14.500" r="8"/><path ${line} d="M15 9l3-3c1-1 2.500-1 3.500 0"/>`),
  echo: svg(`<g ${line}><circle cx="12" cy="12" r="3"/><circle cx="12" cy="12" r="9.500"/></g>`),
  crowd: svg('<circle cx="7" cy="8" r="4"/><circle cx="17" cy="7" r="4.500"/><circle cx="12" cy="16.500" r="5"/><circle cx="4" cy="17" r="2.500"/><circle cx="20.500" cy="16" r="2.500"/>'),
  heart: svg('<path d="M12 21.500C5 16 1.500 12.500 1.500 8A5.500 5.500 0 0 1 12 5.500 5.500 5.500 0 0 1 22.500 8c0 4.500-3.500 8-10.500 13.500z"/>'),
  pause: svg('<rect x="5" y="4" width="5" height="16" rx="1.500"/><rect x="14" y="4" width="5" height="16" rx="1.500"/>'),
};

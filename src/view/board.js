// Writes words into the pin bed: text is drawn on a tiny canvas with one pixel per spring.
export class Board {
  constructor() {
    this.canvas = document.createElement('canvas');
    this.g = this.canvas.getContext('2d', { willReadFrequently: true });
    this.key = '';
  }

  // lines: [{ text, x, y, width, height }] in world units; each is fitted into its box.
  write(wave, lines) {
    const key = JSON.stringify([wave.w, wave.h, wave.x, wave.y, lines]);
    if (key === this.key) return;
    this.key = key;
    wave.letter.fill(0);
    if (!lines.length) return;
    const { canvas, g } = this;
    if (canvas.width !== wave.w || canvas.height !== wave.h) { canvas.width = wave.w; canvas.height = wave.h; }
    g.clearRect(0, 0, wave.w, wave.h);
    g.textAlign = 'center';
    g.textBaseline = 'alphabetic';
    g.fillStyle = '#fff';
    let top = wave.h;
    let bottom = 0;
    for (const { text, x, y, width, height } of lines) {
      const probe = 100;
      g.font = `${probe}px "Black Han Sans", sans-serif`;
      const m = g.measureText(text);
      const tall = m.actualBoundingBoxAscent + m.actualBoundingBoxDescent;
      const size = probe * Math.min(width / wave.cell / m.width, height / wave.cell / tall);
      g.font = `${size}px "Black Han Sans", sans-serif`;
      const k = size / probe;
      const cx = (x - wave.x) / wave.cell + 0.5;
      const cy = (y - wave.y) / wave.cell + 0.5;
      g.fillText(text, cx, cy + ((m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2) * k);
      top = Math.min(top, Math.floor(cy - (tall * k) / 2) - 2);
      bottom = Math.max(bottom, Math.ceil(cy + (tall * k) / 2) + 2);
    }
    top = Math.max(0, top);
    bottom = Math.min(wave.h, bottom);
    if (bottom <= top) return;
    const { data } = g.getImageData(0, top, wave.w, bottom - top);
    for (let i = 0, k = top * wave.w; i < data.length; i += 4, k++) wave.letter[k] = data[i + 3] / 255;
  }
}

// Writes words into the pin bed: text is drawn on a tiny canvas with one pixel per spring.
// Hangul packs several strokes into one syllable, so it gets the thinner face.
const face = (text) => (/[가-힣]/.test(text) ? 'Text, sans-serif' : 'Display, sans-serif');

export class Board {
  constructor() {
    this.canvas = document.createElement('canvas');
    this.g = this.canvas.getContext('2d', { willReadFrequently: true });
    this.key = '';
  }

  // lines: [{ text | path, x, y, width, height }] in world units, each fitted into its box.
  // `path` is SVG path data on a 24 x 24 field.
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
    for (const { text, path, x, y, width, height } of lines) {
      const cx = (x - wave.x) / wave.cell + 0.5;
      const cy = (y - wave.y) / wave.cell + 0.5;
      if (path) {
        const k = Math.min(width, height) / wave.cell / 24;
        g.setTransform(k, 0, 0, k, cx - 12 * k, cy - 12 * k);
        g.fill(new Path2D(path));
        g.setTransform(1, 0, 0, 1, 0, 0);
        continue;
      }
      const probe = 100;
      const font = face(text);
      g.font = `${probe}px ${font}`;
      const m = g.measureText(text);
      const tall = m.actualBoundingBoxAscent + m.actualBoundingBoxDescent;
      const size = probe * Math.min(width / wave.cell / m.width, height / wave.cell / tall);
      g.font = `${size}px ${font}`;
      g.fillText(text, cx, cy + ((m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2) * (size / probe));
    }
    const { data } = g.getImageData(0, 0, wave.w, wave.h);
    for (let i = 0, k = 0; i < data.length; i += 4, k++) wave.letter[k] = data[i + 3] / 255;
  }
}

// 基準の服の写真：縮小して、雑誌のトーン（彩度を少し落とし、暖かく、粒子）にそろえる。端末の中だけで処理
import { COLORS } from './parts.js';

function load(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('画像を読み込めませんでした'));
    img.src = src;
  });
}

function nearestColor([r, g, b]) {
  let best = COLORS[0];
  let bd = Infinity;
  for (const c of COLORS) {
    const n = parseInt(c.hex.slice(1), 16);
    const cr = (n >> 16) & 255;
    const cg = (n >> 8) & 255;
    const cb = n & 255;
    const d = 0.3 * (r - cr) ** 2 + 0.59 * (g - cg) ** 2 + 0.11 * (b - cb) ** 2;
    if (d < bd) { bd = d; best = c; }
  }
  return best;
}

export async function processPhoto(file, max = 900) {
  const url = URL.createObjectURL(file);
  try {
    const img = await load(url);
    const s = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
    const w = Math.round(img.naturalWidth * s);
    const h = Math.round(img.naturalHeight * s);
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const ctx = c.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(img, 0, 0, w, h);
    const data = ctx.getImageData(0, 0, w, h);
    const d = data.data;
    // 中央の色（服の色の目安）
    let sr = 0; let sg = 0; let sb = 0; let n = 0;
    const x0 = Math.floor(w * 0.3); const x1 = Math.floor(w * 0.7);
    const y0 = Math.floor(h * 0.3); const y1 = Math.floor(h * 0.7);
    for (let y = y0; y < y1; y += 2) {
      for (let x = x0; x < x1; x += 2) {
        const i = (y * w + x) * 4;
        sr += d[i]; sg += d[i + 1]; sb += d[i + 2]; n++;
      }
    }
    const avg = n ? [sr / n, sg / n, sb / n] : [238, 236, 231];
    // トーン：彩度 -25%、わずかに暖かく、コントラストを少し上げ、粒子をのせる
    for (let i = 0; i < d.length; i += 4) {
      const r = d[i]; const g = d[i + 1]; const b = d[i + 2];
      const l = 0.299 * r + 0.587 * g + 0.114 * b;
      const noise = (Math.random() - 0.5) * 14;
      const f = (v, warm) => Math.max(0, Math.min(255, ((l + (v - l) * 0.75 - 128) * 1.06 + 128) + warm + noise));
      d[i] = f(r, 4);
      d[i + 1] = f(g, 1.5);
      d[i + 2] = f(b, -3);
    }
    ctx.putImageData(data, 0, 0);
    const color = nearestColor(avg);
    return { dataUrl: c.toDataURL('image/jpeg', 0.82), color: color.hex, colorName: color.name };
  } finally {
    URL.revokeObjectURL(url);
  }
}

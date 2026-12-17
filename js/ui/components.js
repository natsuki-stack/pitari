// 画面で使う部品（アイコン・布の写真・メジャーの目盛り・シルエットのアイコン・トースト）
import { KINDS, PARTS, COLORS } from '../parts.js';
import { store } from '../store.js';

export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const safeUrl = (u) => (/^https?:\/\//i.test(u || '') ? u : '');
// 商品の写真：自分でつけた写真（端末の中）か、取り込んだ商品の画像（ブランドのサイトの画像を表示するだけ）
// colorIdx：色ごとの画像があれば、その色の画像
export function photoOf(c, colorIdx = 0) {
  if (!c) return null;
  if (typeof c.photo === 'string' && c.photo.startsWith('data:image/')) return { src: c.photo, own: true };
  const col = Array.isArray(c.colors) ? c.colors[colorIdx] || c.colors[0] : null;
  const url = col?.image || c.image;
  return /^https:\/\//i.test(url || '') ? { src: url, own: false } : null;
}
// 取り込んだ画像は、表示する大きさに合わせて小さく取り寄せる（Shopify の画像は ?width= で縮められる）
export function sizedPhoto(src, width) {
  if (!/^https:\/\/cdn\.shopify\.com\//i.test(src || '')) return src;
  try {
    const u = new URL(src);
    u.searchParams.set('width', String(width));
    return u.href;
  } catch {
    return src;
  }
}
// 一覧や結果に出す写真（<img>）。取り込んだ画像はリンク元を伝えない設定で読む
export function photoImg(c, { width = 240, cls = '', alt = '', colorIdx = 0 } = {}) {
  const ph = photoOf(c, colorIdx);
  if (!ph) return '';
  const src = ph.own ? ph.src : sizedPhoto(ph.src, width);
  return `<img class="${cls}" src="${esc(src)}" alt="${esc(alt)}" loading="lazy" decoding="async"${ph.own ? '' : ' referrerpolicy="no-referrer"'}>`;
}
// 値段（円）
export const yen = (n) => (Number.isFinite(n) ? `¥${Math.round(n).toLocaleString('ja-JP')}` : '');

// ---- アイコン（24×24、線の太さ1.5、角は四角） ----
const PATHS = {
  home: '<path d="M4 10.5 12 4l8 6.5V20h-5.5v-6h-5v6H4z"/>',
  hanger: '<path d="M10 7.2A2 2 0 1 1 12 9.2v1.3m0 0 8 5.3c.8.5.4 1.7-.5 1.7h-15c-.9 0-1.3-1.2-.5-1.7z"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  clock: '<circle cx="12" cy="12" r="8"/><path d="M12 8v4.5l3 2"/>',
  user: '<circle cx="12" cy="8" r="3.5"/><path d="M5 20c.9-3.6 3.6-5.5 7-5.5s6.1 1.9 7 5.5"/>',
  back: '<path d="M15 5 8 12l7 7"/>',
  next: '<path d="M9 5l7 7-7 7"/>',
  close: '<path d="M6 6l12 12M18 6 6 18"/>',
  paste: '<path d="M9 4h6v3H9zM8 5.5H5V20h14V5.5h-3M8.5 11h7M8.5 15h4.5"/>',
  camera: '<path d="M4 8h4l1.5-2h5L16 8h4v11H4z"/><circle cx="12" cy="13.5" r="3.5"/>',
  image: '<path d="M4 5h16v14H4zM4 16l5-5 4 4 2-2 5 5"/><circle cx="15.5" cy="9.5" r="1.5"/>',
  share: '<path d="M12 4v11M8 8l4-4 4 4M5 12v8h14v-8"/>',
  download: '<path d="M12 4v11M8 11l4 4 4-4M5 20h14"/>',
  trash: '<path d="M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13"/>',
  edit: '<path d="M4 20h4L19 9l-4-4L4 16zM13 7l4 4"/>',
  rotate: '<path d="M20 12a8 8 0 1 1-2.3-5.6M20 4v5h-5"/>',
  ruler: '<path d="M3 15 15 3l6 6L9 21zM7 11l2 2M10 8l2 2M13 5l2 2"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
  minus: '<path d="M5 12h14"/>',
  poster: '<path d="M5 3h14v18H5zM8 7h8M8 17h5"/><path d="M8 10h8v4H8z"/>',
  bag: '<path d="M5 8h14l-1 12H6zM9 8V6a3 3 0 0 1 6 0v2"/>',
  body: '<circle cx="12" cy="4.8" r="2.2"/><path d="M8 21v-8.5C8 9.9 9.6 8.6 12 8.6s4 1.3 4 3.9V21M8 13l-2.6 5M16 13l2.6 5M12 15v6"/>',
  scan: '<path d="M4 8V4h4M16 4h4v4M20 16v4h-4M8 20H4v-4M8 9.5h8M8 12.5h8M8 15.5h5"/>',
};
export const icon = (name, cls = 'i') => `<svg class="${cls}" viewBox="0 0 24 24" aria-hidden="true">${PATHS[name] || ''}</svg>`;

export const crops = () => '<div class="crops" aria-hidden="true"><i></i><i></i><i></i><i></i></div>';

// ---- 日付・番号 ----
export const no = (n) => `No.${String(n || 0).padStart(3, '0')}`;
export function ymd(ts, sep = '.') {
  const d = new Date(ts || Date.now());
  return [d.getFullYear(), String(d.getMonth() + 1).padStart(2, '0'), String(d.getDate()).padStart(2, '0')].join(sep);
}
export function md(ts) {
  const d = new Date(ts || Date.now());
  return `${d.getMonth() + 1}/${d.getDate()}`;
}
export const stars = (n) => `${'★'.repeat(n || 0)}<s>${'★'.repeat(3 - (n || 0))}</s>`;

// ---- 布の写真（白黒の写真に、服の色をのせる） ----
const fabricCache = new Map();
const imgCache = new Map();

export function loadImage(src) {
  if (imgCache.has(src)) return imgCache.get(src);
  const p = new Promise((resolve, reject) => {
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('画像を読み込めませんでした'));
    img.src = src;
  });
  imgCache.set(src, p);
  return p;
}

const hexRgb = (hex) => {
  const n = parseInt(String(hex || '#EEECE7').slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};

export const fabricOf = (kind) => KINDS[kind]?.fabric || 'oxford';
export const defaultColor = '#EEECE7';
export const colorName = (hex) => COLORS.find((c) => c.hex.toLowerCase() === String(hex).toLowerCase())?.name || '';

export function luminance(hex) {
  const [r, g, b] = hexRgb(hex).map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export async function tintedFabric(fabric, hex = defaultColor, size = 480) {
  const key = `${fabric}|${hex}|${size}`;
  if (fabricCache.has(key)) return fabricCache.get(key);
  const p = (async () => {
    const img = await loadImage(`assets/img/fabric-${fabric}.jpg`);
    const c = document.createElement('canvas');
    c.width = size; c.height = size;
    const ctx = c.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(img, 0, 0, size, size);
    const data = ctx.getImageData(0, 0, size, size);
    const d = data.data;
    const [r, g, b] = hexRgb(hex);
    for (let i = 0; i < d.length; i += 4) {
      const t = d[i] / 255;
      const k = 0.55 + 0.6 * t;
      const add = (t - 0.78) * 40;
      d[i] = Math.min(255, r * k + add);
      d[i + 1] = Math.min(255, g * k + add);
      d[i + 2] = Math.min(255, b * k + add);
    }
    ctx.putImageData(data, 0, 0);
    return c.toDataURL('image/jpeg', 0.84);
  })();
  fabricCache.set(key, p);
  return p;
}

// 画像を後から読み込む：data-fabric / data-color / data-ref を持つ要素に背景をつける
export function hydrate(root) {
  root.querySelectorAll('[data-fabric]').forEach(async (el) => {
    try {
      const ref = el.dataset.ref ? store.refs.find((r) => r.id === el.dataset.ref) : null;
      const url = ref?.photo || (await tintedFabric(el.dataset.fabric, el.dataset.color || defaultColor, Number(el.dataset.size) || 480));
      el.style.backgroundImage = `url("${url}")`;
      el.classList.add('loaded', 'filled');
    } catch { /* 画像がなくても文字は読める */ }
  });
}

export function fabricAttrs({ kind, color, ref, size }) {
  return `data-fabric="${esc(fabricOf(kind))}" data-color="${esc(color || defaultColor)}"${ref ? ` data-ref="${esc(ref)}"` : ''}${size ? ` data-size="${size}"` : ''} style="background-color:${esc(color || defaultColor)}"`;
}

// ---- メジャーの目盛り（差の表示） ----
// 中央が目標、黄色の帯が許せる範囲、三角が商品の値。表示の幅は ±3×許せる範囲
export function ruler(key, d) {
  const tol = PARTS[key].tol;
  const span = tol * 3;
  const x = Math.max(3, Math.min(97, 50 + (d / span) * 50));
  const band = (tol / span) * 50;
  let ticks = '';
  for (let k = -6; k <= 6; k++) {
    const tx = 50 + k * (50 / 6);
    const h = k === 0 ? 11 : k % 2 === 0 ? 7 : 4;
    ticks += `<line class="tk${k === 0 ? ' c' : ''}" x1="${tx}" y1="0" x2="${tx}" y2="${h}"/>`;
  }
  return `<svg class="ruler" viewBox="0 0 100 18" preserveAspectRatio="none" aria-hidden="true"><rect class="band" x="${50 - band}" y="0" width="${band * 2}" height="18"/>${ticks}<path class="mk" d="M${x - 4.5} 18 L${x} 9 L${x + 4.5} 18 Z"/></svg>`;
}

// ---- シルエットのアイコン ----
// サイズ感：同じ体に、幅のちがうトップスを着せる
export function fitIcon(level) {
  const w = 13 + level * 3.2;
  const sh = 12 + level * 3;
  const len = 26 + level * 1.5;
  const drop = level * 1.4;
  const cx = 30;
  const top = 9;
  const pts = [
    [cx - 5, top], [cx - sh, top + 3 + drop], [cx - sh - 6, top + 13 + drop], [cx - w + 0.5, top + 16 + drop * 0.6],
    [cx - w, top + len], [cx + w, top + len], [cx + w - 0.5, top + 16 + drop * 0.6], [cx + sh + 6, top + 13 + drop], [cx + sh, top + 3 + drop], [cx + 5, top],
  ];
  const d = 'M' + pts.map((p) => p.map((v) => v.toFixed(1)).join(' ')).join(' L') + ' Z';
  return `<svg viewBox="0 0 60 48" aria-hidden="true"><path class="sil-body" d="M24 12 Q30 6 36 12 L38 46 L22 46 Z"/><path class="sil-g" d="${d}"/></svg>`;
}

// ライン：上と下の服の形で、I・A・Y の形を見せる
export function lineIcon(line) {
  const shapes = {
    I: { top: 'M15 6 L25 6 L26 26 L14 26 Z', bottom: 'M14.5 27 L25.5 27 L25 54 L15 54 Z' },
    A: { top: 'M16 6 L24 6 L25 22 L15 22 Z', bottom: 'M15 23 L25 23 L33 54 L7 54 Z' },
    Y: { top: 'M8 6 L32 6 L30 28 L10 28 Z', bottom: 'M15.5 29 L24.5 29 L23 54 L17 54 Z' },
    none: { top: 'M14 6 L26 6 L27 26 L13 26 Z', bottom: 'M14 27 L26 27 L27 54 L13 54 Z' },
  }[line || 'none'];
  return `<svg viewBox="0 0 40 58" aria-hidden="true"><path class="sil-g" d="${shapes.top}"/><path class="sil-g" d="${shapes.bottom}"${line ? '' : ' stroke-dasharray="2 2"'}/></svg>`;
}

// ---- トースト ----
let toastTimer;
export function toast(msg) {
  const el = document.getElementById('toast');
  if (!el) return;
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 2400);
}

// 数を数え上げる動き（判定結果の点数）
export function countUp(el, to, ms = 600) {
  if (!el) return;
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) { el.textContent = to; return; }
  const start = performance.now();
  const step = (t) => {
    const k = Math.min(1, (t - start) / ms);
    el.textContent = Math.round(to * (1 - (1 - k) ** 3));
    if (k < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

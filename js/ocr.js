// 写真（スクショ）から文字を読む（機能一覧 2-9）
// 端末の中で動く文字認識（Tesseract.js・日本語の学習データ）を使う。写真はどこにも送らない。
// ファイル（約6MB）は初めて使ったときに読み込み、そのあとは端末に保存される。
import { EMBEDDED } from './nav.js';

// 同梱のファイル。claude.ai のお試し表示だけは同梱のファイルがないため、公開されている配布元（jsDelivr）から同じ版を読む
const LOCAL = new URL('../vendor/tesseract/', import.meta.url).href;
const CDN = {
  lib: 'https://cdn.jsdelivr.net/npm/tesseract.js@7.0.0/dist/',
  core: 'https://cdn.jsdelivr.net/npm/tesseract.js-core@7.0.0/',
  lang: 'https://cdn.jsdelivr.net/npm/@tesseract.js-data/jpn@1.0.0/4.0.0_best_int',
};

// WebAssembly の SIMD が使えるか（使えれば速い版を読む）
const SIMD = (() => {
  try {
    return WebAssembly.validate(new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0, 1, 5, 1, 96, 0, 1, 123, 3, 2, 1, 0, 10, 10, 1, 8, 0, 65, 0, 253, 15, 253, 98, 11]));
  } catch {
    return false;
  }
})();

let libPromise = null;
function loadLib(src) {
  if (globalThis.Tesseract) return Promise.resolve(globalThis.Tesseract);
  libPromise ||= new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = src;
    s.async = true;
    s.onload = () => (globalThis.Tesseract ? resolve(globalThis.Tesseract) : reject(new Error('ocr-lib')));
    s.onerror = () => {
      libPromise = null;
      s.remove();
      reject(new Error('ocr-lib'));
    };
    document.head.appendChild(s);
  });
  return libPromise;
}

function loadImage(url) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('image'));
    img.src = url;
  });
}

// 読みやすい大きさにして灰色にする。暗い画面（ダークモード）のスクショは白黒を反転する
export async function prepareImage(file) {
  const url = URL.createObjectURL(file);
  try {
    const img = await loadImage(url);
    const w = img.naturalWidth;
    const h = img.naturalHeight;
    if (!w || !h) throw new Error('image');
    const long = Math.max(w, h);
    let sc = 1;
    if (long > 2800) sc = 2800 / long; // カメラの大きな写真は縮める
    else if (w < 900) sc = Math.min(2, 1100 / w); // 小さなスクショは大きくする
    const W = Math.round(w * sc);
    const H = Math.round(h * sc);
    const c = document.createElement('canvas');
    c.width = W;
    c.height = H;
    const ctx = c.getContext('2d', { willReadFrequently: true });
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, 0, 0, W, H);
    const data = ctx.getImageData(0, 0, W, H);
    const p = data.data;
    let sum = 0;
    let n = 0;
    for (let i = 0; i < p.length; i += 16) {
      sum += 0.299 * p[i] + 0.587 * p[i + 1] + 0.114 * p[i + 2];
      n++;
    }
    const invert = sum / n < 110;
    for (let i = 0; i < p.length; i += 4) {
      let v = 0.299 * p[i] + 0.587 * p[i + 1] + 0.114 * p[i + 2];
      if (invert) v = 255 - v;
      p[i] = p[i + 1] = p[i + 2] = v;
    }
    ctx.putImageData(data, 0, 0);
    return { canvas: c, width: W, height: H, inverted: invert };
  } finally {
    URL.revokeObjectURL(url);
  }
}

/**
 * 写真の文字を読む。onProgress({ step: 'load' | 'read', progress: 0〜1 })。signal で途中でやめられる。
 * 読めた文字（行ごとに改行）を返す。
 */
export async function readImageText(file, { onProgress, signal } = {}) {
  const libSrc = EMBEDDED ? `${CDN.lib}tesseract.min.js` : `${LOCAL}tesseract.min.js`;
  const T = await loadLib(libSrc);
  if (signal?.aborted) throw new DOMException('中止しました', 'AbortError');
  const prep = await prepareImage(file);
  onProgress?.({ step: 'load', progress: 0 });
  const coreFile = SIMD ? 'tesseract-core-simd-lstm.wasm.js' : 'tesseract-core-lstm.wasm.js';
  const worker = await T.createWorker('jpn', 1, {
    workerPath: EMBEDDED ? `${CDN.lib}worker.min.js` : `${LOCAL}worker.min.js`,
    corePath: EMBEDDED ? `${CDN.core}${coreFile}` : `${LOCAL}${coreFile}`,
    langPath: EMBEDDED ? CDN.lang : `${LOCAL}lang`,
    gzip: true,
    workerBlobURL: EMBEDDED,
    logger: (m) => {
      const step = m.status === 'recognizing text' ? 'read' : 'load';
      onProgress?.({ step, progress: typeof m.progress === 'number' ? m.progress : 0 });
    },
    errorHandler: () => {},
  });
  let aborted = false;
  const stop = () => {
    aborted = true;
    worker.terminate().catch(() => {});
  };
  signal?.addEventListener('abort', stop, { once: true });
  try {
    if (signal?.aborted) throw new DOMException('中止しました', 'AbortError');
    // 日本語の言葉の途中に空白を入れない
    await worker.setParameters({ preserve_interword_spaces: '1' });
    const { data } = await worker.recognize(prep.canvas);
    return { text: data.text || '', confidence: data.confidence ?? null, inverted: prep.inverted };
  } catch (err) {
    if (aborted) throw new DOMException('中止しました', 'AbortError');
    throw err;
  } finally {
    signal?.removeEventListener('abort', stop);
    if (!aborted) await worker.terminate().catch(() => {});
  }
}

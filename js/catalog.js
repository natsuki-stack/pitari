// ブランドのカタログから、判定をまとめて作る（機能一覧 3-14）
// カタログ（catalog/<id>.json）は、ブランドのオンラインストアに載っている服の寸法・色・在庫のあるサイズ・値段・
// 商品ページと画像のアドレスをまとめたもの。画像はコピーせず、ブランドのサイトの画像を表示する。
import { store, saveCheck, nextNo } from './store.js';
import { parseChart } from './parse.js';
import { newId } from './db.js';
import { KINDS } from './parts.js';

const BASE = new URL('../catalog/', import.meta.url).href;
const SAFE = /^[a-z0-9-]{1,40}$/;

async function getJSON(url) {
  const r = await fetch(url, { cache: 'no-cache' });
  if (!r.ok) throw new Error(`catalog ${r.status}`);
  return r.json();
}

// 取り込めるカタログの一覧
export async function loadCatalogIndex() {
  const idx = await getJSON(`${BASE}index.json`);
  return (idx.catalogs || []).filter((c) => SAFE.test(c.id || ''));
}

export async function loadCatalog(id) {
  if (!SAFE.test(id)) throw new Error('catalog id');
  const cat = await getJSON(`${BASE}${id}.json`);
  if (cat.app !== 'pitari-catalog' || cat.id !== id || !Array.isArray(cat.items)) throw new Error('catalog format');
  return cat;
}

// そのカタログから、もう取り込んである判定
export const importedFrom = (id) => store.checks.filter((c) => c.catalog?.id === id);

const slim = (chart) => ({
  sizes: [...chart.sizes],
  rows: structuredClone(chart.rows),
  notes: (chart.notes || []).filter((n) => n.type !== 'conv'),
  format: chart.format || null,
  skipped: [],
});

/**
 * カタログの服を判定にする。前に取り込んだ服は、寸法・在庫・値段・写真を新しくする（サイズ感などの設定と購入の記録は残す）。
 * 今回のカタログにない服（売り切れになった服など）は消さずに残す。
 * onProgress(済んだ数, 全部の数)
 */
export async function importCatalog(cat, { onProgress } = {}) {
  let added = 0;
  let updated = 0;
  let skipped = 0;
  const now = Date.now();
  const items = cat.items || [];
  for (let i = 0; i < items.length; i++) {
    const it = items[i];
    const chart = KINDS[it.kind] ? parseChart(String(it.text || ''), it.kind) : null;
    if (!chart?.ok || !it.key || !it.title) {
      skipped++;
      continue;
    }
    const existing = store.checks.find((c) => c.catalog?.id === cat.id && c.catalog?.key === it.key);
    const colors = (it.colors || []).map((c) => ({ name: c.name, sizes: c.sizes || [], image: c.image || null, url: c.url || null, price: c.price ?? null }));
    const item = {
      kind: it.kind,
      title: String(it.title).slice(0, 120),
      url: it.url || colors[0]?.url || '',
      rawText: it.text,
      chart: slim(chart),
      brand: cat.brand,
      image: colors[0]?.image || it.image || null,
      price: it.price ?? colors[0]?.price ?? null,
      colors,
      catalog: { id: cat.id, key: it.key, at: cat.collectedAt || '' },
    };
    if (existing) {
      await saveCheck({ ...existing, ...item, settings: existing.settings, purchased: existing.purchased, photo: existing.photo });
      updated++;
    } else {
      // カタログの並び順のまま一覧に並ぶよう、作った時刻を少しずつずらす
      await saveCheck({
        id: newId('c'), no: nextNo(), createdAt: now - i, ...item,
        settings: { fit: null, length: 0, line: null, refIds: null }, result: null, purchased: null, photo: null,
      });
      added++;
    }
    onProgress?.(i + 1, items.length);
  }
  return { added, updated, skipped };
}

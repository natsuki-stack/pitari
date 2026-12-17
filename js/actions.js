// いくつかの画面から使う操作
import { store, addSamples, saveCheck, nextNo, saveSettings } from './store.js';
import { parseChart } from './parse.js';
import { SAMPLE_CHARTS } from './samples.js';
import { newId } from './db.js';
import { go } from './nav.js';

const slim = (chart) => ({
  sizes: [...chart.sizes],
  rows: structuredClone(chart.rows),
  notes: chart.notes || [],
  format: chart.format || null,
  skipped: chart.skipped || [],
});

export async function createCheck({ kind, title = '', url = '', brand = '', rawText = '', chart, editingId = null }) {
  const existing = editingId ? store.checks.find((c) => c.id === editingId) : null;
  const b = String(brand || '').trim().slice(0, 40);
  const check = existing
    ? { ...existing, kind, title, url, brand: b, rawText, chart: slim(chart) }
    : {
      id: newId('c'), no: nextNo(), createdAt: Date.now(), kind, title, url, brand: b, rawText, chart: slim(chart),
      settings: { fit: null, length: 0, line: null, refIds: null }, result: null, purchased: null,
      photo: null, image: null, price: null, colors: null, catalog: null,
    };
  saveSettings({ lastKind: kind });
  return saveCheck(check);
}

// サンプルの基準の服を入れて、サンプルのサイズ表で判定する
export async function trySample(key = 'shirt') {
  await addSamples();
  saveSettings({ onboarded: true });
  const s = SAMPLE_CHARTS.find((x) => x.key === key) || SAMPLE_CHARTS[0];
  const chart = parseChart(s.text, s.kind);
  const c = await createCheck({ kind: s.kind, title: s.title, rawText: s.text, chart });
  go(`#result-${c.id}`);
}

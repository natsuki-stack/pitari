// アプリの状態（基準の服・判定・からだのサイズ・設定）
import * as db from './db.js';
import { SAMPLE_REFS } from './samples.js';
import { KINDS, partsOf } from './parts.js';

const PROFILE_KEY = 'pitari:profile';
const SETTINGS_KEY = 'pitari:settings';
const DRAFT_KEY = 'pitari:draft';

export const store = {
  profile: {},
  settings: { onboarded: false, seq: 0, lastKind: 'shirt' },
  refs: [],
  checks: [],
  draft: null,
  persistent: true,
};

const byNewest = (a, b) => (b.updatedAt || b.createdAt || 0) - (a.updatedAt || a.createdAt || 0);

export async function loadAll() {
  store.profile = db.loadJSON(PROFILE_KEY, {});
  store.settings = { ...store.settings, ...db.loadJSON(SETTINGS_KEY, {}) };
  store.persistent = await db.isPersistent();
  store.refs = (await db.all('references')).sort(byNewest);
  store.checks = (await db.all('checks')).sort((a, b) => b.createdAt - a.createdAt);
  try {
    store.draft = JSON.parse(sessionStorage.getItem(DRAFT_KEY) || 'null');
  } catch {
    store.draft = null;
  }
}

export function saveProfile(patch) {
  store.profile = { ...store.profile, ...patch };
  db.saveJSON(PROFILE_KEY, store.profile);
}

export function saveSettings(patch) {
  store.settings = { ...store.settings, ...patch };
  db.saveJSON(SETTINGS_KEY, store.settings);
}

export function setDraft(draft) {
  store.draft = draft;
  try {
    if (draft) sessionStorage.setItem(DRAFT_KEY, JSON.stringify(draft));
    else sessionStorage.removeItem(DRAFT_KEY);
  } catch { /* 使えない環境ではメモリーだけ */ }
}

export async function saveRef(ref) {
  const now = Date.now();
  const r = { createdAt: now, ...ref, updatedAt: now };
  await db.put('references', r);
  store.refs = [r, ...store.refs.filter((x) => x.id !== r.id)].sort(byNewest);
  requestPersist();
  return r;
}

export async function deleteRef(id) {
  await db.del('references', id);
  store.refs = store.refs.filter((r) => r.id !== id);
}

export async function saveCheck(check) {
  const c = { ...check, updatedAt: Date.now() };
  await db.put('checks', c);
  store.checks = [c, ...store.checks.filter((x) => x.id !== c.id)].sort((a, b) => b.createdAt - a.createdAt);
  requestPersist();
  return c;
}

export async function deleteCheck(id) {
  await db.del('checks', id);
  store.checks = store.checks.filter((c) => c.id !== id);
}

export function nextNo() {
  const seq = (store.settings.seq || 0) + 1;
  saveSettings({ seq });
  return seq;
}

export const getRef = (id) => store.refs.find((r) => r.id === id);
export const getCheck = (id) => store.checks.find((c) => c.id === id);
export const hasSamples = () => store.refs.some((r) => r.sample);

export async function addSamples() {
  const now = Date.now();
  for (const [i, r] of SAMPLE_REFS.entries()) {
    if (!getRef(r.id)) await saveRef({ ...r, createdAt: now - i * 1000 });
  }
}

export async function removeSamples() {
  for (const r of store.refs.filter((x) => x.sample)) await deleteRef(r.id);
}

let persistAsked = false;
function requestPersist() {
  if (persistAsked) return;
  persistAsked = true;
  try { navigator.storage?.persist?.(); } catch { /* 対応していない環境 */ }
}

// ---- バックアップ ----
export function exportData() {
  return {
    app: 'pitari', version: 1, exportedAt: new Date().toISOString(),
    profile: store.profile, settings: store.settings, references: store.refs, checks: store.checks,
  };
}

const HEX = /^#[0-9a-f]{6}$/i;
const finite = (v) => typeof v === 'number' && Number.isFinite(v);

// バックアップの id は、画面のアドレスや部品の目印に使うため、英数字と - _ だけを受け付ける
const SAFE_ID = /^[A-Za-z0-9_-]{1,64}$/;
const okId = (v) => typeof v === 'string' && SAFE_ID.test(v);

function cleanRef(r) {
  if (!r || !okId(r.id) || !KINDS[r.kind]) return null;
  const measures = {};
  for (const k of [...partsOf(r.kind), 'yuki']) if (finite(r.measures?.[k])) measures[k] = r.measures[k];
  return {
    id: r.id, kind: r.kind, sample: !!r.sample,
    name: String(r.name || '').slice(0, 80), brand: String(r.brand || '').slice(0, 60), sizeLabel: String(r.sizeLabel || '').slice(0, 12),
    measures, fit: [0, 1, 2, 3].includes(r.fit) ? r.fit : 1, rating: [1, 2, 3].includes(r.rating) ? r.rating : 2,
    color: HEX.test(r.color || '') ? r.color : null,
    photo: typeof r.photo === 'string' && r.photo.startsWith('data:image/') ? r.photo : null,
    memo: String(r.memo || '').slice(0, 500),
    createdAt: finite(r.createdAt) ? r.createdAt : Date.now(),
  };
}

function cleanCheck(c) {
  if (!c || !okId(c.id) || !KINDS[c.kind] || !c.chart || !Array.isArray(c.chart.sizes)) return null;
  const rows = {};
  for (const [k, vals] of Object.entries(c.chart.rows || {})) {
    if (Array.isArray(vals)) rows[k] = vals.map((v) => (finite(v) ? v : null));
  }
  return {
    ...c,
    title: String(c.title || '').slice(0, 120),
    url: /^https?:\/\//i.test(c.url || '') ? c.url : '',
    chart: { ...c.chart, sizes: c.chart.sizes.map((s) => String(s).slice(0, 12)), rows },
    ...cleanItem(c),
  };
}

// 判定につける商品の情報（ブランド・写真・値段・色・取り込んだカタログ）
const httpsUrl = (v) => (typeof v === 'string' && /^https:\/\/[^\s"'<>]+$/i.test(v) ? v.slice(0, 600) : null);
export function cleanItem(c) {
  return {
    brand: String(c.brand || '').trim().slice(0, 40),
    photo: typeof c.photo === 'string' && c.photo.startsWith('data:image/') ? c.photo : null,
    image: httpsUrl(c.image),
    price: finite(c.price) && c.price >= 0 ? c.price : null,
    colors: Array.isArray(c.colors)
      ? c.colors.slice(0, 16).map((x) => ({
        name: String(x?.name || '').slice(0, 40),
        sizes: Array.isArray(x?.sizes) ? x.sizes.slice(0, 12).map((v) => String(v).slice(0, 12)) : [],
        image: httpsUrl(x?.image),
        url: httpsUrl(x?.url),
        price: finite(x?.price) ? x.price : null,
      }))
      : null,
    catalog: c.catalog && okId(c.catalog.id) && typeof c.catalog.key === 'string'
      ? { id: c.catalog.id, key: c.catalog.key.slice(0, 80), at: String(c.catalog.at || '').slice(0, 20) }
      : null,
  };
}

export async function importData(data) {
  if (!data || data.app !== 'pitari') throw new Error('PITARI のバックアップではありません');
  const refs = (data.references || []).map(cleanRef).filter(Boolean);
  const checks = (data.checks || []).map(cleanCheck).filter(Boolean);
  for (const r of refs) await db.put('references', r);
  for (const c of checks) await db.put('checks', c);
  if (data.profile && typeof data.profile === 'object') saveProfile(data.profile);
  if (data.settings && typeof data.settings === 'object') saveSettings({ seq: Math.max(store.settings.seq || 0, data.settings.seq || 0), onboarded: true });
  await loadAll();
  return { refs: refs.length, checks: checks.length };
}

export async function resetAll() {
  await db.clear('references');
  await db.clear('checks');
  db.saveJSON(PROFILE_KEY, {});
  db.saveJSON(SETTINGS_KEY, { onboarded: true, seq: 0, lastKind: 'shirt' });
  setDraft(null);
  await loadAll();
}

// 保存（端末の中だけ。設計書 11章）
// IndexedDB：基準の服（references）・判定（checks）／ localStorage：からだのサイズ・設定
// 保存が使えない環境（プライベートブラウズなど）では、メモリーに一時保存する

const DB_NAME = 'pitari';
const STORES = ['references', 'checks'];
let dbPromise = null;
let memory = null;

function open() {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve) => {
    const fallback = () => {
      memory = memory || Object.fromEntries(STORES.map((s) => [s, new Map()]));
      resolve(null);
    };
    try {
      if (typeof indexedDB === 'undefined') return fallback();
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => {
        for (const s of STORES) if (!req.result.objectStoreNames.contains(s)) req.result.createObjectStore(s, { keyPath: 'id' });
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = fallback;
      req.onblocked = fallback;
    } catch {
      fallback();
    }
  });
  return dbPromise;
}

function run(db, store, mode, fn) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(store, mode);
    const req = fn(tx.objectStore(store));
    tx.oncomplete = () => resolve(req?.result);
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}

export async function all(store) {
  const db = await open();
  if (!db) return [...memory[store].values()];
  return (await run(db, store, 'readonly', (s) => s.getAll())) || [];
}

export async function put(store, obj) {
  const db = await open();
  if (!db) memory[store].set(obj.id, structuredClone(obj));
  else await run(db, store, 'readwrite', (s) => s.put(obj));
  return obj;
}

export async function del(store, id) {
  const db = await open();
  if (!db) memory[store].delete(id);
  else await run(db, store, 'readwrite', (s) => s.delete(id));
}

export async function clear(store) {
  const db = await open();
  if (!db) memory[store].clear();
  else await run(db, store, 'readwrite', (s) => s.clear());
}

export async function isPersistent() {
  await open();
  return !memory;
}

const mem = {};
export function loadJSON(key, fallback) {
  try {
    const v = localStorage.getItem(key);
    return v ? JSON.parse(v) : structuredClone(fallback);
  } catch {
    return mem[key] ? structuredClone(mem[key]) : structuredClone(fallback);
  }
}

export function saveJSON(key, value) {
  mem[key] = structuredClone(value);
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch { /* 保存できない環境ではメモリーだけ */ }
}

export function newId(prefix) {
  // 画面のアドレス（#result-c-xxxx）にそのまま使えるよう、英数字とハイフンだけにする
  return `${prefix}-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
}

// PITARI：起動と画面の切り替え
import { store, loadAll } from './store.js';
import { hydrate } from './ui/components.js';
import { closeSheet } from './ui/sheet.js';
import { EMBEDDED } from './nav.js';
import { keepListContext } from './listview.js';
import * as home from './ui/home.js';
import * as onboarding from './ui/onboarding.js';
import * as wardrobe from './ui/wardrobe.js';
import * as ref from './ui/ref.js';
import * as check from './ui/check.js';
import * as confirm from './ui/confirm.js';
import * as result from './ui/result.js';
import * as fit from './ui/fit.js';
import * as history from './ui/history.js';
import * as me from './ui/me.js';

// 取り込んだ商品の画像が読めないとき（オフラインなど）は、壊れた画像のしるしを出さずに消す
document.addEventListener('error', (e) => {
  const t = e.target;
  if (t instanceof HTMLImageElement && t.closest('.ix-ph, .item-ph')) t.style.visibility = 'hidden';
}, true);

// 基準の服の着用イメージ（#wear-<服のid>）は、着用イメージの画面を基準の服で開く
const wear = { render: (root, p) => fit.render(root, { ...p, wear: true }) };
const routes = { home, onboarding, wardrobe, ref, check, confirm, result, fit, wear, history, me };
const TAB = { home: 'home', wardrobe: 'wardrobe', ref: 'wardrobe', check: 'check', confirm: 'check', result: 'history', fit: 'history', wear: 'wardrobe', history: 'history', me: 'me' };
const TITLES = {
  home: 'PITARI', onboarding: 'はじめに', wardrobe: '基準の服', ref: '基準の服を登録', check: 'サイズ表を貼る', confirm: '読み取り結果を確認',
  result: '判定結果', fit: '着用イメージ', wear: '着用イメージ', history: '判定の記録', me: 'マイページ',
};

// 「本文へ移動」：アドレス（#…）を変えずに、画面の本文へ移る
document.getElementById('skip')?.addEventListener('click', () => document.getElementById('view')?.focus());

export function parseHash() {
  const h = decodeURIComponent(location.hash.replace(/^#\/?/, ''));
  const cut = h.indexOf('-');
  const page = cut === -1 ? h : h.slice(0, cut);
  const id = cut === -1 ? null : h.slice(cut + 1);
  return { page: routes[page] ? page : 'home', id };
}

let cleanup = null;
let renderToken = 0;

async function route() {
  let { page, id } = parseHash();
  const firstRun = !store.settings.onboarded && !store.refs.length && !store.checks.length;
  if (firstRun && page === 'home') page = 'onboarding';
  keepListContext(page, id); // 一覧から開いた判定の結果・着用イメージにいる間だけ、一覧で選んだ服と比べる

  closeSheet();
  try { cleanup?.(); } catch { /* 前の画面の片付けに失敗しても続ける */ }
  cleanup = null;
  const token = ++renderToken;

  const old = document.getElementById('view');
  const view = old.cloneNode(false);
  view.className = 'view enter';
  old.replaceWith(view);

  const night = page === 'fit' || page === 'wear';
  document.body.classList.toggle('theme-night', night);
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', night ? '#121110' : '#F1EEE8');
  const tabbar = document.getElementById('tabbar');
  tabbar.classList.toggle('hide', page === 'onboarding');
  tabbar.toggleAttribute('inert', page === 'onboarding');
  tabbar.classList.remove('compact');
  tabbar.querySelectorAll('a').forEach((a) => {
    if (a.dataset.tab === TAB[page]) a.setAttribute('aria-current', 'page');
    else a.removeAttribute('aria-current');
  });
  document.title = page === 'home' ? 'PITARI' : `${TITLES[page]} ｜ PITARI`;

  window.scrollTo(0, 0);
  const out = await routes[page].render(view, { id });
  if (token !== renderToken) return;
  cleanup = typeof out === 'function' ? out : null;
  hydrate(view);
  view.focus({ preventScroll: true });
}

// 画面の一部だけを描き直す（スクロール位置はそのまま）
function refresh() {
  const { page, id } = parseHash();
  const old = document.getElementById('view');
  const view = old.cloneNode(false);
  view.className = 'view';
  old.replaceWith(view);
  const y = window.scrollY;
  try { cleanup?.(); } catch { /* 無視 */ }
  Promise.resolve(routes[page].render(view, { id })).then((out) => {
    cleanup = typeof out === 'function' ? out : null;
    hydrate(view);
    window.scrollTo(0, y);
  });
}

// スクロールで浮かぶタブバーを小さくする
let lastY = 0;
window.addEventListener('scroll', () => {
  const y = window.scrollY;
  const bar = document.getElementById('tabbar');
  if (y > lastY + 6 && y > 80) bar.classList.add('compact');
  else if (y < lastY - 6 || y < 40) bar.classList.remove('compact');
  lastY = y;
}, { passive: true });

window.addEventListener('hashchange', route);
window.addEventListener('pitari:refresh', refresh);

(async function start() {
  await loadAll();
  await route();
  try {
    if ('serviceWorker' in navigator && !EMBEDDED && (location.protocol === 'https:' || location.hostname === 'localhost')) {
      navigator.serviceWorker.register('./sw.js').catch(() => {});
    }
  } catch { /* 埋め込み表示などでは使わない */ }
})();

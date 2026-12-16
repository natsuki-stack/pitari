// 画面の切り替え（各画面から使う）
export const EMBEDDED = (() => { try { return window.top !== window; } catch { return true; } })();

export function go(hash) {
  if (location.hash === hash) window.dispatchEvent(new HashChangeEvent('hashchange'));
  else location.hash = hash;
}

// 今の画面を描き直す（スクロール位置はそのまま）
export function refresh() {
  window.dispatchEvent(new CustomEvent('pitari:refresh'));
}

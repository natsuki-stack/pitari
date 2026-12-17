// 判定の記録で選んだ「比べる基準の服」
// 一覧の点数と順位をその服と比べて出し、一覧から開いた判定（結果・着用イメージ）でも同じ服と比べる
import { store } from './store.js';
import { comparableRefIds } from './match.js';

let ctx = null; // 一覧から開いた判定：{ checkId, ids }

// 一覧で選んでいる基準の服の id（消された服は除く）。おまかせなら null
export function listRefIds() {
  const ids = store.settings.historyRefs;
  if (!Array.isArray(ids) || !ids.length) return null;
  const have = ids.filter((id) => store.refs.some((r) => r.id === id));
  return have.length ? have : null;
}

// 選んだ服で判定するときの設定。おまかせならその判定の設定のまま、比べられる服がなければ null
export function settingsWith(check, ids) {
  const st = check.settings || {};
  if (!ids) return st;
  const pool = comparableRefIds(store.refs, check.kind, ids);
  return pool ? { ...st, refIds: pool } : null;
}

// 一覧の行を押したとき：その判定を開いている間は、一覧で選んだ服と比べる
export function openFromList(checkId) {
  const ids = listRefIds();
  ctx = ids && checkId ? { checkId, ids } : null;
}

// 画面が変わるたびに呼ぶ。同じ判定の結果・着用イメージにいる間だけ残す
export function keepListContext(page, id) {
  if (!(ctx && (page === 'result' || page === 'fit') && id === ctx.checkId)) ctx = null;
}

export function dropListContext() {
  ctx = null;
}

// この判定を一覧から開いていて、一覧で選んだ服と比べているなら、その服の id
export function listContextIds(check) {
  if (!ctx || ctx.checkId !== check.id) return null;
  const st = settingsWith(check, ctx.ids);
  return st ? st.refIds : null;
}

// 結果・着用イメージで使う設定（一覧から開いたときは一覧で選んだ服と比べる）
export function viewSettings(check) {
  const ids = listContextIds(check);
  return ids ? { ...(check.settings || {}), refIds: ids } : check.settings || {};
}

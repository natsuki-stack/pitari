// 判定の記録
import { store } from '../store.js';
import { checkRow } from './home.js';

export function render(root) {
  const bought = store.checks.filter((c) => c.purchased).length;
  root.innerHTML = `
  <header class="shead">
    <div class="meta-row"><span>History</span><span>${store.checks.length} checks${bought ? ` ・ ${bought} bought` : ''}</span></div>
    <div class="shead-main"><h1 class="shead-title">判定の記録</h1></div>
    <p class="shead-sub">判定した商品はここに残ります。点数は、いまの基準の服とからだのサイズで判定し直したものです。</p>
  </header>
  ${store.checks.length ? `<div class="index">${store.checks.map(checkRow).join('')}</div>` : `
  <div class="empty">
    <p class="display">00</p>
    <p>まだ判定はありません。通販のサイズ表を貼って、最初の判定をしてみましょう。</p>
    <a class="btn btn-red" href="#check">サイズを判定する<span class="arr">→</span></a>
  </div>`}`;
}

// 基準の服の一覧
import { store } from '../store.js';
import { KINDS, groupOf, partsOf, fitName, fmt, PARTS } from '../parts.js';
import { esc, icon, fabricAttrs, stars, hydrate } from './components.js';
import { trySample } from '../actions.js';

const FILTERS = [
  { key: 'all', name: 'すべて' },
  { key: 'tops', name: 'トップス' },
  { key: 'pants', name: 'パンツ' },
  { key: 'skirt', name: 'スカート' },
  { key: 'onepiece', name: 'ワンピース' },
];
let filter = 'all';

export function tile(r) {
  const k = KINDS[r.kind];
  const parts = partsOf(r.kind).filter((p) => r.measures?.[p] != null).slice(0, 4);
  return `<a class="tile" href="#ref-${esc(r.id)}">
    <span class="tile-photo fabric" ${fabricAttrs({ kind: r.kind, color: r.color, ref: r.photo ? r.id : null, size: 360 })}>
      <span class="tag">${r.sample ? 'SAMPLE' : esc(k.en)}</span>
      ${r.sizeLabel ? `<span class="fitlabel">${esc(r.sizeLabel)}</span>` : ''}
    </span>
    <span class="tile-name">${esc(r.name || k.name)}</span>
    <span class="tile-meta" aria-label="${esc(parts.map((p) => `${PARTS[p].name}${fmt(r.measures[p])}cm`).join('、'))}">${esc(k.name)} ・ ${esc(fitName(r.fit))}<br>${parts.map((p) => fmt(r.measures[p])).join(' / ')}</span>
    <span class="tile-rating" aria-label="お気に入り度 ${r.rating}">${stars(r.rating)}</span>
  </a>`;
}

export function render(root) {
  function draw() {
    const count = (key) => (key === 'all' ? store.refs.length : store.refs.filter((r) => groupOf(r.kind) === key).length);
    if (filter !== 'all' && !count(filter)) filter = 'all';
    const list = store.refs.filter((r) => filter === 'all' || groupOf(r.kind) === filter);

    root.innerHTML = `
    <header class="shead">
      <div class="meta-row"><span>Wardrobe</span><span>${store.refs.length} items</span></div>
      <div class="shead-main" style="justify-content:space-between">
        <h1 class="shead-title">基準の服</h1>
        <a class="icon-btn ink" href="#ref-new" aria-label="基準の服を登録する">${icon('plus')}</a>
      </div>
      <p class="shead-sub">ちょうどいいと思う手持ちの服の実寸です。判定のときは、同じ種類の服と比べます。</p>
    </header>
    ${store.refs.length ? `
    <div class="ttabs" role="tablist" aria-label="種類でしぼりこむ">
      ${FILTERS.filter((f) => f.key === 'all' || count(f.key)).map((f) => `<button role="tab" aria-selected="${filter === f.key}" data-filter="${f.key}">${f.name} ${count(f.key)}</button>`).join('')}
    </div>
    <div class="tiles">
      ${list.map(tile).join('')}
      <a class="tile-add" href="#ref-new"><span><b>+</b>基準の服を登録</span></a>
    </div>` : `
    <div class="empty">
      <p class="display">00</p>
      <p>まだ基準の服がありません。ちょうどいいと思う服を1着、平らに置いて測ってみてください。</p>
      <div class="btn-col">
        <a class="btn btn-ink" href="#ref-new">基準の服を登録する<span class="arr">→</span></a>
        <button class="btn btn-outline" data-act="sample">サンプルの服で試す<span class="arr">→</span></button>
      </div>
    </div>`}
    ${store.refs.some((r) => r.sample) ? '<p class="small dim" style="margin-top:24px">SAMPLE と書かれた服はお試し用です。マイページからまとめて消せます。</p>' : ''}`;
    hydrate(root);
  }

  root.addEventListener('click', async (e) => {
    const f = e.target.closest('[data-filter]');
    if (f) { filter = f.dataset.filter; draw(); return; }
    if (e.target.closest('[data-act="sample"]')) await trySample('shirt');
  });
  draw();
}

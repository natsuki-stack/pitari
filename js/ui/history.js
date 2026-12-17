// 判定の記録：ブランドごとに分けて見る・新しい順／評価順に並べる・ブランドのカタログからまとめて追加する
import { store, saveSettings } from '../store.js';
import { checkRow, liveResult } from './home.js';
import { esc, icon, toast } from './components.js';
import { openSheet } from './sheet.js';

const NONE = '__none__'; // ブランドが入っていない判定

export function render(root) {
  let brand = store.settings.historyBrand || 'all';
  let sort = store.settings.historySort === 'score' ? 'score' : 'new';

  function brandCounts() {
    const m = new Map();
    for (const c of store.checks) {
      const b = c.brand || NONE;
      m.set(b, (m.get(b) || 0) + 1);
    }
    // 判定の多いブランドから。ブランドなしは最後
    return [...m.entries()].sort((a, b) => (a[0] === NONE) - (b[0] === NONE) || b[1] - a[1] || a[0].localeCompare(b[0], 'ja'));
  }

  function list() {
    const rows = store.checks
      .filter((c) => brand === 'all' || (c.brand || NONE) === brand)
      .map((c) => ({ c, res: liveResult(c) }));
    // 評価順：点数の高い順。点数が出ない判定（比べる基準がないなど）は最後に、新しい順で
    if (sort === 'score') rows.sort((a, b) => (b.res?.score ?? -1) - (a.res?.score ?? -1) || b.c.createdAt - a.c.createdAt);
    return rows;
  }

  function draw() {
    const counts = brandCounts();
    if (brand !== 'all' && !counts.some(([b]) => b === brand)) brand = 'all';
    const rows = list();
    const bought = store.checks.filter((c) => c.purchased).length;
    const label = (b) => (b === NONE ? 'ブランドなし' : b);
    root.innerHTML = `
    <header class="shead">
      <div class="meta-row"><span>History</span><span>${store.checks.length} checks${bought ? ` ・ ${bought} bought` : ''}</span></div>
      <div class="shead-main"><h1 class="shead-title">判定の記録</h1></div>
      <p class="shead-sub">点数は、いまの基準の服とからだのサイズで判定し直したものです。評価順にすると、あなたに合う服から並びます。</p>
      <button class="btn btn-outline btn-sm hist-import" data-act="import">${icon('bag')}ブランドの服をまとめて追加<span class="arr">→</span></button>
    </header>
    ${store.checks.length ? `
    <div class="hist-tools">
      ${counts.length > 1 || counts[0]?.[0] !== NONE ? `
      <div class="pchips hist-brands" role="group" aria-label="ブランド">
        <button class="hchip" aria-pressed="${brand === 'all'}" data-brand="all">すべて<small>${store.checks.length}</small></button>
        ${counts.map(([b, n]) => `<button class="hchip" aria-pressed="${brand === b}" data-brand="${esc(b)}">${esc(label(b))}<small>${n}</small></button>`).join('')}
      </div>` : ''}
      <div class="hist-sort">
        <span class="meta">${brand === 'all' ? 'All' : esc(label(brand))} ・ ${rows.length}</span>
        <div class="seg seg-sm" role="group" aria-label="並べ方">
          <button aria-pressed="${sort === 'new'}" data-sort="new">新しい順</button><button aria-pressed="${sort === 'score'}" data-sort="score">評価順</button>
        </div>
      </div>
    </div>
    <div class="index">${rows.map(({ c, res }, i) => checkRow(c, { res, rank: sort === 'score' && res?.score != null ? i + 1 : null })).join('')}</div>` : `
    <div class="empty">
      <p class="display">00</p>
      <p>まだ判定はありません。通販のサイズ表を貼るか、ブランドの服をまとめて追加してみましょう。</p>
      <a class="btn btn-red" href="#check">サイズを判定する<span class="arr">→</span></a>
    </div>`}`;
  }

  async function openImport() {
    const { loadCatalogIndex, loadCatalog, importCatalog, importedFrom } = await import('../catalog.js');
    let cats = [];
    try {
      cats = await loadCatalogIndex();
    } catch {
      toast(navigator.onLine === false ? 'ネットにつないでから開いてください' : 'カタログを読み込めませんでした');
      return;
    }
    openSheet({
      title: 'ブランドの服をまとめて追加',
      body: `<p class="small dim" style="margin:0 0 12px">ブランドのオンラインストアにある服（在庫のあるサイズだけ）を、判定にまとめて入れます。点数はあなたの基準の服とからだのサイズで計算します。写真はブランドのサイトの画像を表示します。</p>
        <div class="cat-list">${cats.map((c) => {
          const n = importedFrom(c.id).length;
          return `<button class="cat-row" data-cat="${esc(c.id)}">
            <span class="cat-name"><b>${esc(c.brand)}</b><small>${esc(c.scope || '')}</small></span>
            <span class="cat-meta"><b>${c.count}</b><small>点 ・ ${esc(c.collectedAt || '')}</small></span>
            <span class="cat-state">${n ? `取り込み済み ${n}点 ・ 新しくする` : '追加する'}</span>
          </button>`;
        }).join('')}</div>
        <div id="cat-prog" class="ocr-prog" hidden role="status" aria-live="polite"><p class="ocr-step"></p><div class="ocr-bar" aria-hidden="true"><i style="width:0%"></i></div></div>`,
      onMount: (el, close) => {
        let busy = false;
        el.addEventListener('click', async (e) => {
          const b = e.target.closest('[data-cat]');
          if (!b || busy) return;
          busy = true;
          const prog = el.querySelector('#cat-prog');
          const step = prog.querySelector('.ocr-step');
          const bar = prog.querySelector('.ocr-bar i');
          prog.hidden = false;
          step.textContent = 'カタログを読み込んでいます';
          try {
            const cat = await loadCatalog(b.dataset.cat);
            const out = await importCatalog(cat, {
              onProgress: (i, n) => {
                bar.style.width = `${Math.round((i / n) * 100)}%`;
                step.textContent = `判定に入れています ${i} / ${n}`;
              },
            });
            close();
            brand = cat.brand;
            sort = 'score';
            saveSettings({ historyBrand: brand, historySort: sort });
            draw();
            toast(`${cat.brand}：${out.added ? `${out.added}点を追加` : ''}${out.added && out.updated ? '、' : ''}${out.updated ? `${out.updated}点を新しく` : ''}しました${out.skipped ? `（${out.skipped}点は読めず）` : ''}`);
          } catch {
            busy = false;
            prog.hidden = true;
            toast('カタログを取り込めませんでした');
          }
        });
      },
    });
  }

  root.addEventListener('click', (e) => {
    const b = e.target.closest('[data-brand]');
    if (b) {
      brand = b.dataset.brand;
      saveSettings({ historyBrand: brand });
      draw();
      root.querySelector(`[data-brand="${CSS.escape(brand)}"]`)?.focus({ preventScroll: true });
      return;
    }
    const s = e.target.closest('[data-sort]');
    if (s) {
      if (s.dataset.sort === sort) return;
      sort = s.dataset.sort;
      saveSettings({ historySort: sort });
      draw();
      root.querySelector(`[data-sort="${sort}"]`)?.focus({ preventScroll: true });
      return;
    }
    if (e.target.closest('[data-act="import"]')) openImport();
  });

  draw();
}


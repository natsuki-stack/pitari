// 判定の記録：ブランドごとに分けて見る・新しい順／評価順に並べる・比べる基準の服を選ぶ・ブランドのカタログからまとめて追加する
import { store, saveSettings } from '../store.js';
import { KINDS, KIND_KEYS, RATINGS, fitName } from '../parts.js';
import { checkRow, liveResult } from './home.js';
import { esc, icon, toast, fabricAttrs, hydrate } from './components.js';
import { openSheet, linkAuto } from './sheet.js';
import { listRefIds, settingsWith, openFromList } from '../listview.js';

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

  // 比べる基準の服を選んでいるときは、服ごとに同じ種類（なければ近い種類）の選んだ服と比べる。比べられない服は出さない
  function list(ids) {
    const rows = [];
    const hidden = [];
    for (const c of store.checks) {
      if (brand !== 'all' && (c.brand || NONE) !== brand) continue;
      const st = settingsWith(c, ids);
      if (!st) hidden.push(c);
      else rows.push({ c, res: liveResult(c, st) });
    }
    // 評価順：点数の高い順。点数が出ない判定（比べる基準がないなど）は最後に、新しい順で
    if (sort === 'score') rows.sort((a, b) => (b.res?.score ?? -1) - (a.res?.score ?? -1) || b.c.createdAt - a.c.createdAt);
    return { rows, hidden };
  }

  // 比べる服の行：選んだ服の小さな布の丸と名前、「変える」
  function refLine(ids) {
    const sel = ids ? store.refs.filter((r) => ids.includes(r.id)) : [];
    const names = sel.map((r) => r.name || KINDS[r.kind].name);
    return `<div class="basis hist-ref">
      ${sel.length ? `<span class="thumbs">${sel.slice(0, 3).map((r) => `<span class="fabric" ${fabricAttrs({ kind: r.kind, color: r.color, ref: r.photo ? r.id : null, size: 120 })}></span>`).join('')}</span>` : ''}
      <span class="basis-text">比べる服：${sel.length ? `${esc(names.slice(0, 2).join('、'))}${names.length > 2 ? ` ほか${names.length - 2}着` : ''}` : 'おまかせ<small class="dim">（判定ごとの設定）</small>'}</span>
      <button class="btn-text" data-act="refpick" aria-label="比べる基準の服を変える">変える</button>
    </div>`;
  }

  function draw() {
    const counts = brandCounts();
    if (brand !== 'all' && !counts.some(([b]) => b === brand)) brand = 'all';
    const ids = listRefIds();
    const { rows, hidden } = list(ids);
    const hiddenKinds = [...new Set(hidden.map((c) => KINDS[c.kind]?.name).filter(Boolean))];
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
      ${refLine(ids)}
      ${hidden.length ? `<div class="note">選んだ服と比べられない ${hidden.length}点（${esc(hiddenKinds.join('・'))}）は表示していません。</div>` : ''}
    </div>
    ${rows.length ? `<div class="index">${rows.map(({ c, res }, i) => checkRow(c, { res, rank: sort === 'score' && res?.score != null ? i + 1 : null })).join('')}</div>`
      : '<p class="small dim hist-none">ここには、選んだ服と比べられる服がありません。「変える」から、比べる服を足してください。</p>'}` : `
    <div class="empty">
      <p class="display">00</p>
      <p>まだ判定はありません。通販のサイズ表を貼るか、ブランドの服をまとめて追加してみましょう。</p>
      <a class="btn btn-red" href="#check">サイズを判定する<span class="arr">→</span></a>
    </div>`}`;
    hydrate(root);
  }

  // 一覧で比べる基準の服を選ぶ（複数可）。おまかせなら、判定ごとの設定（自動・手で選んだ服）のまま
  function openRefPick() {
    const order = (r) => KIND_KEYS.indexOf(r.kind);
    const refs = [...store.refs].sort((a, b) => order(a) - order(b) || (b.rating || 0) - (a.rating || 0));
    const cur = new Set(listRefIds() || []);
    openSheet({
      title: '一覧で比べる基準の服',
      body: `
        <p class="small dim" style="margin:0 0 12px">選んだ服と比べた点数で、一覧の点数と順位を出します。服ごとに、同じ種類（なければ近い種類）の選んだ服と比べ、比べられない種類の服は一覧に出しません。一覧から開いた判定も、同じ服と比べます。</p>
        <label class="switch" style="margin-bottom:8px"><input type="checkbox" data-auto ${cur.size ? '' : 'checked'}><span>おまかせ（判定ごとの設定のまま）</span></label>
        <div class="index">
          ${refs.length ? refs.map((r) => `<label class="ix ref-pick">
            <input type="checkbox" value="${esc(r.id)}" ${cur.has(r.id) ? 'checked' : ''}>
            <span class="fabric" ${fabricAttrs({ kind: r.kind, color: r.color, ref: r.photo ? r.id : null, size: 120 })}></span>
            <span class="ix-main"><b>${esc(r.name || KINDS[r.kind].name)}</b><small>${esc([KINDS[r.kind].name, r.sizeLabel, fitName(r.fit), RATINGS.find((x) => x.key === r.rating)?.name].filter(Boolean).join(' ・ '))}</small></span>
          </label>`).join('')
            : '<p class="small dim" style="padding:12px 0">基準の服がまだありません。</p>'}
        </div>
        <div class="btn-col" style="margin-top:18px">${refs.length ? '<button class="btn btn-ink" data-ok>この服と比べる<span class="arr">→</span></button>' : ''}<a class="btn btn-outline" href="#ref-new">基準の服を登録する<span class="arr">→</span></a></div>`,
      onMount: (el, close) => {
        hydrate(el);
        linkAuto(el);
        el.querySelector('[data-ok]')?.addEventListener('click', () => {
          const auto = el.querySelector('[data-auto]').checked;
          const chosen = [...el.querySelectorAll('input[type=checkbox][value]:checked')].map((i) => i.value);
          const next = auto || !chosen.length ? null : chosen;
          close();
          saveSettings({ historyRefs: next });
          draw();
          root.querySelector('[data-act="refpick"]')?.focus({ preventScroll: true });
          toast(next ? `${next.length}着の基準の服と比べています` : 'おまかせに戻しました');
        });
      },
    });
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
    // 行を開くときは、一覧で選んだ服と比べたまま開く
    const row = e.target.closest('a.ix[href^="#result-"]');
    if (row) {
      openFromList(row.getAttribute('href').slice('#result-'.length));
      return;
    }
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
    if (e.target.closest('[data-act="refpick"]')) openRefPick();
  });

  draw();
}


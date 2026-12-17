// 判定結果（見せる画面）
import { store, getCheck, saveCheck, deleteCheck, saveRef, setDraft } from '../store.js';
import { PARTS, KINDS, FITS, LENGTHS, LINES, LINE_KEYS, groupOf, fmt, fmtDiff, fitName, RATINGS } from '../parts.js';
import { judge, linePreset, candidatesFor, referenceFromChart } from '../match.js';
import { esc, icon, crops, no, ymd, ruler, fitIcon, lineIcon, toast, fabricAttrs, luminance, defaultColor, countUp, safeUrl, hydrate, photoOf, photoImg, yen } from './components.js';
import { processPhoto } from '../image.js';
import { openSheet, confirmSheet, linkAuto } from './sheet.js';
import { viewSettings, listContextIds, dropListContext } from '../listview.js';
import { go } from '../nav.js';
import { newId } from '../db.js';

export function render(root, { id }) {
  const check = getCheck(id);
  if (!check) {
    root.innerHTML = `<div class="empty"><p class="display">404</p><p>この判定は見つかりませんでした。</p><a class="btn btn-ink" href="#history">判定の記録へ<span class="arr">→</span></a></div>`;
    return;
  }
  let sel = null;
  let first = true;
  let colorIdx = 0; // 写真を見せている色

  // 商品の写真・ブランド・値段・色（取り込んだ商品は色ごとの在庫のあるサイズも）
  function itemCard() {
    const ph = photoOf(check, colorIdx);
    const cols = Array.isArray(check.colors) ? check.colors.filter((c) => c.name) : [];
    const col = cols[colorIdx] || null;
    const price = col?.price ?? check.price;
    const link = safeUrl(col?.url || check.url);
    return `<section class="item" aria-label="商品">
      <div class="item-ph">${ph ? photoImg(check, { width: 480, cls: 'item-img', alt: `${check.title || KINDS[check.kind].name}の写真`, colorIdx }) : `<span class="item-noph">${icon('camera')}<span>写真なし</span></span>`}</div>
      <div class="item-info">
        <span class="meta">Brand</span>
        <b class="item-brand">${check.brand ? esc(check.brand) : '<span class="dim">ブランド未設定</span>'}</b>
        ${price != null ? `<span class="item-price">${yen(price)}<small> 税込</small></span>` : ''}
        ${cols.length ? `<div class="item-colors" role="group" aria-label="色">${cols.map((c, i) => `<button class="item-color" aria-pressed="${i === colorIdx}" data-color-i="${i}"><b>${esc(c.name)}</b><small>在庫 ${esc(c.sizes.join(' / ') || 'なし')}</small></button>`).join('')}</div>` : ''}
        ${check.catalog ? `<p class="small dim item-src">${esc(check.catalog.at)} 時点のサイト情報（在庫のあるサイズだけで判定）。写真はブランドのサイトの画像を表示しています。</p>` : ''}
        <div class="item-acts">
          <button class="btn-text" data-act="item-photo">${icon('camera')}${ph?.own ? '写真を変える' : '写真をつける'}</button>
          ${ph?.own ? '<button class="btn-text danger" data-act="item-photo-del">写真を外す</button>' : ''}
          <button class="btn-text" data-act="item-brand">ブランドを${check.brand ? '変える' : '入れる'}</button>
          ${link ? `<a class="btn-text" href="${esc(link)}" target="_blank" rel="noopener noreferrer">商品ページ</a>` : ''}
        </div>
      </div>
    </section>`;
  }

  function openBrand() {
    const list = [...new Set(store.checks.map((c) => c.brand).filter(Boolean))];
    openSheet({
      title: 'ブランド',
      body: `<label class="field"><span class="field-label">ブランド名</span>
          <input class="uline" id="brand-in" list="brand-list2" value="${esc(check.brand || '')}" maxlength="40" autocomplete="off" placeholder="例：JIEDA"></label>
        <datalist id="brand-list2">${list.map((b) => `<option value="${esc(b)}">`).join('')}</datalist>
        <p class="small dim">判定の記録で、ブランドごとに分けて見られます。</p>
        <div class="btn-row" style="margin-top:18px"><button class="btn btn-ink" data-ok style="justify-content:center">保存する</button></div>`,
      onMount: (el, close) => {
        const inp = el.querySelector('#brand-in');
        const ok = async () => {
          check.brand = inp.value.trim().slice(0, 40);
          close();
          draw();
          await saveCheck(check);
          toast(check.brand ? `ブランドを「${check.brand}」にしました` : 'ブランドを外しました');
        };
        el.querySelector('[data-ok]').addEventListener('click', ok);
        inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') ok(); });
        setTimeout(() => inp.focus(), 50);
      },
    });
  }

  // 判定の記録で選んだ服と比べる一覧から開いたときは、その服と比べる（この判定の設定は変えない）
  const compute = () => judge({ chart: check.chart, kind: check.kind, refs: store.refs, profile: store.profile, settings: viewSettings(check) });

  async function persist(res) {
    if (listContextIds(check)) return; // 一覧で選んだ服と比べた結果は、この判定の結果として残さない
    const snap = res.ok ? { best: res.best.label, score: res.best.score, verdict: res.verdict.name } : null;
    if (JSON.stringify(snap) !== JSON.stringify(check.result)) {
      check.result = snap;
      await saveCheck(check);
    }
  }

  // 画面はすぐに描き直し、保存はうしろで行う（続けて押しても取りこぼさない）
  function update(patch, msg) {
    check.settings = { ...check.settings, ...patch };
    draw();
    if (msg) toast(msg);
    saveCheck(check);
  }

  function heroFabric(res) {
    const ref = res.usedRefs?.find((r) => r.photo) || res.usedRefs?.[0];
    const color = ref?.color || defaultColor;
    return { kind: ref?.kind || check.kind, color, ref: ref?.photo ? ref.id : null, dark: luminance(color) > 0.35 };
  }

  function noBasis(res) {
    const k = KINDS[check.kind];
    return `
    <section class="rhero light">
      ${crops()}
      <div class="rhero-meta"><span>${no(check.no)}</span><span>${ymd(check.createdAt)}</span><span>${esc(k.en)}</span></div>
      <div class="rhero-body"><div class="display" style="font-size:200px" aria-hidden="true">?</div></div>
    </section>
    <h1 class="vh">${esc(check.title || k.name)}のサイズ判定</h1>
    <p class="comment">${res.reason === 'no-basis' ? '比べる基準がまだありません。' : 'サイズ表と基準の服で、同じ部位がありません。'}</p>
    <p class="comment-sub">${res.reason === 'no-basis'
      ? `${esc(k.name)}の基準の服を登録するか、マイページでからだのサイズを入れると判定できます。`
      : 'サイズ表を直すか、同じ部位を測った基準の服を登録してください。'}</p>
    <div class="result-actions">
      <a class="btn btn-ink" href="#ref-new">基準の服を登録する<span class="arr">→</span></a>
      ${res.reason === 'no-basis' ? '<a class="btn btn-outline" href="#me">からだのサイズを入れる<span class="arr">→</span></a>' : '<button class="btn btn-outline" data-act="edit-chart">サイズ表を直す<span class="arr">→</span></button>'}
    </div>
    <div class="result-foot"><button class="btn-text danger" data-act="delete">この判定を削除</button></div>`;
  }

  function draw() {
    const res = compute();
    persist(res);
    const k = KINDS[check.kind];
    const g = groupOf(check.kind);
    if (!res.ok) { root.innerHTML = noBasis(res); return; }

    const valid = res.sizes.filter((s) => s.score != null);
    const show = res.sizes.find((s) => s.index === sel) || res.best;
    const fab = heroFabric(res);
    const letter = res.best.label;
    const letterSize = Math.min(220, Math.floor(290 / Math.max(1, letter.length * 0.56)));
    const st = res.settings;
    const refNames = res.usedRefs.map((r) => r.name || KINDS[r.kind].name);
    const lengthName = LENGTHS.find((l) => l.key === (st.length || 0))?.name;

    root.innerHTML = `
    <section class="rhero ${fab.dark ? 'dark' : 'light'}" aria-label="判定結果">
      ${crops()}
      <div class="rhero-meta"><span>${no(check.no)}</span><span>${ymd(check.createdAt)}</span><span>${esc(k.en)}</span></div>
      ${check.title ? `<h1 class="rhero-title">${esc(check.title)}</h1>` : `<h1 class="vh">${esc(KINDS[check.kind].name)}のサイズ判定</h1>`}
      <div class="rhero-body">
        <div class="rhero-letter fabric" ${fabricAttrs({ kind: fab.kind, color: fab.color, ref: fab.ref, size: 600 })}
          style="font-size:${letterSize}px;background-color:${esc(fab.color)}" aria-label="おすすめのサイズ ${esc(letter)}">${esc(letter)}</div>
        <div class="rhero-side">
          <div class="rhero-score"><span id="score">${res.best.score}</span><small>/100</small></div>
          <b class="rhero-verdict">${res.verdict.name}</b>
          ${res.second ? `<span class="rhero-2nd">2nd — ${esc(res.second.label)} ${res.second.score}</span>` : ''}
        </div>
        ${res.lowConfidence || res.basis === 'body' || res.basis === 'approx' ? '<span class="sticker" aria-hidden="true">目安</span>' : ''}
      </div>
    </section>

    ${itemCard()}

    <p class="comment">${esc(res.comment.headline)}${esc(res.comment.body)}</p>
    ${res.comment.extra || res.comment.tie ? `<p class="comment-sub">${esc(res.comment.extra)}${esc(res.comment.tie)}</p>` : ''}
    ${res.lineAdvice ? `<p class="comment-sub"><b>${esc(LINES[st.line].name)}</b> ・ ${esc(res.lineAdvice)}</p>` : ''}

    <div class="basis">
      ${res.usedRefs.length ? `<span class="thumbs">${res.usedRefs.slice(0, 3).map((r) => `<span class="fabric" ${fabricAttrs({ kind: r.kind, color: r.color, ref: r.photo ? r.id : null, size: 120 })}></span>`).join('')}</span>` : ''}
      <span class="basis-text">${res.basis === 'body' ? 'からだのサイズから計算' : `比べた服：${esc(refNames.slice(0, 2).join('、'))}${refNames.length > 2 ? ` ほか${refNames.length - 2}着` : ''}`}${listContextIds(check) ? '<small class="dim">（判定の記録で選んだ服）</small>' : ''}</span>
      <button class="btn-text" data-act="refs">変える</button>
    </div>
    ${res.notes.map((n) => `<div class="note ${n.type === 'warn' ? 'warn' : ''}">${esc(n.text)}</div>`).join('')}

    <section class="ctrl" aria-labelledby="line-h">
      <div class="ctrl-head"><span class="meta" id="line-h">Line ・ 全体の形</span><span class="small dim">${st.line ? esc(LINES[st.line].desc) : '選ぶと、サイズ感と丈をおすすめにします'}</span></div>
      <div class="lines" role="radiogroup" aria-labelledby="line-h">
        ${LINE_KEYS.map((L) => `<button class="line-btn" role="radio" aria-checked="${st.line === L}" data-line="${L}">${lineIcon(L)}<b>${L}</b><span>${LINES[L].name}</span></button>`).join('')}
        <button class="line-btn" role="radio" aria-checked="${!st.line}" data-line="">${lineIcon(null)}<b>—</b><span>指定なし</span></button>
      </div>
    </section>

    <section class="ctrl" aria-labelledby="fit-h">
      <div class="ctrl-head"><span class="meta" id="fit-h">Fit ・ サイズ感</span><span class="small dim">${st.fit == null ? `基準の服と同じ（${esc(fitName(res.refFit))}）` : ''}</span></div>
      <div class="fits" role="radiogroup" aria-labelledby="fit-h">
        ${FITS.map((f) => `<button class="fit-btn" role="radio" aria-checked="${res.fitEffective === f.key}" data-fit="${f.key}">${fitIcon(f.key)}<span>${f.name}</span>${st.fit == null && res.refFit === f.key ? '<span class="auto">AUTO</span>' : ''}</button>`).join('')}
      </div>
    </section>

    <section class="ctrl" aria-labelledby="len-h">
      <div class="ctrl-head"><span class="meta" id="len-h">Length ・ 丈</span></div>
      <div class="seg jp wide" role="group" aria-labelledby="len-h">
        ${LENGTHS.map((l) => `<button aria-pressed="${(st.length || 0) === l.key}" data-len="${l.key}">${l.name}</button>`).join('')}
      </div>
    </section>

    <section class="ctrl" aria-labelledby="sizes-h">
      <div class="ctrl-head"><span class="meta" id="sizes-h">Sizes ・ サイズごとの点数</span></div>
      <div class="sizes-row" role="tablist" aria-labelledby="sizes-h">
        ${res.sizes.map((s) => `<button class="size-cell${s.index === res.best.index ? ' best' : ''}" role="tab" aria-selected="${s.index === show.index}" data-size="${s.index}" ${s.score == null ? 'disabled' : ''}>
          <span class="size-l">${esc(s.label)}</span><span class="size-s">${s.score ?? '–'}</span><span class="bar"><i style="width:${s.score ?? 0}%"></i></span>
        </button>`).join('')}
      </div>
      <div class="diffs" role="tabpanel" aria-label="${esc(show.label)}の部位ごとの差">
        <div class="diff-head"><span>${esc(show.label)} ・ 部位</span><span style="text-align:right">商品</span><span style="text-align:right">目標</span><span></span><span style="text-align:right">差</span></div>
        ${show.diffs.map((x) => `<div class="diff${x.within ? '' : ' out'}">
          <b>${PARTS[x.key].name}</b><span class="v">${fmt(x.value)}</span><span class="t">${fmt(x.target)}</span>${ruler(x.key, x.d)}<span class="d">${fmtDiff(x.d)}</span>
        </div>`).join('')}
      </div>
      <p class="small dim" style="margin:8px 0 0">黄色の帯は許せる範囲（${esc(show.diffs.map((x) => `${PARTS[x.key].name}±${PARTS[x.key].tol}`).join('・'))}cm）。目標は基準の服に、サイズ感・丈・ラインを合わせた寸法です。</p>
    </section>

    <div class="result-actions">
      <a class="btn btn-ink" href="#fit-${esc(check.id)}"><span class="btn-label"><span class="meta">Fit image</span>着用イメージを見る</span><span class="arr">→</span></a>
      <button class="btn btn-outline" data-act="poster">${icon('poster')}ポスターにして保存・共有<span class="arr">→</span></button>
      <button class="btn btn-outline" data-act="bought">${icon('bag')}${check.purchased ? `買ったサイズ：${esc(check.purchased.size)}（${esc(check.purchased.feelName)}）` : '買ったサイズを記録する'}<span class="arr">→</span></button>
    </div>
    <div class="result-foot">
      <button class="btn-text" data-act="edit-chart">サイズ表を直す</button>
      <button class="btn-text danger" data-act="delete">削除</button>
    </div>`;

    hydrate(root);
    if (first) {
      first = false;
      countUp(root.querySelector('#score'), res.best.score);
      const L = root.querySelector('.rhero-letter');
      if (L && !matchMedia('(prefers-reduced-motion: reduce)').matches) L.animate([{ transform: 'translateY(24px)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 420, easing: 'cubic-bezier(.2,0,0,1)' });
    }
  }

  // ---- 基準の服を選ぶ ----
  function openRefs() {
    const cands = candidatesFor(store.refs, check.kind);
    const ids = new Set(viewSettings(check).refIds || []);
    const auto = !ids.size;
    openSheet({
      title: '比べる基準の服',
      body: `
        <label class="switch" style="margin-bottom:8px"><input type="checkbox" data-auto ${auto ? 'checked' : ''}><span>自動で選ぶ（同じ種類を優先）</span></label>
        <div class="index" data-list>
          ${cands.length ? cands.map((r) => `<label class="ix" style="grid-template-columns:28px minmax(0,1fr) auto">
            <input type="checkbox" value="${esc(r.id)}" ${ids.has(r.id) ? 'checked' : ''} style="width:20px;height:20px;accent-color:#141414">
            <span class="ix-main"><b>${esc(r.name || KINDS[r.kind].name)}</b><small>${esc(KINDS[r.kind].name)} ・ ${esc(fitName(r.fit))} ・ ${esc(RATINGS.find((x) => x.key === r.rating)?.name || '')}</small></span>
            <span class="meta">${r.kind === check.kind ? '同じ種類' : '近い種類'}</span></label>`).join('')
            : '<p class="small dim" style="padding:12px 0">この種類の基準の服はまだありません。</p>'}
        </div>
        <div class="btn-col" style="margin-top:18px"><button class="btn btn-ink" data-ok>この服と比べる<span class="arr">→</span></button><a class="btn btn-outline" href="#ref-new">基準の服を登録する<span class="arr">→</span></a></div>`,
      onMount: (el, close) => {
        const autoBox = el.querySelector('[data-auto]');
        linkAuto(el);
        el.querySelector('[data-ok]').addEventListener('click', () => {
          const chosen = [...el.querySelectorAll('input[type=checkbox][value]:checked')].map((i) => i.value);
          close();
          dropListContext(); // この判定で選び直したら、一覧で選んだ服ではなく、この判定の設定で比べる
          update({ refIds: autoBox.checked || !chosen.length ? null : chosen });
        });
      },
    });
  }

  // ---- 買ったサイズの記録（機能一覧 7-3・1-9） ----
  function openBought() {
    const res = compute();
    const FEELS = [{ key: 'small', name: '小さい' }, { key: 'just', name: 'ちょうどいい' }, { key: 'big', name: '大きい' }];
    let size = check.purchased?.sizeIndex ?? res.best?.index ?? 0;
    let feel = check.purchased?.feel || 'just';
    openSheet({
      title: '買ったサイズを記録',
      body: `
        <p class="meta" style="margin:0 0 8px">Size</p>
        <div class="chips" data-sizes>${check.chart.sizes.map((s, i) => `<button class="chip" aria-pressed="${i === size}" data-i="${i}">${esc(s)}</button>`).join('')}</div>
        <p class="meta" style="margin:20px 0 8px">Feel ・ 着てみてどうだった？</p>
        <div class="seg jp wide" data-feels>${FEELS.map((f) => `<button aria-pressed="${f.key === feel}" data-f="${f.key}">${f.name}</button>`).join('')}</div>
        <label class="switch" style="margin-top:16px"><input type="checkbox" data-addref ${feel === 'just' ? 'checked' : ''}><span>このサイズを基準の服に加える（次から判定に使う）</span></label>
        <div class="btn-col" style="margin-top:18px"><button class="btn btn-ink" data-ok>記録する<span class="arr">→</span></button></div>`,
      onMount: (el, close) => {
        el.addEventListener('click', async (e) => {
          const si = e.target.closest('[data-i]');
          if (si) { size = Number(si.dataset.i); el.querySelectorAll('[data-i]').forEach((b) => b.setAttribute('aria-pressed', b === si)); }
          const fb = e.target.closest('[data-f]');
          if (fb) {
            feel = fb.dataset.f;
            el.querySelectorAll('[data-f]').forEach((b) => b.setAttribute('aria-pressed', b === fb));
            el.querySelector('[data-addref]').checked = feel === 'just';
          }
          if (e.target.closest('[data-ok]')) {
            const feelName = FEELS.find((f) => f.key === feel).name;
            check.purchased = { size: check.chart.sizes[size], sizeIndex: size, feel, feelName, at: Date.now() };
            await saveCheck(check);
            if (el.querySelector('[data-addref]').checked) {
              const fitLevel = Math.max(0, Math.min(3, (check.settings.fit ?? res.refFit ?? 1) + (feel === 'big' ? 1 : feel === 'small' ? -1 : 0)));
              await saveRef({
                id: newId('r'), kind: check.kind, name: check.title || `${KINDS[check.kind].name}（${check.chart.sizes[size]}）`,
                brand: '', sizeLabel: check.chart.sizes[size], measures: referenceFromChart(check.chart, size, check.kind),
                fit: fitLevel, rating: feel === 'just' ? 3 : 2, color: res.usedRefs?.[0]?.color || defaultColor, photo: null, memo: '買ったサイズから登録',
              });
              toast('記録して、基準の服に加えました');
            } else toast('記録しました');
            close();
            draw();
          }
        });
      },
    });
  }

  root.addEventListener('click', async (e) => {
    const colBtn = e.target.closest('[data-color-i]');
    if (colBtn) {
      colorIdx = Number(colBtn.dataset.colorI) || 0;
      const card = root.querySelector('.item');
      if (card) card.outerHTML = itemCard();
      root.querySelector(`[data-color-i="${colorIdx}"]`)?.focus({ preventScroll: true });
      return;
    }
    const lineBtn = e.target.closest('[data-line]');
    if (lineBtn) {
      const L = lineBtn.dataset.line || null;
      if (!L || L === check.settings.line) { update({ line: null }, 'ラインの指定を外しました'); return; }
      const p = linePreset(L, check.kind);
      const lenName = LENGTHS.find((l) => l.key === p.length)?.name;
      update({ line: L, fit: p.fit, length: p.length }, `${LINES[L].name}に合わせて「${fitName(p.fit)}」${p.length ? `・「${lenName}」` : ''}にしました`);
      return;
    }
    const fitBtn = e.target.closest('[data-fit]');
    if (fitBtn) { update({ fit: Number(fitBtn.dataset.fit) }); return; }
    const lenBtn = e.target.closest('[data-len]');
    if (lenBtn) { update({ length: Number(lenBtn.dataset.len) }); return; }
    const sizeBtn = e.target.closest('[data-size]');
    if (sizeBtn) { sel = Number(sizeBtn.dataset.size); draw(); return; }

    const act = e.target.closest('[data-act]')?.dataset.act;
    if (act === 'refs') openRefs();
    if (act === 'bought') openBought();
    if (act === 'poster') {
      const { openPoster } = await import('./poster.js');
      openPoster(check, compute());
    }
    if (act === 'item-photo') {
      const input = document.getElementById('file-photo');
      input.value = '';
      input.onchange = async () => {
        const file = input.files?.[0];
        if (!file) return;
        try {
          const out = await processPhoto(file);
          check.photo = out.dataUrl;
          draw();
          await saveCheck(check);
          toast('写真をつけました（端末の中だけに保存されます）');
        } catch {
          toast('写真を読み込めませんでした');
        }
      };
      input.click();
      return;
    }
    if (act === 'item-photo-del') {
      check.photo = null;
      draw();
      await saveCheck(check);
      toast(check.image ? '写真を外しました（商品の画像に戻します）' : '写真を外しました');
      return;
    }
    if (act === 'item-brand') { openBrand(); return; }
    if (act === 'edit-chart') {
      setDraft({ kind: check.kind, text: check.rawText, title: check.title, brand: check.brand || '', url: check.url, chart: check.chart, manual: !check.rawText, editing: check.id });
      go('#confirm');
    }
    if (act === 'delete') {
      const ok = await confirmSheet({ title: 'この判定を削除', text: `${no(check.no)} の判定を記録から消します。元に戻せません。`, ok: '削除する', danger: true });
      if (ok) { await deleteCheck(check.id); toast('削除しました'); go('#history'); }
    }
  });

  draw();
}

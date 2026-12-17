// 着用イメージ（2Dの線画・3D）
// ・判定から（#fit-<判定のid>）：候補のサイズを着せる。「基準」を押すと基準の服に着せかえて比べられる
// ・基準の服から（#wear-<服のid>）：その服を着せる
// どちらも「合わせる服」を選ぶと、トップスとパンツ・スカートを一緒に着せる（裾は出す／入れるを選べる）
import { store, getCheck, getRef, saveCheck, saveSettings } from '../store.js';
import { KINDS, LINES, LINE_KEYS, COLORS, TUCKABLE, groupOf, partsOf, fitName, phrase } from '../parts.js';
import { judge, sizeMeasures, linePreset } from '../match.js';
import { viewSettings } from '../listview.js';
import { renderFit2D, bodyModel, autoPartner } from '../figure2d.js';
import { esc, icon, toast } from './components.js';

const isBottom = (g) => g === 'pants' || g === 'skirt';
// 一緒に着せられる組み合わせ：トップス × パンツ・スカート
export const canPair = (ga, gb) => (ga === 'tops' && isBottom(gb)) || (isBottom(ga) && gb === 'tops');
// 合わせる服の色が決まっていないとき（白いトップス、ネイビーのパンツ、チャコールのスカート）
const PARTNER_COLOR = { tops: '#EEECE7', pants: '#27324A', skirt: '#3F3E3C' };
const MAX_CHECKS = 8;

export function render(root, { id, wear = false }) {
  const check = wear ? null : getCheck(id);
  const baseRef = wear ? getRef(id) : null;
  if (!check && !baseRef) {
    const back = wear ? '<a class="btn btn-light" href="#wardrobe">基準の服へ<span class="arr">→</span></a>' : '<a class="btn btn-light" href="#history">判定の記録へ<span class="arr">→</span></a>';
    root.innerHTML = `<div class="empty" style="border-color:var(--night-ink)"><p class="display">404</p><p>${wear ? 'この服' : 'この判定'}は見つかりませんでした。</p>${back}</div>`;
    return null;
  }
  const backHref = wear ? `#ref-${baseRef.id}` : `#result-${check.id}`;
  const backLabel = wear ? '基準の服に戻る' : '判定結果に戻る';

  let res = null;
  let mode = store.settings.fitMode === '3d' ? '3d' : '2d';
  let sizeIdx = null;
  let wearRefId = null; // 判定から開いたとき、候補の代わりに着せている基準の服
  const colors = {}; // 着せている服ごとの色
  let color2 = null; // 合わせる服の色（選ぶまでは、その服の色）
  let showTarget = true;
  let shoes = ['none', 'sneaker', 'pumps'].includes(store.settings.fitShoes) ? store.settings.fitShoes : 'none';
  let tuck = !!store.settings.fitTuck;
  let viewName = 'diag';
  let ctl = null;
  let disposed = false;
  let pOpts = [];

  const compute = () => judge({ chart: check.chart, kind: check.kind, refs: store.refs, profile: store.profile, settings: viewSettings(check) });
  const shownSize = () => res.sizes.find((x) => x.index === sizeIdx) || res.best;
  const lineNow = () => (check ? check.settings.line || null : null);

  // 着せている服
  function mainGarment() {
    if (wear) return { key: `ref:${baseRef.id}`, kind: baseRef.kind, measures: { ...baseRef.measures }, line: null, ref: baseRef };
    if (wearRefId) {
      const r = getRef(wearRefId);
      if (r) return { key: `ref:${r.id}`, kind: r.kind, measures: { ...r.measures }, line: null, ref: r };
      wearRefId = null;
    }
    const s = shownSize();
    return { key: 'size', kind: check.kind, measures: sizeMeasures(check.chart, s.index), line: lineNow(), size: s };
  }
  const mainColor = (mg) => colors[mg.key] || (mg.ref ? mg.ref.color : res?.usedRefs.find((r) => r.color)?.color) || '#EEECE7';

  // 合わせる服の候補：おまかせ・基準の服・判定した服
  function partnerOptions(mainKind) {
    const g = groupOf(mainKind);
    if (g === 'onepiece') return [];
    const out = [];
    const auto = autoPartner(mainKind, lineNow(), bodyModel(store.profile));
    if (auto && canPair(g, groupOf(auto.kind))) {
      out.push({ key: 'auto', name: 'おまかせ', sub: KINDS[auto.kind].name, kind: auto.kind, measures: auto.m, line: auto.line, color: null });
    }
    for (const r of store.refs) {
      if (wear && r.id === baseRef.id) continue;
      if (!canPair(g, groupOf(r.kind))) continue;
      out.push({ key: `ref:${r.id}`, name: r.name || KINDS[r.kind].name, sub: `基準${r.sizeLabel ? ` ${r.sizeLabel}` : ''}`, kind: r.kind, measures: { ...r.measures }, line: null, color: r.color });
    }
    let n = 0;
    for (const c of store.checks) {
      if (n >= MAX_CHECKS) break;
      if (check && c.id === check.id) continue;
      if (!canPair(g, groupOf(c.kind)) || !c.chart?.sizes?.length) continue;
      const jr = judge({ chart: c.chart, kind: c.kind, refs: store.refs, profile: store.profile, settings: c.settings });
      const idx = jr.ok ? jr.best.index : 0;
      out.push({ key: `check:${c.id}`, name: c.title || KINDS[c.kind].name, sub: `判定 ${c.chart.sizes[idx] || ''}`.trim(), kind: c.kind, measures: sizeMeasures(c.chart, idx), line: c.settings?.line || null, color: null });
      n++;
    }
    return out;
  }
  const groupKey = () => groupOf(mainGarment().kind);
  const partnerKey = () => (store.settings.fitPartner || {})[groupKey()] || 'none';
  const currentPartner = () => pOpts.find((p) => p.key === partnerKey()) || null;
  const partnerColor = (p) => color2 || p.color || PARTNER_COLOR[groupOf(p.kind)] || '#EEECE7';
  // 裾を入れられるか（トップスの種類で決まる）
  function tuckable(mg, p) {
    if (!p) return false;
    const top = groupOf(mg.kind) === 'tops' ? mg.kind : p.kind;
    return TUCKABLE.has(top);
  }

  function opts() {
    const mg = mainGarment();
    const p = currentPartner();
    const isSize = mg.key === 'size';
    const name = isSize ? `${mg.size.label}サイズ` : `基準の服「${mg.ref.name}」`;
    return {
      profile: store.profile, kind: mg.kind, measures: mg.measures, line: mg.line,
      target: isSize ? res.target : null, showTarget: isSize && showTarget, diffs: isSize ? mg.size.diffs : [],
      label: `${name}の着用イメージ${p ? `（${p.name}と合わせて）` : ''}`,
      color: mainColor(mg), shoes,
      partner: p ? { kind: p.kind, measures: p.measures, line: p.line, color: partnerColor(p) } : null,
      tuck: p ? tuck && tuckable(mg, p) : false,
    };
  }

  function summary() {
    const mg = mainGarment();
    let head;
    if (mg.key === 'size') {
      const s = mg.size;
      const notable = s.diffs.filter((x) => Math.abs(x.d) >= 1.5 && x.e >= 0.5).sort((a, b) => b.e - a.e).slice(0, 3);
      head = `${s.label}（${s.score}点）：${notable.length ? `${notable.map((x) => phrase(x.key, x.d)).join('、')}。` : '目標とほぼ同じサイズ感です。'}`;
    } else {
      const r = mg.ref;
      const filled = partsOf(r.kind).filter((k) => r.measures?.[k] != null).length;
      const lack = filled < partsOf(r.kind).length;
      head = wear
        ? `「${r.name}」${r.sizeLabel ? `（${r.sizeLabel}）` : ''}を着せています。採寸値${filled}か所から描いています${lack ? '（入れていない部位は体型から補っています）' : ''}。`
        : `基準の服「${r.name}」${r.sizeLabel ? `（${r.sizeLabel}）` : ''}を着せています。サイズを押すと候補に戻ります。`;
    }
    const p = currentPartner();
    if (p) {
      const o = opts();
      head += `「${p.name}」と合わせています${tuckable(mg, p) ? `（裾を${o.tuck ? '入れた' : '出した'}形）` : ''}。`;
    }
    return head;
  }

  async function mountStage() {
    const stage = root.querySelector('#stage');
    if (!stage) return;
    ctl?.dispose?.();
    ctl = null;
    stage.classList.toggle('is3d', mode === '3d');
    if (mode === '2d') {
      stage.innerHTML = renderFit2D(opts());
      return;
    }
    stage.innerHTML = '<div class="loading">LOADING 3D…</div>';
    try {
      const { mountFit3D, loadThree } = await import('../figure3d.js');
      await loadThree();
      if (disposed || mode !== '3d') return;
      stage.innerHTML = '<div class="fit-hint">DRAG TO ROTATE ・ PINCH TO ZOOM</div>';
      viewName = 'diag';
      ctl = mountFit3D(stage, opts(), { onView: (v) => { viewName = v; markView(); } });
      if (!ctl) throw new Error('webgl');
      markView();
    } catch {
      mode = '2d';
      toast('この端末では3Dを表示できないため、2Dで表示します');
      draw();
    }
  }

  function updateStage() {
    if (mode === '2d') {
      const stage = root.querySelector('#stage');
      if (stage) stage.innerHTML = renderFit2D(opts());
    } else ctl?.update(opts());
  }

  function markView() {
    root.querySelectorAll('[data-view]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.view === viewName)));
  }

  // 人形の体型が何から作られているか
  function bodyNote() {
    const B = bodyModel(store.profile);
    if (B.basis === 'standard') return '体型は標準（マイページで身長などを入れると、あなたの体型になります）';
    const src = B.basis === 'height-weight' ? `身長${Math.round(B.H)}cm・体重${store.profile.weight}kg` : `身長${Math.round(B.H)}cm`;
    if (!B.estimated.length) return `体型はマイページの採寸値（${src}）から作っています`;
    if (B.estimated.length === 5) return `体型は${src}から推定しています`;
    return `体型は${src}と採寸値から作っています（未入力の部位は推定）`;
  }

  // ---- 画面の部品 ----
  function sizesHTML() {
    if (wear) return '';
    const shown = shownSize();
    const refs = res.usedRefs || [];
    return `${res.sizes.filter((s) => s.score != null).map((s) => `<button aria-pressed="${!wearRefId && s.index === shown.index}" data-size="${s.index}">${esc(s.label)}${s.index === res.best.index ? '<span class="best">BEST</span>' : ''}<span class="vh">（${s.score}点）</span></button>`).join('')}
      ${refs.length ? `<button class="wear-ref" aria-pressed="${!!wearRefId}" data-wear-ref="${esc(wearRefId || refs[0].id)}">基準<span class="best">REF</span><span class="vh">の服を着せて比べる</span></button>` : ''}`;
  }

  function legendHTML() {
    const mg = mainGarment();
    const isSize = mg.key === 'size';
    const p = currentPartner();
    const st = check?.settings || {};
    return `<span><i></i>${isSize ? `${esc(mg.size.label)}（候補）` : '基準の服'}</span>
      ${isSize ? (mode === '2d' ? '<span><i class="dash"></i>目標のサイズ感</span>' : showTarget ? '<span><i class="y"></i>目標のサイズ（黄色の線）</span>' : '') : ''}
      ${p ? `<span><i class="pt"></i>合わせる服</span>` : st.line && mode === '2d' ? `<span><i class="dot"></i>合わせる服の目安（${esc(LINES[st.line].name)}）</span>` : ''}`;
  }

  function ctrlHTML() {
    const mg = mainGarment();
    const p = currentPartner();
    const st = check?.settings || {};
    const refs = !wear ? res.usedRefs || [] : [];
    const swatches = (attr, cur, label) => `<div class="swatches" role="group" aria-label="${label}">${COLORS.map((c) => `<button class="swatch" style="background:${c.hex}" aria-pressed="${c.hex === cur}" data-${attr}="${c.hex}" aria-label="${c.name}"></button>`).join('')}</div>`;
    const key = partnerKey();
    return `
      <p class="fit-note" id="fit-sum" aria-live="polite">${esc(summary())}</p>
      ${wearRefId && refs.length > 1 ? `
      <div class="row col"><span class="meta">Reference ・ 比べる基準の服</span>
        <div class="pchips" role="group" aria-label="比べる基準の服">${refs.map((r) => `<button class="pchip" aria-pressed="${r.id === wearRefId}" data-wear-ref="${esc(r.id)}"><span>${esc(r.name)}</span>${r.sizeLabel ? `<small>${esc(r.sizeLabel)}</small>` : ''}</button>`).join('')}</div>
      </div>` : ''}
      ${groupOf(mg.kind) !== 'onepiece' ? `
      <div class="row col"><span class="meta">Outfit ・ 合わせる服</span>
        <div class="pchips" role="group" aria-label="合わせる服">
          <button class="pchip" aria-pressed="${!p}" data-partner="none"><span>なし</span></button>
          ${pOpts.map((o) => `<button class="pchip" aria-pressed="${o.key === key}" data-partner="${esc(o.key)}"><span>${esc(o.name)}</span><small>${esc(o.sub)}</small></button>`).join('')}
        </div>
        ${pOpts.length <= 1 ? `<p class="small" style="margin:0;color:rgba(236,231,223,.6)">${isBottom(groupOf(mg.kind)) ? 'トップス' : 'パンツやスカート'}を基準の服に登録したり判定したりすると、ここで選べます。</p>` : ''}
      </div>` : ''}
      ${p && tuckable(mg, p) ? `
      <div class="row"><span class="meta">Tuck ・ 裾</span>
        <div class="seg seg-sm" role="group" aria-label="トップスの裾">
          <button data-tuck="out" aria-pressed="${!tuck}">出す</button><button data-tuck="in" aria-pressed="${tuck}">入れる</button>
        </div>
      </div>` : ''}
      ${check ? `
      <div class="row">
        <span class="meta">Line ・ ${esc(st.line ? LINES[st.line].name : '指定なし')}</span>
        <div class="linechips" role="group" aria-label="ライン">
          ${LINE_KEYS.map((L) => `<button aria-pressed="${st.line === L}" data-line="${L}" aria-label="${LINES[L].name}">${L}</button>`).join('')}
          <button aria-pressed="${!st.line}" data-line="" aria-label="ラインを指定しない">—</button>
        </div>
      </div>` : ''}
      ${mode === '3d' ? `
      <div class="row"><span class="meta">View</span>
        <div class="seg seg-sm" role="group" aria-label="向き">
          <button data-view="front" aria-pressed="false">正面</button><button data-view="diag" aria-pressed="false">斜め</button><button data-view="side" aria-pressed="false">横</button><button data-view="back" aria-pressed="false">後ろ</button>
        </div>
      </div>
      <div class="row"><span class="meta">Shoes</span>
        <div class="seg seg-sm" role="group" aria-label="足もと">
          <button data-shoes="none" aria-pressed="${shoes === 'none'}">はだし</button><button data-shoes="sneaker" aria-pressed="${shoes === 'sneaker'}">スニーカー</button><button data-shoes="pumps" aria-pressed="${shoes === 'pumps'}">パンプス</button>
        </div>
      </div>
      <div class="row"><span class="meta">Color${p ? ' ・ 着せる服' : ''}</span>${swatches('color', mainColor(mg), '服の色')}</div>
      ${p ? `<div class="row"><span class="meta">Color ・ 合わせる服</span>${swatches('color2', partnerColor(p), '合わせる服の色')}</div>` : ''}
      ${mg.key === 'size' ? `<label class="switch"><input type="checkbox" data-target ${showTarget ? 'checked' : ''}><span>目標のサイズを黄色の線で重ねる</span></label>` : ''}` : ''}
      <p class="fit-note">${check ? `サイズ感：${esc(fitName(res.fitEffective))}${st.length ? `・丈：${st.length < 0 ? '短め' : '長め'}` : ''}。` : ''}${esc(bodyNote())}。着用イメージは目安です。${mode === '3d' ? '布の落ち方やシワは寸法からの計算で、実際の素材とは異なります。' : '素材やシワは再現しません。'}</p>`;
  }

  // 画面の一部（ボタンや説明）だけを描き直す。3D はそのまま。
  // 押したボタンが描き直しで消えても、同じ役目のボタンにフォーカスを戻す（キーボード・読み上げで迷わないように）
  const FOCUS_KEYS = ['size', 'wearRef', 'partner', 'tuck', 'line', 'view', 'shoes', 'color', 'color2'];
  function refresh() {
    const a = document.activeElement;
    const fk = a && root.contains(a) ? FOCUS_KEYS.find((k) => a.dataset?.[k] != null) : null;
    const fv = fk ? a.dataset[fk] : null;
    pOpts = partnerOptions(mainGarment().kind);
    const sz = root.querySelector('#fit-sizes');
    if (sz) sz.innerHTML = sizesHTML();
    root.querySelector('#legend').innerHTML = legendHTML();
    root.querySelector('#ctrl').innerHTML = ctrlHTML();
    markView();
    if (fk) {
      const attr = `data-${fk.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)}`;
      const next = [...root.querySelectorAll(`[${attr}]`)].find((el) => el.getAttribute(attr) === fv) || root.querySelector(`[${attr}]`);
      next?.focus({ preventScroll: true });
    }
  }

  function draw() {
    if (check) {
      res = compute();
      if (!res.ok) {
        root.innerHTML = `<div class="fit-top"><a class="back" href="${backHref}" aria-label="${backLabel}">${icon('back')}</a></div>
          <p class="fit-note" style="margin-top:40px">比べる基準がないため、着用イメージを描けません。基準の服を登録するか、マイページでからだのサイズを入れてください。</p>
          <a class="btn btn-light" href="#ref-new" style="margin-top:20px">基準の服を登録する<span class="arr">→</span></a>`;
        return;
      }
      if (sizeIdx == null) sizeIdx = res.best.index;
      if (wearRefId && !res.usedRefs.some((r) => r.id === wearRefId)) wearRefId = null;
    }
    pOpts = partnerOptions(mainGarment().kind);
    const kind = check ? check.kind : baseRef.kind;
    const k = KINDS[kind];
    const title = check ? check.title || k.name : baseRef.name || k.name;

    root.innerHTML = `
    <div class="fit-top">
      <a class="back" href="${backHref}" aria-label="${backLabel}">${icon('back')}</a>
      <div class="fit-title"><span class="meta">Fit image ・ ${esc(k.en)}${wear ? ' ・ Reference' : ''}</span><h1>${esc(title)}</h1></div>
      <div class="seg" role="group" aria-label="表示の切り替え">
        <button aria-pressed="${mode === '2d'}" data-mode="2d">2D</button><button aria-pressed="${mode === '3d'}" data-mode="3d">3D</button>
      </div>
    </div>
    ${wear ? `<p class="fit-refline">${baseRef.sizeLabel ? `<b>${esc(baseRef.sizeLabel)}</b>` : ''}<span>基準の服${baseRef.brand ? ` ・ ${esc(baseRef.brand)}` : ''}</span></p>` : '<div class="fit-sizes" id="fit-sizes" role="group" aria-label="サイズ"></div>'}
    <div class="fit-stage" id="stage"></div>
    <div class="legend" id="legend"></div>
    <div class="fit-ctrl" id="ctrl"></div>`;
    refresh();
    mountStage();
  }

  function setPartner(key) {
    const all = { ...(store.settings.fitPartner || {}) };
    all[groupKey()] = key;
    saveSettings({ fitPartner: all });
    color2 = null;
  }

  root.addEventListener('click', async (e) => {
    const m = e.target.closest('[data-mode]');
    if (m && m.dataset.mode !== mode) {
      mode = m.dataset.mode;
      saveSettings({ fitMode: mode });
      draw();
      return;
    }
    const s = e.target.closest('[data-size]');
    if (s) {
      sizeIdx = Number(s.dataset.size);
      wearRefId = null;
      refresh();
      updateStage();
      return;
    }
    const wr = e.target.closest('[data-wear-ref]');
    if (wr) {
      const idNext = wr.dataset.wearRef;
      if (wearRefId === idNext) return;
      wearRefId = idNext;
      refresh();
      updateStage();
      const r = getRef(idNext);
      if (r) toast(`基準の服「${r.name}」を着せました`);
      return;
    }
    const pb = e.target.closest('[data-partner]');
    if (pb) {
      const key = pb.dataset.partner;
      if (key === partnerKey()) return;
      setPartner(key);
      refresh();
      updateStage();
      return;
    }
    const tb = e.target.closest('[data-tuck]');
    if (tb) {
      const v = tb.dataset.tuck === 'in';
      if (v === tuck) return;
      tuck = v;
      saveSettings({ fitTuck: tuck });
      refresh();
      updateStage();
      return;
    }
    const l = e.target.closest('[data-line]');
    if (l && check) {
      const L = l.dataset.line || null;
      if (L === (check.settings.line || null)) return;
      let msg = 'ラインの指定を外しました';
      if (L) {
        const p = linePreset(L, check.kind);
        check.settings = { ...check.settings, line: L, fit: p.fit, length: p.length };
        msg = `${LINES[L].name}に合わせて「${fitName(p.fit)}」${p.length ? `・丈「${p.length < 0 ? '短め' : '長め'}」` : ''}にしました`;
      } else check.settings = { ...check.settings, line: null };
      sizeIdx = null;
      res = compute();
      if (res.ok) sizeIdx = res.best.index;
      refresh();
      updateStage();
      toast(msg);
      saveCheck(check);
      return;
    }
    const v = e.target.closest('[data-view]');
    if (v) {
      viewName = v.dataset.view;
      markView();
      ctl?.view(viewName);
      return;
    }
    const sh = e.target.closest('[data-shoes]');
    if (sh) {
      shoes = sh.dataset.shoes;
      root.querySelectorAll('[data-shoes]').forEach((b) => b.setAttribute('aria-pressed', String(b === sh)));
      saveSettings({ fitShoes: shoes });
      ctl?.update(opts());
      return;
    }
    const c = e.target.closest('[data-color]');
    if (c) {
      colors[mainGarment().key] = c.dataset.color;
      root.querySelectorAll('[data-color]').forEach((b) => b.setAttribute('aria-pressed', String(b === c)));
      ctl?.update(opts());
      return;
    }
    const c2 = e.target.closest('[data-color2]');
    if (c2) {
      color2 = c2.dataset.color2;
      root.querySelectorAll('[data-color2]').forEach((b) => b.setAttribute('aria-pressed', String(b === c2)));
      ctl?.update(opts());
    }
  });
  root.addEventListener('change', (e) => {
    if (e.target.matches('[data-target]')) {
      showTarget = e.target.checked;
      ctl?.update(opts());
      root.querySelector('#legend').innerHTML = legendHTML();
    }
  });

  draw();
  return () => { disposed = true; ctl?.dispose?.(); };
}

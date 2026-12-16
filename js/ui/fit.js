// 着用イメージ（2Dの線画・3D）
import { store, getCheck, saveCheck, saveSettings } from '../store.js';
import { KINDS, LINES, LINE_KEYS, COLORS, PARTS, fitName, phrase } from '../parts.js';
import { judge, sizeMeasures, linePreset } from '../match.js';
import { renderFit2D, bodyModel } from '../figure2d.js';
import { esc, icon, toast } from './components.js';

export function render(root, { id }) {
  const check = getCheck(id);
  if (!check) {
    root.innerHTML = '<div class="empty" style="border-color:var(--night-ink)"><p class="display">404</p><p>この判定は見つかりませんでした。</p><a class="btn btn-light" href="#history">判定の記録へ<span class="arr">→</span></a></div>';
    return null;
  }
  let res = null;
  let mode = store.settings.fitMode === '3d' ? '3d' : '2d';
  let sizeIdx = null;
  let color = null;
  let showTarget = true;
  let shoes = ['none', 'sneaker', 'pumps'].includes(store.settings.fitShoes) ? store.settings.fitShoes : 'none';
  let viewName = 'diag';
  let ctl = null;
  let disposed = false;

  const compute = () => judge({ chart: check.chart, kind: check.kind, refs: store.refs, profile: store.profile, settings: check.settings });

  function opts() {
    const s = res.sizes.find((x) => x.index === sizeIdx) || res.best;
    return {
      profile: store.profile, kind: check.kind, measures: sizeMeasures(check.chart, s.index), target: res.target,
      line: check.settings.line, diffs: s.diffs, label: `${s.label}サイズの着用イメージ`, color, showTarget, shoes,
    };
  }

  function summary() {
    const s = res.sizes.find((x) => x.index === sizeIdx) || res.best;
    const notable = s.diffs.filter((x) => Math.abs(x.d) >= 1.5 && x.e >= 0.5).sort((a, b) => b.e - a.e).slice(0, 3);
    const head = `${s.label}（${s.score}点）：`;
    return head + (notable.length ? `${notable.map((x) => phrase(x.key, x.d)).join('、')}。` : '目標とほぼ同じサイズ感です。');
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

  function draw() {
    res = compute();
    if (!res.ok) {
      root.innerHTML = `<div class="fit-top"><a class="back" href="#result-${esc(check.id)}" aria-label="判定結果に戻る">${icon('back')}</a></div>
        <p class="fit-note" style="margin-top:40px">比べる基準がないため、着用イメージを描けません。基準の服を登録するか、マイページでからだのサイズを入れてください。</p>
        <a class="btn btn-light" href="#ref-new" style="margin-top:20px">基準の服を登録する<span class="arr">→</span></a>`;
      return;
    }
    if (sizeIdx == null) sizeIdx = res.best.index;
    if (!color) color = res.usedRefs.find((r) => r.color)?.color || '#EEECE7';
    const st = check.settings;
    const k = KINDS[check.kind];
    const shown = res.sizes.find((x) => x.index === sizeIdx) || res.best;

    root.innerHTML = `
    <div class="fit-top">
      <a class="back" href="#result-${esc(check.id)}" aria-label="判定結果に戻る">${icon('back')}</a>
      <div class="fit-title"><span class="meta">Fit image ・ ${esc(k.en)}</span><h1>${esc(check.title || k.name)}</h1></div>
      <div class="seg" role="group" aria-label="表示の切り替え">
        <button aria-pressed="${mode === '2d'}" data-mode="2d">2D</button><button aria-pressed="${mode === '3d'}" data-mode="3d">3D</button>
      </div>
    </div>
    <div class="fit-sizes" role="group" aria-label="サイズ">
      ${res.sizes.filter((s) => s.score != null).map((s) => `<button aria-pressed="${s.index === shown.index}" data-size="${s.index}">${esc(s.label)}${s.index === res.best.index ? '<span class="best">BEST</span>' : ''}<span class="vh">（${s.score}点）</span></button>`).join('')}
    </div>
    <div class="fit-stage" id="stage"></div>
    <div class="legend">
      <span><i></i>${esc(shown.label)}（候補）</span>
      ${mode === '2d' ? '<span><i class="dash"></i>目標のサイズ感</span>' : showTarget ? '<span><i class="y"></i>目標のサイズ（黄色の線）</span>' : ''}
      ${st.line && mode === '2d' ? `<span><i class="dot"></i>合わせる服（${esc(LINES[st.line].name)}）</span>` : ''}
    </div>
    <div class="fit-ctrl">
      <p class="fit-note" aria-live="polite">${esc(summary())}</p>
      <div class="row">
        <span class="meta">Line ・ ${esc(st.line ? LINES[st.line].name : '指定なし')}</span>
        <div class="linechips" role="group" aria-label="ライン">
          ${LINE_KEYS.map((L) => `<button aria-pressed="${st.line === L}" data-line="${L}" aria-label="${LINES[L].name}">${L}</button>`).join('')}
          <button aria-pressed="${!st.line}" data-line="" aria-label="ラインを指定しない">—</button>
        </div>
      </div>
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
      <div class="row"><span class="meta">Color</span>
        <div class="swatches" role="group" aria-label="服の色">${COLORS.map((c) => `<button class="swatch" style="background:${c.hex}" aria-pressed="${c.hex === color}" data-color="${c.hex}" aria-label="${c.name}"></button>`).join('')}</div>
      </div>
      <label class="switch"><input type="checkbox" data-target ${showTarget ? 'checked' : ''}><span>目標のサイズを黄色の線で重ねる</span></label>` : ''}
      <p class="fit-note">サイズ感：${esc(fitName(res.fitEffective))}${st.length ? `・丈：${st.length < 0 ? '短め' : '長め'}` : ''}。${esc(bodyNote())}。着用イメージは目安です。${mode === '3d' ? '布の落ち方やシワは寸法からの計算で、実際の素材とは異なります。' : '素材やシワは再現しません。'}</p>
    </div>`;
    mountStage();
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
      root.querySelectorAll('[data-size]').forEach((b) => b.setAttribute('aria-pressed', b === s));
      root.querySelector('.fit-note').textContent = summary();
      const lg = root.querySelector('.legend span');
      if (lg) lg.innerHTML = `<i></i>${esc((res.sizes.find((x) => x.index === sizeIdx) || res.best).label)}（候補）`;
      if (mode === '2d') root.querySelector('#stage').innerHTML = renderFit2D(opts());
      else ctl?.update(opts());
      return;
    }
    const l = e.target.closest('[data-line]');
    if (l) {
      const L = l.dataset.line || null;
      if (L === (check.settings.line || null)) return;
      let msg = 'ラインの指定を外しました';
      if (L) {
        const p = linePreset(L, check.kind);
        check.settings = { ...check.settings, line: L, fit: p.fit, length: p.length };
        msg = `${LINES[L].name}に合わせて「${fitName(p.fit)}」${p.length ? `・丈「${p.length < 0 ? '短め' : '長め'}」` : ''}にしました`;
      } else check.settings = { ...check.settings, line: null };
      sizeIdx = null;
      draw();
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
      color = c.dataset.color;
      root.querySelectorAll('[data-color]').forEach((b) => b.setAttribute('aria-pressed', b === c));
      ctl?.update(opts());
    }
  });
  root.addEventListener('change', (e) => {
    if (e.target.matches('[data-target]')) {
      showTarget = e.target.checked;
      ctl?.update(opts());
      const lg = root.querySelectorAll('.legend span')[1];
      if (lg) lg.style.display = showTarget ? '' : 'none';
    }
  });

  draw();
  return () => { disposed = true; ctl?.dispose?.(); };
}

// ホーム（表紙）：写真とロゴと操作だけ。キャッチコピーは置かない
import { store } from '../store.js';
import { KINDS, groupOf } from '../parts.js';
import { esc, crops, no, ymd, md, icon, photoImg } from './components.js';
import { trySample } from '../actions.js';
import { judge } from '../match.js';

// 一覧でも「今の基準の服」で判定し直して見せる（基準の服やからだのサイズを変えても古い結果が残らない）
// settings：判定の記録で比べる服を選んでいるときは、その服で比べる設定
export function liveResult(c, settings = c.settings || {}) {
  try {
    const r = judge({ chart: c.chart, kind: c.kind, refs: store.refs, profile: store.profile, settings });
    // approx：近い種類の服やからだのサイズと比べた「目安」
    return r.ok ? { best: r.best.label, score: r.best.score, approx: r.basis !== 'reference' || !!r.lowConfidence } : null;
  } catch {
    return c.result || null;
  }
}

// 一覧の1行。res：判定し直した結果（なければここで計算）、rank：評価順の順位
export function checkRow(c, { res = liveResult(c), rank = null } = {}) {
  const kind = KINDS[c.kind];
  const best = res?.best || '–';
  const score = res?.score ?? '–';
  const bought = c.purchased ? ` ・ 購入 ${esc(c.purchased.size)}` : '';
  const ph = photoImg(c, { width: 160, cls: 'ix-img' });
  const sub = [c.brand, c.title ? kind?.name : null].filter(Boolean).map(esc).join(' ・ ');
  return `<a class="ix${ph ? ' has-ph' : ''}" href="#result-${esc(c.id)}">
    <span class="ix-no">${rank ? `<b class="ix-rank" aria-label="${rank}位">${String(rank).padStart(2, '0')}</b>` : no(c.no)}</span>
    ${ph ? `<span class="ix-ph">${ph}</span>` : ''}
    <span class="ix-main"><b>${esc(c.title || kind?.name || '')}</b><small>${sub ? `${sub} ・ ` : ''}${md(c.createdAt)}${bought}${res?.approx ? ' ・ 目安' : ''}</small></span>
    <span class="ix-size" aria-label="おすすめ ${esc(best)}">${esc(best)}</span>
    <span class="ix-score" aria-label="${esc(score)}点">${esc(score)}</span>
  </a>`;
}

export function render(root) {
  const refs = store.refs;
  const recent = store.checks.slice(0, 3);
  const count = (g) => refs.filter((r) => (g === 'other' ? !['tops', 'pants'].includes(groupOf(r.kind)) : groupOf(r.kind) === g)).length;

  root.innerHTML = `
  <section class="hero" aria-label="PITARI">
    <div class="hero-photo" role="img" aria-label="白い生地の上に置いた黄色いメジャー"></div>
    ${crops()}
    <div class="hero-meta"><span>${no(store.settings.seq)}</span><span>${ymd()}</span></div>
    <h1 class="hero-mark">PITARI</h1>
  </section>

  <div class="home-cta">
    <a class="btn btn-red" href="#check"><span class="btn-label"><span class="meta">Check size</span>サイズを判定する</span><span class="arr">→</span></a>
  </div>

  ${refs.length ? '' : `
  <section class="start" aria-labelledby="start-title">
    <p class="meta" id="start-title">How to start</p>
    <ol>
      <li>手持ちのちょうどいい服を1着測って、登録する</li>
      <li>通販のサイズ表をコピーして、貼る</li>
      <li>一番近いサイズと、その理由がわかる</li>
    </ol>
    <div class="btn-col">
      <a class="btn btn-ink" href="#ref-new">基準の服を登録する<span class="arr">→</span></a>
      <button class="btn btn-outline" data-act="sample">サンプルで試す<span class="arr">→</span></button>
    </div>
  </section>`}

  <section class="section" aria-labelledby="recent-title">
    <div class="section-head"><h2 class="section-title" id="recent-title">最近の判定</h2>${store.checks.length > 3 ? '<a class="btn-text" href="#history">すべて見る</a>' : ''}</div>
    ${recent.length ? `<div class="index">${recent.map(checkRow).join('')}</div>`
      : '<p class="small dim" style="margin:0;border-top:1.5px solid var(--ink);padding-top:12px">まだ判定はありません。サイズ表を貼ると、ここに記録されます。</p>'}
  </section>

  <section class="section" aria-labelledby="ruler-title">
    <div class="section-head"><h2 class="section-title" id="ruler-title">あなたの物差し</h2><a class="btn-text" href="#wardrobe">基準の服${icon('next')}</a></div>
    <div class="counts">
      <a class="count" href="#wardrobe"><b>${count('tops')}</b><span>トップス</span></a>
      <a class="count" href="#wardrobe"><b>${count('pants')}</b><span>パンツ</span></a>
      <a class="count" href="#wardrobe"><b>${count('other')}</b><span>スカートほか</span></a>
    </div>
    ${store.profile.height ? '' : '<p class="small dim" style="margin-top:10px">マイページで身長などを入れると、着用イメージに体型が反映されます。</p>'}
  </section>`;

  root.addEventListener('click', async (e) => {
    if (e.target.closest('[data-act="sample"]')) await trySample('shirt');
  });
}

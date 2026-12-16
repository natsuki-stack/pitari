// 初回の案内（3ステップ）
import { saveSettings } from '../store.js';
import { crops, fabricAttrs } from './components.js';
import { trySample } from '../actions.js';
import { go } from '../nav.js';

const SLIDES = [
  { no: '01', kind: 'shirt', color: '#EEECE7', title: '手持ちの服が、物差しになる', text: 'ちょうどいいと思う服の実寸を測って、基準の服として登録します。' },
  { no: '02', kind: 'tshirt', color: '#1D1D1C', title: 'サイズ表を、貼るだけ', text: '通販の商品ページにあるサイズ表をコピーして、アプリに貼ります。' },
  { no: '03', kind: 'pants', color: '#8F8D89', title: '一番近いサイズがわかる', text: '部位ごとの差と、着たいシルエットに合うサイズを教えます。' },
];

export function render(root) {
  let i = 0;
  const done = () => saveSettings({ onboarded: true });

  function draw() {
    const s = SLIDES[i];
    const last = i === SLIDES.length - 1;
    root.innerHTML = `
    <div class="onb" role="region" aria-roledescription="案内" aria-label="はじめに ${i + 1} / ${SLIDES.length}">
      <div class="onb-top"><span class="meta">PITARI ・ ${s.no} / 03</span><button class="btn-text" data-act="skip">スキップ</button></div>
      <div class="onb-slide">
        <div class="onb-photo fabric" ${fabricAttrs({ kind: s.kind, color: s.color, size: 600 })}>
          ${crops()}
          <span class="onb-no display" style="position:absolute;left:18px;bottom:10px;color:${s.color === '#EEECE7' ? 'var(--ink)' : 'var(--paper)'}">${s.no}</span>
        </div>
        <h1 class="onb-title">${s.title}</h1>
        <p class="onb-text">${s.text}</p>
        <div class="onb-dots" aria-hidden="true">${SLIDES.map((_, n) => `<i class="${n === i ? 'on' : ''}"></i>`).join('')}</div>
      </div>
      ${last ? `
        <div class="btn-col">
          <button class="btn btn-red" data-act="sample"><span class="btn-label"><span class="meta">Try sample</span>サンプルで試す</span><span class="arr">→</span></button>
          <button class="btn btn-outline" data-act="own">自分の服を登録する<span class="arr">→</span></button>
        </div>`
      : `<button class="btn btn-ink" data-act="next">次へ<span class="arr">→</span></button>`}
    </div>`;
    import('./components.js').then(({ hydrate }) => hydrate(root));
  }

  root.addEventListener('click', async (e) => {
    const a = e.target.closest('[data-act]')?.dataset.act;
    if (a === 'next') { i = Math.min(SLIDES.length - 1, i + 1); draw(); }
    if (a === 'skip') { done(); go('#home'); }
    if (a === 'own') { done(); go('#ref-new'); }
    if (a === 'sample') await trySample('shirt');
  });

  // 左右のスワイプでも進める
  let x0 = null;
  root.addEventListener('pointerdown', (e) => { x0 = e.clientX; });
  root.addEventListener('pointerup', (e) => {
    if (x0 == null) return;
    const dx = e.clientX - x0;
    x0 = null;
    if (Math.abs(dx) < 50) return;
    i = Math.max(0, Math.min(SLIDES.length - 1, i + (dx < 0 ? 1 : -1)));
    draw();
  });

  draw();
}

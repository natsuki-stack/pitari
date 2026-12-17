// マイページ：からだのサイズ・データ・このアプリについて
import { store, saveProfile, addSamples, removeSamples, hasSamples, exportData, importData, resetAll } from '../store.js';
import { toast, icon, ymd } from './components.js';
import { confirmSheet } from './sheet.js';
import { EMBEDDED, refresh } from '../nav.js';

const FIELDS = [
  { key: 'height', name: '身長', unit: 'cm', min: 120, max: 220 },
  { key: 'weight', name: '体重', unit: 'kg', min: 25, max: 200, hint: '着用イメージの体型の推定に使います（判定には使いません）' },
  { key: 'shoulder', name: '肩幅', unit: 'cm', min: 28, max: 65 },
  { key: 'bust', name: 'バスト・胸囲', unit: 'cm', min: 60, max: 160 },
  { key: 'waist', name: 'ウエスト', unit: 'cm', min: 45, max: 150 },
  { key: 'hip', name: 'ヒップ', unit: 'cm', min: 60, max: 170 },
  { key: 'inseam', name: '股下', unit: 'cm', min: 50, max: 110 },
];

const toNum = (v) => {
  const s = String(v ?? '').normalize('NFKC').replace(/[^\d.]/g, '');
  const n = parseFloat(s);
  return Number.isFinite(n) ? Math.round(n * 10) / 10 : null;
};

export function render(root) {
  const p = store.profile;
  const g = p.gender || 'none';
  root.innerHTML = `
  <header class="shead">
    <div class="meta-row"><span>My page</span><span>${store.persistent ? 'Saved on this device' : 'Not saved'}</span></div>
    <div class="shead-main"><h1 class="shead-title">マイページ</h1></div>
    <p class="shead-sub">入力した内容は、この端末の中だけに保存されます。</p>
  </header>

  <section aria-labelledby="body-h">
    <div class="section-head"><h2 class="section-title" id="body-h">からだのサイズ</h2></div>
    <p class="small dim" style="margin:-4px 0 16px">基準の服がないときの計算と、着用イメージの体型に使います。分かるところだけで大丈夫です。</p>
    <div class="field"><span class="field-label" id="g-h">よく着る服</span>
      <div class="seg jp wide" role="group" aria-labelledby="g-h">
        ${[['women', 'レディース'], ['men', 'メンズ'], ['none', '指定なし']].map(([k, n]) => `<button aria-pressed="${g === k}" data-gender="${k}">${n}</button>`).join('')}
      </div>
    </div>
    <div class="formgrid">
      ${FIELDS.map((f) => `<label class="field"><span class="field-label">${f.name}</span>
        <span class="unit-in"><input class="uline" inputmode="decimal" data-key="${f.key}" value="${p[f.key] ?? ''}" placeholder="—" autocomplete="off"><em>${f.unit}</em></span>
        <span class="field-hint" id="h-${f.key}">${f.hint || ''}</span></label>`).join('')}
    </div>
  </section>

  <section class="section" aria-labelledby="data-h">
    <div class="section-head"><h2 class="section-title" id="data-h">データ</h2></div>
    ${store.persistent ? '' : '<div class="note warn">このブラウザでは保存が使えないため、閉じるとデータが消えます。バックアップを書き出しておいてください。</div>'}
    <div class="btn-col">
      <button class="btn btn-outline" data-act="${hasSamples() ? 'samples-off' : 'samples-on'}">${hasSamples() ? 'サンプルの服を消す' : 'サンプルの服を入れる'}<span class="arr">→</span></button>
      ${EMBEDDED ? '' : `<button class="btn btn-outline" data-act="export">${icon('download')}バックアップを書き出す<span class="arr">→</span></button>`}
      <button class="btn btn-outline" data-act="import">バックアップから戻す<span class="arr">→</span></button>
      <button class="btn-text danger" data-act="reset">すべてのデータを消す</button>
    </div>
    ${EMBEDDED ? '<p class="small dim">このお試し表示では、書き出しとオフライン利用は使えません（GitHub Pages で公開した版では使えます）。</p>' : ''}
  </section>

  <section class="about" aria-label="このアプリについて">
    <p class="meta" style="margin:0 0 6px">PITARI ・ v1.3 ・ Demo</p>
    <p style="margin:0">写真・サイズ・判定の記録は、すべてこの端末の中だけに保存され、どこにも送られません。スクショの文字の読み取りも端末の中で行います。判定や着用イメージは目安です。ブランドによって測り方が違うことがあります。</p>
    <p style="margin:8px 0 0">フォント：<a href="licenses/Anton-OFL.txt" target="_blank" rel="noopener">Anton</a>・<a href="licenses/Fraunces-OFL.txt" target="_blank" rel="noopener">Fraunces</a>・<a href="licenses/IBMPlexMono-OFL.txt" target="_blank" rel="noopener">IBM Plex Mono</a>（SIL Open Font License）／3D：<a href="licenses/three.js-MIT.txt" target="_blank" rel="noopener">three.js</a>（MIT License）／写真の文字の読み取り：<a href="licenses/tesseract.js-Apache-2.0.txt" target="_blank" rel="noopener">Tesseract.js・Tesseract OCR</a>（Apache License 2.0）</p>
  </section>`;

  let timer;
  root.addEventListener('input', (e) => {
    const key = e.target.dataset.key;
    if (!key) return;
    const f = FIELDS.find((x) => x.key === key);
    const v = toNum(e.target.value);
    const hint = root.querySelector(`#h-${key}`);
    if (v != null && (v < f.min || v > f.max)) hint.textContent = `目安（${f.min}〜${f.max}${f.unit}）から外れています`;
    else hint.textContent = f.hint || '';
    clearTimeout(timer);
    timer = setTimeout(() => saveProfile({ [key]: v }), 250);
  });
  root.addEventListener('focusout', (e) => {
    const key = e.target.dataset?.key;
    if (key) saveProfile({ [key]: toNum(e.target.value) });
  });

  root.addEventListener('click', async (e) => {
    const gb = e.target.closest('[data-gender]');
    if (gb) {
      saveProfile({ gender: gb.dataset.gender });
      root.querySelectorAll('[data-gender]').forEach((b) => b.setAttribute('aria-pressed', b === gb));
      return;
    }
    const act = e.target.closest('[data-act]')?.dataset.act;
    if (act === 'samples-on') { await addSamples(); toast('サンプルの服を5着入れました'); refresh(); }
    if (act === 'samples-off') { await removeSamples(); toast('サンプルの服を消しました'); refresh(); }
    if (act === 'export') {
      const blob = new Blob([JSON.stringify(exportData())], { type: 'application/json' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `pitari-backup-${ymd(Date.now(), '')}.json`;
      document.body.append(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 3000);
      toast('バックアップを書き出しました');
    }
    if (act === 'import') {
      const input = document.getElementById('file-backup');
      input.value = '';
      input.onchange = async () => {
        const file = input.files?.[0];
        if (!file) return;
        try {
          const data = JSON.parse(await file.text());
          const ok = await confirmSheet({ title: 'バックアップから戻す', text: `${(data.references || []).length}着の服と${(data.checks || []).length}件の判定を読み込みます。同じものは上書きされます。`, ok: '読み込む' });
          if (!ok) return;
          const n = await importData(data);
          toast(`${n.refs}着・${n.checks}件を読み込みました`);
          refresh();
        } catch (err) {
          toast(err?.message?.includes('PITARI') ? err.message : 'バックアップを読み込めませんでした');
        }
      };
      input.click();
    }
    if (act === 'reset') {
      const ok = await confirmSheet({ title: 'すべてのデータを消す', text: '基準の服・判定の記録・からだのサイズがすべて消えます。元に戻せません。', ok: '消す', danger: true });
      if (ok) { await resetAll(); toast('すべてのデータを消しました'); refresh(); }
    }
  });
}


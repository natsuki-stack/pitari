// 01 サイズ表を貼る
import { store, setDraft, saveSettings } from '../store.js';
import { KINDS, KIND_KEYS } from '../parts.js';
import { parseChart, emptyChart, chartShape } from '../parse.js';
import { SAMPLE_CHARTS } from '../samples.js';
import { esc, icon, toast } from './components.js';
import { go } from '../nav.js';
import { readPhoto } from './photo.js';

export function render(root) {
  const d = {
    kind: store.settings.lastKind || 'shirt', text: '', title: '', url: '',
    ...(store.draft && !store.draft.editing ? store.draft : {}),
  };
  delete d.chart;

  root.innerHTML = `
  <header class="shead">
    <div class="meta-row"><span>Step 01 / 02</span><span>Check size</span></div>
    <div class="shead-main"><span class="shead-no">01</span><h1 class="shead-title">サイズ表を貼る</h1></div>
    <p class="shead-sub">通販の商品ページにあるサイズ表を、そのままコピーして貼ってください。</p>
  </header>

  <div class="ttabs" role="tablist" aria-label="服の種類">
    ${KIND_KEYS.map((k) => `<button role="tab" aria-selected="${k === d.kind}" data-kind="${k}">${KINDS[k].name}</button>`).join('')}
  </div>

  <div class="pastebox">
    <label class="sr-only" for="paste">サイズ表</label>
    <textarea id="paste" spellcheck="false" autocapitalize="off" autocomplete="off" autocorrect="off" wrap="off"
      placeholder="サイズ  着丈  身幅  肩幅  袖丈&#10;S      73    53    44    59&#10;M      75    56    46    60">${esc(d.text)}</textarea>
    <div class="pastebox-bar">
      <span class="detect" id="detect" aria-live="polite"></span>
      <span class="pastebox-acts">
        <button class="btn-text" data-act="photo">${icon('scan')}写真から</button>
        <button class="btn-text" data-act="paste">${icon('paste')}貼り付け</button>
      </span>
    </div>
  </div>
  <div class="samples"><span class="meta">Sample</span>
    ${SAMPLE_CHARTS.map((s) => `<button class="chip" data-sample="${s.key}">${s.label}の表</button>`).join('')}
  </div>

  <div style="margin-top:28px">
    <label class="field"><span class="field-label">商品名（任意）</span>
      <input class="uline" id="title" value="${esc(d.title)}" autocomplete="off" enterkeyhint="next" maxlength="80" placeholder="例：コットンシャツ"></label>
    <label class="field"><span class="field-label">ブランド（任意）</span>
      <input class="uline" id="brand" list="brand-list" value="${esc(d.brand || '')}" autocomplete="off" enterkeyhint="next" maxlength="40" placeholder="例：JIEDA"></label>
    <datalist id="brand-list">${[...new Set(store.checks.map((c) => c.brand).filter(Boolean))].map((b) => `<option value="${esc(b)}">`).join('')}</datalist>
    <label class="field"><span class="field-label">商品ページのURL（任意）</span>
      <input class="uline" id="url" type="url" inputmode="url" value="${esc(d.url)}" autocomplete="off" maxlength="500" placeholder="https://"></label>
  </div>

  <details class="help">
    <summary>スクショしかないときは</summary>
    <ol>
      <li>「写真から」を押して、サイズ表のスクショを選ぶ</li>
      <li>読み取った文字が上の欄に入ります</li>
      <li>「読み取る」で数値を確かめる（読み間違いは次の画面で直せます）</li>
    </ol>
    <p class="small dim" style="margin:0 0 10px">表の形のほか、「MEDIUM　身幅：60 / 肩幅：46.5 …」のようにサイズごとに並ぶ書き方も読めます。写真は端末の中で読み取り、どこにも送りません。はじめて使うときだけ、読み取りのためのデータ（約6MB）を読み込みます。</p>
    <p class="small dim" style="margin:0 0 14px">うまく読めないときは、写真アプリでスクショを開き、文字を長押しして「すべてを選択」→「コピー」し、上の欄に貼ってください（iPhone の「テキスト認識表示」）。</p>
  </details>

  <div class="actionbar">
    <div class="btn-row">
      <button class="btn btn-outline" data-act="manual" style="justify-content:center">手入力</button>
      <button class="btn btn-red" data-act="read">読み取る<span class="arr">→</span></button>
    </div>
  </div>`;

  root.querySelector('.ttabs [aria-selected="true"]')?.scrollIntoView({ inline: 'center', block: 'nearest' });
  const ta = root.querySelector('#paste');
  const detect = root.querySelector('#detect');
  let timer;

  const save = () => setDraft({ ...d, text: ta.value, title: root.querySelector('#title').value, brand: root.querySelector('#brand').value, url: root.querySelector('#url').value });

  function updateDetect() {
    if (!ta.value.trim()) {
      detect.className = 'detect ng';
      detect.textContent = '表を貼ると、ここに読み取れた形が出ます';
      return null;
    }
    const r = parseChart(ta.value, d.kind);
    if (!r.ok) {
      detect.className = 'detect ng';
      detect.textContent = 'まだ表が見つかりません';
      return r;
    }
    const s = chartShape(r);
    detect.className = 'detect ok';
    detect.textContent = `[ ${s.sizes} SIZES × ${s.parts} MEASURES ]`;
    return r;
  }
  updateDetect();

  ta.addEventListener('input', () => {
    clearTimeout(timer);
    timer = setTimeout(() => { updateDetect(); save(); }, 160);
  });
  root.querySelector('#title').addEventListener('input', save);
  root.querySelector('#url').addEventListener('input', save);
  root.querySelector('#brand').addEventListener('input', save);

  root.addEventListener('click', async (e) => {
    const kindBtn = e.target.closest('[data-kind]');
    if (kindBtn) {
      d.kind = kindBtn.dataset.kind;
      root.querySelectorAll('[data-kind]').forEach((b) => b.setAttribute('aria-selected', b === kindBtn));
      saveSettings({ lastKind: d.kind });
      updateDetect();
      save();
      return;
    }
    const sample = e.target.closest('[data-sample]');
    if (sample) {
      const s = SAMPLE_CHARTS.find((x) => x.key === sample.dataset.sample);
      ta.value = s.text;
      d.source = null;
      root.querySelector('#title').value = s.title;
      d.kind = s.kind;
      root.querySelectorAll('[data-kind]').forEach((b) => b.setAttribute('aria-selected', b.dataset.kind === s.kind));
      updateDetect();
      save();
      return;
    }
    const act = e.target.closest('[data-act]')?.dataset.act;
    if (act === 'photo') {
      const text = await readPhoto();
      if (text == null || !root.isConnected) return;
      ta.value = text.trim();
      d.source = 'photo';
      const r = updateDetect();
      save();
      if (r?.ok) {
        const sh = chartShape(r);
        toast(`読み取りました（${sh.sizes}サイズ × ${sh.parts}か所）。「読み取る」で確かめてください`);
        root.querySelector('[data-act="read"]')?.focus({ preventScroll: true });
      } else if (ta.value) {
        toast('表が見つかりませんでした。欄の文字を直すか、手入力してください');
        ta.focus();
      } else {
        toast('文字が見つかりませんでした。サイズ表がはっきり写ったスクショを選んでください');
      }
      return;
    }
    if (act === 'paste') {
      try {
        const t = await navigator.clipboard.readText();
        if (!t) throw new Error('empty');
        ta.value = t;
        d.source = null;
        updateDetect();
        save();
        toast('貼り付けました');
      } catch {
        ta.focus();
        toast('欄を長押しして「ペースト」を選んでください');
      }
    }
    if (act === 'manual') {
      save();
      setDraft({ ...store.draft, kind: d.kind, chart: emptyChart(d.kind), manual: true });
      go('#confirm');
    }
    if (act === 'read') {
      const r = updateDetect();
      if (!r || !r.ok) {
        toast(ta.value.trim() ? '表が見つかりませんでした。手入力もできます' : 'サイズ表を貼ってください');
        ta.focus();
        return;
      }
      save();
      setDraft({ ...store.draft, kind: d.kind, chart: r, manual: false });
      go('#confirm');
    }
  });
}

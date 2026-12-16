// 01 サイズ表を貼る
import { store, setDraft, saveSettings } from '../store.js';
import { KINDS, KIND_KEYS } from '../parts.js';
import { parseChart, emptyChart, chartShape } from '../parse.js';
import { SAMPLE_CHARTS } from '../samples.js';
import { esc, icon, toast } from './components.js';
import { go } from '../nav.js';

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
      <button class="btn-text" data-act="paste">${icon('paste')}貼り付け</button>
    </div>
  </div>
  <div class="samples"><span class="meta">Sample</span>
    ${SAMPLE_CHARTS.map((s) => `<button class="chip" data-sample="${s.key}">${s.label}の表</button>`).join('')}
  </div>

  <div style="margin-top:28px">
    <label class="field"><span class="field-label">商品名（任意）</span>
      <input class="uline" id="title" value="${esc(d.title)}" autocomplete="off" enterkeyhint="next" maxlength="80" placeholder="例：コットンシャツ"></label>
    <label class="field"><span class="field-label">商品ページのURL（任意）</span>
      <input class="uline" id="url" type="url" inputmode="url" value="${esc(d.url)}" autocomplete="off" maxlength="500" placeholder="https://"></label>
  </div>

  <details class="help">
    <summary>スクショしかないときは</summary>
    <ol>
      <li>写真アプリでスクショを開く</li>
      <li>表の文字を長押しして「すべてを選択」</li>
      <li>「コピー」して、上の欄に貼る</li>
    </ol>
    <p class="small dim" style="margin:0 0 14px">iPhone の「テキスト認識表示」を使います。読み間違いは次の画面で直せます。</p>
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

  const save = () => setDraft({ ...d, text: ta.value, title: root.querySelector('#title').value, url: root.querySelector('#url').value });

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
      root.querySelector('#title').value = s.title;
      d.kind = s.kind;
      root.querySelectorAll('[data-kind]').forEach((b) => b.setAttribute('aria-selected', b.dataset.kind === s.kind));
      updateDetect();
      save();
      return;
    }
    const act = e.target.closest('[data-act]')?.dataset.act;
    if (act === 'paste') {
      try {
        const t = await navigator.clipboard.readText();
        if (!t) throw new Error('empty');
        ta.value = t;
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

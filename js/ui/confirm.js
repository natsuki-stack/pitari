// 02 読み取り結果の確認（直せる表）
import { store, setDraft, saveSettings } from '../store.js';
import { PARTS, KINDS, KIND_KEYS, GROUPS, groupOf, partsOf, fmt } from '../parts.js';
import { parseChart, toggleConversion, chartShape, FORMAT_NAMES, normSize, mentionsPart } from '../parse.js';
import { esc, icon, toast } from './components.js';
import { openSheet } from './sheet.js';
import { createCheck } from '../actions.js';
import { go } from '../nav.js';

const NEXT_SIZE = { XXS: 'XS', XS: 'S', S: 'M', M: 'L', L: 'XL', XL: 'XXL', XXL: 'XXXL', SS: 'S', LL: '3L', '3L': '4L' };

function guessNextSize(sizes) {
  const last = sizes[sizes.length - 1];
  if (!last) return 'M';
  if (NEXT_SIZE[last]) return NEXT_SIZE[last];
  if (/^\d+$/.test(last)) {
    const prev = sizes.length > 1 && /^\d+$/.test(sizes[sizes.length - 2]) ? Number(last) - Number(sizes[sizes.length - 2]) : 1;
    return String(Number(last) + (prev || 1));
  }
  return `サイズ${sizes.length + 1}`;
}

function toNum(v) {
  const s = String(v).normalize('NFKC').replace(/[^\d.]/g, '');
  if (!s) return null;
  const n = parseFloat(s);
  return Number.isFinite(n) ? n : null;
}

export function render(root) {
  const d = store.draft;
  if (!d?.chart) { go('#check'); return; }
  let chart = structuredClone(d.chart);
  let kind = d.kind;
  const edited = new Set();

  const save = () => setDraft({ ...store.draft, kind, chart });

  function rowKeys() {
    const base = partsOf(kind);
    const extra = Object.keys(chart.rows).filter((k) => !base.includes(k));
    return [...base.filter((k) => chart.rows[k]), ...extra];
  }

  function draw() {
    const shape = chartShape(chart);
    const keys = rowKeys();
    const g = groupOf(kind);
    const suggest = chart.suggestedGroup && chart.suggestedGroup !== g ? chart.suggestedGroup : null;
    const convs = (chart.notes || []).filter((n) => n.type === 'conv');
    // 写真から読んだときは、値段や日付などの行は出さず、部位の名前がある行だけ見せる
    const skipped = (chart.skipped || []).filter((l) => d.source !== 'photo' || mentionsPart(l, kind));
    const others = (chart.notes || []).filter((n) => n.type !== 'conv');

    root.innerHTML = `
    <header class="shead">
      <div class="meta-row"><span>Step 02 / 02</span><span>${d.manual ? 'Input' : 'Confirm'}</span></div>
      <div class="shead-main"><span class="shead-no">02</span><h1 class="shead-title">${d.manual ? 'サイズ表を入力' : '読み取り結果を確認'}</h1></div>
      <p class="shead-sub">${d.manual ? '商品ページのサイズ表を見ながら、数字を入れてください。分からない欄は空のままで大丈夫です。' : '数字を押すと直せます。直したところには黄色の線がつきます。'}</p>
    </header>

    <p class="summary">[ ${shape.sizes} SIZES × ${shape.parts} MEASURES ]${chart.format && FORMAT_NAMES[chart.format] ? ` ・ ${FORMAT_NAMES[chart.format]}` : ''}</p>

    ${suggest ? `<div class="note warn" role="alert"><div>この表は<b>${GROUPS[suggest].name}</b>のサイズ表のようです。服の種類を変えますか？
      <div class="chips" style="margin-top:10px">${KIND_KEYS.filter((k) => groupOf(k) === suggest).map((k) => `<button class="chip" data-kind="${k}">${KINDS[k].name}にする</button>`).join('')}</div></div></div>` : ''}

    <div class="ttabs" role="tablist" aria-label="服の種類" style="margin-bottom:6px">
      ${KIND_KEYS.map((k) => `<button role="tab" aria-selected="${k === kind}" data-kind="${k}">${KINDS[k].name}</button>`).join('')}
    </div>

    <div class="ctable-wrap">
      <table class="ctable">
        <caption class="sr-only">サイズ表（cm）</caption>
        <thead><tr>
          <th class="rowhead" scope="col"><span class="meta">cm</span></th>
          ${chart.sizes.map((s, i) => `<th class="colhead" scope="col">
            <input data-size="${i}" value="${esc(s)}" maxlength="8" aria-label="${i + 1}番目のサイズ名" autocomplete="off" autocapitalize="characters">
          </th>`).join('')}
        </tr></thead>
        <tbody>
          ${keys.map((k) => `<tr>
            <th class="rowhead" scope="row">${PARTS[k].name}<button class="x" data-del-part="${k}" aria-label="${PARTS[k].name}の行を消す">${icon('close', 'i')}</button></th>
            ${chart.sizes.map((s, i) => {
              const v = chart.rows[k]?.[i];
              return `<td class="${edited.has(`${k}:${i}`) ? 'edited' : ''}"><input inputmode="decimal" data-k="${k}" data-i="${i}" value="${v == null ? '' : fmt(v)}" placeholder="–" aria-label="${esc(s)}の${PARTS[k].name}" autocomplete="off"></td>`;
            }).join('')}
          </tr>`).join('')}
        </tbody>
        ${chart.sizes.length > 1 ? `<tfoot><tr><td></td>${chart.sizes.map((s, i) => `<td><button class="x" data-del-size="${i}" aria-label="${esc(s)}の列を消す">${icon('close', 'i')}</button></td>`).join('')}</tr></tfoot>` : ''}
      </table>
    </div>
    <div class="ctable-tools">
      <button class="chip" data-act="add-size">${icon('plus')}サイズを足す</button>
      <button class="chip" data-act="add-part">${icon('plus')}部位を足す</button>
    </div>

    ${convs.length ? `<div class="convs">${convs.map((n) => `<div class="conv"><span>${esc(n.applied ? n.text : `${PARTS[n.key].name}は、表の数字のまま使っています。`)}</span>
      <button class="btn-text" data-conv="${n.key}">${n.applied ? '元に戻す' : 'そろえ直す'}</button></div>`).join('')}</div>` : ''}
    ${others.map((n) => `<div class="note ${n.type === 'warn' ? 'warn' : ''}">${esc(n.text)}</div>`).join('')}
    ${skipped.length ? `<div class="skipped"><p class="meta" style="margin:0 0 4px">読まなかった行 ${skipped.length}</p>${skipped.map((l) => `<code>${esc(l)}</code>`).join('')}</div>` : ''}

    <div class="actionbar">
      <button class="btn btn-red" data-act="judge"><span class="btn-label"><span class="meta">Judge</span>この表で判定する</span><span class="arr">→</span></button>
    </div>`;
  }

  function showTab() {
    root.querySelector('.ttabs [aria-selected="true"]')?.scrollIntoView({ inline: 'center', block: 'nearest' });
  }

  function setKind(k) {
    kind = k;
    saveSettings({ lastKind: k });
    if (!d.manual && d.text) chart = parseChart(d.text, kind);
    else {
      const rows = {};
      for (const p of partsOf(kind)) rows[p] = chart.rows[p] || chart.sizes.map(() => null);
      chart = { ...chart, rows, suggestedGroup: null };
    }
    edited.clear();
    save();
    draw();
  }

  root.addEventListener('input', (e) => {
    const t = e.target;
    if (t.dataset.size != null) {
      chart.sizes[Number(t.dataset.size)] = t.value.trim();
      save();
      return;
    }
    if (t.dataset.k) {
      const k = t.dataset.k;
      const i = Number(t.dataset.i);
      chart.rows[k][i] = toNum(t.value);
      edited.add(`${k}:${i}`);
      t.closest('td')?.classList.add('edited');
      save();
    }
  });
  root.addEventListener('change', (e) => {
    if (e.target.dataset.size != null) {
      const i = Number(e.target.dataset.size);
      chart.sizes[i] = normSize(e.target.value.trim() || `サイズ${i + 1}`);
      e.target.value = chart.sizes[i];
      save();
    }
  });

  root.addEventListener('click', async (e) => {
    const kindBtn = e.target.closest('[data-kind]');
    if (kindBtn) { setKind(kindBtn.dataset.kind); return; }
    const conv = e.target.closest('[data-conv]');
    if (conv) { chart = toggleConversion(chart, conv.dataset.conv); save(); draw(); return; }
    const ds = e.target.closest('[data-del-size]');
    if (ds) {
      const i = Number(ds.dataset.delSize);
      chart.sizes.splice(i, 1);
      for (const k of Object.keys(chart.rows)) chart.rows[k].splice(i, 1);
      save(); draw(); return;
    }
    const dp = e.target.closest('[data-del-part]');
    if (dp) { delete chart.rows[dp.dataset.delPart]; save(); draw(); return; }

    const act = e.target.closest('[data-act]')?.dataset.act;
    if (act === 'add-size') {
      chart.sizes.push(guessNextSize(chart.sizes));
      for (const k of Object.keys(chart.rows)) chart.rows[k].push(null);
      save(); draw();
      root.querySelector(`input[data-i="${chart.sizes.length - 1}"]`)?.focus();
    }
    if (act === 'add-part') {
      const missing = [...partsOf(kind), ...(groupOf(kind) === 'tops' || groupOf(kind) === 'onepiece' ? ['yuki'] : [])].filter((k) => !chart.rows[k]);
      if (!missing.length) { toast('この種類の部位はすべて表にあります'); return; }
      openSheet({
        title: '部位を足す',
        body: `<div class="chips">${missing.map((k) => `<button class="chip" data-add="${k}">${PARTS[k].name}</button>`).join('')}</div>`,
        onMount: (el, close) => el.addEventListener('click', (ev) => {
          const k = ev.target.closest('[data-add]')?.dataset.add;
          if (!k) return;
          chart.rows[k] = chart.sizes.map(() => null);
          close(); save(); draw();
          root.querySelector(`input[data-k="${k}"]`)?.focus();
        }),
      });
    }
    if (act === 'judge') {
      const filled = Object.values(chart.rows).some((vals) => vals.some((v) => v != null));
      if (!chart.sizes.length || !filled) { toast('数字が1つも入っていません'); return; }
      chart.sizes = chart.sizes.map((s, i) => normSize(s || `サイズ${i + 1}`));
      const c = await createCheck({
        kind, title: d.title || '', url: d.url || '', brand: d.brand || '', rawText: d.text || '', chart, editingId: d.editing || null,
      });
      setDraft(null);
      go(`#result-${c.id}`);
    }
  });

  draw();
  showTab();
}

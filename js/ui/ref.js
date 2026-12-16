// 基準の服の登録・編集
import { store, getRef, saveRef, deleteRef, saveSettings } from '../store.js';
import { PARTS, KINDS, KIND_KEYS, FITS, RATINGS, COLORS, RANGES, HOW_TO_MEASURE, groupOf, partsOf, fmt } from '../parts.js';
import { parseChart, chartShape } from '../parse.js';
import { esc, icon, fitIcon, toast, fabricAttrs, hydrate } from './components.js';
import { openSheet, confirmSheet } from './sheet.js';
import { processPhoto } from '../image.js';
import { newId } from '../db.js';
import { go } from '../nav.js';
import { readPhoto } from './photo.js';

const LETTERS = 'ABCDEF';

// 平置きの線画と、測る線・印の位置（viewBox 0 0 300 190）
const DIAGRAMS = {
  tops: {
    shape: '<path class="fl" d="M112 28 L150 20 L188 28 L252 80 L234 100 L204 74 L204 172 L96 172 L96 74 L66 100 L48 80 Z"/><path class="fl2" d="M136 23 Q150 34 164 23"/>',
    lines: {
      length: { d: 'M172 25 V170', pin: [172, 140] },
      width: { d: 'M98 84 H202', pin: [124, 84] },
      shoulder: { d: 'M112 31 H188', pin: [142, 31] },
      sleeve: { d: 'M190 31 L244 88', pin: [222, 64] },
    },
  },
  onepiece: {
    shape: '<path class="fl" d="M120 24 L150 18 L180 24 L230 66 L216 82 L192 62 L190 104 L222 178 Q150 188 78 178 L110 104 L108 62 L84 82 L70 66 Z"/><path class="fl2" d="M138 20 Q150 30 162 20"/>',
    lines: {
      length: { d: 'M174 22 V180', pin: [174, 152] },
      width: { d: 'M110 72 H190', pin: [128, 72] },
      shoulder: { d: 'M120 27 H180', pin: [140, 27] },
      sleeve: { d: 'M182 27 L222 70', pin: [206, 52] },
      waist: { d: 'M111 104 H189', pin: [128, 104] },
    },
  },
  pants: {
    shape: '<path class="fl" d="M104 20 H196 L208 178 H160 L150 72 L140 178 H92 Z"/><path class="fl2" d="M104 30 H196 M150 30 V60"/>',
    lines: {
      waist: { d: 'M104 12 H196', pin: [126, 12] },
      hip: { d: 'M100 50 H200', pin: [180, 50] },
      rise: { d: 'M150 72 V22', pin: [150, 40] },
      inseam: { d: 'M147 76 L138 174', pin: [141, 132] },
      thigh: { d: 'M96 86 H147', pin: [112, 86] },
      hem: { d: 'M160 186 H208', pin: [184, 186] },
    },
  },
  skirt: {
    shape: '<path class="fl" d="M118 20 H182 L216 172 Q150 182 84 172 Z"/><path class="fl2" d="M118 30 H182"/>',
    lines: {
      waist: { d: 'M118 12 H182', pin: [140, 12] },
      hip: { d: 'M110 60 H190', pin: [172, 60] },
      total: { d: 'M150 22 V176', pin: [150, 124] },
    },
  },
};

function diagram(kind, active, values) {
  const g = groupOf(kind);
  const D = DIAGRAMS[g];
  const parts = partsOf(kind);
  const lines = parts.map((p, i) => {
    const L = D.lines[p];
    if (!L) return '';
    const on = p === active;
    return `<path class="ms${on ? ' on' : ''}" d="${L.d}"/>
      <g class="pin${on ? ' on' : ''}${values[p] != null ? ' filled' : ''}" data-part="${p}"><circle cx="${L.pin[0]}" cy="${L.pin[1]}" r="10"/><text x="${L.pin[0]}" y="${L.pin[1]}">${LETTERS[i]}</text></g>`;
  }).join('');
  return `<svg viewBox="0 0 300 200" role="img" aria-label="${KINDS[kind].name}の測り方">${D.shape}${lines}</svg>`;
}

const toNum = (v) => {
  const s = String(v ?? '').normalize('NFKC').replace(/[^\d.]/g, '');
  const n = parseFloat(s);
  return Number.isFinite(n) ? Math.round(n * 10) / 10 : null;
};

export function render(root, { id }) {
  const editing = id && id !== 'new' ? getRef(id) : null;
  if (id && id !== 'new' && !editing) {
    root.innerHTML = '<div class="empty"><p class="display">404</p><p>この服は見つかりませんでした。</p><a class="btn btn-ink" href="#wardrobe">基準の服へ<span class="arr">→</span></a></div>';
    return;
  }
  const r = editing
    ? structuredClone(editing)
    : { id: newId('r'), kind: store.settings.lastKind || 'shirt', name: '', brand: '', sizeLabel: '', measures: {}, fit: 1, rating: 3, color: '#EEECE7', photo: null, memo: '' };
  if (!r.measures) r.measures = {};
  let active = partsOf(r.kind)[0];

  function warnOf(p) {
    const v = r.measures[p];
    if (v == null) return '';
    const [lo, hi] = RANGES[p];
    return v < lo || v > hi ? `目安（${lo}〜${hi}cm）から外れています。測り方を確かめてください。` : '';
  }

  function draw() {
    const parts = partsOf(r.kind);
    if (!parts.includes(active)) active = parts[0];
    root.innerHTML = `
    <header class="shead">
      <div class="meta-row"><span>${editing ? 'Edit' : 'New'} reference</span><span>${esc(KINDS[r.kind].en)}</span></div>
      <div class="shead-main"><h1 class="shead-title">${editing ? '基準の服を編集' : '基準の服を登録'}</h1></div>
      <p class="shead-sub">平らな場所に置いて、メジャーで測ってください。分からない部位は空のままで大丈夫です。</p>
      ${editing ? `<button class="btn btn-outline btn-sm wear-link" data-act="wear">${icon('body')}この服の着用イメージを見る<span class="arr">→</span></button>` : ''}
    </header>

    <div class="ttabs" role="tablist" aria-label="服の種類">
      ${KIND_KEYS.map((k) => `<button role="tab" aria-selected="${k === r.kind}" data-kind="${k}">${KINDS[k].name}</button>`).join('')}
    </div>

    <div class="diagram">${diagram(r.kind, active, r.measures)}</div>
    <p class="howto" aria-live="polite"><b>${LETTERS[parts.indexOf(active)]} ${PARTS[active].name}</b>${esc(HOW_TO_MEASURE[active])}</p>

    <div class="numgrid">
      ${parts.map((p, i) => `<label class="numfield${p === active ? ' on' : ''}${warnOf(p) ? ' warn' : ''}">
        <span class="meta"><span class="pin">${LETTERS[i]}</span>${PARTS[p].name}</span>
        <input inputmode="decimal" data-part="${p}" value="${r.measures[p] != null ? fmt(r.measures[p]) : ''}" placeholder="—" autocomplete="off" aria-describedby="w-${p}">
        <span class="unit">cm</span>
      </label>`).join('')}
    </div>
    <div id="warns">${parts.map((p) => `<p class="field-error" id="w-${p}">${warnOf(p) ? `${PARTS[p].name}：${warnOf(p)}` : ''}</p>`).join('')}</div>
    <button class="chip" data-act="from-chart" style="margin-top:14px">${icon('paste')}買ったときのサイズ表から入れる</button>

    <section class="ctrl" aria-labelledby="fit-h">
      <div class="ctrl-head"><span class="meta" id="fit-h">Fit ・ この服、どんな感じで着ている？</span></div>
      <div class="fits" role="radiogroup" aria-labelledby="fit-h">
        ${FITS.map((f) => `<button class="fit-btn" role="radio" aria-checked="${r.fit === f.key}" data-fit="${f.key}">${fitIcon(f.key)}<span>${f.name}</span></button>`).join('')}
      </div>
    </section>

    <section class="ctrl" aria-labelledby="rate-h">
      <div class="ctrl-head"><span class="meta" id="rate-h">Rating ・ お気に入り度</span><span class="small dim">高いほど判定で重く見ます</span></div>
      <div class="seg jp wide" role="group" aria-labelledby="rate-h">
        ${RATINGS.map((x) => `<button aria-pressed="${r.rating === x.key}" data-rating="${x.key}">${'★'.repeat(x.key)} ${x.name}</button>`).join('')}
      </div>
    </section>

    <section class="ctrl">
      <label class="field"><span class="field-label">名前（任意）</span><input class="uline" data-field="name" value="${esc(r.name)}" maxlength="60" placeholder="例：白のオックスフォードシャツ" autocomplete="off"></label>
      <div class="formgrid">
        <label class="field"><span class="field-label">ブランド</span><input class="uline" data-field="brand" value="${esc(r.brand)}" maxlength="40" autocomplete="off"></label>
        <label class="field"><span class="field-label">サイズ表記</span><input class="uline" data-field="sizeLabel" value="${esc(r.sizeLabel)}" maxlength="10" placeholder="M・38 など" autocomplete="off"></label>
      </div>
    </section>

    <section class="ctrl" aria-labelledby="color-h">
      <div class="ctrl-head"><span class="meta" id="color-h">Color ・ 服の色</span><span class="small dim">着用イメージで使います</span></div>
      <div class="swatches" role="group" aria-labelledby="color-h">
        ${COLORS.map((c) => `<button class="swatch" style="background:${c.hex}" aria-pressed="${c.hex === r.color}" data-color="${c.hex}" aria-label="${c.name}"></button>`).join('')}
      </div>
    </section>

    <section class="ctrl" aria-labelledby="photo-h">
      <div class="ctrl-head"><span class="meta" id="photo-h">Photo ・ 写真（任意）</span></div>
      <div class="photo-pick">
        ${r.photo ? `<span class="prev" style="background:url('${r.photo}') center / cover" aria-hidden="true"></span>` : `<span class="prev fabric" ${fabricAttrs({ kind: r.kind, color: r.color, size: 240 })} aria-hidden="true"></span>`}
        <div class="btn-col" style="flex:1">
          <button class="btn btn-outline btn-sm" data-act="photo" style="justify-content:flex-start">${icon('camera')}${r.photo ? '写真を変える' : '写真を撮る・選ぶ'}</button>
          ${r.photo ? '<button class="btn-text danger" data-act="photo-del">写真を外す</button>' : '<span class="small dim">写真は端末の中だけに保存されます。</span>'}
        </div>
      </div>
    </section>

    <section class="ctrl"><label class="field"><span class="field-label">メモ</span><textarea class="uline" data-field="memo" maxlength="400" rows="2">${esc(r.memo)}</textarea></label></section>

    <div class="actionbar">
      <button class="btn btn-ink" data-act="save"><span class="btn-label"><span class="meta">Save</span>${editing ? '保存する' : '基準の服に登録する'}</span><span class="arr">→</span></button>
    </div>
    ${editing ? '<div class="result-foot"><button class="btn-text danger" data-act="delete">この服を削除</button></div>' : ''}`;
    hydrate(root);
    root.querySelector('.ttabs [aria-selected="true"]')?.scrollIntoView({ inline: 'center', block: 'nearest' });
  }

  function setActive(p) {
    active = p;
    const parts = partsOf(r.kind);
    root.querySelector('.diagram').innerHTML = diagram(r.kind, active, r.measures);
    root.querySelector('.howto').innerHTML = `<b>${LETTERS[parts.indexOf(p)]} ${PARTS[p].name}</b>${esc(HOW_TO_MEASURE[p])}`;
    root.querySelectorAll('.numfield').forEach((f) => f.classList.toggle('on', f.querySelector('input').dataset.part === p));
  }

  root.addEventListener('focusin', (e) => {
    const p = e.target.dataset?.part;
    if (p && e.target.tagName === 'INPUT') setActive(p);
  });
  root.addEventListener('input', (e) => {
    const t = e.target;
    if (t.dataset.part && t.tagName === 'INPUT') {
      const p = t.dataset.part;
      r.measures[p] = toNum(t.value);
      if (r.measures[p] == null) delete r.measures[p];
      const w = warnOf(p);
      t.closest('.numfield').classList.toggle('warn', !!w);
      root.querySelector(`#w-${p}`).textContent = w ? `${PARTS[p].name}：${w}` : '';
      root.querySelector(`.pin[data-part="${p}"]`)?.classList.toggle('filled', r.measures[p] != null);
    }
    if (t.dataset.field) r[t.dataset.field] = t.value;
  });

  root.addEventListener('click', async (e) => {
    const pin = e.target.closest('.pin[data-part]');
    if (pin) { setActive(pin.dataset.part); root.querySelector(`input[data-part="${pin.dataset.part}"]`)?.focus(); return; }
    const kb = e.target.closest('[data-kind]');
    if (kb) { r.kind = kb.dataset.kind; saveSettings({ lastKind: r.kind }); draw(); return; }
    const fb = e.target.closest('[data-fit]');
    if (fb) { r.fit = Number(fb.dataset.fit); root.querySelectorAll('[data-fit]').forEach((b) => b.setAttribute('aria-checked', b === fb)); return; }
    const rb = e.target.closest('[data-rating]');
    if (rb) { r.rating = Number(rb.dataset.rating); root.querySelectorAll('[data-rating]').forEach((b) => b.setAttribute('aria-pressed', b === rb)); return; }
    const cb = e.target.closest('[data-color]');
    if (cb) { r.color = cb.dataset.color; draw(); return; }

    const act = e.target.closest('[data-act]')?.dataset.act;
    if (act === 'photo') {
      const input = document.getElementById('file-photo');
      input.value = '';
      input.onchange = async () => {
        const file = input.files?.[0];
        if (!file) return;
        try {
          const out = await processPhoto(file);
          r.photo = out.dataUrl;
          r.color = out.color;
          draw();
          toast(`写真から色を「${out.colorName}」にしました`);
        } catch {
          toast('写真を読み込めませんでした');
        }
      };
      input.click();
    }
    if (act === 'photo-del') { r.photo = null; draw(); }
    if (act === 'from-chart') openFromChart();
    if (act === 'save' || act === 'wear') {
      const filled = partsOf(r.kind).filter((p) => r.measures[p] != null);
      if (!filled.length) { toast('実寸を1つ以上入れてください'); root.querySelector('.numfield input')?.focus(); return; }
      for (const k of Object.keys(r.measures)) if (!partsOf(r.kind).includes(k) && k !== 'yuki') delete r.measures[k];
      r.name = (r.name || '').trim() || `${KINDS[r.kind].name}${r.sizeLabel ? `（${r.sizeLabel.trim()}）` : ''}`;
      // 着用イメージへ：変えたところがあれば保存してから開く
      if (act === 'wear') {
        const before = getRef(r.id);
        const changed = JSON.stringify({ ...before, updatedAt: 0 }) !== JSON.stringify({ ...r, updatedAt: 0 });
        if (changed) {
          await saveRef(r);
          toast('変更を保存しました');
        }
        go(`#wear-${r.id}`);
        return;
      }
      await saveRef(r);
      toast(editing ? '保存しました' : '基準の服に登録しました');
      history.length > 1 && editing ? history.back() : go('#wardrobe');
    }
    if (act === 'delete') {
      const ok = await confirmSheet({ title: 'この服を削除', text: `「${r.name}」を基準の服から外します。元に戻せません。`, ok: '削除する', danger: true });
      if (ok) { await deleteRef(r.id); toast('削除しました'); go('#wardrobe'); }
    }
  });

  // 買ったときのサイズ表から、そのサイズの実寸を入れる（機能一覧 1-8）
  function openFromChart() {
    openSheet({
      title: 'サイズ表から入れる',
      body: `<p class="small dim" style="margin:0 0 10px">その服を買ったお店のサイズ表を貼って、買ったサイズを選んでください。</p>
        <div class="pastebox" style="margin-top:0"><textarea id="fc-text" spellcheck="false" wrap="off" placeholder="サイズ 着丈 身幅 肩幅 袖丈&#10;M 72 56 46 60" aria-label="サイズ表"></textarea>
          <div class="pastebox-bar"><span class="small dim">表を貼るか、スクショを読み取ります</span><button class="btn-text" data-act="fc-photo">${icon('scan')}写真から</button></div></div>
        <div id="fc-ocr"></div>
        <p class="meta" style="margin:14px 0 8px" id="fc-shape">Size</p>
        <div class="chips" id="fc-sizes"><span class="small dim">表を貼るとサイズが出ます</span></div>`,
      onMount: (el, close) => {
        const ta = el.querySelector('#fc-text');
        let chart = null;
        ta.addEventListener('input', () => {
          chart = parseChart(ta.value, r.kind);
          const box = el.querySelector('#fc-sizes');
          if (!chart.ok) { box.innerHTML = '<span class="small dim">まだ表が見つかりません</span>'; return; }
          const s = chartShape(chart);
          el.querySelector('#fc-shape').textContent = `[ ${s.sizes} SIZES × ${s.parts} MEASURES ] 買ったサイズは？`;
          box.innerHTML = chart.sizes.map((x, i) => `<button class="chip" data-i="${i}">${esc(x)}</button>`).join('');
        });
        el.addEventListener('click', async (e) => {
          if (e.target.closest('[data-act="fc-photo"]')) {
            const text = await readPhoto({ inline: el.querySelector('#fc-ocr') });
            if (text == null || !el.isConnected) return;
            ta.value = text.trim();
            ta.dispatchEvent(new Event('input'));
            toast(chart?.ok ? '読み取りました。買ったサイズを選んでください' : '表が見つかりませんでした。文字を直すか、手で入れてください');
            return;
          }
          const b = e.target.closest('[data-i]');
          if (!b || !chart) return;
          const i = Number(b.dataset.i);
          for (const p of partsOf(r.kind)) {
            const v = chart.rows[p]?.[i];
            if (v != null) r.measures[p] = v;
          }
          if (r.measures.sleeve == null && chart.rows.yuki?.[i] != null && r.measures.shoulder != null) r.measures.sleeve = Math.round((chart.rows.yuki[i] - r.measures.shoulder / 2) * 10) / 10;
          r.sizeLabel = chart.sizes[i];
          close();
          draw();
          toast(`${chart.sizes[i]} の実寸を入れました`);
        });
      },
    });
  }

  draw();
}

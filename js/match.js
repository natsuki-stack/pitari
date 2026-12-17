// サイズ照合（設計書 8章）とシルエット・ラインの計算（設計書 9章）
import {
  PARTS, GROUPS, KINDS, groupOf, FIT_STEP, LENGTH_ADJ, LINES, RATING_WEIGHT, phrase, fitName,
} from './parts.js';
import { bodyModel } from './figure2d.js';

const SHORT_SLEEVE = 35; // これより短い袖は半袖とみなす
const isNum = (v) => typeof v === 'number' && Number.isFinite(v);

const TARGET_KEYS = {
  tops: ['length', 'width', 'shoulder', 'yuki', 'sleeve'],
  onepiece: ['length', 'width', 'shoulder', 'yuki', 'sleeve', 'waist'],
  pants: ['waist', 'hip', 'rise', 'inseam', 'thigh', 'hem'],
  skirt: ['waist', 'hip', 'total'],
};

// ---- 値の取り出し -------------------------------------------------------------------
export function refValue(ref, key) {
  const m = ref?.measures || {};
  if (key === 'yuki') {
    if (isNum(m.yuki)) return m.yuki;
    if (isNum(m.shoulder) && isNum(m.sleeve)) return m.shoulder / 2 + m.sleeve;
    return null;
  }
  if (key === 'sleeve' && !isNum(m.sleeve) && isNum(m.yuki) && isNum(m.shoulder)) return m.yuki - m.shoulder / 2;
  return isNum(m[key]) ? m[key] : null;
}

export function chartValue(chart, key, i) {
  const v = chart.rows?.[key]?.[i];
  if (isNum(v)) return v;
  if (key === 'yuki') {
    const sh = chart.rows?.shoulder?.[i];
    const sl = chart.rows?.sleeve?.[i];
    if (isNum(sh) && isNum(sl)) return sh / 2 + sl;
  }
  if (key === 'sleeve') {
    const sh = chart.rows?.shoulder?.[i];
    const yk = chart.rows?.yuki?.[i];
    if (isNum(sh) && isNum(yk)) return yk - sh / 2;
  }
  return null;
}

// あるサイズの実寸をまとめて取り出す（着用イメージ・基準の服への登録に使う）
export function sizeMeasures(chart, i) {
  const out = {};
  for (const k of Object.keys(PARTS)) {
    const v = chartValue(chart, k, i);
    if (v != null) out[k] = Math.round(v * 10) / 10;
  }
  return out;
}

// ---- 基準の服を選ぶ（設計書 8-1） ---------------------------------------------------------
export function pickReferences(refs, kind, ids) {
  const all = refs || [];
  if (ids && ids.length) {
    const sel = all.filter((r) => ids.includes(r.id));
    if (sel.length) return { refs: sel, basis: sel.every((r) => r.kind === kind) ? 'reference' : 'approx', manual: true };
  }
  const same = all.filter((r) => r.kind === kind);
  if (same.length) return { refs: same, basis: 'reference' };
  for (const k of KINDS[kind]?.near || []) {
    const near = all.filter((r) => r.kind === k);
    if (near.length) return { refs: near, basis: 'approx', nearKind: k };
  }
  const g = groupOf(kind);
  const grp = all.filter((r) => groupOf(r.kind) === g);
  if (grp.length) return { refs: grp, basis: 'approx', nearKind: grp[0].kind };
  return { refs: [], basis: 'body' };
}

// 判定の記録で選んだ基準の服のうち、この種類の服と比べるもの（同じ種類 → 近い種類の順）。比べられる服がなければ null
export function comparableRefIds(refs, kind, ids) {
  const sel = (refs || []).filter((r) => (ids || []).includes(r.id));
  const same = sel.filter((r) => r.kind === kind);
  if (same.length) return same.map((r) => r.id);
  for (const k of KINDS[kind]?.near || []) {
    const near = sel.filter((r) => r.kind === k);
    if (near.length) return near.map((r) => r.id);
  }
  return null;
}

export function candidatesFor(refs, kind) {
  const g = groupOf(kind);
  return (refs || []).filter((r) => groupOf(r.kind) === g)
    .sort((a, b) => (a.kind === kind ? 0 : 1) - (b.kind === kind ? 0 : 1) || (b.rating || 0) - (a.rating || 0));
}

// ---- ライン ----------------------------------------------------------------------------
export function linePreset(line, kind) {
  const r = LINES[line]?.rules?.[groupOf(kind)];
  return r ? { fit: r.fit, length: r.length } : null;
}

export function lineAdvice(line, kind) {
  const L = LINES[line];
  if (!L) return null;
  const g = groupOf(kind);
  return g === 'pants' || g === 'skirt' ? L.pair.bottom : L.pair.top;
}

// ---- からだのサイズから目標を作る（設計書 8-5） ---------------------------------------------
export function bodyTarget(profile, kind, fit = 1) {
  const p = profile || {};
  const g = groupOf(kind);
  const H = isNum(p.height) ? p.height : null;
  const st = FIT_STEP[g];
  const shift = fit - 1;
  const out = {};
  if (g === 'tops' || g === 'onepiece') {
    if (isNum(p.bust)) out.width = p.bust / 2 + (p.gender === 'men' ? 7 : p.gender === 'women' ? 6 : 6.5) + shift * st.width;
    const sh = isNum(p.shoulder) ? p.shoulder : H ? H * (p.gender === 'men' ? 0.26 : p.gender === 'women' ? 0.245 : 0.252) : null;
    if (sh) out.shoulder = sh + 1 + shift * st.shoulder;
    if (H) out.length = H * (KINDS[kind]?.lenRatio || 0.42) + shift * st.length;
    if (H) out.yuki = H * (p.gender === 'women' ? 0.48 : 0.49) + shift * st.yuki;
    if (g === 'onepiece' && isNum(p.waist)) out.waist = p.waist + 6 + shift * st.waist;
  } else if (g === 'pants') {
    if (isNum(p.waist)) out.waist = p.waist + 2;
    if (isNum(p.hip)) {
      out.hip = p.hip + 8 + shift * st.hip;
      out.thigh = (p.hip + 8) * 0.31 + shift * st.thigh;
    }
    const ins = isNum(p.inseam) ? p.inseam : H ? H * 0.45 : null;
    if (ins) out.inseam = ins;
  } else if (g === 'skirt') {
    if (isNum(p.waist)) out.waist = p.waist + 2;
    if (isNum(p.hip)) out.hip = p.hip + 8 + shift * st.hip;
  }
  return out;
}

// ---- 目標の寸法（設計書 8-1・9章） -------------------------------------------------------
export function computeTarget({ refs = [], kind, profile, settings = {} }) {
  const g = groupOf(kind);
  const step = FIT_STEP[g];
  let values = {};
  if (refs.length) {
    for (const key of TARGET_KEYS[g]) {
      let sum = 0;
      let wsum = 0;
      for (const r of refs) {
        const v = refValue(r, key);
        if (v == null) continue;
        const w = RATING_WEIGHT[r.rating] ?? 0.7;
        const shift = settings.fit == null ? 0 : (settings.fit - (r.fit ?? 1)) * (step[key] || 0);
        sum += (v + shift) * w;
        wsum += w;
      }
      if (wsum) values[key] = sum / wsum;
    }
  } else {
    values = bodyTarget(profile, kind, settings.fit ?? 1);
  }
  const la = LENGTH_ADJ[g];
  if (settings.length && values[la.part] != null) values[la.part] += settings.length < 0 ? la.short : la.long;
  const lr = settings.line ? LINES[settings.line]?.rules?.[g] : null;
  if (lr) for (const [k, d] of Object.entries(lr.shape)) if (values[k] != null) values[k] += d;
  return values;
}

// ---- 点数（設計書 8-3） ----------------------------------------------------------------
export function partScore(d, key) {
  const e = Math.abs(d) / PARTS[key].tol;
  return { e, s: Math.exp(-0.15 * e * e) };
}

export function scoreSizes(chart, kind, target, { skipSleeve = false } = {}) {
  const W = GROUPS[groupOf(kind)].weights;
  const total = Object.values(W).reduce((a, b) => a + b, 0);
  return chart.sizes.map((label, i) => {
    const diffs = [];
    let ws = 0;
    let acc = 0;
    for (const [key, w] of Object.entries(W)) {
      let k = key;
      let v = chartValue(chart, key, i);
      let t = target[key];
      if (key === 'yuki') {
        if (skipSleeve) continue;
        if (v == null || t == null) {
          const vs = chart.rows?.sleeve?.[i];
          if (isNum(vs) && isNum(target.sleeve)) { k = 'sleeve'; v = vs; t = target.sleeve; } else continue;
        }
      }
      if (!isNum(v) || !isNum(t)) continue;
      const d = v - t;
      const { e, s } = partScore(d, k);
      diffs.push({ key: k, value: v, target: t, d, e, s, w, within: e <= 1 + 1e-9 });
      ws += w;
      acc += w * s;
    }
    return { label, index: i, score: ws ? Math.round((100 * acc) / ws) : null, diffs, coverage: ws / total };
  });
}

export function verdictOf(score) {
  if (score >= 90) return { key: 'perfect', name: 'ぴったり' };
  if (score >= 75) return { key: 'close', name: 'ほぼ合う' };
  if (score >= 55) return { key: 'diff', name: '差がある' };
  return { key: 'off', name: '合わない' };
}

// ---- ひとことコメント（設計書 8-6） -----------------------------------------------------------
function buildComment(best, second, scored, kind) {
  const notable = best.diffs.filter((x) => Math.abs(x.d) >= 1.5 && x.e >= 0.5).sort((a, b) => b.e - a.e);
  const shown = notable.slice(0, 2);
  const rest = notable.slice(2);
  const headline = `${best.label}が一番近いです。`;
  let body;
  if (!shown.length) body = 'ほぼ同じサイズ感です。';
  else {
    const others = best.diffs.length - shown.length;
    body = shown.map((x) => phrase(x.key, x.d)).join('、') + (others > 0 && !rest.length ? '、ほかはほぼ同じです。' : 'です。');
  }

  const g = groupOf(kind);
  const vol = g === 'pants' || g === 'skirt' ? ['waist', 'hip', 'thigh'] : ['width', 'shoulder'];
  const valid = scored.filter((s) => s.score != null);
  const isLast = best.index === Math.max(...valid.map((s) => s.index));
  const isFirst = best.index === Math.min(...valid.map((s) => s.index));
  const volDiffs = best.diffs.filter((x) => vol.includes(x.key));
  let extra = '';
  if (valid.length > 1 && isLast && volDiffs.some((x) => x.d <= -1.5)) {
    extra = `もっとゆったりさせたいなら、ひとつ上のサイズも検討してください（この表では${best.label}が一番大きいサイズです）。`;
  } else if (valid.length > 1 && isFirst && volDiffs.some((x) => x.d >= 1.5)) {
    extra = `もっとすっきり着たいなら、ひとつ下のサイズも検討してください（この表では${best.label}が一番小さいサイズです）。`;
  } else if (valid.length === 1 && volDiffs.some((x) => Math.abs(x.d) >= 1.5)) {
    extra = 'この表にはほかのサイズがありません。';
  }

  let tie = '';
  if (second && best.score - second.score <= 3) {
    const better = second.diffs
      .filter((sd) => {
        const bd = best.diffs.find((x) => x.key === sd.key);
        return bd && Math.abs(sd.d) + 0.5 < Math.abs(bd.d);
      })
      .sort((a, b) => b.w - a.w)[0];
    tie = better
      ? `${second.label}も近く、${second.label}なら${PARTS[better.key].name}がより近くなります。`
      : `${second.label}もほぼ同じくらい近いです。`;
  }
  return { headline, body, extra, tie, text: [headline, body, extra, tie].filter(Boolean).join('') };
}

// ---- 入口 ----------------------------------------------------------------------------
export function judge({ chart, kind, refs = [], profile = {}, settings = {} }) {
  const st = { fit: null, length: 0, line: null, refIds: null, ...settings };
  const g = groupOf(kind);
  const pick = pickReferences(refs, kind, st.refIds);
  const usedRefs = pick.refs;
  const basis = usedRefs.length ? pick.basis : 'body';

  let refFit = 1;
  if (usedRefs.length) {
    let s = 0;
    let w = 0;
    for (const r of usedRefs) {
      const rw = RATING_WEIGHT[r.rating] ?? 0.7;
      s += (r.fit ?? 1) * rw;
      w += rw;
    }
    refFit = Math.round(s / w);
  }
  const fitEffective = st.fit ?? refFit;
  // 基準の服がなく、身長だけ（または身長と体重）が分かっているときは、採寸していない部位を推定で補う（目安になる）
  let prof = profile || {};
  let estimatedBody = false;
  if (basis === 'body' && isNum(prof.height)) {
    const B = bodyModel(prof);
    const fill = {};
    for (const k of ['shoulder', 'bust', 'waist', 'hip', 'inseam']) {
      if (!isNum(prof[k])) {
        fill[k] = Math.round(B[k] * 10) / 10;
        estimatedBody = true;
      }
    }
    prof = { ...prof, ...fill };
  }
  const target = computeTarget({ refs: usedRefs, kind, profile: prof, settings: st });

  const notes = [];
  // 半袖と長袖が混ざっていたら、袖は比べない
  let skipSleeve = false;
  if (g === 'tops' || g === 'onepiece') {
    const chartSleeves = (chart.rows?.sleeve || []).filter(isNum);
    const chartShort = chartSleeves.length ? chartSleeves.reduce((a, b) => a + b, 0) / chartSleeves.length < SHORT_SLEEVE : null;
    const tSleeve = isNum(target.sleeve) ? target.sleeve : isNum(target.yuki) && isNum(target.shoulder) ? target.yuki - target.shoulder / 2 : null;
    const targetShort = tSleeve != null ? tSleeve < SHORT_SLEEVE : null;
    if (chartShort != null && targetShort != null && chartShort !== targetShort) {
      skipSleeve = true;
      notes.push({ type: 'info', text: '半袖と長袖で袖のつくりが違うため、袖の長さは比べていません。' });
    }
  }

  if (basis === 'approx' && pick.nearKind) notes.push({ type: 'info', text: `同じ種類の基準の服がないため、近い種類（${KINDS[pick.nearKind].name}）と比べています。` });
  if (basis === 'body') notes.push({ type: 'info', text: 'まだ基準の服がないため、からだのサイズから計算した目安です。' });
  if (estimatedBody) notes.push({ type: 'info', text: `からだのサイズの一部を、身長${isNum(profile.weight) ? '・体重' : ''}から推定しています。マイページで採寸値を入れると正確になります。` });

  const scored = scoreSizes(chart, kind, target, { skipSleeve });
  const ranked = scored.filter((s) => s.score != null).sort((a, b) => b.score - a.score || a.index - b.index);
  if (!ranked.length) {
    return {
      ok: false,
      reason: basis === 'body' ? 'no-basis' : 'no-overlap',
      basis, usedRefs, target, sizes: scored, notes, fitEffective, refFit, settings: st,
    };
  }
  const best = ranked[0];
  const second = ranked[1] || null;
  if (best.coverage < 0.5) notes.push({ type: 'warn', text: '比べられた部位が少ないため、目安としてご覧ください。' });

  return {
    ok: true,
    sizes: scored,
    best,
    second,
    verdict: verdictOf(best.score),
    comment: buildComment(best, second, scored, kind),
    lineAdvice: st.line ? lineAdvice(st.line, kind) : null,
    basis,
    nearKind: pick.nearKind || null,
    usedRefs,
    target,
    fitEffective,
    fitLabel: fitName(fitEffective),
    refFit,
    notes,
    lowConfidence: best.coverage < 0.5 || estimatedBody,
    estimatedBody,
    settings: st,
  };
}

// 買ったサイズを基準の服にする（機能一覧 1-9）
export function referenceFromChart(chart, i, kind) {
  const m = {};
  for (const k of GROUPS[groupOf(kind)].parts) {
    const v = chart.rows?.[k]?.[i];
    if (isNum(v)) m[k] = v;
  }
  if (!isNum(m.sleeve) && isNum(chart.rows?.yuki?.[i])) m.yuki = chart.rows.yuki[i];
  return m;
}

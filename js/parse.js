// サイズ表の読み取り（設計書 7章）
// 貼り付けた文字から「サイズ × 部位」の表を作る。表の向き・言い方のゆれ・単位・一周と平置きをそろえる。
import { PARTS, groupOf, partsOf } from './parts.js';

// 表での言い方 → 部位。length* は服の種類で着丈か総丈かが変わる
const SYNONYMS = [
  ['ゆき丈', 'yuki'], ['裄丈', 'yuki'], ['裄', 'yuki'], ['ゆき', 'yuki'],
  ['袖丈', 'sleeve'], ['そで丈', 'sleeve'], ['袖長', 'sleeve'], ['袖', 'sleeve'], ['そで', 'sleeve'], ['sleeve', 'sleeve'],
  ['着丈', 'length*'], ['身丈', 'length*'], ['後ろ丈', 'length*'], ['後丈', 'length*'], ['総丈', 'length*'], ['スカート丈', 'length*'],
  ['body length', 'length*'], ['length', 'length*'], ['丈', 'length*'],
  ['身幅', 'width'], ['胸幅', 'width'], ['バスト', 'width'], ['胸囲', 'width'], ['チェスト', 'width'],
  ['pit to pit', 'width'], ['bust', 'width'], ['chest', 'width'], ['width', 'width'],
  ['肩幅', 'shoulder'], ['肩', 'shoulder'], ['shoulder', 'shoulder'],
  ['ウエスト', 'waist'], ['ウェスト', 'waist'], ['胴囲', 'waist'], ['waist', 'waist'],
  ['ヒップ', 'hip'], ['尻囲', 'hip'], ['hip', 'hip'],
  ['前股上', 'rise'], ['股上', 'rise'], ['rise', 'rise'],
  ['股下', 'inseam'], ['レングス', 'inseam'], ['inside leg', 'inseam'], ['inseam', 'inseam'],
  ['わたり幅', 'thigh'], ['渡り幅', 'thigh'], ['ワタリ幅', 'thigh'], ['わたり', 'thigh'], ['ワタリ', 'thigh'], ['渡り', 'thigh'], ['もも幅', 'thigh'], ['もも周り', 'thigh'],
  ['太もも', 'thigh'], ['腿', 'thigh'], ['thigh', 'thigh'],
  ['裾幅', 'hem'], ['すそ幅', 'hem'], ['裾周り', 'hem'], ['裾口', 'hem'], ['裾', 'hem'], ['すそ', 'hem'], ['leg opening', 'hem'], ['hem', 'hem'],
].sort((a, b) => b[0].length - a[0].length);

const MULTIWORD = ['body length', 'pit to pit', 'inside leg', 'leg opening'];
const SIZE_WORD = /^(XXS|XS|SS|S|M|L|LL|XL|XXL|XXXL|[2-6]XL|[3-6]L|F|FREE|フリー|フリーサイズ|ONESIZE|OS|XS∕S|S∕M|M∕L|L∕XL|XL∕XXL|\d{1,2}号|X{0,2}-?SMALL|SMALL|MEDIUM|X{0,3}-?LARGE|LARGE)$/i;
// 英語で書いたサイズ名 → 短い書き方
const LONG_SIZE = { SMALL: 'S', 'X-SMALL': 'XS', XSMALL: 'XS', 'XX-SMALL': 'XXS', XXSMALL: 'XXS', MEDIUM: 'M', LARGE: 'L', 'X-LARGE': 'XL', XLARGE: 'XL', 'XX-LARGE': 'XXL', XXLARGE: 'XXL', 'XXX-LARGE': 'XXXL', XXXLARGE: 'XXXL' };
const HEAD_WORD = /^(サイズ|size|寸法|表記|号数|サイズ表記|部位|単位|cm|\(cm\)|サイズ\(cm\)|size\(cm\)|サイズ\/cm|-)$/i;
const UNIT_ONLY = /^\(?(cm|センチ|inch|inches|in|インチ)\)?$/i;
const INCH = /inch|インチ|\(in\)|\bin\b|″/i;

export const FORMAT_NAMES = {
  V: '表（サイズが縦に並ぶ形）',
  H: '表（サイズが横に並ぶ形）',
  P: '1行に1サイズの文章',
  S: '1マスずつ改行された並び',
  K: 'サイズごとの「部位：数値」',
};

// ---- 小さな部品 ---------------------------------------------------------------
// 写真の文字認識は、日本語の言葉の途中に空白を入れることがある（「サイ ズ」「そ で 丈」）。
// つなぐと知っている言葉（部位・見出し）になるときだけ、空白を取ってつなぐ
const JP = /^[\u3040-\u30ff\u3400-\u9fff\uff66-\uff9f]+$/;
const KNOWN_WORDS = new Set([
  'サイズ', 'サイズ表', 'サイズ表記', '部位', '表記', '号数', '単位', 'フリー', 'フリーサイズ', '平置き', '実寸',
]);
function joinSplitWords(line) {
  return line.split('\t').map((seg) => {
    const toks = seg.split(/ +/);
    const out = [];
    for (let i = 0; i < toks.length;) {
      let joined = 0;
      for (let k = Math.min(6, toks.length - i); k >= 2; k--) {
        const part = toks.slice(i, i + k);
        if (!part.every((t) => JP.test(t))) continue;
        const w = part.join('');
        if (KNOWN_WORDS.has(w) || SYNONYMS.some(([syn]) => syn === w)) {
          out.push(w);
          joined = k;
          break;
        }
      }
      if (joined) i += joined;
      else out.push(toks[i++]);
    }
    return out.join(' ');
  }).join('\t');
}

export function normalize(text) {
  let s = String(text ?? '').normalize('NFKC').replace(/\r\n?/g, '\n').replace(/\u00A0/g, ' ');
  s = s.split('\n').map(joinSplitWords).join('\n');
  // 70〜72 / 70-72 のような幅のある数値
  s = s.replace(/(\d(?:\.\d+)?)\s*[〜～~\-–—−]\s*(?=\d)/g, '$1~');
  // S/M のようなサイズ名を、区切りの「/」と区別する
  s = s.replace(/\b(XS|S|M|L|XL|XXL)\s*\/\s*(S|M|L|XL|XXL|XXXL)\b/gi, '$1∕$2');
  s = s.replace(/one\s+size/gi, 'ONESIZE');
  for (const w of MULTIWORD) s = s.replace(new RegExp(w, 'gi'), w.replace(/ /g, '_'));
  return s;
}

function tokenize(line) {
  const t = line.trim();
  if (!t) return [];
  let cells;
  if (/[\t|]/.test(t)) cells = t.split(/\s*[\t|]\s*/);
  else if (/,/.test(t)) cells = t.split(/\s*,\s*/);
  else cells = t.split(/[\s/]+/);
  return cells
    .map((c) => c.replace(/_/g, ' ').trim())
    .filter((c) => c !== '' && !UNIT_ONLY.test(c));
}

export function num(tok) {
  if (tok == null) return null;
  const s = String(tok).trim().replace(/^約/, '').replace(/(cm|センチ|inches|inch|in|インチ|"|″)$/i, '').trim();
  const m = s.match(/^(\d{1,3}(?:\.\d+)?)(?:~(\d{1,3}(?:\.\d+)?))?$/);
  if (!m) return null;
  const a = parseFloat(m[1]);
  const b = m[2] != null ? parseFloat(m[2]) : null;
  return b != null ? (a + b) / 2 : a;
}

const isEmptyCell = (t) => /^([-–—―ー・*/]|n\/?a|なし)$/i.test(String(t).trim());

export function partOf(token, kind) {
  const raw = String(token ?? '').trim();
  if (!raw || num(raw) != null) return null;
  const t = raw.toLowerCase().replace(/[()（）[\]［］※*:：]/g, '').replace(/cm|inch/g, '').trim();
  if (!t) return null;
  if (t === 'w') return { key: 'waist', flat: null, label: raw };
  if (t === 'h') return { key: 'hip', flat: null, label: raw };
  const g = groupOf(kind);
  for (const [syn, key] of SYNONYMS) {
    if (!t.includes(syn.toLowerCase())) continue;
    let k = key;
    if (k === 'length*') k = g === 'skirt' ? 'total' : 'length';
    const flat = /平置|幅|flat/.test(t) ? true : /周|囲|バスト|チェスト|bust|chest|circ/.test(t) ? false : null;
    return { key: k, flat, label: raw };
  }
  return null;
}

export function normSize(t) {
  let s = String(t).trim().replace(/サイズ$/, '').replace(/∕/g, '/');
  if (/^(フリー|フリーサイズ|ONESIZE|OS)$/i.test(s)) return 'FREE';
  const long = LONG_SIZE[s.toUpperCase()];
  if (long) return long;
  return /^[a-z/]+$/i.test(s) ? s.toUpperCase() : s;
}

const isSizeWord = (t) => SIZE_WORD.test(String(t).trim().replace(/サイズ$/, ''));
const isSizeish = (t) => isSizeWord(t) || /^\d{1,2}$/.test(String(t).trim());

// その行に、部位の名前（着丈・身幅…）が含まれているか
export function mentionsPart(line, kind = 'shirt') {
  return tokenize(normalize(line)).some((c) => partOf(c, kind));
}

// ---- 読み方の候補 --------------------------------------------------------------
function newCand(format) {
  return { format, sizes: [], data: {}, labels: {}, flags: {}, used: new Set(), count: 0 };
}

function put(cand, p, sizeIndex, value) {
  if (value == null) return;
  if (!cand.data[p.key]) cand.data[p.key] = {};
  if (cand.data[p.key][sizeIndex] != null) return;
  cand.data[p.key][sizeIndex] = value;
  cand.labels[p.key] = cand.labels[p.key] || p.label;
  if (p.flat != null && cand.flags[p.key] == null) cand.flags[p.key] = p.flat;
  cand.count++;
}

// サイズが縦に並ぶ表：見出しの行に部位が2つ以上
function tryV(rows, kind) {
  let best = null;
  rows.forEach(({ cells, li }, i) => {
    const keys = cells.map((c) => partOf(c, kind));
    const nParts = keys.filter(Boolean).length;
    if (nParts < 2 && !(nParts === 1 && HEAD_WORD.test(cells[0]))) return;
    const cand = newCand('V');
    cand.used.add(li);
    const lead = !keys[0];
    for (let k = i + 1; k < rows.length; k++) {
      const r = rows[k].cells;
      if (r.map((c) => partOf(c, kind)).filter(Boolean).length >= 2) break;
      if (r.length < 2 || !isSizeish(r[0]) || !r.slice(1).some((c) => num(c) != null)) continue;
      const si = cand.sizes.length;
      cand.sizes.push(normSize(r[0]));
      cand.used.add(rows[k].li);
      r.slice(1).forEach((c, j) => {
        const p = keys[lead ? j + 1 : j];
        if (p && !isEmptyCell(c)) put(cand, p, si, num(c));
      });
    }
    if (cand.sizes.length && (!best || cand.count > best.count)) best = cand;
  });
  return best;
}

// サイズが横に並ぶ表：見出しの行がサイズ名、次の行から「部位 数値 数値…」
function tryH(rows, kind) {
  let best = null;
  rows.forEach(({ cells, li }, i) => {
    const start = HEAD_WORD.test(cells[0]) ? 1 : 0;
    const sizes = cells.slice(start);
    if (!sizes.length || !sizes.every(isSizeish)) return;
    if (start === 0 && sizes.every((s) => /^\d+$/.test(s)) && sizes.length < 2) return;
    const cand = newCand('H');
    cand.sizes = sizes.map(normSize);
    cand.used.add(li);
    for (let k = i + 1; k < rows.length; k++) {
      const r = rows[k].cells;
      const p = partOf(r[0], kind);
      if (!p) {
        if (r.length > 1 && r.slice(start).every(isSizeish) && r.some(isSizeWord)) break;
        continue;
      }
      const vals = r.slice(1);
      if (!vals.some((c) => num(c) != null)) continue;
      cand.used.add(rows[k].li);
      vals.forEach((c, j) => {
        if (j < cand.sizes.length && !isEmptyCell(c)) put(cand, p, j, num(c));
      });
    }
    if (cand.count && (!best || cand.count > best.count)) best = cand;
  });
  return best;
}

// 1行に1サイズ：「M：着丈75cm/身幅56cm」
function tryP(lines, kind) {
  const alt = SYNONYMS.map(([s]) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/ /g, '[ _]')).join('|');
  const pairRe = new RegExp(`(${alt})[^\\d\\n]{0,6}?(\\d{1,3}(?:\\.\\d+)?(?:~\\d{1,3}(?:\\.\\d+)?)?)`, 'gi');
  const cand = newCand('P');
  lines.forEach((line, li) => {
    const m = line.match(/^\s*([A-Za-z0-9∕]{1,6}|フリー|フリーサイズ)\s*(?:サイズ)?\s*[:：\-]?\s*(.+)$/);
    if (!m || !isSizeish(m[1])) return;
    const pairs = [...m[2].matchAll(pairRe)];
    if (!pairs.length) return;
    const si = cand.sizes.length;
    cand.sizes.push(normSize(m[1]));
    cand.used.add(li);
    for (const pm of pairs) {
      const p = partOf(pm[1].replace(/_/g, ' '), kind);
      if (p) put(cand, p, si, num(pm[2]));
    }
  });
  return cand.count ? cand : null;
}

// 1マスずつ改行された並び（スクショの文字認識に多い）
function tryS(rows, kind) {
  const toks = [];
  rows.forEach(({ cells, li }) => cells.forEach((c) => toks.push({ c, li })));
  let best = null;
  // 部位が先に並ぶ形：(サイズ) 着丈 身幅 … / S 73 53 … / M …
  for (let i = 0; i < toks.length; i++) {
    const p0 = partOf(toks[i].c, kind);
    if (!p0) continue;
    const keys = [];
    let j = i;
    while (j < toks.length && partOf(toks[j].c, kind)) keys.push(partOf(toks[j++].c, kind));
    if (keys.length < 2) continue;
    const cand = newCand('S');
    for (let n = i; n < j; n++) cand.used.add(toks[n].li);
    while (j < toks.length && isSizeish(toks[j].c)) {
      const vals = toks.slice(j + 1, j + 1 + keys.length);
      if (vals.length < keys.length || vals.some((v) => num(v.c) == null && !isEmptyCell(v.c))) break;
      const si = cand.sizes.length;
      cand.sizes.push(normSize(toks[j].c));
      cand.used.add(toks[j].li);
      vals.forEach((v, n) => { cand.used.add(v.li); if (!isEmptyCell(v.c)) put(cand, keys[n], si, num(v.c)); });
      j += 1 + keys.length;
    }
    if (cand.count && (!best || cand.count > best.count)) best = cand;
    break;
  }
  // サイズが先に並ぶ形：サイズ S M L / 着丈 73 75 77 / 身幅 …
  for (let i = 0; i < toks.length; i++) {
    if (!isSizeWord(toks[i].c)) continue;
    const sizes = [];
    let j = i;
    while (j < toks.length && isSizeWord(toks[j].c)) sizes.push(normSize(toks[j++].c));
    if (sizes.length < 2) continue;
    const cand = newCand('S');
    cand.sizes = sizes;
    while (j < toks.length) {
      const p = partOf(toks[j].c, kind);
      if (!p) break;
      const vals = toks.slice(j + 1, j + 1 + sizes.length);
      if (vals.length < sizes.length || vals.some((v) => num(v.c) == null && !isEmptyCell(v.c))) break;
      cand.used.add(toks[j].li);
      vals.forEach((v, n) => { cand.used.add(v.li); if (!isEmptyCell(v.c)) put(cand, p, n, num(v.c)); });
      j += 1 + sizes.length;
    }
    if (cand.count && (!best || cand.count > best.count)) best = cand;
    break;
  }
  return best;
}

// サイズごとのまとまり（ZOZOTOWN などの書き方）：
//   MEDIUM（M,Lサイズ相当）
//   身幅：60 / 肩幅：46.5 / 着丈：64 / そで丈：68.5
// サイズ名だけの行（または行の頭）のあとに「部位：数値」が続く。同じ行に続けて書いてあってもよい。
// 「以前購入したアイテム」などの見出しや、同じサイズ名がもう一度出てきたところで、この商品の表は終わりとみなす
const STOP_WORDS = /(以前購入|購入した(アイテム|商品)|購入履歴|お手持ち|手持ちの(アイテム|服)|あなたのサイズ|おすすめ|この商品を見た|関連(商品|アイテム)|似ている(商品|アイテム)|レビュー|口コミ|よく一緒に|最近チェック|閲覧履歴|チェックした(アイテム|商品))/;
// 文字認識の読み間違いを見分けるための、ありえる数値の範囲（cm。平置き・一周のどちらでも入る広さ）
const PLAUSIBLE = { length: [25, 170], total: [25, 150], width: [25, 95], shoulder: [25, 75], sleeve: [5, 100], yuki: [20, 110], waist: [20, 200], hip: [25, 220], rise: [12, 60], inseam: [20, 110], thigh: [12, 120], hem: [6, 100] };

function sizeHeadOf(line) {
  const t = line.replace(/^[\s!|・*※>\-–—【\[(〈《「]+/, '');
  const m = t.match(/^(?:(?:サイズ|size)\s*[:：]?\s*)?([A-Za-z0-9∕\-]{1,9}|フリーサイズ|フリー)(?:サイズ)?(?=$|[\s(（:：/】\]〉》」,、])/i);
  if (!m) return null;
  const tok = m[1];
  if (/^\d{1,2}$/.test(tok)) {
    // 数字のサイズ（0・1・2…）は、そのあとが行の終わりか「(」「サイズ」のときだけ（時刻や日付と見分ける）
    const rest = t.slice(m[0].length).trim();
    if (rest && !/^[(（]/.test(rest)) return null;
  } else if (!isSizeWord(tok)) return null;
  return normSize(tok);
}

function tryK(lines, kind, inch) {
  const alt = SYNONYMS.map(([syn]) => syn.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/ /g, '[ _]')).join('|');
  // 部位と数値の間に入ってよいのは、記号・空白・「約」・かっこ書きだけ（ほかの部位の名前をまたがない）
  const pairRe = new RegExp(`(${alt})(?:\\([^)\\n]{0,8}\\)|[^\\d\\n\\p{L}]|約){0,8}?(\\d{1,3}(?:\\.\\d+)?(?:~\\d{1,3}(?:\\.\\d+)?)?)`, 'giu');
  const cand = newCand('K');
  const seen = new Set();
  let cur = -1;
  let stop = null;
  for (let li = 0; li < lines.length; li++) {
    const line = lines[li];
    const compact = line.replace(/\s+/g, '');
    if (cand.count && STOP_WORDS.test(compact)) {
      stop = { li, why: compact.length > 18 ? `${compact.slice(0, 18)}…` : compact };
      break;
    }
    const head = sizeHeadOf(line);
    if (head) {
      if (seen.has(head) && cand.count) {
        stop = { li, why: 'repeat' };
        break;
      }
      seen.add(head);
      cur = cand.sizes.length;
      cand.sizes.push(head);
      cand.used.add(li);
    }
    if (cur < 0) continue;
    let hit = false;
    for (const pm of line.matchAll(pairRe)) {
      const p = partOf(pm[1].replace(/_/g, ' '), kind);
      let v = num(pm[2]);
      if (!p || v == null) continue;
      const range = PLAUSIBLE[p.key];
      if (range && !inch && (v < range[0] || v > range[1])) {
        // 小数点を読み落とした数値（46.5 → 465）は直す。それでも外れたら使わない
        const v10 = Math.round(v) / 10;
        if (v >= 100 && v10 >= range[0] && v10 <= range[1]) v = v10;
        else continue;
      }
      put(cand, p, cur, v);
      hit = true;
    }
    if (hit) cand.used.add(li);
  }
  if (!cand.count) return null;
  // 数値のなかったサイズ（在庫の表示などで拾ったサイズ名）を除いて、番号を詰める
  const keep = cand.sizes.map((_, i) => Object.values(cand.data).some((d) => d[i] != null));
  if (keep.some((k) => !k)) {
    const map = [];
    cand.sizes = cand.sizes.filter((_, i) => {
      if (keep[i]) map[i] = map.filter((x) => x != null).length;
      return keep[i];
    });
    for (const key of Object.keys(cand.data)) {
      const d = {};
      for (const [i, v] of Object.entries(cand.data[key])) if (map[i] != null) d[map[i]] = v;
      cand.data[key] = d;
    }
  }
  // 止めたところより下にも数値があれば、読まなかったことを伝える
  if (stop && lines.slice(stop.li).some((l) => pairRe.test(l))) cand.stop = stop.why;
  pairRe.lastIndex = 0;
  return cand;
}

const median = (arr) => {
  const v = arr.filter((x) => x != null).sort((a, b) => a - b);
  if (!v.length) return null;
  const m = Math.floor(v.length / 2);
  return v.length % 2 ? v[m] : (v[m - 1] + v[m]) / 2;
};
const round1 = (v) => (v == null ? null : Math.round(v * 10) / 10);

// 一周・平置きをそろえる（設計書 6-3）。factor をかけた結果を返し、確認画面で元に戻せるようにする
const CONVERSIONS = [
  { key: 'width', factor: 0.5, test: (flag, med) => (flag === false && med > 60) || (flag !== true && med > 70), text: '身幅は一周（バスト・胸囲）の長さとして読み、半分にして平置きにそろえました。' },
  { key: 'waist', factor: 2, test: (flag, med) => flag === true || (flag !== false && med < 45), text: 'ウエストは平置きの長さとして読み、2倍して一周にそろえました。' },
  { key: 'hip', factor: 2, test: (flag, med) => flag === true || (flag !== false && med < 55), text: 'ヒップは平置きの長さとして読み、2倍して一周にそろえました。' },
  { key: 'thigh', factor: 0.5, test: (flag, med) => (flag === false && med > 38) || (flag !== true && med > 45), text: 'わたり幅は一周の長さとして読み、半分にして平置きにそろえました。' },
  { key: 'hem', factor: 0.5, test: (flag, med) => (flag === false && med > 28) || (flag !== true && med > 40), text: '裾幅は一周の長さとして読み、半分にして平置きにそろえました。' },
];

// ---- 入口 ----------------------------------------------------------------------
export function parseChart(text, kind = 'shirt') {
  const src = normalize(text);
  const lines = src.split('\n');
  const rows = lines.map((l, li) => ({ cells: tokenize(l), li })).filter((r) => r.cells.length);
  const inch = INCH.test(src);

  const cands = [tryV(rows, kind), tryH(rows, kind), tryP(lines, kind), tryS(rows, kind), tryK(lines, kind, inch)].filter(Boolean);
  const order = { V: 0, H: 1, P: 2, S: 3, K: 4 };
  cands.sort((a, b) => b.count - a.count || order[a.format] - order[b.format]);
  const best = cands[0];

  const empty = { ok: false, sizes: [], rows: {}, labels: {}, notes: [], skipped: [], format: null, suggestedGroup: null };
  if (!best || !best.count) {
    return { ...empty, skipped: lines.filter((l) => /\d/.test(l)).map((l) => l.trim()).slice(0, 6) };
  }

  const sizes = best.sizes.map((s, i) => s || `サイズ${i + 1}`);
  const rowsOut = {};
  for (const key of Object.keys(PARTS)) {
    if (!best.data[key]) continue;
    rowsOut[key] = sizes.map((_, i) => (best.data[key][i] != null ? best.data[key][i] : null));
  }

  const notes = [];
  if (best.stop) {
    notes.push({
      type: 'info',
      text: best.stop === 'repeat'
        ? '同じサイズ名がもう一度出てきたため、そこから下は別の表とみなして読んでいません。'
        : `「${best.stop}」から下の数値は、この商品のサイズ表ではないため読んでいません。`,
    });
  }
  if (inch) {
    for (const k of Object.keys(rowsOut)) rowsOut[k] = rowsOut[k].map((v) => round1(v == null ? null : v * 2.54));
    notes.push({ type: 'info', text: 'インチの表として読み、cm に直しました。' });
  }
  for (const c of CONVERSIONS) {
    if (!rowsOut[c.key]) continue;
    const med = median(rowsOut[c.key]);
    if (med == null || !c.test(best.flags[c.key] ?? null, med)) continue;
    rowsOut[c.key] = rowsOut[c.key].map((v) => round1(v == null ? null : v * c.factor));
    notes.push({ type: 'conv', key: c.key, factor: c.factor, applied: true, text: c.text });
  }
  for (const [k, vals] of Object.entries(rowsOut)) {
    const v = vals.filter((x) => x != null);
    if (v.some((x, i) => i > 0 && x < v[i - 1] - 0.05)) {
      notes.push({ type: 'warn', key: k, text: `${PARTS[k].name}の数値が、サイズが上がるのに小さくなっているところがあります。読み間違いがないか確かめてください。` });
    }
  }

  const has = (k) => rowsOut[k] != null;
  const g = groupOf(kind);
  let suggestedGroup = null;
  if ((has('inseam') || has('rise') || has('thigh') || has('hem')) && g !== 'pants') suggestedGroup = 'pants';
  else if (g === 'tops' && has('waist') && has('hip') && !has('width') && !has('shoulder')) suggestedGroup = has('length') ? 'skirt' : 'pants';
  else if ((g === 'pants' || g === 'skirt') && (has('width') || has('shoulder') || has('sleeve') || has('yuki'))) suggestedGroup = 'tops';

  const skipped = lines
    .map((l, li) => ({ l: l.trim(), li }))
    .filter(({ l, li }) => /\d/.test(l) && !best.used.has(li))
    .map(({ l }) => l.replace(/_/g, ' '))
    .slice(0, 6);

  return {
    ok: true,
    sizes,
    rows: rowsOut,
    labels: best.labels,
    notes,
    skipped,
    format: best.format,
    suggestedGroup,
    count: best.count,
  };
}

// 確認画面での「一周だった／平置きだった」の切り替え
export function toggleConversion(chart, key) {
  const note = chart.notes.find((n) => n.type === 'conv' && n.key === key);
  if (!note || !chart.rows[key]) return chart;
  const f = note.applied ? 1 / note.factor : note.factor;
  return {
    ...chart,
    rows: { ...chart.rows, [key]: chart.rows[key].map((v) => round1(v == null ? null : v * f)) },
    notes: chart.notes.map((n) => (n === note ? { ...n, applied: !n.applied } : n)),
  };
}

// 手入力用の空の表
export function emptyChart(kind, sizes = ['S', 'M', 'L']) {
  const rows = {};
  for (const k of partsOf(kind)) rows[k] = sizes.map(() => null);
  return { ok: true, sizes: [...sizes], rows, labels: {}, notes: [], skipped: [], format: 'manual', suggestedGroup: null };
}

// 何サイズ × 何部位か
export function chartShape(chart) {
  const parts = Object.keys(chart.rows || {}).filter((k) => chart.rows[k].some((v) => v != null));
  return { sizes: chart.sizes?.length || 0, parts: parts.length };
}

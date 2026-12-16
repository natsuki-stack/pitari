// 2Dの着用イメージ（設計書 10-1）
// からだのサイズから人形を描き、服の実寸から服の形を作る。単位はcm、床が y=0。
import { groupOf, PARTS, TUCKABLE } from './parts.js';

const isNum = (v) => typeof v === 'number' && Number.isFinite(v);
const val = (v, d) => (isNum(v) ? v : d);

// ---- からだのモデル -------------------------------------------------------------
// 体重から体の太さを推定するときの基準（日本の成人の平均に近い BMI）
const BMI_REF = { women: 20.6, men: 22.4, none: 21.5 };

export function bodyModel(profile = {}) {
  const gender = profile.gender || 'none';
  const pick = (w, m, n) => (gender === 'women' ? w : gender === 'men' ? m : n);
  const H = val(profile.height, pick(158, 172, 165));
  // 採寸していない部位は、身長（と体重があれば BMI）から推定する。
  // 周囲の長さは体重/身長のおよそ平方根に比例し、ウエストはほかより体重の影響が大きい
  const bmi = isNum(profile.weight) ? profile.weight / (H / 100) ** 2 : null;
  const g = bmi ? Math.max(0.7, Math.min(1.6, bmi / BMI_REF[gender])) : 1;
  const bust = val(profile.bust, H * 0.53 * g ** 0.5);
  const waist = val(profile.waist, H * pick(0.41, 0.45, 0.43) * g ** 0.85);
  const hip = val(profile.hip, H * pick(0.57, 0.54, 0.555) * g ** 0.5);
  const shoulder = val(profile.shoulder, H * pick(0.245, 0.26, 0.252) * g ** 0.12);
  const inseam = val(profile.inseam, H * 0.45);
  const estimated = ['shoulder', 'bust', 'waist', 'hip', 'inseam'].filter((k) => !isNum(profile[k]));
  const y = {
    top: H, chin: H * 0.872, neck: H * 0.855, shoulder: H * 0.818, bust: H * 0.725, waist: H * 0.61,
    hip: H * 0.51, crotch: Math.min(inseam + 1.5, H * 0.49), knee: H * 0.285, ankle: H * 0.045,
  };
  const half = {
    neck: H * 0.034, shoulder: (shoulder / 2) * 0.94, bust: bust / 5.8, waist: waist / 5.8, hip: hip / 5.8,
  };
  const legC = half.hip * 0.5;
  const arm = {
    top: [half.shoulder - 2.5, y.shoulder - 2],
    elbow: [half.shoulder + 0.5, H * 0.62],
    wrist: [half.shoulder + 2.5, H * 0.475],
    upper: H * 0.026, fore: H * 0.021, wristW: H * 0.014,
  };
  const basis = isNum(profile.height) ? (bmi ? 'height-weight' : 'height') : 'standard';
  return { H, gender, bust, waist, hip, shoulder, inseam, y, half, legC, arm, estimated, basis, given: { height: isNum(profile.height), weight: !!bmi } };
}

// 体の横幅をその高さで補う（ズボンのウエストの位置など）
function bodyHalfAt(B, yy) {
  const pts = [[B.y.bust, B.half.bust], [B.y.waist, B.half.waist], [B.y.hip, B.half.hip], [B.y.crotch, B.half.hip * 0.96]];
  if (yy >= pts[0][0]) return pts[0][1];
  for (let i = 0; i < pts.length - 1; i++) {
    const [y0, h0] = pts[i];
    const [y1, h1] = pts[i + 1];
    if (yy <= y0 && yy >= y1) return h0 + ((y0 - yy) / (y0 - y1)) * (h1 - h0);
  }
  return pts[pts.length - 1][1];
}

// ---- 形の作り方 ---------------------------------------------------------------
// 角を丸めた線：各点の r（cm）で角の丸さを決める
function roundPath(pts, T, rDefault = 2, closed = true) {
  const P = pts.map((p) => ({ x: p[0], y: p[1], r: p[2] ?? rDefault }));
  const n = P.length;
  let d = '';
  for (let i = 0; i < n; i++) {
    const p = P[i];
    const prev = P[(i - 1 + n) % n];
    const next = P[(i + 1) % n];
    const isEnd = !closed && (i === 0 || i === n - 1);
    if (isEnd || p.r <= 0) {
      const [X, Y] = T(p.x, p.y);
      d += (i === 0 ? 'M' : 'L') + `${X.toFixed(1)} ${Y.toFixed(1)} `;
      continue;
    }
    const l1 = Math.hypot(p.x - prev.x, p.y - prev.y) || 1;
    const l2 = Math.hypot(next.x - p.x, next.y - p.y) || 1;
    const r = Math.min(p.r, l1 / 2, l2 / 2);
    const a = [p.x + ((prev.x - p.x) / l1) * r, p.y + ((prev.y - p.y) / l1) * r];
    const b = [p.x + ((next.x - p.x) / l2) * r, p.y + ((next.y - p.y) / l2) * r];
    const [AX, AY] = T(a[0], a[1]);
    const [PX, PY] = T(p.x, p.y);
    const [BX, BY] = T(b[0], b[1]);
    d += (i === 0 ? 'M' : 'L') + `${AX.toFixed(1)} ${AY.toFixed(1)} Q${PX.toFixed(1)} ${PY.toFixed(1)} ${BX.toFixed(1)} ${BY.toFixed(1)} `;
  }
  return closed ? `${d}Z` : d;
}

const mirror = (left) => [...left, ...left.slice().reverse().map(([x, y, r]) => [-x, y, r])];

function bodyOutline(B) {
  const { H, y, half, arm, legC } = B;
  const elbowCx = arm.elbow[0];
  const wristCx = arm.wrist[0];
  const left = [
    [-half.neck, y.chin, 1.5],
    [-half.neck * 1.08, y.neck, 2],
    [-half.shoulder * 0.72, H * 0.836, 3],
    [-half.shoulder, y.shoulder, 3],
    [-(half.shoulder + H * 0.012), H * 0.79, 3],
    [-(elbowCx + arm.upper), H * 0.62, 6],
    [-(wristCx + arm.wristW), H * 0.475, 3],
    [-(wristCx + H * 0.017), H * 0.425, 2],
    [-wristCx, H * 0.395, 1.5],
    [-(wristCx - H * 0.017), H * 0.425, 2],
    [-(wristCx - arm.wristW), H * 0.475, 3],
    [-(elbowCx - arm.fore * 1.05), H * 0.62, 6],
    [-(half.bust + H * 0.004), H * 0.745, 1],
    [-half.bust, y.bust, 6],
    [-half.waist, y.waist, 10],
    [-half.hip, y.hip, 10],
    [-half.hip * 0.95, y.crotch - H * 0.02, 10],
    [-(legC + H * 0.031), y.knee, 8],
    [-(legC + H * 0.033), H * 0.2, 8],
    [-(legC + H * 0.017), y.ankle, 2],
    [-(legC + H * 0.025), H * 0.006, 1],
    [-(legC - H * 0.012), 0, 0.5],
    [-(legC - H * 0.017), y.ankle, 2],
    [-(legC - H * 0.026), H * 0.2, 8],
    [-(legC - H * 0.03), y.knee, 8],
    [-H * 0.012, y.crotch - H * 0.03, 4],
    [0, y.crotch, 0],
  ];
  return mirror(left);
}

const NECK_DEPTH = { tshirt: 0.04, knit: 0.038, hoodie: 0.05, shirt: 0.038, jacket: 0.16, coat: 0.15, onepiece: 0.05 };

// opt.tuckY / opt.tuckHalf：裾を下の服に入れるときの、下の服のウエストの高さと半分の幅
function topsGeometry(m, B, kind, opt = {}) {
  const { H } = B;
  const hps = B.y.neck + 0.6;
  const len = val(m.length, H * 0.42);
  const hemY0 = hps - len;
  const tuck = kind !== 'onepiece' && isNum(opt.tuckY) && hemY0 < opt.tuckY - 1 ? opt.tuckY : null;
  const hemY = tuck != null ? tuck - 1.5 : hemY0;
  const chestHalf = Math.max(val(m.width, B.bust / 2 + 6) / 2.9, B.half.bust + 0.8);
  const shHalf = Math.max(val(m.shoulder, B.shoulder + 1) / 2, B.half.neck * 2.2);
  const ease = chestHalf - B.half.bust;
  const drop = Math.max(0, shHalf - B.half.shoulder) * 0.45;
  const shY = B.y.shoulder - drop + 0.6;
  let sleeve = val(m.sleeve, isNum(m.yuki) ? m.yuki - shHalf : H * 0.34);
  sleeve = Math.max(4, sleeve);
  const [ax, ay] = B.arm.top;
  const [wx, wy] = B.arm.wrist;
  const L = Math.hypot(wx - ax, wy - ay);
  const u = [(-(wx - ax)) / L, (wy - ay) / L]; // 左腕の向き（下へ、少し外へ）
  const p0 = [-shHalf, shY];
  const c = [p0[0] + u[0] * sleeve, p0[1] + u[1] * sleeve];
  const nrm = [u[1], -u[0]]; // 外向き（左）
  const short = sleeve < 35;
  const armHalf = short ? B.arm.upper : B.arm.wristW;
  const cuff = short ? Math.max(armHalf + 2 + ease * 0.25, H * 0.045) : Math.max(armHalf + 0.8, H * 0.019 + ease * 0.12);
  const outer = [c[0] + nrm[0] * cuff, c[1] + nrm[1] * cuff];
  const inner = [c[0] - nrm[0] * cuff, c[1] - nrm[1] * cuff];
  const pitY = B.y.bust + 1.4 - ease * 0.35 - (short ? 0 : 0);
  const neckHalf = B.half.neck * (kind === 'jacket' || kind === 'coat' ? 1.5 : 1.3);
  const depth = H * (NECK_DEPTH[kind] ?? 0.04);
  const flare = kind === 'coat' ? 1.06 : 1;
  const left = [
    [-neckHalf, hps, 1.5],
    [p0[0], p0[1], 2.5],
    [outer[0], outer[1], 0.8],
    [inner[0], inner[1], 0.8],
    [-chestHalf, Math.min(pitY, inner[1] + (short ? 6 : 1)), 1.5],
  ];
  if (tuck != null) {
    // 入れた裾：ウエストの上でふんわりたまり、ベルトの内側へ
    const waistHalf = Math.min(val(opt.tuckHalf, chestHalf), chestHalf);
    left.push([-Math.max(chestHalf * 0.96, waistHalf + 1.4), tuck + 3.5, 3], [-(waistHalf - 0.3), hemY, 0.5]);
  } else {
    left.push([-chestHalf * (0.5 + flare * 0.5), hemY + 4, 3], [-chestHalf * flare, hemY, 0.8]);
  }
  const right = left.slice().reverse().map(([x, y, r]) => [-x, y, r]);
  const neckline = [[neckHalf * 0.55, hps - depth * 0.92, 3], [0, hps - depth, 3], [-neckHalf * 0.55, hps - depth * 0.92, 3]];
  return { outline: [...left, ...right, ...neckline], hps, hemY, chestHalf, shHalf, shY, cuff: c, depth, neckHalf, sleeveShort: short, pitY, tucked: tuck != null };
}

function topsDetails(geo, kind, T) {
  const { hps, hemY, depth, neckHalf, chestHalf } = geo;
  const line = (pts) => roundPath(pts, T, 0, false);
  const out = [];
  if (kind === 'shirt') {
    out.push(line([[-neckHalf, hps], [-neckHalf * 0.2, hps - depth * 1.25], [0, hps - depth]]));
    out.push(line([[neckHalf, hps], [neckHalf * 0.2, hps - depth * 1.25], [0, hps - depth]]));
    out.push(line([[0, hps - depth], [0, hemY]]));
  }
  if (kind === 'jacket' || kind === 'coat') {
    out.push(line([[-neckHalf, hps], [-chestHalf * 0.45, hps - depth * 0.55], [0, hps - depth]]));
    out.push(line([[neckHalf, hps], [chestHalf * 0.45, hps - depth * 0.55], [0, hps - depth]]));
    out.push(line([[0, hps - depth], [0, hemY]]));
  }
  if ((kind === 'knit' || kind === 'hoodie') && !geo.tucked) {
    const rib = 5.5;
    out.push(line([[-chestHalf, hemY + rib], [chestHalf, hemY + rib]]));
  }
  if (kind === 'hoodie') {
    out.push(roundPath([[-chestHalf * 0.55, hemY + 22, 3], [chestHalf * 0.55, hemY + 22, 3], [chestHalf * 0.68, hemY + 7, 2], [-chestHalf * 0.68, hemY + 7, 2]], T, 2));
    out.push(line([[-neckHalf * 0.45, hps - depth], [-neckHalf * 0.45, hps - depth - 14]]));
    out.push(line([[neckHalf * 0.45, hps - depth], [neckHalf * 0.45, hps - depth - 14]]));
  }
  return out;
}

function hoodBehind(geo, T) {
  const { hps, neckHalf } = geo;
  return roundPath([[-neckHalf * 1.9, hps - 1, 4], [-neckHalf * 1.7, hps + 14, 8], [0, hps + 21, 8], [neckHalf * 1.7, hps + 14, 8], [neckHalf * 1.9, hps - 1, 4]], T, 4, false);
}

function pantsGeometry(m, B) {
  const { H } = B;
  const rise = val(m.rise, 27);
  const waistY = B.y.crotch + rise;
  const wHalf = Math.max(val(m.waist, B.waist + 2) / 5.8, bodyHalfAt(B, waistY) + 0.2);
  const hipHalf = Math.max(val(m.hip, B.hip + 8) / 5.8, B.half.hip + 0.6, wHalf);
  const thighW = Math.max(val(m.thigh, (B.hip + 8) * 0.31) / 3.6, H * 0.045);
  const hemW = Math.max(val(m.hem, 18) / 3.3, H * 0.022);
  let hemY = B.y.crotch - val(m.inseam, B.inseam);
  const pooled = hemY < 0.6;
  if (pooled) hemY = 0.6;
  const c0 = thighW;
  const c1 = Math.max(B.legC, hemW + 0.6);
  const kneeY = Math.max(B.y.knee, hemY + 4);
  const t = (B.y.crotch - kneeY) / Math.max(1, B.y.crotch - hemY);
  const kc = c0 + (c1 - c0) * t;
  const kw = thighW + (hemW - thighW) * t;
  const left = [
    [-wHalf, waistY, 1],
    [-hipHalf, B.y.hip, 8],
    [-(c0 + thighW), B.y.crotch - 3, 10],
    [-(kc + kw), kneeY, 8],
    [-(c1 + hemW), hemY, 0.8],
    [-(c1 - hemW), hemY, 0.8],
    [-(kc - kw), kneeY, 8],
    [-0.4, B.y.crotch, 0],
  ];
  return { outline: mirror(left), waistY, hemY, pooled, wHalf, hipHalf, c1, hemW, thighW, c0 };
}

function skirtGeometry(m, B, line, kind) {
  const waistY = B.y.waist - 1;
  const wHalf = Math.max(val(m.waist, B.waist + 2) / 5.8, B.half.waist + 0.2);
  const hipHalf = Math.max(val(m.hip, B.hip + 6) / 5.8, B.half.hip + 0.5);
  const total = val(m.total, B.H * 0.4);
  const hemY = Math.max(0.5, waistY - total);
  const flare = line === 'A' ? 1.5 : line === 'I' ? 1.02 : line === 'Y' ? 0.94 : 1.18;
  const hemHalf = hemY < B.y.hip ? hipHalf * flare : wHalf + (hipHalf - wHalf) * ((waistY - hemY) / (waistY - B.y.hip));
  const left = hemY < B.y.hip
    ? [[-wHalf, waistY, 1], [-hipHalf, B.y.hip, 8], [-hemHalf, hemY, 1]]
    : [[-wHalf, waistY, 1], [-hemHalf, hemY, 1]];
  return { outline: mirror(left), waistY, hemY, wHalf, hemHalf };
}

function onepieceGeometry(m, B) {
  const top = topsGeometry(m, B, 'onepiece');
  const waistY = B.y.waist;
  const waistHalf = isNum(m.waist) ? Math.max(m.waist / 5.8, B.half.waist + 0.4) : top.chestHalf * 0.9;
  const hemY = Math.max(0.5, top.hemY);
  const hemHalf = Math.max(B.half.hip + 3, top.chestHalf) * 1.25;
  const left = top.outline.slice(0, 5);
  const lower = [[-waistHalf, waistY, 6], [-Math.max(B.half.hip + 1.5, waistHalf), B.y.hip, 10], [-hemHalf, hemY, 1]];
  const sideLeft = [...left, ...lower];
  const right = sideLeft.slice().reverse().map(([x, y, r]) => [-x, y, r]);
  const neckline = top.outline.slice(-3);
  return { ...top, outline: [...sideLeft, ...right, ...neckline], hemY, waistY, waistHalf };
}

export function garmentGeometry(kind, m, B, line, opt = {}) {
  const g = groupOf(kind);
  if (g === 'pants') return { group: g, ...pantsGeometry(m, B) };
  if (g === 'skirt') return { group: g, ...skirtGeometry(m, B, line, kind) };
  if (g === 'onepiece') return { group: g, ...onepieceGeometry(m, B) };
  return { group: g, ...topsGeometry(m, B, kind, opt) };
}

// 「おまかせ」で合わせる服：ラインに合う形（ラインの指定がなければ I ライン）
export function autoPartner(kind, line, B) {
  return complementFor(kind, line || 'I', B);
}

// ラインに合わせて組み合わせる服（点線で見せる）
export function complementFor(kind, line, B) {
  if (!line) return null;
  const g = groupOf(kind);
  if (g === 'onepiece') return null;
  if (g === 'tops') {
    if (line === 'A' && B.gender === 'women') return { kind: 'skirt', m: { waist: B.waist + 2, hip: B.hip + 8, total: B.H * 0.46 }, line: 'A' };
    const thigh = { I: 0.3, A: 0.36, Y: 0.27 }[line];
    const hem = { I: 19, A: 29, Y: 14 }[line];
    return { kind: 'pants', m: { waist: B.waist + 2, hip: B.hip + 8, rise: 27, inseam: B.inseam - (line === 'Y' ? 4 : 0), thigh: (B.hip + 8) * thigh, hem }, line };
  }
  const tops = {
    I: { length: B.H * 0.43, width: B.bust / 2 + 5, shoulder: B.shoulder + 1, sleeve: B.H * 0.35 },
    A: { length: B.H * 0.33, width: B.bust / 2 + 3, shoulder: B.shoulder, sleeve: B.H * 0.34 },
    Y: { length: B.H * 0.43, width: B.bust / 2 + 14, shoulder: B.shoulder + 10, sleeve: B.H * 0.3 },
  }[line];
  return { kind: 'tshirt', m: tops, line };
}

// ---- 描画 -----------------------------------------------------------------------
const attr = (v) => String(v ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

// partner：一緒に着せる服 { kind, measures, line }。tuck：トップスの裾を下の服に入れる
export function renderFit2D({ profile, kind, measures, target, line, diffs = [], label = '', partner = null, tuck = false }) {
  const B = bodyModel(profile);
  const W = 360;
  const Hh = 600;
  const margin = 26;
  const k = (Hh - margin * 2) / B.H;
  const cx = W / 2;
  const T = (x, y) => [cx + x * k, margin + (B.H - y) * k];
  const g = groupOf(kind);

  // 上下の組み合わせ：トップス × パンツ・スカート
  const pg = partner ? groupOf(partner.kind) : null;
  const isBottom = (x) => x === 'pants' || x === 'skirt';
  const layered = !!partner && ((g === 'tops' && isBottom(pg)) || (isBottom(g) && pg === 'tops'));
  const topIsMain = g === 'tops';
  let cand;
  let part = null;
  let topOpt = {};
  if (layered) {
    const bot = topIsMain ? garmentGeometry(partner.kind, partner.measures, B, partner.line) : garmentGeometry(kind, measures, B, line);
    const topKind = topIsMain ? kind : partner.kind;
    if (tuck && TUCKABLE.has(topKind)) topOpt = { tuckY: bot.waistY, tuckHalf: bot.wHalf };
    const top = topIsMain ? garmentGeometry(kind, measures, B, line, topOpt) : garmentGeometry(partner.kind, partner.measures, B, partner.line, topOpt);
    cand = topIsMain ? top : bot;
    part = topIsMain ? bot : top;
  } else {
    cand = garmentGeometry(kind, measures, B, line);
  }
  const tucked = layered && !!(topIsMain ? cand : part).tucked;
  const tgt = target ? garmentGeometry(kind, { ...measures, ...target }, B, line, topIsMain ? topOpt : {}) : null;
  const comp = layered || partner ? null : complementFor(kind, line, B);
  const compGeo = comp ? garmentGeometry(comp.kind, comp.m, B, comp.line) : null;

  const [, headY] = T(0, B.H * 0.935);
  const headR = [B.H * 0.052 * k, B.H * 0.066 * k];
  const parts = [];

  // 服を1着描く（形と、えり・ベルトなどの線）
  function drawGarment(geo, gk, cls) {
    const gg = groupOf(gk);
    parts.push(`<path class="${cls}" d="${roundPath(geo.outline, T)}"/>`);
    if (gg === 'tops' || gg === 'onepiece') topsDetails(geo, gk, T).forEach((d) => parts.push(`<path class="f2-det" d="${d}"/>`));
    if (gg === 'pants') {
      parts.push(`<path class="f2-det" d="${roundPath([[-geo.wHalf, geo.waistY - 4], [geo.wHalf, geo.waistY - 4]], T, 0, false)}"/>`);
      parts.push(`<path class="f2-det" d="${roundPath([[0, geo.waistY - 4], [0, geo.waistY - 4 - (geo.waistY - B.y.crotch) * 0.6]], T, 0, false)}"/>`);
      if (geo.pooled) {
        for (const s of [-1, 1]) {
          const x0 = s * (geo.c1 - geo.hemW);
          const x1 = s * (geo.c1 + geo.hemW);
          parts.push(`<path class="f2-det" d="${roundPath([[x0, 4], [(x0 + x1) / 2, 6], [x1, 4]], T, 2, false)}"/>`);
        }
      }
    }
    if (gg === 'skirt') parts.push(`<path class="f2-det" d="${roundPath([[-geo.wHalf, geo.waistY - 3.5], [geo.wHalf, geo.waistY - 3.5]], T, 0, false)}"/>`);
  }

  if (line) parts.push(`<text class="f2-letter" x="${cx}" y="${Hh * 0.8}" text-anchor="middle" font-size="${Hh * 0.92}">${line}</text>`);
  if (kind === 'hoodie') parts.push(`<path class="f2-cand" d="${hoodBehind(cand, T)}"/>`);
  if (layered && partner.kind === 'hoodie') parts.push(`<path class="f2-part" d="${hoodBehind(part, T)}"/>`);
  parts.push(`<ellipse class="f2-body" cx="${cx}" cy="${headY.toFixed(1)}" rx="${headR[0].toFixed(1)}" ry="${headR[1].toFixed(1)}"/>`);
  parts.push(`<path class="f2-body" d="${roundPath(bodyOutline(B), T)}"/>`);
  if (compGeo) parts.push(`<path class="f2-ghost" d="${roundPath(compGeo.outline, T)}"/>`);
  if (layered) {
    // 裾を出すときは下の服 → トップスの順、入れるときはトップス → 下の服の順に重ねる
    const topItem = topIsMain ? [cand, kind, 'f2-cand'] : [part, partner.kind, 'f2-part'];
    const botItem = topIsMain ? [part, partner.kind, 'f2-part'] : [cand, kind, 'f2-cand'];
    for (const it of tucked ? [topItem, botItem] : [botItem, topItem]) drawGarment(...it);
  } else {
    drawGarment(cand, kind, 'f2-cand');
  }
  if (tgt) parts.push(`<path class="f2-target" d="${roundPath(tgt.outline, T)}"/>`);

  // 寸法の注記（差が 1.5cm 以上の部位を最大3つ）
  const notable = diffs.filter((x) => Math.abs(x.d) >= 1.5).sort((a, b) => Math.abs(b.d) / PARTS[b.key].tol - Math.abs(a.d) / PARTS[a.key].tol).slice(0, 3);
  const calls = [];
  for (const x of notable) {
    const txt = `${x.d > 0 ? '+' : '−'}${(Math.round(Math.abs(x.d) * 10) / 10).toString()}`;
    const lenKey = { length: 'hemY', total: 'hemY', inseam: 'hemY' }[x.key];
    // 裾を入れたトップスの丈は、裾が隠れて見えないので注記しない
    if (x.key === 'length' && tucked && topIsMain) continue;
    if (lenKey && tgt) {
      const yA = cand[lenKey];
      const yB = tgt[lenKey];
      const xe = (g === 'pants' ? cand.c1 + cand.hemW : g === 'skirt' ? cand.hemHalf : cand.chestHalf) + 3;
      const [X1, Y1] = T(xe, yA);
      const [, Y2] = T(xe, yB);
      calls.push({ side: 'r', y: (Y1 + Y2) / 2, en: PARTS[x.key].en, txt, d: `M${X1 - 8} ${Y1.toFixed(1)} H${X1 + 10} M${X1 - 8} ${Y2.toFixed(1)} H${X1 + 10} M${X1 + 4} ${Y1.toFixed(1)} V${Y2.toFixed(1)}` });
      continue;
    }
    let anchor;
    let side = 'l';
    if (x.key === 'width') anchor = [-cand.chestHalf, B.y.bust - 2];
    else if (x.key === 'shoulder') { anchor = [cand.shHalf, cand.shY]; side = 'r'; }
    else if (x.key === 'yuki' || x.key === 'sleeve') anchor = [cand.cuff[0], cand.cuff[1]];
    else if (x.key === 'waist') anchor = [-(cand.wHalf || cand.waistHalf || B.half.waist), cand.waistY || B.y.waist];
    else if (x.key === 'hip') anchor = [-(cand.hipHalf || B.half.hip + 2), B.y.hip];
    else if (x.key === 'thigh') anchor = [-(cand.c0 + cand.thighW), B.y.crotch - 4];
    else if (x.key === 'hem') anchor = [-(cand.c1 + cand.hemW), cand.hemY + 1];
    else if (x.key === 'rise') { anchor = [cand.wHalf, (cand.waistY + B.y.crotch) / 2]; side = 'r'; }
    if (!anchor) continue;
    const [AX, AY] = T(anchor[0], anchor[1]);
    const ex = side === 'l' ? 30 : W - 30;
    calls.push({ side, y: AY, en: PARTS[x.key].en, txt, d: `M${AX.toFixed(1)} ${AY.toFixed(1)} L${ex} ${AY.toFixed(1)}`, dot: [AX, AY] });
  }
  for (const c of calls) {
    parts.push(`<path class="f2-call" d="${c.d}"/>`);
    if (c.dot) parts.push(`<circle class="f2-dot" cx="${c.dot[0].toFixed(1)}" cy="${c.dot[1].toFixed(1)}" r="2.5"/>`);
    const tx = c.side === 'l' ? 30 : W - 30;
    const anchor = c.side === 'l' ? 'start' : 'end';
    parts.push(`<text class="f2-cl" x="${tx}" y="${(c.y - 6).toFixed(1)}" text-anchor="${anchor}">${c.en}</text>`);
    parts.push(`<text class="f2-cv" x="${tx}" y="${(c.y + 17).toFixed(1)}" text-anchor="${anchor}">${c.txt}cm</text>`);
  }

  return `<svg viewBox="0 0 ${W} ${Hh}" role="img" aria-label="${attr(label)}"${layered ? ' class="layered"' : ''} xmlns="http://www.w3.org/2000/svg">${parts.join('')}</svg>`;
}

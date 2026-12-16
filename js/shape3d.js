// 3Dの体と服の形を計算する（設計書 10-2）。Three.js を使わない計算だけを置き、テストできるようにしている。
// 座標：x は体の左右、y は高さ（はだしの足の裏が 0）、z は前（＋）と後ろ（−）。単位は cm。
//
// 体：高さごとの断面（超楕円＋胸・お尻のふくらみ）をなめらかにつないだ胴体と、腕・脚・頭・足。
//     胸囲・ウエスト・ヒップの高さでは、断面の一周の長さが採寸値（またはその推定値）と一致する。
// 服：高さごとに「体の断面」「上から垂れた布の断面（重力）」「服の一周の長さ（実寸）」から断面を決める。
//     服が体より小さい → 体に沿う。少し大きい → 垂れた形との間。もっと大きい → 余った布がひだになる。
import { garmentGeometry } from './figure2d.js';
import { KINDS, groupOf, TUCKABLE } from './parts.js';

const isNum = (v) => typeof v === 'number' && Number.isFinite(v);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (t) => {
  const u = clamp(t, 0, 1);
  return u * u * (3 - 2 * u);
};
const gauss = (t) => Math.exp(-t * t);

// 一周の分割（角度 0 が体の右手側 +x、90° が前 +z）
export const NT = 72;
export const PHI = Array.from({ length: NT }, (_, j) => (j / NT) * Math.PI * 2);
const COS = PHI.map(Math.cos);
const SIN = PHI.map(Math.sin);

// 断面（中心からの距離の並び）の一周の長さ
export function perimeter(r) {
  let p = 0;
  for (let j = 0; j < NT; j++) {
    const k = (j + 1) % NT;
    p += Math.hypot(r[k] * COS[k] - r[j] * COS[j], r[k] * SIN[k] - r[j] * SIN[j]);
  }
  return p;
}

const mean = (r) => r.reduce((a, b) => a + b, 0) / r.length;
const ring = (v = 0) => new Float64Array(NT).fill(v);

// なめらかで行き過ぎない補間（PCHIP）
function pchip(xs, ys) {
  const n = xs.length;
  const h = [];
  const d = [];
  for (let i = 0; i < n - 1; i++) {
    h[i] = xs[i + 1] - xs[i];
    d[i] = (ys[i + 1] - ys[i]) / h[i];
  }
  const m = new Array(n);
  m[0] = d[0];
  m[n - 1] = d[n - 2];
  for (let i = 1; i < n - 1; i++) {
    if (d[i - 1] * d[i] <= 0) m[i] = 0;
    else {
      const w1 = 2 * h[i] + h[i - 1];
      const w2 = h[i] + 2 * h[i - 1];
      m[i] = (w1 + w2) / (w1 / d[i - 1] + w2 / d[i]);
    }
  }
  return (x) => {
    if (x <= xs[0]) return ys[0];
    if (x >= xs[n - 1]) return ys[n - 1];
    let i = 0;
    while (x > xs[i + 1]) i++;
    const t = (x - xs[i]) / h[i];
    const t2 = t * t;
    const t3 = t2 * t;
    return (2 * t3 - 3 * t2 + 1) * ys[i] + (t3 - 2 * t2 + t) * h[i] * m[i] + (-2 * t3 + 3 * t2) * ys[i + 1] + (t3 - t2) * h[i] * m[i + 1];
  };
}

// x が増えていく順にそろえてから補間する（体型によって高さの順が入れ替わらないように）
function curve(pairs) {
  const ps = pairs.slice().sort((a, b) => a[0] - b[0]);
  const xs = [];
  const ys = [];
  for (const [x, y] of ps) {
    if (xs.length && x - xs[xs.length - 1] < 0.3) continue;
    xs.push(x);
    ys.push(y);
  }
  return pchip(xs, ys);
}

// ---- 体 -------------------------------------------------------------------------

function sectionInto(out, p, K) {
  const bF = p.k * p.ax * 2 * p.f;
  const bB = p.k * p.ax * 2 * (1 - p.f);
  for (let j = 0; j < NT; j++) {
    const c = COS[j];
    const s = SIN[j];
    const b = s >= 0 ? bF : bB;
    let r = ((Math.abs(c) / p.ax) ** p.n + (Math.abs(s) / b) ** p.n) ** (-1 / p.n);
    const x = r * c;
    if (p.bu > 0 && s > 0) r += p.bu * K.bustA * (gauss((x - K.BX) / K.BW) + gauss((x + K.BX) / K.BW)) * s ** 1.5;
    if (p.gl > 0 && s < 0) r += p.gl * K.gluteA * (gauss((x - K.GX) / K.GW) + gauss((x + K.GX) / K.GW)) * (-s) ** 1.5;
    out[j] = r;
  }
  return out;
}

// 一周の長さが C になる横幅を探す
function solveAx(p, C, K) {
  const tmp = ring();
  let lo = 2;
  let hi = 80;
  for (let i = 0; i < 40; i++) {
    const mid = (lo + hi) / 2;
    if (perimeter(sectionInto(tmp, { ...p, ax: mid }, K)) < C) lo = mid;
    else hi = mid;
  }
  return (lo + hi) / 2;
}

export function body3D(B) {
  const { H, y, gender } = B;
  const g3 = (w, m, n) => (gender === 'women' ? w : gender === 'men' ? m : n);
  const neckR = (H * g3(0.198, 0.218, 0.208)) / (2 * Math.PI);
  const sA = B.shoulder * 0.445;
  const thighR = (B.hip * g3(0.6, 0.575, 0.59)) / (2 * Math.PI);
  const legC = thighR * g3(0.96, 1.06, 1.01);
  const armpit = y.shoulder - H * 0.068;
  const neckBase = y.shoulder + H * 0.026;
  const K = {
    bustA: gender === 'women' ? clamp(3.4 * (B.bust / 84) ** 1.5, 2, 6.5) : gender === 'men' ? 0.9 : 1.8,
    BX: H * g3(0.054, 0.058, 0.056),
    BW: H * 0.034,
    gluteA: g3(2.4, 1.6, 2),
    GX: H * 0.046,
    GW: H * 0.042,
  };
  const yLow = y.crotch - 0.8;
  const yHipLow = Math.min(y.crotch + H * 0.028, (y.crotch + y.hip) / 2);
  const keys = [
    // 股：太ももの間で前後に薄くなって終わる（平らな底にしない）
    { y: yLow, ax: legC + thighR * 0.45, k: 0.42, f: 0.47, n: 2.2, cz: -0.6, bu: 0, gl: 0.1 },
    { y: yHipLow, C: B.hip * 0.95, k: g3(0.8, 0.82, 0.81), f: 0.45, n: 2.3, cz: -0.5, bu: 0, gl: 0.6 },
    { y: y.hip, C: B.hip, k: g3(0.76, 0.8, 0.78), f: 0.44, n: 2.3, cz: -0.6, bu: 0, gl: 1 },
    { y: (y.hip + y.waist) / 2, C: (B.waist + B.hip) / 2 + 1, k: g3(0.74, 0.79, 0.77), f: 0.47, n: 2.2, cz: -0.3, bu: 0, gl: 0.25 },
    { y: y.waist, C: B.waist, k: g3(0.76, 0.82, 0.79), f: 0.5, n: 2.15, cz: 0, bu: 0, gl: 0 },
    { y: y.bust - H * 0.045, C: B.bust - g3(10, 3, 6), k: g3(0.74, 0.76, 0.75), f: 0.5, n: 2.3, cz: 0.2, bu: 0.2, gl: 0 },
    { y: y.bust, C: B.bust, k: g3(0.7, 0.73, 0.72), f: 0.5, n: 2.4, cz: 0.3, bu: 1, gl: 0 },
    { y: armpit, C: B.bust - g3(4, -1, 1.5), k: g3(0.62, 0.64, 0.63), f: 0.48, n: 2.6, cz: 0.1, bu: 0.12, gl: 0 },
    { y: y.shoulder - H * 0.02, ax: sA - 1.2, k: 0.5, f: 0.5, n: 2.7, cz: -0.8, bu: 0, gl: 0 },
    { y: y.shoulder + H * 0.008, ax: (sA - 1.2) * 0.6 + neckR * 0.45, k: 0.62, f: 0.5, n: 2.8, cz: -1, bu: 0, gl: 0 },
    { y: neckBase, ax: neckR * 1.3, k: 0.94, f: 0.52, n: 2.2, cz: -0.5, bu: 0, gl: 0 },
    { y: y.chin - H * 0.01, ax: neckR, k: 1, f: 0.5, n: 2, cz: 0.4, bu: 0, gl: 0 },
    { y: y.chin + H * 0.014, ax: neckR * 0.9, k: 1, f: 0.5, n: 2, cz: 0.8, bu: 0, gl: 0 },
  ];
  for (const kk of keys) if (kk.C) kk.ax = solveAx(kk, kk.C, K);
  const P = {};
  for (const name of ['ax', 'k', 'f', 'n', 'cz', 'bu', 'gl']) P[name] = curve(keys.map((kk) => [kk.y, kk[name]]));
  const torsoBottom = yLow;
  const torsoTop = keys[keys.length - 1].y;
  const params = (yy) => ({ ax: P.ax(yy), k: P.k(yy), f: P.f(yy), n: P.n(yy), cz: P.cz(yy), bu: P.bu(yy), gl: P.gl(yy) });
  const torso = (yy) => {
    const p = params(yy);
    return { cz: p.cz, r: sectionInto(ring(), p, K) };
  };

  // 脚：高さごとの中心と太さ（ほぼ真下に向かうので水平な輪で作る）
  const legTop = y.crotch + H * 0.05;
  const ankleY = H * 0.048;
  const kneeY = y.knee;
  const kneeTop = kneeY + H * 0.045;
  const midThigh = lerp(kneeTop, y.crotch, 0.55);
  const legX = curve([[ankleY, legC * 0.8], [kneeY, legC * 0.86], [y.crotch, legC * 0.98], [legTop, legC]]);
  const legZ = curve([[ankleY, -0.8], [kneeY - H * 0.06, -1.2], [kneeY, 0.6], [y.crotch, -0.2], [legTop, -0.6]]);
  const legR = curve([
    [ankleY, thighR * 0.37], [kneeY - H * 0.14, thighR * 0.5], [kneeY - H * 0.055, thighR * 0.68], [kneeY, thighR * 0.63],
    [kneeTop, thighR * 0.66], [midThigh, thighR * 0.86], [y.crotch, thighR * 0.99], [legTop, thighR],
  ]);
  // 脚の付け根：股から上へ行くほど、胴体（お尻）の外へはみ出さないよう内側へ寄せて少し細くする
  // （脚の筒の上の端が腰の横に段になって見えないように。股のあたりは脚が体の外形のまま）
  const sideAt = (yy) => sectionInto(ring(), params(yy), K)[0];
  const topFix = [];
  for (let yy = y.crotch; yy <= legTop + 0.01; yy += 0.5) {
    const over = legX(yy) + legR(yy) - (sideAt(yy) - 0.8);
    topFix.push([yy, Math.max(0, over) * smooth((yy - y.crotch) / Math.max(1, legTop - y.crotch))]);
  }
  const fixAt = (q) => {
    if (q <= y.crotch || !topFix.length) return 0;
    const i = Math.min(topFix.length - 1, Math.floor((q - y.crotch) / 0.5));
    const [y0, f0] = topFix[i];
    const [y1, f1] = topFix[Math.min(topFix.length - 1, i + 1)];
    return y1 === y0 ? f0 : f0 + ((f1 - f0) * (q - y0)) / (y1 - y0);
  };
  const leg = (yy) => {
    const q = clamp(yy, ankleY, legTop);
    const f = fixAt(q);
    return { x: legX(q) - f * 0.55, z: legZ(q), r: legR(q) - f * 0.45 };
  };

  // 腕：肩の関節 → ひじ → 手首 → 手先。少し体から離した自然な立ち姿
  const alpha = ((gender === 'women' ? 12 : 10.5) * Math.PI) / 180;
  const lu = H * 0.172;
  const lf = H * 0.148;
  const lh = H * 0.105;
  const J = [sA - 1.4, y.shoulder - H * 0.03, -0.6];
  const E = [J[0] + lu * Math.sin(alpha), J[1] - lu * Math.cos(alpha), J[2] - 1];
  const a2 = alpha * 0.6;
  const W = [E[0] + lf * Math.sin(a2), E[1] - lf * Math.cos(a2), E[2] + 3.2];
  const HD = [W[0] + lh * Math.sin(a2 * 0.5), W[1] - lh * Math.cos(a2 * 0.5), W[2] + 0.8];
  const af = g3(0.88, 1, 0.94);
  const armRad = curve([
    [0, H * 0.029 * af], [lu * 0.12, H * 0.0262 * af], [lu * 0.5, H * 0.0238 * af], [lu * 0.92, H * 0.0196 * af],
    [lu, H * 0.019 * af], [lu + lf * 0.25, H * 0.0205 * af], [lu + lf * 0.75, H * 0.0165 * af], [lu + lf, H * 0.0142 * af],
  ]);
  const segs = [[J, E], [E, W], [W, HD]];
  const lens = segs.map(([a, b]) => Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]));
  const dirOf = ([a, b], L) => [(b[0] - a[0]) / L, (b[1] - a[1]) / L, (b[2] - a[2]) / L];
  const dirs = segs.map((sg, i) => dirOf(sg, lens[i]));
  const arm = {
    J, E, W, HD, lu, lf, lh,
    length: lu + lf,
    radius: (s) => armRad(clamp(s, 0, lu + lf)),
    // 腕の線の上の点（s は肩の関節からの距離。負なら肩の上へ延ばす）
    point(s) {
      if (s <= 0) return [J[0] + dirs[0][0] * s, J[1] + dirs[0][1] * s, J[2] + dirs[0][2] * s];
      let rest = s;
      for (let i = 0; i < 3; i++) {
        if (rest <= lens[i] || i === 2) {
          const [a] = segs[i];
          return [a[0] + dirs[i][0] * rest, a[1] + dirs[i][1] * rest, a[2] + dirs[i][2] * rest];
        }
        rest -= lens[i];
      }
      return HD.slice();
    },
    dir(s) {
      if (s <= lens[0]) return dirs[0];
      if (s <= lens[0] + lens[1]) return dirs[1];
      return dirs[2];
    },
  };

  // 肩の丸み（三角筋）：腕の付け根の少し下を中心にした楕円。服はこれも包む
  const d0 = dirs[0];
  const deltoid = { c: [J[0] + d0[0] * 0.6, J[1] + d0[1] * 0.6, J[2]], r: arm.radius(0), stretch: 1.12 };

  const footLen = H * 0.152;
  const foot = { x: legC * 0.8 + 0.6, z: -0.8 + footLen * 0.28, len: footLen, halfW: H * 0.03, halfH: H * 0.026 };
  const head = { y: H - H * 0.064, z: 0.2, rx: H * 0.043 * g3(0.97, 1, 0.985), ry: H * 0.064, rz: H * 0.052 };

  return {
    H, gender, y: { ...y, armpit, neckBase }, neckR, sA, thighR, legC, K,
    torso, torsoBottom, torsoTop, leg, legTop, ankleY, arm, deltoid, foot, head, keys,
  };
}

// 高さ yy での体の断面（胴体、股より下は両脚をまとめた形）を、中心 (0, cz) からの距離で返す。
// hull が true のときは、両脚を外から包んだなめらかな形（スカートやコートは脚の間に入らないため）
export function bodyRing(S, yy, hull = false) {
  // 脚の付け根（legTop）までは脚も含める（太ももの上の外側が胴体より張り出すところで、服がめり込まないように）
  const legsHere = yy < S.legTop;
  const torsoHere = yy >= S.torsoBottom;
  let out = null;
  if (torsoHere) out = S.torso(yy);
  if (legsHere) {
    const lg = S.leg(yy);
    const r = ring();
    for (let j = 0; j < NT; j++) {
      let best = -1;
      for (const sx of [-1, 1]) {
        const dx = sx * lg.x;
        const proj = dx * COS[j];
        if (hull) {
          best = Math.max(best, proj + lg.r);
          continue;
        }
        const disc = lg.r * lg.r - (dx * dx - proj * proj);
        if (disc >= 0) best = Math.max(best, proj + Math.sqrt(disc));
      }
      if (best < 0) best = lg.x < lg.r ? Math.sqrt(lg.r * lg.r - lg.x * lg.x) : lg.r * 0.5;
      r[j] = best;
    }
    if (out) {
      for (let j = 0; j < NT; j++) out.r[j] = Math.max(out.r[j], r[j] + (lg.z - out.cz) * SIN[j]);
    } else out = { cz: lg.z, r };
  }
  return out;
}

// ---- 服 -------------------------------------------------------------------------

// 布の厚みとさわらないための最小のすき間
const GAP = 0.55;

// ひだの本数（布がやわらかいほど細かい）
const FOLDS = { jersey: 7, rib: 7, fleece: 6, oxford: 6, crepe: 8, twill: 5, wool: 5 };

/**
 * 1つの断面を決める。
 * rb: 体＋すき間、rh: 上から垂れた布の形（rb 以上）、C: 服の一周の長さ
 * w: ひだの出やすさ（0〜1）、ph: ひだの位相
 */
export function solveRing(rb, rh, C, { folds = 6, w = 1, ph = 0, side = null, cap = 0.09 } = {}) {
  const r = ring();
  const Pb = perimeter(rb);
  if (!(C > Pb)) {
    r.set(rb);
    return { r, state: 'tight' };
  }
  const Ph = perimeter(rh);
  if (C <= Ph) {
    let lo = 0;
    let hi = 1;
    for (let it = 0; it < 20; it++) {
      const t = (lo + hi) / 2;
      for (let j = 0; j < NT; j++) r[j] = rb[j] + (rh[j] - rb[j]) * t;
      if (perimeter(r) < C) lo = t;
      else hi = t;
    }
    const t = (lo + hi) / 2;
    for (let j = 0; j < NT; j++) r[j] = rb[j] + (rh[j] - rb[j]) * t;
    return { r, state: 'hug' };
  }
  const E = C - Ph;
  const R = mean(rh);
  const delta = (E * 0.6) / (2 * Math.PI);
  const A = Math.min(Math.sqrt((2 * R * E * 0.4) / (Math.PI * folds * folds)), R * cap) * clamp(w, 0, 1);
  for (let j = 0; j < NT; j++) {
    const sw = side ? side[j] : 1;
    r[j] = Math.max(rb[j], rh[j] + delta + A * sw * Math.sin(folds * PHI[j] + ph));
  }
  matchPerimeter(r, rb, C);
  return { r, state: 'loose' };
}

// 形を保ったまま、一周の長さがちょうど C になるように体からの離れ方を伸び縮みさせる
function matchPerimeter(r, rb, C) {
  const r0 = Float64Array.from(r);
  const at = (k) => {
    for (let j = 0; j < NT; j++) r[j] = rb[j] + (r0[j] - rb[j]) * k;
    return perimeter(r);
  };
  if (at(0) >= C) return r;
  let lo = 0;
  let hi = 1;
  for (let g = 0; g < 12 && at(hi) < C; g++) {
    lo = hi;
    hi *= 1.6;
  }
  for (let it = 0; it < 26; it++) {
    const mid = (lo + hi) / 2;
    if (at(mid) < C) lo = mid;
    else hi = mid;
  }
  at((lo + hi) / 2);
  return r;
}

// 前は布が胸に乗ってなめらか、横と後ろにひだが出やすい
const SIDE_TOPS = PHI.map((_, j) => 0.55 + 0.45 * (1 - Math.max(0, SIN[j])));
const SIDE_LEG = PHI.map((_, j) => 0.5 + 0.5 * Math.abs(COS[j]));

// 断面を x 方向に引きのばす（肩を落とした服など）
function stretchX(r, fx) {
  if (Math.abs(fx - 1) < 1e-3) return r;
  const out = ring();
  for (let j = 0; j < NT; j++) {
    const a = Math.atan2(fx * SIN[j], COS[j]);
    const u = (((a / (2 * Math.PI)) % 1) + 1) % 1 * NT;
    const i0 = Math.floor(u) % NT;
    const i1 = (i0 + 1) % NT;
    const t = u - Math.floor(u);
    const r0 = r[i0] * (1 - t) + r[i1] * t;
    out[j] = r0 * Math.sqrt(fx * fx * Math.cos(a) ** 2 + Math.sin(a) ** 2);
  }
  return out;
}

// 輪を 3D の点の並びにする
function ringPoints(y, cz, r, cx = 0) {
  const pts = new Float32Array(NT * 3);
  for (let j = 0; j < NT; j++) {
    pts[j * 3] = cx + r[j] * COS[j];
    pts[j * 3 + 1] = y;
    pts[j * 3 + 2] = cz + r[j] * SIN[j];
  }
  return pts;
}

const seedOf = (kind) => [...kind].reduce((a, c) => a + c.charCodeAt(0), 0) * 0.37;

function levels(top, bottom, step = 1) {
  const n = Math.max(2, Math.ceil((top - bottom) / step));
  return Array.from({ length: n + 1 }, (_, i) => top - ((top - bottom) * i) / n);
}

// 輪ごとに計算した形の小さなばらつきを、縦方向にならす（体＋すき間より内側には入れない）
function smoothShells(shells, passes = 3) {
  const n = shells.length;
  if (n < 3) return shells;
  for (let p = 0; p < passes; p++) {
    const prev = shells.map((s) => Float64Array.from(s.r));
    for (let i = 1; i < n - 1; i++) {
      for (let j = 0; j < NT; j++) {
        const v = prev[i - 1][j] * 0.25 + prev[i][j] * 0.5 + prev[i + 1][j] * 0.25;
        shells[i].r[j] = Math.max(shells[i].rb ? shells[i].rb[j] : 0, v);
      }
    }
  }
  return shells;
}

// 上から下へ順に断面を決める。C(y, rb) は服の一周の長さ。support より上は体に沿わせる（垂れない）
// clampBelow：この高さより下は体（＋すき間）にぴったり沿わせる（下の服に入れた裾）
function hangShell(S, ys, C, opt) {
  const ext = new Float64Array(NT).fill(-Infinity);
  const out = [];
  const { folds, ph0, supportY, hemY, gap = GAP, side = SIDE_TOPS, rbOf = null, foldScale = 1, clampBelow = null } = opt;
  for (const yy of ys) {
    const body = rbOf ? rbOf(yy) : bodyRing(S, yy, true);
    const rb = ring();
    for (let j = 0; j < NT; j++) rb[j] = body.r[j] + gap;
    const rh = ring();
    for (let j = 0; j < NT; j++) {
      const e = rb[j] + body.cz * SIN[j];
      if (yy <= supportY) ext[j] = Math.max(ext[j], e);
      rh[j] = Math.max(rb[j], ext[j] - body.cz * SIN[j]);
    }
    const w = smooth((supportY - yy) / Math.max(8, (supportY - hemY) * 0.45)) * foldScale;
    // ひだは縦にまっすぐ落ちる（高さで位相を変えると横じまに見えるため、ごくゆっくりだけ変える）
    const ph = ph0 + 0.12 * Math.sin(yy * 0.015);
    const c = C(yy, rb);
    const res = solveRing(rb, rh, c, { folds, w, ph, side });
    out.push({ y: yy, cz: body.cz, r: res.r, rb, state: res.state, C: c });
  }
  smoothShells(out);
  // ならしたあとも、ゆとりのある断面は一周の長さを実寸に合わせ直す
  for (const sh of out) if (sh.state !== 'tight') matchPerimeter(sh.r, sh.rb, sh.C);
  if (clampBelow != null) {
    for (const sh of out) {
      if (sh.y < clampBelow) {
        sh.r.set(sh.rb);
        sh.state = 'tight';
      }
    }
  }
  return out;
}

// ---- 重ね着（上下を一緒に着せる） ---------------------------------------------------

// 体の断面に、下に着た服の断面を足す（どちらか大きいほう）。b は別の中心のこともある
export function unionRing(a, b) {
  if (!b) return a;
  const r = Float64Array.from(a.r);
  const dz = b.cz - a.cz;
  for (let j = 0; j < NT; j++) r[j] = Math.max(r[j], b.r[j] + dz * SIN[j]);
  return { cz: a.cz, r };
}

// 断面の並び（高さの昇順・降順どちらでもよい）から、高さ yy の断面を上下の断面で補間する。範囲の外なら null
function shellAt(shells, yy, tol = 0.6) {
  if (!shells || !shells.length) return null;
  let lo = null;
  let hi = null;
  for (const s of shells) {
    if (s.y <= yy && (!lo || s.y > lo.y)) lo = s;
    if (s.y >= yy && (!hi || s.y < hi.y)) hi = s;
  }
  if (!lo && hi && hi.y - yy <= tol) lo = hi;
  if (!hi && lo && yy - lo.y <= tol) hi = lo;
  if (!lo || !hi) return null;
  const t = hi.y === lo.y ? 0 : (yy - lo.y) / (hi.y - lo.y);
  const r = ring();
  for (let j = 0; j < NT; j++) r[j] = lo.r[j] + (hi.r[j] - lo.r[j]) * t;
  return { cz: lo.cz + (hi.cz - lo.cz) * t, cx: (lo.cx || 0) + ((hi.cx || 0) - (lo.cx || 0)) * t, r };
}

// 中心から見た向き j に、その断面がどこまで張り出しているか（支持関数）
function supportOf(r, j) {
  let best = -Infinity;
  for (let k = 0; k < NT; k++) {
    const v = r[k] * COS[(k - j + NT) % NT];
    if (v > best) best = v;
  }
  return best;
}

// 服の外側の断面（高さ yy）。上に重ねる服は、体とこれの両方を外から包む。ベルトやふちの厚みも足す
export function outerRingOf(shape, yy) {
  if (!shape) return null;
  const parts = [];
  if (shape.group === 'pants') {
    const h = shellAt(shape.shells, yy);
    if (h) parts.push(h);
    for (const lg of shape.legs) {
      const s = shellAt(lg.shells, yy);
      if (s) parts.push(s);
    }
  } else {
    const s = shellAt(shape.shells, yy);
    if (s) parts.push(s);
  }
  if (!parts.length) return null;
  const main = parts.find((p) => !p.cx);
  const cz = main ? main.cz : parts.reduce((a, p) => a + p.cz, 0) / parts.length;
  const out = ring(0);
  for (const p of parts) {
    const dx = p.cx || 0;
    const dz = p.cz - cz;
    for (let j = 0; j < NT; j++) {
      const v = dx ? dx * COS[j] + dz * SIN[j] + supportOf(p.r, j) : p.r[j] + dz * SIN[j];
      if (v > out[j]) out[j] = v;
    }
  }
  // ウエストのベルト・スカートの上端のふち
  let band = 0;
  if (shape.group === 'pants' && yy >= shape.waistY - 4.2 && yy <= shape.waistY + 0.7) band = 0.75;
  if (shape.group === 'skirt' && yy >= shape.waistY - 1.6 && yy <= shape.waistY + 0.8) band = 0.75;
  if (band) for (let j = 0; j < NT; j++) out[j] += band;
  return { cz, r: out };
}

/**
 * 上下を一緒に着せたときの形。main と partner は { kind, m, line }。
 * 裾を出すとき：下の服を先に作り、上の服はそれも包む。裾を入れるとき：上の服を先に作り、下の服がそれを包む。
 * 返す main / partner は、渡したものと同じ並び。組み合わせられないときは partner を null にする。
 */
export function outfitShapes(main, partner, { tuck = false } = {}, B, S, env = {}) {
  const single = () => ({ main: garmentShape(main.kind, main.m, B, S, main.line, env), partner: null, tucked: false });
  if (!partner) return single();
  const gm = groupOf(main.kind);
  const gp = groupOf(partner.kind);
  const isBottom = (g) => g === 'pants' || g === 'skirt';
  let top;
  let bottom;
  if (gm === 'tops' && isBottom(gp)) [top, bottom] = [main, partner];
  else if (isBottom(gm) && gp === 'tops') [top, bottom] = [partner, main];
  else return single();
  let ts = null;
  let bs = null;
  if (tuck && TUCKABLE.has(top.kind)) {
    const waistY = garmentGeometry(bottom.kind, bottom.m, B, bottom.line).waistY;
    ts = garmentShape(top.kind, top.m, B, S, top.line, { ...env, tuckY: waistY });
    if (ts.tucked) bs = garmentShape(bottom.kind, bottom.m, B, S, bottom.line, { ...env, under: (yy) => outerRingOf(ts, yy) });
  }
  if (!bs) {
    bs = garmentShape(bottom.kind, bottom.m, B, S, bottom.line, env);
    ts = garmentShape(top.kind, top.m, B, S, top.line, { ...env, under: (yy) => outerRingOf(bs, yy) });
  }
  const tucked = !!ts.tucked;
  return top === main ? { main: ts, partner: bs, tucked } : { main: bs, partner: ts, tucked };
}

function topsShape(kind, m, B, S, geo, opt) {
  const k = KINDS[kind] || KINDS.tshirt;
  const onepiece = groupOf(kind) === 'onepiece';
  const folds = FOLDS[k.fabric] || 6;
  const ph0 = seedOf(kind);
  // 身幅が分かれば実寸のまま（体より小さい服は、体に沿ってのびた形になる）
  const Cchest = isNum(m.width) ? m.width * 2 : geo.chestHalf * 5.8;
  const rib = kind === 'hoodie' || kind === 'knit';
  // 裾を下の服に入れる：下の服のウエストより 3cm 下で終わり、その少し上から体に沿わせる（丈が足りなければ入れない）
  const tuckY = !onepiece && isNum(opt.tuckY) && geo.hemY < opt.tuckY - 1 ? opt.tuckY : null;
  const hemY = tuckY != null ? tuckY - 3 : Math.max(geo.hemY, (opt.floor ?? 0) + 1);
  const yPit = S.y.armpit;
  const Cw = onepiece ? (isNum(m.waist) ? Math.max(m.waist, B.waist + 2) : Cchest) : Cchest;
  const Chip = onepiece ? Math.max(Cw, B.hip + 6, Cchest * 0.95) : Cchest;
  const Chem = onepiece ? Math.max(Cchest, B.hip + 10) * 1.25 : Cchest * (kind === 'coat' ? 1.06 : 1);
  const Cfree = (yy) => {
    if (onepiece) {
      if (yy >= B.y.waist) return Cchest;
      if (yy >= B.y.hip) return lerp(Cw, Chip, smooth((B.y.waist - yy) / (B.y.waist - B.y.hip)));
      return lerp(Chip, Chem, smooth(((B.y.hip - yy) / Math.max(1, B.y.hip - hemY)) * 1.6) * 0.75 + ((B.y.hip - yy) / Math.max(1, B.y.hip - hemY)) * 0.25);
    }
    if (rib && tuckY == null && yy < hemY + 5.5) return Math.max(Cchest * 0.86, perimeter(bodyRing(S, yy, true).r) + 6);
    return lerp(Cchest, Chem, smooth((hemY + 12 - yy) / 12));
  };
  // 入れた裾：ウエストの少し上でふんわりたまり、ベルトの位置では体に沿う
  const C = tuckY == null ? Cfree : (yy, rb) => {
    if (yy <= tuckY + 0.5) return 0;
    const t = smooth((yy - (tuckY + 0.5)) / 6);
    const blouse = 1 + 0.06 * Math.exp(-(((yy - (tuckY + 2.5)) / 2) ** 2));
    return lerp(perimeter(rb), Cfree(yy) * blouse, t);
  };
  // 下に着た服があれば、体とその服の両方を包む
  const rbOf = opt.under ? (yy) => unionRing(bodyRing(S, yy, true), opt.under(yy)) : null;
  // 胸より下：重力で垂れる部分
  const lower = hangShell(S, levels(yPit, hemY, 1), C, { folds, ph0, supportY: yPit, hemY, rbOf, clampBelow: tuckY != null ? tuckY + 0.5 : null });
  // 胸より上：肩に沿う部分（脇のゆとりから肩のすき間へなめらかに）
  const pit = lower[0];
  const pitEase = mean(pit.r) - mean(pit.rb) + GAP;
  const upper = [];
  const shTop = S.y.neckBase;
  const wantHalf = geo.shHalf - 1.5;
  for (const yy of levels(shTop, yPit, 1).filter((v) => v > yPit + 0.01)) {
    const body = S.torso(yy);
    const t = smooth((yy - yPit) / (S.y.shoulder - yPit));
    const gap = lerp(pitEase, 0.6, t);
    let r = ring();
    for (let j = 0; j < NT; j++) r[j] = body.r[j] + gap;
    const halfNow = r[0];
    const wS = smooth(1 - Math.abs(yy - (S.y.shoulder - 2)) / 7);
    // 肩を落とした服：肩の線を少しだけ外へ（残りは袖山が腕の上で受け持つ）
    if (wantHalf > halfNow) r = stretchX(r, lerp(1, Math.min(1.1, wantHalf / halfNow), wS));
    // 肩の丸み（三角筋）を外から包む
    const dl = S.deltoid;
    const R = dl.r * dl.stretch + 0.6 + Math.min(gap, 1.2) * 0.5;
    const dy = yy - dl.c[1];
    if (Math.abs(dy) < R) {
      const rc = Math.sqrt(R * R - dy * dy);
      for (let j = 0; j < NT; j++) {
        for (const sx of [-1, 1]) {
          const cx = sx * dl.c[0];
          const cz = dl.c[2] - body.cz;
          const proj = cx * COS[j] + cz * SIN[j];
          const disc = rc * rc - (cx * cx + cz * cz - proj * proj);
          if (disc >= 0) r[j] = Math.max(r[j], proj + Math.sqrt(disc));
        }
      }
    }
    upper.push({ y: yy, cz: body.cz, r, state: 'shoulder' });
  }
  upper.sort((a, b) => a.y - b.y);
  const shells = [...lower.slice().reverse(), ...upper];
  const rings = shells.map((s) => ringPoints(s.y, s.cz, s.r));

  // 袖
  const sleeves = [];
  const sleeveLen = Math.hypot(geo.cuff[0] - -geo.shHalf, geo.cuff[1] - geo.shY);
  const short = geo.sleeveShort;
  const drop = clamp((geo.shHalf - (S.sA + 1.5)) * 1.1, 0, 14);
  const arm = S.arm;
  const s0 = drop - 3;
  const s1 = s0 + sleeveLen;
  const ease = Math.max(0, Cchest - B.bust);
  const rTop = clamp((geo.shY - geo.pitY) * 0.33 + 1 + ease * 0.02, arm.radius(Math.max(0, s0)) + 1.4, arm.radius(0) + 6);
  const wristR = arm.radius(arm.length);
  const rEnd = short
    ? Math.max(arm.radius(s1) + 1.6, rTop * 0.86)
    : kind === 'shirt' ? wristR + 1.5 : rib ? wristR + 0.9 : kind === 'jacket' || kind === 'coat' ? wristR + 3.2 : wristR + 1.6;
  const extra = Math.max(0, s1 - arm.length - 2);
  for (const sx of [-1, 1]) {
    const rs = [];
    const sList = levels(s1, Math.max(s0, -2), 1).reverse();
    for (const s of sList) {
      const t = (s - sList[0]) / Math.max(1, s1 - sList[0]);
      let rr = lerp(rTop, rEnd, smooth(t));
      if (rib && !short && s > s1 - 6) rr = wristR + 0.9;
      else if (rib && !short) rr = Math.max(rr, wristR + 1.8 + ease * 0.02);
      rr = Math.max(rr, arm.radius(s) + 0.7);
      // 袖が長すぎるときは手首の上でたるむ
      const bunch = extra > 0 && s > s1 - 12 ? Math.min(1.2, extra * 0.15) * Math.sin(((s1 - s) / 3) * Math.PI) ** 2 : 0;
      const c = arm.point(s);
      const d = arm.dir(Math.max(0, s));
      const center = [sx * c[0], c[1], c[2]];
      const dir = [sx * d[0], d[1], d[2]];
      // 重力：余った布は腕より下（体側）へ少し寄る
      const sag = Math.max(0, rr - arm.radius(s) - 0.7) * 0.35;
      const gy = [dir[1] * dir[0], -1 + dir[1] * dir[1], dir[1] * dir[2]];
      const gl = Math.hypot(gy[0], gy[1], gy[2]) || 1;
      center[0] += (gy[0] / gl) * sag * Math.min(1, gl * 4);
      center[2] += (gy[2] / gl) * sag * Math.min(1, gl * 4);
      rs.push({ s, center, dir, r: rr + bunch });
    }
    sleeves.push({ side: sx, rings: rs, rTop, rEnd, short });
  }
  return {
    group: onepiece ? 'onepiece' : 'tops', kind, shells, rings, sleeves, geo,
    hemY, neck: { y: shTop, ring: upper.length ? upper[upper.length - 1] : shells[shells.length - 1] },
    C: { chest: Cchest, hem: Chem },
    tucked: tuckY != null, tuckY,
  };
}

function pantsShape(kind, m, B, S, geo, opt) {
  const folds = 5;
  const ph0 = seedOf(kind);
  const Cw = isNum(m.waist) ? m.waist : B.waist + 2;
  const Ch = Math.max(isNum(m.hip) ? m.hip : B.hip + 8, Cw);
  const Ct = 2 * (isNum(m.thigh) ? m.thigh : (B.hip + 8) * 0.31);
  const Chem = 2 * (isNum(m.hem) ? m.hem : 18);
  const yC = B.y.crotch;
  const yW = geo.waistY;
  const rawHem = yC - (isNum(m.inseam) ? m.inseam : B.inseam);
  const floor = opt.hemFloor ?? 0.6;
  const hemY = Math.max(rawHem, floor);
  const excessLen = Math.max(0, floor - rawHem);
  // 脚
  const legs = [];
  for (const sx of [-1, 1]) {
    const shells = [];
    let rh = 0;
    for (const yy of levels(yC + 1, hemY, 1)) {
      const lg = S.leg(Math.max(yy, S.ankleY));
      const rbS = lg.r + GAP;
      rh = Math.max(rh, rbS);
      const rb = ring(rbS);
      const rH = ring(rh);
      const t = clamp((yC - 3 - yy) / Math.max(1, yC - 3 - hemY), 0, 1);
      const Cl = lerp(Ct, Chem, t);
      const w = smooth((yC - yy) / 22);
      const res = solveRing(rb, rH, Cl, { folds, w, ph: ph0 + sx, side: SIDE_LEG });
      // 裾が床や靴に当たってたまる
      if (excessLen > 0 && yy < hemY + 13) {
        const a = Math.min(1, excessLen / 6) * 0.9;
        const k2 = Math.sin(((yy - hemY) / 4.2) * Math.PI) ** 2;
        for (let j = 0; j < NT; j++) res.r[j] += a * k2;
      }
      shells.push({ y: yy, cx: sx * lg.x, cz: lg.z, r: res.r, rb, state: res.state, C: Cl });
    }
    smoothShells(shells);
    for (const sh of shells) if (sh.state !== 'tight' && excessLen <= 0) matchPerimeter(sh.r, sh.rb, sh.C);
    legs.push({ side: sx, shells, rings: shells.slice().reverse().map((s) => ringPoints(s.y, s.cz, s.r, s.cx)) });
  }
  // 腰まわり：ウエストからお尻へ。お尻から股までは、両脚をまとめた一周へなめらかにつなぐ
  const unionPerimeter = (() => {
    const tops = legs.map((lg) => lg.shells.reduce((a, b) => (Math.abs(b.y - yC) < Math.abs(a.y - yC) ? b : a)));
    const r = ring();
    for (let j = 0; j < NT; j++) {
      let best = -1;
      for (const tp of tops) {
        const R = mean(tp.r) + 0.15;
        const proj = tp.cx * COS[j];
        const disc = R * R - (tp.cx * tp.cx - proj * proj);
        if (disc >= 0) best = Math.max(best, proj + Math.sqrt(disc));
      }
      r[j] = best > 0 ? best : 1;
    }
    return perimeter(r);
  })();
  const Chip = (yy) => {
    if (yy >= B.y.hip) return lerp(Cw, Ch, (yW - yy) / Math.max(1, yW - B.y.hip));
    return lerp(Ch, Math.max(Ch, unionPerimeter), clamp((B.y.hip - yy) / Math.max(1, B.y.hip - (yC + 1)), 0, 1));
  };
  // 裾を入れたトップスがあれば、体とその布の両方を包む
  const hipBody = (yy) => unionRing(bodyRing(S, yy), opt.under ? opt.under(yy) : null);
  const hipShells = hangShell(S, levels(yW, yC - 4, 1), Chip, { folds: 12, ph0, supportY: B.y.hip, hemY: yC, side: SIDE_LEG, foldScale: 0, rbOf: hipBody });
  // ウエストが体より大きいときは、ベルトで絞ったギャザーにする
  const wExcess = Cw - perimeter(hipBody(yW).r);
  // 股の上 6cm から下へ、腰まわりの形を「両脚の輪をまとめた形」へなめらかに移して、脚とつなぐ
  const legAt = (lg, yy) => lg.shells.reduce((a, b) => (Math.abs(b.y - yy) < Math.abs(a.y - yy) ? b : a));
  // 股の縫い目が布を引き寄せるので、お尻の高さから下は少しずつ脚の形へ近づける
  const blendTop = Math.max(yC + 4, B.y.hip);
  for (const hs of hipShells) {
    if (hs.y > blendTop) continue;
    const t = smooth((blendTop - hs.y) / Math.max(4, blendTop - (yC - 2)));
    const tops = legs.map((lg) => legAt(lg, hs.y));
    for (let j = 0; j < NT; j++) {
      let best = -1;
      for (const tp of tops) {
        const R = mean(tp.r) + 0.15;
        const dx = tp.cx;
        const dz = tp.cz - hs.cz;
        const proj = dx * COS[j] + dz * SIN[j];
        const disc = R * R - (dx * dx + dz * dz - proj * proj);
        if (disc >= 0) best = Math.max(best, proj + Math.sqrt(disc));
      }
      const legsHere = hs.y <= yC + 1;
      if (best < 0) best = hs.r[j] * 0.4;
      // 体（股の間）が見えないよう体＋すき間より内側には入れず、脚の上端が外へ出ないよう脚をまとめた形より外にする
      hs.r[j] = Math.max(hs.rb[j], lerp(hs.r[j], best, t), legsHere ? best : 0);
    }
  }
  const rings = hipShells.slice().reverse().map((s) => ringPoints(s.y, s.cz, s.r));
  return {
    group: 'pants', kind, shells: hipShells, rings, legs, hemY, rawHem, excessLen, waistY: yW, waistExcess: wExcess,
    C: { waist: Cw, hip: Ch, thigh: Ct, hem: Chem },
  };
}

function skirtShape(kind, m, B, S, geo, opt, line) {
  const folds = 9;
  const ph0 = seedOf(kind);
  const yW = geo.waistY;
  const hemY = Math.max(geo.hemY, (opt.floor ?? 0) + 1);
  const Cw = isNum(m.waist) ? m.waist : B.waist + 2;
  const Ch = Math.max(isNum(m.hip) ? m.hip : B.hip + 6, Cw);
  const flare = line === 'A' ? 1.55 : line === 'I' ? 1.02 : line === 'Y' ? 0.96 : 1.25;
  const C = (yy) => {
    let c = yy >= B.y.hip ? lerp(Cw, Ch, (yW - yy) / Math.max(1, yW - B.y.hip)) : lerp(Ch, Ch * flare, (B.y.hip - yy) / Math.max(1, B.y.hip - hemY));
    if (yy < B.y.crotch) c = Math.max(c, perimeter(bodyRing(S, yy, true).r) + 8);
    return c;
  };
  const rbOf = opt.under ? (yy) => unionRing(bodyRing(S, yy, true), opt.under(yy)) : null;
  const shells = hangShell(S, levels(yW, hemY, 1), C, { folds, ph0, supportY: B.y.hip, hemY, rbOf });
  const rings = shells.slice().reverse().map((s) => ringPoints(s.y, s.cz, s.r));
  return { group: 'skirt', kind, shells, rings, hemY, waistY: yW, C: { waist: Cw, hip: Ch, hem: Ch * flare } };
}

/**
 * 服の3Dの形。env.floor は体の座標での床の高さ（靴をはくと負）、env.hemFloor は裾が止まる高さ。
 */
export function garmentShape(kind, m, B, S, line, env = {}) {
  const geo = garmentGeometry(kind, m, B, line);
  const grp = groupOf(kind);
  if (grp === 'pants') return pantsShape(kind, m, B, S, geo, env);
  if (grp === 'skirt') return skirtShape(kind, m, B, S, geo, env, line);
  return topsShape(kind, m, B, S, geo, env);
}

// 目標のサイズを見せる黄色い輪（服の断面をそのまま使う）
export function targetRings(shape, B) {
  const pick = (shells, yy) => shells.reduce((a, b) => (Math.abs(b.y - yy) < Math.abs(a.y - yy) ? b : a));
  const out = [];
  const add = (s) => out.push(ringPoints(s.y, s.cz, s.r, s.cx || 0));
  if (shape.group === 'tops' || shape.group === 'onepiece') {
    add(pick(shape.shells, Math.min(B.y.bust, shape.shells[shape.shells.length - 1].y)));
    if (shape.group === 'onepiece') add(pick(shape.shells, B.y.waist));
    // 裾を入れたときは、裾が下の服の中に隠れるので出さない
    if (!shape.tucked) add(pick(shape.shells, shape.hemY + 0.6));
  } else if (shape.group === 'pants') {
    add(pick(shape.shells, shape.waistY));
    add(pick(shape.shells, B.y.hip));
    for (const lg of shape.legs) {
      const th = pick(lg.shells, B.y.crotch - 3);
      out.push(ringPoints(th.y, th.cz, th.r, th.cx));
      const hm = lg.shells[lg.shells.length - 1];
      out.push(ringPoints(hm.y + 0.6, hm.cz, hm.r, hm.cx));
    }
  } else if (shape.group === 'skirt') {
    add(pick(shape.shells, shape.waistY));
    if (shape.hemY < B.y.hip) add(pick(shape.shells, B.y.hip));
    add(pick(shape.shells, shape.hemY + 0.6));
  }
  return out;
}

export const _test = { stretchX, levels, SIDE_TOPS, hangShell };

// 3Dの着用イメージ（設計書 10-2）
// 形の計算は shape3d.js。ここでは Three.js で、撮影スタジオのような光の中に人形と服を置く。単位は cm。
import { bodyModel } from './figure2d.js';
import { body3D, outfitShapes, targetRings, NT } from './shape3d.js';
import { KINDS } from './parts.js';
import { EMBEDDED } from './nav.js';

// Three.js は 3D を開いたときだけ読み込む（同梱のファイル）。
// claude.ai のお試し表示だけは同梱のファイルがないため、公開されている配布元（jsDelivr）から同じ版を読む
let THREE = null;
export async function loadThree() {
  if (THREE) return THREE;
  try {
    THREE = await import('../vendor/three.module.min.js');
  } catch (err) {
    if (!EMBEDDED) throw err;
    THREE = await import('https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.min.js');
  }
  return THREE;
}

// 向き（体を回す角度）
export const VIEWS = { front: 0, diag: 0.62, side: Math.PI / 2, back: Math.PI };
// 靴：持ち上がる高さ、裾が止まる高さ（体の座標。はだしの足の裏が 0）
const SHOES = {
  none: { lift: 0, hemFloor: 0.6 },
  sneaker: { lift: 3, hemFloor: 1.6 },
  pumps: { lift: 6.6, hemFloor: -2.5 },
};

// ---- 形から面を作る ------------------------------------------------------------

// 輪（同じ点の数）を順につないだ面。u は輪に沿った長さ、v は輪と輪の間の長さ（cm / uvScale）
function ringsGeometry(rings, n, { uvScale = 7, capStart = false } = {}) {
  const R = rings.length;
  const cols = n + 1;
  const pos = new Float32Array(R * cols * 3);
  const uv = new Float32Array(R * cols * 2);
  let vAcc = 0;
  let prev = null;
  for (let i = 0; i < R; i++) {
    const ring = rings[i];
    let cx = 0;
    let cy = 0;
    let cz = 0;
    for (let j = 0; j < n; j++) {
      cx += ring[j * 3];
      cy += ring[j * 3 + 1];
      cz += ring[j * 3 + 2];
    }
    const c = [cx / n, cy / n, cz / n];
    if (prev) vAcc += Math.hypot(c[0] - prev[0], c[1] - prev[1], c[2] - prev[2]);
    prev = c;
    let uAcc = 0;
    for (let j = 0; j <= n; j++) {
      const jj = j % n;
      if (j > 0) {
        const pj = j - 1;
        uAcc += Math.hypot(ring[jj * 3] - ring[pj * 3], ring[jj * 3 + 1] - ring[pj * 3 + 1], ring[jj * 3 + 2] - ring[pj * 3 + 2]);
      }
      const o = i * cols + j;
      pos[o * 3] = ring[jj * 3];
      pos[o * 3 + 1] = ring[jj * 3 + 1];
      pos[o * 3 + 2] = ring[jj * 3 + 2];
      uv[o * 2] = uAcc / uvScale;
      uv[o * 2 + 1] = vAcc / uvScale;
    }
  }
  const idx = [];
  for (let i = 0; i < R - 1; i++) {
    for (let j = 0; j < n; j++) {
      const a = i * cols + j;
      const b = a + 1;
      const c = a + cols;
      const d = c + 1;
      idx.push(a, c, b, b, c, d);
    }
  }
  const g = new THREE.BufferGeometry();
  let P = pos;
  let U = uv;
  if (capStart) {
    // 最初の輪をふさぐ（胴体の下など）
    const r0 = rings[0];
    const cx = r0.reduce((a, v, k) => (k % 3 === 0 ? a + v : a), 0) / n;
    const cy = r0.reduce((a, v, k) => (k % 3 === 1 ? a + v : a), 0) / n;
    const cz = r0.reduce((a, v, k) => (k % 3 === 2 ? a + v : a), 0) / n;
    const ci = R * cols;
    P = new Float32Array(pos.length + 3);
    P.set(pos);
    P.set([cx, cy - 0.6, cz], pos.length);
    U = new Float32Array(uv.length + 2);
    U.set(uv);
    for (let j = 0; j < n; j++) idx.push(ci, j + 1, j);
  }
  g.setAttribute('position', new THREE.BufferAttribute(P, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(U, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

// 中心・向き・半径の並びから管（腕・袖）の輪を作る。向きに対して右回りの順にして、面が外を向くようにする
function tubeRings(items, n, fold = null) {
  const ref = new THREE.Vector3(0, 0, 1);
  const n1 = new THREE.Vector3();
  const n2 = new THREE.Vector3();
  const d = new THREE.Vector3();
  return items.map((it, i) => {
    d.set(...it.dir).normalize();
    n1.crossVectors(d, ref);
    if (n1.lengthSq() < 1e-6) n1.set(1, 0, 0);
    n1.normalize();
    n2.crossVectors(d, n1).normalize();
    const pts = new Float32Array(n * 3);
    for (let j = 0; j < n; j++) {
      const th = (j / n) * Math.PI * 2;
      const r = it.r + (fold ? fold(i, th) : 0);
      const ct = Math.cos(th) * r;
      const st = Math.sin(th) * r;
      pts[j * 3] = it.center[0] + n1.x * ct - n2.x * st;
      pts[j * 3 + 1] = it.center[1] + n1.y * ct - n2.y * st;
      pts[j * 3 + 2] = it.center[2] + n1.z * ct - n2.z * st;
    }
    return pts;
  });
}

// 管の端を丸くふさぐ輪（半球）。dir の逆向きへふくらむ
function domeBefore(first, depthScale = 0.6, steps = 6) {
  const out = [];
  for (let k = steps; k >= 1; k--) {
    const a = (k / steps) * (Math.PI / 2) * 0.96;
    out.push({
      center: first.center.map((v, i) => v - first.dir[i] * first.r * depthScale * Math.sin(a)),
      dir: first.dir,
      r: Math.max(0.15, first.r * Math.cos(a)),
    });
  }
  return out;
}

function closedCurveTube(pts, radius, mat, step = 2) {
  const vs = [];
  for (let j = 0; j < pts.length / 3; j += step) vs.push(new THREE.Vector3(pts[j * 3], pts[j * 3 + 1], pts[j * 3 + 2]));
  const curve = new THREE.CatmullRomCurve3(vs, true);
  return new THREE.Mesh(new THREE.TubeGeometry(curve, 96, radius, 8, true), mat);
}

const shadowed = (m, cast = true) => {
  m.castShadow = cast;
  m.receiveShadow = true;
  return m;
};

// ---- 人形 -------------------------------------------------------------------------

function makeBody(S, mat, shoes, shoeMats) {
  const g = new THREE.Group();
  const { H } = S;
  // 胴体（股から首、頭の中まで）
  const ys = [];
  for (let yy = S.torsoBottom; yy < S.torsoTop; yy += 1) ys.push(yy);
  ys.push(S.torsoTop);
  const rings = ys.map((yy) => {
    const t = S.torso(yy);
    const pts = new Float32Array(NT * 3);
    for (let j = 0; j < NT; j++) {
      const a = (j / NT) * Math.PI * 2;
      pts[j * 3] = t.r[j] * Math.cos(a);
      pts[j * 3 + 1] = yy;
      pts[j * 3 + 2] = t.cz + t.r[j] * Math.sin(a);
    }
    return pts;
  });
  g.add(shadowed(new THREE.Mesh(ringsGeometry(rings, NT, { capStart: true }), mat)));

  // 頭：卵形。あごに向かって少し細く
  const hg = new THREE.SphereGeometry(1, 48, 32);
  const p = hg.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const yv = p.getY(i);
    const k = yv < -0.2 ? 1 - 0.2 * ((-yv - 0.2) / 0.8) : 1;
    p.setX(i, p.getX(i) * S.head.rx * k);
    p.setY(i, yv * S.head.ry);
    p.setZ(i, p.getZ(i) * S.head.rz * (yv < -0.2 ? 1 - 0.1 * ((-yv - 0.2) / 0.8) : 1));
  }
  hg.computeVertexNormals();
  const head = shadowed(new THREE.Mesh(hg, mat));
  head.position.set(0, S.head.y, S.head.z);
  g.add(head);

  const { arm } = S;
  for (const sx of [-1, 1]) {
    // 腕
    const items = [];
    for (let s = -0.5; s <= arm.length + 0.01; s += 1.2) {
      const c = arm.point(s);
      const d = arm.dir(Math.max(0, s));
      items.push({ center: [sx * c[0], c[1], c[2]], dir: [sx * d[0], d[1], d[2]], r: arm.radius(s) });
    }
    g.add(shadowed(new THREE.Mesh(ringsGeometry(tubeRings([...domeBefore(items[0], 0.9), ...items], 32), 32), mat)));
    // 肩の丸み（三角筋）：腕の向きに少し長い楕円
    const delt = shadowed(new THREE.Mesh(new THREE.SphereGeometry(1, 32, 20), mat));
    const d0 = arm.dir(0);
    const dl = S.deltoid;
    delt.scale.set(dl.r * 0.96, dl.r * dl.stretch, dl.r * 0.98);
    delt.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), new THREE.Vector3(sx * d0[0], d0[1], d0[2]).normalize());
    delt.position.set(sx * dl.c[0], dl.c[1], dl.c[2]);
    g.add(delt);
    // 手：手首から少し丸めた平たい形。手のひらは脚の方を向く
    const hd = arm.dir(arm.length + 1);
    const hand = shadowed(new THREE.Mesh(new THREE.SphereGeometry(1, 28, 18), mat));
    hand.scale.set(H * 0.0135, H * 0.05, H * 0.025);
    const W = arm.W;
    hand.position.set(sx * (W[0] + hd[0] * H * 0.045), W[1] + hd[1] * H * 0.045, W[2] + hd[2] * H * 0.045);
    hand.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), new THREE.Vector3(sx * hd[0], hd[1], hd[2]).normalize());
    g.add(hand);

    // 脚（ほぼ真下なので水平な輪）
    const lys = [];
    for (let yy = S.ankleY - 1.5; yy < S.legTop; yy += 1.2) lys.push(yy);
    lys.push(S.legTop);
    const lrings = lys.map((yy) => {
      const lg = S.leg(yy);
      const pts = new Float32Array(32 * 3);
      for (let j = 0; j < 32; j++) {
        const a = (j / 32) * Math.PI * 2;
        pts[j * 3] = sx * lg.x + lg.r * Math.cos(a);
        pts[j * 3 + 1] = yy;
        pts[j * 3 + 2] = lg.z + lg.r * Math.sin(a);
      }
      return pts;
    });
    g.add(shadowed(new THREE.Mesh(ringsGeometry(lrings, 32), mat)));

    // 足（靴をはくときは、靴の中に入る形）
    g.add(makeFoot(S, sx, mat, shoes, shoeMats));
  }
  return g;
}

function footGeometry(S) {
  const { foot } = S;
  const fg = new THREE.SphereGeometry(1, 36, 22);
  const p = fg.attributes.position;
  for (let i = 0; i < p.count; i++) {
    let x = p.getX(i);
    let y = p.getY(i);
    const z = p.getZ(i);
    if (y < -0.45) y = -0.45; // 平らな足の裏
    const toe = Math.max(0, z - 0.2) / 0.8; // つま先ほど薄く
    y *= 1 - 0.45 * toe;
    x *= 1 - 0.12 * Math.max(0, -z - 0.4);
    p.setXYZ(i, x * foot.halfW, (y + 0.45) * foot.halfH * 1.1, z * foot.len * 0.5);
  }
  fg.computeVertexNormals();
  return fg;
}

function makeFoot(S, sx, mat, shoes, shoeMats) {
  const { foot } = S;
  const cfg = SHOES[shoes] || SHOES.none;
  const pivot = new THREE.Group();
  // 足の付け根（つま先寄り）を回転の中心にする
  const ballZ = foot.z + foot.len * 0.28;
  pivot.position.set(sx * foot.x, -cfg.lift, ballZ);
  pivot.rotation.y = sx * 0.07;
  const inner = new THREE.Group();
  inner.position.set(0, 0, -ballZ);
  pivot.add(inner);
  const fg = footGeometry(S);
  const f = shadowed(new THREE.Mesh(fg, mat));
  f.position.set(0, 0, foot.z);
  inner.add(f);
  if (shoes === 'pumps') {
    // かかとを上げる
    pivot.rotation.x = Math.asin(Math.min(0.6, cfg.lift / (foot.len * 0.62)));
    const shell = shadowed(new THREE.Mesh(fg, shoeMats.pumps));
    shell.scale.set(1.07, 0.62, 1.04);
    shell.position.set(0, -0.2, foot.z + 0.2);
    inner.add(shell);
    const sole = shadowed(new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 32), shoeMats.pumps));
    sole.scale.set(foot.halfW * 1.02, 0.5, foot.len * 0.5);
    sole.position.set(0, -0.2, foot.z + 0.2);
    inner.add(sole);
  } else if (shoes === 'sneaker') {
    const upper = shadowed(new THREE.Mesh(fg, shoeMats.upper));
    upper.scale.set(1.2, 1.3, 1.08);
    upper.position.set(0, 0.05, foot.z + 0.3);
    inner.add(upper);
    const sole = shadowed(new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 40), shoeMats.sole));
    sole.scale.set(foot.halfW * 1.28, cfg.lift + 0.6, foot.len * 0.56);
    sole.position.set(0, -(cfg.lift + 0.6) / 2 + 0.6, foot.z + 0.3);
    inner.add(sole);
  }
  const wrap = new THREE.Group();
  wrap.add(pivot);
  if (shoes === 'pumps') {
    // ヒール：床から、上がったかかとまでまっすぐ
    pivot.updateMatrixWorld(true);
    const heel = new THREE.Vector3(0, 0.2, foot.z - foot.len * 0.36);
    inner.localToWorld(heel);
    const hgt = heel.y + cfg.lift;
    const stem = shadowed(new THREE.Mesh(new THREE.CylinderGeometry(0.9, 0.45, hgt, 16), shoeMats.pumps));
    stem.position.set(heel.x, heel.y - hgt / 2, heel.z);
    wrap.add(stem);
  }
  return wrap;
}

// ---- 服 -------------------------------------------------------------------------

function sleeveMeshes(sh, mat, kind, sleeveFold) {
  const out = [];
  for (const sl of sh.sleeves) {
    const items = sl.rings.map((rr) => ({ center: rr.center, dir: rr.dir, r: rr.r }));
    if (!items.length) continue;
    const A = Math.max(0, Math.min(0.55, (sl.rTop - 5) * 0.12));
    const fold = (i, th) => (i > 0 ? A * Math.sin(5 * th + i * 0.04 + sleeveFold) * Math.min(1, i / 8) : 0);
    const rings = tubeRings([...domeBefore(items[0], 0.32), ...items], 40, (i, th) => (i >= 6 ? fold(i - 6, th) : 0));
    out.push(shadowed(new THREE.Mesh(ringsGeometry(rings, 40), mat)));
    // 袖口のふち
    const last = tubeRings([items[items.length - 1]], 40)[0];
    out.push(shadowed(closedCurveTube(last, kind === 'knit' || kind === 'hoodie' ? 0.55 : 0.32, mat, 1)));
  }
  return out;
}

function nearestShell(shells, yy) {
  return shells.reduce((a, b) => (Math.abs(b.y - yy) < Math.abs(a.y - yy) ? b : a));
}

// 断面の前半分で、横の位置が x のところの z
function frontZ(shell, x) {
  let prev = null;
  for (let j = 0; j <= NT / 2; j++) {
    const a = (j / NT) * Math.PI * 2;
    const px = shell.r[j] * Math.cos(a);
    const pz = shell.cz + shell.r[j] * Math.sin(a);
    if (prev && ((prev[0] - x) * (px - x) <= 0)) {
      const t = (x - prev[0]) / ((px - prev[0]) || 1e-6);
      return prev[1] + (pz - prev[1]) * t;
    }
    prev = [px, pz];
  }
  return shell.cz + shell.r[NT / 4];
}

// 高さ yy・横の位置 x での前の面の z（上下の断面の間を補間する）
function frontZAt(shells, yy, x) {
  let lo = shells[0];
  let hi = shells[shells.length - 1];
  for (let i = 0; i < shells.length - 1; i++) {
    if (shells[i].y <= yy && shells[i + 1].y >= yy) {
      lo = shells[i];
      hi = shells[i + 1];
      break;
    }
  }
  const t = hi.y === lo.y ? 0 : (yy - lo.y) / (hi.y - lo.y);
  return frontZ(lo, x) * (1 - t) + frontZ(hi, x) * t;
}

function frontPointAt(shells, yy) {
  const s = shells.reduce((a, b) => (Math.abs(b.y - yy) < Math.abs(a.y - yy) ? b : a));
  const j = NT / 4; // 前（角度 90°）
  return [0, s.y, s.cz + s.r[j]];
}

function makeGarment(sh, mat, trimMat, S, kind, innerMat) {
  const g = new THREE.Group();
  const add = (m) => {
    g.add(m);
    return m;
  };
  if (kind === 'shirt' && !sh.tucked) {
    // 脇が 5cm ほど上がった裾。線より下の点は線の上に寄せる（裾を入れたときは見えないのでそのまま）
    const hem = sh.rings[0][1];
    for (const r of sh.rings) {
      for (let j = 0; j < NT; j++) {
        const a = (j / NT) * Math.PI * 2;
        const line = hem + 5 * Math.cos(a) ** 2;
        if (r[j * 3 + 1] < line) r[j * 3 + 1] = line;
      }
    }
  }
  add(shadowed(new THREE.Mesh(ringsGeometry(sh.rings, NT), mat)));
  // 裾のふち（布の折り返しの厚み）
  const hemRing = sh.rings[0];
  const rib = kind === 'knit' || kind === 'hoodie';
  if (sh.group !== 'pants') add(shadowed(closedCurveTube(hemRing, rib ? 0.6 : 0.35, mat, 1)));

  if (sh.group === 'tops' || sh.group === 'onepiece') {
    for (const m of sleeveMeshes(sh, mat, kind, sh.rings.length * 0.1)) add(m);
    const neck = sh.rings[sh.rings.length - 1];
    const neckY = neck[1];
    if (kind === 'shirt') {
      // 台えりと、外へ折り返したえり
      const stand = [];
      const fall = [];
      const ncz = neck.reduce((a, v, k) => (k % 3 === 2 ? a + v : a), 0) / NT;
      for (let k = 0; k <= 3; k++) {
        const pts = new Float32Array(NT * 3);
        for (let j = 0; j < NT; j++) {
          const dx = neck[j * 3];
          const dz = neck[j * 3 + 2] - ncz;
          const r0 = Math.hypot(dx, dz);
          const sc = Math.max(0.5, (r0 - k * 0.55) / r0);
          pts[j * 3] = dx * sc;
          pts[j * 3 + 1] = neckY + k * 0.95;
          pts[j * 3 + 2] = ncz + dz * sc;
        }
        stand.push(pts);
      }
      add(shadowed(new THREE.Mesh(ringsGeometry(stand, NT), mat)));
      const top = stand[stand.length - 1];
      for (let k = 0; k <= 4; k++) {
        const t = k / 4;
        const pts = new Float32Array(NT * 3);
        for (let j = 0; j < NT; j++) {
          const a = (j / NT) * Math.PI * 2;
          const front = Math.max(0, Math.sin(a)) ** 4; // 前はえり先が下がって開く
          const dx = top[j * 3];
          const dz = top[j * 3 + 2] - ncz;
          const r0 = Math.hypot(dx, dz);
          const sc = (r0 + 0.3 + t * (1.4 + 1.6 * front)) / r0;
          pts[j * 3] = dx * sc;
          pts[j * 3 + 1] = neckY + 3.1 - t * (3.4 + 3.2 * front);
          pts[j * 3 + 2] = ncz + dz * sc;
        }
        fall.push(pts);
      }
      add(shadowed(new THREE.Mesh(ringsGeometry(fall.slice().reverse(), NT), mat)));
      // 前立てのボタン（裾を入れたときは、ベルトより上だけ）
      const lowest = sh.tucked ? sh.tuckY + 3 : sh.hemY + 4;
      for (let yy = neckY - 7; yy > lowest; yy -= 9) {
        const p = frontPointAt(sh.shells, yy);
        const b = shadowed(new THREE.Mesh(new THREE.SphereGeometry(0.55, 16, 10), trimMat), false);
        b.scale.set(1, 1, 0.45);
        b.position.set(p[0], p[1], p[2] + 0.2);
        add(b);
      }
    } else if (kind === 'jacket' || kind === 'coat') {
      // ラペル（前の V）とボタン
      const btnY = S.y.bust - (kind === 'coat' ? 10 : 6);
      for (const sx of [-1, 1]) {
        const pts = [];
        const steps = 14;
        for (let k = 0; k <= steps; k++) {
          const t = k / steps;
          const yy = neckY - 1 + (btnY - (neckY - 1)) * t;
          // 内側の線：首の横から、ボタンの位置の前中心へ。外側の線：ラペルの幅（上で広く、下で細く）
          const innerX = (S.neckR + 1.6) * (1 - t) + 0.6 * t;
          const width = (kind === 'coat' ? 8.5 : 7.5) * Math.sin(Math.PI * Math.min(1, 0.15 + t * 1.1)) * (1 - t * 0.5) + 0.3;
          for (const xx of [innerX, innerX + width]) {
            const lift = 0.6 + (xx === innerX ? 0.35 : 0);
            pts.push(sx * xx, yy, frontZAt(sh.shells, yy, xx) + lift);
          }
        }
        const lg = new THREE.BufferGeometry();
        lg.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
        const idx = [];
        for (let k = 0; k < steps; k++) {
          const a = k * 2;
          if (sx > 0) idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
          else idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
        }
        lg.setIndex(idx);
        lg.computeVertexNormals();
        add(shadowed(new THREE.Mesh(lg, mat), true));
        // ラペルの外側のふち（厚みと影）
        const edge = [];
        for (let k = 0; k <= steps; k++) edge.push(new THREE.Vector3(pts[(k * 2 + 1) * 3], pts[(k * 2 + 1) * 3 + 1], pts[(k * 2 + 1) * 3 + 2]));
        add(shadowed(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(edge), 40, 0.3, 6, false), trimMat), true));
      }
      // V の奥：中に着た服（暗い色）
      const vPts = [];
      const vIdx = [];
      const vSteps = 12;
      for (let k = 0; k <= vSteps; k++) {
        const t = k / vSteps;
        const yy = neckY - 1 + (btnY - (neckY - 1)) * t;
        const half = (S.neckR + 1.6) * (1 - t) + 0.6 * t;
        // 中心と左右の 3 点で、前の面より少し手前に置く
        const zc = Math.max(frontZAt(sh.shells, yy, 0), frontZAt(sh.shells, yy, half * 0.5), frontZAt(sh.shells, yy, half)) + 0.45;
        for (const xx of [-half, half]) vPts.push(xx, yy, zc);
      }
      for (let k = 0; k < vSteps; k++) {
        const a = k * 2;
        vIdx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
      }
      const vg = new THREE.BufferGeometry();
      vg.setAttribute('position', new THREE.Float32BufferAttribute(vPts, 3));
      vg.setIndex(vIdx);
      vg.computeVertexNormals();
      add(shadowed(new THREE.Mesh(vg, innerMat), false));
      const n = kind === 'coat' ? 3 : 2;
      for (let k = 0; k < n; k++) {
        const p = frontPointAt(sh.shells, btnY - k * 11);
        const b = shadowed(new THREE.Mesh(new THREE.SphereGeometry(1, 18, 12), trimMat), false);
        b.scale.set(1.05, 1.05, 0.4);
        b.position.set(p[0] + 1.2, p[1], p[2] + 0.3);
        add(b);
      }
    } else {
      // リブのえりぐり
      add(shadowed(closedCurveTube(neck, kind === 'hoodie' ? 0.9 : 0.75, mat, 1)));
    }
    if (kind === 'hoodie') {
      // フード（背中に寝かせた形）とひも
      const hy = neckY - 7;
      const back = nearestShell(sh.shells, hy);
      const hood = shadowed(new THREE.Mesh(new THREE.SphereGeometry(1, 40, 24, 0, Math.PI * 2, 0, Math.PI / 2), mat));
      hood.scale.set(S.neckR * 2.25, S.neckR * 2.5, S.neckR * 0.85);
      hood.rotation.x = -Math.PI / 2 - 0.12;
      hood.position.set(0, hy, back.cz - back.r[(NT * 3) / 4] + 0.6);
      add(hood);
      for (const sx of [-1, 1]) {
        const p = frontPointAt(sh.shells, neckY - 2);
        const cord = shadowed(new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 15, 8), trimMat), false);
        cord.position.set(sx * 3.2, neckY - 9.5, p[2] + 0.8);
        cord.rotation.x = 0.05;
        add(cord);
      }
    }
  } else if (sh.group === 'pants') {
    for (const lg of sh.legs) {
      add(shadowed(new THREE.Mesh(ringsGeometry(lg.rings, NT), mat)));
      add(shadowed(closedCurveTube(lg.rings[0], 0.35, mat, 1)));
    }
    // ウエストのベルト部分
    const top = sh.rings[sh.rings.length - 1];
    const band = [];
    for (let k = 0; k <= 2; k++) {
      const pts = new Float32Array(NT * 3);
      for (let j = 0; j < NT; j++) {
        const r0 = Math.hypot(top[j * 3], top[j * 3 + 2]);
        const sc = (r0 + 0.3) / r0;
        pts[j * 3] = top[j * 3] * sc;
        pts[j * 3 + 1] = top[j * 3 + 1] - 3.6 + k * 1.8;
        pts[j * 3 + 2] = top[j * 3 + 2] * sc;
      }
      band.push(pts);
    }
    add(shadowed(new THREE.Mesh(ringsGeometry(band, NT), mat)));
    add(shadowed(closedCurveTube(band[2], 0.3, mat, 1)));
  } else if (sh.group === 'skirt') {
    const top = sh.rings[sh.rings.length - 1];
    add(shadowed(closedCurveTube(top, 0.6, mat, 1)));
  }
  return g;
}

function makeTarget(shape, B, front, back) {
  const g = new THREE.Group();
  for (const pts of targetRings(shape, B)) {
    g.add(closedCurveTube(pts, 0.34, front));
    const b = closedCurveTube(pts, 0.34, back);
    b.renderOrder = 5;
    g.add(b);
  }
  if (shape.sleeves) {
    for (const sl of shape.sleeves) {
      const last = sl.rings[sl.rings.length - 1];
      if (!last) continue;
      const pts = tubeRings([{ ...last, r: last.r + 0.4 }], 40)[0];
      g.add(closedCurveTube(pts, 0.32, front));
    }
  }
  return g;
}

// ---- 布の質感 -----------------------------------------------------------------------

// 継ぎ目なくくり返せる細かな凹凸（織り・編み目）。明るさの大きなむらは入れない
function weaveCanvas(name) {
  const N = 256;
  const cv = document.createElement('canvas');
  cv.width = cv.height = N;
  const cx = cv.getContext('2d');
  const img = cx.createImageData(N, N);
  // くり返せるノイズ
  const G = 32;
  const grid = Array.from({ length: G * G }, () => Math.random());
  const noise = (x, y, f) => {
    const gx = (x / N) * f;
    const gy = (y / N) * f;
    const x0 = Math.floor(gx);
    const y0 = Math.floor(gy);
    const tx = gx - x0;
    const ty = gy - y0;
    const at = (i, j) => grid[(((j % f) + f) % f) * G + (((i % f) + f) % f)];
    const sx = tx * tx * (3 - 2 * tx);
    const sy = ty * ty * (3 - 2 * ty);
    const a = at(x0, y0) + (at(x0 + 1, y0) - at(x0, y0)) * sx;
    const b = at(x0, y0 + 1) + (at(x0 + 1, y0 + 1) - at(x0, y0 + 1)) * sx;
    return a + (b - a) * sy;
  };
  const TAU = Math.PI * 2;
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      let v;
      const n = noise(x, y, 32) * 0.6 + noise(x, y, 16) * 0.4;
      if (name === 'oxford') {
        const cxl = Math.floor(x / 8) + Math.floor(y / 8);
        const warp = 0.5 + 0.5 * Math.sin((x / 8) * TAU);
        const weft = 0.5 + 0.5 * Math.sin((y / 8) * TAU);
        v = (cxl % 2 ? warp : weft) * 0.7 + n * 0.3;
      } else if (name === 'rib') {
        v = (0.5 + 0.5 * Math.sin((x / 16) * TAU)) * 0.8 + n * 0.2;
      } else if (name === 'jersey') {
        const row = Math.floor(y / 6);
        const xx = (x + (row % 2) * 4) / 8;
        v = (0.5 + 0.5 * Math.sin(xx * TAU)) * (0.6 + 0.4 * Math.sin(((y % 6) / 6) * Math.PI)) * 0.75 + n * 0.25;
      } else if (name === 'twill') {
        v = (0.5 + 0.5 * Math.sin(((x + y) / 10.666) * TAU)) * 0.7 + n * 0.3;
      } else if (name === 'wool') {
        v = (0.5 + 0.5 * Math.sin(((x + y) / 16) * TAU)) * 0.35 + noise(x, y, 32) * 0.65;
      } else if (name === 'fleece') {
        v = noise(x, y, 16) * 0.5 + noise(x, y, 32) * 0.5;
      } else {
        v = noise(x, y, 32) * 0.7 + noise(x, y, 16) * 0.3; // crepe など
      }
      const o = (y * N + x) * 4;
      const c = Math.round(255 * Math.max(0, Math.min(1, v)));
      img.data[o] = img.data[o + 1] = img.data[o + 2] = c;
      img.data[o + 3] = 255;
    }
  }
  cx.putImageData(img, 0, 0);
  return cv;
}

// ---- 光と背景 ---------------------------------------------------------------------

// 白いホリゾントに大きなソフトボックスを置いたスタジオを、映り込み（環境光）として使う
function studioEnvironment(renderer) {
  const env = new THREE.Scene();
  const geos = [];
  const mats = [];
  const box = new THREE.BoxGeometry(12, 8, 12);
  const wall = new THREE.MeshBasicMaterial({ color: 0x6a655e, side: THREE.BackSide });
  geos.push(box);
  mats.push(wall);
  const room = new THREE.Mesh(box, wall);
  room.position.y = 3;
  env.add(room);
  const panel = (w, h, pos, k, tint = 0xffffff) => {
    const pg = new THREE.PlaneGeometry(w, h);
    const pm = new THREE.MeshBasicMaterial({ color: tint });
    pm.color.multiplyScalar(k);
    geos.push(pg);
    mats.push(pm);
    const m = new THREE.Mesh(pg, pm);
    m.position.set(...pos);
    m.lookAt(0, 1.2, 0);
    env.add(m);
  };
  panel(4.5, 3.5, [-4, 3.4, 3.6], 5.2, 0xfff2e2); // 主光（左前）
  panel(3.5, 3.5, [4.6, 2.2, 2.6], 1.7, 0xeef1ff); // 補助光（右）
  panel(7, 2.5, [0, 6.8, 0], 2.4); // 天井
  panel(3, 4.5, [1.5, 2.6, -5.5], 2.2); // 背中側の輪郭光
  panel(12, 3, [0, -0.9, 3], 0.9, 0xe9e3d9); // 床からの照り返し
  const pmrem = new THREE.PMREMGenerator(renderer);
  const tex = pmrem.fromScene(env, 0.035).texture;
  pmrem.dispose();
  geos.forEach((x) => x.dispose());
  mats.forEach((x) => x.dispose());
  return tex;
}

function radialTexture(stops) {
  const cv = document.createElement('canvas');
  cv.width = cv.height = 256;
  const cx = cv.getContext('2d');
  const gr = cx.createRadialGradient(128, 128, 0, 128, 128, 128);
  stops.forEach(([o, c]) => gr.addColorStop(o, c));
  cx.fillStyle = gr;
  cx.fillRect(0, 0, 256, 256);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function disposeGroup(obj) {
  obj?.traverse?.((o) => o.geometry?.dispose?.());
  obj?.parent?.remove(obj);
}

// ---- 表示 ---------------------------------------------------------------------------

export function mountFit3D(container, opts, hooks = {}) {
  if (!THREE) return null;
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'default' });
  } catch {
    return null;
  }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setClearColor(0x000000, 0);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.AgXToneMapping ?? THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.12;
  renderer.domElement.setAttribute('role', 'img');
  renderer.domElement.setAttribute('aria-label', '3Dの着用イメージ。ドラッグで回転、2本指で拡大できます');
  container.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  const envTex = studioEnvironment(renderer);
  scene.environment = envTex;
  scene.environmentIntensity = 0.85;
  const camera = new THREE.PerspectiveCamera(26, 1, 5, 6000);
  const key = new THREE.DirectionalLight(0xfff4e8, 2.4);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  key.shadow.bias = -0.0004;
  key.shadow.normalBias = 0.35;
  const rim = new THREE.DirectionalLight(0xe8eeff, 0.9);
  scene.add(key, key.target, rim);

  const floor = new THREE.Mesh(new THREE.PlaneGeometry(4000, 4000), new THREE.ShadowMaterial({ opacity: 0.12 }));
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  floor.renderOrder = 2;
  const contactTex = radialTexture([[0, 'rgba(40,32,24,0.42)'], [0.45, 'rgba(40,32,24,0.16)'], [1, 'rgba(40,32,24,0)']]);
  const contact = new THREE.Mesh(new THREE.CircleGeometry(1, 64), new THREE.MeshBasicMaterial({ map: contactTex, transparent: true, depthWrite: false, toneMapped: false }));
  contact.rotation.x = -Math.PI / 2;
  contact.position.y = 0.05;
  contact.renderOrder = 1;
  scene.add(contact, floor);

  const turntable = new THREE.Group(); // 回すのは人形（光と床の影の向きはそのまま）
  scene.add(turntable);

  const bodyMat = new THREE.MeshPhysicalMaterial({ color: 0xcfc8bd, roughness: 0.5, clearcoat: 0.3, clearcoatRoughness: 0.42 });
  const shoeMats = {
    upper: new THREE.MeshStandardMaterial({ color: 0xf1eee8, roughness: 0.82 }),
    sole: new THREE.MeshStandardMaterial({ color: 0xd9d4cc, roughness: 0.9 }),
    pumps: new THREE.MeshPhysicalMaterial({ color: 0x1d1b1a, roughness: 0.32, clearcoat: 0.8, clearcoatRoughness: 0.2 }),
  };
  const tapeMat = new THREE.MeshBasicMaterial({ color: 0xf2c230, toneMapped: false });
  const tapeBack = new THREE.MeshBasicMaterial({ color: 0xf2c230, transparent: true, opacity: 0.32, depthTest: false, depthWrite: false, toneMapped: false });

  // 布の質感：細かな織り目を、色の下地（ほんのり）と凹凸の両方に使う
  const fabricCache = new Map();
  function fabric(name) {
    if (fabricCache.has(name)) return fabricCache.get(name);
    const cv = weaveCanvas(name);
    const bump = new THREE.CanvasTexture(cv);
    bump.wrapS = bump.wrapT = THREE.RepeatWrapping;
    bump.colorSpace = THREE.NoColorSpace;
    const light = document.createElement('canvas');
    light.width = light.height = cv.width;
    const c2 = light.getContext('2d');
    c2.fillStyle = '#fff';
    c2.fillRect(0, 0, light.width, light.height);
    c2.globalAlpha = 0.14;
    c2.drawImage(cv, 0, 0);
    const map = new THREE.CanvasTexture(light);
    map.wrapS = map.wrapT = THREE.RepeatWrapping;
    map.colorSpace = THREE.SRGBColorSpace;
    map.anisotropy = 4;
    const entry = { map, bump };
    fabricCache.set(name, entry);
    return entry;
  }
  // 服ごとの布（着せる服と、合わせる服）
  const newCloth = () => new THREE.MeshPhysicalMaterial({
    color: 0xeeece7, roughness: 0.9, sheen: 0.6, sheenRoughness: 0.7, sheenColor: new THREE.Color(0.55, 0.55, 0.55), side: THREE.DoubleSide,
  });
  const newTrim = () => new THREE.MeshPhysicalMaterial({ color: 0xeeece7, roughness: 0.55, sheen: 0.3, side: THREE.DoubleSide });
  const mats = [{ cloth: newCloth(), trim: newTrim(), fabric: '' }, { cloth: newCloth(), trim: newTrim(), fabric: '' }];
  const innerMat = new THREE.MeshStandardMaterial({ color: 0x2b2927, roughness: 1, envMapIntensity: 0.25, side: THREE.DoubleSide });
  function dress(set, kind, color) {
    const name = KINDS[kind]?.fabric || 'jersey';
    if (set.fabric !== name) {
      const e = fabric(name);
      set.cloth.map = e.map;
      set.cloth.bumpMap = e.bump;
      set.cloth.bumpScale = 0.3;
      set.cloth.needsUpdate = true;
      set.fabric = name;
    }
    set.cloth.color.set(color || '#EEECE7');
    set.trim.color.set(color || '#EEECE7').multiplyScalar(0.82);
  }

  let parts = { body: null, cloth: null, partner: null, target: null };
  let lastGeo = '';
  let H = 170;
  let lift = 0;
  let yaw = VIEWS.diag;
  let yawTo = yaw;
  let pitch = 0;
  let zoom = 1;
  let needs = true;
  let raf = 0;
  let lastKey = '';
  let current = opts;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

  function place() {
    const top = H + lift;
    const dist = top * 2.55 * zoom;
    const ty = top * 0.5 + (1 - zoom) * top * 0.12;
    camera.position.set(0, ty + top * (0.05 + pitch), dist);
    camera.lookAt(0, ty, 0);
    camera.near = dist * 0.2;
    camera.far = dist * 4;
    camera.updateProjectionMatrix();
    turntable.rotation.y = yaw;
    key.position.set(-top * 0.75, top * 2.8, top * 1.5);
    key.target.position.set(0, top * 0.45, 0);
    const sc = key.shadow.camera;
    sc.left = -top * 0.6;
    sc.right = top * 0.6;
    sc.top = top * 0.75;
    sc.bottom = -top * 0.6;
    sc.near = top * 0.5;
    sc.far = top * 5;
    sc.updateProjectionMatrix();
    rim.position.set(top * 1.1, top * 1.3, -top * 1.4);
    contact.scale.set(top * 0.3, top * 0.22, 1);
    needs = true;
  }

  function build(o) {
    current = o;
    const shoes = SHOES[o.shoes] ? o.shoes : 'none';
    const cfg = SHOES[shoes];
    const B = bodyModel(o.profile);
    const S = body3D(B);
    H = B.H;
    lift = cfg.lift;
    const bodyKey = JSON.stringify([o.profile, shoes]);
    if (bodyKey !== lastKey || !parts.body) {
      disposeGroup(parts.body);
      parts.body = makeBody(S, bodyMat, shoes, shoeMats);
      parts.body.position.y = lift;
      turntable.add(parts.body);
      lastKey = bodyKey;
    }
    const pt = o.partner || null;
    dress(mats[0], o.kind, o.color);
    if (pt) dress(mats[1], pt.kind, pt.color);
    // 形が変わらない操作（色だけ）は、作り直さずに色だけ変える
    const geoKey = JSON.stringify([bodyKey, o.kind, o.measures, o.line, pt && [pt.kind, pt.measures, pt.line], !!o.tuck, o.showTarget && o.target]);
    if (geoKey === lastGeo && parts.cloth) {
      needs = true;
      return;
    }
    lastGeo = geoKey;
    disposeGroup(parts.cloth);
    disposeGroup(parts.partner);
    disposeGroup(parts.target);
    parts.partner = null;
    parts.target = null;
    const env = { floor: -lift, hemFloor: cfg.hemFloor };
    const main = { kind: o.kind, m: o.measures, line: o.line };
    const partner = pt ? { kind: pt.kind, m: pt.measures, line: pt.line || null } : null;
    const out = outfitShapes(main, partner, { tuck: !!o.tuck }, B, S, env);
    parts.cloth = makeGarment(out.main, mats[0].cloth, mats[0].trim, S, o.kind, innerMat);
    parts.cloth.position.y = lift;
    turntable.add(parts.cloth);
    if (out.partner) {
      parts.partner = makeGarment(out.partner, mats[1].cloth, mats[1].trim, S, pt.kind, innerMat);
      parts.partner.position.y = lift;
      turntable.add(parts.partner);
    }
    if (o.showTarget && o.target) {
      const tShape = outfitShapes({ ...main, m: { ...o.measures, ...o.target } }, partner, { tuck: !!o.tuck }, B, S, env).main;
      parts.target = makeTarget(tShape, B, tapeMat, tapeBack);
      parts.target.position.y = lift;
      turntable.add(parts.target);
    }
    place();
  }

  function size() {
    const w = container.clientWidth || 360;
    const h = container.clientHeight || 520;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    needs = true;
  }

  function loop() {
    raf = requestAnimationFrame(loop);
    if (Math.abs(yawTo - yaw) > 0.002) {
      yaw += (yawTo - yaw) * (reduce ? 1 : 0.16);
      turntable.rotation.y = yaw;
      needs = true;
    }
    if (!needs) return;
    needs = false;
    renderer.render(scene, camera);
  }

  // 操作：ドラッグで回転、上下で目線、2本指で拡大、ダブルタップで元に戻す
  const pts = new Map();
  let pinch0 = null;
  const el = renderer.domElement;
  el.style.touchAction = 'none';
  el.addEventListener('pointerdown', (e) => {
    el.setPointerCapture(e.pointerId);
    pts.set(e.pointerId, [e.clientX, e.clientY]);
  });
  el.addEventListener('pointermove', (e) => {
    if (!pts.has(e.pointerId)) return;
    const [px, py] = pts.get(e.pointerId);
    pts.set(e.pointerId, [e.clientX, e.clientY]);
    if (pts.size === 2) {
      const [a, b] = [...pts.values()];
      const d = Math.hypot(a[0] - b[0], a[1] - b[1]);
      if (pinch0) zoom = Math.max(0.45, Math.min(1.4, zoom * (pinch0 / d)));
      pinch0 = d;
    } else {
      const dx = e.clientX - px;
      if (Math.abs(dx) > 0.5) hooks.onView?.(null);
      yaw += dx * 0.009;
      yawTo = yaw;
      pitch = Math.max(-0.1, Math.min(0.3, pitch + (e.clientY - py) * 0.0012));
    }
    place();
  });
  const up = (e) => {
    pts.delete(e.pointerId);
    if (pts.size < 2) pinch0 = null;
  };
  el.addEventListener('pointerup', up);
  el.addEventListener('pointercancel', up);
  el.addEventListener('wheel', (e) => {
    e.preventDefault();
    zoom = Math.max(0.45, Math.min(1.4, zoom * (1 + e.deltaY * 0.001)));
    place();
  }, { passive: false });
  el.addEventListener('dblclick', () => {
    yawTo = VIEWS.diag;
    pitch = 0;
    zoom = 1;
    hooks.onView?.('diag');
    place();
  });

  const ro = new ResizeObserver(size);
  ro.observe(container);
  size();
  build(opts);
  if (!reduce) {
    yaw = VIEWS.diag - 0.9;
    turntable.rotation.y = yaw;
  }
  loop();

  return {
    update(o) { build(o); },
    view(name) {
      if (!(name in VIEWS)) return;
      // いまの向きから近い回り方で回す
      let target = VIEWS[name];
      while (target - yaw > Math.PI) target -= Math.PI * 2;
      while (target - yaw < -Math.PI) target += Math.PI * 2;
      yawTo = target;
      if (reduce) yaw = target;
      needs = true;
    },
    reset() { yawTo = VIEWS.diag; pitch = 0; zoom = 1; place(); },
    snapshot() { renderer.render(scene, camera); return renderer.domElement.toDataURL('image/png'); },
    get options() { return current; },
    dispose() {
      cancelAnimationFrame(raf);
      ro.disconnect();
      disposeGroup(parts.body);
      disposeGroup(parts.cloth);
      disposeGroup(parts.partner);
      disposeGroup(parts.target);
      floor.geometry.dispose();
      contact.geometry.dispose();
      contactTex.dispose();
      envTex.dispose();
      for (const e of fabricCache.values()) {
        e.map?.dispose();
        e.bump?.dispose();
      }
      const clothes = mats.flatMap((m) => [m.cloth, m.trim]);
      [bodyMat, ...clothes, innerMat, tapeMat, tapeBack, floor.material, contact.material, ...Object.values(shoeMats)].forEach((m) => m.dispose());
      renderer.dispose();
      renderer.domElement.remove();
    },
  };
}

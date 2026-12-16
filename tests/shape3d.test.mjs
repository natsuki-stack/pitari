// 3D の体と服の形の計算（js/shape3d.js）と、身長・体重からの体型の推定（js/figure2d.js の bodyModel）
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bodyModel } from '../js/figure2d.js';
import { body3D, bodyRing, garmentShape, perimeter, targetRings, NT } from '../js/shape3d.js';
import { groupOf } from '../js/parts.js';
import { judge } from '../js/match.js';
import { parseChart } from '../js/parse.js';

const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg}: ${a.toFixed(2)} と ${b.toFixed(2)} の差が ${tol} を超えています`);

const PROFILES = [
  { gender: 'men', height: 172 },
  { gender: 'women', height: 158, weight: 52 },
  { gender: 'men', height: 182, weight: 92 },
  { gender: 'none', height: 165, bust: 88, waist: 70, hip: 94, shoulder: 41 },
];

test('体重から体の太さを推定する（重いほど太く、採寸値があればそれを使う）', () => {
  const base = bodyModel({ gender: 'men', height: 172 });
  const heavy = bodyModel({ gender: 'men', height: 172, weight: 85 });
  const light = bodyModel({ gender: 'men', height: 172, weight: 55 });
  for (const k of ['bust', 'waist', 'hip']) {
    assert.ok(heavy[k] > base[k] && base[k] > light[k], k);
  }
  assert.ok(heavy.waist / base.waist > heavy.bust / base.bust, 'ウエストは体重の影響が大きい');
  const given = bodyModel({ gender: 'men', height: 172, weight: 85, bust: 95 });
  assert.equal(given.bust, 95);
  assert.deepEqual(given.estimated, ['shoulder', 'waist', 'hip', 'inseam']);
  assert.equal(given.basis, 'height-weight');
  assert.equal(bodyModel({}).basis, 'standard');
});

test('3D の体：胸・ウエスト・ヒップの高さの一周が、採寸値（または推定値）と一致する', () => {
  for (const p of PROFILES) {
    const B = bodyModel(p);
    const S = body3D(B);
    near(perimeter(S.torso(B.y.bust).r), B.bust, 0.3, `${JSON.stringify(p)} 胸`);
    near(perimeter(S.torso(B.y.waist).r), B.waist, 0.3, `${JSON.stringify(p)} ウエスト`);
    near(perimeter(S.torso(B.y.hip).r), B.hip, 0.3, `${JSON.stringify(p)} ヒップ`);
  }
});

test('3D の体：女性の断面は胸の前がふくらみ、お尻は後ろへ出る', () => {
  const B = bodyModel({ gender: 'women', height: 160 });
  const S = body3D(B);
  const bust = S.torso(B.y.bust);
  const front = bust.cz + bust.r[NT / 4];
  const back = -(bust.cz - bust.r[(NT * 3) / 4]);
  assert.ok(front > back, '胸の前');
  const hip = S.torso(B.y.hip);
  assert.ok(hip.r[(NT * 3) / 4] > hip.r[NT / 4], 'お尻の後ろ');
});

for (const p of PROFILES) {
  test(`服の形：一周の長さが実寸どおり、体にめり込まない（${JSON.stringify(p)}）`, () => {
    const B = bodyModel(p);
    const S = body3D(B);
    const shirt = garmentShape('shirt', { length: 75, width: 56, shoulder: 46, sleeve: 60 }, B, S, null);
    for (const sh of shirt.shells) {
      const b = bodyRing(S, sh.y);
      for (let j = 0; j < NT; j++) {
        const a = (j / NT) * Math.PI * 2;
        const gap = sh.r[j] - b.r[j] + (sh.cz - b.cz) * Math.sin(a);
        assert.ok(gap > -0.01, `シャツが ${sh.y.toFixed(1)}cm の高さで体にめり込んでいます`);
      }
      if (sh.state === 'loose') near(perimeter(sh.r), 112, 112 * 0.012, `シャツ ${sh.y.toFixed(1)}cm`);
    }
    const pants = garmentShape('pants', { waist: 80, hip: 104, rise: 29, inseam: 74, thigh: 33, hem: 21 }, B, S, null);
    for (const lg of pants.legs) {
      const th = lg.shells.find((s) => Math.abs(s.y - (B.y.crotch - 3)) < 0.6);
      if (th.state === 'loose') near(perimeter(th.r), 66, 1.2, 'わたり');
      for (const s of lg.shells) assert.ok(Math.min(...s.r) > S.leg(s.y).r, '脚にめり込まない');
    }
    for (const hs of pants.shells) for (let j = 0; j < NT; j++) assert.ok(hs.r[j] >= hs.rb[j] - 1e-6, '腰まわりが体を覆う');
  });
}

test('服の形：大きい服は布が余ってひだになり、小さい服は体に沿う', () => {
  const B = bodyModel({ gender: 'men', height: 172 });
  const S = body3D(B);
  const big = garmentShape('tshirt', { length: 72, width: 64, shoulder: 58, sleeve: 24 }, B, S, null);
  const small = garmentShape('tshirt', { length: 66, width: 44, shoulder: 40, sleeve: 19 }, B, S, null);
  const at = (sh, yy) => sh.shells.find((s) => Math.abs(s.y - yy) < 0.6);
  assert.equal(at(big, B.y.waist).state, 'loose');
  assert.equal(at(small, B.y.bust).state, 'tight');
  // 余った布の分だけ、体から離れる
  const away = (sh, yy) => Math.max(...at(sh, yy).r.map((v, j) => v - at(sh, yy).rb[j]));
  assert.ok(away(big, B.y.waist) > away(small, B.y.waist) + 2);
});

test('パンツの裾：長いと床でたまり、パンプスで持ち上がるとたまらない', () => {
  const B = bodyModel({ gender: 'women', height: 158 });
  const S = body3D(B);
  const m = { waist: 66, hip: 92, rise: 27, inseam: B.inseam + 6, thigh: 30, hem: 22 };
  const bare = garmentShape('pants', m, B, S, null, { hemFloor: 0.6 });
  assert.ok(bare.excessLen > 5);
  near(bare.hemY, 0.6, 0.01, '裾は床で止まる');
  const pumps = garmentShape('pants', m, B, S, null, { hemFloor: -2.5 });
  assert.ok(pumps.excessLen < bare.excessLen);
});

test('スカート：A ラインは裾が広がり、I ラインはまっすぐ', () => {
  const B = bodyModel({ gender: 'women', height: 158 });
  const S = body3D(B);
  const m = { waist: 66, hip: 94, total: 70 };
  const hemP = (line) => {
    const sh = garmentShape('skirt', m, B, S, line);
    return perimeter(sh.shells[sh.shells.length - 1].r);
  };
  assert.ok(hemP('A') > hemP(null) && hemP(null) > hemP('I'));
  near(hemP('A'), 94 * 1.55, 2, 'A ラインの裾');
});

test('目標のサイズの輪：服の種類ごとに必要な高さで作る', () => {
  const B = bodyModel({ gender: 'men', height: 172 });
  const S = body3D(B);
  assert.equal(targetRings(garmentShape('shirt', { length: 74, width: 55, shoulder: 46, sleeve: 60 }, B, S, null), B).length, 2);
  assert.equal(targetRings(garmentShape('pants', { waist: 80, hip: 100, rise: 28, inseam: 75, thigh: 32, hem: 20 }, B, S, null), B).length, 6);
});

test('判定：基準の服がなくても、身長と体重があれば推定で「目安」を出す', () => {
  const chart = parseChart('サイズ ウエスト ヒップ 総丈\nS 64 92 70\nM 68 96 72\nL 72 100 74', 'skirt');
  const none = judge({ chart, kind: 'skirt', refs: [], profile: {} });
  assert.equal(none.ok, false);
  assert.equal(none.reason, 'no-basis');
  const est = judge({ chart, kind: 'skirt', refs: [], profile: { gender: 'women', height: 160, weight: 52 } });
  assert.equal(est.ok, true);
  assert.equal(est.estimatedBody, true);
  assert.equal(est.lowConfidence, true);
  assert.ok(est.notes.some((n) => n.text.includes('身長・体重から推定')));
  const measured = judge({ chart, kind: 'skirt', refs: [], profile: { gender: 'women', height: 160, waist: 66, hip: 92, shoulder: 38, bust: 82, inseam: 72 } });
  assert.equal(measured.estimatedBody, false);
});

// ---- 上下を一緒に着せる（重ね着） -------------------------------------------------------
import { outfitShapes, outerRingOf } from '../js/shape3d.js';
import { renderFit2D } from '../js/figure2d.js';

const SIN = (j) => Math.sin((j / NT) * Math.PI * 2);
// 外側の服の断面が、内側の服の外側（ベルトの厚み込み）より常に外にあるか。いちばん小さいすき間を返す
function minGap(outerShells, inner, yLo, yHi) {
  let worst = Infinity;
  for (const sh of outerShells) {
    if (sh.y < yLo || sh.y > yHi) continue;
    const u = outerRingOf(inner, sh.y);
    if (!u) continue;
    for (let j = 0; j < NT; j++) worst = Math.min(worst, sh.r[j] - (u.r[j] + (u.cz - sh.cz) * SIN(j)));
  }
  return worst;
}
const OUTFITS = [
  ['shirt', { length: 75, width: 56, shoulder: 46, sleeve: 60 }, 'pants', { waist: 78, hip: 98, rise: 28, inseam: 72, thigh: 31, hem: 18 }],
  ['tshirt', { length: 68, width: 52, shoulder: 45, sleeve: 20 }, 'skirt', { waist: 66, hip: 96, total: 70 }],
  ['coat', { length: 105, width: 60, shoulder: 47, sleeve: 61 }, 'pants', { waist: 78, hip: 104, rise: 29, inseam: 72, thigh: 33.5, hem: 23 }],
  ['knit', { length: 62, width: 50, shoulder: 42, sleeve: 58 }, 'skirt', { waist: 66, hip: 100, total: 75 }],
];

for (const p of PROFILES.slice(0, 2)) {
  test(`上下を一緒に着せる：裾を出すと、トップスが下の服の外側にある（${JSON.stringify(p)}）`, () => {
    const B = bodyModel(p);
    const S = body3D(B);
    for (const [tk, tm, bk, bm] of OUTFITS) {
      const o = outfitShapes({ kind: tk, m: tm, line: null }, { kind: bk, m: bm, line: null }, { tuck: false }, B, S, {});
      assert.equal(o.tucked, false);
      assert.equal(o.main.group, 'tops', `${tk}+${bk}：main はトップスのまま`);
      assert.equal(o.partner.group, groupOf(bk));
      const gap = minGap(o.main.shells, o.partner, o.main.hemY, o.partner.waistY + 1);
      assert.ok(gap >= 0.5, `${tk}+${bk}：めり込み（すき間 ${gap.toFixed(2)}cm）`);
    }
  });

  test(`上下を一緒に着せる：裾を入れると、下の服がトップスの裾を包む（${JSON.stringify(p)}）`, () => {
    const B = bodyModel(p);
    const S = body3D(B);
    for (const [tk, tm, bk, bm] of OUTFITS) {
      // 下の服を「着せる服」、トップスを「合わせる服」にしても同じ形になる
      const o = outfitShapes({ kind: bk, m: bm, line: null }, { kind: tk, m: tm, line: null }, { tuck: true }, B, S, {});
      const top = o.partner;
      const bottom = o.main;
      if (tk === 'coat') {
        assert.equal(o.tucked, false, 'コートは裾を入れない');
        continue;
      }
      assert.equal(o.tucked, true, `${tk}+${bk}`);
      assert.ok(top.hemY < bottom.waistY && top.tucked, '裾はウエストより下（下の服の中）');
      const gap = minGap(bottom.shells, top, top.hemY, top.tuckY + 0.4);
      assert.ok(gap >= 0.5, `${tk}+${bk}：入れた裾が下の服から出ている（すき間 ${gap.toFixed(2)}cm）`);
    }
  });
}

test('上下を一緒に着せる：組み合わせられない服（ワンピース・トップス同士）は1着だけ', () => {
  const B = bodyModel({ gender: 'women', height: 160 });
  const S = body3D(B);
  const dress = outfitShapes({ kind: 'onepiece', m: { length: 110, width: 50 }, line: null }, { kind: 'pants', m: {}, line: null }, {}, B, S, {});
  assert.equal(dress.partner, null);
  const tops = outfitShapes({ kind: 'shirt', m: {}, line: null }, { kind: 'coat', m: {}, line: null }, {}, B, S, {});
  assert.equal(tops.partner, null);
});

test('2D：上下を重ねると服を塗りつぶし、裾を入れたときは下の服をあとに描く', () => {
  const base = { profile: { gender: 'men', height: 172 }, kind: 'shirt', measures: { length: 75, width: 56, shoulder: 46, sleeve: 60 }, line: null };
  const partner = { kind: 'pants', measures: { waist: 78, hip: 98, rise: 28, inseam: 72 }, line: null };
  const order = (svg) => [...svg.matchAll(/class="(f2-cand|f2-part)"/g)].map((m) => m[1]);
  const out = renderFit2D({ ...base, partner, tuck: false });
  assert.match(out, /class="layered"/);
  assert.deepEqual(order(out), ['f2-part', 'f2-cand'], '裾を出す：パンツ → シャツ');
  const tucked = renderFit2D({ ...base, partner, tuck: true });
  assert.deepEqual(order(tucked), ['f2-cand', 'f2-part'], '裾を入れる：シャツ → パンツ');
  const single = renderFit2D(base);
  assert.doesNotMatch(single, /layered/);
  // 名前に記号が入っていても、図の説明（aria-label）が壊れない
  assert.match(renderFit2D({ ...base, label: '"A"<b>' }), /aria-label="&quot;A&quot;&lt;b&gt;"/);
});

// 照合・シルエット・ラインのテスト（設計書 8章・9章）
import test from 'node:test';
import assert from 'node:assert/strict';
import { judge, computeTarget, linePreset, verdictOf, bodyTarget, pickReferences, referenceFromChart, sizeMeasures } from '../js/match.js';
import { parseChart } from '../js/parse.js';
import { fmtDiff, phrase } from '../js/parts.js';

const shirtChart = parseChart('サイズ\t着丈\t身幅\t肩幅\t袖丈\nS\t73\t53\t44\t59\nM\t75\t56\t46\t60\nL\t77\t59\t48\t61', 'shirt');
const oxford = { id: 'r1', kind: 'shirt', fit: 1, rating: 3, measures: { length: 72, width: 56, shoulder: 46, sleeve: 60 } };
const score = (res, label) => res.sizes.find((s) => s.label === label).score;

test('設計書 8-7 の計算例：ふつうなら S82・M97・L75', () => {
  const r = judge({ chart: shirtChart, kind: 'shirt', refs: [oxford] });
  assert.equal(r.ok, true);
  assert.equal(score(r, 'S'), 82);
  assert.equal(score(r, 'M'), 97);
  assert.equal(score(r, 'L'), 75);
  assert.equal(r.best.label, 'M');
  assert.equal(r.verdict.name, 'ぴったり');
  assert.equal(r.comment.text.startsWith('Mが一番近いです。着丈が3cm長め、ほかはほぼ同じです。'), true);
  assert.equal(r.basis, 'reference');
});

test('設計書 8-7 の計算例：オーバーなら L が77点で一番近く、ひとつ上も案内する', () => {
  const r = judge({ chart: shirtChart, kind: 'shirt', refs: [oxford], settings: { fit: 3 } });
  assert.equal(score(r, 'S'), 32);
  assert.equal(score(r, 'M'), 50);
  assert.equal(score(r, 'L'), 77);
  assert.equal(r.best.label, 'L');
  assert.match(r.comment.text, /肩幅が3cm小さめ、身幅が3cm小さめです。/);
  assert.match(r.comment.extra, /ひとつ上のサイズ/);
});

test('丈の調整：長めにすると着丈の目標が4cm伸びる', () => {
  const t0 = computeTarget({ refs: [oxford], kind: 'shirt', settings: {} });
  const t1 = computeTarget({ refs: [oxford], kind: 'shirt', settings: { length: 1 } });
  assert.equal(t1.length - t0.length, 4);
});

test('ライン：Yラインはトップスをゆったりに、Aラインはジャスト＋短めに', () => {
  assert.deepEqual(linePreset('Y', 'shirt'), { fit: 2, length: 0 });
  assert.deepEqual(linePreset('A', 'tshirt'), { fit: 0, length: -1 });
  assert.deepEqual(linePreset('I', 'coat'), { fit: 1, length: 1 });
  assert.deepEqual(linePreset('A', 'pants'), { fit: 2, length: 0 });
  assert.deepEqual(linePreset('Y', 'pants'), { fit: 0, length: 0 });
});

test('ライン：パンツの形（Aはワイド、Yはテーパード）', () => {
  const slacks = { id: 'p', kind: 'pants', fit: 1, rating: 3, measures: { waist: 78, hip: 98, rise: 28, inseam: 72, thigh: 31, hem: 18 } };
  const a = computeTarget({ refs: [slacks], kind: 'pants', settings: { line: 'A', ...linePreset('A', 'pants') } });
  const y = computeTarget({ refs: [slacks], kind: 'pants', settings: { line: 'Y', ...linePreset('Y', 'pants') } });
  // A：ゆったり（1段で わたり+2、裾+1.5）＋形（わたり+2、裾+4）
  assert.equal(a.thigh, 31 + 2 + 2);
  assert.equal(a.hem, 18 + 1.5 + 4);
  // Y：ジャスト（1段で わたり-2、裾-1.5）＋形（わたり-1、裾-2）
  assert.equal(y.thigh, 31 - 2 - 1);
  assert.equal(y.hem, 18 - 1.5 - 2);
  assert.equal(a.waist, 78);
  assert.equal(y.waist, 78);
});

test('ラインを選ぶと結果に合わせ方のアドバイスがつく', () => {
  const r = judge({ chart: shirtChart, kind: 'shirt', refs: [oxford], settings: { line: 'Y', ...linePreset('Y', 'shirt') } });
  assert.match(r.lineAdvice, /ボトムスは細身/);
});

test('複数の基準の服はお気に入り度で重みをつける', () => {
  const a = { id: 'a', kind: 'shirt', fit: 1, rating: 3, measures: { length: 70 } };
  const b = { id: 'b', kind: 'shirt', fit: 1, rating: 1, measures: { length: 80 } };
  const t = computeTarget({ refs: [a, b], kind: 'shirt', settings: {} });
  assert.ok(Math.abs(t.length - (70 * 1 + 80 * 0.4) / 1.4) < 1e-9);
});

test('基準の服のサイズ感が違っても、着たいサイズ感にそろえてから合わせる', () => {
  const just = { id: 'j', kind: 'tshirt', fit: 0, rating: 3, measures: { width: 50 } };
  const over = { id: 'o', kind: 'tshirt', fit: 3, rating: 3, measures: { width: 59 } };
  const t = computeTarget({ refs: [just, over], kind: 'tshirt', settings: { fit: 1 } });
  assert.equal(t.width, 53); // 50+3 と 59-6 の平均
});

test('同じ種類がなければ近い種類と比べる', () => {
  const p = pickReferences([oxford], 'tshirt');
  assert.equal(p.basis, 'approx');
  assert.equal(p.nearKind, 'shirt');
});

test('半袖と長袖は袖を比べない', () => {
  const tee = parseChart('サイズ\t着丈\t身幅\t肩幅\t袖丈\nM\t70\t55\t46\t21', 'tshirt');
  const r = judge({ chart: tee, kind: 'tshirt', refs: [oxford] });
  assert.ok(r.notes.some((n) => n.text.includes('半袖と長袖')));
  assert.ok(!r.best.diffs.some((d) => d.key === 'yuki' || d.key === 'sleeve'));
});

test('裄丈の表と、肩幅＋袖丈の基準の服を比べられる', () => {
  const c = parseChart('サイズ\t着丈\t身幅\t肩幅\t裄丈\nM\t72\t56\t46\t83', 'shirt');
  const r = judge({ chart: c, kind: 'shirt', refs: [oxford] });
  const yuki = r.best.diffs.find((d) => d.key === 'yuki');
  assert.equal(yuki.d, 0);
});

test('基準の服がなければ、からだのサイズから計算する', () => {
  const profile = { gender: 'men', height: 172, bust: 90, shoulder: 44 };
  const t = bodyTarget(profile, 'shirt', 1);
  assert.equal(t.width, 52);
  assert.equal(t.shoulder, 45);
  const r = judge({ chart: shirtChart, kind: 'shirt', refs: [], profile });
  assert.equal(r.basis, 'body');
  assert.equal(r.ok, true);
  assert.ok(r.notes.some((n) => n.text.includes('からだのサイズ')));
});

test('何も基準がなければ判定できない理由を返す', () => {
  const r = judge({ chart: shirtChart, kind: 'shirt', refs: [], profile: {} });
  assert.equal(r.ok, false);
  assert.equal(r.reason, 'no-basis');
});

test('比べられる部位が少ないと「目安」にする', () => {
  const c = parseChart('サイズ\t着丈\nM\t72\nL\t74', 'shirt');
  const r = judge({ chart: c, kind: 'shirt', refs: [oxford] });
  assert.equal(r.lowConfidence, true);
});

test('点差が3点以内なら2番目も案内する', () => {
  const c = parseChart('サイズ\t着丈\t身幅\nM\t70\t55\nL\t74\t57', 'shirt');
  const r = judge({ chart: c, kind: 'shirt', refs: [{ id: 'x', kind: 'shirt', fit: 1, rating: 3, measures: { length: 72, width: 56 } }] });
  assert.ok(Math.abs(r.sizes[0].score - r.sizes[1].score) <= 3);
  assert.ok(r.comment.tie.length > 0);
});

test('判定の言葉', () => {
  assert.equal(verdictOf(90).name, 'ぴったり');
  assert.equal(verdictOf(89).name, 'ほぼ合う');
  assert.equal(verdictOf(75).name, 'ほぼ合う');
  assert.equal(verdictOf(74).name, '差がある');
  assert.equal(verdictOf(54).name, '合わない');
});

test('表示の小さな部品', () => {
  assert.equal(fmtDiff(3), '+3');
  assert.equal(fmtDiff(-1.5), '−1.5');
  assert.equal(fmtDiff(0.02), '±0');
  assert.equal(phrase('length', 3), '着丈が3cm長め');
  assert.equal(phrase('waist', -2), 'ウエストが2cmきつめ');
  assert.equal(phrase('hem', 1.5), '裾幅が1.5cm太め');
});

test('買ったサイズから基準の服の実寸を作る', () => {
  const m = referenceFromChart(shirtChart, 1, 'shirt');
  assert.deepEqual(m, { length: 75, width: 56, shoulder: 46, sleeve: 60 });
  const all = sizeMeasures(shirtChart, 1);
  assert.equal(all.yuki, 83);
});

test('判定の記録で選んだ基準の服：同じ種類 → 近い種類の順に選び、比べられない種類は null', async () => {
  const { comparableRefIds } = await import('../js/match.js');
  const refs = [
    { id: 'j', kind: 'jacket' }, { id: 'k', kind: 'knit' }, { id: 'k2', kind: 'knit' }, { id: 'p', kind: 'pants' },
  ];
  assert.deepEqual(comparableRefIds(refs, 'jacket', ['j', 'k']), ['j'], '同じ種類があればそれだけ');
  assert.deepEqual(comparableRefIds(refs, 'knit', ['j', 'k', 'k2']), ['k', 'k2'], '同じ種類が複数なら全部');
  assert.deepEqual(comparableRefIds(refs, 'coat', ['j', 'k']), ['j'], 'コート → 近い種類のジャケット');
  assert.deepEqual(comparableRefIds(refs, 'shirt', ['j', 'k']), ['k'], 'シャツ → 近い種類の順（Tシャツ・ニット・ジャケット）でニット');
  assert.equal(comparableRefIds(refs, 'pants', ['j', 'k']), null, 'パンツはトップスと比べない');
  assert.equal(comparableRefIds(refs, 'hoodie', ['j']), null, 'パーカーとジャケットは近い種類ではない');
  assert.deepEqual(comparableRefIds(refs, 'pants', ['p', 'gone']), ['p'], '消えた服の id は無視');
  assert.equal(comparableRefIds(refs, 'knit', []), null);
});

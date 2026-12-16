// サイズ表の読み取りのテスト（設計書 7章）：node --test tests/
import test from 'node:test';
import assert from 'node:assert/strict';
import { parseChart, toggleConversion, emptyChart, chartShape, num, partOf, mentionsPart, normalize } from '../js/parse.js';

const T = (text, kind = 'shirt') => parseChart(text, kind);

test('01 タブ区切り・サイズが縦（いちばん多い形）', () => {
  const r = T('サイズ\t着丈\t身幅\t肩幅\t袖丈\nS\t73\t53\t44\t59\nM\t75\t56\t46\t60\nL\t77\t59\t48\t61');
  assert.equal(r.ok, true);
  assert.equal(r.format, 'V');
  assert.deepEqual(r.sizes, ['S', 'M', 'L']);
  assert.deepEqual(r.rows.length, [73, 75, 77]);
  assert.deepEqual(r.rows.width, [53, 56, 59]);
  assert.deepEqual(r.rows.shoulder, [44, 46, 48]);
  assert.deepEqual(r.rows.sleeve, [59, 60, 61]);
  assert.equal(r.notes.length, 0);
});

test('02 空白区切り（スクショの文字認識）', () => {
  const r = T('サイズ 着丈 身幅 肩幅 袖丈\nS 73 53 44 59\nM 75 56 46 60\nL 77 59 48 61');
  assert.deepEqual(r.sizes, ['S', 'M', 'L']);
  assert.deepEqual(r.rows.width, [53, 56, 59]);
});

test('03 サイズが横に並ぶ表', () => {
  const r = T('サイズ\tXS\tS\tM\tL\tXL\n着丈\t64\t67\t70\t73\t76\n身幅\t47.5\t50\t52.5\t55\t57.5\n袖丈\t19\t20\t21\t22\t23', 'tshirt');
  assert.equal(r.format, 'H');
  assert.deepEqual(r.sizes, ['XS', 'S', 'M', 'L', 'XL']);
  assert.deepEqual(r.rows.width, [47.5, 50, 52.5, 55, 57.5]);
  assert.deepEqual(r.rows.sleeve, [19, 20, 21, 22, 23]);
});

test('04 数字のサイズ（0・1・2）が横に並ぶ表', () => {
  const r = T('サイズ 0 1 2 3\n着丈 68 70 72 74\n身幅 52 54 56 58');
  assert.deepEqual(r.sizes, ['0', '1', '2', '3']);
  assert.deepEqual(r.rows.length, [68, 70, 72, 74]);
});

test('05 1行に1サイズの文章', () => {
  const r = T('M：着丈75cm／身幅56cm／肩幅46cm／袖丈60cm\nL：着丈77cm／身幅59cm／肩幅48cm／袖丈61cm');
  assert.equal(r.format, 'P');
  assert.deepEqual(r.sizes, ['M', 'L']);
  assert.deepEqual(r.rows.length, [75, 77]);
  assert.deepEqual(r.rows.sleeve, [60, 61]);
});

test('06 全角の数字と「ｃｍ」', () => {
  const r = T('サイズ　着丈　身幅\nＳ　７３ｃｍ　５３ｃｍ\nＭ　７５ｃｍ　５６ｃｍ');
  assert.deepEqual(r.sizes, ['S', 'M']);
  assert.deepEqual(r.rows.length, [73, 75]);
});

test('07 幅のある数値は真ん中にする', () => {
  const r = T('サイズ\t着丈\t身幅\nM\t70〜72\t55~57\nL\t73-75\t58');
  assert.deepEqual(r.rows.length, [71, 74]);
  assert.deepEqual(r.rows.width, [56, 58]);
});

test('08 インチの表は cm に直す', () => {
  const r = T('Size\tLength (inch)\tChest (inch)\nS\t28\t20\nM\t29\t21');
  assert.deepEqual(r.rows.length, [71.1, 73.7]);
  assert.deepEqual(r.rows.width, [50.8, 53.3]);
  assert.ok(r.notes.some((n) => n.text.includes('インチ')));
});

test('09 バスト（一周）は半分にして身幅にそろえる', () => {
  const r = T('サイズ\t着丈\tバスト\nS\t60\t96\nM\t62\t100', 'tshirt');
  assert.deepEqual(r.rows.width, [48, 50]);
  const note = r.notes.find((n) => n.type === 'conv' && n.key === 'width');
  assert.ok(note && note.applied);
  const back = toggleConversion(r, 'width');
  assert.deepEqual(back.rows.width, [96, 100]);
  assert.equal(back.notes.find((n) => n.key === 'width').applied, false);
});

test('10 ウエストの平置きは2倍して一周に', () => {
  const r = T('サイズ\tウエスト\tヒップ\t股下\nS\t36\t48\t70\nM\t38\t50\t72', 'pants');
  assert.deepEqual(r.rows.waist, [72, 76]);
  assert.deepEqual(r.rows.hip, [96, 100]);
});

test('11 パンツのすべての部位', () => {
  const r = T('サイズ\tウエスト\tヒップ\t股上\t股下\tわたり\t裾幅\nS\t74\t96\t27\t70\t30\t17\nM\t78\t100\t28\t72\t31.5\t18', 'pants');
  assert.deepEqual(Object.keys(r.rows).sort(), ['hem', 'hip', 'inseam', 'rise', 'thigh', 'waist']);
  assert.deepEqual(r.rows.thigh, [30, 31.5]);
});

test('12 スカートの「総丈」は総丈に', () => {
  const r = T('サイズ\tウエスト\tヒップ\t総丈\nS\t64\t92\t78\nM\t68\t96\t80', 'skirt');
  assert.deepEqual(r.rows.total, [78, 80]);
  assert.equal(r.rows.length, undefined);
});

test('13 トップスの「総丈」は着丈に', () => {
  const r = T('サイズ\t総丈\t身幅\nM\t70\t55', 'tshirt');
  assert.deepEqual(r.rows.length, [70]);
});

test('14 裄丈がある表', () => {
  const r = T('サイズ\t着丈\t身幅\t裄丈\nM\t72\t56\t83\nL\t74\t59\t85');
  assert.deepEqual(r.rows.yuki, [83, 85]);
});

test('15 表と関係ない行は「読めなかった行」に', () => {
  const r = T('サイズ\t着丈\t身幅\nM\t72\t56\nL\t74\t59\nモデル身長175cm 着用サイズM');
  assert.deepEqual(r.sizes, ['M', 'L']);
  assert.ok(r.skipped.some((l) => l.includes('175')));
});

test('16 見出しに「サイズ」の欄がない表', () => {
  const r = T('着丈 身幅 肩幅\nS 73 53 44\nM 75 56 46');
  assert.deepEqual(r.sizes, ['S', 'M']);
  assert.deepEqual(r.rows.shoulder, [44, 46]);
});

test('17 1マスずつ改行された並び', () => {
  const r = T('サイズ\n着丈\n身幅\n肩幅\nS\n73\n53\n44\nM\n75\n56\n46');
  assert.deepEqual(r.sizes, ['S', 'M']);
  assert.deepEqual(r.rows.length, [73, 75]);
  assert.deepEqual(r.rows.shoulder, [44, 46]);
});

test('18 縦線で区切った表（マークダウン）', () => {
  const r = T('| サイズ | 着丈 | 身幅 |\n|---|---|---|\n| S | 73 | 53 |\n| M | 75 | 56 |');
  assert.deepEqual(r.sizes, ['S', 'M']);
  assert.deepEqual(r.rows.width, [53, 56]);
});

test('19 カンマ区切り', () => {
  const r = T('size,length,chest,shoulder\nS,70,52,45\nM,72,55,47');
  assert.deepEqual(r.rows.length, [70, 72]);
  assert.deepEqual(r.rows.width, [52, 55]);
});

test('20 LL・3L・FREE・S/M のようなサイズ名', () => {
  const r = T('サイズ\t着丈\t身幅\nLL\t76\t60\n3L\t78\t63\nフリー\t74\t58\nS/M\t70\t54');
  assert.deepEqual(r.sizes, ['LL', '3L', 'FREE', 'S/M']);
});

test('21 サイズが上がるのに数値が下がると注意を出す', () => {
  const r = T('サイズ\t着丈\t身幅\nS\t73\t53\nM\t75\t50\nL\t77\t59');
  assert.ok(r.notes.some((n) => n.type === 'warn' && n.key === 'width'));
});

test('22 パンツの表なのにシャツを選んでいたら知らせる', () => {
  const r = T('サイズ\tウエスト\tヒップ\t股下\nM\t78\t100\t72', 'shirt');
  assert.equal(r.suggestedGroup, 'pants');
});

test('23 「-」や空の値は読み飛ばす', () => {
  const r = T('サイズ\t着丈\t身幅\t袖丈\nS\t73\t53\t-\nM\t75\t56\t60');
  assert.deepEqual(r.rows.sleeve, [null, 60]);
});

test('24 見出しに単位がついていても読める', () => {
  const r = T('サイズ(cm)\t着丈(cm)\t身幅（cm）\t肩幅 ※平置き\nM\t72\t56\t46');
  assert.deepEqual(r.rows.length, [72]);
  assert.deepEqual(r.rows.width, [56]);
  assert.deepEqual(r.rows.shoulder, [46]);
});

test('25 英語の見出し', () => {
  const r = T('Size\tLength\tChest\tShoulder\tSleeve\nM\t72\t56\t46\t60', 'shirt');
  assert.deepEqual(r.rows.sleeve, [60]);
  assert.deepEqual(r.rows.shoulder, [46]);
});

test('26 表でない文字は読めない（ok:false）', () => {
  const r = T('このシャツはとても着心地がいいです。春にぴったり。');
  assert.equal(r.ok, false);
});

test('27 わたり幅・裾幅の一周は半分にそろえる', () => {
  const r = T('サイズ\tウエスト\tもも周り\t裾周り\nM\t78\t62\t44', 'pants');
  assert.deepEqual(r.rows.thigh, [31]);
  assert.deepEqual(r.rows.hem, [22]);
});

test('28 手入力用の空の表', () => {
  const c = emptyChart('pants');
  assert.deepEqual(c.sizes, ['S', 'M', 'L']);
  assert.deepEqual(Object.keys(c.rows), ['waist', 'hip', 'rise', 'inseam', 'thigh', 'hem']);
  assert.deepEqual(chartShape(c), { sizes: 3, parts: 0 });
});

test('小さな部品', () => {
  assert.equal(num('約72'), 72);
  assert.equal(num('72.5cm'), 72.5);
  assert.equal(num('70~72'), 71);
  assert.equal(num('M'), null);
  assert.equal(partOf('袖丈', 'shirt').key, 'sleeve');
  assert.equal(partOf('丈', 'skirt').key, 'total');
  assert.equal(partOf('ウエスト（平置き）', 'pants').flat, true);
  assert.equal(partOf('サイズ', 'shirt'), null);
});


// ---- 写真の文字認識（スクショ）から読む（機能一覧 2-9） ---------------------------------------
// ZOZOTOWN の商品ページのスクショを、端末の中の文字認識（Tesseract.js・日本語）で読んだ文字そのもの
const ZOZO_OCR = `ブル ー

ms 還 間 天 間 D ーー-
> Elanque
Slim Wave Puffer Jacket / スリ ムウ ェ ー ブ パフ ジャ
ケッ ト
\\21,670 世

ZOZOCARD な ら 5% 呈 元 985pt 詳細

ツケ 払い な ら お 支払 い は 2 月 17 日 まで 詳細

即日 配送 な ら 本 日 中 に お 届け
アイ テム 説明
アイ テム サイ ズ
MEDIUM (上 昌 $
身幅 ・ 60 / 肩幅 :・ 46.5 / 着丈 : 64 / そ で 丈 : 68.5
LARGE (上 昌 $
身幅 ・ 62.5 / 肩幅 ・ 49.5 / 着丈 : 67 / そ で 丈 : 69.5
以前 購入 し た アイ テム

ッ SAMPLE BRAND

M (時
! 身幅 :・ 55 / 肩幅 : 44 / 着丈 : 60 / そ で 丈 : 57
も っ と 見 る ン
ロロ カー ト に 入れ る
543`;

test('K1 サイズごとの「部位：数値」（ZOZOTOWN のスクショを文字認識したもの）', () => {
  const r = T(ZOZO_OCR, 'jacket');
  assert.equal(r.ok, true);
  assert.equal(r.format, 'K');
  assert.deepEqual(r.sizes, ['M', 'L'], 'MEDIUM → M、LARGE → L');
  assert.deepEqual(r.rows.width, [60, 62.5]);
  assert.deepEqual(r.rows.shoulder, [46.5, 49.5]);
  assert.deepEqual(r.rows.length, [64, 67]);
  assert.deepEqual(r.rows.sleeve, [68.5, 69.5], '「そ で 丈」（文字の間に空白）も袖丈として読む');
  // 「以前購入したアイテム」の数値（55 / 44 / 60 / 57）は、この商品のサイズに入れない
  assert.ok(!r.rows.width.includes(55));
  assert.ok(r.notes.some((n) => n.text.includes('以前購入したアイテム')));
});

test('K2 文字認識が言葉の間の空白を消したときも同じに読む', () => {
  const text = 'MEDIUM (上昌    $\n身幅・ 60 / 肩幅:・ 46.5 / 着丈: 64 / そで丈: 68.5\nLARGE (上昌    $\n身幅・ 62.5 / 肩幅・ 49.5 / 着丈 : 67 / そで丈: 69.5\n以前購入したアイテム\n!  身幅:・ 55 / 肩幅: 44 / 着丈: 60 / そで丈 : 57';
  const r = T(text, 'jacket');
  assert.deepEqual(r.sizes, ['M', 'L']);
  assert.deepEqual(r.rows.sleeve, [68.5, 69.5]);
});

test('K3 見出しが読めなくても、同じサイズ名がもう一度出たら別の表とみなす', () => {
  const r = T('M\n身幅：60 / 着丈：64\nL\n身幅：62 / 着丈：66\nSAMPLE BRAND\nM (Mサイズ相当)\n身幅：55 / 着丈：60', 'tshirt');
  assert.deepEqual(r.sizes, ['M', 'L']);
  assert.deepEqual(r.rows.width, [60, 62]);
  assert.ok(r.notes.some((n) => n.text.includes('同じサイズ名')));
});

test('K4 いろいろな書き方：【M】・Sサイズ：・数字のサイズ・X-LARGE', () => {
  let r = T('【M】\n着丈 70 / 身幅 52\n【L】\n着丈 72 / 身幅 54', 'tshirt');
  assert.deepEqual([r.format, r.sizes, r.rows.length], ['K', ['M', 'L'], [70, 72]]);
  r = T('1 (Sサイズ相当)\n身幅:52 / 着丈:68\n2 (Mサイズ相当)\n身幅:54 / 着丈:70\n12:45', 'tshirt');
  assert.deepEqual(r.sizes, ['1', '2'], '時刻（12:45）はサイズにしない');
  r = T('X-LARGE\n身幅:63 / 着丈:76\nXX-LARGE\n身幅:66 / 着丈:78', 'tshirt');
  assert.deepEqual(r.sizes, ['XL', 'XXL']);
});

test('K5 小数点を読み落とした数値を直し、ありえない数値は使わない', () => {
  const r = T('MEDIUM\n身幅：60 / 肩幅：465 / 着丈：64 / 袖丈：2\nLARGE\n身幅：62 / 肩幅：48 / 着丈：66 / 袖丈：61', 'shirt');
  assert.deepEqual(r.rows.shoulder, [46.5, 48]);
  assert.deepEqual(r.rows.sleeve, [null, 61], '袖丈 2cm（読み間違い）は空にする');
});

test('K6 部位の名前をまたいで数値を拾わない', () => {
  const r = T('M\n着丈 / 身幅 52 / 肩幅 45', 'tshirt');
  assert.equal(r.rows.length, undefined, '着丈には数値がない');
  assert.deepEqual(r.rows.width, [52]);
});

test('K7 ひらがな・カタカナの部位名と、読まなかった行の見分け', () => {
  assert.equal(partOf('そで丈', 'shirt').key, 'sleeve');
  assert.equal(partOf('ワタリ幅', 'pants').key, 'thigh');
  assert.equal(partOf('すそ幅', 'pants').key, 'hem');
  assert.equal(normalize('サイ ズ 着丈 そ で 丈'), 'サイズ 着丈 そで丈');
  assert.equal(normalize('着丈 身幅'), '着丈 身幅', '別々の部位はつながない');
  assert.equal(mentionsPart('! 身幅 :・ 55 / 肩幅 : 44', 'shirt'), true);
  assert.equal(mentionsPart('¥21,670 税込', 'shirt'), false);
});

// ブランドのカタログ（catalog/*.json）：すべての服が、アプリの読み取りでサイト通りの数値になるか
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseChart } from '../js/parse.js';
import { judge } from '../js/match.js';
import { KINDS } from '../js/parts.js';
import { SAMPLE_REFS } from '../js/samples.js';

const load = (f) => JSON.parse(readFileSync(new URL(`../catalog/${f}`, import.meta.url), 'utf8'));
const index = load('index.json');
const ORDER = ['S', 'M', 'L', 'XL', 'F', '0', '1', '2', '3', '4', '30', '32', '34', '36', '38'];

for (const meta of index.catalogs) {
  const cat = load(`${meta.id}.json`);
  test(`カタログ ${cat.brand}：${cat.items.length}点がすべて読めて、在庫のあるサイズだけが入っている`, () => {
    assert.equal(cat.app, 'pitari-catalog');
    assert.equal(cat.id, meta.id);
    assert.equal(meta.count, cat.items.length);
    for (const it of cat.items) {
      assert.ok(KINDS[it.kind], `${it.key}：種類`);
      const r = parseChart(it.text, it.kind);
      assert.ok(r.ok, `${it.key}：読めない`);
      const inStock = [...new Set(it.colors.flatMap((c) => c.sizes))].sort((a, b) => ORDER.indexOf(a) - ORDER.indexOf(b));
      assert.deepEqual(r.sizes, inStock, `${it.key}：サイズは在庫のある色のサイズを合わせたもの`);
      // 表のすべてのマスが数値になっている（抜けや読み間違いがない）
      const header = it.text.split('\n')[0].split('\t').length - 1;
      const filled = Object.values(r.rows).filter((v) => v.every((x) => Number.isFinite(x))).length;
      assert.equal(filled, header, `${it.key}：部位の数`);
      for (const c of it.colors) {
        assert.ok(c.sizes.length, `${it.key} ${c.name}：在庫なしの色は入れない`);
        assert.match(c.url, /^https:\/\/(jieda\.jp|amomento\.jp|www\.sacai\.jp|goatessence\.com)\/products\//);
        assert.match(c.image, /^https:\/\/cdn\.shopify\.com\//);
        assert.ok(c.price > 0);
      }
    }
  });

  test(`カタログ ${cat.brand}：サンプルの基準の服とからだで、すべての服に点数が出る`, () => {
    const profile = { gender: 'men', height: 172, weight: 63 };
    for (const it of cat.items) {
      const r = judge({ chart: parseChart(it.text, it.kind), kind: it.kind, refs: SAMPLE_REFS, profile, settings: {} });
      assert.ok(r.ok && r.best.score >= 0 && r.best.score <= 100, `${it.key}`);
    }
  });
}

test('カタログ：平置きのウエスト・ヒップは一周に、わたり幅・裾幅は平置きのまま、裄丈は裄丈として読む', () => {
  const am = load('amomento.json');
  const get = (key) => {
    const it = am.items.find((x) => x.key === key);
    return parseChart(it.text, it.kind);
  };
  const cord = get('corduroy-straight-pants');
  assert.deepEqual(cord.sizes, ['M', 'L'], 'S は全色売り切れ');
  assert.deepEqual(cord.rows.waist, [80, 85]);
  assert.deepEqual(cord.rows.hip, [109.2, 114.2]);
  assert.deepEqual(cord.rows.inseam, [77.5, 78.5], '股下＝総丈−股上');
  assert.deepEqual(cord.rows.thigh, [34.7, 35.9]);
  const wide = get('drawstring-wide-fatigue-pants');
  assert.deepEqual(wide.rows.thigh, [45.1, 46.3, 47.5], '太いわたり幅も半分にしない');
  const knit = get('racoon-v-neck-knit');
  assert.deepEqual(knit.rows.yuki, [71.5, 77, 79.5]);
  assert.equal(knit.rows.sleeve, undefined);
  const ji = load('jieda.json').items.find((x) => x.key === 'hoodie-shirt');
  const hs = parseChart(ji.text, ji.kind);
  assert.deepEqual(hs.sizes, ['1', '2', '3']);
  assert.deepEqual(hs.rows.length, [77, 80, 82]);
  assert.deepEqual(hs.rows.sleeve, [59.5, 60.5, 61.5]);
  assert.deepEqual(ji.colors.map((c) => [c.name, c.sizes.join('')]), [['BROWN', '123'], ['DARK GREEN', '23']]);
});

test('カタログ：sacai・GOAT ESSENCE・JIEDA のボトムスの読みかえ（一周の胸囲・誤記の直し・裄丈・ゴムのウエスト・数字のサイズ）', () => {
  const get = (cat, key) => {
    const it = load(`${cat}.json`).items.find((x) => x.key === key);
    assert.ok(it, key);
    return { it, r: parseChart(it.text, it.kind) };
  };
  // 中わたの「CHEST 129」は一周の値 → 平置きの身幅 64.5 などに直す（在庫は 3 だけ）
  const puffer = get('sacai', 'scm-346');
  assert.deepEqual(puffer.r.sizes, ['3']);
  assert.deepEqual(puffer.r.rows.width, [68.5]);
  // サイトの誤記（ヒップ 11.5、身幅 53）は直してある
  const suit = get('sacai', '26-04029m');
  assert.deepEqual(suit.r.sizes, ['0', '1', '2']);
  assert.deepEqual(suit.r.rows.hip, [107, 111.5, 115.5]);
  assert.deepEqual(get('sacai', 'scm-342').r.rows.width, [57, 60, 63, 66]);
  // 肩幅がなく袖が長いものは裄丈
  const hoodie = get('sacai', '26-04166m');
  assert.deepEqual(hoodie.r.rows.yuki, [76.5, 78.5, 81, 83]);
  assert.equal(hoodie.r.rows.sleeve, undefined);
  assert.equal(hoodie.it.kind, 'hoodie');
  // 同じ名前の服は品番で見分ける
  assert.match(get('sacai', '26-04048m').it.title, /^Denim Pants（26-04048M）$/);
  // GOAT ESSENCE：ダウンの「身幅 114」は一周 → 57、ZIP HOODIE は裄丈で比べる、F サイズ
  assert.deepEqual(get('goatessence', 'double-zip-hooded-down-jacket').r.rows.width, [57, 59, 61]);
  const zip = get('goatessence', 'zip-hoodie');
  assert.deepEqual(zip.r.rows.yuki, [93, 95]);
  assert.equal(zip.r.rows.sleeve, undefined);
  assert.deepEqual(get('goatessence', 'melton-long-coat').r.sizes, ['F']);
  // JIEDA のボトムス：ゴムのウエストは比べない、30〜36 のサイズ
  const easy = get('jieda', '3d-easy-slacks');
  assert.equal(easy.r.rows.waist, undefined);
  assert.deepEqual(easy.r.rows.thigh, [34, 35]);
  const tengu = get('jieda', 'tengu-trousers');
  assert.deepEqual(tengu.r.sizes, ['30', '32', '34', '36']);
  assert.deepEqual(tengu.r.rows.waist, [82, 86, 90, 94]);
});

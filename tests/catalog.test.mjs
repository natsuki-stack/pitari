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
const ORDER = ['S', 'M', 'L', 'XL', '1', '2', '3'];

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
        assert.match(c.url, /^https:\/\/(jieda|amomento)\.jp\/products\//);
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

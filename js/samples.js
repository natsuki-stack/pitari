// サンプル：登録しなくてもすぐ試せる基準の服と、サイズ表

export const SAMPLE_REFS = [
  {
    id: 'sample-oxford', sample: true, kind: 'shirt', name: '白のオックスフォードシャツ', brand: 'SAMPLE', sizeLabel: 'M',
    measures: { length: 72, width: 56, shoulder: 46, sleeve: 60 }, fit: 1, rating: 3, color: '#EEECE7',
  },
  {
    id: 'sample-tee', sample: true, kind: 'tshirt', name: '黒の無地Tシャツ', brand: 'SAMPLE', sizeLabel: 'M',
    measures: { length: 68, width: 52, shoulder: 45, sleeve: 20 }, fit: 0, rating: 3, color: '#1D1D1C',
  },
  {
    id: 'sample-bigtee', sample: true, kind: 'tshirt', name: 'ベージュのビッグT', brand: 'SAMPLE', sizeLabel: 'L',
    measures: { length: 72, width: 61, shoulder: 56, sleeve: 23 }, fit: 3, rating: 2, color: '#CDB79A',
  },
  {
    id: 'sample-slacks', sample: true, kind: 'pants', name: 'グレーのテーパードスラックス', brand: 'SAMPLE', sizeLabel: 'M',
    measures: { waist: 78, hip: 98, rise: 28, inseam: 72, thigh: 31, hem: 18 }, fit: 1, rating: 3, color: '#8F8D89',
  },
  {
    id: 'sample-coat', sample: true, kind: 'coat', name: 'キャメルのウールコート', brand: 'SAMPLE', sizeLabel: 'M',
    measures: { length: 105, width: 60, shoulder: 47, sleeve: 61 }, fit: 2, rating: 2, color: '#B08454',
  },
];

export const SAMPLE_CHARTS = [
  {
    key: 'shirt', label: 'シャツ', kind: 'shirt', title: 'コットンオックスフォードシャツ',
    text: 'サイズ\t着丈\t身幅\t肩幅\t袖丈\nS\t73\t53\t44\t59\nM\t75\t56\t46\t60\nL\t77\t59\t48\t61\n\nモデル身長175cm 着用サイズM',
  },
  {
    key: 'tee', label: 'Tシャツ', kind: 'tshirt', title: 'ヘビーウェイトTシャツ',
    text: 'サイズ XS S M L XL\n着丈 64 67 70 73 76\n身幅 49 52 55 58 61\n肩幅 43 45.5 48 50.5 53\n袖丈 19 20 21 22 23',
  },
  {
    key: 'pants', label: 'パンツ', kind: 'pants', title: 'ワイドスラックス',
    text: 'サイズ\tウエスト\tヒップ\t股上\t股下\tわたり幅\t裾幅\nS\t74\t100\t28\t70\t32\t22\nM\t78\t104\t29\t72\t33.5\t23\nL\t82\t108\t30\t74\t35\t24',
  },
];

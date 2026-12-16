// 部位・服の種類・シルエット・ラインの定義（設計書 6章・8章・9章）

// ---- 部位 ------------------------------------------------------------------
// tol: 許せる範囲（cm）／ type: 差の言い方（len=長め・短め、wid=大きめ・小さめ、waist=ゆるめ・きつめ、leg=太め・細め）
export const PARTS = {
  length:   { name: '着丈',     en: 'LENGTH',   tol: 3.0, type: 'len' },
  width:    { name: '身幅',     en: 'WIDTH',    tol: 2.0, type: 'wid' },
  shoulder: { name: '肩幅',     en: 'SHOULDER', tol: 1.5, type: 'wid' },
  sleeve:   { name: '袖丈',     en: 'SLEEVE',   tol: 2.5, type: 'len' },
  yuki:     { name: '裄丈',     en: 'YUKI',     tol: 2.5, type: 'len' },
  waist:    { name: 'ウエスト', en: 'WAIST',    tol: 2.0, type: 'waist' },
  hip:      { name: 'ヒップ',   en: 'HIP',      tol: 3.0, type: 'wid' },
  rise:     { name: '股上',     en: 'RISE',     tol: 2.0, type: 'len' },
  inseam:   { name: '股下',     en: 'INSEAM',   tol: 3.0, type: 'len' },
  thigh:    { name: 'わたり幅', en: 'THIGH',    tol: 1.5, type: 'leg' },
  hem:      { name: '裾幅',     en: 'HEM',      tol: 1.5, type: 'leg' },
  total:    { name: '総丈',     en: 'TOTAL',    tol: 3.0, type: 'len' },
};

// 測り方（基準の服の登録画面で表示）
export const HOW_TO_MEASURE = {
  length: '後ろえりの付け根（首の横の一番高いところ）から、裾までまっすぐ。',
  width: '脇の下の縫い目の端から端まで、平置きでまっすぐ。',
  shoulder: '左右の肩の縫い目の端から端まで。',
  sleeve: '肩の縫い目から袖口まで、袖にそって。',
  waist: 'ウエストの端から端まで平置きで測り、2倍した長さ（一周）を入れます。',
  hip: 'お尻の一番広いところを平置きで測り、2倍した長さ（一周）を入れます。',
  rise: '股の縫い目の交わるところから、前のウエストの上端まで。',
  inseam: '股の縫い目の交わるところから、裾まで内側にそって。',
  thigh: '股の付け根の位置で、片脚の幅を平置きで。',
  hem: '裾の端から端まで、平置きで。',
  total: 'ウエストの上端から裾まで、まっすぐ。',
};

// 入力値の目安の範囲（これを外れたら確認をうながす）
export const RANGES = {
  length: [30, 150], width: [25, 95], shoulder: [25, 75], sleeve: [5, 100], yuki: [20, 110],
  waist: [45, 150], hip: [60, 170], rise: [12, 50], inseam: [30, 110], thigh: [15, 55], hem: [8, 50], total: [25, 140],
};

// ---- 服の種類 ----------------------------------------------------------------
export const GROUPS = {
  tops: {
    name: 'トップス', parts: ['length', 'width', 'shoulder', 'sleeve'],
    weights: { width: 0.35, shoulder: 0.25, length: 0.20, yuki: 0.20 },
  },
  onepiece: {
    name: 'ワンピース', parts: ['length', 'width', 'shoulder', 'sleeve', 'waist'],
    weights: { width: 0.2975, shoulder: 0.2125, length: 0.17, yuki: 0.17, waist: 0.15 },
  },
  pants: {
    name: 'パンツ', parts: ['waist', 'hip', 'rise', 'inseam', 'thigh', 'hem'],
    weights: { waist: 0.30, hip: 0.20, rise: 0.10, inseam: 0.20, thigh: 0.15, hem: 0.05 },
  },
  skirt: {
    name: 'スカート', parts: ['waist', 'hip', 'total'],
    weights: { waist: 0.45, hip: 0.25, total: 0.30 },
  },
};

// fabric: 一覧やポスターで使う布の写真 ／ lenRatio: 身長に対する標準の着丈（からだのサイズから計算するとき）
export const KINDS = {
  tshirt:   { name: 'Tシャツ',    en: 'T-SHIRT', group: 'tops',     fabric: 'jersey', lenRatio: 0.40, near: ['knit', 'hoodie', 'shirt'] },
  shirt:    { name: 'シャツ',     en: 'SHIRT',   group: 'tops',     fabric: 'oxford', lenRatio: 0.43, near: ['tshirt', 'knit', 'jacket'] },
  knit:     { name: 'ニット',     en: 'KNIT',    group: 'tops',     fabric: 'rib',    lenRatio: 0.39, near: ['hoodie', 'tshirt', 'shirt'] },
  hoodie:   { name: 'パーカー',   en: 'HOODIE',  group: 'tops',     fabric: 'fleece', lenRatio: 0.40, near: ['knit', 'tshirt'] },
  jacket:   { name: 'ジャケット', en: 'JACKET',  group: 'tops',     fabric: 'twill',  lenRatio: 0.43, near: ['coat', 'shirt'] },
  coat:     { name: 'コート',     en: 'COAT',    group: 'tops',     fabric: 'wool',   lenRatio: 0.60, near: ['jacket'] },
  pants:    { name: 'パンツ',     en: 'PANTS',   group: 'pants',    fabric: 'twill',  near: [] },
  skirt:    { name: 'スカート',   en: 'SKIRT',   group: 'skirt',    fabric: 'crepe',  near: [] },
  onepiece: { name: 'ワンピース', en: 'DRESS',   group: 'onepiece', fabric: 'crepe',  lenRatio: 0.62, near: [] },
};

export const KIND_KEYS = Object.keys(KINDS);
// 裾を下の服に入れられるトップス（着用イメージの重ね着）
export const TUCKABLE = new Set(['shirt', 'tshirt', 'knit']);
export const groupOf = (kind) => KINDS[kind]?.group || 'tops';
export const partsOf = (kind) => GROUPS[groupOf(kind)].parts;

// ---- サイズ感（シルエット）・丈・ライン --------------------------------------------
export const FITS = [
  { key: 0, name: 'ジャスト', en: 'JUST' },
  { key: 1, name: 'ふつう',   en: 'REGULAR' },
  { key: 2, name: 'ゆったり', en: 'RELAXED' },
  { key: 3, name: 'オーバー', en: 'OVER' },
];
export const fitName = (k) => FITS.find((f) => f.key === k)?.name ?? '';

export const LENGTHS = [
  { key: -1, name: '短め' },
  { key: 0, name: 'ふつう' },
  { key: 1, name: '長め' },
];

// 1段あたりのずらし幅（設計書 9-2）
export const FIT_STEP = {
  tops:     { width: 3.0, shoulder: 2.5, length: 1.5, yuki: 1.5 },
  onepiece: { width: 3.0, shoulder: 2.5, length: 1.5, yuki: 1.5, waist: 2.0 },
  pants:    { hip: 3.0, thigh: 2.0, hem: 1.5 },
  skirt:    { hip: 3.0 },
};

// 丈の調整（設計書 9-3）
export const LENGTH_ADJ = {
  tops:     { part: 'length', short: -4, long: 4 },
  onepiece: { part: 'length', short: -6, long: 6 },
  pants:    { part: 'inseam', short: -5, long: 3 },
  skirt:    { part: 'total',  short: -6, long: 6 },
};

// ライン（全体の形）。選ぶとサイズ感と丈をおすすめの値にし、shape のぶん形を整える（設計書 9-5）
export const LINES = {
  I: {
    name: 'Iライン', en: 'I-LINE',
    desc: '上から下までまっすぐ。縦に細長く、すっきり見せる。',
    rules: {
      tops:     { fit: 1, length: 1, shape: { width: -1 } },
      onepiece: { fit: 1, length: 1, shape: { width: -1 } },
      pants:    { fit: 1, length: 0, shape: { hem: 1 } },
      skirt:    { fit: 0, length: 1, shape: {} },
    },
    pair: {
      top: 'ボトムスはストレートか細身にして、縦の線をつなげるのがコツ。',
      bottom: 'トップスはジャストから少しゆとりのあるサイズで、長め丈かタックインで縦長に。',
    },
  },
  A: {
    name: 'Aライン', en: 'A-LINE',
    desc: '上はコンパクト、下に向かって広がる。軽やかで脚長に見せる。',
    rules: {
      tops:     { fit: 0, length: -1, shape: {} },
      onepiece: { fit: 0, length: 0, shape: {} },
      pants:    { fit: 2, length: 0, shape: { thigh: 2, hem: 4 } },
      skirt:    { fit: 1, length: 0, shape: { hip: 3 } },
    },
    pair: {
      top: 'ボトムスはワイドパンツやフレアスカートで、裾に向かって広げて。',
      bottom: 'トップスは短め丈かタックインで、上半身をコンパクトに。',
    },
  },
  Y: {
    name: 'Yライン', en: 'Y-LINE',
    desc: '上にボリューム、下は細身。今っぽいメリハリが出る。',
    rules: {
      tops:     { fit: 2, length: 0, shape: { shoulder: 1 } },
      onepiece: { fit: 2, length: 0, shape: {} },
      pants:    { fit: 0, length: 0, shape: { thigh: -1, hem: -2 } },
      skirt:    { fit: 0, length: 0, shape: { hip: -2 } },
    },
    pair: {
      top: 'ボトムスは細身のテーパードやスキニーで、下をすっきりと。',
      bottom: 'トップスはゆったり〜オーバーサイズで、上にボリュームを。',
    },
  },
};
export const LINE_KEYS = ['I', 'A', 'Y'];

// お気に入り度の重み（設計書 8-1）
export const RATING_WEIGHT = { 3: 1.0, 2: 0.7, 1: 0.4 };
export const RATINGS = [
  { key: 3, name: 'ベスト' },
  { key: 2, name: '好き' },
  { key: 1, name: 'まあまあ' },
];

// 基準の服の色（3D・一覧の布の色）
export const COLORS = [
  { key: 'white',    name: 'ホワイト',   hex: '#EEECE7' },
  { key: 'ivory',    name: 'アイボリー', hex: '#E6DDCA' },
  { key: 'beige',    name: 'ベージュ',   hex: '#CDB79A' },
  { key: 'camel',    name: 'キャメル',   hex: '#B08454' },
  { key: 'brown',    name: 'ブラウン',   hex: '#6C4D36' },
  { key: 'khaki',    name: 'カーキ',     hex: '#7B7656' },
  { key: 'gray',     name: 'グレー',     hex: '#8F8D89' },
  { key: 'charcoal', name: 'チャコール', hex: '#3F3E3C' },
  { key: 'navy',     name: 'ネイビー',   hex: '#27324A' },
  { key: 'black',    name: 'ブラック',   hex: '#1D1D1C' },
];

// ---- 表示のための小さな関数 ---------------------------------------------------------
export function fmt(n) {
  if (n == null || !Number.isFinite(n)) return '–';
  const r = Math.round(n * 10) / 10;
  return Number.isInteger(r) ? String(r) : r.toFixed(1);
}

// 差の表示：+3 / −1.5 / ±0（数学のマイナス記号を使う）
export function fmtDiff(d) {
  const r = Math.round(d * 10) / 10;
  if (Math.abs(r) < 0.05) return '±0';
  return (r > 0 ? '+' : '−') + fmt(Math.abs(r));
}

// 「着丈が3cm長め」のような言い方
export function phrase(key, d) {
  const p = PARTS[key];
  const a = fmt(Math.abs(Math.round(d * 2) / 2));
  const word = {
    len: d > 0 ? '長め' : '短め',
    wid: d > 0 ? '大きめ' : '小さめ',
    waist: d > 0 ? 'ゆるめ' : 'きつめ',
    leg: d > 0 ? '太め' : '細め',
  }[p.type];
  return `${p.name}が${a}cm${word}`;
}

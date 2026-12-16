# 文字認識（Tesseract.js）

写真（スクショ）のサイズ表を読むために、端末の中で動く文字認識を同梱しています。写真はどこにも送りません。
「写真から」を初めて使ったときだけ読み込み、そのあとは端末に保存されます（オフラインでも使えます）。

| ファイル | 中身 | 出どころ | ライセンス |
|---|---|---|---|
| tesseract.min.js / worker.min.js | Tesseract.js 7.0.0 | npm `tesseract.js@7.0.0`（dist） | Apache-2.0（LICENSE-tesseract.js.txt） |
| tesseract-core-simd-lstm.wasm.js / tesseract-core-lstm.wasm.js | Tesseract OCR エンジン（WebAssembly） | npm `tesseract.js-core@7.0.0` | Apache-2.0（LICENSE-tesseract.js-core.txt） |
| lang/jpn.traineddata.gz | 日本語の学習データ（tessdata_best の整数版） | npm `@tesseract.js-data/jpn@1.0.0`（4.0.0_best_int）、元は tesseract-ocr/tessdata_best | Apache-2.0 |

SIMD に対応した端末は simd 版、対応していない端末はふつうの版を読み込みます（js/ocr.js）。

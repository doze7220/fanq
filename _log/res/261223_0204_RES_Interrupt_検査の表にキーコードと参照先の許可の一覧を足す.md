# RES: 作業レポート Interrupt : 検査の表にキーコードと参照先の許可の一覧を足す
* 参照元REQ: `./_log/req/261223_0204_Interrupt_検査の表にキーコードと参照先の許可の一覧を足す.md`

## 1. 作業目的
`oz/` 0.4.1 で使えるようになった `FORBIDDEN_LITERALS` と `HTML_ALLOWED_REFS` を使い、これまで監査で見ていた2つの決まり（キーコードは `js/keymap.js` だけが持つ、`index.html` が参照してよい先）を検査に戻す。

## 2. 実装内容
* 表 `RULES` に `FORBIDDEN_LITERALS`（`責務の持ち主`、キーコードの式）と `HTML_ALLOWED_REFS` を足し、`HTML_FORBIDDEN_REFS` を消した。
* 検査の結果、`js/`・`index.html` の違反は0件だった（`check: OK（107 ファイル）`、終了コード 0）。`node --check`（2ファイル）と `node --test`（409件、失敗0）も通った。

## 3. 対象ファイル
* `./tools/check.mjs` : 更新
* `./test/check.test.js` : 更新

## 4. 詳細作業内容
* **作業内容**: 
  * `tools/check.mjs`: `HTML_FORBIDDEN_REFS` を `HTML_ALLOWED_REFS: ['js/main.js', 'oz/index.js', 'assets/**']` に置き換え、`FORBIDDEN_LITERALS` の1行を足した。先頭のコメントの【書き足す手順】【検査しないもの】と、表 `RULES` の JSDoc を今の形に直した。
  * `test/check.test.js`: キーコードのテスト（違反あり・なし）を足し、今ある「許可の外」のテストに、許可の一覧に無い先が1件になる例を足した。今あるテストの確認は消しておらず、緩めていない。

## 5. 開発資料の更新予定
* **層の地図（開発資料1章）**： 「`index.html` が読むのは `js/main.js`・`oz/`・`assets/` だけ。」を「`index.html` が読むのは `js/main.js`・`oz/index.js`・`assets/` だけ。」にする（表の許可の一覧とそろえる）。

## 6. 懸念事項・要確認ポイント
* 特になし

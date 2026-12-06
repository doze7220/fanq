# RES: 作業レポート Interrupt : 題名を FANQ CITY AROUND に改名
* 参照元REQ: `./_log/req/261206_2152_Interrupt_題名の改名.md`

## 1. 作業目的
ゲームの題名を `FANCクォーター` から `FANQ CITY AROUND`（ファンク・シティ・アラウンド）に改める。

## 2. 実装内容
題名の記載箇所だけを書き換えた。相違（【関連する責務】と実ファイルの矛盾）はなかった。

## 3. 対象ファイル
* `./index.html` : 更新（`<title>` を `FANQ CITY AROUND` に）
* `./PROJECT_CONSTITUTION.md` : 更新（1章プロジェクト名の行）
* `./CLAUDE.md` : 更新（1行目の見出し）
* `./README.md` : 更新（1行目の見出し）

## 4. 詳細作業内容
* **作業内容**:
  * `index.html`: `<title>FANQ CITY AROUND</title>`。ほかの行は不変。
  * `PROJECT_CONSTITUTION.md` 1章: 「FANQ CITY AROUND（ファンク・シティ・アラウンド）。リポジトリ名・フォルダ名の `fanc` は旧題「FANCクォーター」の名残で、変えない（旧題の前の仮題は「ストリートファイト」）。」
  * `CLAUDE.md`: `# FANQ CITY AROUND`
  * `README.md`: `# FANQ CITY AROUND（ファンク・シティ・アラウンド）`
  * 4ファイルの旧題の残りは憲法1章の旧題としての記載のみ（grep で確認）。
  * 検証: `node tools/check.mjs` は OK（131 ファイル）、`node --test` は 270 件すべて pass。

## 5. 開発資料の更新予定
* **`PROJECT_ARCHITECTURE.md`（2行目の見出し）**： `## FANCクォーター 入口の地図` を `## FANQ CITY AROUND 入口の地図` に変更（反映は実装統括AIが行う）。

## 6. 懸念事項・要確認ポイント
* 特になし

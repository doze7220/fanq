# RES: 作業計画・作業レポート (Interrupt) : エンジン更新の仕上げと検査の作り直し
* 参照元REQ: `./_log/req/261211_2126_Interrupt_エンジン更新の仕上げと検査の作り直し.md`

## 1. 作業目的
`oz/`（OZ Engine）を 0.3.1 に置き換えたので、決まりの検査を `oz/README.md` 7章の形（`oz/tools/` を呼ぶ小さい `tools/check.mjs` に、FANQ 固有の決まりの表だけを書く形）に作り直す。具体的には次を行う。
* `tools/check.mjs` を、`../oz/tools/checkGame.mjs` の `defineRules`・`checkGameFiles`・`runGameCheckIfDirect` を使う形に書き直し、今の表 `RULES` を新しい項目名で写す（エンジンの中の行・標準の決まりと重なる行・キーコードの行は、理由を書いて外す）。
* 古い検査の共通の処理の写し5ファイル（`tools/checkDeps.mjs`・`tools/checkDocs.mjs`・`tools/checkScan.mjs`・`tools/checkSource.mjs`・`tools/checkTokens.mjs`）を消し、`tools/` の中を `tools/check.mjs` だけにする。
* `test/check.test.js` を新しい表に合わせる（FANQ 固有の行と、標準の決まりが足されていることを確かめる）。
* 標準の決まりの違反が出たら、この Interrupt の中で `js/` を直す（要件4。計画時の試しでは0件）。
* 開発資料（`PROJECT_ARCHITECTURE.md`）の1章・3章に、`oz/` の中身・`tools/check.mjs`・import map を書く（最終タスク）。

ゲームの動きは変えない。完了の目安は、`node tools/check.mjs` が `check: OK（N ファイル）` で終了コード 0、変更した `.js`・`.mjs` の `node --check` と `node --test` が通ること。

## 2. アーキテクチャ設計
### 要件1: `tools/check.mjs` を `oz/README.md` 7章の形で作り直す
* **形（7-1 の最小の形にならう）**：
  * `import { defineRules, checkGameFiles, runGameCheckIfDirect } from '../oz/tools/checkGame.mjs';` と、テストのグローバルの行の代入の式を作るための `import { assignTo } from '../oz/tools/checkTokens.mjs';`（`oz/tools/checkTokens.mjs` のドキュメントコメント「代入の記号の式はこのファイルの1か所だけに書く」に従う。土台の `tools/check.mjs` も同じ import をしている）。`node:*` の import は要らない。
  * `export const RULES = defineRules({ … });`（下の表）。
  * `export function checkFiles(files) { return checkGameFiles(files, RULES); }`（自動テスト用。JSDoc の型は `import('../oz/tools/checkScan.mjs').SourceFile[]`・`Violation[]`）。
  * 末尾で `runGameCheckIfDirect(import.meta.url, RULES);`。
  * 検査の処理（`deepFreeze`・`matchesAny`・`isSource`・`checkFiles` の中身・`formatViolation`・`walk`・`collectFiles`・`main`・`isDirectRun`）は書かない（`oz/tools/checkRunner.mjs`・`checkGame.mjs` が持つ）。今の `formatViolation`・`collectFiles`・`main` の export は無くなる（使っているのは今の `tools/check.mjs` の中だけ。`test/check.test.js` は `checkFiles` だけを import している）。
* **表（今の表 `RULES` → 新しい項目名）**：

  | 新しい項目 | 中身 | 今の表との対応 |
  | --- | --- | --- |
  | `SOURCE_ROOTS` | `['js', 'test']` | `oz`・`tools` を外す（下の「写さない決まり」） |
  | `SOURCE_EXTENSIONS` | `['.js', '.mjs']` | 同じ |
  | `GAME_SCOPE` | `['js/**']` | 新しい必須の項目。`test/` は入れない（持ち主のテストが偽の `localStorage` などを変数名に使うため。今の表でも `test/` は持ち主・時間の取得・window への追加の対象外） |
  | `HTML_FILES` | `['index.html']` | 同じ |
  | `HTML_FORBIDDEN_REFS` | `['js/*/**', 'js/tuning.js', 'js/names.js', 'js/keymap.js', 'test/**', '.claude/**', '_doc/**', '_log/**']` | 今の許す一覧 `HTML_ALLOWED_REFS`（`js/main.js`・`oz/**`・`assets/**`）を拒否の一覧で写せるだけ写す。`tools/**`・`oz/tools/**` は標準の決まりが足すので書かない |
  | `IMPORT_MAP` | `{ 'oz': 'oz/index.js', 'assets/': 'assets/' }` | 同じ（`index.html` の import map と同じ2つ。`oz/three`・`three` は足さない） |
  | `DEPENDENCIES` | `js/main.js`・`js/scenes/**`・`js/view/**`・`js/rules/**`・`js/tuning.js`・`js/names.js`・`js/keymap.js`・`js/**`・`test/**` の9行（中身は今のまま） | `oz/index.js`・`oz/src/…` の5行と `tools/**` の行を消す |
  | `FORBIDDEN_TOKENS` | URL の読み取り（範囲 `js/**`）・乱数（範囲 `js/**`）・テストのグローバル（範囲 `test/**`）の3行 | 範囲から `oz/**` を除く。標準の決まりと同じ語の行と「エンジンのDOM操作」の行を消す。URL の読み取りの違反の中身の文を開発資料2章の文言にそろえる |
  | `NAMES` | `{ file: 'js/names.js', scope: ['js/**'], rule: '責務の持ち主', allowLiterals: [] }` | 必須の中身 `allowLiterals: []` を足す |
  | `HEAD` | `{ scope: ['js/**', 'test/**', '*.html'], marker: '責務:', maxLines: 3 }` | 範囲を書く（今は集めたソース全部と `index.html`） |
  | `DOC_COMMENTS` | `{ scope: ['js/**', 'test/**'], consts: ['js/**'] }` | 今の `DOC_COMMENT_CONSTS`（`oz/**`・`js/**`・`tools/**`）から `js/**` だけが残る |
  | `SAMPLE_MARKERS` | `{ scope: ['js/**'], whole: '/* ozengine sample */', begin: '/* ozengine sample: begin */', end: '/* ozengine sample: end */' }` | 今の `SAMPLE_MARKERS` と `SAMPLE_MARKER_TEXTS` をまとめる |
  | `DOC_FILES` | `{ pattern: /^PROJECT_ARCHITECTURE(_[^/]+)?\.md$/, maxChars: 5000, maxItemChars: 300, bodyStart: /^#{1,6}\s*1\.\s/ }` | 今の `DOC_FILE_PATTERN` と `DOC_LIMITS` をまとめる |
  | `TEST_PLACEMENT` | 今のまま（`testGlob`・`testName`・`runnerName`） | 同じ |
  | （`REEXPORT_ONLY`・`SKIP_PATHS`・`DENIED_IMPORTS`） | 書かない | `REEXPORT_ONLY` は今 `oz/index.js` だけだった。`SKIP_PATHS`・`DENIED_IMPORTS` は今の表に無い |

* **`FORBIDDEN_TOKENS` の3行の中身**：
  * URL の読み取り：`rule: '責務の持ち主'`、`scope: ['js/**']`、`allowedIn: ['js/main.js']`、`patterns` は今の4つの式のまま、`message: 'URL の読み取り（開発モード・開発用の起動方法の判定）は js/main.js だけが持ちます'`。
  * 乱数：`rule: '責務の持ち主'`、`scope: ['js/**']`、`allowedIn: ['js/rules/rng.js']`、`patterns`・`message` は今のまま。
  * テストのグローバル：`rule: 'テストのグローバル'`、`scope: ['test/**']`、`allowedIn: []`、`patterns: [assignTo(/(?<![\w$])globalThis\s*\.\s*(?!window(?![\w$]))[\w$]+/)]`（今の式の代入の記号の部分を `assignTo` に任せた形。`oz/tools/checkTokens.mjs` の `ASSIGN_SOURCE` は今の式の代入の部分と同じ文字列なので、当たるものは変わらない）、`message` は今のまま。
* **`HTML_FORBIDDEN_REFS` の考え方**：開発資料1章「`index.html` が読むのは `js/main.js`・`oz/`・`assets/` だけ。`test/`・`tools/` を読まない」を、1章の層の地図にあるフォルダ・ファイルのうち `index.html` が読まないものの拒否で写す。glob は `*`・`**` だけで「`js/` のうち `js/main.js` 以外」を1つで書けないので、`js/` の下のフォルダ（`js/*/**`。`js/main.js` には合わない）と、`js/` 直下の置き場のファイル3つを名前で並べる。`tools/**`・`oz/tools/**` は標準の決まりが足す。拒否の一覧で書けない分（`js/` 直下に新しく足したファイル、ルートのファイル（開発資料・`README.md` など）、層の地図に無いフォルダ）は、先頭のコメントの「検査しないもの」に書き、`js/` 直下にファイルを足したらこの一覧に足すことを「書き足す手順」に書く。
* **`oz/three`・`three`**：表の `IMPORT_MAP` に無いので、`js/` から `import 'three'`・`import 'oz/three'` を書くと `importの向き` の「解決できません」の違反になる（計画時にスクラッチのスクリプトで確かめた。テストに入れる）。3D の層を使い始めるときは `index.html` の import map と `IMPORT_MAP` に足す（「書き足す手順」に書く）。
* **計画時の試し**：上の表をスクラッチの場所のスクリプト（`oz/tools/checkGame.mjs` の `runGameCheck` を呼ぶだけ。リポジトリのファイルは変えていない）で作業ツリーに当てたところ、`check: OK（107 ファイル）`・違反0件だった（要件4の違反は無い見込み）。`js/` からの `three`・`oz/three`・`../../oz/src/Engine.js`・`../../oz/tools/checkGame.mjs` の import はそれぞれ `importの向き` 1件、`js/` の `localStorage` は `責務の持ち主` 1件、`test/` の `localStorage` は0件、`test/` の `globalThis.foo = 1` は `テストのグローバル` 1件、`js/` の `'KeyA'` は0件（キーコードの検査を外したため）になった。
* **先頭のコメント**：今の「使い方」「書き足す手順」「検査しないもの」を新しい形に合わせて書き直す（中身はタスク1の詳細作業内容）。
  * 責務の行：「責務: FANQ の決まりの表 RULES を持ち、oz/tools/ の検査（checkGame.mjs）に渡す入口。検査の処理とエンジンの標準の決まりは oz/tools/ に任せ、ここには FANQ 固有の決まり（ファイル名・フォルダ名・語）だけを書く。」（3行以内）
  * 書き足す手順は新しい項目名で書き、「標準の決まり（`oz/tools/checkGame.mjs`）と同じ語の行を表に書かない。標準の決まりは表で外せない」と「`SOURCE_ROOTS` を足したら `HEAD`・`DOC_COMMENTS`・`SAMPLE_MARKERS`・`GAME_SCOPE` を見直す」を入れる。
  * 検査しないもののうち標準の決まりに関わるものは、`oz/tools/checkGame.mjs` の「検査しないもの」を見る、と書くだけにする。FANQ 固有のもの（調整用の数値・街の通れる所・当たる瞬間の解決・戦闘の中の位置・NPC が知ること・コイン・時刻・縄張り・順位・NPC ごとの値の、持ち主の外での計算は監査で見る、など）は引き継ぐ。キーコードの行を書き直す（下）。

* **写さない決まり（1つずつ、消した理由）**：
  | 今の表の決まり | 新しい表 | 理由 |
  | --- | --- | --- |
  | `SOURCE_ROOTS` の `oz` | 外す | `oz/` を集めなくなった（7-2・7-3：`SOURCE_ROOTS` に `oz` を入れると `Error`。`oz/` が書き換わっていないことは指紋の照合で確かめる） |
  | `SOURCE_ROOTS` の `tools` | 外す | `tools/` を集めなくなった（7-1：`tools/check.mjs` は `oz/tools/` を import するので、ゲーム側の範囲に入れられない）。`tools/check.mjs` の責務定義・JSDoc・import の向き（`oz/tools/`・`node:*` だけ）は監査で見る |
  | `DEPENDENCIES` の `oz/index.js`・`oz/src/Engine.js`・`oz/src/Assets.js`・`oz/src/Ui*.js`・`oz/src/**` の5行 | 消す | `oz/` を集めなくなった |
  | `DEPENDENCIES` の `tools/**` の行 | 消す | `tools/` を集めなくなった |
  | `HTML_ALLOWED_REFS`（許す一覧） | `HTML_FORBIDDEN_REFS`（拒否の一覧）に写せるだけ写す | 新しい表には許す一覧の口が無い。拒否の一覧で書けない分（`js/` 直下の新しいファイル・ルートのファイル・層の地図に無いフォルダ）は口が無いので「検査しないもの」に書く。`tools/**`・`oz/tools/**` は標準の決まりが受け持つ |
  | `FORBIDDEN_TOKENS` の `localStorage`（範囲 `oz/**`・`js/**`） | 消す | `js/` の分は標準の決まりが受け持つ（7-2：二重に出るため書かない）。`oz/` の分は `oz/` を集めなくなった |
  | `FORBIDDEN_TOKENS` の `AudioContext`・`webkitAudioContext` | 消す | 同上 |
  | `FORBIDDEN_TOKENS` の URL の読み取りの範囲の `oz/**` | 範囲から除く（行は残す。乱数の行の範囲は元から `js/**` で変えない） | `oz/` を集めなくなった |
  | `FORBIDDEN_TOKENS` の「利用側の基礎処理」（`js/**`） | 消す | 標準の決まりが受け持つ |
  | `FORBIDDEN_TOKENS` の「時間の取得」の `performance.now`・`Date.now`・`new Date()`・`.timeStamp` の行と `.currentTime` の行 | 消す | `js/` の分は標準の決まりが受け持つ（標準の決まりは `js/` のどこでも `.currentTime` を許さない。今の表も `js/` では許していなかった）。`oz/` の分（`allowedIn` の `oz/src/GameLoop.js`・`oz/src/Time.js`・`oz/src/Sound.js`）は `oz/` を集めなくなった |
  | `FORBIDDEN_TOKENS` の「時間の取得」の `requestAnimationFrame`（範囲 `oz/**`） | 消す | `oz/` を集めなくなった（`js/` の `requestAnimationFrame` は標準の決まりの「利用側の基礎処理」が受け持つ） |
  | `FORBIDDEN_TOKENS` の「windowへの追加」 | 消す | `js/` の分は標準の決まりが受け持つ。`oz/` の分は `oz/` を集めなくなった |
  | `FORBIDDEN_TOKENS` の「エンジンのDOM操作」（範囲 `oz/**`） | 消す | `oz/` を集めなくなった |
  | `FORBIDDEN_LITERALS`（キーコードは `js/keymap.js` だけ） | 外す | 口が無い（7-2 の表に当たる項目が無く、知らない項目名は `Error`。`FORBIDDEN_TOKENS` はリテラルの中身を空白にしたコードに当てるので文字列の中身を見られない）。発注者の判断で検査から外し、監査で見る（5章） |
  | `DOC_COMMENT_CONSTS` の `oz/**`・`tools/**` | 外す | `oz/`・`tools/` を集めなくなった |
  | `HEAD`・ドキュメントコメントの検査の `oz/`・`tools/` の分 | 無くなる | 同上 |
  | `REEXPORT_ONLY`（`oz/index.js`） | 書かない | `oz/` を集めなくなった |
  | `TEST_PLACEMENT` の、`oz/`・`tools/` の中のテストらしい名前のファイルの検出 | 無くなる（項目は今のまま） | `oz/`・`tools/` を集めなくなった（`js/`・`test/` の分は今までどおり見る） |
  | `FORBIDDEN_TOKENS` の「テストのグローバル」の代入の部分の式 | `assignTo` で作る（当たるものは同じ） | 消してはいない |

  写せるのに写さない決まりは無い（`js/`・`test/`・`index.html`・開発資料に当たる今の決まりは、キーコードを除いてすべて新しい表か標準の決まりにある）。

### 要件2: 共通の処理の5ファイルを消す
* `tools/checkDeps.mjs`・`tools/checkDocs.mjs`・`tools/checkScan.mjs`・`tools/checkSource.mjs`・`tools/checkTokens.mjs` を作業ツリーから消す。消した後、`tools/` の中は `tools/check.mjs` だけになる。
* ほかに5ファイルを import・参照している所：計画時に `git grep`（`oz/`・`_log/`・`_doc/` を除く）で調べたところ、今の `tools/check.mjs`（タスク1で書き直して無くなる）・5ファイルどうし・`PROJECT_ARCHITECTURE.md` 3章のコマンドの `'tools/*.mjs'`（タスク5で直す）だけだった。`js/`・`test/`・`index.html`・`.claude/`・`README.md`・`CLAUDE.md` には無い。タスク2で消した後にもう一度調べる。

### 要件3: `test/check.test.js` を新しい表に合わせる
* `import { checkFiles } from '../tools/check.mjs';` のまま使う（`test/` は `oz/tools/` を直接 import しない）。今の補助の関数 `violations`・`count`・`htmlCount` と定数 `HEAD`・`DEP`・`OWNER` は残してよい（JSDoc つき）。
* 先頭の責務定義を「決まりの検査（tools/check.mjs の表 RULES と、oz/tools/ が足す標準の決まり）のうち、層の地図・index.html の参照・責務の持ち主・テストのグローバルの決まりと、標準の決まりが足されていることが、違反を出す・出さないを確かめる。」の趣旨に直す（3行以内）。
* FANQ 固有の表の行のテスト：import の向き（今の6つのテストを残す）、`index.html` の参照先（今の2つを残し、拒否の一覧の `js/names.js`・`_doc/` を足す）、URL の読み取り・乱数・名前の値の持ち主（今のまま。URL は `URLSearchParams` の行と、`js/main.js` の外の違反を足してよい）、テストのグローバル（新しく足す）。
* キーコードのテスト（`責務の持ち主: キーコード`）は消す。
* 標準の決まりが足されていることを1つずつ確かめるテストを足す（`js/` の `localStorage`・`AudioContext`・`Date.now`・`addEventListener`・`window.x = 1` がそれぞれの決まりの名前で1件、`test/` の `localStorage` は0件、`js/` から `oz/src/…`・`oz/tools/…`・`three`・`oz/three` の import が `importの向き` 1件、`index.html` から `oz/tools/…` の参照が1件）。件数が1件であることで、表に標準の決まりと同じ語の行を重ねて書いていないことも確かめる。
* 違反の中身の文（`message`）は見ない。見るのは決まりの名前（`rule`）と件数だけにする（標準の決まりの文は `oz/tools/checkGame.mjs` の文で、言い回しに頼らないため）。

### 要件4: 標準の決まりの違反が出たら、この Interrupt の中で直す（特例）
* 計画時の試し（要件1）で違反は0件だったので、`js/` は直さない見込み。タスク1の後の `node tools/check.mjs` で違反が出たときだけ、タスク3で直す。
* 直さないもの（標準の決まりのとおりに直すとゲームの動きが変わるもの、エンジンに口が無くて直せないもの）が出たら、タスク3を止め、違反の場所・理由・考えられる直し方を 5章に書いて発注者の判断を待つ（連絡票は書かない）。
* 検査を通すために表をいじって逃がさない（`GAME_SCOPE` を狭める、`SKIP_PATHS` に入れる、`SOURCE_ROOTS` から外す、など）。

### 要件5: 開発資料への反映（最終タスク）
* 下の「開発資料の更新予定」のとおり、1章と3章を書き換える。`oz/README.md`・`oz/ENGINE_API.md` と分冊の中身は書き写さない。

### 関連フォルダと論理クラス
*   **対象フォルダ**: `./tools/` - 決まりの検査の入口（`tools/check.mjs` だけになる）。`./test/` - 検査の表のテスト（`test/check.test.js`）。`./` - 開発資料 `PROJECT_ARCHITECTURE.md`（最終タスク）。
*   **関連する論理クラス**: `RULES`（FANQ の決まりの表。`defineRules` で凍結）、`checkFiles(files)`（表に標準の決まりを足してファイルの集まりに当てる。自動テスト用）。使うだけのもの（読むだけ・直さない）：`oz/tools/checkGame.mjs` の `defineRules`・`checkGameFiles`・`runGameCheckIfDirect`、`oz/tools/checkTokens.mjs` の `assignTo`、`oz/tools/checkScan.mjs` の型 `SourceFile`・`Violation`、`oz/tools/checkRunner.mjs` の表の型 `Rules`。

### 参照する責務
*   **開発資料1章（層の地図）**：
    *   `tools/`：開発用のスクリプト（決まりの検査など）。ゲームからは使わない。import してよい向きは今「`tools/` → `tools/`・`node:*`」（タスク5で「`tools/check.mjs` → `oz/tools/`・`node:*` だけ」にする）。
    *   `test/` → `js/rules/`・`js/view/`（`oz` を import しないものだけ）・`js/tuning.js`・`tools/`・`node:*`。
    *   `js/` の import の向き（`js/main.js`・`js/scenes/`・`js/view/`・`js/rules/` の4行）と「ここにない向きは禁止」。
    *   `index.html` が読むのは `js/main.js`・`oz/`・`assets/` だけ。`test/`・`tools/` を読まない。
    *   `oz/`：OZ Engine（配布物。変更しない。資料の入口は `oz/README.md`）。
*   **開発資料2章（責務の持ち主。表の行に当たるもの）**：
    *   乱数を引く → `js/rules/rng.js` だけ（ほかで `Math.random` を呼ばない）。
    *   キーの割り当て（キーコードからゲームの操作への対応） → `js/keymap.js` だけ（ほかでキーコードを書かない）。検査は外し、監査で見る。
    *   名前の値（アセット名・レイヤー名） → `js/names.js` だけ。
    *   URL の読み取り（開発モード・開発用の起動方法の判定） → `js/main.js` だけ。
    *   ほかの持ち主（調整用の数値・当たる瞬間の解決・戦闘の中の位置・NPC が知ること・舞台・時刻・HP の回復といない状態・所持コイン・NPC ごとの値・縄張り・順位・決着の受け取り・街の通れる所）は検査の表に行が無く、監査で見る（今の先頭のコメントの「検査しないもの」のとおり）。
*   **各ファイルの先頭の責務定義（抜粋）**：
    *   `tools/check.mjs`（今）：決まりの検査の入口。決まりの表 RULES を1か所に持ち、作業ツリーのファイルを集めて各検査（tools/check*.mjs）に当て、結果をまとめて出力する。→ 作り直した後は「FANQ の決まりの表 RULES を持ち、oz/tools/ の検査に渡す入口」。
    *   `oz/tools/checkGame.mjs`：エンジンの標準の決まりを持ち、ゲームの表に足して検査する（ゲームの検査の入口）。標準の決まりを当てるゲーム側の範囲は表の GAME_SCOPE で受け取る。
    *   `oz/tools/checkRunner.mjs`：決まりの表を引数で受け取り、作業ツリーのファイルを集めて各検査に当て、結果を並べて出力する（表の型 `Rules`、項目名の検査）。
    *   `test/check.test.js`（今）：決まりの検査（tools/check.mjs の表 RULES）のうち、層の地図・index.html の参照・責務の持ち主の決まりが、違反を出す・出さないを確かめる。
    *   `js/main.js`：ゲームの入口。URL の読み取り（開発モードと開発用の戦闘の起動の判定）と、最初のシーンを選んでの Engine.start の呼び出しだけを行う。
    *   `js/rules/rng.js`：乱数を引く（種を渡せる乱数）。乱数はここだけで引く。
    *   `js/names.js`：名前の値（アセット名・レイヤー名）の置き場。名前の値はここだけに書く。何も import しない。
    *   `js/keymap.js`：キーの割り当て（キーコードからゲームの操作への対応）の置き場。キーコードはここだけに書く。何も import しない。
*   **憲法の要点**：`oz/` の中は直さない（`oz/tools/` も読むだけ）。`oz/src/`・`oz/three/src/`・`oz/three/vendor/` は読まない（シェルのコマンド・スクリプトでも）。`oz/tools/` を import するのは `tools/check.mjs` だけ（`js/`・`test/` は import しない）。`oz/tools/` の標準の決まりは表で外せない。npm・`package.json` を使わない（Node.js の標準モジュールだけ）。ファイルの先頭の責務定義（3行以内）・関数・型・最上位の定数の JSDoc を書く。複数のファイルに書き足す手順は、表を持つファイルの先頭のコメントに書く。

### 開発資料（`PROJECT_ARCHITECTURE.md`）の更新予定
*   1章のフォルダ構造：
    *   `oz/` の行の下に、`oz/` の中身を書く（`src/`・`three/`・`tools/` の中は書かない）。案：
        ```
        ├── oz/             OZ Engine（配布物。変更しない）
        │   ├── README.md   oz/ の入口の資料（読む順番・読んでよい所）
        │   ├── ENGINE_API.md・ENGINE_API_UI.md・ENGINE_API_THREE.md  エンジンの使い方（本体・UI 部品・3D の層）
        │   ├── VERSION・FINGERPRINTS.txt  版と指紋の一覧
        │   ├── index.js    エンジンの入口（import map の oz）
        │   ├── src/        エンジンの内部（読まない）
        │   ├── three/      3D の層
        │   └── tools/      決まりの検査の共通の部分とエンジンの標準の決まり
        ```
    *   `tools/` の行を、`tools/check.mjs`（決まりの検査の入口。`tools/` の中はこのファイルだけ）にする。案：
        ```
        ├── tools/
        │   └── check.mjs   決まりの検査の入口（tools/ の中はこのファイルだけ）。ゲームからは使わない
        ```
*   1章の import してよい向き：
    *   `test/` の行の `tools/` を `tools/check.mjs` にする：「`test/` → `js/rules/`・`js/view/`（`oz` を import しないものだけ）・`js/tuning.js`・`tools/check.mjs`・`node:*`」。
    *   `tools/` の行を「`tools/check.mjs` → `oz/tools/`・`node:*` だけ（ゲーム側の `js/` と `test/` は `oz/tools/` を import しない）」にする。
    *   import map の項を足す：「`index.html` の import map は `oz`（→ `oz/index.js`）と `assets/`（→ `assets/`）の2つで、上の `oz`・`assets/` はこの名前で import する。ゲーム側は `oz/three`・`three` を import しない」。
*   3章：
    *   「エンジンの使い方」の項を、REQ で参照してよい資料として `oz/README.md`（入口）・`oz/ENGINE_API.md` と分冊（`oz/ENGINE_API_UI.md`・`oz/ENGINE_API_THREE.md`）を挙げる形にする（ソースに置き場のないプロジェクト全体の約束）。
    *   「ファイルの一覧と責務」のコマンドの `'tools/*.mjs'` を `'tools/check.mjs'` にする。
*   2章は変わらない。反映後に `node tools/check.mjs` の開発資料の検査（本文 5,000 字・項目 300 字）が通ることを確かめる（計画時の本文は改行を除いて約 3,600 字）。

## 3. タスクリスト
*   [x] タスク1: `tools/check.mjs` を `oz/tools/` を呼ぶ形に作り直し、`test/check.test.js` を新しい表に合わせる
    *   **監査** : あり（表の写し（決まりが黙って外れていないか）とテストの書き直し。同じタスクで行わないと `node --test` が通らない時期ができる）
    *   **対象ファイル** :
        *   `./tools/check.mjs` :（更新。全体を書き直す）
        *   `./test/check.test.js` :（更新）
    *   **作業内容** :
        *   `tools/check.mjs` を、先頭の責務定義・先頭のコメント（使い方・書き足す手順・検査しないもの）・`RULES`（JSDoc と項目ごとのコメントつき）・`checkFiles`（JSDoc つき）・`runGameCheckIfDirect` の呼び出しだけの形に書き直す（2章 要件1・4章 タスク1）。
        *   `test/check.test.js` を、FANQ 固有の表の行と標準の決まりが足されていることを確かめる形に直し、キーコードのテストを消す（2章 要件3・4章 タスク1）。足す・直すテストと補助の関数には JSDoc を書く。
        *   `node --check tools/check.mjs`・`node --check test/check.test.js`・`node --test`・`node tools/check.mjs` を通す。`node tools/check.mjs` で標準の決まりの違反が出たら、表をいじらずに違反を 4章に書き、タスク3で扱う（このタスクの完了の目安から `node tools/check.mjs` の合格を外し、その旨を 4章に書く）。
*   [x] タスク2: 古い検査の共通の処理の5ファイルを消す
    *   **監査** : なし（ファイルの削除だけ。タスク1の後は5ファイルを import する所が無い）
    *   **対象ファイル** :
        *   `./tools/checkDeps.mjs` :（削除）
        *   `./tools/checkDocs.mjs` :（削除）
        *   `./tools/checkScan.mjs` :（削除）
        *   `./tools/checkSource.mjs` :（削除）
        *   `./tools/checkTokens.mjs` :（削除）
    *   **作業内容** :
        *   5ファイルを作業ツリーから消す（4章 タスク2）。消した後、`tools/` の中が `tools/check.mjs` だけであることと、5ファイルを import・参照している所が `PROJECT_ARCHITECTURE.md` 3章のコマンド（タスク5で直す）のほかに無いことを `git grep` で確かめる。
        *   `node --test`・`node tools/check.mjs` を通す。
*   [x] タスク3: 標準の決まりの違反を直す（要件4。違反が出たときだけ）
    *   **監査** : あり（`js/` を直したときだけ。違反が0件で何も直さなかったときは、4章にその旨を書くだけで、監査なしとする）
    *   **対象ファイル** :
        *   違反の出た `./js/` のファイル :（更新。違反が出たときだけ。どのファイルかは 4章に書く）
    *   **作業内容** :
        *   `node tools/check.mjs` の出力を見て、違反が0件なら「違反0件のため直すものなし」と 4章に書いて終える。
        *   違反が出たら、標準の決まりのとおりに、ゲームの動きを変えずに直す（2章 要件4）。直したファイルの JSDoc をそろえ、直した所をテストプレイの項目として 4章に書く。直せないもの（動きが変わる・エンジンに口が無い）が出たら、このタスクを止め、違反の場所・理由・考えられる直し方を 5章に書いて発注者の判断を待つ。表をいじって逃がさない。
        *   `node --check <直した .js>`・`node --test`・`node tools/check.mjs` を通す。
*   [x] タスク4: JSDoc の記載漏れの確認と作業レポートの完成
    *   **監査** : なし（確認と RES の記入）
    *   **対象ファイル** :
        *   タスク1〜3 の対象ファイル :（確認。漏れがあれば JSDoc だけ直す）
        *   `./_log/res/261211_2126_RES_Interrupt_エンジン更新の仕上げと検査の作り直し.md` :（更新）
    *   **作業内容** :
        *   コード修正完了後、JSDocコメントの記載漏れがないことを確認する（`tools/check.mjs` は検査の対象の外なので、目で見る）。
        *   タスク完了後、作業レポート（本RESファイル）の詳細作業内容を記載し完成させる（テストプレイの項目：`js/` を直していなければ、街を歩く・コインを見せ合ってファイトする・`?battle` が今までどおりで、コンソールにエラーが出ないこと）。
        *   開発資料（`PROJECT_ARCHITECTURE.md`）の記載に影響が出る場合は、資料本体は修正せず、その旨を『開発資料の更新予定』欄に追記する。
*   [x] タスク5: 開発資料の更新予定と要件5を開発資料へ反映する
    *   **監査** : なし（資料の反映）
    *   **対象ファイル** :
        *   `./PROJECT_ARCHITECTURE.md` :（更新。1章・3章）
    *   **作業内容** :
        *   各タスクで記録した『開発資料の更新予定』と要件5を確認し、開発資料（`PROJECT_ARCHITECTURE.md`）へ反映する。反映は資料冒頭の記載方針に従い、層の地図・責務の持ち主・ソースの引き方が変わるときだけ、今の形を書く（ファイルの責務・決まり・手順はソースのコメントに書き、Phaseの番号・経緯は書かない）。`oz/README.md`・`oz/ENGINE_API.md` と分冊の中身は書き写さない。
        *   反映後に `node tools/check.mjs`（開発資料の大きさの検査を含む）を通す。
        *   ※ 実装AIによる開発資料の書き換えは、本ワークフローにおいて原則禁止であるが、**この最終タスクのみ明示的な例外とする**。後続タスクが存在せず、資料の変更によって他タスクの前提が動く危険がないためである。個別の実装タスク内で資料を書き換えてはならない。

## 4. 詳細作業内容
※ 「3. タスクリスト」と同数の見出しを立て、タスク実行時にそれぞれ記入する。各タスクの終わりに、`node --check <変更した .js・.mjs>`・`node --test`・`node tools/check.mjs` を通す。
※ 検証コマンド・検査コマンドが通らない時期：今（着手の時点）は `node tools/check.mjs` だけが失敗している（古い検査が `oz/` の中まで集めるため。`node --test` は 405 件すべて通る）。タスク1で `tools/check.mjs` とテストを同じタスクで直すので、タスク1の終わりから両方が通る（タスク1の途中で `tools/check.mjs` だけを書き直した時点では、今のキーコードのテストが落ちる）。タスク2の削除は、タスク1の後は5ファイルを import する所が無いので、どちらも通ったまま。標準の決まりの違反が出たときだけ、タスク3の終わりまで `node tools/check.mjs` が失敗する。

### タスク1: `tools/check.mjs` を `oz/tools/` を呼ぶ形に作り直し、`test/check.test.js` を新しい表に合わせる
*   **作業内容（計画）** :
    *   **`tools/check.mjs` の形**（コメントの文は下の方針で書く。表の中身は 2章 要件1 の表のとおり）：
        ```js
        /**
         * 責務: FANQ の決まりの表 RULES を持ち、oz/tools/ の検査（checkGame.mjs）に渡す入口。
         * 検査の処理とエンジンの標準の決まりは oz/tools/ に任せ、ここには FANQ 固有の決まり（ファイル名・フォルダ名・語）だけを書く。
         */
        /*
         * 使い方: …
         * 【書き足す手順】…
         * 【検査しないもの（判定できない・迷うものは拾わない側に倒している）】…
         */
        import { defineRules, checkGameFiles, runGameCheckIfDirect } from '../oz/tools/checkGame.mjs';
        import { assignTo } from '../oz/tools/checkTokens.mjs';

        /**
         * FANQ の決まりの表（凍結）。…（項目は oz/tools/checkRunner.mjs の表の型に、標準の決まりを当てる範囲 GAME_SCOPE を足したもの。範囲の指定は glob。FORBIDDEN_TOKENS の patterns はコメント・リテラルを空白にしたコードに g 付きで当てる）
         * @type {Readonly<Object>}
         */
        export const RULES = defineRules({
          /** 検査するソースのフォルダ（その下を再帰的にたどる。oz/・tools/ は集めない）。 */
          SOURCE_ROOTS: ['js', 'test'],
          …（各項目に1行の /** … */ を付ける。2章 要件1 の表の中身）
        });

        /**
         * FANQ の決まりの表 RULES に標準の決まりを足して、ファイルの集まりに当てる（自動テスト用）。
         * @param {import('../oz/tools/checkScan.mjs').SourceFile[]} files 検査するファイル（`path` はルートからの相対パス）
         * @returns {import('../oz/tools/checkScan.mjs').Violation[]} 違反の一覧（パス・行の順）
         */
        export function checkFiles(files) {
          return checkGameFiles(files, RULES);
        }

        runGameCheckIfDirect(import.meta.url, RULES);
        ```
    *   **項目ごとのコメント**（`RULES` の各項目の1行の `/** … */`）：
        *   `GAME_SCOPE`：標準の決まり（oz/tools/checkGame.mjs）を当てるゲーム側の範囲。test/ は入れない（持ち主のテストが偽の localStorage などを変数名に使うため）。
        *   `HTML_FORBIDDEN_REFS`：index.html が参照してはいけない先（tools/**・oz/tools/** は標準の決まりが足す）。開発資料1章の「読むのは js/main.js・oz/・assets/ だけ」を、層の地図のフォルダ・ファイルの拒否で写したもの。
        *   `IMPORT_MAP`：index.html の import map と同じ置き換え。index.html に無い oz/three・three は書かない（js/ から import すると解決できない指定として違反になる）。
        *   `DEPENDENCIES`：import の向き（開発資料1章）。上から順に、import する側のパスに最初に合った行を使う。
        *   `FORBIDDEN_TOKENS`：決まった場所の外で使ってはいけない語（コードの中だけ）。1行が1つの決まり（標準の決まりは別に足される）。
        *   ほかの項目は、今の表のコメントと土台の `tools/check.mjs` の書き方にそろえる。
    *   **先頭のコメントの「使い方」**：リポジトリのルートで `node tools/check.mjs`（引数なし）。合格なら `check: OK（N ファイル）` の1行を出して終了コード 0、違反があれば `パス:行 決まりの名前: 中身` を1件1行で出して終了コード 1。検査の処理とエンジンの標準の決まりは `oz/tools/`（直さない）にあり、ここには表だけを書く。`oz/` と `tools/` は集めない。`oz/tools/` を import するのはこのファイルだけ。
    *   **先頭のコメントの「書き足す手順」**（新しい項目名で）：
        *   標準の決まり（oz/tools/checkGame.mjs。localStorage・AudioContext・基礎処理・時間の取得・window への追加の語、エンジンの入口以外の import、HTML の tools/・oz/tools/ への参照）と同じ語の行を表に書かない（二重に出る）。標準の決まりは表で外せない（GAME_SCOPE を狭める・SKIP_PATHS に入れる・SOURCE_ROOTS から外すことで逃がさない）。
        *   開発資料1章の import の向き・フォルダを変えたら DEPENDENCIES・HTML_FORBIDDEN_REFS。js/ 直下にファイルを足したら HTML_FORBIDDEN_REFS に足す（拒否の一覧で js/main.js 以外を1つで書けないため）。
        *   検査するフォルダ（SOURCE_ROOTS）を足したら、HEAD・DOC_COMMENTS・SAMPLE_MARKERS の範囲と GAME_SCOPE（標準の決まりを当てるか）にそのフォルダを入れるかを見直す。
        *   開発資料2章の責務の持ち主を足す・移したら FORBIDDEN_TOKENS の「責務の持ち主」の行（名前の値の置き場なら NAMES）。
        *   憲法3章を変えたら FORBIDDEN_TOKENS の該当の行とこのコメントの「検査しないもの」。サンプルコードの目印の範囲と文字は SAMPLE_MARKERS、責務定義の印・行数・範囲は HEAD。
        *   index.html の import map を変えたら IMPORT_MAP（3D の層を使い始めて oz/three・three を足すときも）。
        *   開発資料の大きさの目安・本文の始まりの見出しの形・分冊の名前を変えたら DOC_FILES。
        *   自動テストの名前の規則を変えたら TEST_PLACEMENT。ドキュメントコメントの範囲（定数まで求める場所）を変えたら DOC_COMMENTS。ルートの HTML の入口を足したら HTML_FILES。.js・.mjs 以外の拡張子のソースを置くことにしたら SOURCE_EXTENSIONS。
        *   語の式を書くときは、語の前後に区切り (?<![\w$]) と (?![\w$]) を付ける（\b は $ を語の文字として扱わない）。前に `.` を許さないのは、`location` のように、`.` の後ろの同名のプロパティを使っていても違反にしない語だけ。代入を見る式は oz/tools/checkTokens.mjs の assignTo(式) で作る。
        *   決まりを足した・変えたときは、test/check.test.js に違反あり・なしのテストを足す。
    *   **先頭のコメントの「検査しないもの」**（今の項目を次のように直す。FANQ 固有の監査で見るものは今の文のまま引き継ぐ）：
        *   標準の決まりに関わるもの（AudioContext の resume()、new Date(0)、window の別名など）は oz/tools/checkGame.mjs の「検査しないもの」を見る（今の「AudioContext の resume()」「時間の取得: …」「windowへの追加: …」の3項目はこの1項目にまとめる）。
        *   憲法3章：今の項目を、FANQ の憲法3章の項目に合わせて書く（フレームワーク・ビルドツールの導入の判断（npm の import は importの向き で解決できない指定として出るだけ）、package.json を作らないこと（ルートのファイルは集めない）、生成物の手編集（assets/ はたどらない）、スプライトJSの手編集、ロジックと描画の分離、Canvas 状態の保護（save と restore の対は関数・分岐をまたぐ）、外部ライブラリの承諾、責務定義を逸脱しないこと、決まりと手順をソースに書くこと、ルールと描画の分離（ルールの状態をシーンが持たないこと。import の向きは DEPENDENCIES で一部見る）、時間は渡された経過時間だけで進める、エンジンの更新の後（oz/README.md を読み直すこと）、エンジンの不足への対応（作業を止めて伝えること・代わりの実装を書かないこと。oz/ の内部・three の import は標準の決まりの importの向き で見る））。エンジンの編集禁止・エンジンの内部を読むことの禁止は、`.claude/settings.json` と指紋の照合が守る（oz/README.md 7-3 の表）。今の文にあるエンジンのリポジトリの名残（ゲーム固有知識の混入、公開APIと oz/ENGINE_API.md の同時更新、利用側の実装で oz/src/ を読むこと、先回り実装、エンジンに入れないもの）は、FANQ の憲法3章に無いので書かない。
        *   oz/ と tools/ は集めない（oz/ が書き換わっていないことは指紋の照合、tools/check.mjs の責務定義・JSDoc・import の向き（oz/tools/・node:* だけ）は監査で見る）。
        *   index.html の参照先：拒否の一覧で書けないもの（js/ 直下に新しく足したファイル、ルートのファイル（開発資料・README.md など）、層の地図に無いフォルダへの参照）。
        *   各ファイルの責務定義に書いた個別の import の制限（開発資料の層の地図の範囲だけを表にしている）。
        *   test/ は GAME_SCOPE に入れないので、標準の決まり（語・oz/ の内部の import の拒否）は test/ に当たらない（持ち主のテストが偽の localStorage などを変数名に使うため）。FANQ の責務の持ち主の行も js/ だけ。test/ の import の向きは DEPENDENCIES の test/** の行で見る。
        *   テストのグローバル: Object.defineProperty(globalThis, '…') の名前の判定。
        *   URL の読み取り: `location?.search` のような ?. の書き方、window 以外の別名を経由した location。
        *   調整用の数値・街の通れる所・当たる瞬間の解決・戦闘の中の位置と街から入るファイトの舞台・NPC が知ること・所持コインの増減とファイトを受ける条件・時刻と HP の回復といない状態・縄張り・順位と決着の受け取り・NPC ごとの値と人の名前の表の、持ち主の外での計算：今の10項目の文のまま（監査で見る）。
        *   乱数: Math['random'] のような括弧の書き方・Math の別名を経由した呼び出し・crypto 以外の名前を経由した getRandomValues。
        *   キーコード（今の項目を書き直す）: キーコードの持ち主（js/keymap.js）の外でのキーコードの直書きは、検査の口が無い（oz/tools の表に文字列の中身を見る項目が無く、FORBIDDEN_TOKENS はリテラルの中身を空白にしたコードに当てる）ので、監査で見る。
        *   名前の値の直書き: 組み立てた文字列、タグ付きテンプレート（集めず、違反にもしない）、名前の値の置き場（js/names.js）の三項演算子の値（名前の値として集めない）、test/。別の意味でたまたま同じ文字列を書いた場合は違反になる（今の文の「oz/ と test/」を「test/」にする）。
        *   各検査の細かい対象外は、oz/tools/check*.mjs の各関数の JSDoc「対象にしないもの」に書いてある。開発資料の検査は ``` の囲み・`>` の引用・横線で項目を区切る。
        *   ドキュメントコメント: 4字下げ以上のメソッド、引数が複数行・引数の括弧の中に括弧を含むメソッド、test/ の定数、文字列の定数（各検査のドキュメントコメントに詳細）。
        *   コメント・文字列・テンプレートリテラル・正規表現リテラルの中の語と動的 import の細かい対象外は、oz/tools/checkGame.mjs の「検査しないもの」に書いてある（今の項目はこの形にまとめる）。
    *   **`test/check.test.js` のテスト**（`rule` と件数だけを見る。中身の文は見ない）：
        *   残す：`importの向き` の js/main.js・js/scenes/・js/view/・js/rules/・置き場のファイル・test/ の6つ（中身は今のまま）、`index.html が読んでよい範囲` の2つ、`責務の持ち主: 乱数`・`URL の読み取り`・`名前の値`、`取り除いた行: Storage・Sound の音量は違反にならず、localStorage は違反になる`（題を「Storage・Sound の音量は違反にならず、localStorage は標準の決まりで違反になる」の趣旨にしてよい）。
        *   消す：`責務の持ち主: キーコード`。
        *   足す：
            *   `index.html` の拒否の一覧：`./js/names.js` は1件、`./_doc/a.md` は1件、`./oz/tools/checkGame.mjs` は1件（標準の決まり）。
            *   `責務の持ち主: URL の読み取り` に、`js/scenes/a.js` の `new URLSearchParams('')` が1件、`js/main.js` の同じものが0件。
            *   `テストのグローバル`：`test/a.test.js` の `globalThis.foo = 1;` は1件、`globalThis.window = {};` は0件、`js/scenes/a.js` の `globalThis.foo = 1;` は `テストのグローバル` では0件。
            *   標準の決まり（1つずつ）：`js/scenes/a.js` の `localStorage`（`責務の持ち主` 1件）・`new AudioContext()`（`責務の持ち主` 1件）・`Date.now()`（`時間の取得` 1件）・`addEventListener`（`利用側の基礎処理` 1件）・`window.x = 1;`（`windowへの追加` 1件）。`test/a.test.js` の `const localStorage = 1;` は `責務の持ち主` 0件。
            *   標準の決まりの import の拒否：`js/scenes/a.js` からの `import '../../oz/src/Engine.js'`・`import '../../oz/tools/checkGame.mjs'`・`import 'three'`・`import 'oz/three'` がそれぞれ `importの向き` 1件。`js/rules/a.js` からの `import 'three'` も1件（`DEPENDENCIES` の行の違いで変わらないこと）。
        *   先頭の責務定義を直す（2章 要件3）。足した定数・関数には JSDoc を書く。

*   **作業結果（実施）** :
    *   `./tools/check.mjs` を全体書き直し（責務定義・先頭のコメント（使い方・書き足す手順・検査しないもの）・`RULES`・`checkFiles`・`runGameCheckIfDirect`）。表は 2章 要件1 のとおり。「目印の部分を消しても起動できること」は、FANQ の憲法3章に当たる項目が無い（エンジンのリポジトリの名残）ため「検査しないもの」から外した（計画書の監査で残った軽微な点として、実装統括AIがタスク1の実行時に追加で指示した）。「検査しないもの」に書かず、エンジンのリポジトリの名残も書いていない。
    *   `./test/check.test.js`：責務定義を直し、キーコードのテストを消し、「取り除いた行」のテストの assert（Storage・Sound の音量は0件、`js/` の localStorage は1件）を「標準の決まり」のテストに移し、`index.html` の拒否（`js/names.js`・`_doc/`）・URLSearchParams・テストのグローバル・標準の決まり（`localStorage`・`AudioContext`・`Date.now`・`addEventListener`・`window.x = 1`、`oz/src`・`oz/tools`・`three`・`oz/three` の import、`oz/tools/` の HTML 参照、`test/` の `localStorage` は0件）のテストを足した。
    *   結果：`node --check`（2ファイル）・`node --test`（408 件すべて通る）・`node tools/check.mjs`（`check: OK（107 ファイル）`、違反0件。タスク3は違反なしで直すものなしの見込み）。
    *   開発資料への影響：計画の「開発資料の更新予定」のとおり（追加なし）。

### タスク2: 古い検査の共通の処理の5ファイルを消す
*   **作業内容（計画）** :
    *   `tools/checkDeps.mjs`・`tools/checkDocs.mjs`・`tools/checkScan.mjs`・`tools/checkSource.mjs`・`tools/checkTokens.mjs` を作業ツリーから消す（`rm`）。REQ は `git rm` と書くが、実装AIはインデックスを変える git 操作をしないので、削除のステージはコミットのときにオーケストレータが行う（5章）。
    *   `ls tools` が `check.mjs` だけを出すことを確かめる。
    *   `git grep -n -E "checkDeps|checkDocs|checkScan|checkSource|checkTokens" -- . ':(exclude)oz' ':(exclude)_log' ':(exclude)_doc'` で、残る参照が `tools/check.mjs` の `../oz/tools/…` の import・JSDoc の型（`oz/tools/` の方を指すもの）と `PROJECT_ARCHITECTURE.md` 3章のコマンド（`'tools/*.mjs'`。タスク5で直す）だけであることを確かめる。
    *   `node --test`・`node tools/check.mjs` を通す。
*   **作業結果（実施）** :
    *   5ファイルを `rm` で消した（ステージはオーケストレータがコミット時に行う）。`ls tools` は `check.mjs` だけ。
    *   `git grep`（`oz`・`_log`・`_doc` を除く）の残りは `tools/check.mjs` の `../oz/tools/checkTokens.mjs`・`../oz/tools/checkScan.mjs` の import・JSDoc の型（エンジンの方を指すもの）だけ。`PROJECT_ARCHITECTURE.md` には当たりが出なかった（`'tools/*.mjs'` の書き方は上の語に当たらない。タスク5で3章のコマンドを直す）。
    *   結果：`node --test`（408 件すべて通る）・`node tools/check.mjs`（`check: OK（107 ファイル）`、終了コード 0）。変更した `.js`・`.mjs` は無い（削除のみ）。
    *   開発資料への影響：追加なし。

### タスク3: 標準の決まりの違反を直す（要件4。違反が出たときだけ）
*   **作業内容（計画）** :
    *   計画時の試しでは違反0件。タスク1の後の `node tools/check.mjs` の結果をここに書く。0件なら「直すものなし」と書いて終える。
*   **作業結果（実施）** :
    *   `node tools/check.mjs` は `check: OK（107 ファイル）`（終了コード 0）。違反0件のため直すものなし。`js/` は変更していない（監査なし）。
    *   開発資料への影響：追加なし。

### タスク4: JSDoc の記載漏れの確認と作業レポートの完成
*   **作業内容（計画）** :
    *   `tools/check.mjs` の `RULES`・`checkFiles` と、`test/check.test.js` の定数・関数に JSDoc があることを確かめる（`tools/check.mjs` は検査の対象の外）。
    *   タスク1〜3 の詳細作業内容と、テストプレイの項目を書き、開発資料の更新予定を見直す。
*   **作業結果（実施）** :
    *   `tools/check.mjs`（`RULES`・`checkFiles`）と `test/check.test.js`（定数 `HEAD`・`DEP`・`OWNER`、関数 `violations`・`count`・`htmlCount`）の JSDoc を目で確かめた。漏れなし（直したものなし）。`node --check`（2ファイル）も通る。
    *   タスク1〜3 の詳細作業内容は上のとおり。
    *   テストプレイの項目（`js/` は変更していない）：街を歩く、コインを見せ合ってファイトする、`?battle` が今までどおりで、コンソールにエラーが出ないこと。
    *   開発資料への影響：新たな追加なし。2章「開発資料の更新予定」のとおりタスク5で反映する。

### タスク5: 開発資料の更新予定と要件5を開発資料へ反映する
*   **作業内容（計画）** :
    *   2章「開発資料の更新予定」の案のとおり、1章のフォルダ構造（`oz/` の中身・`tools/check.mjs`）、import してよい向き（`test/` の行・`tools/check.mjs` の行・import map の項）、3章（参照してよいエンジンの資料・コマンドの `'tools/check.mjs'`）を書き換える。
    *   `node tools/check.mjs` を通す（開発資料の本文 5,000 字・項目 300 字）。
*   **作業結果（実施）** :
    *   `PROJECT_ARCHITECTURE.md` を更新：1章のフォルダ構造（`oz/` の中身・`tools/check.mjs`）、import の向き（`test/` の `tools/check.mjs`・`tools/check.mjs` → `oz/tools/`・`node:*`・import map の項）、3章（エンジンの使い方を REQ で参照してよい資料の形に、コマンドを `'tools/check.mjs'` に）。2章は変更なし。
    *   `node tools/check.mjs` は `check: OK（107 ファイル）`（終了コード 0。開発資料の大きさの検査を含む）。
    *   通しの監査の指摘を受けて直したこと：1章の `src/` の「（読まない）」を削除（禁止は憲法3章にある）。タスク1の作業結果の理由の書き方と、2章の表の `oz/**` を除く行の範囲（URL の行だけ）を事実に合わせた。

## 5. 懸念事項・要確認ポイント
* **キーコードの検査を外した**：今の表の `FORBIDDEN_LITERALS`（`js/keymap.js` の外にキーコードを書いたら違反）は、新しい表に当たる項目が無いので、発注者の判断により検査から外す。`js/keymap.js` の外でのキーコードの直書きは監査で見る。発注者がエンジンへの連絡票で、文字列の中身を見る検査の口を頼む予定（連絡票は実装の外で書く）。
* **エンジンへの要望（検査の口）**：(1) 上のキーコードのように、文字列リテラルの中身の全体に式を当てる口（今の表の `FORBIDDEN_LITERALS` に当たるもの）。(2) ルートの HTML の入口が参照してよい先を許す一覧で書ける口（今の `HTML_ALLOWED_REFS`。拒否の一覧では `js/` のうち `js/main.js` 以外を1つで書けず、ルートのファイル・層の地図に無いフォルダへの参照を拾えない）。どちらも回避策は書かず、「検査しないもの」に書いて監査で見る。
* **前提の確認**：着手の時点の前提（`.claude/settings.json` の deny の規則4つ、憲法3章の末尾の 5-2 の文面と1章の検査コマンド、`CLAUDE.md`・`README.md` の 6-2 の2つのこと、`oz/VERSION` が 0.3.1）は、計画時に見た範囲では REQ のとおりだった。`js/` が `oz` から import しているのは `Engine`・`Scene`・`CanvasCache` だけだった（`git grep "from 'oz'"`）。
* **計画時に読んだ範囲**：REQ の【関係する範囲】のほかに、`oz/tools/checkDeps.mjs` の `resolveSpecifier`・`checkImports`・`checkHtmlRefs`（`three`・`oz/three` の import が解決できない指定として違反になること、`HTML_FORBIDDEN_REFS` の当て方を確かめるため）と、`oz/tools/checkScan.mjs` の `matchGlob`（glob で `js/main.js` だけを除けるかを確かめるため）を読んだ。また、表の形と書き方を確かめるため、閉じた RES（`_log/res/closed/261208_1909_RES_Phase05-04_エコサイクルの数値.md`）の章立てとタスクの書き方を見た。
* **`git rm` について**：REQ 要件2は `git rm` と書くが、実装AIはインデックスを変える git 操作をしない決まりなので、作業ツリーから消すだけにする。コミットのときに削除を取り込む（`git add -A tools/` など）のはオーケストレータが行う。
* **`test/**` の行の `tools/**`**：表の `DEPENDENCIES` の `test/**` の行は REQ のとおり今のまま `tools/**` を許す（`tools/` の中は `tools/check.mjs` だけなので、開発資料に書く `tools/check.mjs` と指すものは同じ）。
* **今の `formatViolation`・`collectFiles`・`main` の export が無くなる**：使っているのは今の `tools/check.mjs` の中だけ（計画時に `git grep` で確かめた）。
* **`HTML_FORBIDDEN_REFS` の `js/` 直下のファイル名**：`js/tuning.js`・`js/names.js`・`js/keymap.js` を名前で並べるので、`js/` 直下にファイルを足したときは一覧に足す必要がある（「書き足す手順」に書く）。足し忘れると、そのファイルへの `index.html` の参照は検査で拾えない（`index.html` の変更の監査で見る）。

# 決まりの検査（oz/CHECK.md）

ゲームの決まりの検査の表（`tools/check.mjs`）を作るとき・直すとき、違反の意味を調べるときだけ読む。エンジンの資料の入口は `oz/README.md` である。

ゲームの決まりの検査は、ゲームの `tools/check.mjs` が `oz/tools/` を呼んで行う。検査の処理とエンジンの標準の決まりは `oz/tools/` にあり、ゲームの `tools/check.mjs` には、そのゲーム固有の決まりの表だけを書く。Node.js（標準モジュールだけ。npm は要らない）で動く。ブラウザでは読まない。

## 1. 最小の形
最小の `tools/check.mjs`（`js/` と `index.html` を持つゲームの例）は次の形である。

```js
/**
 * 責務: このゲームの決まりの表 RULES を持ち、oz/tools/ の検査に渡す入口。
 * 検査の処理とエンジンの標準の決まりは oz/tools/ に任せる。
 */
import { defineRules, checkGameFiles, runGameCheckIfDirect } from '../oz/tools/checkGame.mjs';

/** このゲームの決まりの表（凍結）。 */
export const RULES = defineRules({
  SOURCE_ROOTS: ['js'],
  SOURCE_EXTENSIONS: ['.js', '.mjs'],
  GAME_SCOPE: ['js/**'],
  HTML_FILES: ['index.html'],
  IMPORT_MAP: { 'oz': 'oz/index.js', 'oz/three': 'oz/three/index.js', 'three': 'oz/three/vendor/three.module.js', 'assets/': 'assets/' },
  HEAD: { scope: ['js/**', '*.html'], marker: '責務:', maxLines: 3 },
  DOC_COMMENTS: { scope: ['js/**'], consts: ['js/**'] },
});

/**
 * 表に標準の決まりを足して、ファイルの集まりに当てる（自動テスト用）。
 * @param {import('../oz/tools/checkScan.mjs').SourceFile[]} files 検査するファイル（`path` はルートからの相対パス）
 * @returns {import('../oz/tools/checkScan.mjs').Violation[]} 違反の一覧
 */
export function checkFiles(files) {
  return checkGameFiles(files, RULES);
}

runGameCheckIfDirect(import.meta.url, RULES);
```

*   リポジトリ（ゲーム）のルートで `node tools/check.mjs`（引数なし）を実行する。合格なら `check: OK（N ファイル）` の1行を出して終了コード 0、違反があれば `パス:行 決まりの名前: 中身` を1件1行で出して終了コード 1。
*   ルートは「このファイルのフォルダの1つ上」である（`runGameCheckIfDirect` が `import.meta.url` から決める）。ファイルは `tools/check.mjs` に置く。
*   直接実行されたときだけ検査する（ほかのファイルから import しても検査は走らない）。`checkFiles` は自動テストなどから使うための export で、無くてもよい。
*   OZ Engine の土台をまるごと写したゲームは、土台の `tools/check.mjs` をそのまま使える（土台の表は、土台の `js/` と `index.html` の決まりで、`oz/tools/` の標準の決まりが加わる）。土台の `tools/check.mjs` の先頭のコメントは、OZ Engine のリポジトリ（ozengine-web）と `tools/checkRepo.mjs`（ゲームには写さない）に触れている。写した先に無いファイルを指すが、そのままでよい（ゲームの流れで直してよい）。
*   ゲームの `tools/` は検査の対象にしない（`oz/tools/` を import するので、ゲーム側の範囲 `GAME_SCOPE` には入れられない）。
*   検査をまだ持たないゲームに入れるとき: 土台の `js/` を元にしたゲームは、OZ Engine のリポジトリの `D:\ozlab\ozengine-web\tools\check.mjs` を写し（読む許可を求められたら、許可してよい）、表（`FORBIDDEN_TOKENS` の `allowedIn`・`NAMES`・`DOC_FILES` など）をゲームの `js/` と開発資料に合わせる。土台を元にしないゲームは、上の最小の形で作る。自前の検査のスクリプトを持つゲームは、この形に置き換える REQ をゲームの流れで作る。初めて動かして既存の `js/` に標準の決まり（3章）の違反が出たら、表では外せないので、`js/` を直す REQ をゲームの流れで作る。

## 2. 表の書き方
表は `defineRules({ … })` で作る。項目は次のとおり（`oz/tools/checkRunner.mjs` の表の型のドキュメントコメントと同じ意味）。必須の項目が無い、または知らない項目名があると、検査は `Error` で止まる（綴りの誤りで検査が黙って外れないように）。必須でない項目は、書かなければその検査をしない。

| 項目 | 必須 | 意味 |
| --- | --- | --- |
| `SOURCE_ROOTS` | 必須 | 検査するソースのフォルダ（その下を再帰的にたどる）。`oz/`・`.`・空文字（ルート全体）は入れられない（`Error` になる。ゲームの検査は `oz/` の中を集めない。`oz/` が書き換わっていないことは `oz/SETUP.md` の「`oz/` の確かめ方」の指紋の照合で確かめる） |
| `SOURCE_EXTENSIONS` | 必須 | ソースとして検査するファイルの拡張子（例 `['.js', '.mjs']`） |
| `GAME_SCOPE` | 必須（ゲームの表だけ） | 3章の標準の決まりを当てるゲーム側の範囲の glob（例 `['js/**']`）。`oz/` で始まる glob は入れられない |
| `SKIP_PATHS` | 任意 | 集めない・検査しないパス（同梱した外部のファイルなど） |
| `HTML_FILES` | 任意 | 検査するルートの HTML の入口（例 `['index.html']`） |
| `HTML_FORBIDDEN_REFS` | 任意 | ルートの HTML の入口が参照してはいけない先（glob）。`tools/**`・`oz/tools/**` は標準の決まりで足される |
| `HTML_ALLOWED_REFS` | 任意 | ルートの HTML の入口が参照してよい先（glob の一覧）。書くと、一覧のどれにも合わない参照先がすべて違反（空の一覧なら、見る参照先はすべて違反）。見る参照先は `HTML_FORBIDDEN_REFS` と同じ（開始タグの `src`・`href` と import map の `imports` の値。`/` で終わる値も見る。HTML コメントの中・空の値は見ない）。外部の URL（スキーム付き・`//` 始まり）は見ない。参照してはいけない先（`HTML_FORBIDDEN_REFS` と標準の決まりの `tools/**`・`oz/tools/**`）に合う参照先は、一覧に合っていてもそちらの違反（1件）。例 `['js/**', 'assets/**', 'oz/index.js', 'oz/three/index.js', 'oz/three/vendor/**']` |
| `IMPORT_MAP` | 任意 | HTML の import map と同じ置き換え。無いと裸の指定（`oz`・`three` など）は解決できず、違反になる |
| `DEPENDENCIES` | 任意 | import の向き。`{ from, allow }[]`。上から順に、import する側のパスに最初に合った行を使い、`allow`（許す先の glob）に合わない import は違反。どの行にも合わないファイルは、許す先の制限なし |
| `DENIED_IMPORTS` | 任意 | import してはいけない先。`{ scope, targets, except, message }[]`。`scope` に合うファイルの import の解決先が `targets` に合い `except` に合わなければ違反。`DEPENDENCIES` の行が無いファイルにも当たる。1つの import に違反は1件だけ（拒否に当たったら `DEPENDENCIES` の照合はしない） |
| `FORBIDDEN_TOKENS` | 任意 | 決まった場所の外で使ってはいけない語（責務の持ち主を守る）。`{ rule, scope, allowedIn, patterns, message }[]`。`scope` のファイルのうち `allowedIn` に合わないものに、`patterns`（`g` 付きの正規表現）を、コメント・リテラルを空白にしたコードに当てる。代入を見る式は `oz/tools/checkTokens.mjs` の `assignTo(式)` で作る。3章の標準の決まりと同じ語の行は書かない（二重に出る） |
| `FORBIDDEN_LITERALS` | 任意 | 決まった場所の外で書いてはいけない文字列（責務の持ち主を守る）。`{ rule, scope, allowedIn, patterns, message }[]`。`scope` のファイルのうち `allowedIn` に合わないもので、文字列リテラルの中身の全体が `patterns` のどれかに合ったら違反（1つのリテラルに1つの行で1件）。`^`・`$` は要らない（全体の一致はエンジンが見る）。`g`・`y`・`m` の旗は外して当てる。例: キーの値（`'ArrowLeft'`・`'KeyA'` など）を `js/keymap.js` の外に書かせない |
| `NAMES` | 任意 | 名前の値の置き場。`{ file, scope, rule, allowLiterals }`。`file`（例 `js/names.js`）に書いた名前の値を、`scope` のほかのファイルが文字列で直書きしていたら違反（`rule` が違反の決まりの名前）。`allowLiterals` は必須の中身で、`{ value, scope }[]`。`scope` に合うファイルでは、その値を直書きとみなさない。使わないなら空の配列 `[]` を書く（省くと検査が `Error` で止まる） |
| `HEAD` | 任意 | 責務定義の印と行数の上限。`{ scope, marker, maxLines }`。`scope` に合うソースと HTML だけを見る（ルートの HTML も見るなら `scope` に `*.html` などを入れる） |
| `DOC_COMMENTS` | 任意 | ドキュメントコメントを求める範囲と、そのうち 0字下げの const・let にも求める範囲。`{ scope, consts }` |
| `SAMPLE_MARKERS` | 任意 | サンプルコードの目印を検査する範囲と目印の文字。`{ scope, whole, begin, end }` |
| `REEXPORT_ONLY` | 任意 | 再exportだけにするファイルの glob の一覧 |
| `DOC_FILES` | 任意 | ルートの開発資料（本体と分冊）のファイル名の形と、大きさの目安・本文の始まりの見出しの形。`{ pattern, maxChars, maxItemChars, bodyStart }` |
| `TEST_PLACEMENT` | 任意 | 自動テストの名前と置き場。`{ testGlob, testName, runnerName }`（ゲームに自動テストが無ければ要らない） |

*   範囲の指定（`scope`・`allowedIn`・`from`・`allow`・`targets`・`except` など）は、ルートからのパスの glob（`**` は `/` を含む任意の並び、`*` は `/` を含まない任意の並び）。
*   `FORBIDDEN_LITERALS` が見る文字列リテラルは `NAMES` の直書きの検査と同じ（引用符の文字列と、`${` を含まずタグ付きでないテンプレートリテラル。どちらも空でないもの。import・export の指定と import 属性の値、`${` を含むテンプレート、タグ付きテンプレート、正規表現リテラル、コメントの中は見ない。中身のエスケープは解かず、元の文字のまま当てる）。`NAMES` の名前の値と同じ値を `FORBIDDEN_LITERALS` でも見張ると、同じ所に違反が2件出るので、同じ値を両方で見張らない。
*   語の式は、語の前後に区切り `(?<![\w$])` と `(?![\w$])` を付ける（`\b` は `$` を語の文字として扱わない）。
*   使い方の例は、1章の最小の形のほか、OZ Engine の土台の `tools/check.mjs`（層の import の向き・責務の持ち主・名前の値の置き場・書き方の検査の範囲・開発資料の大きさを全部書いた表）にある。
*   表を変えるときの手順（何を変えたらどの項目を直すか）は、土台の `tools/check.mjs` の先頭のコメント「書き足す手順」にある。検査するフォルダ（`SOURCE_ROOTS`）を足したら、`HEAD`・`DOC_COMMENTS`・`SAMPLE_MARKERS` の範囲にそのフォルダを入れるかを見直す。`.js`・`.mjs` 以外の拡張子のソースを置くことにしたら `SOURCE_EXTENSIONS` を直す。

## 3. エンジンの標準の決まり
`oz/tools/checkGame.mjs` が、どのゲームにも当てはまる決まりを持ち、ゲームの表に自動で足す。**ゲームの表で外せない**（外す口は無い）。

*   **語（`GAME_SCOPE` の中のどこでも使えない）:**
    *   責務の持ち主: `localStorage`（エンジンの `Storage` を使う）、`AudioContext`・`webkitAudioContext`（エンジンの `Sound` を使う）。
    *   利用側の基礎処理: `requestAnimationFrame`・`addEventListener`・`getContext`。
    *   時間の取得: `performance.now`・`Date.now`・`new Date()`（引数なし）・`.timeStamp`・`.currentTime`（実の日付はエンジンの `Engine.today()` を使う。`oz/ENGINE_API.md` 11章）。
    *   windowへの追加: `window.名前`・`window[…]` への代入、`Object.defineProperty(window, …)` など。
*   **import の向き:** `GAME_SCOPE` のファイルは、エンジンの入口（`oz/index.js` と `oz/three/index.js`）以外の `oz/` の中（内部の実装・同梱の Three.js（import map の名前 `three`）・`oz/tools/`）を import できない（`importの向き` の違反）。Three.js を `three` で import しても拒否されるように、表に `IMPORT_MAP` を書くこと。
*   **HTML の参照先:** ルートの HTML の入口は、`tools/`・`oz/tools/` を参照できない。
*   **検査の対象:** ゲームの検査は `oz/` の中を集めない（`SOURCE_ROOTS` に `oz`・`.`・空文字を入れると `Error` になる）。
*   `GAME_SCOPE`（標準の決まりを当てるゲーム側の範囲）は表の必須の項目で、`oz/` で始まるものは入れられない。
*   細かい対象外（判定できないもの）は、`oz/tools/checkGame.mjs` の先頭のコメント「検査しないもの」を読む。

**どの決まりが、憲法に貼る文面（`oz/SETUP.md` の「憲法に貼る文面」）のどの項を検査するか**（検査できない決まりは、文面だけにある）

| 標準の決まり（違反の決まりの名前） | 検査する文面の項 |
| --- | --- |
| 語: `localStorage`・`AudioContext`（責務の持ち主） | 音と保存はエンジンを使う |
| 語: `requestAnimationFrame`・`addEventListener`・`getContext`（利用側の基礎処理） | 基礎処理の直書き禁止 |
| 語: 時間の取得（`performance.now` など） | 時間の受け渡し |
| 語: window への追加 | グローバル汚染の禁止 |
| import の向き: `oz/` の入口以外の import の拒否 | 入口の一本化（`oz/src/`・`oz/three/src/`・`three`・`oz/tools/` の import）、エンジンの不足への対応（内部への依存を回避策にしない） |
| HTML の参照先: `tools/`・`oz/tools/` | 決まりの検査 |
| （検査なし。設定と指紋の照合が守る） | エンジンの編集禁止、エンジンの内部を読むことの禁止 |
| （検査なし） | 前置き、エンジンの更新の後、エンジンの不足への対応（止めて伝えること）、スプライトJSの手編集禁止、ロジックと描画の分離、Canvas 状態の保護 |

## 4. 憲法1章の検査コマンド
ゲームの憲法 1章の「検査コマンド」には、`node tools/check.mjs`（ゲームのルートで実行する。合格なら終了コード 0）と書く。Node.js が入っていなければ「なし」とする。

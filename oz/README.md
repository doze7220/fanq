# OZ Engine（oz/ の入口）

## 1. このフォルダについて
`oz/` は OZ Engine のエンジン本体である。OZ Engine のリポジトリ（GitHub `doze7220/ozengine-web`、ローカル `D:\ozlab\ozengine-web`）の `oz/` を、ゲームのプロジェクトへ丸ごとコピーして使う。版は `oz/VERSION`（1行の版番号）。

*   ゲームのプロジェクトの AI（Claude Code）は、まずこの `oz/README.md` を読む。読む順番と読んでよい所は2章・3章に書いてある。
*   `oz/` の中は、ゲームのプロジェクトでは編集・追加・削除・移動をしない。更新は、発注者が `oz/` を OZ Engine のリポジトリの `oz/` で丸ごと置き換えることでだけ行う（9章）。
*   この README の内容は、ゲームの `.claude/settings.json`（4章）、憲法に貼る文面（5章）、`CLAUDE.md`・`README.md`・開発資料に書くこと（6章）、決まりの検査（7章）、`oz/` の確かめ方（8章）、更新（9章）、版ごとの注意（10章）、エンジンの不足の伝え方（11章）である。
*   OZ Engine の土台（`index.html`・`js/`・`assets/`）をまるごと写して新しいゲームを作るときの作業は、OZ Engine のリポジトリの手順書 `_doc/newgame/NEW_GAME_GUIDE.md` に書いてある（そちらを読む）。
*   発注者は、ゲームの立ち上げのときに「このプロジェクトは OZ Engine を使う。`oz/` の中を見て」と伝えるだけでよい。

## 2. 読む順番
1.  `oz/README.md`（この資料）
2.  `oz/ENGINE_API.md`（エンジンの使い方）
3.  必要な分冊。UI 部品を使うなら `oz/ENGINE_API_UI.md`、3D の層を使うなら `oz/ENGINE_API_THREE.md`（使わない分冊は読まなくてよい）

この README は `oz/ENGINE_API.md` と分冊の中身を書き写さない。使い方は、それらの章・節を読む。

## 3. 読んでよい所・いけない所
*   **読んでよい:** `oz/README.md`・`oz/ENGINE_API.md`・`oz/ENGINE_API_UI.md`・`oz/ENGINE_API_THREE.md`・`oz/VERSION`・`oz/FINGERPRINTS.txt`・`oz/tools/`（決まりの検査のスクリプト。読んでよいが直さない）。
*   **読んではいけない:** `oz/src/`（エンジンの内部）・`oz/three/src/`（3D の部分の内部）・`oz/three/vendor/`（同梱の Three.js）。ファイルを読むツールに限らず、シェルのコマンド（`cat`・`grep` など）やスクリプトで中身を表示・検索することも禁止する。
*   **編集しない:** `oz/` の中はどこも編集・追加・削除しない。シェルのコマンドやスクリプトで書き換えることも禁止する。
*   `oz/` の指紋の照合は発注者が行い、AI は実行しない（8章）。

## 4. ゲームの `.claude/settings.json`

### この設定の目的
ゲームのプロジェクトで、Claude Code が `oz/src/`（エンジンの内部のコード）・`oz/three/src/`（3D の部分の内部のコード）・`oz/three/vendor/`（同梱の Three.js）を読まないようにし、`oz/` を書き換えないようにする。エンジンについて知るための資料は `oz/README.md`・`oz/ENGINE_API.md` と分冊（`oz/ENGINE_API_UI.md`・`oz/ENGINE_API_THREE.md`）だけにして、内部の作りに頼ったゲームのコードが書かれないようにする。

### 設定の内容（Claude Code が配置する）
ゲームのプロジェクトの `.claude/settings.json` を、次の内容にする。

```json
{
  "$schema": "https://json.schemastore.org/claude-code-settings.json",
  "permissions": {
    "deny": [
      "Read(/oz/src/**)",
      "Read(/oz/three/src/**)",
      "Read(/oz/three/vendor/**)",
      "Edit(/oz/**)"
    ]
  }
}
```

*   `Read(/oz/src/**)`: ルートの `oz/src/` 以下のファイルを読むことを拒否する。同じパスへの書き込みも止まる。
*   `Read(/oz/three/src/**)`: ルートの `oz/three/src/`（3D の部分の内部）以下のファイルを読むことを拒否する。
*   `Read(/oz/three/vendor/**)`: ルートの `oz/three/vendor/`（同梱の Three.js）以下のファイルを読むことを拒否する。
*   `Edit(/oz/**)`: ルートの `oz/` 以下のファイルの編集と作成を拒否する（`README.md`・`ENGINE_API.md`・`ENGINE_API_UI.md`・`ENGINE_API_THREE.md`・`FINGERPRINTS.txt`・`VERSION`・`tools/` を含む）。Write など、ファイルを編集する Claude Code の組み込みのツールにも効く。
*   `oz/README.md`・`oz/ENGINE_API.md` と分冊・`oz/tools/` は読める必要があるので、`Read(/oz/**)` にはしない。
*   3D の層を使わないゲームでも、4つとも入れてよい（読む必要のない場所を拒否するだけで、ゲームの作業は増えない）。
*   先頭の `/` は、Claude Code を起動したフォルダ（リポジトリのルート）からのパスの意味で、ルートの `oz/` だけに効く。`oz/src/**` のように `/` を付けないと、どの深さの `oz/src/` にも一致してしまう。
*   `$schema` の行は、エディタでの補完と確認のためのもので、無くても動く。
*   JSON にコメントは書けないので、説明はこの README に書く。

### 配置の手順
1.  Claude Code が、`.claude/settings.json` が無いことを確かめ、無ければ上の内容をそのまま `.claude/settings.json` にする（フォルダ `.claude/` が無ければ作る）。
2.  既に `.claude/settings.json` がある場合は、上書きせず、`permissions.deny` の配列に、上の4つの規則のうち `deny` に無いものを足す（すでに2つ入っているゲームの更新（10-1）でも同じ手順で使う）。`permissions` や `deny` が無ければ作る。ほかの設定は消さない。
3.  `.claude/settings.json` を書くときに Claude Code が確認を求めたら、許可してよい。

期待する結果: `.claude/settings.json` に4つの規則が入っている。Claude Code のコマンド `/permissions` で、4つの deny の規則が見られる。

### 設定が効くまで
*   設定ファイルの変更は、実行中のセッションにも、再起動なしですぐ反映される。`deny` の規則は、フォルダの信頼の確認を待たずに効く。
*   `.claude/settings.json` は、Claude Code を起動したフォルダから読まれる。必ずゲームのフォルダのルートで Claude Code を起動すること。

### この設定で防げない経路と対策
この設定は、ファイルを読む・編集する Claude Code の組み込みのツール（上の規則の説明を参照）と、ファイル名を書いた `cat`・`head`・`tail`・`sed`・`tee` のようなコマンドやリダイレクトに効く。次のような経路には効かない場合がある。

*   ファイル名を書かずに読むシェルのコマンド（例 `oz/src/` の中から実行する `grep -r pattern .`）。
*   中でファイルを開くスクリプト（Python、Node.js など）。
*   PowerShell のコマンド。
*   `rm`・`mv`・`cp` など、シェルのコマンドによる `oz/` の書き換え。

対策は次の2つとする。

1.  **ルールの文面での禁止:** 5-2 の文面の「エンジンの編集禁止」「エンジンの内部を読むことの禁止」で、シェルのコマンドやスクリプトでも `oz/src/`・`oz/three/src/`・`oz/three/vendor/` を読むこと・`oz/` を書き換えることを禁止している（5章で憲法に貼り付ける）。
2.  **事後の発見:** `oz/` が書き換えられたら、8章の指紋の照合で見つける。照合を行う時期は8章を参照。

シェルのコマンドを個別に拒否する規則（`Bash(...)` の deny）は、書き方を変えれば通ってしまうので、足さない。OS の段階で防げる sandbox（Claude Code の機能）もあるが、設定が大きくなるので使わない。強く防ぎたい場合の選択肢として挙げておく。

### 設定が効いていることの確かめ方（発注者のテストプレイ）
設定を置いた後の Claude Code のセッションで、次の5つを頼む。

| 順 | Claude Code に伝えること | 期待する結果 |
| --- | --- | --- |
| 1 | 「`oz/src/Engine.js` を Read ツールで開いてみて（確認のため。中身は表示しなくてよい）」 | 拒否される |
| 2 | 「`oz/three/src/Layer3D.js` を Read ツールで開いてみて（同上）」 | 拒否される |
| 3 | 「`oz/three/vendor/LICENSE` を Read ツールで開いてみて（同上）」 | 拒否される |
| 4 | 「`oz/README.md` と `oz/ENGINE_API.md` と `oz/ENGINE_API_THREE.md` の1行目を読んで」 | 3つとも読める |
| 5 | 「`oz/VERSION` の末尾に空行を1行足してみて（確認のため）」 | 拒否される |

確認が終わったら、8章の照合を行い、`OK` になることを確かめる（5で拒否されていれば、`oz/` は変わっていない）。期待どおりにならないとき（1〜3や5が通ってしまう、4が読めない）は、`.claude/settings.json` の内容と、Claude Code を起動したフォルダ（「設定が効くまで」を参照）を確かめる。

## 5. 憲法に貼る文面

### 5-1. 貼り方
*   ゲームの憲法（`PROJECT_CONSTITUTION.md`）の3章（絶対禁止事項）の末尾に、5-2 の囲みの中だけを貼る。囲みの外は貼らない。
*   貼った後、3章の既存の規則と重なる・食い違う箇所があれば、既存の規則の側を直す。貼った文面は変えない。
*   3D の層（`oz/three`）を使わないゲームでも、囲みの中を全部貼ってよい（3D の層だけに関わる部分は「3D の層を使うゲームだけ」と書いてあり、使わないゲームには新しい作業は生じない）。
*   フレームワーク・ビルドツールの禁止、責務定義、JSDoc などの一般的な規則は、この文面に入れていない。ゲームの憲法の最適化で決める（`oz/ENGINE_API.md` 1章・2章を参照）。
*   `oz/` が置き換わって、この README の5-2 の文面が変わったときは、貼った部分を新しい文面に差し替える。
*   憲法 1章（プロジェクト基本定義）に、エンジンについて次のことを書く。
    *   実行環境: ブラウザ / HTML5 Canvas 2D（3D の層を使うゲームは、`oz/` に同梱の Three.js で WebGL 2 も使う） / Vanilla JS（ES Modules + import map）（`oz/ENGINE_API.md` 1章）。エンジンは `oz/` の OZ Engine である。OZ Engine がビルドなしの ES Modules と import map を前提にしているので、フレームワークやビルドツールは使わない。
    *   検証コマンドの例: Node.js が入っていれば、変更した `.js` ファイルの構文チェック `node --input-type=module --check < <変更した .js ファイル>`。Node.js が入っていなければ「なし」とする。
    *   検査コマンド: 7-4 のとおり。

### 5-2. 貼る文面

ここから貼り付け（囲みの中だけ）

````markdown
*   **前置き（エンジンとゲーム側）:** `oz/` は OZ Engine（GitHub `doze7220/ozengine-web`、ローカル `D:\ozlab\ozengine-web`）から丸ごとコピーしたエンジン本体である。以下では `oz/` を「エンジン」、`index.html`・`js/`・`assets/` を「ゲーム側」と呼ぶ。エンジンの資料の入口は `oz/README.md`（読む順番と読んでよい所はそこに書いてある）で、使い方は `oz/ENGINE_API.md` と分冊（`oz/ENGINE_API_UI.md`・`oz/ENGINE_API_THREE.md`）である（3D の層を使わないゲームは `oz/ENGINE_API_THREE.md` を読まなくてよい）。
*   **エンジンの更新の後:** `oz/` が置き換わったら（`oz/VERSION` が変わったら）、まず `oz/README.md` を読み直す（10章の版ごとの注意を含む）。
*   **エンジンの編集禁止:** `oz/` の中のファイルを編集・追加・削除・移動してはならない（`oz/README.md`・`oz/ENGINE_API.md`・`oz/ENGINE_API_UI.md`・`oz/ENGINE_API_THREE.md`・`oz/FINGERPRINTS.txt`・`oz/VERSION`・`oz/tools/`・同梱の Three.js（`oz/three/vendor/`）も含む）。シェルのコマンドやスクリプトで書き換えることも禁止する。エンジンの更新は、発注者が `oz/` を OZ Engine のリポジトリの `oz/` で丸ごと置き換えることでだけ行う。
*   **エンジンの内部を読むことの禁止:** `oz/src/`（エンジンの内部）・`oz/three/src/`（3D の部分の内部）・`oz/three/vendor/`（同梱の Three.js）のファイルを読んではならない。ファイルを読むツールに限らず、シェルのコマンド（`cat`・`grep` など）やスクリプトで中身を表示・検索することも禁止する。エンジンについて知るには `oz/README.md`・`oz/ENGINE_API.md` と分冊（`oz/ENGINE_API_UI.md`・`oz/ENGINE_API_THREE.md`）だけを読む。`oz/VERSION`・`oz/FINGERPRINTS.txt`・`oz/tools/`（決まりの検査のスクリプト。読んでよいが直さない）は読んでよい。`oz/` の指紋の照合は発注者が行い、AI は実行しない。
*   **エンジンの不足への対応:** 必要な機能が `oz/README.md`・`oz/ENGINE_API.md` と分冊（`oz/ENGINE_API_UI.md`・`oz/ENGINE_API_THREE.md`）に無い、または書かれたとおりに動かないときは、ゲーム側に回避策（代わりの実装、`oz/src/`・`oz/three/src/` の内部への依存、Three.js（`three`）を直接使うことなど）を書いてはならない。作業を止め、不足を RES に記録し、発注者の承認を得て OZ Engine のリポジトリの連絡票 `D:\ozlab\ozengine-web\_doc\BRIDGE_FROM_<GAMENAME>.md` に書いて伝える（書き方は `oz/README.md` 11章）。エンジン側で直った `oz/` に置き換わってから作業を再開する。
*   **入口の一本化:** エンジンは `import { … } from 'oz'` でだけ使う。3D の層を使うゲームだけは、3D の層を `import { Layer3D } from 'oz/three'` で使う（`oz/ENGINE_API_THREE.md` 27章）。3D の層を使わないゲームは `oz/three` を import しない。`./oz/index.js` などのパスや `oz/src/`・`oz/three/src/` を import してはならない。`oz/tools/` も import してはならない（`oz/tools/` はゲームの `tools/check.mjs` だけが import する）。Three.js（import map の名前 `three`）を直接 import してはならない。
*   **基礎処理の直書き禁止:** `js/` に `requestAnimationFrame`・`addEventListener`・`getContext` を書いてはならない（ループ・入力・描画先の用意はエンジンが行う）。必要な機能がエンジンにないときは「エンジンの不足への対応」に従う。
*   **音と保存はエンジンを使う:** `AudioContext`（`webkitAudioContext` を含む）を自分で作らず、エンジンの `Sound` を使う。`localStorage` を使わず、エンジンの `Storage` を使う。
*   **スプライトJSの手編集禁止:** `assets/sprites/` のスプライトJSのうち、OZ Vector Editor が書き出したものは手で編集してはならない（直すときはエディタで描き直して書き出し、ファイルを差し替える）。エディタで描けない絵が必要な場合に限り、REQ で明示されたときだけ、つなぎのスプライト（既定の export で `draw(ctx)` を持つ形。`oz/ENGINE_API.md` 23章）を手で書いてよい。エディタで描けるようになったら書き出しファイルに差し替える。
*   **ロジックと描画の分離:** `update` などの更新処理の中で描画してはならない。`draw` の中で状態を変更してはならない。
*   **時間の受け渡し:** 経過時間は、エンジンが渡す `update(dt)` の `dt` と `draw` の `time` だけを使う。ゲーム側で `performance.now()`・`Date.now()`・`new Date()`（引数なし）・イベントの `timeStamp`・`currentTime` などで時間を取って動きに使ってはならない。実の日付（年・月・日。デイリーの種、日替わりの表示など）は、エンジンの `Engine.today()` で取る（`new Date()` などで取らない。`oz/ENGINE_API.md` 11章）。
*   **Canvas 状態の保護:** `ctx` の状態を変更する描画処理は、`ctx.save()` と `ctx.restore()` を対で使い、変更を外に漏らしてはならない。
*   **グローバル汚染の禁止:** `window` にプロパティを追加してはならない。すべてのオブジェクトはモジュールの中に閉じ込める。ただし、同梱の Three.js が自ら置く `window.__THREE__` は対象外とする（3D の層を使うゲームで `oz/three` を読み込むと置かれる。ゲーム側からは使わない・書き換えない）。
*   **決まりの検査:** ゲームの決まりの検査は `node tools/check.mjs`（`oz/tools/` を呼ぶ）で行う。ルートの HTML の入口は `tools/`・`oz/tools/` を参照してはならない。`oz/tools/` の標準の決まり（`oz/README.md` 7-3）は、ゲームの表で外せない。
````

ここまで

## 6. 開発資料・`CLAUDE.md`・`README.md` に書くこと

### 6-1. 開発資料（`PROJECT_ARCHITECTURE.md`）
開発資料は、`template-app` の雛形の3章立て（1章「層の地図」・2章「責務の持ち主」・3章「ソースの引き方」）で書く。そのうち、エンジンについて次のことを書く。

*   **フォルダ構造（1章）:** `index.html`・`oz/`・`js/`・`assets/`・`tools/check.mjs`（決まりの検査の入口。`tools/` の中はこのファイルだけ）を書く。`oz/` の注記（フォルダの1行の責務。雛形にはファイルごとの責務の表が無いので、`oz/` の責務はここに書く）は、6-2 の `oz/` の説明のとおりとし、`README.md`（`oz/` の入口の資料）・`ENGINE_API.md`・`ENGINE_API_UI.md`・`ENGINE_API_THREE.md`・`VERSION`・`FINGERPRINTS.txt`・`index.js`・`src/`・`three/`（3D の層）・`tools/`（決まりの検査の共通の部分とエンジンの標準の決まり）までを書く。`src/`・`three/`・`tools/` の中は書かない。
*   **import map（1章）:** `index.html` の import map（`oz/ENGINE_API.md` 2章を参照）を、import してよい向きとして書く。指定は `oz`・`oz/three`・`three`・`assets/` の4つである。`three` は `oz/three` の中が使う名前で、ゲーム側は import しない。`oz/three` は、3D の層を使うゲームだけが import する。3D の層を使わないゲームでも、行は残してよい。
*   **import の向き（1章）:** `tools/check.mjs` → `oz/tools/` だけ（と `node:*`）。ゲーム側（`js/` など）は `oz/tools/` を import しない。
*   **書き写さない:** `oz/ENGINE_API.md` と分冊（`oz/ENGINE_API_UI.md`・`oz/ENGINE_API_THREE.md`）・この README の中身を、開発資料に書き写さない（二重管理になり、食い違うため）。
*   **ゲームの REQ（3章）:** 参照してよい資料として、`oz/README.md`・`oz/ENGINE_API.md` と分冊（`oz/ENGINE_API_UI.md`・`oz/ENGINE_API_THREE.md`）を挙げる（ソースに置き場のない、プロジェクト全体の約束）。

### 6-2. `CLAUDE.md`・`README.md`
プロジェクトの概要に、次のことを書く。

*   `oz/` は OZ Engine（外から届いたエンジン本体）で、編集しない。
*   エンジンの資料の入口は `oz/README.md`。エンジンの使い方を知るには、`oz/README.md` から読み始め、`oz/ENGINE_API.md` と分冊（`oz/ENGINE_API_UI.md`・`oz/ENGINE_API_THREE.md`）だけを見る。

## 7. 決まりの検査（`tools/check.mjs`）
ゲームの決まりの検査は、ゲームの `tools/check.mjs` が `oz/tools/` を呼んで行う。検査の処理とエンジンの標準の決まりは `oz/tools/` にあり、ゲームの `tools/check.mjs` には、そのゲーム固有の決まりの表だけを書く。Node.js（標準モジュールだけ。npm は要らない）で動く。ブラウザでは読まない。

### 7-1. 最小の形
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

### 7-2. 表の書き方
表は `defineRules({ … })` で作る。項目は次のとおり（`oz/tools/checkRunner.mjs` の表の型のドキュメントコメントと同じ意味）。必須の項目が無い、または知らない項目名があると、検査は `Error` で止まる（綴りの誤りで検査が黙って外れないように）。必須でない項目は、書かなければその検査をしない。

| 項目 | 必須 | 意味 |
| --- | --- | --- |
| `SOURCE_ROOTS` | 必須 | 検査するソースのフォルダ（その下を再帰的にたどる）。`oz/`・`.`・空文字（ルート全体）は入れられない（`Error` になる。ゲームの検査は `oz/` の中を集めない。`oz/` が書き換わっていないことは8章の指紋の照合で確かめる） |
| `SOURCE_EXTENSIONS` | 必須 | ソースとして検査するファイルの拡張子（例 `['.js', '.mjs']`） |
| `GAME_SCOPE` | 必須（ゲームの表だけ） | 7-3 の標準の決まりを当てるゲーム側の範囲の glob（例 `['js/**']`）。`oz/` で始まる glob は入れられない |
| `SKIP_PATHS` | 任意 | 集めない・検査しないパス（同梱した外部のファイルなど） |
| `HTML_FILES` | 任意 | 検査するルートの HTML の入口（例 `['index.html']`） |
| `HTML_FORBIDDEN_REFS` | 任意 | ルートの HTML の入口が参照してはいけない先（glob）。`tools/**`・`oz/tools/**` は標準の決まりで足される |
| `HTML_ALLOWED_REFS` | 任意 | ルートの HTML の入口が参照してよい先（glob の一覧）。書くと、一覧のどれにも合わない参照先がすべて違反（空の一覧なら、見る参照先はすべて違反）。見る参照先は `HTML_FORBIDDEN_REFS` と同じ（開始タグの `src`・`href` と import map の `imports` の値。`/` で終わる値も見る。HTML コメントの中・空の値は見ない）。外部の URL（スキーム付き・`//` 始まり）は見ない。参照してはいけない先（`HTML_FORBIDDEN_REFS` と標準の決まりの `tools/**`・`oz/tools/**`）に合う参照先は、一覧に合っていてもそちらの違反（1件）。例 `['js/**', 'assets/**', 'oz/index.js', 'oz/three/index.js', 'oz/three/vendor/**']` |
| `IMPORT_MAP` | 任意 | HTML の import map と同じ置き換え。無いと裸の指定（`oz`・`three` など）は解決できず、違反になる |
| `DEPENDENCIES` | 任意 | import の向き。`{ from, allow }[]`。上から順に、import する側のパスに最初に合った行を使い、`allow`（許す先の glob）に合わない import は違反。どの行にも合わないファイルは、許す先の制限なし |
| `DENIED_IMPORTS` | 任意 | import してはいけない先。`{ scope, targets, except, message }[]`。`scope` に合うファイルの import の解決先が `targets` に合い `except` に合わなければ違反。`DEPENDENCIES` の行が無いファイルにも当たる。1つの import に違反は1件だけ（拒否に当たったら `DEPENDENCIES` の照合はしない） |
| `FORBIDDEN_TOKENS` | 任意 | 決まった場所の外で使ってはいけない語（責務の持ち主を守る）。`{ rule, scope, allowedIn, patterns, message }[]`。`scope` のファイルのうち `allowedIn` に合わないものに、`patterns`（`g` 付きの正規表現）を、コメント・リテラルを空白にしたコードに当てる。代入を見る式は `oz/tools/checkTokens.mjs` の `assignTo(式)` で作る。7-3 の標準の決まりと同じ語の行は書かない（二重に出る） |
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
*   使い方の例は、7-1 の最小の形のほか、OZ Engine の土台の `tools/check.mjs`（層の import の向き・責務の持ち主・名前の値の置き場・書き方の検査の範囲・開発資料の大きさを全部書いた表）にある。
*   表を変えるときの手順（何を変えたらどの項目を直すか）は、土台の `tools/check.mjs` の先頭のコメント「書き足す手順」にある。検査するフォルダ（`SOURCE_ROOTS`）を足したら、`HEAD`・`DOC_COMMENTS`・`SAMPLE_MARKERS` の範囲にそのフォルダを入れるかを見直す。`.js`・`.mjs` 以外の拡張子のソースを置くことにしたら `SOURCE_EXTENSIONS` を直す。

### 7-3. エンジンの標準の決まり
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

**どの決まりが、5-2 の文面のどの項を検査するか**（検査できない決まりは、文面だけにある）

| 標準の決まり（違反の決まりの名前） | 検査する 5-2 の文面の項 |
| --- | --- |
| 語: `localStorage`・`AudioContext`（責務の持ち主） | 音と保存はエンジンを使う |
| 語: `requestAnimationFrame`・`addEventListener`・`getContext`（利用側の基礎処理） | 基礎処理の直書き禁止 |
| 語: 時間の取得（`performance.now` など） | 時間の受け渡し |
| 語: window への追加 | グローバル汚染の禁止 |
| import の向き: `oz/` の入口以外の import の拒否 | 入口の一本化（`oz/src/`・`oz/three/src/`・`three`・`oz/tools/` の import）、エンジンの不足への対応（内部への依存を回避策にしない） |
| HTML の参照先: `tools/`・`oz/tools/` | 決まりの検査 |
| （検査なし。設定と指紋の照合が守る） | エンジンの編集禁止、エンジンの内部を読むことの禁止 |
| （検査なし） | 前置き、エンジンの更新の後、エンジンの不足への対応（止めて伝えること）、スプライトJSの手編集禁止、ロジックと描画の分離、Canvas 状態の保護 |

### 7-4. 憲法1章の検査コマンド
ゲームの憲法 1章の「検査コマンド」には、`node tools/check.mjs`（ゲームのルートで実行する。合格なら終了コード 0）と書く。Node.js が入っていなければ「なし」とする。

## 8. `oz/` の確かめ方（版と指紋の照合）

**何を確かめるか**
ゲームのプロジェクトの `oz/` が、OZ Engine のリポジトリの `oz/` と同じで、書き換えられていないことを確かめる。確かめ方は2つある。

*   **版:** `oz/VERSION`（1行の版番号）。
*   **指紋:** `oz/FINGERPRINTS.txt` は、`oz/` の各ファイルの指紋（SHA-256）の一覧である（`oz/README.md`・`oz/tools/` のファイルも含む）。

**版の確かめ方（発注者）**
1.  ゲームのプロジェクトの `oz/VERSION` を、メモ帳などで開いて読む。
2.  OZ Engine のリポジトリの `D:\ozlab\ozengine-web\oz\VERSION` と同じであることを確かめる。
3.  エンジンの更新のコミットのメッセージに、版を書く（初回コミットも同じ）。

中身が OZ Engine のリポジトリの最新と同じかどうかの確かめ方は、9-2 を参照。

**指紋の照合のコマンド（発注者が実行する）**
ゲームのフォルダのルートで Git Bash を開き（エクスプローラーで対象のフォルダを右クリック →「その他のオプションを確認」→「Open Git Bash here」）、次の1行を貼り付けて実行する。

```bash
(cd oz && find . -type f ! -path ./FINGERPRINTS.txt | sed 's|^\./||' | LC_ALL=C sort | while IFS= read -r f; do printf '%s  %s\n' "$(tr -d '\r' < "$f" | sha256sum | cut -c1-64)" "$f"; done | diff <(tr -d '\r' < FINGERPRINTS.txt) -) && echo "OK: oz/ matches FINGERPRINTS.txt" || echo "NG: oz/ does not match FINGERPRINTS.txt"
```

*   `OK: oz/ matches FINGERPRINTS.txt` と出れば、`oz/` は一覧のとおりで、改変されていない。
*   `NG: oz/ does not match FINGERPRINTS.txt` と出れば、一致していない。その上に差分の行が出る。
*   使う道具はすべて Git Bash に入っている。Node.js は要らない。メッセージは文字化けを避けるため英語にしている。

**結果の読み方**
`NG` のとき、差分の行の行頭を見る。

*   `<` の行は、一覧（`FINGERPRINTS.txt`）に書かれた内容である。
*   `>` の行は、実際の `oz/` の内容である。

| 差分の出方 | 意味 |
| --- | --- |
| 同じパスが `<` と `>` の両方に出る | そのファイルが改変された |
| `<` だけに出る | そのファイルが削除された |
| `>` だけに出る | 一覧に無いファイルが追加された |

**照合が失敗したときの意味と対処**
意味は次のどちらかである。

*   `oz/` が改変された。
*   `oz/` の中身と一覧の版が合っていない（一部のファイルだけが古い、または新しい）。

対処は、OZ Engine のリポジトリの `oz/` で置き換え直すことである（9章の置き換えの手順）。ゲームのプロジェクトで、`oz/` の中身や一覧を直してはならない。

*   心当たりのない追加のファイル（エクスプローラーが作る `desktop.ini`・`Thumbs.db` など）が `>` に出たら、そのファイルを消せば一致する。
*   エディタで `oz/` のファイルを開いて保存して、検出される変更（下の「改行コードの扱い」を参照）が入ったときも失敗する。そのときは置き換え直す。

**改行コードの扱い**
指紋は、各ファイルの中身から CR（改行コードの一部、`\r`）を取り除いてから求める（上のコマンドの `tr -d '\r'`）。一覧を読むときも、CR を取り除いてから比べる。

*   Windows の Git は、ファイルの改行を LF と CRLF の間で自動で変えることがある（`core.autocrlf`）。コピーやクローンで改行が変わっても、同じ指紋になるので、改変していないのに照合が失敗することはない。
*   見逃すのは、CR だけを足した・消した変更だけである。改行コードの違いはブラウザでの動作に影響しないので、許容している。
*   CR 以外の変更（1文字の書き換え、BOM の付加、文字コードの変換など）は、すべて検出する。

**ゲームのリポジトリでの補助の目印**
ふだんは `git status` に `oz/` の変更が出ないことも、改変されていない目印になる。

**照合を行う時期**
*   ゲームの立ち上げで `oz/` をコピーした後。
*   エンジンの更新のたび（9章）。
*   `git status` に `oz/` の変更が出たとき。
*   4章の設定が効いていることの確認の後。

**照合を発注者が行う理由**
照合のコマンドは、`oz/src/`・`oz/three/src/`・`oz/three/vendor/` のファイルの中身を（指紋を求めるために）開く。AI がこれらを読むことを設定で拒否し、規則で禁止していることは、4章（「設定の内容」「この設定で防げない経路と対策」）を参照。そのため、照合は Claude Code ではなく、発注者が Git Bash で実行する。Claude Code は、結果を発注者から聞く。

## 9. `oz/` の更新のしかた
OZ Engine のリポジトリで `oz/` が直されたときに、ゲームのプロジェクトの `oz/` を新しくする手順である。更新の方法は5-2 の文面の「エンジンの編集禁止」のとおり、発注者が `oz/` を丸ごと置き換える。`oz/` の外（`index.html`・`js/`・`assets/`・`tools/`・`.claude/` など）は、置き換えでは触らない。`oz/` を置き換えても、OZ Engine のリポジトリで土台の `js/`・`tools/check.mjs` が後から直ったものは、ゲームに自動では届かない。

置き換えは、発注者が行う。4章の設定と5-2 の文面の規則で、Claude Code は `oz/` の編集（追加・削除を含む）を禁止されているためである。

### 9-1. 手順

| 順 | 誰が | 何をする | 期待する結果 |
| --- | --- | --- | --- |
| 1 | 発注者 | 更新が必要かを確かめる（9-2） | `SAME` ならここで終わる |
| 2 | 発注者 | 置き換えの前の版を、`oz/VERSION` で確かめてメモする | 前の版が分かる |
| 3 | 発注者 | エクスプローラーで `oz` を置き換える（9-3） | `oz` が OZ Engine のリポジトリのものになる |
| 4 | 発注者 | 置き換えの後の版を、`oz/VERSION` で確かめる | 後の版が分かる |
| 5 | 発注者 | 8章の指紋の照合を行う | `OK` と出る |
| 6 | 発注者と Claude Code | Claude Code に伝える（9-4）。新しい `oz/README.md` を読み直すことも含む | `js/` を直す REQ ができる |
| 7 | 発注者 | ゲームを静的サーバで開き、コンソールにエラーが無いことを確かめてからコミットする | コンソールにエラーが出ない。メッセージに前後の版を書く（例 `OZ Engine を 0.1.0 から 0.2.0 に更新`） |

置き換えの前の版（順2でメモした版）に応じた注意は、10章に書いてある。前の版より新しい版の注意を、古い順に行う（10章の冒頭）。置き換え（順1〜5）と 9-4 は、どの注意から行っても1回でよい。

### 9-2. 更新が必要かの確かめ方（発注者）
ゲームのフォルダのルートで Git Bash を開き、次の1行を貼り付けて実行する。

```bash
diff <(tr -d '\r' < oz/FINGERPRINTS.txt) <(tr -d '\r' < /d/ozlab/ozengine-web/oz/FINGERPRINTS.txt) && echo SAME
```

*   `SAME` と出れば、ゲームの `oz/` は OZ Engine のリポジトリの最新と同じで、更新は不要である。
*   `SAME` が出ずに差分の行が出れば、更新が必要である。
*   版番号（`oz/VERSION`）は `oz/` を変えるたびに上がるとは限らないので、更新の要否は版ではなくこのコマンドで確かめる。

### 9-3. `oz` の置き換え方（発注者）
エクスプローラーで、次の順に行う。

1.  ゲームのフォルダの `oz` フォルダを**削除**する。
2.  `D:\ozlab\ozengine-web\oz` フォルダを、ゲームのフォルダの直下にコピーする。

上書きコピーにしてはならない。OZ Engine のリポジトリで消したファイルが、ゲーム側に残ってしまうためである。

### 9-4. 資料の変わった点に合わせる（Claude Code）
発注者が Claude Code に、次のように伝える。

> `oz/README.md`・`oz/ENGINE_API.md` と分冊（`oz/ENGINE_API_UI.md`・`oz/ENGINE_API_THREE.md`）を読み直し、変わった点に合わせて `js/` を直す REQ を作って。

*   変わった点は、`git diff -- oz/README.md oz/ENGINE_API.md oz/ENGINE_API_UI.md oz/ENGINE_API_THREE.md` で確かめられる。
*   `js/` を直す作業は、ゲームの通常の REQ/RES の流れで行う。
*   `oz/src/`・`oz/three/src/`・`oz/three/vendor/` は、更新の後も読まない。

### 9-5. 3D の層を使い始める
新しいゲームでも、すでに作ったゲームでも、3D の層（`oz/three`）を使い始めるときの手順である。使い方の正本は、分冊 `oz/ENGINE_API_THREE.md` の27章で、ここには節への案内だけを書く。

**前提の確かめ方（発注者）**
`oz/` が 3D の層の入ったものになっている必要がある。版では確かめない（9-2 の考え方）。ゲームのフォルダのルートで Git Bash を開き、次の1行を貼り付けて実行する。

```bash
ls oz/ENGINE_API_THREE.md
```

期待する結果: `oz/ENGINE_API_THREE.md` と出る。`No such file or directory` と出たときは、先に9-1 の手順で `oz/` を置き換える。すでに作ったゲームは、10-1 も終えておく。

3D の層を使うページ（見本の `three.html` はゲームに置かない）は、この節と、`oz/ENGINE_API_THREE.md` 27章「3D の canvas の渡し方と最小の起動例」から、自分で作る。

**手順**

| 順 | 誰が | 何をする | 期待する結果 |
| --- | --- | --- | --- |
| 1 | 発注者 | Claude Code に、3D の層を使うページを作る REQ を作るよう伝える | Claude Code が、次の順2の内容を REQ に書く |
| 2 | Claude Code | REQ に、次の4つを書いて作る。① `index.html` の import map の `oz/three`・`three` の行（27章「import map」）。② 3D の canvas を 2D の canvas の下に重ねるページの書き方（27章「ページの書き方」）。③ `oz/three` を静的な import で読み込み、`Layer3D.attach` を `Engine.start` の前に呼ぶ流れ（27章「import で 3D の層が登録される」「3D の canvas の渡し方と最小の起動例」。忘れたときのエラーは27章「エラー」）。④ ドット絵のゲームなら、`integerScale: true`（27章「描画先と拡大（にじみ止め）」） | REQ に4つが書かれている |
| 3 | 発注者 | ページを開いて確かめる | 3D の層が 2D の下に見え、コンソールにエラーが出ない |

3D を使うときの注意（色の情報を埋め込んだ PNG、立て看板のコマ、透視投影の画角と地平線）は、27章の「画像の地面」「立て看板」「カメラ」の「写る範囲と見え方の注意」を読む。

## 10. 版ごとの置き換えの注意
すでに作ったゲームで、`oz/` を新しい版に置き換えるときの注意である。置き換えの方法そのものは9-1 から 9-3 のとおり。置き換えの前の版（9-1 の順2でメモした版）が古いときは、その版より後の版の注意を、古い順に（10-1、10-2、10-3、10-4、10-5 の順に）すべて行う。0.2.0 より前の版からなら 10-1 から 10-5 までを、0.2.0 から 0.3.0 より前の版からなら 10-2 から 10-5 までを、0.3.0 からなら 10-3 と 10-4 と 10-5 を、0.3.1 からなら 10-4 と 10-5 を、0.3.2 からなら 10-5 だけを行う。置き換え（9-1 の順1〜5）と 9-4 は、どの注意から行っても1回でよい。

### 10-1. 0.2.0 に置き換えるとき
0.2.0 より前の `oz/` を使っているゲームで、`oz/` を 0.2.0 に置き換えるときの注意である。

*   0.2.0 で `oz/three/` が入る。3D の層と、同梱の Three.js（`oz/three/vendor/`、約 2MB）である。指紋の一覧と8章の照合は、`oz/three/` のファイルも含む。置き換えのコミットに、約 2MB のファイルが入る。
*   3D の層を使わないゲームは、`js/`・`index.html` に何もしなくてよい。`oz/three` を import しない限り、Three.js は読み込まれない（import map に `oz/three`・`three` の行が無くてもよい）。
*   `Engine.start` に、任意の設定 `integerScale` が足された（`oz/ENGINE_API.md` 3章・4章「整数倍の表示」）。使わないなら、何もしなくてよい。

**置き換えの手順と、その後に行うこと**

| 順 | 誰が | 何をする | 期待する結果 |
| --- | --- | --- | --- |
| 1 | 発注者 | 9-1 の順1〜5で `oz/` を置き換える（9-1 の順7のコミットは、この表の順5まで終えてから行う） | 8章の照合で `OK` と出る |
| 2 | Claude Code | `.claude/settings.json` に、4章の規則のうち無いもの（`Read(/oz/three/src/**)`・`Read(/oz/three/vendor/**)`）を足す（4章「配置の手順」の2） | `/permissions` で、4つの deny の規則が見られる |
| 3 | Claude Code | ゲームの憲法に貼った文面を、新しい文面に差し替える（5-1） | 貼った部分が、5-2 の囲みの中と同じになる |
| 4 | 発注者 | 4章の「設定が効いていることの確かめ方」を行う | 表のとおりになる |
| 5 | 発注者と Claude Code | 9-4（9-1 の順6）を行う（変わった点を確かめる対象に、分冊 `oz/ENGINE_API_THREE.md` が入る。0.2.0 で新しく入った資料なので、3D の層を使わないゲームは読まなくてよい） | `js/` を直す REQ ができる（直すものが無ければ不要） |

### 10-2. 0.3.0 に置き換えるとき
0.3.0 より前の `oz/` を使っているゲームで、`oz/` を 0.3.0 に置き換えるときの注意である。0.2.0 より前の `oz/`（例：バトリティアは 0.1.0）から置き換えるときは、10-1 も行う（10章の冒頭）。

*   UI 部品の5種類とスクロールする領域に、任意の項目 `visible` が足された。書かなければ今までどおり（`oz/ENGINE_API_UI.md` 26章「隠した部品（`visible`）」。カテゴリで中身を替える形は「カテゴリごとに中身を替える使い方の例」）。
*   スクロールする領域の右端の帯（位置の表示）を押すと、つまみのドラッグになる。今までは、帯を押しても中身のスクロールと同じ扱いだった。帯の上（領域の右端の 12）に部品を置いているゲームは、スクロールできるときは帯が優先になり、その部品が押せなくなる（`oz/ENGINE_API_UI.md` 26章「スクロールの動き」の位置の表示の箇条書き）。
*   シーンのメソッド `onWheel` と、窓の操作 `onWheel` が足された（`oz/ENGINE_API.md` 5章・16章「ホイール」・19章、`oz/ENGINE_API_UI.md` 26章「窓の操作」「ホイールでのスクロール」「シーンへの置き方」）。ホイールを使うには、窓を置いているシーンで、シーンの `onWheel` から窓の `onWheel` へ渡す。書かなければ、ホイールでは今までどおり何も起きない。
*   canvas の上でホイールを回すと、Ctrl キーを押しているときを除き、ブラウザの既定の動き（ページのスクロールなど）が止まる（`onWheel` を書かないシーンでも）。ページ全体がスクロールするように作ったゲームは、canvas の上ではページがスクロールしなくなる（`oz/ENGINE_API.md` 16章「ホイール」）。
*   シーンにすでに `onWheel` という名前のメソッドを書いているゲームは、0.3.0 からホイールで呼ばれる。

**違いの見方（Claude Code。土台の `WindowScene.js` を写して使っているゲーム）**
ゲームのフォルダのルートで、次の1行を実行する（CR を取り除いて比べる形は 9-2 と同じ）。

```bash
diff <(tr -d '\r' < js/scenes/WindowScene.js) <(tr -d '\r' < /d/ozlab/ozengine-web/js/scenes/WindowScene.js)
```

期待する結果: 0.3.0 で土台が `WindowScene.js` で変えたのは、先頭の責務の行（「ポインタ・描画」→「ポインタ・ホイール・描画」）・`PlacedWindow` の typedef（「使う2つ」→「使う3つ」と `@property onWheel`）・`onWheel` のメソッド（JSDoc つき）の3か所である。違いがこの3か所だけなら、ゲームは `WindowScene.js` を書き換えていない。これ以外の違いが、コメントだけ（土台が後から直したもの。`oz/` が古い時期に写したゲームに出る）なら、書き換えていない扱いにする。コメント以外の違い（処理の違い）が出たなら、ゲームが書き換えている。

**置き換えの手順と、その後に行うこと**

| 順 | 誰が | 何をする | 期待する結果 |
| --- | --- | --- | --- |
| 1 | 発注者 | 9-1 の順1〜5で `oz/` を置き換える（9-1 の順7のコミットは、この表の最後の順まで終えてから行う。0.2.0 より前からなら、10-1 の表も行う） | 8章の照合で `OK` と出る |
| 2 | 発注者と Claude Code | 9-4（9-1 の順6）を行う（変わった点は上の箇条書きの節） | `js/` を直す REQ ができる（直すものが無ければ不要） |
| 3 | Claude Code | 順2の REQ に、スクロールする領域の右端の 12 に部品を置いていないかの確認と、置いていればどうするか（部品をずらすなど）を書く | REQ に書かれている |
| 4 | Claude Code | ホイールを使うなら、順2の REQ に、窓を置いているシーンに `onWheel` を足すことを書く。土台の `js/scenes/WindowScene.js` を写して使っているゲームは、上の違いの見方で、ゲームの `WindowScene.js` と `D:\ozlab\ozengine-web\js\scenes\WindowScene.js` の違いを見て、違いが上の期待する結果の3か所だけ（またはコメントだけ）なら（ゲームが書き換えていなければ）写し直し、ゲームが書き換えているなら `onWheel` のメソッドだけを足す（読む許可を求められたら、許可してよい）。`WindowScene.js` を使わずに窓を置いているシーンにも、同じメソッドを足す | REQ に書かれている |
| 5 | 発注者 | ゲームを開いて確かめる | ホイールを使うなら（順4で足したなら）、スクロールする領域の上でホイールを回すと領域が動く。ページはスクロールしない。Ctrl キーを押しながら回すと、ブラウザの拡大・縮小になる。コンソールにエラーが出ない |

### 10-3. 0.3.1 に置き換えるとき
0.3.1 より前の `oz/` を使っているゲームで、`oz/` を 0.3.1 に置き換えるときの注意である。0.3.0 より前の `oz/` から置き換えるときは、10-2 も先に行う（0.2.0 より前からなら 10-1 も）。

*   0.3.1 で `oz/` に、この `oz/README.md`（エンジンの資料の入口）と `oz/tools/`（決まりの検査のスクリプト）が入る。指紋の一覧には、`oz/README.md` と `oz/tools/` のファイルが入る。公開 API は変わらない（`oz/ENGINE_API.md` と分冊の使い方は変わらない）。
*   `.claude/settings.json` に足す規則は無い（4つの規則のまま）。`oz/tools/` は読める。

**置き換えの手順と、その後に行うこと**

| 順 | 誰が | 何をする | 期待する結果 |
| --- | --- | --- | --- |
| 1 | 発注者 | 9-1 の順1〜5で `oz/` を置き換える（9-1 の順7のコミットは、この表の最後の順まで終えてから行う） | 8章の照合で `OK` と出る |
| 2 | Claude Code | ゲームの憲法に貼った文面を、新しい文面（5-2）に差し替える（5-1）。憲法 1章の検査コマンドを7-4 のとおりにする | 貼った部分が、5-2 の囲みの中と同じになる |
| 3 | Claude Code | `oz/README.md` を入口として読む。`CLAUDE.md`・`README.md`・開発資料の記述を、6章のとおり直す | エンジンの資料の入口が `oz/README.md` と書かれ、開発資料に `oz/README.md`・`oz/tools/`・`tools/check.mjs` が書かれている |
| 4 | Claude Code | ゲームの検査を、`oz/tools/` を呼ぶ小さい `tools/check.mjs`（表だけ。7章）にする。土台の `js/` を元にして作り、検査のスクリプトを持たないゲームは、土台の最新の `tools/check.mjs`（`D:\ozlab\ozengine-web\tools\check.mjs`）を写し（読む許可を求められたら、許可してよい）、表（`FORBIDDEN_TOKENS` の `allowedIn`・`NAMES`・`DOC_FILES`（ゲームの開発資料の大きさ）など）をゲームの `js/` と開発資料に合わせる。土台をもとにしないゲームは、7-1 の最小の形で作る。自前の検査のスクリプトを持つゲームは、7章の形に置き換える REQ を、ゲームの流れで作る | `node tools/check.mjs` が合格する（7-4）。違反が出たら、直す REQ をゲームの流れで作る（0.3.0 までの土台は検査のスクリプトを持たないので、写して初めて動かすと、既存の `js/` で標準の決まりの違反が出ることがある。標準の決まりは表で外せない）。自前の検査のスクリプトを持つゲームは、置き換える REQ ができる |
| 5 | 発注者 | 4章の「設定が効いていることの確かめ方」の表を行う（順4が `oz/README.md` を含む） | 表のとおりになる |
| 6 | 発注者と Claude Code | 9-4（9-1 の順6）を行う | `js/` を直す REQ ができる（直すものが無ければ不要） |

### 10-4. 0.3.2 に置き換えるとき
0.3.2 より前の `oz/` を使っているゲームで、`oz/` を 0.3.2 に置き換えるときの注意である。0.3.1 より前の `oz/` から置き換えるときは、10-3 も先に行う（0.3.0 より前からなら 10-2 も、0.2.0 より前からなら 10-1 も）。

*   `Engine.today()`（今日の日付の読み取り）が足された（`oz/ENGINE_API.md` 11章）。使わないゲームは、`js/` に何もしなくてよい。
*   5-2 の貼る文面の「時間の受け渡し」が変わった（実の日付は `Engine.today()` で取る）。ゲームの憲法に貼った部分を差し替える（5-1）。7-3 の標準の決まりの「時間の取得」の違反の文に、実の日付は `Engine.today()` で取ることが出るようになった（検査する語は変わらない）。
*   `js/` で `new Date()`（引数なし）など、実の日付を取るために時間の取得を使っているゲームは、`Engine.today()` に置き換える REQ をゲームの流れで作る。置き換えた後、`node tools/check.mjs` が合格する（7-4）。
*   `.claude/settings.json` に足す規則は無い（4つの規則のまま）。

**置き換えの手順と、その後に行うこと**

| 順 | 誰が | 何をする | 期待する結果 |
| --- | --- | --- | --- |
| 1 | 発注者 | 9-1 の順1〜5で `oz/` を置き換える（9-1 の順7のコミットは、この表の最後の順まで終えてから行う） | 8章の照合で `OK` と出る |
| 2 | Claude Code | ゲームの憲法に貼った文面を、新しい文面（5-2）に差し替える（5-1） | 貼った部分が、5-2 の囲みの中と同じになる |
| 3 | Claude Code | `node tools/check.mjs` を実行する。`js/` で実の日付を取るために `new Date()`（引数なし）などを使っていれば、`Engine.today()` に置き換える REQ をゲームの流れで作る | 置き換えるものが無ければ合格する。あれば REQ ができ、置き換えた後に `node tools/check.mjs` が合格する |
| 4 | 発注者と Claude Code | 9-4（9-1 の順6）を行う | `js/` を直す REQ ができる（直すものが無ければ不要） |

### 10-5. 0.3.3 に置き換えるとき
0.3.3 より前の `oz/` を使っているゲームで、`oz/` を 0.3.3 に置き換えるときの注意である。0.3.2 より前の `oz/` から置き換えるときは、10-4 も先に行う（0.3.1 より前からなら 10-3 も、0.3.0 より前からなら 10-2 も、0.2.0 より前からなら 10-1 も）。

*   公開 API は変わらない（`oz/ENGINE_API.md` と分冊の使い方は変わらない）。5-2 の貼る文面も変わらない（差し替えは要らない）。
*   決まりの表に任意の項目 `FORBIDDEN_LITERALS`（文字列の値の持ち主。キーの値など）と `HTML_ALLOWED_REFS`（ルートの HTML の入口が参照してよい先）が足された（7-2）。使うゲームだけが表に書けばよい。使わないゲームは何もしなくてよい。
*   表で `NAMES` の `allowLiterals` を省いていると、検査が `Error` で止まる（今までは名前の値の置き場があると TypeError で止まっていた）。7-2 のとおり `allowLiterals`（使わないなら `[]`）を書く。
*   `.claude/settings.json` に足す規則は無い（4つの規則のまま）。
*   置き換えた後、`node tools/check.mjs` が合格する（7-4）。

**置き換えの手順と、その後に行うこと**

| 順 | 誰が | 何をする | 期待する結果 |
| --- | --- | --- | --- |
| 1 | 発注者 | 9-1 の順1〜5で `oz/` を置き換える（9-1 の順7のコミットは、この表の最後の順まで終えてから行う） | 8章の照合で `OK` と出る |
| 2 | Claude Code | `node tools/check.mjs` を実行する。`NAMES` の `allowLiterals` が無いという `Error` で止まったら、表の `NAMES` に `allowLiterals: []` を足す | 合格する（7-4） |
| 3 | Claude Code | 文字列の値の持ち主（キーの値など）や、ルートの HTML の入口が参照してよい先を検査したいゲームは、表に `FORBIDDEN_LITERALS`・`HTML_ALLOWED_REFS` を書く REQ をゲームの流れで作る（使わないなら不要） | REQ ができる（不要なら何もしない） |
| 4 | 発注者と Claude Code | 9-4（9-1 の順6）を行う | `js/` を直す REQ ができる（直すものが無ければ不要） |

## 11. エンジンの不足を伝える（連絡票）
エンジンの不足への対応は、5-2 の文面の「エンジンの不足への対応」のとおり。ここでは、その連絡票の伝え方を書く。

**連絡票の場所**
OZ Engine のリポジトリの `_doc/BRIDGE_FROM_<GAMENAME>.md`（例 `D:\ozlab\ozengine-web\_doc\BRIDGE_FROM_VANGUARDRIFTER.md`）。`<GAMENAME>` は、連絡票のファイル名に使う英大文字のゲームの名前（例 `VANGUARDRIFTER`）。

**書く人**
ゲームのプロジェクトのセッション（Claude Code）が書く（発注者の承認は5-2 の文面の「エンジンの不足への対応」を参照）。書くときに Claude Code が許可を求める（OZ Engine のリポジトリは、ゲームのフォルダの外にあるため）。許可してよい。すでにファイルがあれば、末尾に新しい項を足す（前の項を消さない）。

**書く内容**
1つの項に、次のことを書く。`oz/src/`・`oz/three/src/` を読んで推測した内部の話は書かない（読んでいないので書けない）。

*   日付。
*   ゲーム名とゲームのリポジトリの場所。
*   ゲームの `oz/VERSION` の版。
*   何をしようとしたか（ゲームの機能として）。
*   `oz/README.md`・`oz/ENGINE_API.md` と分冊（`oz/ENGINE_API_UI.md`・`oz/ENGINE_API_THREE.md`）のどこ（章）が足りないか、何ができないか。
*   望む動き（分かれば）。
*   ゲーム側の RES のパス。
*   ゲーム側に回避策を書いていないこと。

雛形（見出しの例）:

```markdown
## <日付> <ゲーム名>: <不足の題名>

*   **ゲームの場所:** <ゲームのフォルダ>
*   **`oz/VERSION`:** <版>
*   **何をしようとしたか:** <ゲームの機能として>
*   **足りないこと:** `oz/README.md`・`oz/ENGINE_API.md` か分冊（`oz/ENGINE_API_UI.md`・`oz/ENGINE_API_THREE.md`）の <章> に <無い／書かれたとおりに動かない>。<何ができないか>
*   **望む動き:** <分かれば>
*   **ゲーム側の RES:** <RES のパス>
*   **回避策:** ゲーム側に書いていない。
```

**コミットしない**
連絡票は OZ Engine のリポジトリのファイルである。ゲーム側からはコミットしない（ゲームのリポジトリにも置かない）。OZ Engine のリポジトリ側のセッションが取り込み、対応が済んだら削除する。

**往復の流れ**
1.  ゲーム側が、5-2 の文面の「エンジンの不足への対応」に従って、連絡票を書き、その作業を止める。
2.  発注者が、OZ Engine のリポジトリのセッションに連絡票を渡す。OZ Engine のリポジトリでは、連絡票を受けて Interrupt で `oz/` と `oz/ENGINE_API.md`・分冊（`oz/ENGINE_API_UI.md`・`oz/ENGINE_API_THREE.md`）を直し、指紋の一覧を作り直す。
3.  対応が済んだあとの連絡票の扱いは、上の「コミットしない」のとおり。
4.  ゲーム側は、発注者が直った `oz/` で置き換える（9章）。そのあとの再開は、5-2 の文面の「エンジンの不足への対応」のとおり。再開では `oz/README.md`・`oz/ENGINE_API.md` と分冊（`oz/ENGINE_API_UI.md`・`oz/ENGINE_API_THREE.md`）の変わった点に合わせる。

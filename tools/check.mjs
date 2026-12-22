/**
 * 責務: FANQ の決まりの表 RULES を持ち、oz/tools/ の検査（checkGame.mjs）に渡す入口。
 * 検査の処理とエンジンの標準の決まりは oz/tools/ に任せ、ここには FANQ 固有の決まり（ファイル名・フォルダ名・語）だけを書く。
 */
/*
 * 使い方: リポジトリのルートで `node tools/check.mjs`（引数なし）。合格なら `check: OK（N ファイル）` の1行を出して終了コード 0、
 * 違反があれば `パス:行 決まりの名前: 中身` を1件1行で出して終了コード 1。
 * 検査の処理とエンジンの標準の決まりは oz/tools/（直さない）にあり、ここには表だけを書く。oz/ と tools/ は集めない。
 * oz/tools/ を import するのはこのファイルだけ（js/・test/ は import しない）。
 *
 * 【書き足す手順】決まりを変えるときは、下の表 RULES のこの項目を直す。
 *  - 標準の決まり（oz/tools/checkGame.mjs。localStorage・AudioContext・基礎処理・時間の取得・window への追加の語、エンジンの入口以外の import、
 *    HTML の tools/・oz/tools/ への参照）と同じ語の行を表に書かない（二重に出る）。標準の決まりは表で外せない
 *    （GAME_SCOPE を狭める・SKIP_PATHS に入れる・SOURCE_ROOTS から外すことで逃がさない）。
 *  - 開発資料1章の import の向き・フォルダを変えたら DEPENDENCIES・HTML_ALLOWED_REFS。
 *  - 検査するフォルダ（SOURCE_ROOTS）を足したら、HEAD・DOC_COMMENTS・SAMPLE_MARKERS の範囲と GAME_SCOPE（標準の決まりを当てるか）に
 *    そのフォルダを入れるかを見直す。
 *  - 開発資料2章の責務の持ち主を足す・移したら FORBIDDEN_TOKENS の「責務の持ち主」の行（名前の値の置き場なら NAMES、
 *    決まった形の文字列（キーコードなど）の持ち主なら FORBIDDEN_LITERALS）。
 *  - 憲法3章を変えたら FORBIDDEN_TOKENS の該当の行とこのコメントの「検査しないもの」。
 *    サンプルコードの目印の範囲と文字は SAMPLE_MARKERS、責務定義の印・行数・範囲は HEAD。
 *  - index.html の import map を変えたら IMPORT_MAP（3D の層を使い始めて oz/three・three を足すときも）。HTML_ALLOWED_REFS も見直す。
 *  - 開発資料の大きさの目安・本文の始まりの見出しの形・分冊の名前を変えたら DOC_FILES。
 *  - 自動テストの名前の規則を変えたら TEST_PLACEMENT。ドキュメントコメントの範囲（定数まで求める場所）を変えたら DOC_COMMENTS。
 *    ルートの HTML の入口を足したら HTML_FILES。.js・.mjs 以外の拡張子のソースを置くことにしたら SOURCE_EXTENSIONS。
 *  - 語の式を書くときは、語の前後に区切り (?<![\w$]) と (?![\w$]) を付ける（\b は $ を語の文字として扱わない）。
 *    前に `.` を許さないのは、`location` のように、`.` の後ろの同名のプロパティを使っていても違反にしない語だけ。
 *    代入を見る式は oz/tools/checkTokens.mjs の assignTo(式) で作る。
 *  - 決まりを足した・変えたときは、test/check.test.js に違反あり・なしのテストを足す。
 *
 * 【検査しないもの（判定できない・迷うものは拾わない側に倒している）】
 *  - 標準の決まりに関わるもの（AudioContext の resume()、new Date(0)、window の別名など）: oz/tools/checkGame.mjs の「検査しないもの」を見る。
 *  - 憲法3章: フレームワーク・ビルドツールの導入の判断（npm の import は importの向き で解決できない指定として出るだけ）、
 *    package.json を作らないこと（ルートのファイルは集めない）、生成物の手編集（assets/ はたどらない）、スプライトJSの手編集、
 *    ロジックと描画の分離、Canvas 状態の保護（save と restore の対は関数・分岐をまたぐ）、外部ライブラリの承諾、
 *    責務定義を逸脱しないこと、決まりと手順をソースに書くこと、ルールと描画の分離（ルールの状態をシーンが持たないこと。
 *    import の向きは DEPENDENCIES で一部見る）、時間は渡された経過時間だけで進めること、
 *    エンジンの更新の始め方（調べて発注者に伝え、許可を待つこと）、
 *    エンジンの更新の後（oz/README.md と oz/SETUP.md の「oz/ の更新のしかた」を読み直すこと）、エンジンの不足への対応（作業を止めて伝えること・代わりの実装を書かないこと。
 *    oz/ の内部・three の import は標準の決まりの importの向き で見る）。
 *    エンジンの編集禁止・エンジンの内部を読むことの禁止は、.claude/settings.json と指紋の照合が守る（oz/CHECK.md の「エンジンの標準の決まり」の表）。
 *  - oz/ と tools/ は集めない（oz/ が書き換わっていないことは指紋の照合、tools/check.mjs の責務定義・JSDoc・import の向き
 *    （oz/tools/・node:* だけ）は監査で見る）。
 *  - 各ファイルの責務定義に書いた個別の import の制限（開発資料の層の地図の範囲だけを表にしている）。
 *  - test/ は GAME_SCOPE に入れないので、標準の決まり（語・oz/ の内部の import の拒否）は test/ に当たらない
 *    （持ち主のテストが偽の localStorage などを変数名に使うため）。FANQ の責務の持ち主の行も js/ だけ。
 *    test/ の import の向きは DEPENDENCIES の test/** の行で見る。
 *  - テストのグローバル: Object.defineProperty(globalThis, '…') の名前の判定。
 *  - URL の読み取り: `location?.search` のような ?. の書き方、window 以外の別名を経由した location。
 *  - 調整用の数値の直書き（js/tuning.js の外の数値）: 0・1・半分にする / 2・配列の添字のような調整でない数値と、調整用の数値をコードから見分けられないため。監査で見る。
 *  - 街の通れる所の判定（マス1つ＝js/rules/townMap.js の isSolidTile、人の足元＝js/rules/walkable.js）の持ち主の外での判定: 決まった語・文字列が無く、コードから判定できないため。監査で見る。
 *  - 当たる瞬間の解決とダメージの計算（js/rules/battleHit.js）の持ち主の外での計算: 決まった語・文字列が無く、コードから判定できないため。監査で見る。
 *  - 戦闘の中の位置（体と体の間・歩きの止め方・後ろの端までの残り。js/rules/battleStage.js）と、街から入るファイトの舞台（そろえる縦の位置・左右の端・映す範囲・始まりの立ち位置）・舞台と街のドットの変換・決着の後の街の位置の書き戻し（js/rules/townStage.js）の持ち主の外での計算: 決まった語・文字列が無く、コードから判定できないため。監査で見る。
 *  - NPC が相手について知ること（js/rules/npcSight.js）の持ち主の外での読み取り（NPC の手の選び方などで、判断のために相手の戦う人の状態を直接読むこと）: 決まった語・文字列が無く、コードから判定できないため。監査で見る。
 *  - 所持コインの増減（settleCoins・giveWakeCoin）とファイトを受ける条件の判定（canAcceptFight）・答えを待つ人に断られた覚えで見せに行かない判断（considerChallenge）（js/rules/coinExchange.js）の持ち主の外での計算: 決まった語・文字列が無く、コードから判定できないため。監査で見る。
 *  - 時刻・日付（dayOf）・時間帯の判定（js/rules/clock.js）と、HP の街での回復といない状態（js/rules/living.js）の持ち主の外での計算: 決まった語・文字列が無く、コードから判定できないため。監査で見る。
 *  - 縄張り（js/rules/territory.js）の持ち主の外での判定（点が縄張りの四角に入るかの計算・縄張りの中の立てる点の求め直し）: 決まった語・文字列が無く、コードから判定できないため。監査で見る。
 *  - 順位と勝ち数・負け数（js/rules/ranking.js の recordFight）とファイトの決着の受け取り（js/rules/fightSettlement.js の settleFight）の持ち主の外での計算: 決まった語・文字列が無く、コードから判定できないため。監査で見る。
 *  - NPC ごとの値と人の名前の表（js/rules/roster.js の npcProfile・NPC_NAMES）の持ち主の外での表の引き方: 名前は文字列の表で語として見分けられず、頭のよさの表（NPC_SMARTS）の語だけを見ても名前・ステータスの引き直しを拾えないため。監査で見る。
 *  - 乱数: Math['random'] のような括弧の書き方・Math の別名を経由した呼び出し・crypto 以外の名前を経由した getRandomValues。
 *  - キーコード: 式に入れていないキーコード（Comma・Slash・Home・Delete など、別の意味の語と見分けにくいもの）、
 *    KeyboardEvent.key の形の値（'a'・' ' など）、組み立てた文字列と ${} を含むテンプレート、test/。
 *    別の意味でたまたま同じ文字列（例: 表示の文字 'Enter'）を書いた場合は違反になる。
 *  - 名前の値の直書き: 組み立てた文字列、タグ付きテンプレート（集めず、違反にもしない）、名前の値の置き場（js/names.js）の三項演算子の値（名前の値として集めない）、test/。別の意味でたまたま同じ文字列を書いた場合は違反になる。
 *  - コメント・文字列・テンプレートリテラル・正規表現リテラルの中の語と動的 import の細かい対象外は、oz/tools/checkGame.mjs の「検査しないもの」に書いてある。
 *  - 各検査の細かい対象外は、oz/tools/check*.mjs の各関数の JSDoc「対象にしないもの」に書いてある。開発資料の検査は ``` の囲み・`>` の引用・横線で項目を区切る。
 *  - ドキュメントコメント: 4字下げ以上のメソッド、引数が複数行・引数の括弧の中に括弧を含むメソッド、test/ の定数、文字列の定数（各検査のドキュメントコメントに詳細）。
 */
import { defineRules, checkGameFiles, runGameCheckIfDirect } from '../oz/tools/checkGame.mjs';
import { assignTo } from '../oz/tools/checkTokens.mjs';

/**
 * FANQ の決まりの表（凍結）。FANQ 固有の決まりはすべてここに書き、検査の処理にはファイル名・フォルダ名・語を書かない。
 * 項目は oz/tools/checkRunner.mjs の表の型に、標準の決まりを当てる範囲 GAME_SCOPE を足したもの。
 * 範囲の指定（scope・allowedIn・from・allow など）は、ルートからのパスの glob（`**` は `/` を含む任意の並び、`*` は `/` を含まない任意の並び）。
 * FORBIDDEN_TOKENS の patterns は、コメント・リテラルを空白にしたコードに `g` 付きで当てる。
 * FORBIDDEN_LITERALS の patterns は、文字列リテラルの中身の全体に当てる。
 * @type {Readonly<Object>}
 */
export const RULES = defineRules({
  /** 検査するソースのフォルダ（その下を再帰的にたどる。oz/・tools/ は集めない）。 */
  SOURCE_ROOTS: ['js', 'test'],
  /** ソースとして検査するファイルの拡張子。 */
  SOURCE_EXTENSIONS: ['.js', '.mjs'],
  /** 標準の決まり（oz/tools/checkGame.mjs）を当てるゲーム側の範囲。test/ は入れない（持ち主のテストが偽の localStorage などを変数名に使うため）。 */
  GAME_SCOPE: ['js/**'],
  /** ルートの HTML のうち検査するもの。 */
  HTML_FILES: ['index.html'],
  /** index.html が参照してよい先の許可の一覧（tools/**・oz/tools/** の拒否は標準の決まりが足す）。 */
  HTML_ALLOWED_REFS: ['js/main.js', 'oz/index.js', 'assets/**'],
  /** index.html の import map と同じ置き換え。index.html に無い oz/three・three は書かない（js/ から import すると解決できない指定として違反になる）。 */
  IMPORT_MAP: { 'oz': 'oz/index.js', 'assets/': 'assets/' },
  /** import の向き（開発資料1章）。上から順に、import する側のパスに最初に合った行を使う（どの行にも合わないファイルは見ない）。 */
  DEPENDENCIES: [
    { from: 'js/main.js', allow: ['js/scenes/**', 'js/names.js', 'js/tuning.js', 'oz/index.js'] },
    {
      from: 'js/scenes/**',
      allow: ['js/scenes/**', 'js/rules/**', 'js/view/**', 'js/tuning.js', 'js/names.js', 'js/keymap.js', 'oz/index.js', 'assets/**'],
    },
    { from: 'js/view/**', allow: ['js/view/**', 'js/tuning.js', 'js/names.js', 'oz/index.js', 'assets/**'] },
    { from: 'js/rules/**', allow: ['js/rules/**', 'js/tuning.js'] },
    { from: 'js/tuning.js', allow: [] },
    { from: 'js/names.js', allow: [] },
    { from: 'js/keymap.js', allow: [] },
    { from: 'js/**', allow: [] },
    { from: 'test/**', allow: ['js/rules/**', 'js/view/**', 'js/tuning.js', 'tools/**', 'node:*'] },
  ],
  /** 決まった場所の外で使ってはいけない語（コードの中だけ）。1行が1つの決まり（標準の決まりは別に足される）。 */
  FORBIDDEN_TOKENS: [
    {
      rule: '責務の持ち主',
      scope: ['js/**'],
      allowedIn: ['js/main.js'],
      patterns: [
        /(?<![\w$])URLSearchParams(?![\w$])/g,
        /(?<![\w$.])location\s*\.\s*(?:search|href|hash|pathname|hostname|host|origin|port|protocol)(?![\w$])/g,
        /(?<![\w$])(?:window|document|globalThis|self)\s*\.\s*location(?![\w$])/g,
        /(?<![\w$])document\s*\.\s*(?:documentURI|URL)(?![\w$])/g,
      ],
      message: 'URL の読み取り（開発モード・開発用の起動方法の判定）は js/main.js だけが持ちます',
    },
    {
      rule: '責務の持ち主',
      scope: ['js/**'],
      allowedIn: ['js/rules/rng.js'],
      patterns: [
        /(?<![\w$])Math\s*\.\s*random(?![\w$])/g,
        /(?<![\w$])crypto\s*\.\s*(?:getRandomValues|randomUUID)(?![\w$])/g,
      ],
      message: '乱数を引くのは js/rules/rng.js だけが持ちます',
    },
    {
      rule: 'テストのグローバル',
      scope: ['test/**'],
      allowedIn: [],
      patterns: [assignTo(/(?<![\w$])globalThis\s*\.\s*(?!window(?![\w$]))[\w$]+/)],
      message: 'window 以外のグローバルには代入できません',
    },
  ],
  /** 決まった場所の外で書いてはいけない文字列（文字列リテラルの中身の全体）。1行が1つの決まり。 */
  FORBIDDEN_LITERALS: [
    {
      rule: '責務の持ち主',
      scope: ['js/**'],
      allowedIn: ['js/keymap.js'],
      patterns: [
        /(?:Key[A-Z]|Digit[0-9]|Numpad[0-9A-Za-z]+|Arrow(?:Up|Down|Left|Right)|F(?:[1-9]|1[0-2])|(?:Shift|Control|Alt|Meta)(?:Left|Right)|Space|Enter|Escape|Tab|Backspace)/,
      ],
      message: 'キーコードは js/keymap.js だけが持ちます',
    },
  ],
  /** 名前の値（置き場のファイルと、直書きを見張る範囲、違反の決まりの名前、直書きを許す文字列）。 */
  NAMES: { file: 'js/names.js', scope: ['js/**'], rule: '責務の持ち主', allowLiterals: [] },
  /** 責務定義の印と行数の上限、検査する範囲。 */
  HEAD: { scope: ['js/**', 'test/**', '*.html'], marker: '責務:', maxLines: 3 },
  /** ドキュメントコメントを求める範囲と、0字下げの const・let にも求める範囲。 */
  DOC_COMMENTS: { scope: ['js/**', 'test/**'], consts: ['js/**'] },
  /** サンプルコードの目印を検査する範囲と、目印の文字。 */
  SAMPLE_MARKERS: {
    scope: ['js/**'],
    whole: '/* ozengine sample */',
    begin: '/* ozengine sample: begin */',
    end: '/* ozengine sample: end */',
  },
  /** ルートの開発資料（本体と分冊）のファイル名の形と、大きさの目安・本文の始まりの見出しの形。 */
  DOC_FILES: { pattern: /^PROJECT_ARCHITECTURE(_[^/]+)?\.md$/, maxChars: 5000, maxItemChars: 300, bodyStart: /^#{1,6}\s*1\.\s/ },
  /** 自動テストの名前と置き場。 */
  TEST_PLACEMENT: {
    testGlob: 'test/**',
    testName: /^test\/[^/]+\.test\.js$/,
    runnerName: /(^|\/)([^/]+\.test\.[cm]?js|[^/]+[-_]test\.[^/]+|test-[^/]+|test\.[cm]?js)$/,
  },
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

/**
 * 責務: 決まりの検査の入口。決まりの表 RULES を1か所に持ち、作業ツリーのファイルを集めて各検査（tools/check*.mjs）に当て、結果をまとめて出力する。
 * 検査の処理そのものは tools/check*.mjs に任せ、ここにはプロジェクト固有の決まり（ファイル名・フォルダ名・語）を書く。
 */
/*
 * 使い方: リポジトリのルートで `node tools/check.mjs`（引数なし）。合格なら `check: OK（N ファイル）` の1行を出して終了コード 0、
 * 違反があれば `パス:行 決まりの名前: 中身` を1件1行で出して終了コード 1。
 *
 * 【書き足す手順】決まりを変えるときは、下の表 RULES のこの項目を直す。
 *  - 開発資料1章の依存の向き・フォルダを変えたら DEPENDENCIES・HTML_ALLOWED_REFS（検査の対象のフォルダを足すなら SOURCE_ROOTS）。
 *  - 開発資料2章の責務の持ち主を足す・移したら FORBIDDEN_TOKENS の「責務の持ち主」の行（名前の値の置き場なら NAMES、キーコードのような決まった形の文字列の持ち主なら FORBIDDEN_LITERALS）。
 *  - 憲法3章を変えたら FORBIDDEN_TOKENS の該当の行・REEXPORT_ONLY とこのコメントの「検査しないもの」。
 *    サンプルコードの目印の範囲は SAMPLE_MARKERS、目印の文字は SAMPLE_MARKER_TEXTS、責務定義の印・行数は HEAD。
 *  - ループと時間管理を担うモジュールを変えたら「時間の取得」の行の allowedIn。
 *  - index.html の import map を変えたら IMPORT_MAP。
 *  - 開発資料の大きさの目安・本文の始まりの見出しの形を変えたら DOC_LIMITS。
 *  - 自動テストの名前の規則を変えたら TEST_PLACEMENT。
 *  - 憲法3章のドキュメントコメントの範囲（定数まで求める場所）を変えたら DOC_COMMENT_CONSTS。
 *  - 開発資料の分冊の名前（PROJECT_ARCHITECTURE_<領域>.md）を変えたら DOC_FILE_PATTERN。
 *  - ルートの HTML の入口（index.html のような起動ページ）を足したら HTML_FILES。
 *  - 語の式を書くときは、語の前後に区切り (?<![\w$]) と (?![\w$]) を付ける（\b は $ を語の文字として扱わない）。
 *    前に `.` を許さないのは、`location`・`window`（windowへの追加の行）のように、`.` の後ろの同名のプロパティを使っていても違反にしない語だけ。
 *  - 決まりを足した・変えたときは、test/check.test.js に違反あり・なしのテストを足す。
 *
 * 【検査しないもの（判定できない・迷うものは拾わない側に倒している）】
 *  - 憲法3章: フレームワーク・ビルドツールの導入の判断（npm の import は importの向き で解決できない指定として出るだけ）、
 *    ゲーム固有知識の混入、公開APIと oz/ENGINE_API.md の同時更新、利用側の実装で oz/src/ を読むこと、
 *    生成物の手編集（assets/ はたどらない）、ロジックと描画の分離、Canvas 状態の保護（save と restore の対は関数・分岐をまたぐ）、
 *    先回り実装、外部ライブラリの承諾、責務定義を逸脱しないこと、決まりと手順をソースに書くこと、エンジンに入れないもの、
 *    目印の部分を消しても起動できること、package.json を作らないこと（ルートのファイルは集めない）。
 *  - 各ファイルの責務定義に書いた個別の import の制限（例: UiButton は UiSpec・UiMetrics・UiRect だけ）。開発資料の層の地図の範囲だけを表にしている。
 *  - AudioContext の resume()（メソッド名が一般的で、呼ぶ相手が AudioContext かをコードから判定できない）。作成は語 AudioContext で見る。
 *  - test/ は責務の持ち主・時間の取得・windowへの追加の対象にしない（持ち主のテストが偽の localStorage などを変数名に使うため）。
 *  - コメント・文字列・テンプレートリテラル・正規表現リテラルの中の語（コードとみなさない）、テンプレートリテラルの ${} の中。`${` を含み、その前に `?`・`#` の無いテンプレートリテラルの動的 import（指定の全体を見ない）、式だけの動的 import。
 *  - 時間の取得: Sound が currentTime を予定時刻だけに使い公開しないか。new Date(0) のように引数のあるものは時刻の取得でないので見ない。括弧の無い new Date も拾わない。
 *  - windowへの追加: window[…] の括弧の中に ] を含む書き方（window[a[0]] = 1）、window を別名にした代入、Object.defineProperty(globalThis, …) などの別の経路。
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
 *  - キーコード: FORBIDDEN_LITERALS の形に入れていないキーコード（記号のキー Comma・Slash や Home・Delete など、別の意味の語と見分けにくいもの）、KeyboardEvent.key の形の値（'a'・' ' など、1文字の文字列と見分けられない）、組み立てた文字列・${} を含むテンプレート。別の意味でたまたま同じ文字列（例: 表示の文字 'Enter'）を書いた場合は違反になる。
 *  - 名前の値の直書き: 組み立てた文字列、タグ付きテンプレート（集めず、違反にもしない）、名前の値の置き場（js/names.js）の三項演算子の値（名前の値として集めない）、oz/ と test/。別の意味でたまたま同じ文字列を書いた場合は違反になる。
 *  - 各検査の細かい対象外は、tools/check*.mjs の各関数の JSDoc「対象にしないもの」に書いた。開発資料の検査は ``` の囲み・`>` の引用・横線で項目を区切る。
 *  - ドキュメントコメント: 4字下げ以上のメソッド、引数が複数行・引数の括弧の中に括弧を含むメソッド、test/ の定数、文字列の定数（各検査のドキュメントコメントに詳細）。
 */
import { readdirSync, readFileSync, realpathSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { matchGlob, scanJs } from './checkScan.mjs';
import { checkDocComments, checkHead, checkReexportOnly, checkSampleMarkers, checkTestPlacement } from './checkSource.mjs';
import { checkHtmlRefs, checkImports } from './checkDeps.mjs';
import { checkForbiddenLiterals, checkForbiddenTokens, checkNameLiterals, collectNameValues } from './checkTokens.mjs';
import { checkArchitectureDoc } from './checkDocs.mjs';

/**
 * 値を深く凍結する（配列・オブジェクトの中まで。RegExp は lastIndex を使うので凍結しない）。
 * @param {*} value 凍結する値
 * @returns {*} 同じ値（凍結済み）
 */
function deepFreeze(value) {
  if (value === null || typeof value !== 'object' || value instanceof RegExp) return value;
  for (const key of Object.keys(value)) deepFreeze(value[key]);
  return Object.freeze(value);
}

/**
 * 決まりの表（凍結）。プロジェクト固有の決まりはすべてここに書き、検査の処理にはファイル名・フォルダ名・語を書かない。
 * 範囲の指定（scope・allowedIn・from・allow など）は、ルートからのパスの glob（`**` は `/` を含む任意の並び、`*` は `/` を含まない任意の並び）。
 * FORBIDDEN_TOKENS の patterns は、コメント・リテラルを空白にしたコードに `g` 付きで当てる。
 * @type {Readonly<Object>}
 */
export const RULES = deepFreeze({
  /** 検査するソースのフォルダ（その下を再帰的にたどる）。 */
  SOURCE_ROOTS: ['oz', 'js', 'test', 'tools'],
  /** ソースとして検査するファイルの拡張子。 */
  SOURCE_EXTENSIONS: ['.js', '.mjs'],
  /** ルートの HTML のうち検査するもの。 */
  HTML_FILES: ['index.html'],
  /** ルートの開発資料（本体と分冊）のファイル名の形。 */
  DOC_FILE_PATTERN: /^PROJECT_ARCHITECTURE(_[^/]+)?\.md$/,
  /** 責務定義の印と行数の上限。 */
  HEAD: { marker: '責務:', maxLines: 3 },
  /** 開発資料の大きさの目安と本文の始まりの見出しの形。 */
  DOC_LIMITS: { maxChars: 5000, maxItemChars: 300, bodyStart: /^#{1,6}\s*1\.\s/ },
  /** index.html の import map と同じ置き換え。 */
  IMPORT_MAP: { 'oz': 'oz/index.js', 'assets/': 'assets/' },
  /** import の向き。上から順に、import する側のパスに最初に合った行を使う（どの行にも合わないファイルは見ない）。 */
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
    { from: 'oz/index.js', allow: ['oz/src/**'] },
    { from: 'oz/src/Engine.js', allow: ['oz/src/**'] },
    { from: 'oz/src/Assets.js', allow: ['oz/src/Sound.js'] },
    { from: 'oz/src/Ui*.js', allow: ['oz/src/Ui*.js'] },
    { from: 'oz/src/**', allow: [] },
    { from: 'test/**', allow: ['js/rules/**', 'js/view/**', 'js/tuning.js', 'tools/**', 'node:*'] },
    { from: 'tools/**', allow: ['tools/**', 'node:*'] },
  ],
  /** index.html が参照してよい先（ここに合わない参照先は違反）。 */
  HTML_ALLOWED_REFS: ['js/main.js', 'oz/**', 'assets/**'],
  /** 決まった場所の外で使ってはいけない語（コードの中だけ）。1行が1つの決まり。 */
  FORBIDDEN_TOKENS: [
    {
      rule: '責務の持ち主',
      scope: ['oz/**', 'js/**'],
      allowedIn: ['oz/src/Storage.js'],
      patterns: [/(?<![\w$])localStorage(?![\w$])/g],
      message: 'localStorage の読み書きは oz/src/Storage.js だけが持ちます',
    },
    {
      rule: '責務の持ち主',
      scope: ['oz/**', 'js/**'],
      allowedIn: ['oz/src/Sound.js'],
      patterns: [/(?<![\w$])(?:webkitAudioContext|AudioContext)(?![\w$])/g],
      message: 'AudioContext の作成は oz/src/Sound.js だけが持ちます',
    },
    {
      rule: '責務の持ち主',
      scope: ['oz/**', 'js/**'],
      allowedIn: ['js/main.js'],
      patterns: [
        /(?<![\w$])URLSearchParams(?![\w$])/g,
        /(?<![\w$.])location\s*\.\s*(?:search|href|hash|pathname|hostname|host|origin|port|protocol)(?![\w$])/g,
        /(?<![\w$])(?:window|document|globalThis|self)\s*\.\s*location(?![\w$])/g,
        /(?<![\w$])document\s*\.\s*(?:documentURI|URL)(?![\w$])/g,
      ],
      message: 'URL の読み取り（開発モードの判定）は js/main.js だけが持ちます',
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
      rule: '利用側の基礎処理',
      scope: ['js/**'],
      allowedIn: [],
      patterns: [/(?<![\w$])(?:requestAnimationFrame|addEventListener|getContext)(?![\w$])/g],
      message: 'js/ に基礎処理を直書きできません（エンジンに口を足します）',
    },
    {
      rule: '時間の取得',
      scope: ['oz/**', 'js/**'],
      allowedIn: ['oz/src/GameLoop.js', 'oz/src/Time.js'],
      patterns: [
        /(?<![\w$])performance\s*\.\s*now(?![\w$])/g,
        /(?<![\w$])Date\s*\.\s*now(?![\w$])/g,
        /(?<![\w$])new\s+Date\s*\(\s*\)/g,
        /\.\s*timeStamp(?![\w$])/g,
      ],
      message: '時間の取得は oz/src/GameLoop.js・oz/src/Time.js だけが持ちます（経過時間は引数で受け取ります）',
    },
    {
      rule: '時間の取得',
      scope: ['oz/**', 'js/**'],
      allowedIn: ['oz/src/Sound.js'],
      patterns: [/\.\s*currentTime(?![\w$])/g],
      message: 'currentTime は oz/src/Sound.js の音の予定時刻にだけ使えます',
    },
    {
      rule: '時間の取得',
      scope: ['oz/**'],
      allowedIn: ['oz/src/GameLoop.js', 'oz/src/Time.js'],
      patterns: [/(?<![\w$])requestAnimationFrame(?![\w$])/g],
      message: 'requestAnimationFrame のコールバックの時刻は oz/src/GameLoop.js・oz/src/Time.js だけが受け取ります',
    },
    {
      rule: 'windowへの追加',
      scope: ['oz/**', 'js/**'],
      allowedIn: [],
      patterns: [
        /(?<![\w$.])window\s*\.\s*[\w$]+\s*(?:[-+*/%&|^]|\*\*|<<|>>>?|&&|\|\||\?\?)?=(?![=>])/g,
        /(?<![\w$.])window\s*\[[^\]\n]*\]\s*(?:[-+*/%&|^]|\*\*|<<|>>>?|&&|\|\||\?\?)?=(?![=>])/g,
        /(?<![\w$])Object\s*\.\s*(?:defineProperty|defineProperties|assign)\s*\(\s*window\s*,/g,
      ],
      message: 'window にプロパティを追加できません',
    },
    {
      rule: 'エンジンのDOM操作',
      scope: ['oz/**'],
      allowedIn: [],
      patterns: [
        /(?<![\w$])(?:appendChild|insertBefore|replaceChild|insertAdjacentElement|insertAdjacentHTML|innerHTML|outerHTML)(?![\w$])/g,
        /(?<![\w$])document\s*\.\s*(?:body|writeln|write)(?![\w$])/g,
      ],
      message: 'エンジンはページに要素を追加できません（渡された canvas の操作だけ）',
    },
    {
      rule: 'テストのグローバル',
      scope: ['test/**'],
      allowedIn: [],
      patterns: [/(?<![\w$])globalThis\s*\.\s*(?!window(?![\w$]))[\w$]+\s*(?:[-+*/%&|^]|\*\*|<<|>>>?|&&|\|\||\?\?)?=(?![=>])/g],
      message: 'window 以外のグローバルには代入できません',
    },
  ],
  /** 決まった場所の外で書いてはいけない決まった形の文字列（キーコードなど）。1行が1つの決まり。patterns は文字列リテラルの中身の全体に当てる。 */
  FORBIDDEN_LITERALS: [
    {
      rule: '責務の持ち主',
      scope: ['js/**'],
      allowedIn: ['js/keymap.js'],
      patterns: [
        /^(?:Key[A-Z]|Digit[0-9]|Numpad[0-9A-Za-z]+|Arrow(?:Up|Down|Left|Right)|F(?:[1-9]|1[0-2])|(?:Shift|Control|Alt|Meta)(?:Left|Right)|Space|Enter|Escape|Tab|Backspace)$/,
      ],
      message: 'キーコードは js/keymap.js だけが持ちます',
    },
  ],
  /** 名前の値（置き場のファイルと、直書きを見張る範囲、違反の決まりの名前）。 */
  NAMES: { file: 'js/names.js', scope: ['js/**'], rule: '責務の持ち主' },
  /** 0字下げの const・let にもドキュメントコメントを求める範囲。 */
  DOC_COMMENT_CONSTS: ['oz/**', 'js/**', 'tools/**'],
  /** サンプルコードの目印を検査する範囲。 */
  SAMPLE_MARKERS: ['js/**'],
  /** サンプルコードの目印の文字。 */
  SAMPLE_MARKER_TEXTS: { whole: '/* ozengine sample */', begin: '/* ozengine sample: begin */', end: '/* ozengine sample: end */' },
  /** 再exportだけにするファイル。 */
  REEXPORT_ONLY: ['oz/index.js'],
  /** 自動テストの名前と置き場。 */
  TEST_PLACEMENT: {
    testGlob: 'test/**',
    testName: /^test\/[^/]+\.test\.js$/,
    runnerName: /(^|\/)([^/]+\.test\.[cm]?js|[^/]+[-_]test\.[^/]+|test-[^/]+|test\.[cm]?js)$/,
  },
});

/**
 * パスが glob のどれかに合うかを返す。
 * @param {string} path ルートからの相対パス
 * @param {readonly string[]} globs glob の一覧
 * @returns {boolean} どれかに合えば true
 */
function matchesAny(path, globs) {
  return globs.some((g) => matchGlob(path, g));
}

/**
 * パスが検査する JS のソース（`SOURCE_EXTENSIONS` の拡張子）かを返す。
 * @param {string} path ルートからの相対パス
 * @returns {boolean} JS のソースなら true
 */
function isSource(path) {
  return RULES.SOURCE_EXTENSIONS.some((ext) => path.endsWith(ext));
}

/**
 * ファイルの集まりに、表 `RULES` の決まりをすべて当てて、違反をパス・行の順に並べて返す。
 * 入口で、各ファイルの先頭の BOM を除き、改行（CRLF・CR）を LF にそろえ、パスの区切りを `/` にそろえる。
 * JS は1回だけ `scanJs` する。`js/names.js`（`NAMES.file`）が入力に無ければ名前の値の検査はせず、開発資料が入力に無ければその検査はしない。
 * 対象にしないもの: `RULES` の範囲に合わないファイル（範囲の外は検査しない）、JS・`index.html`・開発資料以外のファイル。
 * @param {import('./checkScan.mjs').SourceFile[]} files 検査するファイル（`path` はルートからの相対パス）
 * @returns {import('./checkScan.mjs').Violation[]} 違反の一覧（パス・行の順）
 */
export function checkFiles(files) {
  const normalized = files.map((f) => ({
    path: f.path.replace(/\\/g, '/'),
    text: f.text.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n'),
  }));
  const scans = new Map();
  for (const f of normalized) {
    if (isSource(f.path)) scans.set(f.path, scanJs(f.text));
  }
  const out = [];
  const sources = normalized.filter((f) => scans.has(f.path));
  for (const f of normalized) {
    const scan = scans.get(f.path);
    if (scan) {
      out.push(...checkHead(f, RULES.HEAD));
      out.push(...checkDocComments(f, scan, { consts: matchesAny(f.path, RULES.DOC_COMMENT_CONSTS) }));
      if (matchesAny(f.path, RULES.SAMPLE_MARKERS)) out.push(...checkSampleMarkers(f, scan, RULES.SAMPLE_MARKER_TEXTS));
      if (matchesAny(f.path, RULES.REEXPORT_ONLY)) out.push(...checkReexportOnly(f, scan));
      const dep = RULES.DEPENDENCIES.find((row) => matchGlob(f.path, row.from));
      if (dep) out.push(...checkImports(f, scan, dep.allow, RULES.IMPORT_MAP));
      for (const row of RULES.FORBIDDEN_TOKENS) {
        if (matchesAny(f.path, row.scope) && !matchesAny(f.path, row.allowedIn)) out.push(...checkForbiddenTokens(f, scan, row));
      }
      for (const row of RULES.FORBIDDEN_LITERALS) {
        if (matchesAny(f.path, row.scope) && !matchesAny(f.path, row.allowedIn)) out.push(...checkForbiddenLiterals(f, scan, row));
      }
    } else if (RULES.HTML_FILES.includes(f.path)) {
      out.push(...checkHead(f, RULES.HEAD));
      out.push(...checkHtmlRefs(f, RULES.HTML_ALLOWED_REFS));
    } else if (RULES.DOC_FILE_PATTERN.test(f.path)) {
      out.push(...checkArchitectureDoc(f, RULES.DOC_LIMITS));
    }
  }
  const namesScan = scans.get(RULES.NAMES.file);
  if (namesScan) {
    const values = collectNameValues(namesScan);
    for (const f of sources) {
      if (f.path !== RULES.NAMES.file && matchesAny(f.path, RULES.NAMES.scope)) {
        out.push(...checkNameLiterals(f, scans.get(f.path), values, RULES.NAMES.rule));
      }
    }
  }
  out.push(...checkTestPlacement(sources.map((f) => f.path), RULES.TEST_PLACEMENT));
  return out
    .map((v, i) => ({ v, i }))
    .sort((a, b) => (a.v.path < b.v.path ? -1 : a.v.path > b.v.path ? 1 : a.v.line - b.v.line || a.i - b.i))
    .map((x) => x.v);
}

/**
 * 違反を1行の文字列にする（`パス:行 決まりの名前: 中身`。中身の改行は空白1つにする）。
 * @param {import('./checkScan.mjs').Violation} v 違反
 * @returns {string} 1行の文字列
 */
export function formatViolation(v) {
  return `${v.path}:${v.line} ${v.rule}: ${v.message.replace(/\s*\n\s*/g, ' ')}`;
}

/**
 * フォルダの下の、検査するソース（`SOURCE_EXTENSIONS`）のパスを再帰的に集める（フォルダが無ければ空）。
 * @param {string} root リポジトリのルートの絶対パス
 * @param {string} rel ルートからの相対パス（`/` 区切り）
 * @returns {string[]} ルートからの相対パス
 */
function walk(root, rel) {
  let entries;
  try {
    entries = readdirSync(join(root, rel), { withFileTypes: true });
  } catch {
    return [];
  }
  const found = [];
  for (const e of entries) {
    const path = `${rel}/${e.name}`;
    if (e.isDirectory()) found.push(...walk(root, path));
    else if (e.isFile() && isSource(path)) found.push(path);
  }
  return found;
}

/**
 * 作業ツリーから検査の対象のファイルを集める（`git ls-files` は使わない）。
 * `SOURCE_ROOTS` の下の JS のソース、ルートの `HTML_FILES`、ルートの開発資料（`DOC_FILE_PATTERN`）。`assets/`・`_doc/`・`_log/`・`.claude/` はたどらない。
 * @param {string} root リポジトリのルートの絶対パス
 * @returns {import('./checkScan.mjs').SourceFile[]} パス（`/` 区切り）の順に並べたファイル
 */
export function collectFiles(root) {
  const paths = [];
  for (const dir of RULES.SOURCE_ROOTS) paths.push(...walk(root, dir));
  let rootNames = [];
  try {
    rootNames = readdirSync(root, { withFileTypes: true }).filter((e) => e.isFile()).map((e) => e.name);
  } catch {
    rootNames = [];
  }
  for (const name of rootNames) {
    if (RULES.HTML_FILES.includes(name) || RULES.DOC_FILE_PATTERN.test(name)) paths.push(name);
  }
  paths.sort();
  return paths.map((path) => ({ path, text: readFileSync(join(root, path), 'utf8') }));
}

/**
 * 作業ツリーを検査して結果を出力する。合格なら1行を出し、違反があれば1件1行で出して `process.exitCode` を 1 にする。
 * @param {string} root リポジトリのルートの絶対パス
 * @returns {void}
 */
export function main(root) {
  const files = collectFiles(root);
  const violations = checkFiles(files);
  if (violations.length === 0) {
    console.log(`check: OK（${files.length} ファイル）`);
    return;
  }
  for (const v of violations) console.log(formatViolation(v));
  process.exitCode = 1;
}

/**
 * このファイルが `node tools/check.mjs` で直接実行されたかを返す（テストなどから import されたときは false）。
 * `process.argv[1]` と自分自身の実パスを比べる（win32 では大文字・小文字を区別しない）。
 * @returns {boolean} 直接実行されたとき true
 */
function isDirectRun() {
  if (!process.argv[1]) return false;
  try {
    const self = realpathSync.native(fileURLToPath(import.meta.url));
    const entry = realpathSync.native(resolve(process.argv[1]));
    return process.platform === 'win32' ? self.toLowerCase() === entry.toLowerCase() : self === entry;
  } catch {
    return false;
  }
}

if (isDirectRun()) {
  main(resolve(dirname(fileURLToPath(import.meta.url)), '..'));
}

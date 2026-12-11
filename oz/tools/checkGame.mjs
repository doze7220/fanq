/**
 * 責務: エンジンの標準の決まり（どのゲームにも当てはまる決まり）を持ち、ゲームの表に足して検査する（ゲームの検査の入口）。
 * 標準の決まりを当てるゲーム側の範囲は表の GAME_SCOPE で受け取り、プロジェクト固有の名前（フォルダ名・ファイル名）は持たない。
 */
/*
 * 使い方: ゲームの検査のファイルが、ゲームの表（checkRunner.mjs の表の項目と、必須の GAME_SCOPE）を defineRules で作り、
 * 末尾で runGameCheckIfDirect(import.meta.url, 表) を呼ぶ。呼ぶ側のファイルの1つ上のフォルダをルートとして検査する。
 *
 * 【標準の決まり（withStandardRules がゲームの表に足す。ゲームの表で外せない。外す口は作らない）】
 *  - 語（GAME_SCOPE の中のどこでも使えない。FORBIDDEN_TOKENS の先頭に足す）:
 *    責務の持ち主 localStorage（エンジンの Storage を使う）／AudioContext・webkitAudioContext（エンジンの Sound を使う）、
 *    利用側の基礎処理 requestAnimationFrame・addEventListener・getContext、
 *    時間の取得 performance.now・Date.now・new Date()・.timeStamp・.currentTime（実の日付は Engine.today() で取る）、
 *    windowへの追加 window.名前 への代入・window[…] への代入・Object.defineProperty(window, …) など。
 *  - import の向き（DENIED_IMPORTS の先頭に足す）: GAME_SCOPE のファイルは、エンジンの入口（oz/index.js と oz/three/index.js）以外の
 *    oz/ の中（内部の実装・同梱した外部のファイル・決まりの検査のスクリプト）を import できない。
 *  - HTML の参照先（HTML_FORBIDDEN_REFS の先頭に足す）: ルートの HTML の入口は tools/ と oz/tools/ を参照できない。
 *  - 検査の対象: ゲームの検査は oz/ の中を集めない（SOURCE_ROOTS に oz・oz/ で始まるフォルダ・`.`・空文字（ルート全体）を入れるとエラー。oz/ が書き換わっていないことは指紋の照合で確かめる）。
 *
 * 【検査しないもの（判定できない・迷うものは拾わない側に倒している）】
 *  - AudioContext の resume()（メソッド名が一般的で、呼ぶ相手が AudioContext かをコードから判定できない）。作成は語 AudioContext で見る。
 *  - 時間の取得: new Date(0) のように引数のあるものは時刻の取得でないので見ない。括弧の無い new Date も拾わない。
 *  - windowへの追加: window[…] の括弧の中に ] を含む書き方（window[a[0]] = 1）、window を別名にした代入、Object.defineProperty(globalThis, …) などの別の経路。
 *  - コメント・文字列・テンプレートリテラル・正規表現リテラルの中の語（コードとみなさない）、テンプレートリテラルの ${} の中。
 *  - 動的 import: `${` を含み、その前に `?`・`#` の無いテンプレートリテラルの動的 import（指定の全体を見ない）、式だけの動的 import。
 */
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkFiles, defineRules, isDirectRun, runCheck } from './checkRunner.mjs';
import { assignTo } from './checkTokens.mjs';

export { defineRules };

/**
 * 標準の決まりの語の式（凍結）。語の前後に区切り (?<![\w$]) と (?![\w$]) を付ける（\b は $ を語の文字として扱わない）。
 * ゲームの表と、エンジン自身を検査する表が同じ式を使い回すために export する（キー名 storage・soundTime・deviceDate は、エンジンの語の検査に自分が当たらないよう、語そのものを避けた名前にしている）。すべて `g` 付き（コメント・リテラルを空白にしたコードに当てる）。
 * @type {Readonly<{
 *   storage: RegExp[], audioContext: RegExp[], frameAndEvents: RegExp[], time: RegExp[], deviceDate: RegExp[], soundTime: RegExp[], windowAdd: RegExp[]
 * }>}
 */
export const PATTERNS = Object.freeze({
  storage: Object.freeze([/(?<![\w$])localStorage(?![\w$])/g]),
  audioContext: Object.freeze([/(?<![\w$])(?:webkitAudioContext|AudioContext)(?![\w$])/g]),
  frameAndEvents: Object.freeze([/(?<![\w$])(?:requestAnimationFrame|addEventListener|getContext)(?![\w$])/g]),
  time: Object.freeze([
    /(?<![\w$])performance\s*\.\s*now(?![\w$])/g,
    /(?<![\w$])Date\s*\.\s*now(?![\w$])/g,
    /\.\s*timeStamp(?![\w$])/g,
  ]),
  deviceDate: Object.freeze([/(?<![\w$])new\s+Date\s*\(\s*\)/g]),
  soundTime: Object.freeze([/\.\s*currentTime(?![\w$])/g]),
  windowAdd: Object.freeze([
    assignTo(/(?<![\w$.])window\s*\.\s*[\w$]+/),
    assignTo(/(?<![\w$.])window\s*\[[^\]\n]*\]/),
    /(?<![\w$])Object\s*\.\s*(?:defineProperty|defineProperties|assign)\s*\(\s*window\s*,/g,
  ]),
});

/**
 * ゲームの表のパス（SOURCE_ROOTS の要素・GAME_SCOPE の glob）を比べやすい形にする（区切りを `/` に、先頭の `./` と末尾の `/` を除く）。
 * @param {string} path パスまたは glob
 * @returns {string} そろえた文字列
 */
function normalizePath(path) {
  return String(path).replace(/\\/g, '/').replace(/^(\.\/)+/, '').replace(/\/+$/, '');
}

/**
 * ゲームの表の GAME_SCOPE と SOURCE_ROOTS を検査する。
 * GAME_SCOPE が無い・空・glob に oz/ で始まるものがあるとき、SOURCE_ROOTS に `oz`・`oz/` で始まるもの・`.`・空文字があるときは `Error` を投げる。
 * @param {Object} table ゲームの表
 * @returns {void}
 */
function validateGameTable(table) {
  const scope = table.GAME_SCOPE;
  if (!Array.isArray(scope) || scope.length === 0) {
    throw new Error('ゲームの表に必須の項目がありません: GAME_SCOPE（標準の決まりを当てる範囲の glob を1つ以上）');
  }
  for (const glob of scope) {
    const g = normalizePath(glob);
    if (g === 'oz' || g.startsWith('oz/')) throw new Error(`GAME_SCOPE に oz/ の中は入れられません: ${glob}`);
  }
  if (Array.isArray(table.SOURCE_ROOTS)) {
    for (const root of table.SOURCE_ROOTS) {
      const r = normalizePath(root);
      if (r === '' || r === '.' || r === 'oz' || r.startsWith('oz/')) {
        throw new Error(`SOURCE_ROOTS に oz/ を含むフォルダは入れられません（ゲームの検査は oz/ の中を集めません）: ${JSON.stringify(root)}`);
      }
    }
  }
}

/**
 * ゲームの表に標準の決まりを足し、GAME_SCOPE を取り除いた表を返す（checkRunner.mjs の checkFiles・runCheck に渡す表。項目名の検査はそちらで行う）。
 * 標準の決まりはゲームの表の項目より先に足す（外せない）。ゲームの表は変えない。
 * ゲームの表の FORBIDDEN_LITERALS・HTML_ALLOWED_REFS などの項目はそのまま渡す（標準の決まりは足さない）。
 * @param {Object} table ゲームの表（checkRunner.mjs の表の項目と、必須の GAME_SCOPE）
 * @returns {Object} 標準の決まりを足した表（GAME_SCOPE を含まない）
 * @throws {Error} GAME_SCOPE が無い・空のとき、GAME_SCOPE の glob が oz/ で始まるとき、SOURCE_ROOTS に oz/ を含むフォルダ・`.`・空文字があるとき
 */
export function withStandardRules(table) {
  validateGameTable(table);
  const { GAME_SCOPE: scope, ...rest } = table;
  const standardTokens = [
    { rule: '責務の持ち主', scope, allowedIn: [], patterns: [...PATTERNS.storage], message: 'localStorage は使わず、エンジンの Storage を使います' },
    { rule: '責務の持ち主', scope, allowedIn: [], patterns: [...PATTERNS.audioContext], message: 'AudioContext は作らず、エンジンの Sound を使います' },
    { rule: '利用側の基礎処理', scope, allowedIn: [], patterns: [...PATTERNS.frameAndEvents], message: 'ゲームに基礎処理を直書きできません（エンジンに口を足します）' },
    {
      rule: '時間の取得',
      scope,
      allowedIn: [],
      patterns: [...PATTERNS.time, ...PATTERNS.deviceDate, ...PATTERNS.soundTime],
      message: '時間を自分で取得できません（経過時間は引数で受け取り、実の日付は Engine.today() で取ります）',
    },
    { rule: 'windowへの追加', scope, allowedIn: [], patterns: [...PATTERNS.windowAdd], message: 'window にプロパティを追加できません' },
  ];
  const standardDenied = {
    scope,
    targets: ['oz/**'],
    except: ['oz/index.js', 'oz/three/index.js'],
    message: 'エンジンの入口（oz/index.js と oz/three/index.js）以外は import できません',
  };
  return {
    ...rest,
    HTML_FORBIDDEN_REFS: ['tools/**', 'oz/tools/**', ...(rest.HTML_FORBIDDEN_REFS ?? [])],
    DENIED_IMPORTS: [standardDenied, ...(rest.DENIED_IMPORTS ?? [])],
    FORBIDDEN_TOKENS: [...standardTokens, ...(rest.FORBIDDEN_TOKENS ?? [])],
  };
}

/**
 * ゲームの表に標準の決まりを足して、ファイルの集まりに当てる。
 * @param {import('./checkScan.mjs').SourceFile[]} files 検査するファイル（`path` はルートからの相対パス）
 * @param {Object} table ゲームの表（checkRunner.mjs の表の項目と、必須の GAME_SCOPE）
 * @returns {import('./checkScan.mjs').Violation[]} 違反の一覧（パス・行の順）
 * @throws {Error} 表の GAME_SCOPE・SOURCE_ROOTS（oz/ を含むフォルダ・`.`・空文字）・項目名が正しくないとき、NAMES があるのに allowLiterals が無いとき（checkRunner の表の検査）
 */
export function checkGameFiles(files, table) {
  return checkFiles(files, withStandardRules(table));
}

/**
 * ゲームの表に標準の決まりを足して、作業ツリーを検査して結果を出力する（合格の行の名前は `check`）。
 * @param {string} root ルートの絶対パス
 * @param {Object} table ゲームの表（checkRunner.mjs の表の項目と、必須の GAME_SCOPE）
 * @returns {void}
 * @throws {Error} 表の GAME_SCOPE・SOURCE_ROOTS（oz/ を含むフォルダ・`.`・空文字）・項目名が正しくないとき、NAMES があるのに allowLiterals が無いとき（checkRunner の表の検査）
 */
export function runGameCheck(root, table) {
  runCheck(root, withStandardRules(table), 'check');
}

/**
 * 呼ぶ側のファイルが `node <ファイル>` で直接実行されたときだけ、その1つ上のフォルダをルートとして `runGameCheck` する。
 * @param {string} moduleUrl 呼ぶ側の `import.meta.url`
 * @param {Object} table ゲームの表（checkRunner.mjs の表の項目と、必須の GAME_SCOPE）
 * @returns {void}
 * @throws {Error} 直接実行のときだけ、`runGameCheck` と同じ（表の GAME_SCOPE・SOURCE_ROOTS・項目名・NAMES の allowLiterals が正しくないとき）
 */
export function runGameCheckIfDirect(moduleUrl, table) {
  if (isDirectRun(moduleUrl)) {
    runGameCheck(resolve(dirname(fileURLToPath(moduleUrl)), '..'), table);
  }
}

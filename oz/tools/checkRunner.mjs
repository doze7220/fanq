/**
 * 責務: 決まりの表を引数で受け取り、作業ツリーのファイルを集めて各検査（check*.mjs）に当て、結果を並べて出力する。
 * プロジェクト固有の名前（フォルダ名・ファイル名・語）は持たない。表そのものはゲーム・リポジトリ側が持つ。
 */
import { readdirSync, readFileSync, realpathSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { matchGlob, scanJs } from './checkScan.mjs';
import { checkDocComments, checkHead, checkReexportOnly, checkSampleMarkers, checkTestPlacement } from './checkSource.mjs';
import { checkHtmlRefs, checkImports } from './checkDeps.mjs';
import { checkForbiddenLiterals, checkForbiddenTokens, checkNameLiterals, collectNameValues } from './checkTokens.mjs';
import { checkArchitectureDoc } from './checkDocs.mjs';

/**
 * 決まりの表の型。必須の項目は `SOURCE_ROOTS`・`SOURCE_EXTENSIONS` だけで、ほかは任意（無ければその検査をしない。空の一覧と同じ）。
 * 表にこの型に無い項目名があるとき、必須の項目が無いときは、`checkFiles`・`runCheck` の入口で `Error` を投げる（綴りの誤りで検査が黙って外れないように。`defineRules` は凍結だけで、項目名は見ない）。
 * 範囲の指定（scope・allowedIn・from・allow・targets・except など）は、ルートからのパスの glob
 * （`**` は `/` を含む任意の並び、`*` は `/` を含まない任意の並び）。
 * FORBIDDEN_TOKENS の patterns は、コメント・リテラルを空白にしたコードに `g` 付きで当てる。
 * FORBIDDEN_LITERALS の patterns は、文字列リテラルの中身の全体に当てる（`^`・`$` は要らない。`g`・`y`・`m` の旗は外して当てる）。
 * @typedef {Object} Rules
 * @property {string[]} SOURCE_ROOTS 【必須】検査するソースのフォルダ（その下を再帰的にたどる）。
 * @property {string[]} SOURCE_EXTENSIONS 【必須】ソースとして検査するファイルの拡張子。
 * @property {string[]} [SKIP_PATHS] 検査しないファイル（その下を集めず、渡されても検査しない。同梱した外部のファイルなど）。
 * @property {string[]} [HTML_FILES] ルートの HTML のうち検査するもの（ルートの HTML の入口）。
 * @property {string[]} [HTML_FORBIDDEN_REFS] ルートの HTML の入口（HTML_FILES）が参照してはいけない先。
 * @property {string[]} [HTML_ALLOWED_REFS] ルートの HTML の入口（HTML_FILES）が参照してよい先。書くと、どれにも合わない参照先が違反になる（HTML_FORBIDDEN_REFS に合う参照先は、そちらの違反だけを出す）。外部の URL は見ない。
 * @property {Object<string, string>} [IMPORT_MAP] HTML の import map と同じ置き換え。無いと裸の指定（`three` など）は解決できず違反になる。
 * @property {{from: string, allow: string[]}[]} [DEPENDENCIES] import の向き。上から順に、import する側のパスに最初に合った行を使う（どの行にも合わないファイルは、許す先の制限なし）。
 * @property {{scope: string[], targets: string[], except?: string[], message: string}[]} [DENIED_IMPORTS] import してはいけない先。`scope` に合うファイルの import の解決先が `targets` に合い `except` に合わなければ違反（`DEPENDENCIES` の行が無いファイルにも当たる。1つの import に違反は1件だけで、拒否に当たったら `DEPENDENCIES` の照合はしない）。
 * @property {{rule: string, scope: string[], allowedIn: string[], patterns: RegExp[], message: string}[]} [FORBIDDEN_TOKENS] 決まった場所の外で使ってはいけない語（コードの中だけ）。1行が1つの決まり。
 * @property {{rule: string, scope: string[], allowedIn: string[], patterns: RegExp[], message: string}[]} [FORBIDDEN_LITERALS] 決まった場所の外で書いてはいけない文字列（文字列リテラルの中身の全体に当てる。見るリテラルは NAMES の直書きの検査と同じ）。1行が1つの決まり。
 * @property {{file: string, scope: string[], rule: string, allowLiterals: {value: string, scope: string[]}[]}} [NAMES] 名前の値（置き場のファイルと、直書きを見張る範囲、違反の決まりの名前）。`allowLiterals` は必須の中身（省くと検査が `Error` で止まる。使わないなら空の配列）で、`scope` に合うファイルではその値を直書きとみなさない。
 * @property {{scope: string[], marker: string, maxLines: number}} [HEAD] 責務定義の印と行数の上限。`scope` に合うソースと HTML だけを見る。
 * @property {{scope: string[], consts: string[]}} [DOC_COMMENTS] ドキュメントコメントを求める範囲（`scope`）と、そのうち 0字下げの const・let にも求める範囲（`consts`）。
 * @property {{scope: string[], whole: string, begin: string, end: string}} [SAMPLE_MARKERS] サンプルコードの目印を検査する範囲（`scope`）と、目印の文字。
 * @property {string[]} [REEXPORT_ONLY] 再exportだけにするファイル。
 * @property {{pattern: RegExp, maxChars: number, maxItemChars: number, bodyStart: RegExp}} [DOC_FILES] ルートの開発資料（本体と分冊）のファイル名の形（`pattern`）と、大きさの目安・本文の始まりの見出しの形。
 * @property {{testGlob: string, testName: RegExp, runnerName: RegExp}} [TEST_PLACEMENT] 自動テストの名前と置き場。
 */

/** 表の必須の項目名。 */
const REQUIRED_KEYS = ['SOURCE_ROOTS', 'SOURCE_EXTENSIONS'];

/** 表の任意の項目名（`Rules` の型の項目のうち必須でないもの）。 */
const OPTIONAL_KEYS = [
  'SKIP_PATHS', 'HTML_FILES', 'HTML_FORBIDDEN_REFS', 'HTML_ALLOWED_REFS', 'IMPORT_MAP', 'DEPENDENCIES', 'DENIED_IMPORTS', 'FORBIDDEN_TOKENS',
  'FORBIDDEN_LITERALS', 'NAMES', 'HEAD', 'DOC_COMMENTS', 'SAMPLE_MARKERS', 'REEXPORT_ONLY', 'DOC_FILES', 'TEST_PLACEMENT',
];

/**
 * 表の項目名と形を検査する。知らない項目名がある、必須の項目が無い、`NAMES` があるのに必須の中身 `allowLiterals` が配列でないときは `Error` を投げる。
 * `allowLiterals` を省いたときに空の一覧とみなすことはしない（名前の値の置き場が入力に無いときも止まる）。
 * @param {Rules} rules 決まりの表
 * @returns {void}
 * @throws {Error} 上のとき
 */
function validateRules(rules) {
  const known = new Set([...REQUIRED_KEYS, ...OPTIONAL_KEYS]);
  for (const key of Object.keys(rules)) {
    if (!known.has(key)) throw new Error(`決まりの表に知らない項目があります: ${key}`);
  }
  for (const key of REQUIRED_KEYS) {
    if (!Array.isArray(rules[key])) throw new Error(`決まりの表に必須の項目がありません: ${key}`);
  }
  if (rules.NAMES !== undefined && !Array.isArray(rules.NAMES?.allowLiterals)) {
    throw new Error('決まりの表の NAMES に必須の中身がありません: allowLiterals（{ value, scope }[]。使わないなら空の配列 [] を書きます）');
  }
}

/**
 * 値を深く凍結して返す（配列・オブジェクトの中まで。RegExp は lastIndex を使うので凍結しない）。表の項目名の検査はしない。
 * @template T
 * @param {T} table 決まりの表
 * @returns {T} 同じ値（凍結済み）
 */
export function defineRules(table) {
  return deepFreeze(table);
}

/**
 * 値を深く凍結する（配列・オブジェクトの中まで。RegExp は凍結しない）。
 * @param {*} value 凍結する値
 * @returns {*} 同じ値（凍結済み）
 */
function deepFreeze(value) {
  if (value === null || typeof value !== 'object' || value instanceof RegExp) return value;
  for (const key of Object.keys(value)) deepFreeze(value[key]);
  return Object.freeze(value);
}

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
 * @param {Rules} rules 決まりの表
 * @returns {boolean} JS のソースなら true
 */
function isSource(path, rules) {
  return rules.SOURCE_EXTENSIONS.some((ext) => path.endsWith(ext));
}

/**
 * ファイルの集まりに、表 `rules` の決まりをすべて当てて、違反をパス・行の順に並べて返す。
 * 入口で、各ファイルの先頭の BOM を除き、改行（CRLF・CR）を LF にそろえ、パスの区切りを `/` にそろえる。
 * JS は1回だけ `scanJs` する。名前の値の置き場（`NAMES.file`）が入力に無ければ名前の値の検査はせず、開発資料が入力に無ければその検査はしない。
 * 対象にしないもの: `rules` の範囲に合わないファイル（範囲の外は検査しない）、`SKIP_PATHS` に合うファイル（渡されても検査せず、テストの置き場の検査にも渡さない）、JS・ルートの HTML の入口（`HTML_FILES`）・開発資料以外のファイル。
 * @param {import('./checkScan.mjs').SourceFile[]} files 検査するファイル（`path` はルートからの相対パス）
 * @param {Rules} rules 決まりの表
 * @returns {import('./checkScan.mjs').Violation[]} 違反の一覧（パス・行の順）
 */
export function checkFiles(files, rules) {
  validateRules(rules);
  const skip = rules.SKIP_PATHS ?? [];
  const htmlFiles = rules.HTML_FILES ?? [];
  const normalized = files
    .map((f) => ({
      path: f.path.replace(/\\/g, '/'),
      text: f.text.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n'),
    }))
    .filter((f) => !matchesAny(f.path, skip));
  const scans = new Map();
  for (const f of normalized) {
    if (isSource(f.path, rules)) scans.set(f.path, scanJs(f.text));
  }
  const out = [];
  const sources = normalized.filter((f) => scans.has(f.path));
  for (const f of normalized) {
    const scan = scans.get(f.path);
    if (scan) {
      if (rules.HEAD && matchesAny(f.path, rules.HEAD.scope)) out.push(...checkHead(f, rules.HEAD));
      if (rules.DOC_COMMENTS && matchesAny(f.path, rules.DOC_COMMENTS.scope)) {
        out.push(...checkDocComments(f, scan, { consts: matchesAny(f.path, rules.DOC_COMMENTS.consts) }));
      }
      if (rules.SAMPLE_MARKERS && matchesAny(f.path, rules.SAMPLE_MARKERS.scope)) out.push(...checkSampleMarkers(f, scan, rules.SAMPLE_MARKERS));
      if (rules.REEXPORT_ONLY && matchesAny(f.path, rules.REEXPORT_ONLY)) out.push(...checkReexportOnly(f, scan));
      const dep = (rules.DEPENDENCIES ?? []).find((row) => matchGlob(f.path, row.from));
      const denied = (rules.DENIED_IMPORTS ?? []).filter((row) => matchesAny(f.path, row.scope));
      if (dep || denied.length > 0) out.push(...checkImports(f, scan, dep ? dep.allow : null, rules.IMPORT_MAP ?? {}, denied));
      for (const row of rules.FORBIDDEN_TOKENS ?? []) {
        if (matchesAny(f.path, row.scope) && !matchesAny(f.path, row.allowedIn)) out.push(...checkForbiddenTokens(f, scan, row));
      }
      for (const row of rules.FORBIDDEN_LITERALS ?? []) {
        if (matchesAny(f.path, row.scope) && !matchesAny(f.path, row.allowedIn)) out.push(...checkForbiddenLiterals(f, scan, row));
      }
    } else if (htmlFiles.includes(f.path)) {
      if (rules.HEAD && matchesAny(f.path, rules.HEAD.scope)) out.push(...checkHead(f, rules.HEAD));
      if (rules.HTML_FORBIDDEN_REFS || rules.HTML_ALLOWED_REFS) out.push(...checkHtmlRefs(f, rules.HTML_FORBIDDEN_REFS ?? [], rules.HTML_ALLOWED_REFS ?? null));
    } else if (rules.DOC_FILES && rules.DOC_FILES.pattern.test(f.path)) {
      out.push(...checkArchitectureDoc(f, rules.DOC_FILES));
    }
  }
  const namesScan = rules.NAMES ? scans.get(rules.NAMES.file) : undefined;
  if (namesScan) {
    const values = collectNameValues(namesScan);
    for (const f of sources) {
      if (f.path !== rules.NAMES.file && matchesAny(f.path, rules.NAMES.scope)) {
        const allowed = new Set(rules.NAMES.allowLiterals.filter((a) => matchesAny(f.path, a.scope)).map((a) => a.value));
        const effective = allowed.size === 0 ? values : new Set([...values].filter((v) => !allowed.has(v)));
        out.push(...checkNameLiterals(f, scans.get(f.path), effective, rules.NAMES.rule));
      }
    }
  }
  if (rules.TEST_PLACEMENT) out.push(...checkTestPlacement(sources.map((f) => f.path), rules.TEST_PLACEMENT));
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
 * フォルダの下の、検査するソース（`SOURCE_EXTENSIONS`）のパスを再帰的に集める（フォルダが無ければ空）。`SKIP_PATHS` に合うファイルは集めず、読まない。
 * @param {string} root ルートの絶対パス
 * @param {string} rel ルートからの相対パス（`/` 区切り）
 * @param {Rules} rules 決まりの表
 * @returns {string[]} ルートからの相対パス
 */
function walk(root, rel, rules) {
  let entries;
  try {
    entries = readdirSync(join(root, rel), { withFileTypes: true });
  } catch {
    return [];
  }
  const found = [];
  for (const e of entries) {
    const path = `${rel}/${e.name}`;
    if (e.isDirectory()) found.push(...walk(root, path, rules));
    else if (e.isFile() && isSource(path, rules) && !matchesAny(path, rules.SKIP_PATHS ?? [])) found.push(path);
  }
  return found;
}

/**
 * 作業ツリーから検査の対象のファイルを集める（`git ls-files` は使わない）。
 * `SOURCE_ROOTS` の下の JS のソース（`SKIP_PATHS` に合うものは除く）、ルートの `HTML_FILES`、ルートの開発資料（`DOC_FILES.pattern`）。表に無いフォルダはたどらない。
 * @param {string} root ルートの絶対パス
 * @param {Rules} rules 決まりの表
 * @returns {import('./checkScan.mjs').SourceFile[]} パス（`/` 区切り）の順に並べたファイル
 */
export function collectFiles(root, rules) {
  validateRules(rules);
  const paths = [];
  for (const dir of rules.SOURCE_ROOTS) paths.push(...walk(root, dir, rules));
  let rootNames = [];
  try {
    rootNames = readdirSync(root, { withFileTypes: true }).filter((e) => e.isFile()).map((e) => e.name);
  } catch {
    rootNames = [];
  }
  for (const name of rootNames) {
    if ((rules.HTML_FILES ?? []).includes(name) || (rules.DOC_FILES && rules.DOC_FILES.pattern.test(name))) paths.push(name);
  }
  paths.sort();
  return paths.map((path) => ({ path, text: readFileSync(join(root, path), 'utf8') }));
}

/**
 * 作業ツリーを検査して結果を出力する。合格なら `${label}: OK（N ファイル）` の1行を出し、違反があれば1件1行で出して `process.exitCode` を 1 にする。
 * @param {string} root ルートの絶対パス
 * @param {Rules} rules 決まりの表
 * @param {string} label 合格の行の先頭に付ける名前
 * @returns {void}
 */
export function runCheck(root, rules, label) {
  validateRules(rules);
  const files = collectFiles(root, rules);
  const violations = checkFiles(files, rules);
  if (violations.length === 0) {
    console.log(`${label}: OK（${files.length} ファイル）`);
    return;
  }
  for (const v of violations) console.log(formatViolation(v));
  process.exitCode = 1;
}

/**
 * 呼ぶ側のファイルが `node <ファイル>` で直接実行されたかを返す（テストなどから import されたときは false）。
 * `process.argv[1]` と呼ぶ側の実パスを比べる（win32 では大文字・小文字を区別しない）。
 * @param {string} moduleUrl 呼ぶ側の `import.meta.url`
 * @returns {boolean} 直接実行されたとき true
 */
export function isDirectRun(moduleUrl) {
  if (!process.argv[1]) return false;
  try {
    const self = realpathSync.native(fileURLToPath(moduleUrl));
    const entry = realpathSync.native(resolve(process.argv[1]));
    return process.platform === 'win32' ? self.toLowerCase() === entry.toLowerCase() : self === entry;
  } catch {
    return false;
  }
}

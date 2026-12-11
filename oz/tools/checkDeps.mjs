/**
 * 責務: import の向きの検査。import の指定の取り出し、指定からリポジトリ内のパスへの解決、許された向きとの照合、ルートの HTML の入口の参照先の検査を行う。
 * フォルダ名・ファイル名・許される向きの表は持たず、許される先・import map・許す・禁止の範囲は呼ぶ側から引数で受け取る。
 */
import { posix } from 'node:path';
import { lineOf, matchGlob } from './checkScan.mjs';

/** 決まりの名前: import の向き。 */
const RULE_DEPS = 'importの向き';

/** `import` の語（前が識別子の文字・`.` でなく、後ろが識別子の文字でないもの）。`import.meta`・`a.import` には当たらない。 */
const RE_IMPORT_WORD = /(?<![\w$.])import(?![\w$])/g;

/** `export` の語（前が識別子の文字・`.` でなく、後ろが識別子の文字でないもの）。 */
const RE_EXPORT_WORD = /(?<![\w$.])export(?![\w$])/g;

/** `import`・`export` の後ろから `from` の直後までの部分（直後が引用符になる `from` まで広げる。名前・`,`・`{}`・`*`・空白だけを許す。位置は sticky で指定する）。 */
const RE_CLAUSE_FROM = /[\w$\s,{}*]*?(?<![\w$])from(?![\w$])\s*(?=['"])/y;

/** 値の先頭が URL のスキーム（`https:`・`data:` など）か、`//` 始まりのもの。 */
const RE_URL_LIKE = /^([a-zA-Z][a-zA-Z0-9+.-]*:|\/\/)/;

/** HTML の開始タグ1つ（`>` を含む属性値には対応しない）。 */
const RE_HTML_TAG = /<[a-zA-Z][^<>]*>/g;

/** タグの中の `src="…"`・`href="…"`・引用符の無い値（前が空白のものだけ。`data-src` には当たらない。属性名の大文字小文字は区別しない）。 */
const RE_HTML_ATTR = /(?<=\s)(?:src|href)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+))/gi;

/** import map の `<script type="importmap">…</script>`（中身が組 1。`type` の値は `"importmap"`・`'importmap'`・引用符の無い `importmap` を見て、`importmap-x` のようなものは見ない。タグ名・属性名・`importmap` の大文字小文字は区別しない）。 */
const RE_IMPORTMAP = /<script\b[^>]*\btype\s*=\s*(?:"importmap"|'importmap'|importmap(?=[\s/>]))[^>]*>([\s\S]*?)<\/script\s*>/gi;

/**
 * 指定の文字から、`?` と `#` より後ろを除く。
 * @param {string} s 指定または参照先
 * @returns {string} クエリ・ハッシュを除いた文字列
 */
function stripQueryHash(s) {
  const i = s.search(/[?#]/);
  return i < 0 ? s : s.slice(0, i);
}

/**
 * 開きの区切りの位置から、その位置に始まるリテラルを引くための表を作る。
 * @param {import('./checkScan.mjs').JsScan} scan 切り分けた結果
 * @returns {Map<number, import('./checkScan.mjs').LiteralToken>} 開きの区切りの位置 → リテラル
 */
function literalsByStart(scan) {
  const map = new Map();
  for (const lit of scan.literals) map.set(lit.start, lit);
  return map;
}

/**
 * 位置から後ろの空白（コードでは、コメントも空白になっている）を飛ばした位置を返す。
 * @param {string} code コード（`JsScan.code`）
 * @param {number} i 開始位置
 * @returns {number} 空白でない最初の文字の位置（なければ末尾）
 */
function skipSpaces(code, i) {
  let j = i;
  while (j < code.length && /\s/.test(code[j])) j += 1;
  return j;
}

/**
 * import・export 文が `from` で指す文字列リテラルを探す（`import … from '…'`・`export … from '…'`）。
 * @param {string} code コード
 * @param {Map<number, import('./checkScan.mjs').LiteralToken>} byStart 開きの位置 → リテラル
 * @param {number} from 語（`import`・`export`）の直後の位置
 * @returns {import('./checkScan.mjs').LiteralToken | null} 引用符のリテラル。なければ null
 */
function findFromLiteral(code, byStart, from) {
  RE_CLAUSE_FROM.lastIndex = from;
  if (!RE_CLAUSE_FROM.test(code)) return null;
  const lit = byStart.get(RE_CLAUSE_FROM.lastIndex);
  return lit && lit.kind === 'quote' ? lit : null;
}

/**
 * JS のファイルの import の指定を取り出す。キーワードはコード（`scan.code`）の上で見つけ、指定の文字は開きの区切りの位置に始まるリテラルから読む。
 * 取り出すもの: `import … from '…'`（複数行を含む）、`import '…'`、`export … from '…'`、`import('…')`（`${` を含まないテンプレートリテラルは普通の文字列と同じ。
 * `${` を含むテンプレートリテラルは、`${` より前に `?` か `#` があるときだけ、パスが書き終わっているので取る。`import … from` の名前に `from` を含むものも取る）。
 * 指定の `?` と `#` より後は除く。
 * 対象にしないもの: コメントと文字列の中の `import`（JSDoc の型注釈 `import('./X.js')` を含む）、`import.meta`、`obj.import(…)`、
 * 式だけの動的 import（`import(name)`・`import('a' + b)`）、`${` より前に `?`・`#` の無いテンプレートリテラルの動的 import（パスの途中までの文字列を判定しない）。
 * @param {import('./checkScan.mjs').SourceFile} file 検査するファイル（`path`・`text` は使わず、`scan` の元の文字列）
 * @param {import('./checkScan.mjs').JsScan} scan `file.text` を `scanJs` で切り分けた結果
 * @returns {{ specifier: string, line: number }[]} 指定と行（1始まり）。出現順
 */
export function extractImports(file, scan) {
  const code = scan.code;
  const byStart = literalsByStart(scan);
  const found = [];

  for (const m of code.matchAll(RE_IMPORT_WORD)) {
    const after = m.index + m[0].length;
    const next = skipSpaces(code, after);
    const ch = code[next];
    let lit = null;
    if (ch === '(') {
      const at = skipSpaces(code, next + 1);
      lit = byStart.get(at) || null;
      if (lit && lit.kind === 'regex') lit = null;
      if (lit && lit.kind === 'template' && lit.hasExpr) {
        const head = lit.value.slice(0, lit.value.indexOf('${'));
        if (!/[?#]/.test(head)) lit = null;
      }
      if (lit) {
        const tail = code[skipSpaces(code, lit.end)];
        if (tail !== ')' && tail !== ',') lit = null;
      }
    } else if (ch === '"' || ch === "'") {
      lit = byStart.get(next) || null;
    } else {
      lit = findFromLiteral(code, byStart, after);
    }
    if (!lit) continue;
    const specifier = stripQueryHash(lit.value);
    if (specifier === '') continue;
    found.push({ specifier, line: lit.line, at: lit.start });
  }

  for (const m of code.matchAll(RE_EXPORT_WORD)) {
    const lit = findFromLiteral(code, byStart, m.index + m[0].length);
    if (!lit) continue;
    const specifier = stripQueryHash(lit.value);
    if (specifier === '') continue;
    found.push({ specifier, line: lit.line, at: lit.start });
  }

  found.sort((a, b) => a.at - b.at);
  const unique = found.filter((f, i) => i === 0 || f.at !== found[i - 1].at);
  return unique.map(({ specifier, line }) => ({ specifier, line }));
}

/**
 * import の指定を、リポジトリのルートからのパスに解決する。
 * 規則: `node:` 始まりはそのまま返す。`./`・`../` は fromPath の場所から、`/` 始まりはルートから正規化する。
 * それ以外は importMap（完全一致のキー、または `/` で終わるキーの前方一致。長いキーを先に見る）で置き換える。
 * 解決できない（どれにも当たらない、ルートの外に出る、`https:` などの URL、空）ときは null を返す。
 * @param {string} fromPath import する側のファイルの、`/` 区切りのルートからの相対パス
 * @param {string} specifier import の指定（`?`・`#` を除いたもの）
 * @param {Record<string, string>} importMap import map（キー → ルートからのパス）
 * @returns {string | null} 解決したパス（`node:` 始まりはそのまま）。解決できなければ null
 */
export function resolveSpecifier(fromPath, specifier, importMap) {
  if (specifier === '') return null;
  if (specifier.startsWith('node:')) return specifier;
  let resolved;
  if (specifier.startsWith('./') || specifier.startsWith('../')) {
    resolved = posix.normalize(posix.join(posix.dirname(fromPath), specifier));
  } else if (specifier.startsWith('//')) {
    return null;
  } else if (specifier.startsWith('/')) {
    resolved = posix.normalize(specifier.slice(1));
  } else {
    const keys = Object.keys(importMap).sort((a, b) => b.length - a.length);
    let mapped = null;
    for (const key of keys) {
      if (specifier === key) {
        mapped = importMap[key];
        break;
      }
      if (key.endsWith('/') && specifier.startsWith(key)) {
        mapped = importMap[key] + specifier.slice(key.length);
        break;
      }
    }
    if (mapped === null) return null;
    resolved = posix.normalize(mapped);
  }
  if (resolved === '..' || resolved.startsWith('../')) return null;
  return resolved;
}

/**
 * 1つの JS ファイルの import が、許された向きに合うか検査する（決まりの名前 `importの向き`）。
 * 解決できない指定も違反にする。違反の中身には、解決先と許される先を書く。
 * 対象にしないもの: `extractImports` が取り出さない指定（式だけの動的 import など）。
 * `node:` の指定は、サブパス（`node:assert/strict` など）を除いた `node:assert` で照合する（`node:*` の `*` は `/` を含まないため）。
 * `allow` と `denied` を決める（import する側に合う行を選ぶ）のは呼ぶ側で、どちらの行にも合わないファイルはこの関数を呼ばない。
 * 解決先が `denied` のどれかの `targets` に合い `except` に合わないときは、その行の `message` と解決先を中身にした違反を1件だけ出す（`allow` の照合はしない）。
 * `allow` が `null` のときは、拒否に当たらない解決済みの指定をすべて合格にする（`allow` の行が無く、拒否の行だけがあるファイル）。
 * @param {import('./checkScan.mjs').SourceFile} file 検査するファイル
 * @param {import('./checkScan.mjs').JsScan} scan `file.text` を `scanJs` で切り分けた結果
 * @param {string[] | null} allow import してよい先のパターン（glob。`matchGlob` で照合する）。`null` は許す先の制限なし
 * @param {Record<string, string>} importMap import map
 * @param {{ targets: string[], except?: string[], message: string }[]} [denied] import してはいけない先の行（`targets` に合い `except` に合わないものが違反）
 * @returns {import('./checkScan.mjs').Violation[]} 違反の一覧
 */
export function checkImports(file, scan, allow, importMap, denied = []) {
  const violations = [];
  const allowText = allow === null || allow.length === 0 ? 'なし' : allow.join('・');
  for (const { specifier, line } of extractImports(file, scan)) {
    const resolved = resolveSpecifier(file.path, specifier, importMap);
    if (resolved === null) {
      violations.push({
        path: file.path,
        line,
        rule: RULE_DEPS,
        message: `import '${specifier}' を解決できません（許される先: ${allowText}）`,
      });
      continue;
    }
    const target = resolved.startsWith('node:') ? resolved.split('/')[0] : resolved;
    const hit = denied.find((row) => row.targets.some((g) => matchGlob(target, g)) && !(row.except ?? []).some((g) => matchGlob(target, g)));
    if (hit) {
      violations.push({
        path: file.path,
        line,
        rule: RULE_DEPS,
        message: `import '${specifier}' の解決先 ${resolved} は許されていません（${hit.message}）`,
      });
      continue;
    }
    if (allow === null || allow.some((glob) => matchGlob(target, glob))) continue;
    violations.push({
      path: file.path,
      line,
      rule: RULE_DEPS,
      message: `import '${specifier}' の解決先 ${resolved} は許されていません（許される先: ${allowText}）`,
    });
  }
  return violations;
}

/**
 * HTML の中の HTML コメント（`<!-- … -->`）を、改行を残して空白にする。
 * @param {string} text HTML の全文
 * @returns {string} 元と同じ長さの文字列
 */
function blankHtmlComments(text) {
  return text.replace(/<!--[\s\S]*?(-->|$)/g, (s) => s.replace(/[^\n]/g, ' '));
}

/**
 * HTML の参照先の値を、ルートからのパスにそろえる（`?`・`#` より後と、先頭の `./`・`/` を除く）。
 * @param {string} value `src`・`href`・import map の値
 * @returns {string | null} ルートからのパス。URL（スキーム付き・`//` 始まり）と空は null
 */
function normalizeHtmlRef(value) {
  const v = stripQueryHash(value.trim());
  if (v === '' || RE_URL_LIKE.test(v)) return null;
  return posix.normalize(v).replace(/^\/+/, '');
}

/**
 * ルートの HTML の入口の参照先が、参照してはいけない範囲に当たらないか検査する（決まりの名前 `importの向き`）。
 * 参照してよい先（`allowed`）を渡したときは、参照してはいけない範囲に合う参照先はその違反だけを出し（参照してはいけない先を優先。参照してよい先の照合はしない）、
 * 合わなければ `allowed` のどれにも合わない参照先を違反にする。1つの参照先に違反は1件だけ。`allowed` が `null` なら参照してよい先の照合はしない（空の一覧は「どれにも合わない」）。
 * 見る値: 開始タグの `src="…"`・`href="…"` と、`<script type="importmap">` の JSON の `imports` の値（`<SCRIPT TYPE="importmap">` のような大文字と、引用符の無い `<script type=importmap>` も見る。`type` の値が `importmap-x` のようなものは import map として扱わない）。
 * 対象にしないもの（どちらの照合でも）: HTML コメントの中、スキーム付きの URL、`>` を含む属性値のタグ（引用符の無い値と大文字の属性名は見る）、JSON として読めない import map、`scopes`、
 * `<script>` の中身の JS の `import`。
 * 属性値の中に書いた `src=`・`href=` の文字も参照として読む（例: `<a title="see src=dir/a.js">` は違反になる。属性の区切りまでは見分けない）。
 * @param {import('./checkScan.mjs').SourceFile} file 検査する HTML
 * @param {string[]} forbidden 参照してはいけない範囲のパターン（glob）
 * @param {string[] | null} [allowed] 参照してよい先のパターン（glob）。`null`（既定）は参照してよい先の照合をしない
 * @returns {import('./checkScan.mjs').Violation[]} 違反の一覧
 */
export function checkHtmlRefs(file, forbidden, allowed = null) {
  const text = blankHtmlComments(file.text);
  const violations = [];
  /**
   * 1つの参照先を判定して、違反なら足す。
   * @param {string} value 値
   * @param {number} index 値の近くの位置（行番号の元）
   * @returns {void}
   */
  const judge = (value, index) => {
    const ref = normalizeHtmlRef(value);
    if (ref === null) return;
    const hit = forbidden.find((glob) => matchGlob(ref, glob));
    if (hit !== undefined) {
      violations.push({
        path: file.path,
        line: lineOf(text, index),
        rule: RULE_DEPS,
        message: `参照先 '${value}'（${ref}）は参照してはいけない範囲 ${hit} にあります`,
      });
      return;
    }
    if (allowed === null || allowed.some((glob) => matchGlob(ref, glob))) return;
    violations.push({
      path: file.path,
      line: lineOf(text, index),
      rule: RULE_DEPS,
      message: `参照先 '${value}'（${ref}）は参照してよい先（${allowed.length === 0 ? 'なし' : allowed.join('・')}）のどれにも合いません`,
    });
  };

  for (const tag of text.matchAll(RE_HTML_TAG)) {
    for (const attr of tag[0].matchAll(RE_HTML_ATTR)) {
      const value = attr[1] ?? attr[2] ?? attr[3];
      judge(value, tag.index + attr.index);
    }
  }

  for (const block of text.matchAll(RE_IMPORTMAP)) {
    let json;
    try {
      json = JSON.parse(block[1]);
    } catch {
      continue;
    }
    const imports = json && typeof json === 'object' ? json.imports : null;
    if (!imports || typeof imports !== 'object') continue;
    const bodyStart = block.index + block[0].indexOf(block[1]);
    for (const value of Object.values(imports)) {
      if (typeof value !== 'string') continue;
      const at = block[1].indexOf(JSON.stringify(value));
      judge(value, bodyStart + (at < 0 ? 0 : at));
    }
  }

  violations.sort((a, b) => a.line - b.line);
  return violations;
}

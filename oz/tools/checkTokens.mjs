/**
 * 責務: 語と文字列の検査。決まった場所の外で使ってはいけない語（コードの中だけ）と文字列（文字列リテラルの中身の全体）、名前の値の直書きを見つける。
 * 語・文字列の一覧・ファイル名・範囲は持たず、検査の行（式・決まりの名前・説明）と名前の値は呼ぶ側から引数で受け取る。
 */
import { lineOf } from './checkScan.mjs';

/** 違反の中身に入れる、当たった文字列の最大の長さ（これを超える分は切る）。 */
const MAX_SHOWN = 60;

/** 名前の値を探すとき、`:` から前へたどる範囲を止める文字（オブジェクトのプロパティの区切り・開き括弧）。 */
const KEY_STOPPERS = '{,;([}';

/** 代入の記号の式（`=`・`+=`・`**=`・`>>>=`・`&&=`・`||=`・`??=` など。`==`・`===`・`=>`・`>=`・`<=`・`!=` には当たらない）。`assignTo` だけが使う。 */
const ASSIGN_SOURCE = '\\s*(?:[-+*/%&|^]|\\*\\*|<<|>>>?|&&|\\|\\||\\?\\?)?=(?![=>])';

/**
 * 語の式の後ろに代入の記号の式をつないだ、`g` 付きの正規表現を返す（語の式の `source` を使う。`flags` は引き継がない）。
 * 語の検査の式で「この語への代入」を見つけるために使う（代入の記号の式はこのファイルの1か所だけに書く）。
 * @param {RegExp} target 代入される側の式（例: `window` に続くプロパティ名の式）
 * @returns {RegExp} `target.source` に代入の記号の式をつないだ `g` 付きの正規表現
 */
export function assignTo(target) {
  return new RegExp(target.source + ASSIGN_SOURCE, 'g');
}

/**
 * 当たった文字列を、違反の中身に入れる短い1行にする（空白の並びは1つにし、長いものは切る）。
 * @param {string} s 当たった文字列
 * @returns {string} 表示用の文字列
 */
function shown(s) {
  const t = s.replace(/\s+/g, ' ');
  return t.length > MAX_SHOWN ? `${t.slice(0, MAX_SHOWN)}…` : t;
}

/**
 * 位置の手前にある、空白（コードでは、コメントも空白になっている）でない最初の文字の位置を返す。
 * @param {string} code コード（`JsScan.code`）
 * @param {number} i この位置の手前から前へたどる
 * @returns {number} 空白でない文字の位置（なければ -1）
 */
function prevNonSpace(code, i) {
  let j = i - 1;
  while (j >= 0 && /\s/.test(code[j])) j -= 1;
  return j;
}

/**
 * 位置で終わる語（識別子の文字 `[\w$]` の並び）を返す。前が `.` のもの（プロパティ）は語とみなさず空文字を返す。
 * @param {string} code コード
 * @param {number} end 語の最後の文字の位置
 * @returns {string} 語。語でない・前が `.` なら空文字
 */
function wordEndingAt(code, end) {
  let s = end;
  while (s >= 0 && /[\w$]/.test(code[s])) s -= 1;
  if (s === end) return '';
  const before = prevNonSpace(code, s + 1);
  if (before >= 0 && code[before] === '.') return '';
  return code.slice(s + 1, end + 1);
}

/**
 * リテラルが import・export の指定（`from '…'`・`import '…'`・`import('…')`）かどうかを、手前のコードから判定する。
 * @param {string} code コード
 * @param {import('./checkScan.mjs').LiteralToken} lit 引用符・テンプレートのリテラル
 * @returns {boolean} 指定なら真
 */
function isModuleSpecifier(code, lit) {
  let p = prevNonSpace(code, lit.start);
  if (p < 0) return false;
  if (code[p] === '(') {
    p = prevNonSpace(code, p);
    return p >= 0 && wordEndingAt(code, p) === 'import';
  }
  const word = wordEndingAt(code, p);
  return word === 'from' || word === 'import';
}

/**
 * リテラルが、値を直書きとして数えるもの（引用符の文字列、`${` を含まないテンプレートリテラル）かどうかを返す。
 * タグ付きテンプレート（開きの直前が識別子・`)`・`]`）は数えない。
 * @param {string} code コード
 * @param {import('./checkScan.mjs').LiteralToken} lit リテラル
 * @returns {boolean} 数えるなら真
 */
function isPlainString(code, lit) {
  if (lit.kind === 'quote') return lit.value.length > 0;
  if (lit.kind !== 'template' || lit.hasExpr || lit.value.length === 0) return false;
  const p = prevNonSpace(code, lit.start);
  return p < 0 || !/[\w$)\]]/.test(code[p]);
}

/** import 属性の値（`with { type: '…'` の `'…'`）の手前を表す式（手前のコードの終わりに当てる）。`isImportAttributeValue` だけが使う。 */
const RE_IMPORT_ATTR_HEAD = /(?<![\w$.])(?:with|assert)\s*\{\s*type\s*:\s*$/;

/** import 属性の値かを調べるとき、リテラルの手前から読むコードの長さ。`isImportAttributeValue` だけが使う。 */
const ATTR_LOOKBEHIND = 80;

/**
 * リテラルが import 属性の値（`with { type: 'json' }` の `'json'`）かどうかを、手前のコードから判定する。
 * @param {string} code コード
 * @param {import('./checkScan.mjs').LiteralToken} lit 引用符・テンプレートのリテラル
 * @returns {boolean} import 属性の値なら真
 */
function isImportAttributeValue(code, lit) {
  return RE_IMPORT_ATTR_HEAD.test(code.slice(Math.max(0, lit.start - ATTR_LOOKBEHIND), lit.start));
}

/**
 * 値の検査（名前の値の直書き・決まった場所の外で書いてはいけない文字列）で見る文字列リテラルかどうかを返す。
 * 見るのは、空でない引用符の文字列と、`${` を含まずタグ付きでないテンプレートリテラル。
 * import・export の指定と import 属性の値は除く。中身のエスケープは解かない。
 * この判定を使う検査は `checkNameLiterals` と `checkForbiddenLiterals` の2つで、見るリテラルの選び方はここだけで決める。
 * @param {string} code コード
 * @param {import('./checkScan.mjs').LiteralToken} lit リテラル
 * @returns {boolean} 見るなら真
 */
function isCheckedString(code, lit) {
  return isPlainString(code, lit) && !isModuleSpecifier(code, lit) && !isImportAttributeValue(code, lit);
}

/**
 * 決まった場所の外で使ってはいけない語を、コード（`scan.code`）から探す。
 * `row.patterns` の正規表現をそれぞれ `g` 付きの写しにして `scan.code` に当て（表の正規表現の状態は変えない）、
 * 当たるたびに、その位置の行に、決まりの名前 `row.rule`、中身 `row.message`＋当たった文字列の違反を1件出す。
 * コメント・文字列・テンプレートリテラル・正規表現リテラルの中身は `code` で空白になっているので、使っていることにしない。
 * 語の前後の区切り・プロパティ参照の扱い（前に `.` を許すか）は、行ごとに `row.patterns` の式を書く側（表）が決める。
 * このモジュールは区切りを足さず、式をそのまま `code` に当てる（`\b` は `$` を語の文字として扱わないので、式では `(?<![\w$])` などを使う）。語の一覧・ファイル名・範囲（`scope`・`allowedIn`）は持たず、呼ぶ側が絞る。
 * 対象にしないもの: コメント・文字列・テンプレートリテラル（`${}` の中を含む）・正規表現リテラルの中の語、
 * 複数のリテラルに分けて組み立てた語、`row.patterns` が拾わない書き方（別名にした参照 `const w = window` を経由した使い方、`window['local' + 'Storage']` など）。
 * @param {import('./checkScan.mjs').SourceFile} file 検査するファイル（`path`・`text`）
 * @param {import('./checkScan.mjs').JsScan} scan `file.text` を切り分けた結果
 * @param {{ rule: string, patterns: RegExp[], message: string }} row 検査の行（`FORBIDDEN_TOKENS` の1行。`scope`・`allowedIn` は呼ぶ側で見る）
 * @returns {import('./checkScan.mjs').Violation[]} 違反（当たった位置の順）
 */
export function checkForbiddenTokens(file, scan, row) {
  const found = [];
  for (const pattern of row.patterns) {
    const flags = pattern.flags.includes('g') ? pattern.flags : `${pattern.flags}g`;
    const re = new RegExp(pattern.source, flags);
    for (const m of scan.code.matchAll(re)) {
      found.push({
        at: m.index,
        violation: {
          path: file.path,
          line: lineOf(file.text, m.index),
          rule: row.rule,
          message: `${row.message}: ${shown(m[0])}`,
        },
      });
    }
  }
  found.sort((a, b) => a.at - b.at);
  return found.map((f) => f.violation);
}

/**
 * 名前の値の置き場のファイルから、名前の値（プロパティの値の文字列）を集める。
 * 集めるのは、直前（空白・コメントを除く）が `:` で、`:` から前へ `{`・`,`・`;`・`(`・`[`・`}` までの間に `?` が無い（三項演算子の `:` でない）、
 * 引用符の文字列またはテンプレートリテラルの中身（空でないもの）。テンプレートリテラルは `${` を含まないものだけで、
 * タグ付きテンプレートは集めない。中身のエスケープは解かず、元の文字のまま集める。
 * 対象にしないもの: 配列の要素（`['a', 'b']`）、`=` で代入した文字列、キー（`'a': …` の `'a'`）、組み立てた文字列（`'a' + 'b'`）、
 * コメントの中の `key: 'value'`、三項演算子の `a ? b : 'c'` の `'c'`、正規表現。
 * @param {import('./checkScan.mjs').JsScan} scan 名前の値の置き場のファイルを切り分けた結果
 * @returns {Set<string>} 名前の値
 */
export function collectNameValues(scan) {
  const values = new Set();
  const code = scan.code;
  for (const lit of scan.literals) {
    if (!isPlainString(code, lit)) continue;
    const colon = prevNonSpace(code, lit.start);
    if (colon < 0 || code[colon] !== ':') continue;
    let ternary = false;
    for (let j = colon - 1; j >= 0 && !KEY_STOPPERS.includes(code[j]); j -= 1) {
      if (code[j] === '?') {
        ternary = true;
        break;
      }
    }
    if (!ternary) values.add(lit.value);
  }
  return values;
}

/**
 * 名前の値を直書きした文字列リテラルを探す。文字列リテラル（引用符のもの、または `${` を含まないテンプレートリテラル）の
 * 中身の全体が `values` のどれかと一致したら、決まりの名前 `rule` の違反を1件出す（中身に一致した値を書く）。
 * 判定の範囲: 文字列リテラルの全体の一致だけ。一部が一致する（`'a-ui-b'`）、組み立てた文字列（`'u' + 'i'`）、`${}` を含むテンプレートは見ない。
 * import・export の指定（`from '…'`・`import '…'`・`import('…')` の文字列）と、import 属性の値（`with { type: 'json' }`）は除く。
 * タグ付きテンプレート・コメント・正規表現リテラルの中は見ない。中身のエスケープは解かず、元の文字のまま比べる。
 * 別の意味でたまたま同じ文字列を書いた場合・引用符で書いたプロパティのキー（`{ 'ui': 1 }`）も一致すれば違反になる。
 * どのファイルを見るか（範囲・名前の値の置き場自身を除くこと）は持たず、呼ぶ側が絞る。
 * @param {import('./checkScan.mjs').SourceFile} file 検査するファイル（`path`・`text`）
 * @param {import('./checkScan.mjs').JsScan} scan `file.text` を切り分けた結果
 * @param {Set<string>} values 名前の値（`collectNameValues` の結果）
 * @param {string} rule 決まりの名前
 * @returns {import('./checkScan.mjs').Violation[]} 違反（出てきた順）
 */
export function checkNameLiterals(file, scan, values, rule) {
  const violations = [];
  if (values.size === 0) return violations;
  const code = scan.code;
  for (const lit of scan.literals) {
    if (!values.has(lit.value) || !isCheckedString(code, lit)) continue;
    violations.push({
      path: file.path,
      line: lineOf(file.text, lit.start),
      rule,
      message: `名前の値 ${shown(JSON.stringify(lit.value))} を直書きしています`,
    });
  }
  return violations;
}

/**
 * 表の正規表現から、文字列の中身の全体の一致を見る写しを作る（`^(?:式)$`）。
 * `g`・`y`・`m` の旗は外す（`test` の結果が `lastIndex` に左右されないように、また `^`・`$` が行の区切りに合って一部の行だけが一致しないように）。
 * 囲みは捕捉しない括弧なので、式の中の後方参照の番号は変わらない。元の正規表現の状態は変えない。
 * @param {RegExp} pattern 表の正規表現
 * @returns {RegExp} 全体の一致を見る正規表現
 */
function wholeMatch(pattern) {
  return new RegExp(`^(?:${pattern.source})$`, pattern.flags.replace(/[gym]/g, ''));
}

/**
 * 決まった場所の外で書いてはいけない文字列を、文字列リテラルの中身から探す。
 * 見る文字列リテラルは `isCheckedString` が選ぶ（名前の値の直書きの検査と同じ）。
 * そのリテラルの中身の全体が `row.patterns` のどれかに合ったら、その位置の行に、決まりの名前 `row.rule`、
 * 中身 `row.message`＋当たった文字列の違反を出す。`^`・`$` は式に要らない（全体の一致は `wholeMatch` が見る）。
 * 1つのリテラルにつき1つの行（決まり）の違反は1件（`patterns` の複数が合っても1件）。
 * 対象にしないもの: `${` を含むテンプレートリテラル、タグ付きテンプレート、正規表現リテラル、コメントの中、
 * import・export の指定と import 属性の値、組み立てた文字列（`'a' + 'b'`）、一部だけが合う文字列。
 * 中身のエスケープは解かず、元の文字のまま当てる。`checkNameLiterals` とは別々に動き、同じリテラルが両方に当たれば違反は2件になる。
 * 文字列の一覧・ファイル名・範囲（`scope`・`allowedIn`）は持たず、呼ぶ側が絞る。
 * @param {import('./checkScan.mjs').SourceFile} file 検査するファイル（`path`・`text`）
 * @param {import('./checkScan.mjs').JsScan} scan `file.text` を切り分けた結果
 * @param {{ rule: string, patterns: RegExp[], message: string }} row 検査の行（`FORBIDDEN_LITERALS` の1行。`scope`・`allowedIn` は呼ぶ側で見る）
 * @returns {import('./checkScan.mjs').Violation[]} 違反（出てきた順）
 */
export function checkForbiddenLiterals(file, scan, row) {
  const violations = [];
  const whole = row.patterns.map(wholeMatch);
  for (const lit of scan.literals) {
    if (!isCheckedString(scan.code, lit) || !whole.some((re) => re.test(lit.value))) continue;
    violations.push({
      path: file.path,
      line: lineOf(file.text, lit.start),
      rule: row.rule,
      message: `${row.message}: ${shown(JSON.stringify(lit.value))}`,
    });
  }
  return violations;
}

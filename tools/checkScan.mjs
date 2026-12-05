/**
 * 責務: 検査のスクリプトの共通の下ごしらえ。JS のソースをコード・コメント・リテラルに切り分け、位置から行番号への変換とパスの照合（glob）を行う。
 * 検査の型（SourceFile・Violation・CommentToken・LiteralToken・JsScan）もここで定義する。
 */

/**
 * 検査する1ファイル。
 * @typedef {Object} SourceFile
 * @property {string} path `/` 区切りのリポジトリのルートからの相対パス
 * @property {string} text BOM を除き、改行を `\n` にそろえた中身
 */

/**
 * 1件の違反。
 * @typedef {Object} Violation
 * @property {string} path 違反のあるファイルのパス
 * @property {number} line 1始まりの行番号
 * @property {string} rule 決まりの名前
 * @property {string} message 違反の中身
 */

/**
 * コメント1つ。
 * @typedef {Object} CommentToken
 * @property {number} start 開始位置
 * @property {number} end 終了位置（含まない）
 * @property {number} line 開始位置の行（1始まり）
 * @property {string} text 区切りを含むコメント全体
 */

/**
 * リテラル1つ（文字列・テンプレートリテラル・正規表現リテラル）。
 * @typedef {Object} LiteralToken
 * @property {number} start 開きの区切りの位置
 * @property {number} end 終了位置（含まない。正規表現ではフラグを含む）
 * @property {number} line 開始位置の行（1始まり）
 * @property {'quote'|'template'|'regex'} kind 種類
 * @property {string} value 区切り（正規表現ではフラグも）を除いた中身。エスケープは解かない
 * @property {boolean} hasExpr テンプレートリテラルに `${` があるか
 */

/**
 * 切り分けた結果。
 * @typedef {Object} JsScan
 * @property {string} code 元と同じ長さで、コメントの全体とリテラルの中身を空白にした文字列（リテラルの区切りと改行は残す）
 * @property {CommentToken[]} comments コメントの一覧（出現順）
 * @property {LiteralToken[]} literals リテラルの一覧（出現順。テンプレートリテラルの `${}` の中の入れ子は記録しない）
 */

/** 直前がこの文字のとき、`/` を正規表現の始まりとみなす文字の並び。 */
const REGEX_PREV_CHARS = '(,=:[!&|?{};+-*%<>~^';

/** 直前がこの語のとき、`/` を正規表現の始まりとみなす語の集合。 */
const REGEX_PREV_WORDS = new Set([
  'return', 'typeof', 'instanceof', 'in', 'of', 'new', 'delete', 'void',
  'throw', 'case', 'do', 'else', 'yield', 'await',
]);

/**
 * 識別子・数値を作る文字か。
 * @param {string} ch 1文字（空文字も可）
 * @returns {boolean} 語の文字なら true
 */
function isWordChar(ch) {
  return /[\w$]/.test(ch) && ch !== '';
}

/**
 * 引用符の文字列の終わりの次の位置を返す。`\` のエスケープを飛ばし、閉じる前に改行があればそこで止める。
 * @param {string} text 全文
 * @param {number} i 開きの引用符の位置
 * @returns {number} 閉じの引用符の位置。見つからないときは止まった位置（閉じの無い文字列）
 */
function findQuoteClose(text, i) {
  const q = text[i];
  let j = i + 1;
  while (j < text.length) {
    const c = text[j];
    if (c === '\\') { j += 2; continue; }
    if (c === q) return j;
    if (c === '\n') return j;
    j++;
  }
  return text.length;
}

/**
 * テンプレートリテラルの `${` の次から、対応する `}` の位置を返す。
 * 中括弧の深さを数え、入れ子の引用符・テンプレート・コメントを飛ばす（式の中の正規表現リテラルは見分けない）。
 * @param {string} text 全文
 * @param {number} i `${` の次の位置
 * @returns {number} 対応する `}` の位置。見つからないときは text.length
 */
function findExprClose(text, i) {
  let depth = 1;
  let j = i;
  while (j < text.length) {
    const c = text[j];
    if (c === '{') depth++;
    else if (c === '}') {
      depth--;
      if (depth === 0) return j;
    } else if (c === '\'' || c === '"') {
      j = findQuoteClose(text, j);
    } else if (c === '`') {
      j = findTemplateClose(text, j).close;
    } else if (c === '/' && text[j + 1] === '/') {
      while (j < text.length && text[j] !== '\n') j++;
      continue;
    } else if (c === '/' && text[j + 1] === '*') {
      const e = text.indexOf('*/', j + 2);
      j = e < 0 ? text.length : e + 1;
    }
    j++;
  }
  return text.length;
}

/**
 * テンプレートリテラルの閉じのバッククォートの位置を返す。`${}` の中は飛ばす。
 * @param {string} text 全文
 * @param {number} i 開きのバッククォートの位置
 * @returns {{close: number, hasExpr: boolean}} 閉じの位置（見つからないときは text.length）と `${` の有無
 */
function findTemplateClose(text, i) {
  let hasExpr = false;
  let j = i + 1;
  while (j < text.length) {
    const c = text[j];
    if (c === '\\') { j += 2; continue; }
    if (c === '`') return { close: j, hasExpr };
    if (c === '$' && text[j + 1] === '{') {
      hasExpr = true;
      j = findExprClose(text, j + 2) + 1;
      continue;
    }
    j++;
  }
  return { close: text.length, hasExpr };
}

/**
 * 正規表現リテラルの閉じの `/` の位置を返す。`[…]` の中の `/` と `\` のエスケープを扱う。
 * @param {string} text 全文
 * @param {number} i 開きの `/` の位置
 * @returns {number} 閉じの `/` の位置。改行や末尾に先に着いたら -1（正規表現でなかったとみなす）
 */
function findRegexClose(text, i) {
  let inClass = false;
  let j = i + 1;
  while (j < text.length) {
    const c = text[j];
    if (c === '\n') return -1;
    if (c === '\\') { j += 2; continue; }
    if (c === '[') inClass = true;
    else if (c === ']') inClass = false;
    else if (c === '/' && !inClass) return j;
    j++;
  }
  return -1;
}

/**
 * JS のソースを、コード・コメント・リテラルに切り分ける。
 *
 * 正規表現リテラルの判定の決め方: `/` の直前のコードの空白でない文字が無い、または
 * `( , = : [ ! & | ? { } ; + - * % < > ~ ^` のどれか、または直前の語が
 * `return`・`typeof`・`instanceof`・`in`・`of`・`new`・`delete`・`void`・`throw`・`case`・`do`・`else`・`yield`・`await`
 * のときに、`/` を正規表現の始まりとする。それ以外は割り算とする。
 * 次の書き方は判定できず誤る: `)` の直後の正規表現（`if (x) /re/.test(s)`）、`++`・`--` の直後の `/`、
 * 前の行が識別子で終わり次の行の先頭が正規表現のとき（ASI。`x = y` の改行の次の `/re/g.test(z)` は割り算とみなされ、
 * 正規表現の中身が `code` に残る）、
 * テンプレートリテラルの `${}` の中の正規表現リテラル（`}` を数える途中で `/` の中の括弧に惑わされることがある）。
 * 今のソースにはこれらの書き方は無い。
 *
 * @param {string} text 検査する JS の全文
 * @returns {JsScan} 切り分けた結果。`code` は text と同じ長さ
 */
export function scanJs(text) {
  const out = text.split('');
  /** @type {CommentToken[]} */
  const comments = [];
  /** @type {LiteralToken[]} */
  const literals = [];
  let line = 1;
  let prevChar = '';
  let prevWord = '';
  let i = 0;

  /**
   * [from, to) を空白にする（改行は残す）。
   * @param {number} from 開始位置
   * @param {number} to 終了位置（含まない）
   * @returns {void}
   */
  const blank = (from, to) => {
    for (let k = from; k < to && k < out.length; k++) {
      if (out[k] !== '\n') out[k] = ' ';
    }
  };
  /**
   * [from, to) の中の改行を数えて line に足す。
   * @param {number} from 開始位置
   * @param {number} to 終了位置（含まない）
   * @returns {void}
   */
  const countLines = (from, to) => {
    for (let k = from; k < to && k < text.length; k++) {
      if (text[k] === '\n') line++;
    }
  };

  while (i < text.length) {
    const c = text[i];
    const next = text[i + 1];

    if (c === '\n') { line++; i++; continue; }
    if (c === ' ' || c === '\t' || c === '\r') { i++; continue; }

    if (c === '/' && next === '/') {
      let e = text.indexOf('\n', i);
      if (e < 0) e = text.length;
      comments.push({ start: i, end: e, line, text: text.slice(i, e) });
      blank(i, e);
      i = e;
      continue;
    }
    if (c === '/' && next === '*') {
      const found = text.indexOf('*/', i + 2);
      const e = found < 0 ? text.length : found + 2;
      comments.push({ start: i, end: e, line, text: text.slice(i, e) });
      blank(i, e);
      countLines(i, e);
      i = e;
      continue;
    }

    if (c === '\'' || c === '"') {
      const close = findQuoteClose(text, i);
      const end = text[close] === c ? close + 1 : close;
      literals.push({
        start: i, end, line, kind: 'quote',
        value: text.slice(i + 1, close), hasExpr: false,
      });
      blank(i + 1, close);
      countLines(i, end);
      prevChar = c;
      prevWord = '';
      i = end;
      continue;
    }

    if (c === '`') {
      const { close, hasExpr } = findTemplateClose(text, i);
      const end = close < text.length ? close + 1 : close;
      literals.push({
        start: i, end, line, kind: 'template',
        value: text.slice(i + 1, close), hasExpr,
      });
      blank(i + 1, close);
      countLines(i, end);
      prevChar = '`';
      prevWord = '';
      i = end;
      continue;
    }

    if (c === '/') {
      const regexAllowed = prevChar === '' || REGEX_PREV_CHARS.includes(prevChar)
        || (prevWord !== '' && REGEX_PREV_WORDS.has(prevWord));
      if (regexAllowed) {
        const close = findRegexClose(text, i);
        if (close >= 0) {
          let end = close + 1;
          while (end < text.length && isWordChar(text[end])) end++;
          literals.push({
            start: i, end, line, kind: 'regex',
            value: text.slice(i + 1, close), hasExpr: false,
          });
          blank(i + 1, close);
          blank(close + 1, end);
          prevChar = '/';
          prevWord = '';
          i = end;
          continue;
        }
      }
      prevChar = '/';
      prevWord = '';
      i++;
      continue;
    }

    if (isWordChar(c)) {
      let e = i + 1;
      while (e < text.length && isWordChar(text[e])) e++;
      prevWord = text.slice(i, e);
      prevChar = text[e - 1];
      i = e;
      continue;
    }

    prevChar = c;
    prevWord = '';
    i++;
  }

  return { code: out.join(''), comments, literals };
}

/**
 * 文字位置から行番号を求める。
 * @param {string} text 全文
 * @param {number} index 0始まりの文字位置
 * @returns {number} 1始まりの行番号
 */
export function lineOf(text, index) {
  let line = 1;
  const limit = Math.min(index, text.length);
  for (let k = 0; k < limit; k++) {
    if (text[k] === '\n') line++;
  }
  return line;
}

/**
 * パスが glob に全体で一致するか調べる。`**` は `/` を含む任意の並び、`*` は `/` を含まない任意の並び、ほかは文字そのもの。
 * @param {string} path `/` 区切りのパス
 * @param {string} glob パターン（例 `js/**`、`oz/src/Ui*.js`）
 * @returns {boolean} 全体が一致したら true
 */
export function matchGlob(path, glob) {
  let source = '';
  for (let k = 0; k < glob.length; k++) {
    const c = glob[k];
    if (c === '*') {
      if (glob[k + 1] === '*') { source += '.*'; k++; } else { source += '[^/]*'; }
    } else {
      source += c.replace(/[.+?^${}()|[\]\\]/g, '\\$&');
    }
  }
  return new RegExp(`^${source}$`).test(path);
}

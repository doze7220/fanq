/**
 * 責務: ファイルの書き方と置き場の検査（先頭の責務定義・ドキュメントコメント・サンプルの目印・入口の再export・自動テストの置き場）を行う。
 * ファイル名・フォルダ名・印・目印の文字などのプロジェクトの知識は持たず、範囲と値は呼ぶ側から引数で受け取る。
 */
import { lineOf, matchGlob } from './checkScan.mjs';

/** 決まりの名前: 先頭の責務定義。 */
const RULE_HEAD = '責務定義';

/** 決まりの名前: クラス・関数・メソッド・データ構造のドキュメントコメント。 */
const RULE_DOC = 'ドキュメントコメント';

/** 決まりの名前: サンプルコードの目印。 */
const RULE_SAMPLE = 'サンプルの目印';

/** 決まりの名前: 入口の再exportだけのファイル。 */
const RULE_REEXPORT = '入口の再export';

/** 決まりの名前: 自動テストの名前と置き場。 */
const RULE_TEST = 'テストの置き場';

/** 0字下げの関数・クラスの宣言（コードの行に当てる）。 */
const RE_TOP_DECL = /^(export\s+(default\s+)?)?(async\s+)?(function(?![\w$])\s*\*?\s*[\w$]+|class\s+[\w$]+)/;

/** ちょうど2字下げで1行に収まったメソッドの書き出し（最後の組が名前。4字下げ以上の行には当たらない）。 */
const RE_METHOD = /^ {2}(?! )(static\s+)?(async\s+)?(get\s+|set\s+)?(\*\s*)?#?([\w$]+)\s*\([^()]*\)\s*\{/;

/** メソッドの名前として扱わない制御構文などの語。 */
const NOT_METHOD_NAMES = new Set(['if', 'for', 'while', 'switch', 'catch', 'with', 'function', 'return']);

/** 0字下げの const・let のうち、データ構造と関数の式（初期値が `{`・`[`・`Object.freeze(`・`function`・アロー関数）で始まるもの。 */
const RE_TOP_CONST = /^(export\s+)?(const|let)\s+[\w$]+\s*=\s*(\{|\[|Object\.freeze\(|function(?![\w$])|async\s+function(?![\w$])|async\s*\([^()]*\)\s*=>|async\s+[\w$]+\s*=>|\([^()]*\)\s*=>|[\w$]+\s*=>)/;

/**
 * 違反を1件作る。
 * @param {string} path 違反のあるファイルのパス
 * @param {number} line 1始まりの行番号
 * @param {string} rule 決まりの名前
 * @param {string} message 違反の中身
 * @returns {import('./checkScan.mjs').Violation} 違反
 */
function violation(path, line, rule, message) {
  return { path, line, rule, message };
}

/**
 * ファイル先頭の責務定義を検査する（決まりの名前 `責務定義`）。
 * JS（`.html` 以外）は、1行目が `/**` だけ、または1行で閉じる `/** … */` で、閉じる `*` `/` までの中身の行
 * （`/**` の行と `*` `/` だけの行を除く）が `head.maxLines` 行以内、かつ `head.marker` を含むこと。
 * HTML（パスが `.html` で終わる）は、1行目が `<!--` で始まり、`-->` が `head.maxLines` 行目までにあり、コメントの中に `head.marker` を含むこと。
 * 対象にしない書き方: 1行目より後ろに書いた責務定義、`//` の行コメントによる責務定義（どちらも違反になる）。
 * @param {import('./checkScan.mjs').SourceFile} file 検査するファイル
 * @param {{ marker: string, maxLines: number }} head 責務定義の印と行数の上限
 * @returns {import('./checkScan.mjs').Violation[]} 違反の一覧
 */
export function checkHead(file, head) {
  const { path, text } = file;
  const lines = text.split('\n');
  const first = lines[0].trimEnd();
  if (path.endsWith('.html')) {
    if (!first.startsWith('<!--')) {
      return [violation(path, 1, RULE_HEAD, '1行目が `<!--` で始まる責務定義のコメントではありません')];
    }
    const close = text.indexOf('-->');
    if (close < 0 || lineOf(text, close) > head.maxLines) {
      return [violation(path, 1, RULE_HEAD, `責務定義のコメントが ${head.maxLines} 行目までに閉じていません`)];
    }
    if (!text.slice(0, close).includes(head.marker)) {
      return [violation(path, 1, RULE_HEAD, `責務定義に「${head.marker}」がありません`)];
    }
    return [];
  }
  let content;
  if (/^\/\*\*.+\*\/$/.test(first)) {
    content = [first];
  } else if (first === '/**') {
    let close = -1;
    for (let j = 1; j < lines.length; j++) {
      if (lines[j].includes('*/')) { close = j; break; }
    }
    if (close < 0) {
      return [violation(path, 1, RULE_HEAD, '責務定義のコメントが閉じていません')];
    }
    content = lines.slice(1, close);
    if (lines[close].trim() !== '*/') content.push(lines[close]);
  } else {
    return [violation(path, 1, RULE_HEAD, '1行目が `/**` で始まる責務定義の JSDoc ではありません')];
  }
  if (content.length > head.maxLines) {
    return [violation(path, 1, RULE_HEAD, `責務定義が ${content.length} 行あります（上限 ${head.maxLines} 行）`)];
  }
  if (!content.join('\n').includes(head.marker)) {
    return [violation(path, 1, RULE_HEAD, `責務定義に「${head.marker}」がありません`)];
  }
  return [];
}

/**
 * 宣言の直前に、`/**` で始まるブロックコメントがあるかを返す（間は空白・改行だけ）。
 * @param {string} text 元の全文
 * @param {import('./checkScan.mjs').CommentToken[]} comments コメントの一覧
 * @param {number} pos 宣言の書き出しの位置
 * @returns {boolean} JSDoc が直前にあれば true
 */
function hasDocBefore(text, comments, pos) {
  let p = pos;
  while (p > 0 && /\s/.test(text[p - 1])) p--;
  return comments.some((c) => c.end === p && c.text.startsWith('/**'));
}

/**
 * クラス・関数・メソッド・データ構造の直前にドキュメントコメントがあるかを検査する（決まりの名前 `ドキュメントコメント`）。
 * 対象（コードの行で見る。コメント・文字列の中は対象にしない）: 0字下げの関数・クラスの宣言、ちょうど2字下げで1行に収まったメソッドの書き出し
 * （クラスの本体と0字下げのオブジェクトリテラルのメソッド・constructor・getter・setter。名前が if・for などの制御構文のものは除く）、
 * `consts` が真のとき 0字下げの const・let のうち初期値が `{`・`[`・`Object.freeze(`・`function`・アロー関数で始まるもの。
 * 合格の条件は、直前のコメントが `/**` で始まるブロックコメントであること（`/* … *` `/` や `//` は JSDoc とみなさない）。
 * 対象にしないもの: 入れ子の関数、4字下げ以上のメソッド（関数の中や入れ子のオブジェクトリテラル）、引数が複数行のメソッド、引数の括弧の中に括弧を含むメソッド・アロー関数（既定値に括弧を含む書き方）、
 * private フィールド・クラスのフィールド、オブジェクトのプロパティ、文字列の定数、`consts` が偽のときの const・let。
 * @param {import('./checkScan.mjs').SourceFile} file 検査するファイル
 * @param {import('./checkScan.mjs').JsScan} scan `scanJs` の結果
 * @param {{ consts: boolean }} options `consts`: 0字下げの const・let も対象にするか（呼ぶ側が範囲を決める）
 * @returns {import('./checkScan.mjs').Violation[]} 違反の一覧
 */
export function checkDocComments(file, scan, { consts }) {
  const out = [];
  const codeLines = scan.code.split('\n');
  let offset = 0;
  for (let i = 0; i < codeLines.length; i++) {
    const line = codeLines[i];
    const lineStart = offset;
    offset += line.length + 1;
    let label = null;
    const top = RE_TOP_DECL.exec(line);
    if (top) {
      label = top[4].replace(/\s+/g, ' ');
    } else {
      const method = RE_METHOD.exec(line);
      if (method && !NOT_METHOD_NAMES.has(method[5])) {
        label = `メソッド ${method[5]}`;
      } else if (consts) {
        const decl = RE_TOP_CONST.exec(line);
        if (decl) label = line.slice(0, line.indexOf('=')).trim();
      }
    }
    if (label === null) continue;
    const pos = lineStart + (line.length - line.trimStart().length);
    if (!hasDocBefore(file.text, scan.comments, pos)) {
      out.push(violation(file.path, i + 1, RULE_DOC, `${label} の直前に \`/**\` のドキュメントコメントがありません`));
    }
  }
  return out;
}

/**
 * サンプルコードの目印の並びを検査する（決まりの名前 `サンプルの目印`）。
 * 中身の全体が `markers` の `whole`・`begin`・`end` と一致するコメントだけを目印として数える。
 * ファイル全体の目印（whole）は責務定義の閉じる行の次の行にあること。範囲の目印は begin と end が交互に現れ（入れ子にしない）、最後に閉じていること。
 * 対象にしないもの: 目印に似ているが文字が違うコメント（目印として数えず、違反にもしない）、目印の部分を消しても起動できるか。
 * 目印が1つも無いファイルは違反にしない（目印が必要かどうかは判定しない）。
 * @param {import('./checkScan.mjs').SourceFile} file 検査するファイル（範囲は呼ぶ側が選ぶ）
 * @param {import('./checkScan.mjs').JsScan} scan `scanJs` の結果
 * @param {{ whole: string, begin: string, end: string }} markers 目印の文字
 * @returns {import('./checkScan.mjs').Violation[]} 違反の一覧
 */
export function checkSampleMarkers(file, scan, markers) {
  const out = [];
  const head = scan.comments[0];
  const headEndLine = head && head.start === 0 && head.text.startsWith('/**')
    ? lineOf(file.text, head.end - 1)
    : null;
  let openLine = null;
  for (const c of scan.comments) {
    if (c.text === markers.whole) {
      if (headEndLine === null || c.line !== headEndLine + 1) {
        out.push(violation(file.path, c.line, RULE_SAMPLE, 'ファイル全体の目印が責務定義の閉じる行の次の行にありません'));
      }
    } else if (c.text === markers.begin) {
      if (openLine !== null) {
        out.push(violation(file.path, c.line, RULE_SAMPLE, `begin の目印が入れ子になっています（${openLine} 行目の begin が閉じていません）`));
      }
      openLine = c.line;
    } else if (c.text === markers.end) {
      if (openLine === null) {
        out.push(violation(file.path, c.line, RULE_SAMPLE, 'begin に対応しない end の目印があります'));
      }
      openLine = null;
    }
  }
  if (openLine !== null) {
    out.push(violation(file.path, openLine, RULE_SAMPLE, 'begin の目印が end で閉じていません'));
  }
  return out;
}

/**
 * 入口のファイルに再export以外の処理が無いかを検査する（決まりの名前 `入口の再export`）。
 * コードから `export { … } from '…'`・`export * from '…'`・`export * as 名前 from '…'`（後ろの `;` を含む）をすべて除き、空白しか残らなければ合格。
 * 対象にしないもの: コメント（コードから除かれているので自由に書ける）、`from` の無い `export { … }`（再exportでないので違反になる）。
 * @param {import('./checkScan.mjs').SourceFile} file 検査するファイル（範囲は呼ぶ側が選ぶ）
 * @param {import('./checkScan.mjs').JsScan} scan `scanJs` の結果
 * @returns {import('./checkScan.mjs').Violation[]} 違反の一覧（最初に残った行に1件）
 */
export function checkReexportOnly(file, scan) {
  const blank = (m) => m.replace(/[^\n]/g, ' ');
  const rest = scan.code
    .replace(/export\s*\{[^}]*\}\s*from\s*(['"`])\s*\1\s*;?/g, blank)
    .replace(/export\s*\*\s*(as\s+[\w$]+\s*)?from\s*(['"`])\s*\2\s*;?/g, blank);
  const m = /\S/.exec(rest);
  if (!m) return [];
  const line = lineOf(file.text, m.index);
  const shown = file.text.split('\n')[line - 1].trim();
  return [violation(file.path, line, RULE_REEXPORT, `再export以外の処理があります: ${shown}`)];
}

/**
 * 自動テストの名前と置き場を検査する（決まりの名前 `テストの置き場`）。
 * `placement.testGlob` に合うパスは `placement.testName` に合うこと。合わないパスのうち `placement.runnerName`（`node --test` の既定のパターン）に合うものは、
 * テストの外に置かれた実行されるファイルなので違反とする。
 * 対象にしないもの: ファイルの中身、`.js`・`.mjs` 以外のファイル（呼ぶ側が渡すパスを選ぶ）。
 * @param {string[]} paths 検査するパス（`/` 区切りのルートからの相対パス）
 * @param {{ testGlob: string, testName: RegExp, runnerName: RegExp }} placement テストの置き場の決まり
 * @returns {import('./checkScan.mjs').Violation[]} 違反の一覧（行は 1）
 */
export function checkTestPlacement(paths, placement) {
  const out = [];
  for (const path of paths) {
    if (matchGlob(path, placement.testGlob)) {
      if (!placement.testName.test(path)) {
        out.push(violation(path, 1, RULE_TEST, 'テストの名前の規則（testName）に合いません'));
      }
    } else if (placement.runnerName.test(path)) {
      out.push(violation(path, 1, RULE_TEST, 'テストのフォルダの外に、`node --test` が実行する名前のファイルを置けません'));
    }
  }
  return out;
}

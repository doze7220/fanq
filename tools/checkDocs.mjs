/**
 * 責務: 開発資料（PROJECT_ARCHITECTURE.md とその分冊）の大きさの検査。本文の字数と、項目（箇条1つ・表の1行）の字数を上限と比べる。
 * 上限・本文の始まりの見出しの形は持たず、呼ぶ側から引数で受け取る。
 */

/** 本文の字数の違反の決まりの名前。 */
const RULE_SIZE = '開発資料の大きさ';

/** 項目の字数の違反の決まりの名前。 */
const RULE_ITEM = '開発資料の項目の長さ';

/** 違反の中身に入れる、項目の先頭の字数。 */
const SHOWN_HEAD = 20;

/** 項目（箇条）の始まりの行。`*`・`+`・`-` か `1.` の形の後ろに空白が続くもの。 */
const RE_BULLET = /^\s*([*+-]|\d+\.)\s+/;

/** 横線の行（`---`・`***`・`___` と、記号の間に空白を入れた形）。項目の続きにしない。 */
const RE_RULE = /^([-*_])(\s*\1){2,}$/;

/** 項目（表の1行）の行。`|` で始まるもの。 */
const RE_TABLE_ROW = /^\s*\|/;

/**
 * 文字列のコードポイント数を返す（`Array.from` で数える。サロゲートペアは1字。
 * 結合文字・異体字セレクタ・ZWJ はそれぞれ1字として数える）。
 * @param {string} s 数える文字列
 * @returns {number} コードポイント数
 */
function countChars(s) {
  return Array.from(s).length;
}

/**
 * 開発資料の大きさと項目の長さを検査する。
 *
 * 本文: `limits.bodyStart` に合う最初の見出しの行（``` で囲んだ部分の外にあるもの）から最後まで。
 * 見つからなければ全体。冒頭の記載方針・注記は本文の前にあるので数えない。
 *
 * 字数: 本文から改行（`\n`・`\r`）を除いた文字列のコードポイント数。改行を数えないので CRLF と LF で変わらない。
 * 先頭の BOM（U+FEFF）は数えない。`limits.maxChars` を超えたら、本文の始まりの見出しの行に1件出す
 * （本文の始まりが見つからないときは1行目）。
 *
 * 項目: 本文の中の、``` で囲んだ部分の外で、`/^\s*([*+-]|\d+\.)\s+/` に合う行（箇条）と `/^\s*\|/` に合う行（表の1行）が
 * 1つの項目の始まり。箇条は、続く行のうち空でなく・新しい項目でなく・見出し（`#` で始まる）でなく・``` でなく・
 * `>` の引用でなく・横線（`---`・`***`・`___`）でない行を同じ項目に含める（空行で終わる）。表の行は1行ずつ。各行の前後の空白を除いてつないだ
 * 文字列のコードポイント数が `limits.maxItemChars` を超えたら、項目の始まりの行に1件出す。
 *
 * 対象にしないもの（違反にしない側に倒す）: 本文の前（冒頭の記載方針・注記）の項目。``` で囲んだ部分の中の行
 * （項目の始まりにも続きにも数えない。本文の字数には含める）。`~~~` の囲み・4個以上のバッククォートの囲み・
 * インデントによるコードブロックの区別（行頭の形だけで見る）。空行をはさんだ箇条の続き（別の項目にもならず、
 * 数えない）。表の行の次の行の文章（表の続きとして数えない）。`>` の引用の行（項目の続きにせず、そこで項目を終える）。
 *
 * @param {import('./checkScan.mjs').SourceFile} file 検査する資料（`text` の改行はそろっていなくてもよい）
 * @param {{ maxChars: number, maxItemChars: number, bodyStart: RegExp }} limits 本文の上限字数・項目の上限字数・本文の始まりの見出しの形
 * @returns {import('./checkScan.mjs').Violation[]} 違反（本文の字数・項目ごとに1件。行の順）
 */
export function checkArchitectureDoc(file, limits) {
  const text = file.text.replace(/^\uFEFF/, '');
  const lines = text.split(/\r\n|\r|\n/);
  // 状態を持つ正規表現（g・y）を渡されても結果が変わらないよう、フラグを外した写しで当てる。
  const bodyStart = new RegExp(limits.bodyStart.source, limits.bodyStart.flags.replace(/[gy]/g, ''));

  // 囲み（```）の外か中かを、各行について求める。囲みの行そのものは「中」とする。
  const inFence = [];
  let open = false;
  for (const line of lines) {
    const isFence = line.trim().startsWith('```');
    inFence.push(open || isFence);
    if (isFence) open = !open;
  }

  let start = lines.findIndex((line, i) => !inFence[i] && bodyStart.test(line));
  const bodyFound = start >= 0;
  if (!bodyFound) start = 0;

  /** @type {import('./checkScan.mjs').Violation[]} */
  const out = [];

  const body = lines.slice(start).join('');
  const chars = countChars(body);
  if (chars > limits.maxChars) {
    out.push({
      path: file.path,
      line: start + 1,
      rule: RULE_SIZE,
      message: `本文が ${chars} 字（改行を除く）で、上限 ${limits.maxChars} 字を超えています`,
    });
  }

  // 項目。本文の始まりが見つからないときは全体を本文とみなす。
  let item = null;
  /** 項目を閉じて、長ければ違反に足す。 */
  const flush = () => {
    if (!item) return;
    const joined = item.parts.join('');
    const n = countChars(joined);
    if (n > limits.maxItemChars) {
      out.push({
        path: file.path,
        line: item.line,
        rule: RULE_ITEM,
        message: `項目が ${n} 字で、上限 ${limits.maxItemChars} 字を超えています: ${Array.from(joined).slice(0, SHOWN_HEAD).join('')}…`,
      });
    }
    item = null;
  };

  for (let i = start; i < lines.length; i += 1) {
    const line = lines[i];
    const trimmed = line.trim();
    if (inFence[i]) {
      flush();
      continue;
    }
    if (RE_TABLE_ROW.test(line)) {
      flush();
      item = { line: i + 1, parts: [trimmed] };
      flush();
      continue;
    }
    if (RE_BULLET.test(line)) {
      flush();
      item = { line: i + 1, parts: [trimmed] };
      continue;
    }
    if (trimmed === '' || trimmed.startsWith('#') || trimmed.startsWith('>') || RE_RULE.test(trimmed)) {
      flush();
      continue;
    }
    if (item) item.parts.push(trimmed);
  }
  flush();

  return out;
}

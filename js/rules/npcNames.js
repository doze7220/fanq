/**
 * 責務: NPC の名前（カタカナ）の文字の表と、乱数からの重ならない名前の作成。
 * 乱数は渡された rng だけから引く（同じ種なら同じ名前）。
 */
import { NPC_NAME } from '../tuning.js';

/**
 * 頭に置ける文字の表（清音・濁音・半濁音のカタカナ1文字ずつ。拗音・小さい文字は使わず、1文字＝1音）。
 * `ン`・`ー` は含まない（頭に置かない）。
 * 名前の文字は rules の中の表なので js/names.js（アセット名・レイヤー名）には置かない。
 * js/rules/ は js/names.js を import できない。
 * @type {readonly string[]}
 */
export const NAME_HEAD_CHARS = Object.freeze([
  'ア', 'イ', 'ウ', 'エ', 'オ',
  'カ', 'キ', 'ク', 'ケ', 'コ',
  'ガ', 'ギ', 'グ', 'ゲ', 'ゴ',
  'サ', 'シ', 'ス', 'セ', 'ソ',
  'ザ', 'ジ', 'ズ', 'ゼ', 'ゾ',
  'タ', 'チ', 'ツ', 'テ', 'ト',
  'ダ', 'デ', 'ド',
  'ナ', 'ニ', 'ヌ', 'ネ', 'ノ',
  'ハ', 'ヒ', 'フ', 'ヘ', 'ホ',
  'バ', 'ビ', 'ブ', 'ベ', 'ボ',
  'パ', 'ピ', 'プ', 'ペ', 'ポ',
  'マ', 'ミ', 'ム', 'メ', 'モ',
  'ヤ', 'ユ', 'ヨ',
  'ラ', 'リ', 'ル', 'レ', 'ロ',
  'ワ',
]);

/**
 * 2文字目以降に置ける文字の表（頭の文字の表＋`ン`・`ー`）。
 * 前の文字が `ン`・`ー` のときはこの表を使わず頭の文字の表から引く（`ンン`・`ーー`・`ンー` を作らない）。
 * @type {readonly string[]}
 */
export const NAME_TAIL_CHARS = Object.freeze([...NAME_HEAD_CHARS, 'ン', 'ー']);

/**
 * 1つの名前を引く。長さを minChars〜maxChars から1回引き、その長さだけ文字を引く。
 * 前の文字が `ン`・`ー` なら頭の文字の表から、そうでなければ2文字目以降の表から引く（引き直しはしない）。
 * @param {{ int: function(number): number }} rng 乱数（js/rules/rng.js の createRng の戻り値）
 * @returns {string} 名前
 */
function rollOneName(rng) {
  const length = NPC_NAME.minChars + rng.int(NPC_NAME.maxChars - NPC_NAME.minChars + 1);
  let name = '';
  for (let i = 0; i < length; i++) {
    const prev = name[i - 1];
    const table = i === 0 || prev === 'ン' || prev === 'ー' ? NAME_HEAD_CHARS : NAME_TAIL_CHARS;
    name += table[rng.int(table.length)];
  }
  return name;
}

/**
 * 重ならない NPC の名前を count 個作る。それまでの名前と重なったら引き直し、
 * 引き直しの合計が NPC_NAME.maxTries を超えたら Error を投げる（起きないことの守り）。
 * 乱数は rng だけから引くので、同じ種なら同じ名前になる。
 * @param {{ int: function(number): number }} rng 乱数（js/rules/rng.js の createRng の戻り値）
 * @param {number} count 作る個数
 * @returns {string[]} 名前の配列（長さ count、互いに異なる）
 * @throws {Error} 引き直しの合計が上限を超えたとき
 */
export function rollNpcNames(rng, count) {
  const names = [];
  const used = new Set();
  let retries = 0;
  while (names.length < count) {
    const name = rollOneName(rng);
    if (used.has(name)) {
      retries++;
      if (retries > NPC_NAME.maxTries) {
        throw new Error('rollNpcNames: 重ならない名前を作れませんでした');
      }
      continue;
    }
    used.add(name);
    names.push(name);
  }
  return names;
}

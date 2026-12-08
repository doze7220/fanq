/**
 * 責務: 街の顔ぶれ：プレイヤーと NPC の名前の表と人の番号、NPC の ID の並び、NPC の ID ごとの値（名前・見た目の番号・頭のよさ・ステータス・縄張りの割り当て）の引き方、頭文字からの NPC の選び方。
 * NPC の ID から値を決めるのは npcProfile だけ（街の createTown と開発用の戦闘が呼ぶ。表の引き方をほかで書き分けない）。乱数は引かない。
 */
/*
 * 【NPC を1人足すときの書き足す所】
 *  - このファイルの NPC_NAMES の末尾に名前（頭文字が重ならない英字の大文字）。
 *  - js/tuning.js の NPC_SMARTS の末尾に頭のよさ（ID 順に下がる関係を守る）。
 *  - js/tuning.js の NPC_TERRITORIES の末尾に縄張りの割り当て（守る関係は NPC_TERRITORIES のコメント）。
 *  - js/tuning.js の NPC.count（表の長さ以下）。
 *  - 色の組（js/view/personLooks.js の PERSON_LOOKS）は足りなければ足す（見た目の番号は ID と同じ）。
 */
import { NPC, NPC_SMARTS, NPC_TERRITORIES } from '../tuning.js';
import { npcStats } from './fighterStats.js';

/**
 * NPC ごとの値。
 * @typedef {Object} NpcProfile
 * @property {string} name 名前
 * @property {number} look 見た目の番号（ID と同じ）
 * @property {number} smarts 頭のよさ（0〜1）
 * @property {import('./fighterStats.js').FighterStats} stats 戦うステータス
 * @property {{ index: number, keeper: boolean }} territory 縄張りの割り当て（index は TERRITORY.rects の添字、keeper が真なら縄張り持ち）
 */

/** プレイヤーの人の番号（街の people[0]・ランキングの番号）。NPC の ID は 1 から（npcIds）。 */
export const PLAYER_ID = 0;

/** プレイヤーの名前。 */
export const PLAYER_NAME = 'YOU';

/**
 * NPC の名前の表（添字 0 が ID 1）。
 * 守る関係：頭文字は互いに重ならない英字の大文字（npcIdFromInitial が頭文字で選ぶ）、
 * 長さは js/tuning.js の NPC_SMARTS と同じで NPC.count 以上。
 * 名前はアセット名ではなくルールの中の表なので js/names.js には置かない。
 * @type {readonly string[]}
 */
export const NPC_NAMES = Object.freeze(['ACE', 'BRUNO', 'COLT', 'DUKE', 'EDDIE', 'FINN', 'GUS', 'HANK', 'IVAN', 'JOE']);

/**
 * 表（NPC_NAMES・NPC_SMARTS・NPC_TERRITORIES）で引ける NPC の数。
 * @returns {number} 表の長さ
 */
function tableLength() {
  return Math.min(NPC_NAMES.length, NPC_SMARTS.length, NPC_TERRITORIES.length);
}

/**
 * NPC の ID の並び（1, 2, …, npcCount）を返す。
 * @param {number} [npcCount] NPC の人数（0 以上の整数で表の長さ以下）
 * @returns {number[]} ID の配列
 * @throws {Error} npcCount が 0 以上の整数でない、または表の長さを超えるとき
 */
export function npcIds(npcCount = NPC.count) {
  if (!Number.isInteger(npcCount) || npcCount < 0 || npcCount > tableLength()) {
    throw new Error(`npcCount が範囲外: ${npcCount}`);
  }
  return Array.from({ length: npcCount }, (_, i) => i + 1);
}

/**
 * NPC の ID から値（名前・見た目の番号・頭のよさ・ステータス・縄張りの割り当て）を引く。呼ぶたびに新しいオブジェクト。
 * NPC の ID から値を決めるのはここだけ。
 * @param {number} id NPC の ID（1 以上表の長さ以下の整数）
 * @returns {NpcProfile} NPC ごとの値
 * @throws {Error} id が範囲外のとき
 */
export function npcProfile(id) {
  if (!Number.isInteger(id) || id < 1 || id > tableLength()) {
    throw new Error(`NPC の ID が範囲外: ${id}`);
  }
  const { index, keeper } = NPC_TERRITORIES[id - 1];
  return { name: NPC_NAMES[id - 1], look: id, smarts: NPC_SMARTS[id - 1], stats: npcStats(), territory: { index, keeper } };
}

/**
 * 頭文字から NPC の ID を選ぶ。URL の文字列の取り出しはしない（受け取った値を解釈するだけ）。
 * @param {string|null} initial 頭文字（1文字の文字列。大文字小文字を区別しない）
 * @param {number} [npcCount] NPC の人数（ID 1〜npcCount から選ぶ）
 * @returns {number} 合う NPC の ID。合わないとき（null・空文字・2文字以上・合う NPC が無い）は npcCount（表の最後の NPC）
 */
export function npcIdFromInitial(initial, npcCount = NPC.count) {
  if (typeof initial === 'string' && initial.length === 1) {
    const upper = initial.toUpperCase();
    for (const id of npcIds(npcCount)) {
      if (NPC_NAMES[id - 1][0] === upper) return id;
    }
  }
  return npcCount;
}

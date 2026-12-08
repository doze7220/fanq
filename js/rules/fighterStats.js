/**
 * 責務: 戦う人のステータス（最大HP・攻撃力）の形と、プレイヤー・NPC の決まった値からの作成。
 * NPC の乱数からの作成（rollNpcStats）は移行中の旧い口で、残してある。
 */
import { PLAYER_FIGHTER, NPC_FIGHTER } from '../tuning.js';

/**
 * 戦う人のステータス。
 * @typedef {Object} FighterStats
 * @property {number} maxHp 最大HP（整数）
 * @property {number} power HPダメージに掛ける倍率
 */

/**
 * プレイヤーのステータスを作る。PLAYER_FIGHTER の写しなので、書き換えても元は変わらない。
 * @returns {FighterStats} プレイヤーのステータス
 */
export function playerStats() {
  return { maxHp: PLAYER_FIGHTER.maxHp, power: PLAYER_FIGHTER.power };
}

/**
 * NPC のステータスを作る。全員プレイヤーと同じ値の写し（PLAYER_FIGHTER）。乱数を引かない。
 * NPC ごとに使うときは js/rules/roster.js の npcProfile を通す。
 * @returns {FighterStats} NPC のステータス
 */
export function npcStats() {
  return { maxHp: PLAYER_FIGHTER.maxHp, power: PLAYER_FIGHTER.power };
}

/**
 * 幅（両端を含む）から整数を1つ引く。
 * @param {{next: function(): number, int: function(number): number, range: function(number, number): number}} rng 乱数
 * @param {{min: number, max: number}} span 幅
 * @returns {number} min 以上 max 以下の整数
 */
function rollInt(rng, span) {
  return span.min + rng.int(span.max - span.min + 1);
}

/**
 * NPC のステータスを NPC_FIGHTER の幅から作る。乱数は渡された rng だけから引く（引く順は maxHp・power）。
 * @param {{next: function(): number, int: function(number): number, range: function(number, number): number}} rng js/rules/rng.js の createRng の戻り値
 * @returns {FighterStats} NPC のステータス
 */
export function rollNpcStats(rng) {
  const maxHp = rollInt(rng, NPC_FIGHTER.maxHp);
  const power = rng.range(NPC_FIGHTER.power.min, NPC_FIGHTER.power.max);
  return { maxHp, power };
}

/**
 * 責務: 戦う人のステータス（最大HP・攻撃力）の形と、プレイヤー・NPC の決まった値からの作成。
 */
import { PLAYER_FIGHTER } from '../tuning.js';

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

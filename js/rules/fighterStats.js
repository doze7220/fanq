/** 責務: 戦う人のステータス（最大HP・攻撃力・最大スタミナ）の形と、プレイヤーの決まった値・NPC の乱数からの作成。 */
import { PLAYER_FIGHTER, NPC_FIGHTER } from '../tuning.js';

/**
 * 戦う人のステータス。
 * @typedef {Object} FighterStats
 * @property {number} maxHp 最大HP（整数）
 * @property {number} power HPダメージに掛ける倍率
 * @property {number} maxStamina 最大スタミナ（整数）
 */

/**
 * プレイヤーのステータスを作る。PLAYER_FIGHTER の写しなので、書き換えても元は変わらない。
 * @returns {FighterStats} プレイヤーのステータス
 */
export function playerStats() {
  return { maxHp: PLAYER_FIGHTER.maxHp, power: PLAYER_FIGHTER.power, maxStamina: PLAYER_FIGHTER.maxStamina };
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
 * NPC のステータスを NPC_FIGHTER の幅から作る。乱数は渡された rng だけから引く（引く順は maxHp・power・maxStamina）。
 * @param {{next: function(): number, int: function(number): number, range: function(number, number): number}} rng js/rules/rng.js の createRng の戻り値
 * @returns {FighterStats} NPC のステータス
 */
export function rollNpcStats(rng) {
  const maxHp = rollInt(rng, NPC_FIGHTER.maxHp);
  const power = rng.range(NPC_FIGHTER.power.min, NPC_FIGHTER.power.max);
  const maxStamina = rollInt(rng, NPC_FIGHTER.maxStamina);
  return { maxHp, power, maxStamina };
}

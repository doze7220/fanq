/**
 * 責務: 当たる瞬間の解決（ヒット・ガード・怯み・ダウン）とダメージの計算。
 * ここだけで行い、シーン・描画・NPC の戦い方・画面の外の決着で数え直さない。
 */
import { ATTACKS, BATTLE } from '../tuning.js';
import { FIGHTER_ACTIONS, drainStamina, setAction } from './fighter.js';

/**
 * 当たる瞬間の解決の結果。
 * @typedef {Object} HitResult
 * @property {'hit'|'guard'} kind ヒットかガードか
 * @property {number} hpDamage 相手のHPが減った量
 * @property {number} staminaDamage 相手のスタミナに与えた減り（drainStamina に渡した量）
 */

/**
 * ヒットで減る HP を求める（ダメージの計算はここだけ）。攻撃力は HP ダメージだけに掛け、四捨五入し、minDamage を下限にする。
 * @param {import('./fighter.js').Fighter} attacker 攻撃した側
 * @param {string} attackId 攻撃の名前
 * @returns {number} 減る HP（整数）
 */
function hitDamage(attacker, attackId) {
  return Math.max(BATTLE.minDamage, Math.round(ATTACKS[attackId].damage * attacker.stats.power));
}

/**
 * 当たる瞬間を解決する。二人の状態を書き換える。
 * 相手がガード中ならガードされる（HP は減らず、スタミナが guardStaminaDamage 減る。guardedStunMs があれば攻撃した側が recoveryMs + guardedStunMs の硬直）。
 * それ以外（息切れ中を含む）はヒット（HP が減り、0 ならダウン。そうでなく flinchLevel があれば怯む。ただし息切れ中は動きを変えず、
 * 出の途中で armorLevel が flinchLevel 以上なら怯まない）。最後に相手の struck を入れる。
 * @param {import('./fighter.js').Fighter} attacker 攻撃した側（当たる瞬間に戻りに入ったばかり）
 * @param {import('./fighter.js').Fighter} defender 受けた側
 * @param {string} attackId 攻撃の名前（ATTACKS の鍵）
 * @param {number} nowMs 試合の経過時間（ミリ秒。struck.atMs になる）
 * @returns {HitResult} 解決の結果
 */
export function resolveHit(attacker, defender, attackId, nowMs) {
  const attack = ATTACKS[attackId];
  /** @type {HitResult} */
  let result;
  if (defender.action === FIGHTER_ACTIONS.guard) {
    drainStamina(defender, attack.guardStaminaDamage);
    if (attack.guardedStunMs > 0) {
      setAction(attacker, FIGHTER_ACTIONS.stun, attack.recoveryMs + attack.guardedStunMs, attackId);
    }
    result = { kind: 'guard', hpDamage: 0, staminaDamage: attack.guardStaminaDamage };
  } else {
    const hpDamage = hitDamage(attacker, attackId);
    defender.hp -= hpDamage;
    if (defender.hp <= 0) {
      defender.hp = 0;
      setAction(defender, FIGHTER_ACTIONS.down, null, null);
    } else if (attack.flinchLevel > 0 && defender.action !== FIGHTER_ACTIONS.winded) {
      const armored =
        defender.action === FIGHTER_ACTIONS.startup && ATTACKS[defender.attack].armorLevel >= attack.flinchLevel;
      if (!armored) {
        let lengthMs = BATTLE.flinchMs[attack.flinchLevel];
        if (defender.action === FIGHTER_ACTIONS.flinch) {
          lengthMs = Math.max(lengthMs, defender.actionLengthMs - defender.actionMs);
        }
        setAction(defender, FIGHTER_ACTIONS.flinch, lengthMs, null);
      }
    }
    result = { kind: 'hit', hpDamage, staminaDamage: 0 };
  }
  defender.struck = { kind: result.kind, attack: attackId, atMs: nowMs };
  return result;
}

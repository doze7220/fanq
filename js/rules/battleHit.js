/**
 * 責務: 当たる瞬間の解決（ヒット・ガード・のけぞり・ダウン）とダメージの計算。
 * ここだけで行い、シーン・描画・NPC の戦い方・画面の外の決着で数え直さない。
 */
import { BATTLE, PUNCH } from '../tuning.js';
import { FIGHTER_ACTIONS, setAction } from './fighter.js';

/**
 * 当たる瞬間の解決の結果。
 * @typedef {Object} HitResult
 * @property {'hit'|'guard'} kind ヒットかガードか
 * @property {number} hpDamage 相手のHPが減った量
 */

/**
 * ヒットで減る HP を求める（ダメージの計算はここだけ）。速さによらず同じで、攻撃力を掛けて四捨五入し、minDamage を下限にする。
 * @param {import('./fighter.js').Fighter} attacker 攻撃した側
 * @returns {number} 減る HP（整数）
 */
function punchDamage(attacker) {
  return Math.max(BATTLE.minDamage, Math.round(PUNCH.damage * attacker.stats.power));
}

/**
 * 当たる瞬間を解決する。書き換えるのは受けた側だけ（攻撃した側は stats.power を読むだけ）。
 * だから同じティックに二人のパンチが当たっても、どちらから解決しても結果は同じ。
 * 相手がガード中ならガードされる（HP もスタミナも減らない）。
 * それ以外（息切れ中を含む）はヒット：HP が減り、0 ならダウン。そうでなく息切れ中でなければ、のけぞる
 * （長さ BATTLE.flinchMs。すでにのけぞり中なら残りと新しい長さの長い方。振りかぶりの途中ならそのサイクルは消え、払ったスタミナは戻らない）。
 * 息切れ中は動きを変えない。最後に相手の struck を入れる。
 * @param {import('./fighter.js').Fighter} attacker 攻撃した側（当たる瞬間に戻りに入ったばかり）
 * @param {import('./fighter.js').Fighter} defender 受けた側
 * @param {number} nowMs 試合の経過時間（ミリ秒。struck.atMs になる）
 * @returns {HitResult} 解決の結果
 */
export function resolveHit(attacker, defender, nowMs) {
  /** @type {HitResult} */
  let result;
  if (defender.action === FIGHTER_ACTIONS.guard) {
    result = { kind: 'guard', hpDamage: 0 };
  } else {
    const hpDamage = punchDamage(attacker);
    defender.hp -= hpDamage;
    if (defender.hp <= 0) {
      defender.hp = 0;
      setAction(defender, FIGHTER_ACTIONS.down, null);
    } else if (defender.action !== FIGHTER_ACTIONS.winded) {
      let lengthMs = BATTLE.flinchMs;
      if (defender.action === FIGHTER_ACTIONS.flinch) {
        lengthMs = Math.max(lengthMs, defender.actionLengthMs - defender.actionMs);
      }
      setAction(defender, FIGHTER_ACTIONS.flinch, lengthMs);
    }
    result = { kind: 'hit', hpDamage };
  }
  defender.struck = { kind: result.kind, atMs: nowMs };
  return result;
}

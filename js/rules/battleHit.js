/**
 * 責務: 当たる瞬間の解決（届くか・ヒット・ガード・のけぞり・よろけ・ダウン）とダメージの計算。
 * ここだけで行い、シーン・描画・NPC の戦い方・画面の外の決着で数え直さない。
 */
import { BATTLE, PUNCH } from '../tuning.js';
import { FIGHTER_ACTIONS, setAction } from './fighter.js';
import { bodyGap } from './battleStage.js';

/**
 * 当たる瞬間の解決の結果。
 * @typedef {Object} HitResult
 * @property {'hit'|'guard'|'miss'} kind ヒット・ガード・空振りのどれか
 * @property {number} hpDamage 相手のHPが減った量
 */

/**
 * パンチが相手に届くかを求める。届くかを求めるのはここだけ：resolveHit と NPC の戦い方はこれを呼び（NPC は js/rules/npcSight.js の reachBand を通して呼ぶ。npcFighting.js は reachBand を使う）、
 * bodyGap と PUNCH[...].reach を自分で比べない。二人の x を読むだけで、何も書き換えない。
 * @param {{ x: number }} attacker 攻撃する側（戦う人でも、x だけを持つもの（NPC が受け取った相手の見た目の位置）でもよい）
 * @param {{ x: number }} defender 受ける側（同上）
 * @param {string} punchKind パンチの種類（PUNCH_KINDS の値）
 * @returns {boolean} 体と体の間がそのパンチの届く距離以内なら true
 */
export function inReach(attacker, defender, punchKind) {
  return bodyGap(attacker, defender) <= PUNCH[punchKind].reach;
}

/**
 * ヒットで減る HP を求める（ダメージの計算はここだけ）。
 * 威力に攻撃力と（よろけのときは）倍率を掛けて四捨五入し、minDamage を下限にする。
 * @param {import('./fighter.js').Fighter} attacker 攻撃した側
 * @param {string} punchKind パンチの種類（PUNCH_KINDS の値）
 * @param {boolean} staggered よろけにするヒットか（BATTLE.staggerDamageRatio 倍になる）
 * @returns {number} 減る HP（整数）
 */
function punchDamage(attacker, punchKind, staggered) {
  const ratio = staggered ? BATTLE.staggerDamageRatio : 1;
  return Math.max(BATTLE.minDamage, Math.round(PUNCH[punchKind].damage * attacker.stats.power * ratio));
}

/**
 * 受けた側がガードになるかを返す。ガードの硬直中（後ろを押していなくても）か、後ろを押して歩ける状態（idle・walk）のとき。
 * @param {import('./fighter.js').Fighter} defender 受けた側
 * @returns {boolean} ガードになるなら true
 */
function isGuarding(defender) {
  if (defender.action === FIGHTER_ACTIONS.guard) return true;
  return (
    defender.holdingBack &&
    (defender.action === FIGHTER_ACTIONS.idle || defender.action === FIGHTER_ACTIONS.walk)
  );
}

/**
 * 当たる瞬間を解決する。書き換えるのは受けた側 defender だけ（攻撃した側は x・stats.power を読むだけ。パンチの種類は引数で受け取り、
 * attacker.punch は読まない）。だから同じティックに二人のパンチが当たる瞬間に来ても、どちらから解決しても結果は同じ。手順：
 *  1. 届くか：inReach が偽なら空振り（何も書き換えない。struck も変えない）。
 *  2. ガード（isGuarding）：HP は減らず、ガードの硬直（硬直中なら残りと BATTLE.guardMs の長い方、ほかは guardMs）にする。
 *  3. ヒット：振りかぶり中ならよろけ（ダメージ倍・そのパンチは消える）。HP を減らし、0 ならダウン。のけぞり・よろけ中は動きを変えず
 *     長さを残りと BATTLE.flinchMs の長い方にする（ダメージはふつう）。ほかは flinch（出の途中ならそのパンチは消える）。
 *  4. ガード・ヒットのとき最後に defender.struck を入れる。
 * @param {import('./fighter.js').Fighter} attacker 攻撃した側（当たる瞬間に戻りに入ったばかり）
 * @param {import('./fighter.js').Fighter} defender 受けた側
 * @param {string} punchKind 当たったパンチの種類（PUNCH_KINDS の値）
 * @param {number} nowMs 試合の経過時間（ミリ秒。struck.atMs になる）
 * @returns {HitResult} 解決の結果
 */
export function resolveHit(attacker, defender, punchKind, nowMs) {
  // 1. 届くか
  if (!inReach(attacker, defender, punchKind)) return { kind: 'miss', hpDamage: 0 };

  /** @type {HitResult} */
  let result;
  if (isGuarding(defender)) {
    // 2. ガード
    const lengthMs =
      defender.action === FIGHTER_ACTIONS.guard
        ? Math.max(defender.actionLengthMs - defender.actionMs, BATTLE.guardMs)
        : BATTLE.guardMs;
    setAction(defender, FIGHTER_ACTIONS.guard, lengthMs);
    result = { kind: 'guard', hpDamage: 0 };
  } else {
    // 3. ヒット
    const staggered = defender.action === FIGHTER_ACTIONS.windup;
    const hpDamage = punchDamage(attacker, punchKind, staggered);
    defender.hp -= hpDamage;
    if (defender.hp <= 0) {
      defender.hp = 0;
      setAction(defender, FIGHTER_ACTIONS.down, null);
    } else if (staggered) {
      setAction(defender, FIGHTER_ACTIONS.stagger, BATTLE.staggerMs);
    } else if (
      defender.action === FIGHTER_ACTIONS.flinch ||
      defender.action === FIGHTER_ACTIONS.stagger
    ) {
      const lengthMs = Math.max(defender.actionLengthMs - defender.actionMs, BATTLE.flinchMs);
      setAction(defender, defender.action, lengthMs);
    } else {
      setAction(defender, FIGHTER_ACTIONS.flinch, BATTLE.flinchMs);
    }
    result = { kind: 'hit', hpDamage };
  }
  // 4. 受けた印
  defender.struck = { kind: result.kind, atMs: nowMs };
  return result;
}

/**
 * 責務: 戦闘中の一人の状態（HP・スタミナ・いまの動きと経過時間・このサイクルで押した回数）の作成と、一人分の1ティックの進行（時間・そのティックの入力からの振りかぶり・パンチの当たる瞬間・ガード）、スタミナの消費と回復・息切れ。
 * スタミナを減らすのは drainStamina だけ、振りかぶりの進みは windupProgress だけで求める（ほかで数え直さない）。
 */
/*
 * 【動き（FIGHTER_ACTIONS のような種類）を1つ足すときの書き足す所】
 *  - js/rules/fighter.js の FIGHTER_ACTIONS、stepFighter（時間で終わる動きなら次の動きへの移り方、ガード・押した回数を受け付けるか）、regenStamina（回復するか）。
 *  - js/rules/battleHit.js の resolveHit（受けたときにどうなるか）。
 *  - js/view/fighterView.js の動きから絵への表（動きの文字列を鍵にする）。
 */
import { BATTLE, PUNCH } from '../tuning.js';

/**
 * そのティックの入力。プレイヤーはシーンが、NPC は js/rules/npcFighting.js の npcBattleInput が同じ形を作る。
 * @typedef {Object} BattleInput
 * @property {number} presses このティックに押した Z の回数（0 以上の整数。押した瞬間の回数で、押しっぱなしは数えない）
 * @property {boolean} guard ガードのキーを押しているか
 */

/**
 * 戦闘中の一人の状態。
 * @typedef {Object} Fighter
 * @property {import('./fighterStats.js').FighterStats} stats ステータス
 * @property {number} hp 現在のHP（整数）
 * @property {number} stamina 現在のスタミナ（小数。表示は Math.floor）
 * @property {string} action いまの動き（FIGHTER_ACTIONS の値）
 * @property {number} actionMs いまの動きに入ってからの経過時間（ミリ秒）
 * @property {number|null} actionLengthMs 時間で終わる動き（戻り・のけぞり・息切れ）の長さ（ミリ秒）。待機・振りかぶり・ガード・ダウンは null
 * @property {number} mashCount このサイクル（いまの振りかぶり）で押した回数。振りかぶりを始めた1回は数えない。振りかぶり以外では 0
 * @property {boolean} queued 戻りの間に Z が押され、戻りが終わったら次のサイクルを始める予約があるか
 * @property {{kind: string, atMs: number}|null} struck 最後に受けたパンチ（描画の当たりの印用。kind は 'hit'|'guard'、atMs は試合の経過時間）
 */

/**
 * 動きの名前。値の文字列は js/view/fighterView.js の動きから絵への表の鍵と同じ。
 * @type {{ idle: string, windup: string, recovery: string, guard: string, flinch: string, winded: string, down: string }}
 */
export const FIGHTER_ACTIONS = Object.freeze({
  /** 待機（動ける）。 */
  idle: 'idle',
  /** 振りかぶり（Z を押すたびに進みが増え、進みが 1 になると当たる）。 */
  windup: 'windup',
  /** 戻り（パンチが当たった後）。 */
  recovery: 'recovery',
  /** ガード。 */
  guard: 'guard',
  /** のけぞり。 */
  flinch: 'flinch',
  /** 息切れ。 */
  winded: 'winded',
  /** ダウン（HP 0）。 */
  down: 'down',
});

/**
 * 何も押していない入力（凍結）。
 * @type {Readonly<BattleInput>}
 */
export const NO_INPUT = Object.freeze({ presses: 0, guard: false });

/**
 * 戦う人の状態を作る。
 * @param {{ stats: import('./fighterStats.js').FighterStats, hp?: number, stamina?: number }} setup 省略した hp・stamina は最大
 * @returns {Fighter} 待機の状態の人
 */
export function createFighter(setup) {
  return {
    stats: setup.stats,
    hp: setup.hp ?? setup.stats.maxHp,
    stamina: setup.stamina ?? setup.stats.maxStamina,
    action: FIGHTER_ACTIONS.idle,
    actionMs: 0,
    actionLengthMs: null,
    mashCount: 0,
    queued: false,
    struck: null,
  };
}

/**
 * 動きを替える（経過時間は 0 に戻る）。サイクルの数え直し（mashCount）と予約の取り消し（queued）はここだけで行う。
 * @param {Fighter} fighter 戦う人
 * @param {string} action 新しい動き（FIGHTER_ACTIONS の値）
 * @param {number|null} lengthMs 時間で終わる動きの長さ（ミリ秒）。それ以外は null
 * @returns {void}
 */
export function setAction(fighter, action, lengthMs) {
  fighter.action = action;
  fighter.actionMs = 0;
  fighter.actionLengthMs = lengthMs;
  fighter.mashCount = 0;
  fighter.queued = false;
}

/**
 * スタミナを減らす。スタミナを減らすのはここだけ。結果が 0 以下なら 0 にし、いまの動きを止めて息切れにする（振りかぶりの途中ならそのサイクルは消える）。
 * @param {Fighter} fighter 戦う人
 * @param {number} amount 減らす量
 * @returns {void}
 */
export function drainStamina(fighter, amount) {
  fighter.stamina -= amount;
  if (fighter.stamina <= 0) {
    fighter.stamina = 0;
    setAction(fighter, FIGHTER_ACTIONS.winded, BATTLE.windedMs);
  }
}

/**
 * 振りかぶりの進み（1 以上で当たる条件の一つ）。振りかぶりの進みはここだけで求める（当たる判定と自動テストが使う。ほかで数え直さない）。
 * 振りかぶりなら actionMs / PUNCH.slowestMs + mashCount * PUNCH.pressGain、ほかの動きは 0。
 * @param {Fighter} fighter 戦う人
 * @returns {number} 振りかぶりの進み（0 以上）
 */
export function windupProgress(fighter) {
  if (fighter.action !== FIGHTER_ACTIONS.windup) return 0;
  return fighter.actionMs / PUNCH.slowestMs + fighter.mashCount * PUNCH.pressGain;
}

/**
 * 一人分の1ティックを進める。戻り値は、このティックにパンチが当たる瞬間に来たら true（解決は js/rules/battle.js が battleHit.js に頼む）。
 * 順番は次のとおり（入れ替えない）：
 *  1. 時間：戻り・のけぞり・息切れは経過時間を進め、長さに達したら移る（息切れは stamina を最大 × windedRecoverRatio にして待機、のけぞりは待機、
 *     戻りは予約 queued を覚えてから待機。覚えた予約は 3 で押した1回として使う）。振りかぶりは経過時間（振りかぶりの時間の分）を進める。
 *  2. ガード：input.guard が真で、動きが待機・振りかぶり・ガードのどれかならガードにする（振りかぶりならそのサイクルは消え、払ったスタミナは戻らない）。
 *     このティックの押した回数と予約は捨てて false を返す（V を押している間の Z はパンチにしない。Z と V の同時押しはガード優先）。
 *     戻り・のけぞり・息切れ・ダウンの間はガードにならない。input.guard が偽でガードなら待機に戻す（同じティックの Z で振りかぶりが始まる）。
 *  3. 押した回数 n（予約があれば +1）：待機で n > 0 なら振りかぶりを始め、最低限の分 PUNCH.baseCost を始まりに払い（n を 1 減らす）、
 *     息切れになったら終わり。残りの n は同じティックの振りかぶりの中の連打として、振りかぶりの間は mashCount に足して 1 回ごとに PUNCH.pressCost 払う
 *     （0 になれば息切れがサイクルを消す）。戻りの間の Z は次のサイクルの予約になる（何回押しても1つ。スタミナは始まるときに払う）。
 *     のけぞり・息切れ・ダウン・ガード中の Z は捨てる（スタミナも減らさない）。
 *  4. 当たる瞬間：振りかぶりで、経過時間が PUNCH.fastestMs 以上かつ windupProgress が 1 以上なら、戻り（長さ PUNCH.recoveryMs）に移って true を返す。
 * スタミナが足りるかを先に判断する所は持たない（押せば必ず払い、0 になれば息切れ）。
 * @param {Fighter} fighter 戦う人
 * @param {BattleInput} input そのティックの入力
 * @param {number} dt 経過時間（ミリ秒）
 * @returns {boolean} 当たる瞬間に来たら true
 */
export function stepFighter(fighter, input, dt) {
  // 1. 時間
  let carriedQueue = false;
  if (fighter.actionLengthMs !== null) {
    fighter.actionMs += dt;
    if (fighter.actionMs >= fighter.actionLengthMs) {
      switch (fighter.action) {
        case FIGHTER_ACTIONS.winded:
          fighter.stamina = fighter.stats.maxStamina * BATTLE.windedRecoverRatio;
          setAction(fighter, FIGHTER_ACTIONS.idle, null);
          break;
        case FIGHTER_ACTIONS.recovery:
          carriedQueue = fighter.queued;
          setAction(fighter, FIGHTER_ACTIONS.idle, null);
          break;
        default:
          // flinch
          setAction(fighter, FIGHTER_ACTIONS.idle, null);
          break;
      }
    }
  } else if (fighter.action === FIGHTER_ACTIONS.windup) {
    fighter.actionMs += dt;
  }

  // 2. ガード
  const canGuard =
    fighter.action === FIGHTER_ACTIONS.idle ||
    fighter.action === FIGHTER_ACTIONS.windup ||
    fighter.action === FIGHTER_ACTIONS.guard;
  if (input.guard && canGuard) {
    if (fighter.action !== FIGHTER_ACTIONS.guard) setAction(fighter, FIGHTER_ACTIONS.guard, null);
    return false;
  }
  if (!input.guard && fighter.action === FIGHTER_ACTIONS.guard) setAction(fighter, FIGHTER_ACTIONS.idle, null);

  // 3. 押した回数
  let n = input.presses + (carriedQueue ? 1 : 0);
  if (n > 0) {
    if (fighter.action === FIGHTER_ACTIONS.idle) {
      setAction(fighter, FIGHTER_ACTIONS.windup, null);
      drainStamina(fighter, PUNCH.baseCost);
      n -= 1;
      if (fighter.action === FIGHTER_ACTIONS.winded) return false;
    }
    if (fighter.action === FIGHTER_ACTIONS.windup) {
      if (n > 0) {
        fighter.mashCount += n;
        drainStamina(fighter, n * PUNCH.pressCost);
      }
    } else if (fighter.action === FIGHTER_ACTIONS.recovery) {
      fighter.queued = true;
    }
  }

  // 4. 当たる瞬間
  if (
    fighter.action === FIGHTER_ACTIONS.windup &&
    fighter.actionMs >= PUNCH.fastestMs &&
    windupProgress(fighter) >= 1
  ) {
    setAction(fighter, FIGHTER_ACTIONS.recovery, PUNCH.recoveryMs);
    return true;
  }
  return false;
}

/**
 * スタミナを回復する（回復するかはここだけで決める）。待機で押した回数が 0 かつガードしていないティックは BATTLE.staminaRegenPerSec、
 * ガード中はその BATTLE.guardRegenRatio 倍。ほか（振りかぶり・戻り・のけぞり・息切れ・ダウン）は回復しない。最大で止める。
 * @param {Fighter} fighter 戦う人
 * @param {BattleInput} input そのティックの入力
 * @param {number} dt 経過時間（ミリ秒）
 * @returns {void}
 */
export function regenStamina(fighter, input, dt) {
  let perSec;
  if (fighter.action === FIGHTER_ACTIONS.guard) {
    perSec = BATTLE.staminaRegenPerSec * BATTLE.guardRegenRatio;
  } else if (fighter.action === FIGHTER_ACTIONS.idle && input.presses === 0 && !input.guard) {
    perSec = BATTLE.staminaRegenPerSec;
  } else {
    return;
  }
  fighter.stamina = Math.min(fighter.stats.maxStamina, fighter.stamina + (perSec * dt) / 1000);
}

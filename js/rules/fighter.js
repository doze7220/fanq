/**
 * 責務: 戦闘中の一人の状態（HP・スタミナ・いまの動きと経過時間）の作成と、一人分の時間の進行・押しているキーからの動きの開始・スタミナの消費と回復・息切れ。
 * スタミナを減らすのは drainStamina だけ、スタミナが足りるかは canAfford だけ（ほかで数え直さない）。
 */
/*
 * 【動き（FIGHTER_ACTIONS のような種類）を1つ足すときの書き足す所】
 *  - js/rules/fighter.js の FIGHTER_ACTIONS、advanceFighter（時間で終わる動きなら次の動きへの移り方）、isFree（動ける状態かどうか）。
 *  - js/view/fighterView.js の動きから絵への表（動きの文字列を鍵にする）。
 */
import { ATTACKS, BATTLE } from '../tuning.js';

/**
 * 押しているキー。プレイヤーは js/keymap.js の battleInput、NPC は js/rules/npcFighting.js の npcBattleInput が同じ形を作る。
 * どれを優先するかは applyInput が決める。
 * @typedef {Object} BattleInput
 * @property {boolean} z Z を押しているか
 * @property {boolean} x X を押しているか
 * @property {boolean} c C を押しているか
 * @property {boolean} guard ガードのキーを押しているか
 */

/**
 * 戦闘中の一人の状態。
 * @typedef {Object} Fighter
 * @property {import('./fighterStats.js').FighterStats} stats ステータス
 * @property {number} hp 現在のHP（整数）
 * @property {number} stamina 現在のスタミナ（小数。表示は Math.floor）
 * @property {string} action いまの動き（FIGHTER_ACTIONS の値）
 * @property {string|null} attack いまの動きに関わる攻撃の名前（'z'・'x'・'c'）。無ければ null
 * @property {number} actionMs いまの動きに入ってからの経過時間（ミリ秒）
 * @property {number|null} actionLengthMs いまの動きの長さ（ミリ秒）。時間の無い動き（待機・ガード・ダウン）は null
 * @property {{kind: string, attack: string, atMs: number}|null} struck 最後に受けた攻撃（描画の当たりの印用。atMs は試合の経過時間）
 */

/**
 * 動きの名前。値の文字列は js/view/fighterView.js の動きから絵への表の鍵と同じ。
 * @type {{ idle: string, startup: string, recovery: string, stun: string, guard: string, flinch: string, winded: string, down: string }}
 */
export const FIGHTER_ACTIONS = Object.freeze({
  /** 待機（動ける）。 */
  idle: 'idle',
  /** 攻撃の出（この間に相手に止められうる）。 */
  startup: 'startup',
  /** 攻撃の戻り。 */
  recovery: 'recovery',
  /** ガードされた後の硬直（攻撃の名前は残る）。 */
  stun: 'stun',
  /** ガード（動ける）。 */
  guard: 'guard',
  /** 怯み。 */
  flinch: 'flinch',
  /** 息切れ。 */
  winded: 'winded',
  /** ダウン（HP 0）。 */
  down: 'down',
});

/**
 * 同時押しのときの攻撃の優先順（重い順）。ATTACKS の鍵と同じ名前。
 * @type {readonly string[]}
 */
export const ATTACK_PRIORITY = Object.freeze(['c', 'x', 'z']);

/**
 * 何も押していない入力（凍結）。
 * @type {Readonly<BattleInput>}
 */
export const NO_INPUT = Object.freeze({ z: false, x: false, c: false, guard: false });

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
    attack: null,
    actionMs: 0,
    actionLengthMs: null,
    struck: null,
  };
}

/**
 * その攻撃を出せるスタミナがあるか。スタミナが足りるかはここだけで判定する。
 * @param {Fighter} fighter 戦う人
 * @param {string} attackId 攻撃の名前
 * @returns {boolean} stamina が cost 以上なら true
 */
export function canAfford(fighter, attackId) {
  return fighter.stamina >= ATTACKS[attackId].cost;
}

/**
 * 動ける状態（キーを受け付ける状態）か。待機とガードだけ。
 * @param {Fighter} fighter 戦う人
 * @returns {boolean} 動けるなら true
 */
export function isFree(fighter) {
  return fighter.action === FIGHTER_ACTIONS.idle || fighter.action === FIGHTER_ACTIONS.guard;
}

/**
 * 動きを替える（経過時間は 0 に戻る）。
 * @param {Fighter} fighter 戦う人
 * @param {string} action 新しい動き（FIGHTER_ACTIONS の値）
 * @param {number|null} lengthMs 動きの長さ（ミリ秒）。時間の無い動きは null
 * @param {string|null} [attack] 攻撃の名前。省略は null
 * @returns {void}
 */
export function setAction(fighter, action, lengthMs, attack = null) {
  fighter.action = action;
  fighter.attack = attack;
  fighter.actionMs = 0;
  fighter.actionLengthMs = lengthMs;
}

/**
 * スタミナを減らす。スタミナを減らすのはここだけ。結果が 0 以下なら 0 にし、いまの動きを止めて息切れにする。
 * @param {Fighter} fighter 戦う人
 * @param {number} amount 減らす量
 * @returns {void}
 */
export function drainStamina(fighter, amount) {
  fighter.stamina -= amount;
  if (fighter.stamina <= 0) {
    fighter.stamina = 0;
    setAction(fighter, FIGHTER_ACTIONS.winded, BATTLE.windedMs, null);
  }
}

/**
 * 一人分の時間を進める。時間のある動きだけ経過時間を進め、長さに達したら次へ移る。
 * 出が長さに達したら戻りに移り、当たる瞬間に来たこととして攻撃の名前を返す（解決は js/rules/battle.js が battleHit.js に頼む）。
 * 戻り・硬直・怯みが終われば待機。息切れが終われば、スタミナを最大 × windedRecoverRatio にして待機。
 * @param {Fighter} fighter 戦う人
 * @param {number} dt 経過時間（ミリ秒）
 * @returns {string|null} 当たる瞬間に来た攻撃の名前。無ければ null
 */
export function advanceFighter(fighter, dt) {
  if (fighter.actionLengthMs === null) return null;
  fighter.actionMs += dt;
  if (fighter.actionMs < fighter.actionLengthMs) return null;
  switch (fighter.action) {
    case FIGHTER_ACTIONS.startup: {
      const attackId = fighter.attack;
      setAction(fighter, FIGHTER_ACTIONS.recovery, ATTACKS[attackId].recoveryMs, attackId);
      return attackId;
    }
    case FIGHTER_ACTIONS.winded:
      fighter.stamina = fighter.stats.maxStamina * BATTLE.windedRecoverRatio;
      setAction(fighter, FIGHTER_ACTIONS.idle, null, null);
      return null;
    default:
      // recovery・stun・flinch
      setAction(fighter, FIGHTER_ACTIONS.idle, null, null);
      return null;
  }
}

/**
 * 押しているキーから動きを始める（動ける状態のときだけ）。
 * 同時押しの扱い：ガードが最優先（V を押していれば攻撃は出さない）。V を離したティックは待機に戻り、同じティックに攻撃のキーがあれば攻撃が始まる。
 * 攻撃どうしは ATTACK_PRIORITY の順（C → X → Z）で、押していて、かつ canAfford が真の最初の攻撃を出す（足りないものは飛ばす）。
 * 攻撃を出すと cost を drainStamina で払う（0 になれば息切れが出を置き換える）。
 * @param {Fighter} fighter 戦う人
 * @param {BattleInput} input 押しているキー
 * @returns {void}
 */
export function applyInput(fighter, input) {
  if (!isFree(fighter)) return;
  if (input.guard) {
    if (fighter.action === FIGHTER_ACTIONS.idle) setAction(fighter, FIGHTER_ACTIONS.guard, null, null);
    return;
  }
  if (fighter.action === FIGHTER_ACTIONS.guard) setAction(fighter, FIGHTER_ACTIONS.idle, null, null);
  for (const attackId of ATTACK_PRIORITY) {
    if (input[attackId] && canAfford(fighter, attackId)) {
      setAction(fighter, FIGHTER_ACTIONS.startup, ATTACKS[attackId].startupMs, attackId);
      drainStamina(fighter, ATTACKS[attackId].cost);
      return;
    }
  }
}

/**
 * スタミナを回復する。動きが待機で、押しているキーが1つも無いティックだけ回復する（最大で止める）。
 * @param {Fighter} fighter 戦う人
 * @param {BattleInput} input 押しているキー
 * @param {number} dt 経過時間（ミリ秒）
 * @returns {void}
 */
export function regenStamina(fighter, input, dt) {
  if (fighter.action !== FIGHTER_ACTIONS.idle) return;
  if (input.z || input.x || input.c || input.guard) return;
  fighter.stamina = Math.min(fighter.stats.maxStamina, fighter.stamina + (BATTLE.staminaRegenPerSec * dt) / 1000);
}

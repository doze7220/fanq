/**
 * 責務: 1試合の状態（二人・残り時間・経過時間・勝敗）の作成と、1ティック分の進行、決着の判定、結果の取り出し。
 * 当たる瞬間の解決は battleHit.js、一人分の進行は fighter.js に頼み、ここでは順番と決着だけを持つ。
 */
import { BATTLE } from '../tuning.js';
import { FIGHTER_ACTIONS, advanceFighter, applyInput, createFighter, regenStamina, setAction } from './fighter.js';
import { resolveHit } from './battleHit.js';

/**
 * 戦う人を作るための材料。hp・stamina の省略は最大（後で街の HP・スタミナを渡して始めるための形）。
 * @typedef {Object} FighterSetup
 * @property {import('./fighterStats.js').FighterStats} stats ステータス
 * @property {number} [hp] 始めの HP
 * @property {number} [stamina] 始めのスタミナ
 */

/**
 * 決着の結果。winner は fighters の添字（null は引き分け）。
 * @typedef {Object} BattleResult
 * @property {0|1|null} winner 勝った側の添字。引き分けは null
 * @property {'ko'|'doubleKo'|'timeUp'} reason 決着の理由
 */

/**
 * 1試合の状態。fighters[0] が左（シーンではプレイヤー）。
 * @typedef {Object} Battle
 * @property {[import('./fighter.js').Fighter, import('./fighter.js').Fighter]} fighters 二人
 * @property {number} remainingMs 残り時間（ミリ秒）
 * @property {number} elapsedMs 試合の経過時間（ミリ秒）
 * @property {BattleResult|null} result 決着するまで null
 */

/**
 * 試合の結果（後で街に戻す、残りの HP・スタミナを含む）。
 * @typedef {Object} BattleOutcome
 * @property {0|1|null} winner 勝った側の添字。引き分けは null
 * @property {'ko'|'doubleKo'|'timeUp'} reason 決着の理由
 * @property {[{hp: number, stamina: number}, {hp: number, stamina: number}]} fighters 二人の残りの HP・スタミナ
 */

/**
 * 1試合の状態を作る。
 * @param {{ fighters: [FighterSetup, FighterSetup], timeLimitMs?: number }} options 二人の材料と制限時間（省略は BATTLE.timeLimitMs）
 * @returns {Battle} 始めの状態の試合
 */
export function createBattle({ fighters, timeLimitMs = BATTLE.timeLimitMs }) {
  return {
    fighters: [createFighter(fighters[0]), createFighter(fighters[1])],
    remainingMs: timeLimitMs,
    elapsedMs: 0,
    result: null,
  };
}

/**
 * 決着の判定。HP 0 は時間切れより先に見る。
 * @param {Battle} battle 試合
 * @returns {BattleResult|null} 決着していればその結果、まだなら null
 */
function judge(battle) {
  const [a, b] = battle.fighters;
  if (a.hp <= 0 && b.hp <= 0) return { winner: null, reason: 'doubleKo' };
  if (a.hp <= 0) return { winner: 1, reason: 'ko' };
  if (b.hp <= 0) return { winner: 0, reason: 'ko' };
  if (battle.remainingMs <= 0) return { winner: null, reason: 'timeUp' };
  return null;
}

/**
 * 1ティック進める。決着の後は何もしない。順番は次のとおり（入れ替えない）。
 *  1. 二人それぞれ advanceFighter：動きの時間を進め、出が終わった攻撃（当たる瞬間に来た攻撃）を積む。
 *  2. 二人それぞれ applyInput：動ける状態ならキーから動きを始める。1の後に呼ぶので、戻りが終わった同じティックに次の攻撃が出る（押しっぱなしの連打）。
 *  3. 1で積んだ当たる瞬間を fighters[0] → fighters[1] の順に resolveHit で解決する。
 *     当たる瞬間に来た攻撃は既に戻りに入っているので、同じティックに相手の攻撃が当たっても取り消されない（どちらから解決しても結果は同じ）。
 *  4. 二人それぞれ regenStamina：このティックの動きとキーでスタミナを回復する。
 *  5. elapsedMs・remainingMs を進めて決着を判定する（HP 0 を時間切れより先に見る）。
 *     決着したら、ダウンしていない側を待機に戻す（勝った側が攻撃の途中の絵で止まらないように）。
 * @param {Battle} battle 試合（書き換わる）
 * @param {[import('./fighter.js').BattleInput, import('./fighter.js').BattleInput]} inputs 二人の押しているキー
 * @param {number} dt 経過時間（ミリ秒）
 * @returns {boolean} この呼び出しで決着したら true。それ以外（決着の後を含む）は false
 */
export function stepBattle(battle, inputs, dt) {
  if (battle.result !== null) return false;
  const fighters = battle.fighters;
  const landed = [];
  for (let i = 0; i < 2; i++) {
    const attackId = advanceFighter(fighters[i], dt);
    if (attackId !== null) landed.push({ attacker: i, attackId });
  }
  for (let i = 0; i < 2; i++) applyInput(fighters[i], inputs[i]);
  const nowMs = battle.elapsedMs + dt;
  for (const { attacker, attackId } of landed) {
    resolveHit(fighters[attacker], fighters[1 - attacker], attackId, nowMs);
  }
  for (let i = 0; i < 2; i++) regenStamina(fighters[i], inputs[i], dt);
  battle.elapsedMs += dt;
  battle.remainingMs -= dt;
  const result = judge(battle);
  if (result === null) return false;
  if (result.reason === 'timeUp') battle.remainingMs = 0;
  battle.result = result;
  for (const fighter of fighters) {
    if (fighter.action !== FIGHTER_ACTIONS.down) setAction(fighter, FIGHTER_ACTIONS.idle, null, null);
  }
  return true;
}

/**
 * 試合の結果を取り出す。
 * @param {Battle} battle 試合
 * @returns {BattleOutcome|null} 決着前は null。決着後は勝敗と二人の残りの HP・スタミナ
 */
export function battleOutcome(battle) {
  if (battle.result === null) return null;
  const [a, b] = battle.fighters;
  return {
    winner: battle.result.winner,
    reason: battle.result.reason,
    fighters: [
      { hp: a.hp, stamina: a.stamina },
      { hp: b.hp, stamina: b.stamina },
    ],
  };
}

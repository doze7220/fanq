/**
 * 責務: 1試合の状態（二人・舞台・残り時間・経過時間・勝敗）の作成と、1ティック分の進行（順番だけ）、決着の判定、結果の取り出し。
 * 位置の計算は battleStage.js、当たる瞬間の解決は battleHit.js、一人分の進行は fighter.js に任せる。
 */
import { BATTLE } from '../tuning.js';
import { FIGHTER_ACTIONS, createFighter, finishWalk, setAction, stepFighter } from './fighter.js';
import { resolveHit } from './battleHit.js';
import { facingAt, moveFighters, standardStage } from './battleStage.js';

/**
 * 戦う人を作るための材料。hp の省略は最大（後で街の HP を渡して始めるための形）。
 * @typedef {Object} FighterSetup
 * @property {import('./fighterStats.js').FighterStats} stats ステータス
 * @property {number} [hp] 始めの HP
 */

/**
 * 決着の結果。winner は fighters の添字（null は引き分け）。
 * @typedef {Object} BattleResult
 * @property {0|1|null} winner 勝った側の添字。引き分けは null
 * @property {'ko'|'doubleKo'|'timeUp'} reason 決着の理由
 */

/**
 * 1試合の状態。fighters[0] がシーンではプレイヤー。どちらが左かは stage.startXs で決まる（プレイヤーが右に立つこともある）。
 * @typedef {Object} Battle
 * @property {[import('./fighter.js').Fighter, import('./fighter.js').Fighter]} fighters 二人
 * @property {import('./battleStage.js').BattleStage} stage 舞台（左右の端と始まりの立ち位置）
 * @property {number} remainingMs 残り時間（ミリ秒）
 * @property {number} elapsedMs 試合の経過時間（ミリ秒）
 * @property {BattleResult|null} result 決着するまで null
 */

/**
 * 試合の結果（後で街に戻す、残りの HP と終わりの足元の x を含む）。
 * @typedef {Object} BattleOutcome
 * @property {0|1|null} winner 勝った側の添字。引き分けは null
 * @property {'ko'|'doubleKo'|'timeUp'} reason 決着の理由
 * @property {[{hp: number, x: number}, {hp: number, x: number}]} fighters 二人の残りの HP と終わりの足元の x（戦闘の画面のドット。fighters の添字と同じ順）
 */

/**
 * 1試合の状態を作る。
 * fighters[i] は stage.startXs[i] に、facingAt(stage, i) の向きで立つ。
 * @param {{ fighters: [FighterSetup, FighterSetup], stage?: import('./battleStage.js').BattleStage, timeLimitMs?: number }} options 二人の材料・舞台（省略は standardStage()）・制限時間（省略は BATTLE.timeLimitMs）
 * @returns {Battle} 始めの状態の試合
 */
export function createBattle({ fighters, stage = standardStage(), timeLimitMs = BATTLE.timeLimitMs }) {
  return {
    fighters: [
      createFighter(fighters[0], stage.startXs[0], facingAt(stage, 0)),
      createFighter(fighters[1], stage.startXs[1], facingAt(stage, 1)),
    ],
    stage,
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
 *  1. 二人それぞれ stepFighter：時間・そのティックの入力からのパンチの始まりと歩きたい量を一人分進め、当たる瞬間に来たパンチの種類を覚える。
 *  2. moveFighters で二人の位置を同時に解き（舞台の端と体のぶつかりで止める）、二人それぞれ finishWalk で実際に動いた量を動きに映す。
 *     歩きを当たる瞬間の解決より先にするのは、同じティックに下がった人が、その位置で届くかを見られるようにするため。
 *  3. 1 で当たる瞬間に来たパンチを fighters[0] → fighters[1] の順に resolveHit で解決する。
 *     当たる瞬間に来たパンチは 1 で既に戻りに入っていて、resolveHit は受けた側しか書き換えず、攻撃した側の位置・攻撃力・渡したパンチの種類しか読まないので、
 *     同じティックに二人のパンチが当たってもどちらも取り消されない（どちらから解決しても結果は同じ。二人とも当たる）。
 *  4. elapsedMs・remainingMs を進めて決着を判定する（HP 0 を時間切れより先に見る）。
 *     決着したら、ダウンしていない側を待機に戻す（勝った側が戻りなどの絵で止まらないように）。
 * @param {Battle} battle 試合（書き換わる）
 * @param {[import('./fighter.js').BattleInput, import('./fighter.js').BattleInput]} inputs 二人のそのティックの入力
 * @param {number} dt 経過時間（ミリ秒）
 * @returns {boolean} この呼び出しで決着したら true。それ以外（決着の後を含む）は false
 */
export function stepBattle(battle, inputs, dt) {
  if (battle.result !== null) return false;
  const fighters = battle.fighters;
  const landed = [null, null];
  const steps = [0, 0];
  for (let i = 0; i < 2; i++) {
    const stepped = stepFighter(fighters[i], inputs[i], dt);
    landed[i] = stepped.landed;
    steps[i] = stepped.step;
  }
  const moved = moveFighters(fighters, steps, battle.stage);
  for (let i = 0; i < 2; i++) finishWalk(fighters[i], moved[i]);
  const nowMs = battle.elapsedMs + dt;
  for (let i = 0; i < 2; i++) {
    if (landed[i] !== null) resolveHit(fighters[i], fighters[1 - i], landed[i], nowMs);
  }
  battle.elapsedMs += dt;
  battle.remainingMs -= dt;
  const result = judge(battle);
  if (result === null) return false;
  if (result.reason === 'timeUp') battle.remainingMs = 0;
  battle.result = result;
  for (const fighter of fighters) {
    if (fighter.action !== FIGHTER_ACTIONS.down) setAction(fighter, FIGHTER_ACTIONS.idle, null);
  }
  return true;
}

/**
 * 試合の結果を取り出す。
 * @param {Battle} battle 試合
 * @returns {BattleOutcome|null} 決着前は null。決着後は勝敗と二人の残りの HP・終わりの足元の x
 */
export function battleOutcome(battle) {
  if (battle.result === null) return null;
  const [a, b] = battle.fighters;
  return {
    winner: battle.result.winner,
    reason: battle.result.reason,
    fighters: [
      { hp: a.hp, x: a.x },
      { hp: b.hp, x: b.x },
    ],
  };
}

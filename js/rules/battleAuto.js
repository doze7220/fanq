/**
 * 責務: 描画なしで、両者を NPC の戦い方が操作する戦闘を決着まで早回しする。
 * 試合の進行は battle.js、押しているキーは npcFighting.js に頼み、ここでは繰り返しと回数の上限だけを持つ。
 */
import { BATTLE } from '../tuning.js';
import { createBattle, stepBattle, battleOutcome } from './battle.js';
import { createNpcBrain, npcBattleInput } from './npcFighting.js';
import { createRng } from './rng.js';

/**
 * 早回しで戦う一人の材料。hp・stamina の省略は最大。
 * @typedef {Object} AutoFighterSetup
 * @property {import('./fighterStats.js').FighterStats} stats ステータス
 * @property {import('./npcFighting.js').NpcStyle} style 戦い方
 * @property {number} [hp] 始めの HP
 * @property {number} [stamina] 始めのスタミナ
 */

/**
 * 両者を NPC の戦い方が操作する戦闘を、描画なしで決着まで進める。
 * プレイヤーの操作と同じ BattleInput の形（二人の npcBattleInput）を stepBattle に渡して進めるので、
 * シーンの戦闘と同じルールが動く。制限時間で必ず決着するため、回数の上限（制限時間 / 刻み + 1）を超えたら Error を投げる（起きないことの保険）。
 * 乱数は seed から作った1つの createRng だけから引き、二人の戦い方の状態をこの順（0, 1）に作るので、同じ種なら同じ結果になる。
 * @param {{ fighters: [AutoFighterSetup, AutoFighterSetup], seed: number, stepMs?: number, timeLimitMs?: number }} options 二人の材料・乱数の種・1刻み（省略は BATTLE.simStepMs）・制限時間（省略は BATTLE.timeLimitMs）
 * @returns {import('./battle.js').BattleOutcome} 決着の結果（勝敗と二人の残りの HP・スタミナ）
 */
export function runAutoBattle({ fighters, seed, stepMs = BATTLE.simStepMs, timeLimitMs = BATTLE.timeLimitMs }) {
  const battle = createBattle({ fighters, timeLimitMs });
  const rng = createRng(seed);
  const brains = [createNpcBrain(fighters[0].style, rng), createNpcBrain(fighters[1].style, rng)];
  const maxSteps = Math.ceil(timeLimitMs / stepMs) + 1;
  for (let step = 0; step < maxSteps; step++) {
    const inputs = [
      npcBattleInput(brains[0], battle.fighters[0], battle.fighters[1], stepMs),
      npcBattleInput(brains[1], battle.fighters[1], battle.fighters[0], stepMs),
    ];
    if (stepBattle(battle, inputs, stepMs)) return battleOutcome(battle);
  }
  throw new Error('runAutoBattle: 回数の上限までに決着しませんでした');
}

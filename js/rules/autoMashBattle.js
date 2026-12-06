/**
 * 責務: オート連打を押しっぱなしにするだけ（ガードなし）のプレイヤーと、NPC の戦い方が操作する NPC の戦闘を、描画なしで決まった刻みで決着まで進める。
 * 試合の進行は battle.js、押した回数は autoMash.js、NPC の入力は npcFighting.js に頼み、ここでは刻みのくり返しと回数の上限だけを持つ。
 */
import { BATTLE } from '../tuning.js';
import { createBattle, stepBattle, battleOutcome } from './battle.js';
import { createAutoMash, stepAutoMash } from './autoMash.js';
import { createNpcBrain, npcBattleInput } from './npcFighting.js';
import { createRng } from './rng.js';

/**
 * プレイヤー（オート連打を押しっぱなし・ガードなし）と NPC の戦闘を、描画なしで決着まで進める。
 * 作り方と1刻みの順はシーン（BattleScene.init・update）と同じ：
 * createBattle（fighters は [player, { stats, hp, stamina }]）・createNpcBrain(npc.style, createRng(seed))・createAutoMash を作り、
 * 1刻み（stepMs）ごとに、プレイヤーの入力 { presses: stepAutoMash(mash, true, perSec, stepMs), guard: false } →
 * NPC の入力 npcBattleInput → stepBattle の順で進める。押した回数は、1つのキーだけを押しっぱなしにしたときの stepAutoMashKeys の戻り値と同じ。
 * 乱数は seed から作った1つの createRng だけから引くので、同じ材料・同じ種なら同じ結果になる。
 * 制限時間で必ず決着するため、回数の上限（制限時間 / 刻み の切り上げ + 1）を超えたら Error を投げる（起きないことの保険）。
 * @param {{ player: import('./battle.js').FighterSetup, npc: import('./battleAuto.js').AutoFighterSetup, perSec: number, seed: number, stepMs?: number, timeLimitMs?: number }} options
 *   player: プレイヤーの材料（hp・stamina の省略は最大）／npc: NPC の材料（ステータス・戦い方・始めの HP・スタミナ）／perSec: プレイヤーのオート連打の秒間の回数（0 より大）／
 *   seed: NPC の戦い方の乱数の種／stepMs: 1刻み（省略は BATTLE.simStepMs）／timeLimitMs: 制限時間（省略は BATTLE.timeLimitMs）
 * @returns {import('./battle.js').BattleOutcome} 決着の結果（fighters[0] がプレイヤー。勝敗と二人の残りの HP・スタミナ）
 */
export function runAutoMashBattle({ player, npc, perSec, seed, stepMs = BATTLE.simStepMs, timeLimitMs = BATTLE.timeLimitMs }) {
  const battle = createBattle({
    fighters: [player, { stats: npc.stats, hp: npc.hp, stamina: npc.stamina }],
    timeLimitMs,
  });
  const brain = createNpcBrain(npc.style, createRng(seed));
  const mash = createAutoMash();
  const maxSteps = Math.ceil(timeLimitMs / stepMs) + 1;
  for (let step = 0; step < maxSteps; step++) {
    const [playerFighter, npcFighter] = battle.fighters;
    const inputs = [
      { presses: stepAutoMash(mash, true, perSec, stepMs), guard: false },
      npcBattleInput(brain, npcFighter, playerFighter, stepMs),
    ];
    if (stepBattle(battle, inputs, stepMs)) return battleOutcome(battle);
  }
  throw new Error('runAutoMashBattle: 回数の上限までに決着しませんでした');
}

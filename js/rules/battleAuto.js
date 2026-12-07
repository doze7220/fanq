/**
 * 責務: 両者を NPC の戦い方が操作する戦闘（描画なし）の状態の作成と、決まった刻みでの進行（街の時間に合わせて少しずつ・決着まで早回し）。
 * 試合の進行は battle.js、そのティックの入力は npcFighting.js に頼み、ここでは刻みのくり返しと回数の上限だけを持つ。
 */
import { BATTLE } from '../tuning.js';
import { createBattle, stepBattle, battleOutcome } from './battle.js';
import { createNpcBrain, npcBattleInput } from './npcFighting.js';
import { createRng } from './rng.js';

/**
 * 早回しで戦う一人の材料。hp の省略は最大。
 * @typedef {Object} AutoFighterSetup
 * @property {import('./fighterStats.js').FighterStats} stats ステータス
 * @property {import('./npcFighting.js').NpcStyle} style 戦い方
 * @property {number} [hp] 始めの HP
 */

/**
 * 少しずつ進められる、描画なしの戦闘。
 * @typedef {Object} AutoBattle
 * @property {import('./battle.js').Battle} battle 試合（進むと書き換わる）
 * @property {import('./npcFighting.js').NpcBrain[]} brains 二人の戦い方の状態（添字は戦う人と同じ）
 * @property {number} stepMs 1刻み（ミリ秒）。進み方は常にこの刻みなので、dt の分け方によらない
 * @property {number} carryMs まだ刻みに満たない持ち越しの時間（ミリ秒）
 */

/**
 * 両者を NPC の戦い方が操作する、少しずつ進められる戦闘を作る。
 * 乱数は seed から作った1つの createRng だけから引き、二人の戦い方の状態をこの順（0, 1）に作るので、同じ種なら同じ進み方になる。
 * @param {{ fighters: [AutoFighterSetup, AutoFighterSetup], seed: number, stage?: import('./battleStage.js').BattleStage, stepMs?: number, timeLimitMs?: number }} options 二人の材料・乱数の種・舞台（省略は createBattle の既定 standardStage()。undefined を渡しても同じ）・1刻み（省略は BATTLE.simStepMs）・制限時間（省略は BATTLE.timeLimitMs）
 * @returns {AutoBattle} 作った戦闘（持ち越しは 0）
 */
export function createAutoBattle({ fighters, seed, stage, stepMs = BATTLE.simStepMs, timeLimitMs = BATTLE.timeLimitMs }) {
  const battle = createBattle({ fighters, stage, timeLimitMs });
  const rng = createRng(seed);
  const brains = [createNpcBrain(fighters[0].style, rng), createNpcBrain(fighters[1].style, rng)];
  return { battle, brains, stepMs, carryMs: 0 };
}

/**
 * 1刻み（stepMs）だけ進める。二人の npcBattleInput（0 → 1）を stepBattle に渡す。このファイルの中だけで使う。
 * 頭には自分・相手・舞台（battle.stage。プレイヤーとの戦闘のシーンと同じ形）・刻みを渡す。
 * プレイヤーの操作と同じ BattleInput の形（そのティックの前後の歩き move とパンチの種類 punch）を渡すので、シーンの戦闘と同じルールが動く。
 * @param {AutoBattle} auto 戦闘（書き換わる）
 * @returns {boolean} この刻みで決着したら true
 */
function stepOnce(auto) {
  const { battle, brains, stepMs } = auto;
  const inputs = [
    npcBattleInput(brains[0], battle.fighters[0], battle.fighters[1], battle.stage, stepMs),
    npcBattleInput(brains[1], battle.fighters[1], battle.fighters[0], battle.stage, stepMs),
  ];
  return stepBattle(battle, inputs, stepMs);
}

/**
 * 戦闘を dt ミリ秒ぶん進める。持ち越し carryMs に dt を足し、決着するまで carryMs が stepMs 以上の間、stepMs ずつ1刻み進める。
 * 刻みは常に stepMs なので、dt の分け方（16.7 ms のティック・早回しの 100 ms など）によらず試合の進み方は同じで、
 * 同じ種・同じ材料の runAutoBattle と同じ結果になる。stepMs に満たない dt では試合は進まない。
 * 決着した後は進まず、同じ結果を返し続ける。
 * @param {AutoBattle} auto 戦闘（書き換わる）
 * @param {number} dt 経過時間（ミリ秒）
 * @returns {import('./battle.js').BattleOutcome|null} 決着の結果。決着前は null
 */
export function advanceAutoBattle(auto, dt) {
  if (auto.battle.result) return battleOutcome(auto.battle);
  auto.carryMs += dt;
  while (auto.carryMs >= auto.stepMs) {
    auto.carryMs -= auto.stepMs;
    if (stepOnce(auto)) break;
  }
  return battleOutcome(auto.battle);
}

/**
 * 両者を NPC の戦い方が操作する戦闘を、描画なしで決着まで進める。
 * createAutoBattle と1刻みのくり返しでできている。制限時間で必ず決着するため、回数の上限（制限時間 / 刻み + 1）を超えたら Error を投げる（起きないことの保険）。
 * 乱数の引き方は createAutoBattle のとおりなので、同じ種なら同じ結果になる。
 * @param {{ fighters: [AutoFighterSetup, AutoFighterSetup], seed: number, stage?: import('./battleStage.js').BattleStage, stepMs?: number, timeLimitMs?: number }} options 二人の材料・乱数の種・舞台（省略は createBattle の既定 standardStage()）・1刻み（省略は BATTLE.simStepMs）・制限時間（省略は BATTLE.timeLimitMs）
 * @returns {import('./battle.js').BattleOutcome} 決着の結果（勝敗と二人の残りの HP・終わりの足元の x）
 */
export function runAutoBattle({ fighters, seed, stage, stepMs = BATTLE.simStepMs, timeLimitMs = BATTLE.timeLimitMs }) {
  const auto = createAutoBattle({ fighters, seed, stage, stepMs, timeLimitMs });
  const maxSteps = Math.ceil(timeLimitMs / stepMs) + 1;
  for (let step = 0; step < maxSteps; step++) {
    if (stepOnce(auto)) return battleOutcome(auto.battle);
  }
  throw new Error('runAutoBattle: 回数の上限までに決着しませんでした');
}

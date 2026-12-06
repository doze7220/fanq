/** 責務: プレイヤー（オート連打）vs NPC の描画なしの戦闘（js/rules/autoMashBattle.js）が必ず決着すること・同じ種で同じ結果になること・満タンから始まって時間切れは引き分けになることを確かめる。 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { runAutoMashBattle } from '../js/rules/autoMashBattle.js';
import { playerStats, rollNpcStats } from '../js/rules/fighterStats.js';
import { rollNpcStyle } from '../js/rules/npcFighting.js';
import { createRng } from '../js/rules/rng.js';
import { BATTLE, DEV_MASH } from '../js/tuning.js';

/**
 * 試す種の並び。
 * @type {readonly number[]}
 */
const SEEDS = Object.freeze([1, 2, 3, 4, 5, 6, 7, 8]);

/**
 * 決着の理由の一覧。
 * @type {readonly string[]}
 */
const REASONS = Object.freeze(['ko', 'doubleKo', 'timeUp']);

/**
 * 試すオート連打の秒間の回数（Z・X・C）。
 * @type {readonly number[]}
 */
const SPEEDS = Object.freeze([DEV_MASH.perSec.z, DEV_MASH.perSec.x, DEV_MASH.perSec.c]);

/**
 * 街と同じ作り方（stats → style の順）で NPC の材料を作る。
 * @param {number} seed 種
 * @returns {{ stats: object, style: object }} NPC の材料
 */
function rollNpc(seed) {
  const rng = createRng(seed);
  return { stats: rollNpcStats(rng), style: rollNpcStyle(rng) };
}

test('いくつもの NPC・速さで、必ず決着する', () => {
  for (const perSec of SPEEDS) {
    for (const seed of SEEDS) {
      const outcome = runAutoMashBattle({ player: { stats: playerStats() }, npc: rollNpc(seed), perSec, seed });
      assert.ok([0, 1, null].includes(outcome.winner), `perSec ${perSec} seed ${seed}: winner ${outcome.winner}`);
      assert.ok(REASONS.includes(outcome.reason), `perSec ${perSec} seed ${seed}: reason ${outcome.reason}`);
    }
  }
});

test('同じ材料・同じ種なら同じ結果になる', () => {
  for (const perSec of SPEEDS) {
    for (const seed of SEEDS) {
      const a = runAutoMashBattle({ player: { stats: playerStats() }, npc: rollNpc(seed), perSec, seed });
      const b = runAutoMashBattle({ player: { stats: playerStats() }, npc: rollNpc(seed), perSec, seed });
      assert.deepEqual(a, b);
    }
  }
});

test('制限時間が1刻みなら、時間切れの引き分けで、二人の HP は最大のまま', () => {
  const stepMs = BATTLE.simStepMs;
  const stats = playerStats();
  const npc = rollNpc(1);
  const outcome = runAutoMashBattle({
    player: { stats },
    npc,
    perSec: DEV_MASH.perSec.z,
    seed: 1,
    stepMs,
    timeLimitMs: stepMs,
  });
  assert.equal(outcome.reason, 'timeUp');
  assert.equal(outcome.winner, null);
  assert.equal(outcome.fighters[0].hp, stats.maxHp);
  assert.equal(outcome.fighters[1].hp, npc.stats.maxHp);
});

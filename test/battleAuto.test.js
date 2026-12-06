/** 責務: 描画なしの早回し（js/rules/battleAuto.js）が必ず決着すること・同じ種で同じ結果になること・渡した HP・スタミナから始まることを確かめる。 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { runAutoBattle } from '../js/rules/battleAuto.js';
import { rollNpcStats } from '../js/rules/fighterStats.js';
import { rollNpcStyle } from '../js/rules/npcFighting.js';
import { createRng } from '../js/rules/rng.js';
import { BATTLE } from '../js/tuning.js';

/**
 * 試す種の並び。
 * @type {readonly number[]}
 */
const SEEDS = Object.freeze([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20]);

/**
 * 決着の理由の一覧。
 * @type {readonly string[]}
 */
const REASONS = Object.freeze(['ko', 'doubleKo', 'timeUp']);

/**
 * 種から、乱数で作った二人（ステータスと戦い方）を作る。
 * @param {number} seed 種
 * @returns {Array<{ stats: object, style: object }>} 二人の材料
 */
function rollFighters(seed) {
  const rng = createRng(seed);
  return [
    { stats: rollNpcStats(rng), style: rollNpcStyle(rng) },
    { stats: rollNpcStats(rng), style: rollNpcStyle(rng) },
  ];
}

test('いくつもの種で、早回しは必ず決着する', () => {
  let decided = 0;
  for (const seed of SEEDS) {
    const outcome = runAutoBattle({ fighters: rollFighters(seed), seed });
    assert.ok([0, 1, null].includes(outcome.winner), `seed ${seed}: winner ${outcome.winner}`);
    assert.ok(REASONS.includes(outcome.reason), `seed ${seed}: reason ${outcome.reason}`);
    assert.equal(outcome.fighters.length, 2);
    if (outcome.reason === 'ko') {
      assert.notEqual(outcome.winner, null);
      assert.equal(outcome.fighters[1 - outcome.winner].hp, 0);
      assert.ok(outcome.fighters[outcome.winner].hp > 0);
    }
    decided++;
  }
  assert.equal(decided, SEEDS.length);
});

test('同じ種なら同じ結果になる', () => {
  for (const seed of SEEDS) {
    const a = runAutoBattle({ fighters: rollFighters(seed), seed });
    const b = runAutoBattle({ fighters: rollFighters(seed), seed });
    assert.deepEqual(a, b);
  }
});

test('fighters に渡した HP・スタミナで始まる（最大から始まっていない）', () => {
  const stepMs = BATTLE.simStepMs;
  const style = {
    weights: { z: 0, x: 0, c: 0, guard: 0, rest: 1 },
    react: { guardVsWindup: 0, zVsGuard: 0, counterVsZ: 0 },
    heavyCounterRatio: 0,
    reactDelayMs: 100,
    thinkMs: 500,
  };
  const stats = { maxHp: 100, power: 1, maxStamina: 100 };
  const starts = [
    { hp: 40, stamina: 30 },
    { hp: 70, stamina: 50 },
  ];
  const outcome = runAutoBattle({
    fighters: starts.map((start) => ({ stats, style, ...start })),
    seed: 1,
    stepMs,
    timeLimitMs: stepMs,
  });
  assert.equal(outcome.reason, 'timeUp');
  assert.equal(outcome.winner, null);
  const regen = (BATTLE.staminaRegenPerSec * stepMs) / 1000;
  for (let i = 0; i < 2; i++) {
    assert.equal(outcome.fighters[i].hp, starts[i].hp);
    assert.ok(Math.abs(outcome.fighters[i].stamina - (starts[i].stamina + regen)) < 1e-9);
    assert.ok(outcome.fighters[i].stamina < stats.maxStamina);
  }
});

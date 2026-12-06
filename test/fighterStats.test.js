/** 責務: 戦う人のステータス（js/rules/fighterStats.js）の値・幅・再現性を確かめる。 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { playerStats, rollNpcStats } from '../js/rules/fighterStats.js';
import { createRng } from '../js/rules/rng.js';
import { PLAYER_FIGHTER, NPC_FIGHTER } from '../js/tuning.js';

test('playerStats は PLAYER_FIGHTER と同じ値で、書き換えても元は変わらない', () => {
  const stats = playerStats();
  assert.deepEqual(stats, { ...PLAYER_FIGHTER });
  stats.maxHp = 1;
  stats.power = 9;
  assert.equal(PLAYER_FIGHTER.maxHp, 100);
  assert.equal(PLAYER_FIGHTER.power, 1);
  assert.equal(playerStats().maxHp, 100);
});

test('rollNpcStats は NPC_FIGHTER の幅に収まり、整数の項目は整数', () => {
  for (let seed = 0; seed < 500; seed++) {
    const stats = rollNpcStats(createRng(seed));
    assert.ok(Number.isInteger(stats.maxHp));
    assert.ok(Number.isInteger(stats.maxStamina));
    assert.ok(stats.maxHp >= NPC_FIGHTER.maxHp.min && stats.maxHp <= NPC_FIGHTER.maxHp.max);
    assert.ok(stats.maxStamina >= NPC_FIGHTER.maxStamina.min && stats.maxStamina <= NPC_FIGHTER.maxStamina.max);
    assert.ok(stats.power >= NPC_FIGHTER.power.min && stats.power < NPC_FIGHTER.power.max);
  }
});

test('rollNpcStats は両端の値も出る', () => {
  const hps = new Set();
  for (let seed = 0; seed < 5000; seed++) hps.add(rollNpcStats(createRng(seed)).maxHp);
  assert.ok(hps.has(NPC_FIGHTER.maxHp.min));
  assert.ok(hps.has(NPC_FIGHTER.maxHp.max));
});

test('rollNpcStats は同じ種なら同じ値', () => {
  assert.deepEqual(rollNpcStats(createRng(42)), rollNpcStats(createRng(42)));
});

/** 責務: 戦う人のステータス（js/rules/fighterStats.js）の値・幅・再現性を確かめる。 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { playerStats, npcStats, rollNpcStats } from '../js/rules/fighterStats.js';
import { createRng } from '../js/rules/rng.js';
import { PLAYER_FIGHTER, NPC_FIGHTER } from '../js/tuning.js';

test('playerStats は { maxHp, power } だけで PLAYER_FIGHTER と同じ値、書き換えても元は変わらない', () => {
  const stats = playerStats();
  assert.deepEqual(Object.keys(stats).sort(), ['maxHp', 'power']);
  assert.deepEqual(stats, { maxHp: PLAYER_FIGHTER.maxHp, power: PLAYER_FIGHTER.power });
  assert.deepEqual(stats, { ...PLAYER_FIGHTER });
  const originalHp = PLAYER_FIGHTER.maxHp;
  const originalPower = PLAYER_FIGHTER.power;
  stats.maxHp = originalHp + 1;
  stats.power = originalPower + 8;
  assert.equal(PLAYER_FIGHTER.maxHp, originalHp);
  assert.equal(PLAYER_FIGHTER.power, originalPower);
  assert.equal(playerStats().maxHp, originalHp);
});

test('npcStats は playerStats と同じ値で、鍵は maxHp・power だけ、呼ぶたびに別のオブジェクト', () => {
  const stats = npcStats();
  assert.deepEqual(Object.keys(stats).sort(), ['maxHp', 'power']);
  assert.deepEqual(stats, playerStats());
  assert.notEqual(npcStats(), npcStats());
  stats.maxHp += 1;
  assert.equal(npcStats().maxHp, PLAYER_FIGHTER.maxHp);
});

test('rollNpcStats は NPC_FIGHTER の幅に収まり、鍵は maxHp・power だけで、maxHp は整数', () => {
  for (let seed = 0; seed < 500; seed++) {
    const stats = rollNpcStats(createRng(seed));
    assert.deepEqual(Object.keys(stats).sort(), ['maxHp', 'power']);
    assert.ok(Number.isInteger(stats.maxHp));
    assert.ok(stats.maxHp >= NPC_FIGHTER.maxHp.min && stats.maxHp <= NPC_FIGHTER.maxHp.max);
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

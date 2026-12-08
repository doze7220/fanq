/** 責務: 戦う人のステータス（js/rules/fighterStats.js）のプレイヤーと NPC の値を確かめる。 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { playerStats, npcStats } from '../js/rules/fighterStats.js';
import { PLAYER_FIGHTER } from '../js/tuning.js';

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

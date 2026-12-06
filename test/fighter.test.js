/** 責務: 戦闘中の一人の状態（js/rules/fighter.js）のスタミナ・息切れ・同時押し・動きの進行を確かめる。 */
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  FIGHTER_ACTIONS as A,
  NO_INPUT,
  createFighter,
  canAfford,
  isFree,
  drainStamina,
  advanceFighter,
  applyInput,
  regenStamina,
} from '../js/rules/fighter.js';
import { playerStats } from '../js/rules/fighterStats.js';
import { ATTACKS, BATTLE } from '../js/tuning.js';

/** テストの1ティックの長さ（ミリ秒）。 */
const DT = 1000 / 60;

/**
 * テスト用に押しているキーを作る。
 * @param {Object} keys 押すキー
 * @returns {import('../js/rules/fighter.js').BattleInput} 押しているキー
 */
function keys(keys) {
  return { ...NO_INPUT, ...keys };
}

test('攻撃を出すとスタミナが cost 減る', () => {
  const f = createFighter({ stats: playerStats() });
  const before = f.stamina;
  applyInput(f, keys({ x: true }));
  assert.equal(f.action, A.startup);
  assert.equal(f.attack, 'x');
  assert.equal(f.stamina, before - ATTACKS.x.cost);
});

test('待機で何も押していないと回復し、最大で止まる', () => {
  const f = createFighter({ stats: playerStats(), stamina: 10 });
  regenStamina(f, NO_INPUT, 1000);
  assert.equal(f.stamina, 10 + BATTLE.staminaRegenPerSec);
  regenStamina(f, NO_INPUT, 100000);
  assert.equal(f.stamina, f.stats.maxStamina);
});

test('ガード中・キーを押している間・攻撃中は回復しない', () => {
  const f = createFighter({ stats: playerStats(), stamina: 10 });
  regenStamina(f, keys({ z: true }), 1000);
  assert.equal(f.stamina, 10);
  applyInput(f, keys({ guard: true }));
  assert.equal(f.action, A.guard);
  regenStamina(f, NO_INPUT, 1000);
  assert.equal(f.stamina, 10);
  const g = createFighter({ stats: playerStats() });
  applyInput(g, keys({ z: true }));
  const s = g.stamina;
  regenStamina(g, NO_INPUT, 1000);
  assert.equal(g.stamina, s);
});

test('スタミナが足りない C は出ない（待機のまま）', () => {
  const f = createFighter({ stats: playerStats(), stamina: ATTACKS.c.cost - 1 });
  assert.equal(canAfford(f, 'c'), false);
  applyInput(f, keys({ c: true }));
  assert.equal(f.action, A.idle);
  assert.equal(f.stamina, ATTACKS.c.cost - 1);
});

test('スタミナがちょうど cost の Z を出すと 0 になり息切れ', () => {
  const f = createFighter({ stats: playerStats(), stamina: ATTACKS.z.cost });
  assert.equal(canAfford(f, 'z'), true);
  applyInput(f, keys({ z: true }));
  assert.equal(f.stamina, 0);
  assert.equal(f.action, A.winded);
  assert.equal(f.actionLengthMs, BATTLE.windedMs);
});

test('drainStamina は 0 以下で 0 にして息切れにする', () => {
  const f = createFighter({ stats: playerStats() });
  applyInput(f, keys({ guard: true }));
  drainStamina(f, f.stamina + 5);
  assert.equal(f.stamina, 0);
  assert.equal(f.action, A.winded);
});

test('息切れ中は攻撃もガードも始まらず、windedMs の後に待機へ戻りスタミナが戻る', () => {
  const f = createFighter({ stats: playerStats(), stamina: ATTACKS.z.cost });
  applyInput(f, keys({ z: true }));
  assert.equal(isFree(f), false);
  applyInput(f, keys({ z: true, guard: true }));
  assert.equal(f.action, A.winded);
  let elapsed = 0;
  while (elapsed + DT < BATTLE.windedMs) {
    advanceFighter(f, DT);
    elapsed += DT;
    assert.equal(f.action, A.winded);
  }
  advanceFighter(f, BATTLE.windedMs);
  assert.equal(f.action, A.idle);
  assert.equal(f.stamina, f.stats.maxStamina * BATTLE.windedRecoverRatio);
});

test('同時押し：Z+C は C、Z+V はガード、C が足りないとき Z+C は Z', () => {
  const a = createFighter({ stats: playerStats() });
  applyInput(a, keys({ z: true, c: true }));
  assert.equal(a.attack, 'c');
  const b = createFighter({ stats: playerStats() });
  applyInput(b, keys({ z: true, guard: true }));
  assert.equal(b.action, A.guard);
  assert.equal(b.attack, null);
  const c = createFighter({ stats: playerStats(), stamina: ATTACKS.c.cost - 1 });
  applyInput(c, keys({ z: true, c: true }));
  assert.equal(c.attack, 'z');
});

test('ガードを離したティックに攻撃のキーがあれば攻撃が始まる', () => {
  const f = createFighter({ stats: playerStats() });
  applyInput(f, keys({ guard: true }));
  applyInput(f, keys({ z: true }));
  assert.equal(f.action, A.startup);
  const g = createFighter({ stats: playerStats() });
  applyInput(g, keys({ guard: true }));
  applyInput(g, NO_INPUT);
  assert.equal(g.action, A.idle);
});

test('出が startupMs に達したティックに攻撃の名前を返して戻りに移り、戻りの後に待機へ戻る', () => {
  const f = createFighter({ stats: playerStats() });
  applyInput(f, keys({ x: true }));
  assert.equal(advanceFighter(f, ATTACKS.x.startupMs - 1), null);
  assert.equal(f.action, A.startup);
  assert.equal(advanceFighter(f, 1), 'x');
  assert.equal(f.action, A.recovery);
  assert.equal(f.actionLengthMs, ATTACKS.x.recoveryMs);
  assert.equal(advanceFighter(f, ATTACKS.x.recoveryMs - 1), null);
  assert.equal(f.action, A.recovery);
  assert.equal(advanceFighter(f, 1), null);
  assert.equal(f.action, A.idle);
  assert.equal(f.actionLengthMs, null);
});

test('攻撃の動き中はキーを受け付けない', () => {
  const f = createFighter({ stats: playerStats() });
  applyInput(f, keys({ z: true }));
  applyInput(f, keys({ c: true, guard: true }));
  assert.equal(f.attack, 'z');
  assert.equal(f.action, A.startup);
});

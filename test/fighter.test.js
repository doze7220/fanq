/** 責務: 戦闘中の一人の状態（js/rules/fighter.js）のスタミナ・息切れ・振りかぶりとパンチの当たる瞬間・ガード・のけぞり中の入力・回復を確かめる。 */
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  FIGHTER_ACTIONS as A,
  NO_INPUT,
  createFighter,
  setAction,
  drainStamina,
  windupProgress,
  stepFighter,
  regenStamina,
} from '../js/rules/fighter.js';
import { playerStats } from '../js/rules/fighterStats.js';
import { BATTLE, PUNCH } from '../js/tuning.js';

/** テストの1ティックの長さ（ミリ秒）。小数の誤差が出ない値にしてある。 */
const DT = 10;

/**
 * テスト用にそのティックの入力を作る。
 * @param {Object} input 上書きする項目
 * @returns {import('../js/rules/fighter.js').BattleInput} そのティックの入力
 */
function keys(input) {
  return { ...NO_INPUT, ...input };
}

/**
 * スタミナに余裕のある（息切れしない）人を作る。
 * @returns {import('../js/rules/fighter.js').Fighter} 待機の人
 */
function richFighter() {
  return createFighter({ stats: playerStats(), stamina: 10000 });
}

/**
 * 入力なしで当たる瞬間まで進め、かかったティックの数を返す（上限を超えたら -1）。
 * @param {import('../js/rules/fighter.js').Fighter} f 戦う人
 * @returns {number} 当たる瞬間に来たティックの数
 */
function ticksUntilHit(f) {
  for (let i = 1; i <= 1000; i += 1) {
    if (stepFighter(f, NO_INPUT, DT)) return i;
  }
  return -1;
}

test('待機で Z を1回押すと振りかぶりになり、スタミナが baseCost 減る', () => {
  const f = richFighter();
  assert.equal(stepFighter(f, keys({ presses: 1 }), DT), false);
  assert.equal(f.action, A.windup);
  assert.equal(f.mashCount, 0);
  assert.equal(f.stamina, 10000 - PUNCH.baseCost);
});

test('押し始めの1回だけなら slowestMs 前後で当たって戻りになる', () => {
  const f = richFighter();
  stepFighter(f, keys({ presses: 1 }), DT);
  const ticks = ticksUntilHit(f);
  assert.ok(Math.abs(ticks * DT - PUNCH.slowestMs) <= DT, `ticks=${ticks}`);
  assert.equal(f.action, A.recovery);
  assert.equal(f.actionLengthMs, PUNCH.recoveryMs);
});

test('振りかぶりの間に押すと1回ごとに pressCost 減り、mashCount が増え、早く当たる', () => {
  const f = richFighter();
  stepFighter(f, keys({ presses: 1 }), DT);
  const before = f.stamina;
  stepFighter(f, keys({ presses: 1 }), DT);
  assert.equal(f.mashCount, 1);
  assert.equal(f.stamina, before - PUNCH.pressCost);
  const ticks = ticksUntilHit(f);
  assert.ok(ticks * DT + DT < PUNCH.slowestMs);
  assert.equal(f.action, A.recovery);
});

test('1ティックに何回押しても fastestMs より早くは当たらない', () => {
  const f = richFighter();
  assert.equal(stepFighter(f, keys({ presses: 10 }), DT), false);
  assert.equal(f.action, A.windup);
  assert.equal(f.mashCount, 9);
  assert.ok(windupProgress(f) >= 1);
  let hitAtMs = null;
  for (let i = 0; i < 100; i += 1) {
    if (stepFighter(f, keys({ presses: 10 }), DT)) {
      hitAtMs = (i + 1) * DT;
      break;
    }
  }
  assert.equal(hitAtMs, PUNCH.fastestMs);
});

test('windupProgress：振りかぶり以外は 0、振りかぶりは時間の分と押した1回ごとの pressGain の合計', () => {
  const f = richFighter();
  assert.equal(windupProgress(f), 0);
  stepFighter(f, keys({ presses: 1 }), DT);
  assert.equal(windupProgress(f), 0);
  stepFighter(f, NO_INPUT, DT);
  assert.ok(Math.abs(windupProgress(f) - DT / PUNCH.slowestMs) < 1e-9);
  stepFighter(f, keys({ presses: 1 }), DT);
  assert.ok(Math.abs(windupProgress(f) - (2 * DT / PUNCH.slowestMs + PUNCH.pressGain)) < 1e-9);
  stepFighter(f, keys({ presses: 2 }), DT);
  assert.ok(Math.abs(windupProgress(f) - (3 * DT / PUNCH.slowestMs + 3 * PUNCH.pressGain)) < 1e-9);
  const g = richFighter();
  setAction(g, A.recovery, PUNCH.recoveryMs);
  assert.equal(windupProgress(g), 0);
  setAction(g, A.guard, null);
  assert.equal(windupProgress(g), 0);
});

test('戻りの間に押すと予約になり、戻りが終わったティックに次の振りかぶりが始まる', () => {
  const f = richFighter();
  stepFighter(f, keys({ presses: 10 }), DT);
  for (let i = 0; i < 100 && f.action === A.windup; i += 1) stepFighter(f, NO_INPUT, DT);
  assert.equal(f.action, A.recovery);
  const before = f.stamina;
  stepFighter(f, keys({ presses: 3 }), DT);
  assert.equal(f.queued, true);
  assert.equal(f.stamina, before);
  let guardTicks = 0;
  while (f.action === A.recovery && guardTicks < 100) {
    stepFighter(f, NO_INPUT, DT);
    guardTicks += 1;
  }
  assert.equal(f.action, A.windup);
  assert.equal(f.mashCount, 0);
  assert.equal(f.queued, false);
  assert.equal(f.stamina, before - PUNCH.baseCost);
});

test('ガードを押すと待機・振りかぶりからガードになり、振りかぶりは消えて払ったスタミナは戻らない', () => {
  const f = richFighter();
  stepFighter(f, keys({ guard: true }), DT);
  assert.equal(f.action, A.guard);
  const g = richFighter();
  stepFighter(g, keys({ presses: 3 }), DT);
  const paid = g.stamina;
  assert.equal(paid, 10000 - PUNCH.baseCost - 2 * PUNCH.pressCost);
  assert.equal(stepFighter(g, keys({ guard: true }), DT), false);
  assert.equal(g.action, A.guard);
  assert.equal(g.mashCount, 0);
  assert.equal(g.stamina, paid);
});

test('V と Z を同時に押すとガード（スタミナは減らない）。V を離したティックに Z があれば振りかぶりが始まる', () => {
  const f = richFighter();
  stepFighter(f, keys({ guard: true, presses: 2 }), DT);
  assert.equal(f.action, A.guard);
  assert.equal(f.stamina, 10000);
  stepFighter(f, keys({ presses: 1 }), DT);
  assert.equal(f.action, A.windup);
  const g = richFighter();
  stepFighter(g, keys({ guard: true }), DT);
  stepFighter(g, NO_INPUT, DT);
  assert.equal(g.action, A.idle);
});

test('戻り・のけぞり中は V を押してもガードにならない', () => {
  const f = richFighter();
  setAction(f, A.recovery, PUNCH.recoveryMs);
  stepFighter(f, keys({ guard: true }), DT);
  assert.equal(f.action, A.recovery);
  setAction(f, A.flinch, BATTLE.flinchMs);
  stepFighter(f, keys({ guard: true }), DT);
  assert.equal(f.action, A.flinch);
});

test('スタミナが 0 になる押し方をすると息切れになり、振りかぶりは消える', () => {
  const f = createFighter({ stats: playerStats(), stamina: PUNCH.baseCost });
  assert.equal(stepFighter(f, keys({ presses: 1 }), DT), false);
  assert.equal(f.stamina, 0);
  assert.equal(f.action, A.winded);
  assert.equal(f.actionLengthMs, BATTLE.windedMs);
  const g = createFighter({ stats: playerStats(), stamina: PUNCH.baseCost + PUNCH.pressCost });
  stepFighter(g, keys({ presses: 1 }), DT);
  assert.equal(g.action, A.windup);
  stepFighter(g, keys({ presses: 1 }), DT);
  assert.equal(g.action, A.winded);
  assert.equal(g.mashCount, 0);
});

test('息切れ中は Z も V も受け付けず、windedMs の後に待機へ戻りスタミナが戻る', () => {
  const f = createFighter({ stats: playerStats(), stamina: PUNCH.baseCost });
  stepFighter(f, keys({ presses: 1 }), DT);
  let elapsed = 0;
  while (elapsed + DT < BATTLE.windedMs) {
    stepFighter(f, keys({ presses: 5, guard: elapsed % 20 === 0 }), DT);
    elapsed += DT;
    assert.equal(f.action, A.winded);
    assert.equal(f.stamina, 0);
  }
  stepFighter(f, NO_INPUT, DT);
  assert.equal(f.action, A.idle);
  assert.equal(f.stamina, f.stats.maxStamina * BATTLE.windedRecoverRatio);
});

test('のけぞり中の Z・V は受け付けず、スタミナも減らない。明けたら待機', () => {
  const f = richFighter();
  setAction(f, A.flinch, BATTLE.flinchMs);
  stepFighter(f, keys({ presses: 4, guard: true }), DT);
  assert.equal(f.action, A.flinch);
  assert.equal(f.stamina, 10000);
  stepFighter(f, NO_INPUT, BATTLE.flinchMs);
  assert.equal(f.action, A.idle);
});

test('regenStamina：待機で何も押していないと回復して最大で止まる', () => {
  const f = createFighter({ stats: playerStats(), stamina: 10 });
  regenStamina(f, NO_INPUT, 1000);
  assert.equal(f.stamina, 10 + BATTLE.staminaRegenPerSec);
  regenStamina(f, NO_INPUT, 100000);
  assert.equal(f.stamina, f.stats.maxStamina);
});

test('regenStamina：ガード中は待機の guardRegenRatio 倍', () => {
  const f = createFighter({ stats: playerStats(), stamina: 10 });
  stepFighter(f, keys({ guard: true }), DT);
  regenStamina(f, keys({ guard: true }), 1000);
  assert.equal(f.stamina, 10 + BATTLE.staminaRegenPerSec * BATTLE.guardRegenRatio);
});

test('regenStamina：Z を押したティック・振りかぶり・戻り・息切れの間は回復しない', () => {
  const f = createFighter({ stats: playerStats(), stamina: 10 });
  regenStamina(f, keys({ presses: 1 }), 1000);
  assert.equal(f.stamina, 10);
  const g = richFighter();
  g.stamina = 100;
  stepFighter(g, keys({ presses: 1 }), DT);
  const s = g.stamina;
  regenStamina(g, NO_INPUT, 1000);
  assert.equal(g.stamina, s);
  for (const action of [A.recovery, A.winded, A.flinch, A.down]) {
    const h = createFighter({ stats: playerStats(), stamina: 10 });
    setAction(h, action, null);
    regenStamina(h, NO_INPUT, 1000);
    assert.equal(h.stamina, 10, action);
  }
});

test('drainStamina は 0 以下で 0 にして息切れにする', () => {
  const f = createFighter({ stats: playerStats() });
  drainStamina(f, f.stamina + 5);
  assert.equal(f.stamina, 0);
  assert.equal(f.action, A.winded);
});

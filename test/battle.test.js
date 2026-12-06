/**
 * 責務: 1試合の進行と決着（js/rules/battle.js）と、連打バトルの決まり（パンチの速さ・同時の振りかぶり・
 * スタミナの効率・ガード・息切れ）が成り立つことを確かめる。
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { FIGHTER_ACTIONS as A, NO_INPUT, drainStamina } from '../js/rules/fighter.js';
import { playerStats } from '../js/rules/fighterStats.js';
import { battleOutcome, createBattle, stepBattle } from '../js/rules/battle.js';
import { BATTLE, PUNCH } from '../js/tuning.js';

/** テストの1ティックの長さ（ミリ秒。小数の誤差を避けるため整数にする）。 */
const DT = 10;
/** 無限ループを避けるための、ティック数の上限。 */
const MAX_TICKS = 2000;

/**
 * 試合を作る。二人とも playerStats で、hp・stamina・power を上書きできる。
 * @param {Object} [options] createBattle に渡す timeLimitMs と、二人の hp0・hp1・stamina0・stamina1・power0
 * @returns {import('../js/rules/battle.js').Battle} 試合
 */
function make(options = {}) {
  const { hp0, hp1, stamina0, stamina1, power0, ...rest } = options;
  const stats0 = playerStats();
  if (power0 !== undefined) stats0.power = power0;
  return createBattle({
    fighters: [{ stats: stats0, hp: hp0, stamina: stamina0 }, { stats: playerStats(), hp: hp1, stamina: stamina1 }],
    ...rest,
  });
}

/**
 * そのティックの入力を作る。
 * @param {number} [presses] 押した Z の回数
 * @param {boolean} [guard] ガードを押しているか
 * @returns {import('../js/rules/fighter.js').BattleInput} そのティックの入力
 */
function input(presses = 0, guard = false) {
  return { presses, guard };
}

/**
 * `interval` ティックごとに 1 回押す連打の入力（最初のティックで押す）。
 * @param {number} interval 押す間隔（ティック数）
 * @returns {(tick: number) => import('../js/rules/fighter.js').BattleInput} ティックから入力を作る関数
 */
function mashEvery(interval) {
  return (tick) => input(tick % interval === 0 ? 1 : 0);
}

/**
 * 条件が真になるまで1ティックずつ進める（条件は進めた後の試合を見る）。
 * @param {import('../js/rules/battle.js').Battle} battle 試合
 * @param {(tick: number) => [import('../js/rules/fighter.js').BattleInput, import('../js/rules/fighter.js').BattleInput]} inputsAt そのティックの二人の入力
 * @param {(battle: import('../js/rules/battle.js').Battle) => boolean} done 終わりの条件
 * @param {(battle: import('../js/rules/battle.js').Battle) => void} [watch] 進めるたびに呼ぶ見張り
 * @returns {number} 条件が真になったときのティック数
 */
function runUntil(battle, inputsAt, done, watch = () => {}) {
  for (let tick = 0; tick < MAX_TICKS; tick++) {
    stepBattle(battle, inputsAt(tick), DT);
    watch(battle);
    if (done(battle)) return tick + 1;
  }
  assert.fail('条件が満たされなかった');
  return MAX_TICKS;
}

/**
 * fighters[0] が interval ティックごとに押す連打をして、fighters[1]（何もしない）に最初のパンチが当たるまでのティック数を返す。
 * @param {number|null} interval 押す間隔。null は押し始めの1回だけ
 * @returns {number} 当たるまでのティック数
 */
function ticksToFirstHit(interval) {
  const battle = make();
  const mash = interval === null ? (tick) => input(tick === 0 ? 1 : 0) : mashEvery(interval);
  return runUntil(battle, (tick) => [mash(tick), NO_INPUT], (b) => b.fighters[1].struck !== null);
}

test('createBattle：渡した HP・スタミナで始まり、省略は最大', () => {
  const battle = createBattle({
    fighters: [{ stats: playerStats(), hp: 30, stamina: 12 }, { stats: playerStats() }],
  });
  assert.equal(battle.fighters[0].hp, 30);
  assert.equal(battle.fighters[0].stamina, 12);
  assert.equal(battle.fighters[1].hp, playerStats().maxHp);
  assert.equal(battle.fighters[1].stamina, playerStats().maxStamina);
  assert.equal(battle.remainingMs, BATTLE.timeLimitMs);
  assert.equal(battle.elapsedMs, 0);
  assert.equal(battle.result, null);
  assert.equal(battleOutcome(battle), null);
});

test('パンチ：押し始めの1回だけなら一番遅い速さ（slowestMs 前後）で当たり、相手の HP が減る', () => {
  const battle = make();
  const ticks = runUntil(battle, (tick) => [input(tick === 0 ? 1 : 0), NO_INPUT], (b) => b.fighters[1].struck !== null);
  assert.ok(ticks * DT >= PUNCH.slowestMs, '時間の分だけでは slowestMs より早く当たらない');
  assert.ok(ticks * DT <= PUNCH.slowestMs + 2 * DT, 'slowestMs の少し後までに当たる');
  assert.equal(battle.fighters[1].struck.kind, 'hit');
  assert.equal(battle.fighters[1].hp, playerStats().maxHp - PUNCH.damage);
});

test('パンチ：速く連打するほど早く当たる。fastestMs より早くはならない', () => {
  const slow = ticksToFirstHit(null);
  const intervals = [40, 20, 10].map(ticksToFirstHit);
  assert.ok(slow > intervals[0], '遅い連打（400ms ごと）は押さないより早い');
  assert.ok(intervals[0] > intervals[1], '200ms ごとは 400ms ごとより早い');
  assert.ok(intervals[1] > intervals[2], '100ms ごとは 200ms ごとより早い');
  const veryFast = ticksToFirstHit(1);
  assert.ok(veryFast * DT >= PUNCH.fastestMs, '一番速くても fastestMs より早くはならない');
  assert.ok(veryFast * DT <= PUNCH.fastestMs + 2 * DT, '一番速いと fastestMs ほどで当たる');
});

test('パンチ：次のサイクルは連打の数をゼロから数え直す（前の連打は持ち越さない）', () => {
  const battle = make();
  const [attacker, defender] = battle.fighters;
  // 1回目：速く連打して当たる
  runUntil(battle, mashInputs(5), (b) => b.fighters[1].struck !== null);
  assert.equal(attacker.action, A.recovery);
  // 戻りの最初のティックで1回だけ押して予約し、あとは何も押さない
  let secondStart = null;
  let reserved = false;
  const ticks = runUntil(
    battle,
    () => {
      if (!reserved) {
        reserved = true;
        return [input(1), NO_INPUT];
      }
      return [NO_INPUT, NO_INPUT];
    },
    (b) => {
      if (secondStart === null && b.fighters[0].action === A.windup) secondStart = b.elapsedMs;
      return b.fighters[1].hp <= playerStats().maxHp - PUNCH.damage * 2;
    },
  );
  assert.ok(ticks > 0);
  assert.ok(secondStart !== null, '予約で次のサイクルが始まった');
  assert.equal(defender.hp, playerStats().maxHp - PUNCH.damage * 2);
  assert.ok(battle.elapsedMs - secondStart >= PUNCH.slowestMs, '2回目は連打を持ち越さず、一番遅い速さで当たる');
});

/**
 * fighters[0] が interval ティックごとに押し、fighters[1] は何もしない入力を返す。
 * @param {number} interval 押す間隔
 * @returns {(tick: number) => [import('../js/rules/fighter.js').BattleInput, import('../js/rules/fighter.js').BattleInput]} 二人の入力
 */
function mashInputs(interval) {
  const mash = mashEvery(interval);
  return (tick) => [mash(tick), NO_INPUT];
}

test('パンチ：ダメージは速さによらず同じで、攻撃力が掛かる', () => {
  const slowBattle = make();
  runUntil(slowBattle, (tick) => [input(tick === 0 ? 1 : 0), NO_INPUT], (b) => b.fighters[1].struck !== null);
  const fastBattle = make();
  runUntil(fastBattle, mashInputs(5), (b) => b.fighters[1].struck !== null);
  assert.equal(slowBattle.fighters[1].hp, fastBattle.fighters[1].hp);
  assert.equal(fastBattle.fighters[1].hp, playerStats().maxHp - PUNCH.damage);

  const strong = make({ power0: 2 });
  runUntil(strong, mashInputs(5), (b) => b.fighters[1].struck !== null);
  assert.equal(strong.fighters[1].hp, playerStats().maxHp - Math.round(PUNCH.damage * 2));
});

test('同時の振りかぶり：片方だけ速く連打すると速い側が先に当たり、相手はのけぞる', () => {
  const battle = make();
  const [fast, slow] = battle.fighters;
  const mash = mashEvery(5);
  runUntil(
    battle,
    (tick) => [mash(tick), input(tick === 0 ? 1 : 0)],
    (b) => b.fighters[1].struck !== null,
  );
  assert.equal(slow.hp, playerStats().maxHp - PUNCH.damage);
  assert.equal(fast.hp, playerStats().maxHp);
  assert.equal(slow.action, A.flinch);
  assert.equal(slow.mashCount, 0);
  assert.equal(slow.actionLengthMs, BATTLE.flinchMs);
});

test('スタミナの効率：同じ数のパンチを当てるのに、速く連打した側のほうがスタミナを多く使う', () => {
  const threePunches = playerStats().maxHp - PUNCH.damage * 3;
  // 遅い側：待機のとき、と戻りに入った最初のティック（次のサイクルの予約）だけ押し、振りかぶりの間は押さない（1発につき始まりの1回だけ）
  const slowBattle = make();
  runUntil(
    slowBattle,
    () => {
      const self = slowBattle.fighters[0];
      const press = self.action === A.idle || (self.action === A.recovery && self.actionMs === 0);
      return [input(press ? 1 : 0), NO_INPUT];
    },
    (b) => b.fighters[1].hp <= threePunches,
  );
  const slowUsed = playerStats().maxStamina - slowBattle.fighters[0].stamina;
  assert.ok(Math.abs(slowUsed - 3 * PUNCH.baseCost) < 1e-9, '一番遅いパンチ1発のスタミナは baseCost だけ');

  // 速い側：振りかぶりの間に連打する
  const fastBattle = make();
  const mash = mashEvery(5);
  runUntil(fastBattle, (tick) => [mash(tick), NO_INPUT], (b) => b.fighters[1].hp <= threePunches);
  const fastUsed = playerStats().maxStamina - fastBattle.fighters[0].stamina;
  assert.ok(fastUsed > slowUsed, '速く連打したほうが同じダメージに使うスタミナが多い');
});

test('ガード：ずっとガードしている側は、相手が連打し続けても HP が減らない', () => {
  const battle = make();
  const [guarder, attacker] = battle.fighters;
  const mash = mashEvery(5);
  runUntil(
    battle,
    (tick) => [input(0, true), mash(tick)],
    () => guarder.struck !== null && attacker.stamina < playerStats().maxStamina - 20,
    () => assert.equal(guarder.hp, playerStats().maxHp),
  );
  assert.equal(guarder.struck.kind, 'guard');
  assert.equal(guarder.hp, playerStats().maxHp);
});

test('ガード：ガード中のスタミナの回復は、何も押していない側の guardRegenRatio 倍', () => {
  const battle = make({ stamina0: 50, stamina1: 50 });
  const [guarder, idler] = battle.fighters;
  for (let i = 0; i < 100; i++) stepBattle(battle, [input(0, true), NO_INPUT], DT);
  const guardGain = guarder.stamina - 50;
  const idleGain = idler.stamina - 50;
  assert.ok(idleGain > 0);
  assert.ok(Math.abs(guardGain - idleGain * BATTLE.guardRegenRatio) < 1e-9);
});

test('ガード：振りかぶりの途中でガードすると、パンチは出ず、払ったスタミナは戻らない', () => {
  const battle = make();
  const [attacker, defender] = battle.fighters;
  stepBattle(battle, [input(1), NO_INPUT], DT);
  assert.equal(attacker.action, A.windup);
  stepBattle(battle, [input(0, true), NO_INPUT], DT);
  assert.equal(attacker.action, A.guard);
  assert.equal(attacker.mashCount, 0);
  assert.ok(attacker.stamina < playerStats().maxStamina, '払った分は戻らない');
  for (let i = 0; i < 200; i++) stepBattle(battle, [input(0, true), NO_INPUT], DT);
  assert.equal(defender.hp, playerStats().maxHp);
  assert.equal(defender.struck, null);
});

test('息切れ：連打してスタミナが 0 になると息切れになる', () => {
  const battle = make();
  runUntil(battle, () => [input(1), NO_INPUT], (b) => b.fighters[0].action === A.winded);
  assert.equal(battle.fighters[0].stamina, 0);
});

test('息切れ：その間は殴ることもガードもできず（V を押していても）、受けたパンチで HP が減る', () => {
  const battle = make();
  const [winded, attacker] = battle.fighters;
  drainStamina(winded, 1000);
  assert.equal(winded.action, A.winded);
  runUntil(
    battle,
    (tick) => [input(3, true), input(tick === 0 ? 1 : 0)],
    (b) => b.fighters[0].struck !== null,
    (b) => {
      assert.equal(b.fighters[0].action, A.winded);
      assert.equal(b.fighters[0].mashCount, 0);
    },
  );
  assert.equal(winded.struck.kind, 'hit');
  assert.equal(winded.hp, playerStats().maxHp - PUNCH.damage);
  assert.equal(winded.action, A.winded);
  assert.equal(attacker.hp, playerStats().maxHp);
});

test('同じティックに二人のパンチが当たると、二人とも HP が減ってのけぞる', () => {
  const battle = make();
  runUntil(battle, (tick) => [input(tick === 0 ? 1 : 0), input(tick === 0 ? 1 : 0)], (b) => b.fighters[0].struck !== null);
  for (const fighter of battle.fighters) {
    assert.equal(fighter.hp, playerStats().maxHp - PUNCH.damage);
    assert.equal(fighter.action, A.flinch);
    assert.equal(fighter.struck.kind, 'hit');
  }
});

test('決着：HP 1 の相手にパンチが当たると負け。負けた側はダウン、勝った側は待機', () => {
  const battle = make({ hp1: 1 });
  runUntil(battle, (tick) => [input(tick === 0 ? 1 : 0), NO_INPUT], (b) => b.result !== null);
  assert.equal(battle.result.winner, 0);
  assert.equal(battle.result.reason, 'ko');
  assert.equal(battle.fighters[1].hp, 0);
  assert.equal(battle.fighters[1].action, A.down);
  assert.equal(battle.fighters[0].action, A.idle);
});

test('決着：何もしない二人は timeLimitMs で引き分け（timeUp）', () => {
  const battle = make({ timeLimitMs: 500 });
  let trueCount = 0;
  for (let i = 0; i < 100; i++) {
    if (stepBattle(battle, [NO_INPUT, NO_INPUT], DT)) trueCount++;
  }
  assert.equal(trueCount, 1);
  assert.equal(battle.result.winner, null);
  assert.equal(battle.result.reason, 'timeUp');
  assert.equal(battle.remainingMs, 0);
});

test('決着：HP 1 どうしが同じティックにパンチを当てると引き分け（doubleKo）', () => {
  const battle = make({ hp0: 1, hp1: 1 });
  runUntil(battle, (tick) => [input(tick === 0 ? 1 : 0), input(tick === 0 ? 1 : 0)], (b) => b.result !== null);
  assert.equal(battle.result.winner, null);
  assert.equal(battle.result.reason, 'doubleKo');
  assert.equal(battle.fighters[0].action, A.down);
  assert.equal(battle.fighters[1].action, A.down);
});

test('決着：決着したティックだけ true で、その後は状態が変わらない', () => {
  const battle = make({ hp1: 1 });
  let trueCount = 0;
  for (let i = 0; i < MAX_TICKS; i++) {
    if (stepBattle(battle, [input(i === 0 ? 1 : 0), NO_INPUT], DT)) trueCount++;
    if (battle.result !== null) break;
  }
  assert.equal(trueCount, 1);
  const snapshot = JSON.stringify(battle);
  assert.equal(stepBattle(battle, [input(5, true), input(3)], DT), false);
  assert.equal(JSON.stringify(battle), snapshot);
});

test('battleOutcome：決着前は null、決着後は勝敗と残りの HP・スタミナ', () => {
  const battle = make({ hp1: 1 });
  assert.equal(battleOutcome(battle), null);
  runUntil(battle, (tick) => [input(tick === 0 ? 1 : 0), NO_INPUT], (b) => b.result !== null);
  const outcome = battleOutcome(battle);
  assert.equal(outcome.winner, 0);
  assert.equal(outcome.reason, 'ko');
  assert.deepEqual(outcome.fighters, [
    { hp: battle.fighters[0].hp, stamina: battle.fighters[0].stamina },
    { hp: 0, stamina: battle.fighters[1].stamina },
  ]);
});

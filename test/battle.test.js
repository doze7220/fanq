/** 責務: 1試合の進行と決着（js/rules/battle.js）と、3つの攻撃の読み合いが成り立つことを確かめる。 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { FIGHTER_ACTIONS as A, NO_INPUT, drainStamina } from '../js/rules/fighter.js';
import { playerStats } from '../js/rules/fighterStats.js';
import { battleOutcome, createBattle, stepBattle } from '../js/rules/battle.js';
import { ATTACKS, BATTLE } from '../js/tuning.js';

/** テストの1ティックの長さ（ミリ秒）。 */
const DT = 1000 / 60;
/** 無限ループを避けるための、ティック数の上限。 */
const MAX_TICKS = 2000;

/**
 * 両者 playerStats の試合を作る。
 * @param {Object} [options] createBattle に渡す timeLimitMs と、二人の hp・stamina の上書き
 * @returns {import('../js/rules/battle.js').Battle} 試合
 */
function make(options = {}) {
  const { hp0, hp1, ...rest } = options;
  return createBattle({
    fighters: [{ stats: playerStats(), hp: hp0 }, { stats: playerStats(), hp: hp1 }],
    ...rest,
  });
}

/**
 * 押しているキーを作る。
 * @param {...string} keys 押しているキーの名前（'z'・'x'・'c'・'guard'）
 * @returns {import('../js/rules/fighter.js').BattleInput} 押しているキー
 */
function keys(...keys) {
  const input = { ...NO_INPUT };
  for (const key of keys) input[key] = true;
  return input;
}

/**
 * 条件が真になるまで1ティックずつ進める（条件は進める前と後の試合を見る）。
 * @param {import('../js/rules/battle.js').Battle} battle 試合
 * @param {(tick: number) => [import('../js/rules/fighter.js').BattleInput, import('../js/rules/fighter.js').BattleInput]} inputsAt そのティックの二人のキー
 * @param {(battle: import('../js/rules/battle.js').Battle) => boolean} done 終わりの条件（進めた後に判定する）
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

test('読み合い：ガードを続ける相手に Z を押し続けると、相手が息切れになる（HP は減らない）', () => {
  const battle = make();
  const guarder = battle.fighters[0];
  runUntil(
    battle,
    () => [keys('guard'), keys('z')],
    (b) => b.fighters[0].action === A.winded,
    (b) => assert.equal(b.fighters[0].hp, playerStats().maxHp),
  );
  assert.equal(guarder.hp, playerStats().maxHp);
});

for (const heavy of ['x', 'c']) {
  test(`読み合い：Z を押し続ける相手に ${heavy.toUpperCase()} を出すと、出が止まらずに当たり、Z 側が怯む`, () => {
    const battle = make();
    const [self, zUser] = battle.fighters;
    let selfStruck = null;
    runUntil(
      battle,
      () => [keys(heavy), keys('z')],
      (b) => b.fighters[1].struck !== null,
      () => {
        assert.notEqual(self.action === A.flinch, true);
        if (self.struck !== null) selfStruck = { ...self.struck };
      },
    );
    // 出の途中で相手の Z が実際に当たっていた（それでも怯まなかった）
    assert.equal(selfStruck?.kind, 'hit');
    assert.equal(selfStruck?.attack, 'z');
    assert.equal(zUser.struck.attack, heavy);
    assert.equal(zUser.hp, playerStats().maxHp - ATTACKS[heavy].damage);
    assert.equal(zUser.action, A.flinch);
    assert.equal(zUser.actionLengthMs, BATTLE.flinchMs[ATTACKS[heavy].flinchLevel]);
  });
}

test('読み合い：X を押し続ける相手に C を出すと、C の出が X で止まらずに当たり、X 側が強く怯む', () => {
  const battle = make();
  const [self, xUser] = battle.fighters;
  let selfStruck = null;
  runUntil(
    battle,
    () => [keys('c'), keys('x')],
    (b) => b.fighters[1].struck !== null,
    () => {
      assert.notEqual(self.action === A.flinch, true);
      if (self.struck !== null) selfStruck = { ...self.struck };
    },
  );
  // 出の途中で相手の X が実際に当たっていた（それでも怯まなかった）
  assert.equal(selfStruck?.kind, 'hit');
  assert.equal(selfStruck?.attack, 'x');
  assert.equal(xUser.struck.attack, 'c');
  assert.equal(xUser.hp, playerStats().maxHp - ATTACKS.c.damage);
  assert.equal(xUser.action, A.flinch);
  assert.equal(xUser.actionLengthMs, BATTLE.flinchMs[ATTACKS.c.flinchLevel]);
});

for (const attack of ['x', 'c']) {
  for (const counter of ['z', 'x']) {
    test(`読み合い：${attack.toUpperCase()} をガードして、ガードを離して ${counter.toUpperCase()} を押すと、相手の硬直の間に当たる`, () => {
      const battle = make();
      const [self, enemy] = battle.fighters;
      // 相手は最初のティックだけ攻撃のキーを押す（1回だけ出す）
      let guarded = false;
      let before = null;
      const hpBefore = playerStats().maxHp;
      runUntil(
        battle,
        (tick) => [guarded ? keys(counter) : keys('guard'), tick === 0 ? keys(attack) : NO_INPUT],
        (b) => {
          if (!guarded) {
            guarded = b.fighters[0].struck !== null && b.fighters[0].struck.kind === 'guard';
            return false;
          }
          return b.fighters[1].struck !== null;
        },
        (b) => {
          if (b.fighters[1].struck === null) before = b.fighters[1].action;
        },
      );
      assert.equal(enemy.struck.attack, counter);
      assert.equal(enemy.struck.kind, 'hit');
      assert.equal(enemy.hp, hpBefore - ATTACKS[counter].damage);
      assert.equal(self.hp, hpBefore);
      assert.ok(before === A.stun, '反撃が当たる直前、相手は硬直中');
    });
  }
}

test('息切れ中の相手は、ガードを押し続けていてもガードにならず、攻撃がヒットになる', () => {
  const battle = make();
  const [winded, attacker] = battle.fighters;
  drainStamina(winded, 1000);
  assert.equal(winded.action, A.winded);
  runUntil(
    battle,
    (tick) => [keys('guard'), tick === 0 ? keys('z') : NO_INPUT],
    (b) => b.fighters[0].struck !== null,
  );
  assert.equal(winded.struck.kind, 'hit');
  assert.equal(winded.hp, playerStats().maxHp - ATTACKS.z.damage);
  assert.equal(winded.action, A.winded);
  assert.equal(attacker.hp, playerStats().maxHp);
});

test('決着：HP 1 の相手に Z が当たると負け。負けた側はダウン、勝った側は待機', () => {
  const battle = make({ hp1: 1 });
  runUntil(battle, () => [keys('z'), NO_INPUT], (b) => b.result !== null);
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

test('決着：HP 1 どうしが同じティックに Z を出すと引き分け（doubleKo）', () => {
  const battle = make({ hp0: 1, hp1: 1 });
  runUntil(battle, () => [keys('z'), keys('z')], (b) => b.result !== null);
  assert.equal(battle.result.winner, null);
  assert.equal(battle.result.reason, 'doubleKo');
  assert.equal(battle.fighters[0].action, A.down);
  assert.equal(battle.fighters[1].action, A.down);
});

test('決着：決着したティックだけ true で、その後は状態が変わらない', () => {
  const battle = make({ hp1: 1 });
  let trueCount = 0;
  for (let i = 0; i < 100; i++) {
    if (stepBattle(battle, [keys('z'), NO_INPUT], DT)) trueCount++;
    if (battle.result !== null) break;
  }
  assert.equal(trueCount, 1);
  const snapshot = JSON.stringify(battle);
  assert.equal(stepBattle(battle, [keys('z', 'x'), keys('c')], DT), false);
  assert.equal(JSON.stringify(battle), snapshot);
});

test('battleOutcome：決着前は null、決着後は勝敗と残りの HP・スタミナ', () => {
  const battle = make({ hp1: 1 });
  assert.equal(battleOutcome(battle), null);
  runUntil(battle, () => [keys('z'), NO_INPUT], (b) => b.result !== null);
  const outcome = battleOutcome(battle);
  assert.equal(outcome.winner, 0);
  assert.equal(outcome.reason, 'ko');
  assert.deepEqual(outcome.fighters, [
    { hp: battle.fighters[0].hp, stamina: battle.fighters[0].stamina },
    { hp: 0, stamina: battle.fighters[1].stamina },
  ]);
});

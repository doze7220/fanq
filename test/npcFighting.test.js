/** 責務: NPC の戦い方（js/rules/npcFighting.js）の幅・押しているキーの形・反応・スタミナの扱い・再現性を確かめる。 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { rollNpcStyle, createNpcBrain, npcBattleInput } from '../js/rules/npcFighting.js';
import { createFighter, setAction, advanceFighter, FIGHTER_ACTIONS } from '../js/rules/fighter.js';
import { createRng } from '../js/rules/rng.js';
import { ATTACKS, NPC_STYLE } from '../js/tuning.js';

/** テストの1ティックの長さ（ミリ秒）。 */
const DT = 10;
/** テストで使う、能力値の組。 */
const STATS = { maxHp: 100, power: 1, maxStamina: 100 };

/**
 * 癖が何も押さない（rest だけ）で、反応だけを指定した戦い方を作る。
 * @param {object} [over] 上書きする項目
 * @returns {object} NpcStyle
 */
function quietStyle(over = {}) {
  return {
    weights: { z: 0, x: 0, c: 0, guard: 0, rest: 1 },
    react: { guardVsWindup: 0, zVsGuard: 0, counterVsZ: 0 },
    heavyCounterRatio: 0,
    reactDelayMs: 100,
    thinkMs: 500,
    ...over,
  };
}

/**
 * 相手を、ある動きにして返す。
 * @param {string} action 動き
 * @param {string|null} attack 攻撃の名前
 * @returns {object} Fighter
 */
function opponentIn(action, attack) {
  const opponent = createFighter({ stats: STATS });
  const length = action === FIGHTER_ACTIONS.startup ? ATTACKS[attack].startupMs : null;
  setAction(opponent, action, length, attack);
  return opponent;
}

/**
 * 何も押していない形か。
 * @param {object} input BattleInput
 * @returns {boolean} すべて偽なら true
 */
function isNone(input) {
  return !input.z && !input.x && !input.c && !input.guard;
}

test('rollNpcStyle はいくつもの種で NPC_STYLE の幅に収まる', () => {
  for (let seed = 0; seed < 500; seed++) {
    const style = rollNpcStyle(createRng(seed));
    for (const key of Object.keys(NPC_STYLE.weights)) {
      const { min, max } = NPC_STYLE.weights[key];
      assert.ok(style.weights[key] >= min && style.weights[key] < max, `weights.${key}`);
    }
    for (const key of Object.keys(NPC_STYLE.react)) {
      const { min, max } = NPC_STYLE.react[key];
      assert.ok(style.react[key] >= min && style.react[key] < max, `react.${key}`);
    }
    for (const key of ['heavyCounterRatio', 'reactDelayMs', 'thinkMs']) {
      const { min, max } = NPC_STYLE[key];
      assert.ok(style[key] >= min && style[key] < max, key);
    }
  }
});

test('npcBattleInput の戻り値はいつも4つの boolean', () => {
  const states = [
    opponentIn(FIGHTER_ACTIONS.idle, null),
    opponentIn(FIGHTER_ACTIONS.guard, null),
    opponentIn(FIGHTER_ACTIONS.startup, 'z'),
    opponentIn(FIGHTER_ACTIONS.startup, 'c'),
  ];
  for (let seed = 0; seed < 50; seed++) {
    const rng = createRng(seed);
    const brain = createNpcBrain(rollNpcStyle(rng), rng);
    const self = createFighter({ stats: STATS });
    for (let i = 0; i < 200; i++) {
      const input = npcBattleInput(brain, self, states[Math.floor(i / 7) % states.length], DT);
      assert.deepEqual(Object.keys(input).sort(), ['c', 'guard', 'x', 'z']);
      for (const key of Object.keys(input)) assert.equal(typeof input[key], 'boolean');
    }
  }
});

test('guardVsWindup が 1 なら、相手が C の出を始めると遅れの後にガードを押し、C の出が終わるまで続ける', () => {
  const style = quietStyle({ react: { guardVsWindup: 1, zVsGuard: 0, counterVsZ: 0 }, reactDelayMs: 100 });
  const brain = createNpcBrain(style, createRng(1));
  const self = createFighter({ stats: STATS });
  const opponent = createFighter({ stats: STATS });
  for (let i = 0; i < 5; i++) assert.ok(isNone(npcBattleInput(brain, self, opponent, DT)), '相手が動かない間は押さない');
  setAction(opponent, FIGHTER_ACTIONS.startup, ATTACKS.c.startupMs, 'c');
  const pressed = [];
  let ticksInStartup = 0;
  while (opponent.action === FIGHTER_ACTIONS.startup) {
    pressed.push(npcBattleInput(brain, self, opponent, DT).guard);
    advanceFighter(opponent, DT);
    ticksInStartup++;
  }
  const first = pressed.indexOf(true);
  assert.equal(first + 1, style.reactDelayMs / DT, '遅れの時間のあとに押し始める');
  assert.ok(first > 0, '見てすぐには押さない');
  for (let i = first; i < ticksInStartup; i++) assert.equal(pressed[i], true, `ガードを続ける ${i}`);
  assert.ok(isNone(npcBattleInput(brain, self, opponent, DT)), 'C の出が終わればガードをやめる');
});

test('zVsGuard が 1 なら、相手がガードを始めた後に Z を押す', () => {
  const style = quietStyle({ react: { guardVsWindup: 0, zVsGuard: 1, counterVsZ: 0 }, reactDelayMs: 100 });
  const brain = createNpcBrain(style, createRng(2));
  const self = createFighter({ stats: STATS });
  const opponent = createFighter({ stats: STATS });
  for (let i = 0; i < 3; i++) assert.ok(isNone(npcBattleInput(brain, self, opponent, DT)));
  setAction(opponent, FIGHTER_ACTIONS.guard, null, null);
  const zs = [];
  for (let i = 0; i < 40; i++) zs.push(npcBattleInput(brain, self, opponent, DT).z);
  assert.equal(zs.indexOf(true) + 1, style.reactDelayMs / DT, '遅れの後に Z を押す');
  assert.ok(zs.filter(Boolean).length > 0 && zs.filter(Boolean).length <= Math.ceil(NPC_STYLE.reactHoldMs / DT) + 1, '押し続けるのは短い間だけ');
  assert.equal(zs[zs.length - 1], false);
});

test('counterVsZ が 1 で heavyCounterRatio が 0 なら、相手が Z の出を始めた後に X を押す（C は押さない）', () => {
  const style = quietStyle({ react: { guardVsWindup: 0, zVsGuard: 0, counterVsZ: 1 }, heavyCounterRatio: 0 });
  const brain = createNpcBrain(style, createRng(3));
  const self = createFighter({ stats: STATS });
  const opponent = createFighter({ stats: STATS });
  assert.ok(isNone(npcBattleInput(brain, self, opponent, DT)));
  setAction(opponent, FIGHTER_ACTIONS.startup, ATTACKS.z.startupMs, 'z');
  let sawX = false;
  for (let i = 0; i < 40; i++) {
    const input = npcBattleInput(brain, self, opponent, DT);
    assert.equal(input.c, false);
    assert.equal(input.z, false);
    if (input.x) sawX = true;
  }
  assert.ok(sawX, 'X を押した');
});

test('counterVsZ が 1 で heavyCounterRatio が 1 なら、相手が Z の出を始めた後に C を押す', () => {
  const style = quietStyle({ react: { guardVsWindup: 0, zVsGuard: 0, counterVsZ: 1 }, heavyCounterRatio: 1 });
  const brain = createNpcBrain(style, createRng(4));
  const self = createFighter({ stats: STATS });
  const opponent = opponentIn(FIGHTER_ACTIONS.startup, 'z');
  let sawC = false;
  for (let i = 0; i < 40; i++) {
    const input = npcBattleInput(brain, self, opponent, DT);
    assert.equal(input.x, false);
    if (input.c) sawC = true;
  }
  assert.ok(sawC, 'C を押した');
});

test('Z への反撃は C のスタミナが足りなければ X、X も足りなければ押さない', () => {
  const style = quietStyle({ react: { guardVsWindup: 0, zVsGuard: 0, counterVsZ: 1 }, heavyCounterRatio: 1 });
  const run = (stamina) => {
    const brain = createNpcBrain(style, createRng(5));
    const self = createFighter({ stats: STATS, stamina });
    const opponent = opponentIn(FIGHTER_ACTIONS.startup, 'z');
    const seen = { x: false, c: false };
    for (let i = 0; i < 40; i++) {
      const input = npcBattleInput(brain, self, opponent, DT);
      if (input.x) seen.x = true;
      if (input.c) seen.c = true;
    }
    return seen;
  };
  assert.deepEqual(run(ATTACKS.c.cost), { x: false, c: true });
  assert.deepEqual(run(ATTACKS.c.cost - 1), { x: true, c: false });
  assert.deepEqual(run(ATTACKS.x.cost - 1), { x: false, c: false });
});

test('反応のしやすさが 0 なら、相手の手を見ても反応しない', () => {
  const style = quietStyle({ react: { guardVsWindup: 0, zVsGuard: 0, counterVsZ: 0 } });
  const opponents = [
    opponentIn(FIGHTER_ACTIONS.startup, 'c'),
    opponentIn(FIGHTER_ACTIONS.guard, null),
    opponentIn(FIGHTER_ACTIONS.startup, 'z'),
  ];
  for (const opponent of opponents) {
    const brain = createNpcBrain(style, createRng(6));
    const self = createFighter({ stats: STATS });
    for (let i = 0; i < 60; i++) {
      assert.ok(isNone(npcBattleInput(brain, self, opponent, DT)), `${opponent.action}/${opponent.attack}`);
    }
  }
});

test('癖で選んだ攻撃はスタミナが足りるあいだだけ押し、足りなくなったら押し続けない', () => {
  const style = quietStyle({ weights: { z: 1, x: 0, c: 0, guard: 0, rest: 0 }, thinkMs: 1000 });
  const brain = createNpcBrain(style, createRng(7));
  const self = createFighter({ stats: STATS });
  const opponent = createFighter({ stats: STATS });
  assert.equal(npcBattleInput(brain, self, opponent, DT).z, true, '足りるあいだは押す');
  assert.equal(npcBattleInput(brain, self, opponent, DT).z, true);
  self.stamina = ATTACKS.z.cost - 1;
  assert.ok(isNone(npcBattleInput(brain, self, opponent, DT)), '足りなくなったら押さない');
  self.stamina = ATTACKS.z.cost;
  assert.equal(npcBattleInput(brain, self, opponent, DT).z, true, '足りれば同じ押し方に戻る');
});

test('癖を選ぶときにスタミナが足りない攻撃は何も押さない（rest）になる', () => {
  const style = quietStyle({ weights: { z: 0, x: 0, c: 1, guard: 0, rest: 0 }, thinkMs: 1000 });
  const brain = createNpcBrain(style, createRng(8));
  const self = createFighter({ stats: STATS, stamina: ATTACKS.c.cost - 1 });
  const opponent = createFighter({ stats: STATS });
  for (let i = 0; i < 20; i++) assert.ok(isNone(npcBattleInput(brain, self, opponent, DT)));
  assert.equal(brain.habit.keys, 'rest');
});

test('guard の重みだけなら、癖でガードを押し続ける', () => {
  const style = quietStyle({ weights: { z: 0, x: 0, c: 0, guard: 1, rest: 0 }, thinkMs: 100 });
  const brain = createNpcBrain(style, createRng(9));
  const self = createFighter({ stats: STATS });
  const opponent = createFighter({ stats: STATS });
  for (let i = 0; i < 30; i++) assert.equal(npcBattleInput(brain, self, opponent, DT).guard, true);
});

test('同じ種・同じ相手の動きなら同じ押し方になり、押し方は一様ではない', () => {
  const opponents = [
    opponentIn(FIGHTER_ACTIONS.idle, null),
    opponentIn(FIGHTER_ACTIONS.guard, null),
    opponentIn(FIGHTER_ACTIONS.startup, 'z'),
    opponentIn(FIGHTER_ACTIONS.startup, 'c'),
  ];
  const run = (seed) => {
    const rng = createRng(seed);
    const brain = createNpcBrain(rollNpcStyle(rng), rng);
    const self = createFighter({ stats: STATS });
    const inputs = [];
    for (let i = 0; i < 600; i++) inputs.push(npcBattleInput(brain, self, opponents[Math.floor(i / 9) % opponents.length], DT));
    return inputs;
  };
  assert.deepEqual(run(11), run(11));
  const inputs = run(11);
  assert.ok(inputs.some((input) => !isNone(input)), '何かは押す');
  assert.ok(inputs.some((input) => isNone(input)), '何も押さないときもある');
});

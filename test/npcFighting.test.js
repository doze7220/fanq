/** 責務: NPC の戦い方（js/rules/npcFighting.js）の幅・そのティックの入力の形・連打の波・ガードのしやすさ・再現性を確かめる。 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { rollNpcStyle, createNpcBrain, npcMashPerSec, npcBattleInput } from '../js/rules/npcFighting.js';
import { createFighter, setAction, FIGHTER_ACTIONS } from '../js/rules/fighter.js';
import { createRng } from '../js/rules/rng.js';
import { NPC_STYLE } from '../js/tuning.js';

/** テストの1ティックの長さ（ミリ秒）。 */
const DT = 10;
/** テストで使う、能力値の組。 */
const STATS = { maxHp: 100, power: 1, maxStamina: 100 };
/**
 * rollNpcStyle が引く幅の項目名（NPC_STYLE の幅の鍵）。
 * @type {readonly string[]}
 */
const SPAN_KEYS = Object.freeze(['peakPerSec', 'troughRatio', 'periodMs', 'jitter', 'guardCalm', 'guardTired', 'guardVsMash', 'tiredRatio']);

/**
 * ガードしない（確率がすべて 0）で、乱れのない戦い方を作る。
 * @param {object} [over] 上書きする項目
 * @returns {object} NpcStyle
 */
function plainStyle(over = {}) {
  return {
    peakPerSec: 6,
    troughRatio: 0.2,
    periodMs: 4000,
    jitter: 0,
    guardCalm: 0,
    guardTired: 0,
    guardVsMash: 0,
    tiredRatio: 0.3,
    ...over,
  };
}

/**
 * 振りかぶりの途中の相手を作る。
 * @param {number} mashCount このサイクルで押した回数
 * @returns {object} Fighter
 */
function windupOpponent(mashCount) {
  const opponent = createFighter({ stats: STATS });
  setAction(opponent, FIGHTER_ACTIONS.windup, null);
  opponent.mashCount = mashCount;
  return opponent;
}

/**
 * 同じ戦い方・同じ種で多くのティックを進め、ガードを押したティックの割合を返す。
 * @param {object} style 戦い方
 * @param {object} self 自分
 * @param {object} opponent 相手
 * @returns {number} ガードを押したティックの割合（0〜1）
 */
function guardRate(style, self, opponent) {
  const brain = createNpcBrain(style, createRng(42));
  const ticks = 20000;
  let guards = 0;
  for (let i = 0; i < ticks; i++) {
    if (npcBattleInput(brain, self, opponent, DT).guard) guards++;
  }
  return guards / ticks;
}

test('rollNpcStyle はいくつもの種で NPC_STYLE の幅に収まる（8つの項目）', () => {
  for (let seed = 0; seed < 500; seed++) {
    const style = rollNpcStyle(createRng(seed));
    assert.deepEqual(Object.keys(style).sort(), [...SPAN_KEYS].sort());
    for (const key of SPAN_KEYS) {
      const { min, max } = NPC_STYLE[key];
      assert.ok(style[key] >= min && style[key] < max, key);
    }
  }
});

test('同じ種なら同じ戦い方になる', () => {
  assert.deepEqual(rollNpcStyle(createRng(5)), rollNpcStyle(createRng(5)));
  assert.notDeepEqual(rollNpcStyle(createRng(5)), rollNpcStyle(createRng(6)));
});

test('npcBattleInput の戻り値はいつも { presses: 0 以上の整数, guard: boolean }', () => {
  const opponents = [
    createFighter({ stats: STATS }),
    windupOpponent(0),
    windupOpponent(3),
  ];
  for (let seed = 0; seed < 50; seed++) {
    const rng = createRng(seed);
    const brain = createNpcBrain(rollNpcStyle(rng), rng);
    const self = createFighter({ stats: STATS });
    for (let i = 0; i < 300; i++) {
      const input = npcBattleInput(brain, self, opponents[Math.floor(i / 7) % opponents.length], DT);
      assert.deepEqual(Object.keys(input).sort(), ['guard', 'presses']);
      assert.ok(Number.isInteger(input.presses) && input.presses >= 0);
      assert.equal(typeof input.guard, 'boolean');
    }
  }
});

test('連打の速さに波がある（最小が peakPerSec × troughRatio、最大が peakPerSec に近く、速いときのほうが押した回数が多い）', () => {
  const style = plainStyle();
  const brain = createNpcBrain(style, createRng(3));
  const self = createFighter({ stats: STATS });
  const opponent = createFighter({ stats: STATS });
  const trough = style.peakPerSec * style.troughRatio;
  const mid = (trough + style.peakPerSec) / 2;
  let min = Infinity;
  let max = -Infinity;
  const fast = { presses: 0, ticks: 0 };
  const slow = { presses: 0, ticks: 0 };
  for (let t = 0; t < style.periodMs; t += DT) {
    const input = npcBattleInput(brain, self, opponent, DT);
    const perSec = npcMashPerSec(brain);
    min = Math.min(min, perSec);
    max = Math.max(max, perSec);
    const bucket = perSec > mid ? fast : slow;
    bucket.presses += input.presses;
    bucket.ticks++;
  }
  assert.ok(Math.abs(min - trough) < 0.01, `最小 ${min}`);
  assert.ok(Math.abs(max - style.peakPerSec) < 0.01, `最大 ${max}`);
  assert.ok(fast.ticks > 0 && slow.ticks > 0);
  assert.ok(fast.presses / fast.ticks > slow.presses / slow.ticks, '速いときの窓のほうが多く押す');
});

test('ガードしない戦い方は guard を押さない', () => {
  const brain = createNpcBrain(plainStyle(), createRng(4));
  const self = createFighter({ stats: STATS, stamina: 1 });
  const opponent = windupOpponent(5);
  for (let i = 0; i < 2000; i++) assert.equal(npcBattleInput(brain, self, opponent, DT).guard, false);
});

test('ガードを押したティックの presses は 0（押した分は捨てる）', () => {
  const brain = createNpcBrain(plainStyle({ guardCalm: 1 }), createRng(5));
  const self = createFighter({ stats: STATS });
  const opponent = createFighter({ stats: STATS });
  for (let i = 0; i < 500; i++) assert.deepEqual(npcBattleInput(brain, self, opponent, DT), { presses: 0, guard: true });
});

test('スタミナが tiredRatio を下回るときのほうが、満タンのときよりガードしやすい', () => {
  const style = plainStyle({ guardCalm: 0.05, guardTired: 0.8, guardVsMash: 0.05, tiredRatio: 0.3 });
  const opponent = createFighter({ stats: STATS });
  const full = guardRate(style, createFighter({ stats: STATS }), opponent);
  const tired = guardRate(style, createFighter({ stats: STATS, stamina: 10 }), opponent);
  assert.ok(tired > full, `tired ${tired} full ${full}`);
});

test('相手が振りかぶりで mashCount >= mashAlertPresses のときのほうが、相手が待機のときよりガードしやすい', () => {
  const style = plainStyle({ guardCalm: 0.05, guardTired: 0.05, guardVsMash: 0.6 });
  const self = createFighter({ stats: STATS });
  const idle = guardRate(style, self, createFighter({ stats: STATS }));
  const alert = guardRate(style, self, windupOpponent(NPC_STYLE.mashAlertPresses));
  assert.ok(alert > idle, `alert ${alert} idle ${idle}`);
});

test('同じ種・同じ相手の状態なら同じ押し方になり、押し方は一様ではない', () => {
  const opponents = [createFighter({ stats: STATS }), windupOpponent(2)];
  const run = (seed) => {
    const rng = createRng(seed);
    const brain = createNpcBrain(rollNpcStyle(rng), rng);
    const self = createFighter({ stats: STATS });
    const inputs = [];
    for (let i = 0; i < 1000; i++) inputs.push(npcBattleInput(brain, self, opponents[Math.floor(i / 9) % opponents.length], DT));
    return inputs;
  };
  assert.deepEqual(run(11), run(11));
  const inputs = run(11);
  assert.ok(inputs.some((input) => input.presses > 0), '押すときがある');
  assert.ok(inputs.some((input) => input.presses === 0), '押さないティックもある');
});

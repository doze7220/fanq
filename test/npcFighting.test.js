/** 責務: NPC の戦い方（js/rules/npcFighting.js）の幅・そのティックの入力の形・届く距離ごとの手の出し方・下がり方・再現性を確かめる。 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { rollNpcStyle, createNpcBrain, npcBattleInput } from '../js/rules/npcFighting.js';
import { createFighter, PUNCH_KINDS } from '../js/rules/fighter.js';
import { inReach } from '../js/rules/battleHit.js';
import { createRng } from '../js/rules/rng.js';
import { NPC_STYLE, PUNCH, BATTLE } from '../js/tuning.js';

/** テストの1ティックの長さ（ミリ秒）。 */
const DT = 10;
/** テストで使う、能力値の組。 */
const STATS = { maxHp: 100, power: 1 };
/** 自分の足元の x（テストの置き場所の基準。ドット）。 */
const SELF_X = 50;
/**
 * rollNpcStyle が引く幅の項目名（NPC_STYLE の幅の鍵）。
 * @type {readonly string[]}
 */
const SPAN_KEYS = Object.freeze(['thinkMs', 'punchChance', 'straightChance', 'retreatChance', 'retreatMs']);

/**
 * 自分（右向き）と相手（左向き）を、体と体の間が gap になる位置に作る。
 * @param {number} gap 体と体の間（ドット）
 * @returns {{ self: object, opponent: object }} 二人の Fighter
 */
function pair(gap) {
  const self = createFighter({ stats: STATS }, SELF_X, 1);
  const opponent = createFighter({ stats: STATS }, SELF_X + 2 * BATTLE.bodyHalfWidth + gap, -1);
  return { self, opponent };
}

/**
 * 考える間が短く、確率を指定できる戦い方を作る（既定はパンチも下がりもしない）。
 * @param {object} [over] 上書きする項目
 * @returns {object} NpcStyle
 */
function plainStyle(over = {}) {
  return { thinkMs: 50, punchChance: 0, straightChance: 0, retreatChance: 0, retreatMs: 100, ...over };
}

/**
 * 戦い方で、同じ距離・同じ種のまま ticks 回ティックを回し、入力の並びを返す。
 * @param {object} style 戦い方
 * @param {number} gap 体と体の間（ドット）
 * @param {number} ticks ティック数
 * @param {number} [seed] 乱数の種
 * @returns {object[]} 入力の並び
 */
function run(style, gap, ticks, seed = 1) {
  const brain = createNpcBrain(style, createRng(seed));
  const { self, opponent } = pair(gap);
  const inputs = [];
  for (let i = 0; i < ticks; i++) inputs.push(npcBattleInput(brain, self, opponent, DT));
  return inputs;
}

test('rollNpcStyle はいくつもの種で NPC_STYLE の幅に収まる（5つの項目）', () => {
  for (let seed = 0; seed < 500; seed++) {
    const style = rollNpcStyle(createRng(seed));
    assert.deepEqual(Object.keys(style).sort(), [...SPAN_KEYS].sort());
    for (const key of SPAN_KEYS) {
      const { min, max } = NPC_STYLE[key];
      assert.ok(style[key] >= min && style[key] < max, key);
    }
  }
});

test('同じ種なら同じ戦い方になり、違う種なら違う', () => {
  assert.deepEqual(rollNpcStyle(createRng(5)), rollNpcStyle(createRng(5)));
  assert.notDeepEqual(rollNpcStyle(createRng(5)), rollNpcStyle(createRng(6)));
});

test('createNpcBrain は下がっておらず、最初の考える間は thinkMs のばらつきの幅に収まり、乱数を1回だけ引く', () => {
  const style = plainStyle({ thinkMs: 500 });
  const rng = createRng(9);
  const brain = createNpcBrain(style, rng);
  assert.equal(brain.retreatLeftMs, 0);
  assert.ok(brain.untilThinkMs >= style.thinkMs * (1 - NPC_STYLE.thinkJitter));
  assert.ok(brain.untilThinkMs <= style.thinkMs * (1 + NPC_STYLE.thinkJitter));
  const r = createRng(9).next();
  assert.equal(brain.untilThinkMs, style.thinkMs * (1 + NPC_STYLE.thinkJitter * (2 * r - 1)));
  const next = createRng(9);
  next.next();
  assert.equal(rng.next(), next.next());
});

test('npcBattleInput の戻り値はいつも { move: -1|0|1, punch: null|jab|straight } で、毎回新しいオブジェクト', () => {
  const gaps = [0, PUNCH.jab.reach, PUNCH.straight.reach, PUNCH.straight.reach + 10];
  for (let seed = 0; seed < 30; seed++) {
    const rng = createRng(seed);
    const brain = createNpcBrain(rollNpcStyle(rng), rng);
    let previous = null;
    for (let i = 0; i < 300; i++) {
      const { self, opponent } = pair(gaps[Math.floor(i / 11) % gaps.length]);
      const input = npcBattleInput(brain, self, opponent, DT);
      assert.deepEqual(Object.keys(input).sort(), ['move', 'punch']);
      assert.ok([-1, 0, 1].includes(input.move));
      assert.ok(input.punch === null || input.punch === PUNCH_KINDS.jab || input.punch === PUNCH_KINDS.straight);
      assert.notEqual(input, previous);
      previous = input;
    }
  }
});

test('ストレートの届く距離より遠いときは、パンチを出さず前へ歩く（下がっていない間）', () => {
  const gap = PUNCH.straight.reach + 1;
  const { self, opponent } = pair(gap);
  assert.equal(inReach(self, opponent, PUNCH_KINDS.straight), false);
  const inputs = run(plainStyle({ punchChance: 1 }), gap, 500);
  for (const input of inputs) assert.deepEqual(input, { move: 1, punch: null });
});

test('ジャブの届かない距離で出すパンチはストレートだけで、パンチは実際に出る', () => {
  const gap = PUNCH.jab.reach + 1;
  assert.ok(gap <= PUNCH.straight.reach);
  const { self, opponent } = pair(gap);
  assert.equal(inReach(self, opponent, PUNCH_KINDS.jab), false);
  assert.equal(inReach(self, opponent, PUNCH_KINDS.straight), true);
  // straightChance が 0 でもジャブにならず、1 でもストレート。
  for (const straightChance of [0, 1]) {
    const punches = run(plainStyle({ punchChance: 1, straightChance }), gap, 500)
      .map((input) => input.punch)
      .filter((punch) => punch !== null);
    assert.ok(punches.length > 0, '出すときがある');
    assert.ok(punches.every((punch) => punch === PUNCH_KINDS.straight));
  }
});

test('ジャブの届く距離では前へ歩かず（move が 1 にならない）、体がぶつかった距離でも同じ', () => {
  for (const gap of [PUNCH.jab.reach, 0]) {
    const { self, opponent } = pair(gap);
    assert.equal(inReach(self, opponent, PUNCH_KINDS.jab), true);
    for (const seed of [1, 2, 3]) {
      const inputs = run(plainStyle({ punchChance: 0.5, straightChance: 0.5, retreatChance: 0.2 }), gap, 500, seed);
      assert.ok(inputs.every((input) => input.move !== 1), `gap ${gap}`);
      assert.ok(inputs.some((input) => input.move === 0), '止まっているときがある');
    }
  }
});

test('届く距離でいくつもティックを回すと、パンチを出すティックも出さないティックもあり、ジャブもストレートも出る', () => {
  const inputs = run(plainStyle({ punchChance: 0.5, straightChance: 0.5 }), 0, 2000);
  assert.ok(inputs.some((input) => input.punch !== null));
  assert.ok(inputs.some((input) => input.punch === null));
  assert.ok(inputs.some((input) => input.punch === PUNCH_KINDS.jab));
  assert.ok(inputs.some((input) => input.punch === PUNCH_KINDS.straight));
});

test('punchChance が 0 ならパンチを出さず、1 なら考えるたびに出す', () => {
  assert.ok(run(plainStyle({ punchChance: 0 }), 0, 1000).every((input) => input.punch === null));
  const brain = createNpcBrain(plainStyle({ punchChance: 1, straightChance: 1 }), createRng(2));
  const { self, opponent } = pair(0);
  let punches = 0;
  for (let i = 0; i < 1000; i++) {
    const before = brain.untilThinkMs - DT;
    const input = npcBattleInput(brain, self, opponent, DT);
    if (before <= 0) assert.equal(input.punch, PUNCH_KINDS.straight, '考えたティックには必ず出す');
    else assert.equal(input.punch, null, '考えないティックには出さない');
    if (input.punch !== null) punches++;
  }
  assert.ok(punches > 0);
});

test('下がり始めると retreatMs の間 move は -1 で、そのティックにパンチは出さず、終われば止まる', () => {
  const style = plainStyle({ retreatChance: 1, punchChance: 1, retreatMs: 100, thinkMs: 5000 });
  const brain = createNpcBrain(style, createRng(4));
  const { self, opponent } = pair(0);
  brain.untilThinkMs = DT; // 次のティックで考える。
  const first = npcBattleInput(brain, self, opponent, DT);
  assert.deepEqual(first, { move: -1, punch: null });
  assert.equal(brain.retreatLeftMs, style.retreatMs);
  const ticks = style.retreatMs / DT;
  for (let i = 1; i < ticks; i++) assert.equal(npcBattleInput(brain, self, opponent, DT).move, -1, `${i} 回目`);
  assert.deepEqual(npcBattleInput(brain, self, opponent, DT), { move: 0, punch: null });
});

test('遠くにいても下がり始めたら下がる（前へ歩くより下がるが優先）', () => {
  const style = plainStyle({ retreatChance: 1, retreatMs: 200 });
  const inputs = run(style, PUNCH.straight.reach + 20, 300);
  assert.ok(inputs.some((input) => input.move === -1));
});

test('retreatChance が 0 なら下がらず、高いと下がるときがある（NPC_STYLE の幅の上端でも）', () => {
  for (const gap of [0, PUNCH.straight.reach + 20]) {
    assert.ok(run(plainStyle({ retreatChance: 0 }), gap, 1000).every((input) => input.move !== -1));
  }
  const style = plainStyle({ retreatChance: NPC_STYLE.retreatChance.max, retreatMs: NPC_STYLE.retreatMs.min, thinkMs: NPC_STYLE.thinkMs.min });
  assert.ok(run(style, 0, 3000).some((input) => input.move === -1));
});

test('同じ種・同じ状態の並びなら同じ入力の並びになり、違う種では違う', () => {
  const gaps = [PUNCH.straight.reach + 20, PUNCH.straight.reach, PUNCH.jab.reach, 0];
  const play = (seed) => {
    const rng = createRng(seed);
    const brain = createNpcBrain(rollNpcStyle(rng), rng);
    const inputs = [];
    for (let i = 0; i < 1000; i++) {
      const { self, opponent } = pair(gaps[Math.floor(i / 13) % gaps.length]);
      inputs.push(npcBattleInput(brain, self, opponent, DT));
    }
    return inputs;
  };
  assert.deepEqual(play(11), play(11));
  assert.notDeepEqual(play(11), play(12));
  const inputs = play(11);
  assert.ok(inputs.some((input) => input.punch !== null));
  assert.ok(inputs.some((input) => input.punch === null));
});

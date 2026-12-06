/** 責務: オート連打（js/rules/autoMash.js）の押した回数が、刻みの分け方によらず決まった速さになることを確かめる。 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { createAutoMash, stepAutoMash, stepAutoMashKeys } from '../js/rules/autoMash.js';

/**
 * 押しっぱなしで刻みを順に進め、各ティックの回数を返す。
 * @param {number} perSec 秒間の回数
 * @param {number[]} steps 刻みの並び（ミリ秒）
 * @returns {number[]} 各ティックの回数
 */
function holdAll(perSec, steps) {
  const mash = createAutoMash();
  return steps.map((dt) => stepAutoMash(mash, true, perSec, dt));
}

/**
 * 同じ刻みを total に達するまでくり返した並びを作る。
 * @param {number} dt 刻み（ミリ秒）
 * @param {number} total 合計（ミリ秒）
 * @returns {number[]} 刻みの並び
 */
function even(dt, total) {
  const n = Math.round(total / dt);
  return Array.from({ length: n }, () => dt);
}

/**
 * 回数の合計を返す。
 * @param {number[]} counts 回数の並び
 * @returns {number} 合計
 */
function sum(counts) {
  return counts.reduce((a, b) => a + b, 0);
}

test('押し始めのティックに1回入る（dt が小さくても）', () => {
  for (const perSec of [8, 5, 3]) {
    const mash = createAutoMash();
    assert.equal(stepAutoMash(mash, true, perSec, 0.5), 1);
    assert.equal(stepAutoMash(mash, true, perSec, 0.5), 0);
  }
});

test('押していないティックは 0 で、離して押し直すと押し始めから数え直す', () => {
  const mash = createAutoMash();
  assert.equal(stepAutoMash(mash, false, 8, 16), 0);
  assert.equal(mash.heldMs, null);
  assert.equal(stepAutoMash(mash, true, 8, 16), 1);
  assert.equal(stepAutoMash(mash, true, 8, 16), 0);
  assert.equal(stepAutoMash(mash, false, 8, 16), 0);
  assert.equal(mash.heldMs, null);
  assert.equal(stepAutoMash(mash, true, 8, 16), 1);
});

test('1000 ミリ秒押しっぱなしの合計は、どの刻みでも perSec 回', () => {
  const irregular = [7, 33, 16.6, 250, 100, 93.4, 200, 50, 150, 100];
  assert.equal(sum(irregular), 1000);
  const patterns = [even(1000 / 60, 1000), even(10, 1000), even(100, 1000), even(1000, 1000), irregular];
  for (const perSec of [8, 5, 3]) {
    for (const steps of patterns) {
      assert.equal(sum(holdAll(perSec, steps)), perSec);
    }
  }
});

test('2500 ミリ秒押しっぱなしの合計は ceil(2.5 × perSec) 回', () => {
  for (const perSec of [8, 5, 3]) {
    for (const dt of [1000 / 60, 10, 100, 500]) {
      assert.equal(sum(holdAll(perSec, even(dt, 2500))), Math.ceil(2.5 * perSec));
    }
  }
});

test('どのティックの戻り値も 0 以上の整数', () => {
  for (const perSec of [8, 5, 3]) {
    for (const dt of [1000 / 60, 10, 100, 1000]) {
      for (const n of holdAll(perSec, even(dt, 2000))) {
        assert.ok(Number.isInteger(n) && n >= 0);
      }
    }
  }
});

/** 同時押しのテスト用の秒間の回数（z・x・c）。 */
const KEY_RATES = { z: 8, x: 5, c: 3 };

/**
 * z・x・c の状態を新しく作る。
 * @returns {{z: object, x: object, c: object}} 鍵ごとのオート連打の状態
 */
function createMashes() {
  return { z: createAutoMash(), x: createAutoMash(), c: createAutoMash() };
}

/**
 * 同じ押し方で刻みを順に進め、各ティックの回数を返す。
 * @param {Object<string, boolean>} held 鍵ごとの押しているか
 * @param {number[]} steps 刻みの並び（ミリ秒）
 * @returns {number[]} 各ティックの回数
 */
function holdKeys(held, steps) {
  const mashes = createMashes();
  return steps.map((dt) => stepAutoMashKeys(mashes, held, KEY_RATES, dt));
}

test('z・x・c を同時に押しっぱなしにしても、z だけのときと各ティックの回数が同じ', () => {
  const irregular = [7, 33, 16.6, 250, 100, 93.4, 200, 50, 150, 100];
  const patterns = [even(1000 / 60, 1000), even(10, 1000), even(100, 1000), irregular];
  for (const steps of patterns) {
    const all = holdKeys({ z: true, x: true, c: true }, steps);
    assert.deepEqual(all, holdAll(8, steps));
    assert.equal(sum(all), 8);
  }
});

test('x と c だけを押しっぱなしにすると x の速さ（合計 5）になる', () => {
  for (const steps of [even(1000 / 60, 1000), even(10, 1000), even(100, 1000)]) {
    const counts = holdKeys({ z: false, x: true, c: true }, steps);
    assert.equal(sum(counts), 5);
    assert.deepEqual(counts, holdAll(5, steps));
  }
});

test('押し始めのティックは同時でも 1 回', () => {
  const mashes = createMashes();
  assert.equal(stepAutoMashKeys(mashes, { z: true, x: true, c: true }, KEY_RATES, 1000 / 60), 1);
});

test('どれも押していないティックは 0 で、全部の heldMs が null に戻る', () => {
  const mashes = createMashes();
  stepAutoMashKeys(mashes, { z: true, x: true, c: true }, KEY_RATES, 16);
  assert.equal(stepAutoMashKeys(mashes, { z: false, x: false, c: false, guard: true }, KEY_RATES, 16), 0);
  assert.equal(mashes.z.heldMs, null);
  assert.equal(mashes.x.heldMs, null);
  assert.equal(mashes.c.heldMs, null);
});

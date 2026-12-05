/** 責務: 乱数（js/rules/rng.js）の再現性と値の範囲を確かめる。 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRng, randomSeed } from '../js/rules/rng.js';

/**
 * 乱数から n 個引いた並びを返す。
 * @param {number} seed 種
 * @param {number} n 個数
 * @returns {number[]} 並び
 */
function sequence(seed, n) {
  const rng = createRng(seed);
  return Array.from({ length: n }, () => rng.next());
}

test('同じ種なら同じ並び', () => {
  assert.deepEqual(sequence(123, 20), sequence(123, 20));
});

test('違う種なら違う並び', () => {
  assert.notDeepEqual(sequence(1, 20), sequence(2, 20));
});

test('next は [0,1)', () => {
  for (const v of sequence(7, 1000)) {
    assert.ok(v >= 0 && v < 1);
  }
});

test('int(n) は 0〜n-1 の整数', () => {
  const rng = createRng(5);
  for (let i = 0; i < 1000; i++) {
    const v = rng.int(6);
    assert.ok(Number.isInteger(v) && v >= 0 && v <= 5);
  }
});

test('range は範囲内', () => {
  const rng = createRng(9);
  for (let i = 0; i < 1000; i++) {
    const v = rng.range(-3, 4);
    assert.ok(v >= -3 && v < 4);
  }
});

test('randomSeed は整数を返す', () => {
  assert.ok(Number.isInteger(randomSeed()));
});

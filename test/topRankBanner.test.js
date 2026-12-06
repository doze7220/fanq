/** 責務: 1位の表示の見せ方の状態（TopRankBanner）の、出る・消える・出し直しの決まりを確かめる。 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { TopRankBanner } from '../js/view/topRankBanner.js';
import { TOP_RANK_VIEW } from '../js/tuning.js';

test('始めの順位が21位なら出ない', () => {
  const banner = new TopRankBanner(21);
  banner.update(21, 16);
  assert.equal(banner.visible, false);
});

test('1位になったら showMs の間出て、その後消える', () => {
  const banner = new TopRankBanner(2);
  banner.update(1, 0);
  assert.equal(banner.visible, true);
  banner.update(1, TOP_RANK_VIEW.showMs - 1);
  assert.equal(banner.visible, true);
  banner.update(1, 1);
  assert.equal(banner.visible, false);
  assert.equal(banner.remainingMs, 0);
});

test('1位のままでは出し直さない', () => {
  const banner = new TopRankBanner(2);
  banner.update(1, TOP_RANK_VIEW.showMs);
  assert.equal(banner.visible, false);
  banner.update(1, 16);
  assert.equal(banner.visible, false);
});

test('始めから1位でも出ない', () => {
  const banner = new TopRankBanner(1);
  banner.update(1, 16);
  assert.equal(banner.visible, false);
});

test('1位から落ちてまた1位になったらまた出る', () => {
  const banner = new TopRankBanner(2);
  banner.update(1, TOP_RANK_VIEW.showMs);
  banner.update(2, 16);
  assert.equal(banner.visible, false);
  banner.update(1, 16);
  assert.equal(banner.visible, true);
});

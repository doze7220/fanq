/**
 * 責務: 順位と名前の札の文字の作り方（nameplateView.js）と、頭上の印が札の上に来る高さの関係を確かめる。
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { nameplateText } from '../js/view/nameplateView.js';
import { COIN_VIEW, NAMEPLATE_VIEW, PIXEL, STREET_FIGHT_VIEW } from '../js/tuning.js';

test('nameplateText は「順位 名前」の形', () => {
  assert.equal(nameplateText(3, 'COLT'), '3 COLT');
  assert.equal(nameplateText(11, 'YOU'), '11 YOU');
});

test('頭上の印と街の上の HP バーは札の上に来る', () => {
  const top = NAMEPLATE_VIEW.liftDots + NAMEPLATE_VIEW.textSize / PIXEL.scale + 2;
  assert.ok(COIN_VIEW.markLiftDots >= top);
  assert.ok(STREET_FIGHT_VIEW.barLiftDots - STREET_FIGHT_VIEW.barFrameDots >= top);
});

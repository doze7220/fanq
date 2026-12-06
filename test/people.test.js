/** 責務: 人の状態と歩き（js/rules/people.js）の作成・速さ・向き・壁での停止・歩いた距離を確かめる。 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { parseTownMap } from '../js/rules/townMap.js';
import { createPerson, walkPerson, faceToward } from '../js/rules/people.js';

/**
 * 検証用の小さな地図（12列×6行。すべて歩道）。
 * @returns {Readonly<object>} 地図
 */
function openMap() {
  return parseTownMap([
    ',,,,,,,,,,,,',
    ',,,,,,,,,,,,',
    ',,,,,,,,,,,,',
    ',,,,,@,,,,,,',
    ',,,,,,,,,,,,',
    ',,,,,,,,,,,,',
  ]);
}

/**
 * 検証用の壁つきの地図（12列×6行。列8 に置き物（ゴミ箱）の壁）。
 * @returns {Readonly<object>} 地図
 */
function wallMap() {
  return parseTownMap([
    ',,,,,,,,u,,,',
    ',,,,,,,,u,,,',
    ',,,,,,,,u,,,',
    ',,,,@,,,u,,,',
    ',,,,,,,,u,,,',
    ',,,,,,,,u,,,',
  ]);
}

test('createPerson は初期の状態を作る', () => {
  const p = createPerson({ id: 3, x: 10, y: 20, look: 5 });
  assert.deepEqual(p, { id: 3, x: 10, y: 20, facing: 'right', moving: false, walked: 0, look: 5 });
  assert.equal(createPerson({ id: 1, x: 0, y: 0, look: 0, facing: 'left' }).facing, 'left');
});

test('右に1000msで x が速さ分増える', () => {
  const map = openMap();
  const p = createPerson({ id: 0, x: 40, y: 50, look: 0 });
  const r = walkPerson(map, p, 1, 0, 40, 1000);
  assert.ok(Math.abs(p.x - 80) < 1e-9);
  assert.equal(p.y, 50);
  assert.ok(Math.abs(r.moved - 40) < 1e-9);
  assert.equal(r.blocked, false);
  assert.equal(p.moving, true);
});

test('斜め1000msで移動距離は速さと同じ（各軸は速さ/√2）', () => {
  const map = openMap();
  const p = createPerson({ id: 0, x: 40, y: 50, look: 0 });
  const r = walkPerson(map, p, 1, 1, 40, 1000);
  assert.ok(Math.abs(p.x - 40 - 40 / Math.SQRT2) < 1e-9);
  assert.ok(Math.abs(p.y - 50 - 40 / Math.SQRT2) < 1e-9);
  assert.ok(Math.abs(r.moved - 40) < 1e-9);
});

test('左右で facing が変わり、上下だけでは変わらない', () => {
  const map = openMap();
  const p = createPerson({ id: 0, x: 80, y: 50, look: 0 });
  walkPerson(map, p, -1, 0, 40, 100);
  assert.equal(p.facing, 'left');
  walkPerson(map, p, 0, 1, 40, 100);
  assert.equal(p.facing, 'left');
  walkPerson(map, p, 1, 0, 40, 100);
  assert.equal(p.facing, 'right');
  walkPerson(map, p, 0, -1, 40, 100);
  assert.equal(p.facing, 'right');
});

test('向きが 0 なら moving が偽で位置も walked も変わらない', () => {
  const map = openMap();
  const p = createPerson({ id: 0, x: 40, y: 50, look: 0 });
  walkPerson(map, p, 1, 0, 40, 100);
  assert.equal(p.moving, true);
  const before = { x: p.x, y: p.y, walked: p.walked };
  const r = walkPerson(map, p, 0, 0, 40, 1000);
  assert.equal(p.moving, false);
  assert.deepEqual({ x: p.x, y: p.y, walked: p.walked }, before);
  assert.equal(r.moved, 0);
  assert.equal(r.blocked, false);
});

test('壁の手前で止まり blocked が真になる', () => {
  const map = wallMap();
  const p = createPerson({ id: 0, x: 90, y: 56, look: 0 });
  let blocked = false;
  for (let i = 0; i < 100; i += 1) blocked = walkPerson(map, p, 1, 0, 72, 100).blocked;
  assert.equal(blocked, true);
  // 足元の右端（x + 5）は壁のマス（列8 = 128）に入らない
  assert.ok(p.x + 5 <= 128);
  assert.ok(p.x > 123 - 7.2); // 壁との隙間は1歩（7.2ドット）未満
});

test('壁に向かうと動かず、動けるときは blocked が偽', () => {
  const map = wallMap();
  const p = createPerson({ id: 0, x: 123, y: 56, look: 0 });
  const r = walkPerson(map, p, 1, 0, 72, 1000);
  assert.equal(r.blocked, true);
  assert.equal(r.moved, 0);
  assert.equal(p.x, 123);
  const free = walkPerson(map, p, -1, 0, 72, 100);
  assert.equal(free.blocked, false);
});

test('斜めに壁へ当たると壁に沿って滑り、blocked は真', () => {
  const map = wallMap();
  const p = createPerson({ id: 0, x: 123, y: 40, look: 0 });
  const r = walkPerson(map, p, 1, 1, 72, 100);
  assert.equal(r.blocked, true);
  assert.equal(p.x, 123);
  assert.ok(p.y > 40);
});

test('walked は実際に動いた距離だけ増える', () => {
  const map = wallMap();
  const p = createPerson({ id: 0, x: 40, y: 50, look: 0 });
  walkPerson(map, p, 1, 0, 40, 500);
  assert.ok(Math.abs(p.walked - 20) < 1e-9);
  walkPerson(map, p, 0, 1, 40, 500);
  assert.ok(Math.abs(p.walked - 40) < 1e-9);
  const q = createPerson({ id: 1, x: 123, y: 56, look: 0 });
  walkPerson(map, q, 1, 0, 72, 1000);
  assert.equal(q.walked, 0);
});

test('faceToward: 右・左へ向け、同じ x なら変えず、位置と moving は変えない', () => {
  const p = createPerson({ id: 1, x: 50, y: 40, look: 1, facing: 'left' });
  faceToward(p, 60);
  assert.equal(p.facing, 'right');
  faceToward(p, 50);
  assert.equal(p.facing, 'right');
  faceToward(p, 10);
  assert.equal(p.facing, 'left');
  faceToward(p, 50);
  assert.equal(p.facing, 'left');
  assert.equal(p.x, 50);
  assert.equal(p.y, 40);
  assert.equal(p.moving, false);
});

/** 責務: 通れる所の判定（js/rules/walkable.js）の立てるかの判定・境界の扱い・当たりを考えた移動を確かめる。 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { parseTownMap } from '../js/rules/townMap.js';
import { canStand, moveWithCollision } from '../js/rules/walkable.js';
import { PERSON } from '../js/tuning.js';

/**
 * 検証用の小さな地図（9列×7行。最下行は道路。建物は列2〜4・行1〜4、ゴミ箱は列7 行5、扉の下は歩道）。
 * @returns {Readonly<object>} 地図
 */
function smallMap() {
  return parseTownMap([
    ',,,,,,,,,',
    ',,ddd,,,,',
    ',,ddd,,,,',
    ',,DDD,,,,',
    ',,D1D,,,,',
    ',,,,,,@u,',
    '.........',
  ]);
}

test('歩道・道路は立てる', () => {
  const map = smallMap();
  assert.equal(canStand(map, 8, 20), true);
  assert.equal(canStand(map, 24, 100), true);
  assert.equal(canStand(map, 40, 104), true); // 道路（行6）
});

test('建物・置き物のマスに足元が掛かると立てない', () => {
  const map = smallMap();
  assert.equal(canStand(map, 56, 60), false); // 壁のマス（列3 行3）
  assert.equal(canStand(map, 56, 40), false); // 屋根（建物の奥の帯の下）
  assert.equal(canStand(map, 120, 88), false); // ゴミ箱（列7 行5）
});

test('街の外は立てない', () => {
  const map = smallMap();
  assert.equal(canStand(map, -1, 20), false);
  assert.equal(canStand(map, 4, 20), false); // 左端が負
  assert.equal(canStand(map, 8, 3), false); // 上端が負
  assert.equal(canStand(map, map.widthDots - 4, 20), false);
  assert.equal(canStand(map, 20, map.heightDots + 1), false);
});

test('マスの下辺の中央に置いた足元の点は、下のマスが建物でも立てる', () => {
  const map = smallMap();
  // 列3 行1 の下辺の中央（下の行2 は通れない屋根。境目を閉区間で数えると偽になる）
  const x = 3 * map.tileDots + map.tileDots / 2;
  const y = 2 * map.tileDots;
  assert.equal(canStand(map, x, y), true);
  // ダイナーの入口（扉の下の歩道）
  assert.equal(canStand(map, map.entrances.diner.x, map.entrances.diner.y), true);
});

test('足元の四角の右端が右隣の建物のマスの境目にちょうど乗ると立てる', () => {
  const map = smallMap();
  // 建物の左端は列2＝x 32。右端 x+footHalfWidth = 32 のとき、右隣（列2）には重ならない
  assert.equal(canStand(map, 32 - PERSON.footHalfWidth, 60), true);
  // 少しでも右へ出ると建物の壁に掛かる
  assert.equal(canStand(map, 32 - PERSON.footHalfWidth + 0.5, 60), false);
});

test('下端が下隣の建物のマスの境目にちょうど乗ると立てる。少しでも下に出ると立てない', () => {
  const map = smallMap();
  // 行1 は建物の裏の帯（通れる）、行2 は屋根（通れない）。下端 y = 32 のとき下隣（行2）には重ならない。足元の x は列3 の中央
  assert.equal(canStand(map, 56, 32), true);
  assert.equal(canStand(map, 56, 32.5), false);
});

test('下端が街の下辺ちょうどで立てる。それより下は立てない', () => {
  const map = smallMap();
  assert.equal(canStand(map, 8, map.heightDots), true);
  assert.equal(canStand(map, 8, map.heightDots + 0.5), false);
});

test('壁に向かって動くと止まる', () => {
  const map = smallMap();
  // 建物の左（列1 の中央）から右へ。右端が x=32 に届いた所で止まる
  let x = 20;
  const y = 60;
  let blockedX = false;
  for (let i = 0; i < 40 && !blockedX; i += 1) {
    const r = moveWithCollision(map, x, y, 1, 0);
    x = r.x;
    blockedX = r.blockedX;
  }
  assert.equal(blockedX, true);
  assert.ok(x + PERSON.footHalfWidth <= 32);
  assert.ok(x + PERSON.footHalfWidth > 31);
});

test('斜めに壁へ当たると壁に沿って滑る', () => {
  const map = smallMap();
  const x = 32 - PERSON.footHalfWidth;
  const r = moveWithCollision(map, x, 60, 1, 1);
  assert.equal(r.blockedX, true);
  assert.equal(r.blockedY, false);
  assert.equal(r.x, x);
  assert.equal(r.y, 61);
});

test('動けるときは動いた先の位置を返し、止められない', () => {
  const map = smallMap();
  const r = moveWithCollision(map, 8, 90, 1, -1);
  assert.deepEqual(r, { x: 9, y: 89, blockedX: false, blockedY: false });
});

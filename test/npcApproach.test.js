/** 責務: NPC が相手の横まで近づく歩き（js/rules/npcApproach.js）の、歩く向き・着いた判定・止められたときの動きを確かめる。 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { COIN, NPC } from '../js/tuning.js';
import { parseTownMap } from '../js/rules/townMap.js';
import { createPerson } from '../js/rules/people.js';
import { stepApproach } from '../js/rules/npcApproach.js';

/**
 * 検証用の地図（12列×6行。列8 に置き物の壁。それ以外は歩道）。
 * @returns {Readonly<object>} 地図
 */
function wallMap() {
  return parseTownMap([
    ',,,,,,,,u,,,',
    ',,,,,,,,u,,,',
    ',,,,,,,,u,,,',
    ',,,,,@,,u,,,',
    ',,,,,,,,u,,,',
    ',,,,,,,,u,,,',
  ]);
}

/**
 * 人を作る。
 * @param {number} id 番号
 * @param {number} x 足元のx
 * @param {number} y 足元のy
 * @returns {import('../js/rules/people.js').Person} 人
 */
function at(id, x, y) {
  return createPerson({ id, x, y, look: 1 });
}

test('stepApproach: 相手が右にいれば右へ、左にいれば左へ歩き、相手の横で止まって真を返す', () => {
  const map = wallMap();
  for (const side of [1, -1]) {
    const target = at(0, 56, 56);
    const npc = at(1, 56 - side * 40, 56);
    let arrived = false;
    let ticks = 0;
    while (!arrived && ticks < 1000) {
      const before = npc.x;
      arrived = stepApproach(map, npc, target, 50);
      if (!arrived) assert.ok((npc.x - before) * side > 0);
      ticks += 1;
    }
    assert.equal(arrived, true);
    assert.equal(npc.moving, false);
    assert.equal(npc.facing, side > 0 ? 'right' : 'left');
    if (side > 0) assert.ok(npc.x < target.x);
    else assert.ok(npc.x > target.x);
    assert.ok(Math.hypot(target.x - npc.x, target.y - npc.y) <= COIN.approachStopDots);
  }
});

test('stepApproach: 距離が approachStopDots 以下なら動かず真', () => {
  const map = wallMap();
  const target = at(0, 56, 56);
  const npc = at(1, 56 - COIN.approachStopDots, 56);
  assert.equal(stepApproach(map, npc, target, 50), true);
  assert.equal(npc.x, 56 - COIN.approachStopDots);
  assert.equal(npc.moving, false);
});

test('stepApproach: y がずれているときは y の軸にも歩く', () => {
  const map = wallMap();
  const target = at(0, 56, 56);
  const npc = at(1, 56, 56 - 30);
  const beforeX = npc.x;
  const beforeY = npc.y;
  const arrived = stepApproach(map, npc, target, 50);
  assert.equal(arrived, false);
  assert.ok(npc.y > beforeY);
  assert.ok(Math.abs(Math.hypot(npc.x - beforeX, npc.y - beforeY) - (NPC.walkSpeed * 50) / 1000) < 1e-9);
});

test('stepApproach: 壁で止められても例外にならず偽を返し続ける（着かない）', () => {
  const map = wallMap();
  const target = at(0, 8 * map.tileDots + 20, 56);
  const npc = at(1, 8 * map.tileDots - 40, 56);
  for (let i = 0; i < 400; i += 1) assert.equal(stepApproach(map, npc, target, 50), false);
  assert.ok(npc.x < 8 * map.tileDots);
});

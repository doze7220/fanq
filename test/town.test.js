/** 責務: 街の状態（js/rules/town.js）の作り方・進め方（同じ種で同じ動き・立てる所だけを歩く・プレイヤーの歩き）を確かめる。 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { NPC, PERSON } from '../js/tuning.js';
import { TOWN_MAP } from '../js/rules/townMap.js';
import { canStand } from '../js/rules/walkable.js';
import { createTown, stepTown } from '../js/rules/town.js';

const DT = 1000 / 60;
const NONE = { x: 0, y: 0 };

/**
 * 全員の位置を並べた配列にする（比べる用）。
 * @param {object} town 街の状態
 * @returns {number[][]} [x, y] の配列
 */
function positions(town) {
  return town.people.map((p) => [p.x, p.y]);
}

test('createTown: 人数は npcCount に従い、プレイヤーが先頭で playerStart にいる', () => {
  const town = createTown({ seed: 1, npcCount: 5 });
  assert.equal(town.people.length, 6);
  assert.equal(town.people[0], town.player);
  assert.equal(town.player.id, 0);
  assert.equal(town.player.look, 0);
  assert.equal(town.player.x, TOWN_MAP.playerStart.x);
  assert.equal(town.player.y, TOWN_MAP.playerStart.y);
  town.people.slice(1).forEach((p, i) => {
    assert.equal(p.id, i + 1);
    assert.equal(p.look, i + 1);
    assert.ok(canStand(town.map, p.x, p.y));
  });
  assert.equal(createTown({ seed: 1 }).people.length, NPC.count + 1);
  assert.equal(createTown({ seed: 1, npcCount: 0 }).people.length, 1);
});

test('同じ種の街は同じ入力で同じ動きになり、違う種では違う', () => {
  const a = createTown({ seed: 7 });
  const b = createTown({ seed: 7 });
  const c = createTown({ seed: 8 });
  const input = { x: 1, y: 0 };
  for (let i = 0; i < 600; i += 1) {
    stepTown(a, input, DT);
    stepTown(b, input, DT);
    stepTown(c, input, DT);
  }
  assert.deepEqual(positions(a), positions(b));
  assert.notDeepEqual(positions(a), positions(c));
});

test('本番の地図で 20 人を 3 分進めても、毎ティック全員が立てる所にいて、NPC は動く', () => {
  const town = createTown({ seed: 123 });
  const starts = positions(town);
  const moved = new Array(town.people.length).fill(false);
  const ticks = Math.round((3 * 60 * 1000) / DT);
  for (let t = 0; t < ticks; t += 1) {
    stepTown(town, NONE, DT);
    town.people.forEach((p, i) => {
      assert.ok(canStand(town.map, p.x, p.y), `tick ${t} person ${i} (${p.x}, ${p.y})`);
      if (p.x !== starts[i][0] || p.y !== starts[i][1]) moved[i] = true;
    });
  }
  for (let i = 1; i < moved.length; i += 1) assert.ok(moved[i], `NPC ${i} が動いていない`);
  assert.equal(moved[0], false, '入力が無ければプレイヤーは動かない');
});

test('stepTown: プレイヤーが入力の向きに PERSON.walkSpeed で歩く', () => {
  const town = createTown({ seed: 3, npcCount: 0 });
  const x0 = town.player.x;
  const y0 = town.player.y;
  for (let i = 0; i < 6; i += 1) stepTown(town, { x: -1, y: 0 }, 100);
  assert.ok(Math.abs(town.player.x - (x0 - PERSON.walkSpeed * 0.6)) < 1e-6);
  assert.equal(town.player.y, y0);
  assert.equal(town.player.facing, 'left');
  assert.equal(town.player.moving, true);
  stepTown(town, NONE, 100);
  assert.equal(town.player.moving, false);
});

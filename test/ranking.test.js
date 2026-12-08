/** 責務: ランキング（js/rules/ranking.js）の最初の順位・順位の動き・勝ち数と負け数・読み出しを確かめる。 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRanking, recordFight, rankOf, rankCount, rankingEntries } from '../js/rules/ranking.js';

/**
 * 試験用の人を作る（最初の順位は番号だけで決まるので、番号しか持たない）。
 * @param {number} id 人の番号
 * @returns {{ id: number }} 人
 */
function person(id) {
  return { id };
}

/**
 * 試験用のプレイヤー（0番）と NPC 4人（1〜4番）を作る。配列の並びは番号順にしない。
 * 最初の順位は [1, 2, 3, 4, 0]
 * @returns {{ people: object[], player: object }} 材料
 */
function setup() {
  const player = person(0);
  const people = [player, person(1), person(2), person(3), person(4)];
  return { people, player };
}

test('最初の順位は、プレイヤーが最下位・NPC が番号の小さい順', () => {
  const { people, player } = setup();
  const r = createRanking(people, player);
  assert.deepEqual(r.order, [1, 2, 3, 4, 0]);
  assert.equal(rankOf(r, 0), 5);
  assert.equal(rankOf(r, 1), 1);
  assert.deepEqual(r.records[3], { wins: 0, losses: 0 });
});

test('最初の順位は、配列の並びやステータスによらず番号の小さい順', () => {
  const player = person(0);
  const p1 = { id: 1, stats: { maxHp: 100, power: 10 } };
  const p2 = { id: 2, stats: { maxHp: 500, power: 90 } };
  const p3 = { id: 3, stats: { maxHp: 300, power: 30 } };
  const p4 = { id: 4, stats: { maxHp: 200, power: 20 } };
  const r = createRanking([player, p3, p1, p4, p2], player);
  assert.deepEqual(r.order, [1, 2, 3, 4, 0]);
});

test('下位が上位に勝つと二人が入れ替わる', () => {
  const { people, player } = setup();
  const r = createRanking(people, player);
  recordFight(r, [3, 1], 0);
  assert.deepEqual(r.order, [3, 2, 1, 4, 0]);
  assert.deepEqual(r.records[3], { wins: 1, losses: 0 });
  assert.deepEqual(r.records[1], { wins: 0, losses: 1 });
});

test('上位が下位に勝つと、負けた下位が1つ下がる', () => {
  const { people, player } = setup();
  const r = createRanking(people, player);
  recordFight(r, [1, 3], 0);
  assert.deepEqual(r.order, [1, 2, 4, 3, 0]);
});

test('負けた人が最下位なら順位は変わらない', () => {
  const { people, player } = setup();
  const r = createRanking(people, player);
  recordFight(r, [4, 0], 0);
  assert.deepEqual(r.order, [1, 2, 3, 4, 0]);
  assert.equal(r.records[4].wins, 1);
  assert.equal(r.records[0].losses, 1);
});

test('プレイヤーが上位に勝つと入れ替わる（添字 1 が勝ち）', () => {
  const { people, player } = setup();
  const r = createRanking(people, player);
  recordFight(r, [4, 0], 1);
  assert.deepEqual(r.order, [1, 2, 3, 0, 4]);
});

test('引き分けは順位も勝ち数・負け数も動かない', () => {
  const { people, player } = setup();
  const r = createRanking(people, player);
  recordFight(r, [1, 2], null);
  assert.deepEqual(r.order, [1, 2, 3, 4, 0]);
  assert.deepEqual(r.records[1], { wins: 0, losses: 0 });
  assert.deepEqual(r.records[2], { wins: 0, losses: 0 });
});

test('勝ち数・負け数が数えられる', () => {
  const { people, player } = setup();
  const r = createRanking(people, player);
  recordFight(r, [1, 3], 0);
  recordFight(r, [1, 2], 0);
  recordFight(r, [3, 1], 0);
  assert.deepEqual(r.records[1], { wins: 2, losses: 1 });
  assert.deepEqual(r.records[3], { wins: 1, losses: 1 });
  assert.deepEqual(r.records[2], { wins: 0, losses: 1 });
});

test('rankingEntries は1位から順の行を新しい配列で返し、rankCount は人数', () => {
  const { people, player } = setup();
  const r = createRanking(people, player);
  recordFight(r, [1, 3], 0);
  const entries = rankingEntries(r);
  assert.equal(rankCount(r), 5);
  assert.deepEqual(entries.map((e) => e.id), r.order);
  assert.deepEqual(entries.map((e) => e.rank), [1, 2, 3, 4, 5]);
  assert.deepEqual(entries[0], { id: 1, rank: 1, wins: 1, losses: 0 });
  assert.deepEqual(entries[1], { id: 2, rank: 2, wins: 0, losses: 0 });
  assert.notEqual(rankingEntries(r), entries);
});

/** 責務: ランキング（js/rules/ranking.js）の最初の順位・順位の動き・勝ち数と負け数・読み出しを確かめる。 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRanking, recordFight, rankOf, rankCount, rankingEntries } from '../js/rules/ranking.js';

/**
 * 試験用の人を作る。
 * @param {number} id 人の番号
 * @param {number} total ステータスの合計（最大HP＋攻撃力。攻撃力を10にし、残りを最大HPに入れる）
 * @returns {{ id: number, stats: { maxHp: number, power: number } }} 人
 */
function person(id, total) {
  return { id, stats: { maxHp: total - 10, power: 10 } };
}

/**
 * 試験用のプレイヤー（0番）と NPC 4人（1〜4番）を作る。
 * 合計：1番=100、2番=150、3番=100、4番=120
 * @returns {{ people: object[], player: object }} 材料
 */
function setup() {
  const player = person(0, 500);
  const people = [player, person(1, 100), person(2, 150), person(3, 100), person(4, 120)];
  return { people, player };
}

test('最初の順位は、プレイヤーが最下位・NPC が最大HP＋攻撃力の合計の高い順・同じなら番号の小さい順', () => {
  const { people, player } = setup();
  const r = createRanking(people, player);
  assert.deepEqual(r.order, [2, 4, 1, 3, 0]);
  assert.equal(rankOf(r, 0), 5);
  assert.equal(rankOf(r, 2), 1);
  assert.deepEqual(r.records[3], { wins: 0, losses: 0 });
});

test('最初の順位は、最大HPだけでなく攻撃力も足した合計で並ぶ（最大HPが低くても合計が高ければ上）', () => {
  const player = person(0, 500);
  const a = { id: 1, stats: { maxHp: 100, power: 30 } };
  const b = { id: 2, stats: { maxHp: 110, power: 10 } };
  const r = createRanking([player, b, a], player);
  assert.deepEqual(r.order, [1, 2, 0]);
});

test('下位が上位に勝つと二人が入れ替わる', () => {
  const { people, player } = setup();
  const r = createRanking(people, player);
  recordFight(r, [1, 2], 0);
  assert.deepEqual(r.order, [1, 4, 2, 3, 0]);
  assert.deepEqual(r.records[1], { wins: 1, losses: 0 });
  assert.deepEqual(r.records[2], { wins: 0, losses: 1 });
});

test('上位が下位に勝つと、負けた下位が1つ下がる', () => {
  const { people, player } = setup();
  const r = createRanking(people, player);
  recordFight(r, [2, 4], 0);
  assert.deepEqual(r.order, [2, 1, 4, 3, 0]);
});

test('負けた人が最下位なら順位は変わらない', () => {
  const { people, player } = setup();
  const r = createRanking(people, player);
  recordFight(r, [3, 0], 0);
  assert.deepEqual(r.order, [2, 4, 1, 3, 0]);
  assert.equal(r.records[3].wins, 1);
  assert.equal(r.records[0].losses, 1);
});

test('プレイヤーが上位に勝つと入れ替わる（添字 1 が勝ち）', () => {
  const { people, player } = setup();
  const r = createRanking(people, player);
  recordFight(r, [3, 0], 1);
  assert.deepEqual(r.order, [2, 4, 1, 0, 3]);
});

test('引き分けは順位も勝ち数・負け数も動かない', () => {
  const { people, player } = setup();
  const r = createRanking(people, player);
  recordFight(r, [1, 2], null);
  assert.deepEqual(r.order, [2, 4, 1, 3, 0]);
  assert.deepEqual(r.records[1], { wins: 0, losses: 0 });
  assert.deepEqual(r.records[2], { wins: 0, losses: 0 });
});

test('勝ち数・負け数が数えられる', () => {
  const { people, player } = setup();
  const r = createRanking(people, player);
  recordFight(r, [2, 4], 0);
  recordFight(r, [2, 1], 0);
  recordFight(r, [4, 2], 0);
  assert.deepEqual(r.records[2], { wins: 2, losses: 1 });
  assert.deepEqual(r.records[4], { wins: 1, losses: 1 });
  assert.deepEqual(r.records[1], { wins: 0, losses: 1 });
});

test('rankingEntries は1位から順の行を新しい配列で返し、rankCount は人数', () => {
  const { people, player } = setup();
  const r = createRanking(people, player);
  recordFight(r, [2, 4], 0);
  const entries = rankingEntries(r);
  assert.equal(rankCount(r), 5);
  assert.deepEqual(entries.map((e) => e.id), r.order);
  assert.deepEqual(entries.map((e) => e.rank), [1, 2, 3, 4, 5]);
  assert.deepEqual(entries[0], { id: 2, rank: 1, wins: 1, losses: 0 });
  assert.deepEqual(entries[1], { id: 1, rank: 2, wins: 0, losses: 0 });
  assert.notEqual(rankingEntries(r), entries);
});

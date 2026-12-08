/** 責務: ランキングボードの矢印の見せ方の状態（RankArrows）の、付く・付かない・消える・付け直し・渡さなかった後の差の決まりを確かめる。 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { RankArrows, ARROW_DIRECTIONS } from '../js/view/rankArrows.js';
import { RANK_BOARD } from '../js/tuning.js';

/**
 * 人の番号の並び（1位から順）から順位の配列を作る。
 * @param {number[]} ids 1位から順の人の番号
 * @returns {{ id: number, rank: number }[]} 順位の配列
 */
function order(ids) {
  return ids.map((id, i) => ({ id, rank: i + 1 }));
}

test('始めの状態では誰にも付かない（作った直後も、同じ順位で update した後も）', () => {
  const arrows = new RankArrows(order([1, 2, 3]));
  for (const id of [1, 2, 3]) assert.equal(arrows.arrowOf(id), null);
  arrows.update(order([1, 2, 3]), 16);
  for (const id of [1, 2, 3]) assert.equal(arrows.arrowOf(id), null);
});

test('入れ替わりで上がった人に上向き・下がった人に下向き、動かない人には付かない', () => {
  const arrows = new RankArrows(order([1, 2, 3, 4]));
  arrows.update(order([2, 1, 3, 4]), 16);
  assert.equal(arrows.arrowOf(2), ARROW_DIRECTIONS.up);
  assert.equal(arrows.arrowOf(1), ARROW_DIRECTIONS.down);
  assert.equal(arrows.arrowOf(3), null);
  assert.equal(arrows.arrowOf(4), null);
});

test('押し上げ [1,2,3] → [1,3,2] では 3 が上向き・2 が下向き・1 は付かない', () => {
  const arrows = new RankArrows(order([1, 2, 3]));
  arrows.update(order([1, 3, 2]), 16);
  assert.equal(arrows.arrowOf(3), ARROW_DIRECTIONS.up);
  assert.equal(arrows.arrowOf(2), ARROW_DIRECTIONS.down);
  assert.equal(arrows.arrowOf(1), null);
});

test('arrowMs たつと消える', () => {
  const arrows = new RankArrows(order([1, 2]));
  arrows.update(order([2, 1]), 0);
  assert.equal(arrows.arrowOf(2), ARROW_DIRECTIONS.up);
  arrows.update(order([2, 1]), RANK_BOARD.arrowMs - 1);
  assert.equal(arrows.arrowOf(2), ARROW_DIRECTIONS.up);
  arrows.update(order([2, 1]), 1);
  assert.equal(arrows.arrowOf(2), null);
  assert.equal(arrows.arrowOf(1), null);
});

test('消える前にまた動けば最後の向きに付け直され、時間が数え直される', () => {
  const arrows = new RankArrows(order([1, 2]));
  arrows.update(order([2, 1]), 0);
  assert.equal(arrows.arrowOf(2), ARROW_DIRECTIONS.up);
  arrows.update(order([2, 1]), RANK_BOARD.arrowMs - 100);
  assert.equal(arrows.arrowOf(2), ARROW_DIRECTIONS.up);
  arrows.update(order([1, 2]), 0);
  assert.equal(arrows.arrowOf(2), ARROW_DIRECTIONS.down);
  arrows.update(order([1, 2]), RANK_BOARD.arrowMs - 1);
  assert.equal(arrows.arrowOf(2), ARROW_DIRECTIONS.down);
  arrows.update(order([1, 2]), 1);
  assert.equal(arrows.arrowOf(2), null);
});

test('しばらく渡さなかった後は、前と違う順位ならその差の向きが付き、同じなら付かない', () => {
  const a = order([1, 2, 3]);
  const b = order([2, 1, 3]);
  const changed = new RankArrows(a);
  changed.update(b, 16);
  assert.equal(changed.arrowOf(2), ARROW_DIRECTIONS.up);
  assert.equal(changed.arrowOf(1), ARROW_DIRECTIONS.down);
  assert.equal(changed.arrowOf(3), null);

  const same = new RankArrows(a);
  same.update(a, 16);
  for (const id of [1, 2, 3]) assert.equal(same.arrowOf(id), null);
});

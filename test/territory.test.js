/** 責務: 縄張りの持ち主（js/rules/territory.js）の、縄張りの割り当て・四角の境目・縄張り持ちだけに効く判定・戻る行き先を確かめる。 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { TERRITORY } from '../js/tuning.js';
import { TOWN_MAP } from '../js/rules/townMap.js';
import { standCandidates } from '../js/rules/npcWander.js';
import {
  createTerritories,
  isInTerritory,
  territoryOf,
  mustReturnToTerritory,
  homeTile,
  mayApproach,
} from '../js/rules/territory.js';

const MAP = { tileDots: 16, cols: 10, rows: 10 };

/**
 * マスの足元の点（下辺の中央）を返す。
 * @param {number} col 列
 * @param {number} row 行
 * @returns {{ x: number, y: number }} 足元の点
 */
function foot(col, row) {
  return { x: col * MAP.tileDots + MAP.tileDots / 2, y: (row + 1) * MAP.tileDots };
}

/**
 * 検証用の街（小さな地図・縄張り2つ：0 が左の列 0〜4、1 が右の列 5〜9）。
 * @returns {{ map: object, territories: object[] }} 街の形をした材料
 */
function smallTown() {
  const candidates = [];
  for (let row = 0; row < 10; row++) for (let col = 0; col < 10; col++) candidates.push(foot(col, row));
  const rects = [
    { colMin: 0, colMax: 4, rowMin: 0, rowMax: 9 },
    { colMin: 5, colMax: 9, rowMin: 0, rowMax: 9 },
  ];
  return { map: MAP, territories: createTerritories(MAP, candidates, rects) };
}

test('本番の地図：どの縄張りにも立てる点があり、spots は四角の中で candidates の部分集合・並びのまま', () => {
  const candidates = standCandidates(TOWN_MAP);
  const territories = createTerritories(TOWN_MAP, candidates, TERRITORY.rects);
  assert.equal(territories.length, TERRITORY.rects.length);
  for (const t of territories) {
    assert.ok(t.spots.length >= 1);
    let last = -1;
    for (const s of t.spots) {
      assert.ok(isInTerritory(TOWN_MAP, t, s));
      const at = candidates.indexOf(s);
      assert.ok(at > last);
      last = at;
    }
  }
});

test('立てる点の無い四角があれば createTerritories は Error', () => {
  const candidates = [foot(0, 0)];
  const rects = [
    { colMin: 0, colMax: 1, rowMin: 0, rowMax: 1 },
    { colMin: 5, colMax: 6, rowMin: 5, rowMax: 6 },
  ];
  assert.throws(() => createTerritories(MAP, candidates, rects), Error);
});

test('isInTerritory：四角の端のマスの足元の点は中、外側の隣のマスは外', () => {
  const town = smallTown();
  const left = town.territories[0];
  assert.equal(isInTerritory(MAP, left, foot(4, 0)), true);
  assert.equal(isInTerritory(MAP, left, foot(0, 9)), true);
  assert.equal(isInTerritory(MAP, left, foot(5, 0)), false);
  assert.equal(isInTerritory(MAP, town.territories[1], foot(4, 3)), false);
  assert.equal(isInTerritory(MAP, town.territories[1], foot(5, 3)), true);
});

test('territoryOf：縄張りの無い人は null、縄張りのある人は割り当ての縄張り', () => {
  const town = smallTown();
  assert.equal(territoryOf(town, {}), null);
  assert.equal(territoryOf(town, { territory: { index: 1, keeper: true } }), town.territories[1]);
});

test('mustReturnToTerritory：縄張り持ちが外にいるときだけ真。中・歩き回る NPC・縄張りの無い人は偽', () => {
  const town = smallTown();
  const keeper = { ...foot(7, 2), territory: { index: 0, keeper: true } };
  assert.equal(mustReturnToTerritory(town, keeper), true);
  keeper.x = foot(2, 2).x;
  assert.equal(mustReturnToTerritory(town, keeper), false);
  const roamer = { ...foot(7, 2), territory: { index: 0, keeper: false } };
  assert.equal(mustReturnToTerritory(town, roamer), false);
  assert.equal(mustReturnToTerritory(town, { ...foot(7, 2) }), false);
});

test('mayApproach：縄張り持ちは縄張りの外の相手に見せに行かない。歩き回る NPC・縄張りの無い人は常に真', () => {
  const town = smallTown();
  const keeper = { territory: { index: 0, keeper: true } };
  assert.equal(mayApproach(town, keeper, foot(3, 3)), true);
  assert.equal(mayApproach(town, keeper, foot(6, 3)), false);
  assert.equal(mayApproach(town, { territory: { index: 0, keeper: false } }, foot(6, 3)), true);
  assert.equal(mayApproach(town, {}, foot(6, 3)), true);
});

test('homeTile：縄張りの立てる点のうち一番近い点のマス。縄張りの無い人は null', () => {
  const town = smallTown();
  const person = { ...foot(8, 3), territory: { index: 0, keeper: true } };
  assert.deepEqual(homeTile(town, person), { col: 4, row: 3 });
  const inside = { ...foot(2, 6), territory: { index: 0, keeper: true } };
  assert.deepEqual(homeTile(town, inside), { col: 2, row: 6 });
  assert.equal(homeTile(town, {}), null);
});

test('homeTile：同じ距離なら spots の並びで先の点', () => {
  const town = smallTown();
  const person = { x: foot(2, 3).x, y: foot(2, 3).y - MAP.tileDots / 2 - 0, territory: { index: 0, keeper: true } };
  // 行 2 と行 3 の点のちょうど中間（距離の2乗が等しい）。並びで先は行 2。
  person.y = (foot(2, 2).y + foot(2, 3).y) / 2;
  assert.deepEqual(homeTile(town, person), { col: 2, row: 2 });
});

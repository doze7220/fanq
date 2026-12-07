/** 責務: 街の地図から舞台を作る処理（js/rules/townStage.js）の縦の位置・舞台の幅・始まりの立ち位置・変換・向きを確かめる。 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { parseTownMap } from '../js/rules/townMap.js';
import { alignFootY, stageFromTown, stageToTown, townFacingAt } from '../js/rules/townStage.js';
import { STAGE_VIEW_DOTS, standardStage, bodyGap } from '../js/rules/battleStage.js';
import { TOWN, BATTLE, PERSON, COIN } from '../js/tuning.js';

const TILE = TOWN.tileDots;
const COLS = 30;
const ROWS = 7;

/**
 * 検証用の地図（30列×7行＝480ドット幅）を作る。歩道だけの地図に、置き物 'u' を blocks の [列, 行] に置く。@ は左上 [0, 0]。
 * @param {[number, number][]} blocks 置き物を置くマス
 * @returns {Readonly<object>} 地図
 */
function mapWith(blocks) {
  const rows = [];
  for (let r = 0; r < ROWS; r += 1) {
    const chars = Array.from({ length: COLS }, () => ',');
    for (const [c, br] of blocks) {
      if (br === r) chars[c] = 'u';
    }
    if (r === 0 && chars[0] === ',') chars[0] = '@';
    rows.push(chars.join(''));
  }
  return parseTownMap(rows);
}

/**
 * マスの行 row の下辺の足元の y（その行のマスだけに重なる）。
 * @param {number} row 行
 * @returns {number} y
 */
function rowY(row) {
  return (row + 1) * TILE;
}

/**
 * 行 row の、列 cols のそれぞれに壁（置き物）がある地図。
 * @param {number} row 行
 * @param {number[]} cols 壁の列
 * @returns {Readonly<object>} 地図
 */
function wallRowMap(row, cols) {
  return mapWith(cols.map((c) => [c, row]));
}

test('左右に壁がある行：舞台の端は壁のマスの境目（体が壁の手前）になる', () => {
  const map = wallRowMap(2, [8, 20]);
  const y = rowY(2);
  const xl = 12.5 * TILE;
  const xr = 13.75 * TILE;
  const stage = stageFromTown(map, { x: xl, y }, { x: xr, y });
  assert.equal(stage.townOrigin.y, y);
  assert.equal(stage.left + stage.townOrigin.x, 9 * TILE);
  assert.equal(stage.right + stage.townOrigin.x, 20 * TILE);
  assert.equal(stage.startXs[0] + stage.townOrigin.x, xl);
  assert.equal(stage.startXs[1] + stage.townOrigin.x, xr);
});

test('左右が開けた行：舞台の幅は映す範囲いっぱいで、映す範囲は二人の真ん中を中心にする', () => {
  const map = mapWith([]);
  const y = rowY(1);
  const xl = 15 * TILE;
  const xr = xl + 1.25 * TILE;
  const stage = stageFromTown(map, { x: xl, y }, { x: xr, y });
  assert.equal(stage.right - stage.left, STAGE_VIEW_DOTS);
  assert.equal(stage.left, 0);
  assert.equal(stage.townOrigin.x, (xl + xr) / 2 - STAGE_VIEW_DOTS / 2);
});

test('地図の左端・右端の近く：映す範囲が地図の中に収まり、舞台は映す範囲の中', () => {
  const map = mapWith([]);
  const y = rowY(1);
  const leftXl = 2 * TILE;
  const leftStage = stageFromTown(map, { x: leftXl, y }, { x: leftXl + TILE, y });
  assert.equal(leftStage.townOrigin.x, 0);
  assert.ok(leftStage.left >= 0 && leftStage.right <= STAGE_VIEW_DOTS);
  const rightXr = map.widthDots - TILE;
  const rightStage = stageFromTown(map, { x: rightXr - TILE, y }, { x: rightXr, y });
  assert.equal(rightStage.townOrigin.x, map.widthDots - STAGE_VIEW_DOTS);
  assert.ok(rightStage.left >= 0 && rightStage.right <= STAGE_VIEW_DOTS);
  assert.equal(rightStage.right + rightStage.townOrigin.x, map.widthDots);
});

test('二人の間にある置き物は舞台の端にならない', () => {
  const map = wallRowMap(2, [14]);
  const y = rowY(2);
  const xl = 12.5 * TILE;
  const xr = 17 * TILE;
  const stage = stageFromTown(map, { x: xl, y }, { x: xr, y });
  assert.equal(stage.right - stage.left, STAGE_VIEW_DOTS);
  assert.equal(stage.startXs[1] - stage.startXs[0], xr - xl);
});

test('始まりの立ち位置：離れていれば横の差がそのまま間合い', () => {
  const map = mapWith([]);
  const y = rowY(1);
  const xl = 12.5 * TILE;
  const xr = xl + 2.5 * TILE;
  const stage = stageFromTown(map, { x: xl, y }, { x: xr, y });
  assert.equal(stage.startXs[1] - stage.startXs[0], xr - xl);
  assert.equal(stage.startXs[0] + stage.townOrigin.x, xl);
});

test('始まりの立ち位置：近い・同じ x だと、体がちょうどくっつく所まで真ん中から離れる', () => {
  const map = mapWith([]);
  const y = rowY(1);
  const xl = 12.5 * TILE;
  const xr = xl + BATTLE.bodyHalfWidth / 2;
  const near = stageFromTown(map, { x: xl, y }, { x: xr, y });
  const nearTown = near.startXs.map((x) => x + near.townOrigin.x);
  assert.equal(bodyGap({ x: nearTown[0] }, { x: nearTown[1] }), 0);
  assert.equal((nearTown[0] + nearTown[1]) / 2, (xl + xr) / 2);
  const same = stageFromTown(map, { x: xl, y }, { x: xl, y });
  assert.equal(bodyGap({ x: same.startXs[0] }, { x: same.startXs[1] }), 0);
  assert.ok(same.startXs[0] < same.startXs[1], '同じ x のときは first が左');
});

test('始まりの立ち位置：近くて壁際なら、壁を越えない側へ寄る', () => {
  const map = wallRowMap(2, [8]);
  const y = rowY(2);
  const xl = 9 * TILE + BATTLE.bodyHalfWidth + 1;
  const stage = stageFromTown(map, { x: xl, y }, { x: xl + BATTLE.bodyHalfWidth / 2, y });
  const t = stage.startXs.map((x) => x + stage.townOrigin.x);
  assert.equal(t[0], 9 * TILE + BATTLE.bodyHalfWidth);
  assert.ok(bodyGap({ x: t[0] }, { x: t[1] }) >= 0);
  assert.ok(stage.left <= stage.startXs[0] - BATTLE.bodyHalfWidth);
});

test('プレイヤー（first）が右にいると、startXs[0] が大きく、プレイヤーは左向き', () => {
  const map = mapWith([]);
  const y = rowY(1);
  const xl = 12.5 * TILE;
  const xr = xl + 2.5 * TILE;
  const stage = stageFromTown(map, { x: xr, y }, { x: xl, y });
  assert.ok(stage.startXs[0] > stage.startXs[1]);
  assert.equal(stage.startXs[0] - stage.startXs[1], xr - xl);
  assert.equal(townFacingAt(stage, 0), 'left');
  assert.equal(townFacingAt(stage, 1), 'right');
});

test('壁の間が狭すぎると、最小の幅で二人が重ならず舞台の中', () => {
  const map = wallRowMap(2, [8, 10]);
  const y = rowY(2);
  const x = 9.5 * TILE;
  const stage = stageFromTown(map, { x, y }, { x, y });
  assert.equal(stage.right - stage.left, BATTLE.minStageDots);
  assert.ok(bodyGap({ x: stage.startXs[0] }, { x: stage.startXs[1] }) >= 0);
  assert.ok(stage.startXs[0] - BATTLE.bodyHalfWidth >= stage.left);
  assert.ok(stage.startXs[1] + BATTLE.bodyHalfWidth <= stage.right);
});

test('alignFootY：真ん中で二人とも立てればそこ。立てなければ first の y、second の y、どれもだめなら真ん中', () => {
  const first = { x: 12.5 * TILE, y: rowY(2) };
  const second = { x: 16.5 * TILE, y: rowY(5) };
  const middle = Math.round((first.y + second.y) / 2);
  assert.equal(alignFootY(mapWith([]), first, second), middle);
  // 真ん中（行4）で second が立てない → first の y
  assert.equal(alignFootY(mapWith([[16, 4]]), first, second), first.y);
  // 真ん中で first が立てず、first の y で second が立てない → second の y
  assert.equal(alignFootY(mapWith([[12, 4], [16, 2]]), first, second), second.y);
  // どれでも立てない → 真ん中
  assert.equal(alignFootY(mapWith([[12, 4], [16, 2], [12, 5]]), first, second), middle);
});

test('stageToTown：townOrigin を足した街の位置。townOrigin が null の舞台は Error', () => {
  const map = mapWith([]);
  const y = rowY(1);
  const stage = stageFromTown(map, { x: 15 * TILE, y }, { x: 16.25 * TILE, y });
  assert.deepEqual(stageToTown(stage, 10), { x: stage.townOrigin.x + 10, y });
  assert.throws(() => stageToTown(standardStage(), 10), Error);
});

test('townFacingAt：右向きなら right、左向きなら left', () => {
  const stage = standardStage();
  assert.equal(townFacingAt(stage, 0), 'right');
  assert.equal(townFacingAt(stage, 1), 'left');
});

test('tuning の数値の関係', () => {
  assert.ok(BATTLE.minStageDots >= 4 * BATTLE.bodyHalfWidth);
  assert.ok(BATTLE.minStageDots <= STAGE_VIEW_DOTS);
  assert.ok(COIN.showRangeDots + 2 * BATTLE.bodyHalfWidth <= STAGE_VIEW_DOTS);
  assert.equal(BATTLE.bodyHalfWidth, PERSON.footHalfWidth);
});

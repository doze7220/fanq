/** 責務: 戦闘の舞台（js/rules/battleStage.js）の値・向き・体と体の間・歩きの止め方・足元の範囲（footRange・edgesForFeet・standApart）・後ろの端までの残り（roomBehind）を確かめる。 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { standardStage, facingAt, bodyGap, moveFighters, STAGE_VIEW_DOTS, footRange, edgesForFeet, standApart, roomBehind } from '../js/rules/battleStage.js';
import { BATTLE, BATTLE_VIEW, SCREEN } from '../js/tuning.js';

/** 体の幅の半分（ドット）。 */
const HW = BATTLE.bodyHalfWidth;

/**
 * 許す誤差の中で2つの数が等しいことを確かめる。
 * @param {number} actual 実際の値
 * @param {number} expected 期待する値
 * @returns {void}
 */
function near(actual, expected) {
  assert.ok(Math.abs(actual - expected) < 1e-9, `${actual} !== ${expected}`);
}

/**
 * 始まりの立ち位置に二人を置く。
 * @returns {{ x: number }[]} 二人（x だけ持つ）
 */
function startPair() {
  const stage = standardStage();
  return [{ x: stage.startXs[0] }, { x: stage.startXs[1] }];
}

test('standardStage: 舞台の値は戦闘の画面と始まりの立ち位置から決まり、毎回別のオブジェクト', () => {
  const stage = standardStage();
  assert.equal(stage.left, 0);
  assert.equal(stage.right, SCREEN.width / BATTLE_VIEW.scale);
  assert.deepEqual(stage.startXs, [BATTLE_VIEW.playerX, BATTLE_VIEW.npcX]);
  const other = standardStage();
  assert.notEqual(stage, other);
  assert.notEqual(stage.startXs, other.startXs);
  assert.deepEqual(stage, other);
});

test('facingAt: 左に立つ人は右向き、右に立つ人は左向き。同じ x は Error', () => {
  const stage = standardStage();
  assert.equal(facingAt(stage, 0), 1);
  assert.equal(facingAt(stage, 1), -1);
  const mirror = { left: 0, right: 100, startXs: [70, 30], townOrigin: null };
  assert.equal(facingAt(mirror, 0), -1);
  assert.equal(facingAt(mirror, 1), 1);
  assert.throws(() => facingAt({ left: 0, right: 100, startXs: [50, 50], townOrigin: null }, 0), Error);
});

test('bodyGap: 足元の間から体2つ分を引いた値。向きによらない', () => {
  assert.equal(bodyGap({ x: 100 }, { x: 140 }), 40 - 2 * HW);
  assert.equal(bodyGap({ x: 140 }, { x: 100 }), 40 - 2 * HW);
  assert.equal(bodyGap({ x: 100 }, { x: 100 + 2 * HW }), 0);
  const [a, b] = startPair();
  assert.equal(bodyGap(a, b), BATTLE_VIEW.npcX - BATTLE_VIEW.playerX - 2 * HW);
});

test('moveFighters: 舞台の左端・右端より外へ体が出ない', () => {
  const stage = standardStage();
  const fighters = startPair();
  const moved = moveFighters(fighters, [-10000, 0], stage);
  assert.equal(fighters[0].x, stage.left + HW);
  assert.equal(moved[0], stage.left + HW - stage.startXs[0]);
  assert.equal(moved[1], 0);

  const right = startPair();
  const movedR = moveFighters(right, [0, 10000], stage);
  assert.equal(right[1].x, stage.right - HW);
  assert.equal(movedR[1], stage.right - HW - stage.startXs[1]);
  assert.equal(movedR[0], 0);
});

test('moveFighters: 離れているときは歩きたい量のまま動く', () => {
  const stage = standardStage();
  const fighters = startPair();
  const moved = moveFighters(fighters, [3, -2], stage);
  assert.deepEqual(moved, [3, -2]);
  assert.equal(fighters[0].x, stage.startXs[0] + 3);
  assert.equal(fighters[1].x, stage.startXs[1] - 2);
});

test('moveFighters: 片方だけ前へ歩いてぶつかると体2つ分の所で止まり、相手は動かない', () => {
  const stage = standardStage();
  const fighters = startPair();
  const moved = moveFighters(fighters, [100, 0], stage);
  assert.equal(fighters[1].x, stage.startXs[1]);
  assert.equal(bodyGap(fighters[0], fighters[1]), 0);
  near(fighters[0].x, stage.startXs[1] - 2 * HW);
  near(moved[0], stage.startXs[1] - 2 * HW - stage.startXs[0]);
  assert.equal(moved[1], 0);
});

test('moveFighters: 二人とも前へ歩くと、前へ動いた量の比で分けて止まり重ならない', () => {
  const stage = standardStage();
  const fighters = startPair();
  // 左が 3 に対して右が 1 の量で前へ歩く（合わせて体と体の間より大きい）。
  const gap = bodyGap(fighters[0], fighters[1]);
  const fl = gap * 1.5;
  const fr = gap * 0.5;
  const moved = moveFighters(fighters, [fl, -fr], stage);
  near(bodyGap(fighters[0], fighters[1]), 0);
  // 体がぶつかるまでに動けた分を 3 : 1 で分ける。
  near(moved[0], gap * 0.75);
  near(moved[1], -gap * 0.25);
});

test('moveFighters: 後ろへ下がる相手には、追いつくまで動ける', () => {
  const stage = standardStage();
  const fighters = startPair();
  const gap = bodyGap(fighters[0], fighters[1]);
  // 右が後ろへ（右へ）下がる。左はその分を足してもまだ届かない量だけ進む。
  const moved = moveFighters(fighters, [gap + 4, 4], stage);
  assert.deepEqual(moved, [gap + 4, 4]);
  near(bodyGap(fighters[0], fighters[1]), 0);
  // 下がる量より多く進むと、追いついた所で止まる。
  const chase = startPair();
  const movedChase = moveFighters(chase, [gap + 20, 4], stage);
  near(bodyGap(chase[0], chase[1]), 0);
  near(movedChase[0], gap + 4);
  assert.equal(movedChase[1], 4);
});

test('moveFighters: 添字を入れ替えても同じ位置になる（左右の決め打ちなし）', () => {
  const stage = standardStage();
  const gap = bodyGap(...startPair());
  const steps = [gap * 1.2, -gap * 0.3];

  const normal = startPair();
  const movedNormal = moveFighters(normal, steps, stage);

  const swapped = [normal[0], normal[1]].map((f, i) => ({ x: startPair()[1 - i].x }));
  const movedSwapped = moveFighters(swapped, [steps[1], steps[0]], stage);

  near(swapped[0].x, normal[1].x);
  near(swapped[1].x, normal[0].x);
  near(movedSwapped[0], movedNormal[1]);
  near(movedSwapped[1], movedNormal[0]);
});

test('moveFighters: 鏡の配置（右に立つ人が添字 0）でも鏡の結果になる', () => {
  const stage = standardStage();
  const fighters = startPair();
  const moved = moveFighters(fighters, [20, -20], stage);

  const mirrorFighters = [{ x: stage.right - startPair()[0].x }, { x: stage.right - startPair()[1].x }];
  const movedMirror = moveFighters(mirrorFighters, [-20, 20], stage);
  near(mirrorFighters[0].x, stage.right - fighters[0].x);
  near(mirrorFighters[1].x, stage.right - fighters[1].x);
  near(movedMirror[0], -moved[0]);
  near(movedMirror[1], -moved[1]);
});

test('moveFighters: 戻り値は x に実際に起きた変化と同じ', () => {
  const stage = standardStage();
  const fighters = startPair();
  const before = fighters.map((f) => f.x);
  const moved = moveFighters(fighters, [-1000, 1000], stage);
  near(fighters[0].x - before[0], moved[0]);
  near(fighters[1].x - before[1], moved[1]);
});

test('standardStage: townOrigin は null、STAGE_VIEW_DOTS は戦闘の画面の横のドット数', () => {
  assert.equal(standardStage().townOrigin, null);
  assert.equal(STAGE_VIEW_DOTS, SCREEN.width / BATTLE_VIEW.scale);
  assert.equal(standardStage().right, STAGE_VIEW_DOTS);
});

test('footRange・edgesForFeet: 互いに逆で、渡した座標のまま返す', () => {
  const range = footRange({ left: 100, right: 300 });
  assert.deepEqual(range, { min: 100 + HW, max: 300 - HW });
  assert.deepEqual(edgesForFeet(range.min, range.max), { left: 100, right: 300 });
  assert.deepEqual(footRange(edgesForFeet(40, 90)), { min: 40, max: 90 });
});

test('standApart: 差がくっつく距離以上で範囲の中なら動かない', () => {
  const range = { min: 0, max: 200 };
  assert.deepEqual(standApart(50, 50 + 2 * HW, range), [50, 50 + 2 * HW]);
  assert.deepEqual(standApart(20, 150, range), [20, 150]);
});

test('standApart: 近いと真ん中を中心に bodyGap が 0 まで離れる（同じ x を含む）', () => {
  const range = { min: 0, max: 200 };
  const [a, b] = standApart(100, 103, range);
  near(bodyGap({ x: a }, { x: b }), 0);
  near((a + b) / 2, 101.5);
  const [c, d] = standApart(100, 100, range);
  near(bodyGap({ x: c }, { x: d }), 0);
  near((c + d) / 2, 100);
});

test('standApart: 範囲の端を越えるなら越えない側へ寄る', () => {
  const range = { min: 10, max: 200 };
  const [a, b] = standApart(11, 12, range);
  assert.equal(a, range.min);
  near(bodyGap({ x: a }, { x: b }), 0);
  const [c, d] = standApart(198, 199, range);
  assert.equal(d, range.max);
  near(bodyGap({ x: c }, { x: d }), 0);
  assert.ok(c >= range.min);
});

test('standApart: 範囲がくっつく距離より狭いと Error', () => {
  assert.throws(() => standApart(10, 12, { min: 0, max: 2 * HW - 1 }), Error);
  assert.doesNotThrow(() => standApart(0, 2 * HW, { min: 0, max: 2 * HW }));
});

test('roomBehind: 右向きは左の端まで、左向きは右の端までの残り。端で 0、範囲の外は負', () => {
  const stage = { left: 10, right: 110, startXs: [40, 80], townOrigin: null };
  const range = footRange(stage);
  assert.equal(roomBehind(stage, { x: 50, facing: 1 }), 50 - range.min);
  assert.equal(roomBehind(stage, { x: 50, facing: -1 }), range.max - 50);
  assert.equal(roomBehind(stage, { x: range.min, facing: 1 }), 0);
  assert.equal(roomBehind(stage, { x: range.max, facing: -1 }), 0);
  assert.equal(roomBehind(stage, { x: range.max, facing: 1 }), range.max - range.min);
  assert.equal(roomBehind(stage, { x: range.min, facing: -1 }), range.max - range.min);
  assert.ok(roomBehind(stage, { x: range.min - 1, facing: 1 }) < 0);
  assert.ok(roomBehind(stage, { x: range.max + 1, facing: -1 }) < 0);
});

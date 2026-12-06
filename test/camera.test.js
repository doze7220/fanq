/** 責務: カメラの位置の計算（js/view/camera.js）の中央・端の止まり・整数・小さい街を確かめる。 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { cameraOrigin } from '../js/view/camera.js';
import { VIEW } from '../js/tuning.js';

/** テストで使う、街の広さ（ドット）。 */
const WORLD = { worldW: 960, worldH: 544 };

/**
 * VIEW と街の大きさを入れて cameraOrigin を呼ぶ。
 * @param {number} targetX 対象の x
 * @param {number} targetY 対象の y
 * @param {object} [world] 街の大きさ
 * @returns {{ x: number, y: number }} カメラ位置
 */
function origin(targetX, targetY, world = WORLD) {
  return cameraOrigin({ targetX, targetY, viewW: VIEW.dotsW, viewH: VIEW.dotsH, ...world });
}

test('街の中央では対象が画面の中央に来る', () => {
  const o = origin(480, 272);
  assert.equal(o.x, 480 - VIEW.dotsW / 2);
  assert.equal(o.y, 272 - VIEW.dotsH / 2);
});

test('左上の端では 0 で止まる', () => {
  assert.deepEqual(origin(10, 10), { x: 0, y: 0 });
  assert.deepEqual(origin(-50, -50), { x: 0, y: 0 });
});

test('右下の端では world - view で止まる（街の外を映さない）', () => {
  assert.deepEqual(origin(950, 540), { x: 960 - VIEW.dotsW, y: 544 - VIEW.dotsH });
  assert.deepEqual(origin(5000, 5000), { x: 960 - VIEW.dotsW, y: 544 - VIEW.dotsH });
});

test('結果は整数ドット', () => {
  const o = origin(401.37, 199.62);
  assert.ok(Number.isInteger(o.x));
  assert.ok(Number.isInteger(o.y));
  const e = origin(10.5, 543.5);
  assert.ok(Number.isInteger(e.x) && Number.isInteger(e.y));
});

test('街が画面より小さい軸は 0', () => {
  assert.deepEqual(origin(100, 100, { worldW: 300, worldH: 200 }), { x: 0, y: 0 });
  assert.deepEqual(origin(100, 300, { worldW: 300, worldH: 544 }), { x: 0, y: 300 - VIEW.dotsH / 2 });
});

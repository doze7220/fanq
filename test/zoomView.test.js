/** 責務: ズームの1コマの下地（js/view/zoomView.js の drawZoomedTown）が、地図の奥の端より上だけ渡された空にし、始まりの1コマは今と同じ全面の黒であることを確かめる。 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { drawZoomedTown } from '../js/view/zoomView.js';
import { zoomFrame, farEdgeScreenY } from '../js/view/zoomProjection.js';
import { SCREEN } from '../js/tuning.js';

/** テストで使う、カメラの位置（街のドット）。 */
const CAMERA = { x: 100, y: 60 };

/** テストで使う、戦闘の画面の二人の足元の位置（街のドット）。 */
const ORIGIN = { x: 230, y: 150 };

/**
 * 塗りを記録する偽の ctx を作る。`fillRect` は呼ばれた時点の `fillStyle` と一緒に `fills` に積む。
 * @returns {{ ctx: object, fills: { style: string, rect: number[] }[] }} 偽の ctx と塗りの記録
 */
function fakeCtx() {
  const fills = [];
  const ctx = {
    fillStyle: '',
    globalAlpha: 1,
    save() {},
    restore() {},
    fillRect(x, y, w, h) {
      fills.push({ style: this.fillStyle, rect: [x, y, w, h] });
    },
  };
  return { ctx, fills };
}

/** 何も描かない街の描き方。 */
const townPainter = {
  billboards: [],
  /** 何も描かない。 */
  drawFloorZoomed() {},
  /** 何も描かない。 */
  drawRoofsZoomed() {},
};

/** 何も描かない人の描き方。 */
const personPainter = {
  /** 何も描かない。 */
  drawPersonZoomed() {},
};

/**
 * 偽の ctx と記録する `drawSky` で `drawZoomedTown` を1回呼ぶ。
 * @param {number} t ズームの進み（0〜1）
 * @param {boolean} withSky `drawSky` を渡すか
 * @returns {{ fills: { style: string, rect: number[] }[], skyCalls: number[], frame: object }} 塗りの記録・`drawSky` の第2引数の記録・使った1コマ
 */
function run(t, withSky) {
  const { ctx, fills } = fakeCtx();
  const skyCalls = [];
  const frame = zoomFrame({ camera: CAMERA, origin: ORIGIN, t });
  const options = { frame, townPainter, personPainter, people: [], pair: [] };
  if (withSky) {
    options.drawSky = (c, untilY) => {
      skyCalls.push(untilY);
    };
  }
  drawZoomedTown(ctx, options);
  return { fills, skyCalls, frame };
}

test('始まり（t=0）は drawSky を呼ばず、最初の塗りが画面全体', () => {
  const { fills, skyCalls } = run(0, true);
  assert.deepEqual(skyCalls, []);
  assert.deepEqual(fills[0].rect, [0, 0, SCREEN.width, SCREEN.height]);
});

test('終わり（t=1）は drawSky を地図の奥の端で1回呼び、その下を地面の黒で塗る', () => {
  const { fills, skyCalls, frame } = run(1, true);
  const edge = farEdgeScreenY(frame);
  assert.ok(edge > 0 && edge <= SCREEN.height, `edge ${edge}`);
  assert.deepEqual(skyCalls, [edge]);
  assert.deepEqual(fills[0].rect, [0, edge, SCREEN.width, SCREEN.height - edge]);
});

test('drawSky を渡さないとき（null）は t=1 でも画面全体を塗る', () => {
  const { fills, skyCalls } = run(1, false);
  assert.deepEqual(skyCalls, []);
  assert.deepEqual(fills[0].rect, [0, 0, SCREEN.width, SCREEN.height]);
});

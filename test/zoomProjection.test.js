/** 責務: ズームの計算（js/view/zoomProjection.js）の始まり・終わりの位置合わせ（origin が戦闘の画面の左端・足元の線に来る）・つぶれ方・透明度・位置の補間・時間の割り振り・地図の奥の端の位置を確かめる。 */
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  lerpLineUp,
  zoomTimeline,
  zoomFrame,
  groundToScreen,
  groundRectToScreen,
  farEdgeScreenY,
  billboardPlacement,
  billboardAlpha,
  visibleTileRange,
  screenBoxVisible,
} from '../js/view/zoomProjection.js';
import { PIXEL, BATTLE_VIEW, SCREEN, ZOOM, VIEW, TOWN } from '../js/tuning.js';

/** テストで使う、カメラの位置（街のドット）。 */
const CAMERA = { x: 100, y: 60 };

/**
 * 値が近いことを確かめる。
 * @param {number} a 値
 * @param {number} b 期待値
 * @param {string} [msg] 失敗時の説明
 */
function near(a, b, msg) {
  assert.ok(Math.abs(a - b) < 1e-9, `${msg ?? ''} ${a} != ${b}`);
}

test('始まり（t=0）は街の画面と同じ写し方', () => {
  const origin = { x: 230, y: 150 };
  const f = zoomFrame({ camera: CAMERA, origin, t: 0 });
  assert.equal(f.scale, PIXEL.scale);
  assert.equal(f.squash, 1);
  assert.equal(f.fadeAlpha, 1);
  for (const [wx, wy] of [[100, 60], [230, 150], [400, 300], [5, 7]]) {
    const g = groundToScreen(f, wx, wy);
    near(g.x, (wx - CAMERA.x) * PIXEL.scale);
    near(g.y, (wy - CAMERA.y) * PIXEL.scale);
  }
});

test('終わり（t=1）は origin が (0, footY × scale) に来て、戦闘の画面の x × scale に写る', () => {
  const origin = { x: 233, y: 151 };
  const f = zoomFrame({ camera: CAMERA, origin, t: 1 });
  assert.equal(f.scale, BATTLE_VIEW.scale);
  near(f.squash, Math.sin((ZOOM.lookDownDeg * Math.PI) / 180));
  assert.equal(f.fadeAlpha, 0);
  const o = billboardPlacement(f, origin.x, origin.y);
  assert.equal(o.x, 0);
  assert.equal(o.y, BATTLE_VIEW.footY * BATTLE_VIEW.scale);
  assert.equal(o.scale, BATTLE_VIEW.scale);
  for (const sx of [10, 37, 120]) {
    const p = billboardPlacement(f, origin.x + sx, origin.y);
    assert.equal(p.x, sx * BATTLE_VIEW.scale);
    assert.equal(p.y, BATTLE_VIEW.footY * BATTLE_VIEW.scale);
  }
});

test('t=0 はカメラだけで決まる（origin を変えても同じ）、t=1 は origin だけで決まる（カメラを変えても同じ）', () => {
  const pts = [[100, 60], [230, 150], [400, 300]];
  const a = zoomFrame({ camera: CAMERA, origin: { x: 230, y: 150 }, t: 0 });
  const b = zoomFrame({ camera: CAMERA, origin: { x: 17, y: 33 }, t: 0 });
  for (const [wx, wy] of pts) {
    const ga = groundToScreen(a, wx, wy);
    const gb = groundToScreen(b, wx, wy);
    near(ga.x, gb.x);
    near(ga.y, gb.y);
  }
  const origin = { x: 230, y: 150 };
  const c = zoomFrame({ camera: CAMERA, origin, t: 1 });
  const d = zoomFrame({ camera: { x: 3, y: 9 }, origin, t: 1 });
  for (const [wx, wy] of pts) {
    const gc = groundToScreen(c, wx, wy);
    const gd = groundToScreen(d, wx, wy);
    near(gc.x, gd.x);
    near(gc.y, gd.y);
  }
});

test('立て看板の足元は、つぶれ方によらず足元の線の上にある', () => {
  const origin = { x: 200, y: 120 };
  for (const t of [0, 0.3, 0.7, 1]) {
    const f = zoomFrame({ camera: CAMERA, origin, t });
    near(groundToScreen(f, 150, origin.y).y, f.anchorY, `t=${t}`);
    const d = 10;
    near(groundToScreen(f, origin.x, origin.y + d).y, f.anchorY + d * f.scale * f.squash, `t=${t}`);
    const base = billboardPlacement(f, origin.x, origin.y);
    const lifted = billboardPlacement(f, origin.x, origin.y, -20);
    assert.equal(base.y, Math.round(f.anchorY));
    assert.equal(lifted.y, Math.round(f.anchorY - 20 * f.scale));
    assert.equal(lifted.scale, f.scale);
  }
});

test('透明度：始まり 1・終わり 0、手前だけが薄くなる', () => {
  const origin = { x: 200, y: 120 };
  const f0 = zoomFrame({ camera: CAMERA, origin, t: 0 });
  const f1 = zoomFrame({ camera: CAMERA, origin, t: 1 });
  assert.equal(f0.fadeAlpha, 1);
  assert.equal(f1.fadeAlpha, 0);
  const fm = zoomFrame({ camera: CAMERA, origin, t: 0.5 });
  assert.ok(fm.fadeAlpha > 0 && fm.fadeAlpha < 1);
  assert.equal(billboardAlpha(fm, 121), fm.fadeAlpha);
  assert.equal(billboardAlpha(fm, 120), 1);
  assert.equal(billboardAlpha(fm, 90), 1);
});

test('lerpLineUp：端の位置と歩いた距離', () => {
  const start = { player: { x: 100, y: 50 }, opponent: { x: 140, y: 70 } };
  const lu = { player: { x: 112, y: 60 }, opponent: { x: 150, y: 60 } };
  const l0 = lerpLineUp(start, lu, 0);
  assert.deepEqual([l0.player.x, l0.player.y, l0.player.walked], [100, 50, 0]);
  assert.equal(l0.opponent.walked, 0);
  const l1 = lerpLineUp(start, lu, 1);
  assert.equal(l1.player.x, lu.player.x);
  assert.equal(l1.opponent.y, lu.opponent.y);
  near(l1.player.walked, Math.hypot(lu.player.x - 100, lu.player.y - 50));
  const lm = lerpLineUp(start, lu, 0.5);
  near(lm.player.x, (100 + lu.player.x) / 2);
  const lo = lerpLineUp(start, lu, 2);
  assert.equal(lo.player.x, lu.player.x);
  assert.equal(lerpLineUp(start, lu, -1).player.x, 100);
});

test('zoomTimeline：in・out の端と done', () => {
  const total = ZOOM.lineUpMs + ZOOM.zoomMs;
  const i0 = zoomTimeline(0, 'in');
  assert.deepEqual(i0, { lineUp: 0, zoom: 0, done: false });
  const i1 = zoomTimeline(ZOOM.lineUpMs, 'in');
  assert.equal(i1.lineUp, 1);
  assert.equal(i1.zoom, 0);
  assert.equal(i1.done, false);
  const i2 = zoomTimeline(total, 'in');
  assert.deepEqual(i2, { lineUp: 1, zoom: 1, done: true });
  assert.equal(zoomTimeline(total - 1, 'in').done, false);
  const o0 = zoomTimeline(0, 'out');
  assert.deepEqual(o0, { lineUp: 0, zoom: 1, done: false });
  const o1 = zoomTimeline(ZOOM.zoomMs, 'out');
  assert.deepEqual(o1, { lineUp: 0, zoom: 0, done: true });
  assert.equal(zoomTimeline(ZOOM.zoomMs - 1, 'out').done, false);
  assert.ok(Math.abs(zoomTimeline(ZOOM.zoomMs / 2, 'out').zoom - 0.5) < 1e-9);
  // 逆の並び直しが無い：途中も、zoomMs 以降も lineUp は 0
  for (const ms of [1, ZOOM.zoomMs / 2, ZOOM.zoomMs, total]) {
    assert.equal(zoomTimeline(ms, 'out').lineUp, 0);
  }
  assert.equal(zoomTimeline(total, 'out').zoom, 0);
});

test('groundRectToScreen：隣のマスの間にすき間が出ない', () => {
  const f = zoomFrame({ camera: CAMERA, origin: { x: 200, y: 120 }, t: 0.37 });
  const a = groundRectToScreen(f, 160, 112, 16, 16);
  const b = groundRectToScreen(f, 176, 112, 16, 16);
  const c = groundRectToScreen(f, 160, 128, 16, 16);
  assert.equal(a.x + a.w, b.x);
  assert.equal(a.y + a.h, c.y);
  const f0 = zoomFrame({ camera: CAMERA, origin: { x: 200, y: 120 }, t: 0 });
  assert.deepEqual(groundRectToScreen(f0, 160, 112, 16, 16), {
    x: (160 - CAMERA.x) * PIXEL.scale,
    y: (112 - CAMERA.y) * PIXEL.scale,
    w: 16 * PIXEL.scale,
    h: 16 * PIXEL.scale,
  });
});

test('farEdgeScreenY：t=0 は 0 以下、床の行 0 の上端と同じ、t=1 はカメラによらない', () => {
  const origin = { x: 200, y: 120 };
  const f0 = zoomFrame({ camera: CAMERA, origin, t: 0 });
  assert.equal(farEdgeScreenY(f0), -CAMERA.y * PIXEL.scale);
  assert.ok(farEdgeScreenY(f0) <= 0);
  for (const t of [0, 0.2, 0.37, 0.5, 0.8, 1]) {
    const f = zoomFrame({ camera: CAMERA, origin, t });
    assert.equal(farEdgeScreenY(f), groundRectToScreen(f, 0, 0, TOWN.tileDots, TOWN.tileDots).y, `t=${t}`);
  }
  const sin = Math.sin((ZOOM.lookDownDeg * Math.PI) / 180);
  const expected = Math.round(
    BATTLE_VIEW.footY * BATTLE_VIEW.scale - origin.y * BATTLE_VIEW.scale * sin,
  );
  const a = zoomFrame({ camera: CAMERA, origin, t: 1 });
  const b = zoomFrame({ camera: { x: 3, y: 9 }, origin, t: 1 });
  assert.equal(farEdgeScreenY(a), expected);
  assert.equal(farEdgeScreenY(b), expected);
});

test('visibleTileRange：t=0 で街の画面のマスを含み、地図の中に収まる', () => {
  const map = { cols: 60, rows: 34, tileDots: TOWN.tileDots };
  const f = zoomFrame({ camera: CAMERA, origin: { x: 200, y: 120 }, t: 0 });
  const r = visibleTileRange(f, map);
  assert.ok(r.c0 <= Math.floor(CAMERA.x / map.tileDots));
  assert.ok(r.c1 >= Math.floor((CAMERA.x + VIEW.dotsW - 1) / map.tileDots));
  assert.ok(r.r0 <= Math.floor(CAMERA.y / map.tileDots));
  assert.ok(r.r1 >= Math.floor((CAMERA.y + VIEW.dotsH - 1) / map.tileDots));
  for (const t of [0, 0.5, 1]) {
    const q = visibleTileRange(zoomFrame({ camera: CAMERA, origin: { x: 200, y: 120 }, t }), map);
    assert.ok(q.c0 >= 0 && q.r0 >= 0 && q.c1 <= map.cols - 1 && q.r1 <= map.rows - 1);
    assert.ok(q.c0 <= q.c1 && q.r0 <= q.r1);
  }
});

test('screenBoxVisible：画面の内外', () => {
  const box = { left: -8, top: -32, right: 8, bottom: 0 };
  assert.equal(screenBoxVisible({ x: 400, y: 300, scale: 2 }, box), true);
  assert.equal(screenBoxVisible({ x: -17, y: 300, scale: 2 }, box), false);
  assert.equal(screenBoxVisible({ x: -10, y: 300, scale: 2 }, box), true);
  assert.equal(screenBoxVisible({ x: SCREEN.width + 17, y: 300, scale: 2 }, box), false);
  assert.equal(screenBoxVisible({ x: 400, y: -1, scale: 2 }, box), false);
  assert.equal(screenBoxVisible({ x: 400, y: SCREEN.height + 63, scale: 2 }, box), true);
  assert.equal(screenBoxVisible({ x: 400, y: SCREEN.height + 64, scale: 2 }, box), false);
});

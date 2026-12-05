/**
 * 責務: 立て看板を足元の y の順（奥＝画面の上から先）に並べて描く。
 * oz を import しない（何も import しない）。
 */

/**
 * 立て看板（壁・置き物・人など、足元の y で前後が決まるもの）。`footY`・`x` は街のドット。
 * @typedef {{ footY: number, x: number, draw(ctx: CanvasRenderingContext2D, cam: { x: number, y: number }): void }} Billboard
 */

/**
 * 立て看板を足元の y の昇順（同じなら x の昇順）に並べ、順に `draw(ctx, cam)` を呼ぶ。
 * 元の配列は並べ替えず、写しを並べる。
 * @param {CanvasRenderingContext2D} ctx 描く先
 * @param {Billboard[]} items 立て看板の一覧
 * @param {{ x: number, y: number }} cam カメラの位置（画面の左上に当たる街のドット位置）
 * @returns {void}
 */
export function drawInDepthOrder(ctx, items, cam) {
  const sorted = items.slice().sort((a, b) => a.footY - b.footY || a.x - b.x);
  for (const item of sorted) item.draw(ctx, cam);
}

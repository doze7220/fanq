/**
 * 責務: 立て看板を足元の y の順（奥＝画面の上から先）に並べて描く。
 * oz を import しない（何も import しない）。
 */

/**
 * 立て看板（壁・置き物・人など、足元の y で前後が決まるもの）。`footY`・`x` は街のドット。
 * `draw` はふつうの街の画面の描き方。`drawZoomed`（任意）はズームの1コマの描き方で、
 * `frame` は `zoomProjection.js` の `ZoomFrame`、`alpha` は透明度（0〜1）。
 * @typedef {{
 *   footY: number,
 *   x: number,
 *   draw(ctx: CanvasRenderingContext2D, cam: { x: number, y: number }): void,
 *   drawZoomed?: (ctx: CanvasRenderingContext2D, frame: import('./zoomProjection.js').ZoomFrame, alpha: number) => void,
 * }} Billboard
 */

/**
 * 足元の y の昇順（同じなら x の昇順）に並べた写しを返す。元の配列は並べ替えない。
 * `draw` を持たないもの（ズームの人の立て看板など）も、`footY`・`x` があれば並べられる。
 * @template {{ footY: number, x: number }} T
 * @param {T[]} items 並べるものの一覧
 * @returns {T[]} 並べた写し
 */
export function sortByDepth(items) {
  return items.slice().sort((a, b) => a.footY - b.footY || a.x - b.x);
}

/**
 * 立て看板を `sortByDepth` の順に並べ、順に `draw(ctx, cam)` を呼ぶ。
 * @param {CanvasRenderingContext2D} ctx 描く先
 * @param {Billboard[]} items 立て看板の一覧
 * @param {{ x: number, y: number }} cam カメラの位置（画面の左上に当たる街のドット位置）
 * @returns {void}
 */
export function drawInDepthOrder(ctx, items, cam) {
  for (const item of sortByDepth(items)) item.draw(ctx, cam);
}

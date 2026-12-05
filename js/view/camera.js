/**
 * 責務: カメラの位置（画面の左上が街のどこに当たるか、ドット単位）の計算。
 * oz を import しない（test/ から読む）。何も import しない純粋な関数だけを持つ。
 */

/**
 * カメラの位置。画面の左上に当たる街のドット位置（整数）。
 * @typedef {{ x: number, y: number }} CameraOrigin
 */

/**
 * 1軸ぶんのカメラ位置。対象を画面の中央に置き、街の端では止める。街が画面より小さい軸は 0。
 * @param {number} target 対象の位置（ドット）
 * @param {number} view 画面の大きさ（ドット）
 * @param {number} world 街の大きさ（ドット）
 * @returns {number} 整数のカメラ位置
 */
function axisOrigin(target, view, world) {
  const max = world - view;
  if (max <= 0) return 0;
  return Math.min(Math.max(Math.round(target - view / 2), 0), max);
}

/**
 * 対象（プレイヤー）を画面の中央に置くカメラの位置を求める。街の端では止まり、街の外を映さない。
 * @param {{ targetX: number, targetY: number, viewW: number, viewH: number, worldW: number, worldH: number }} p
 *   対象の位置・画面の大きさ・街の大きさ（すべてドット）
 * @returns {CameraOrigin} 画面の左上が当たる街のドット位置（整数）
 */
export function cameraOrigin({ targetX, targetY, viewW, viewH, worldW, worldH }) {
  return {
    x: axisOrigin(targetX, viewW, worldW),
    y: axisOrigin(targetY, viewH, worldH),
  };
}

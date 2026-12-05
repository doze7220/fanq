/**
 * 責務: 人の足元の四角が街のその位置に立てるかの判定（建物・置き物・街の外の当たり）と、当たりを考えた移動。
 * 人が立てるかの判定はここだけで行う。マス1つが通れるかは map.isSolidTile に聞き、ここで記号の表（solid）や建物の裏の帯を見ない。
 */
import { PERSON } from '../tuning.js';

/**
 * 人の足元の四角が、街のその位置に立てるかを返す。
 * 境界の扱い（半開区間）: 足元の四角は横 [x − footHalfWidth, x + footHalfWidth)・縦 [y − footHeight, y)。
 * 重なるマスは、列 floor(左 / tileDots) 〜 ceil(右 / tileDots) − 1、行 floor(上 / tileDots) 〜 ceil(下 / tileDots) − 1。
 * 右端・下端がマスの境目にちょうど乗ったときは、次のマス（右隣・下隣）に重なると数えない。
 * よって、マスの下辺の中央に置いた足元の点は、そのマス1つだけに重なる（下のマスが建物でも立てる）。
 * 街の中に収まる条件は 左 ≥ 0・上 ≥ 0・右 ≤ widthDots・下 ≤ heightDots。街の外は通れないものとして扱う。
 * @param {{ tileDots: number, widthDots: number, heightDots: number, isSolidTile: function(number, number): boolean }} map 街の地図
 * @param {number} x 足元の点のx（ドット）
 * @param {number} y 足元の点のy（ドット）
 * @returns {boolean} 立てるなら真
 */
export function canStand(map, x, y) {
  const left = x - PERSON.footHalfWidth;
  const right = x + PERSON.footHalfWidth;
  const top = y - PERSON.footHeight;
  const bottom = y;
  if (left < 0 || top < 0 || right > map.widthDots || bottom > map.heightDots) return false;
  const colFrom = Math.floor(left / map.tileDots);
  const colTo = Math.ceil(right / map.tileDots) - 1;
  const rowFrom = Math.floor(top / map.tileDots);
  const rowTo = Math.ceil(bottom / map.tileDots) - 1;
  for (let row = rowFrom; row <= rowTo; row += 1) {
    for (let col = colFrom; col <= colTo; col += 1) {
      if (map.isSolidTile(col, row)) return false;
    }
  }
  return true;
}

/**
 * 当たりを考えて動かす。x と y を別々に動かし（先に x、次に y）、動いた先で立てなければその軸は動かさない（壁に沿って滑る）。
 * 壁との隙間は1ドット未満で残ってよい。
 * @param {{ tileDots: number, widthDots: number, heightDots: number, isSolidTile: function(number, number): boolean }} map 街の地図
 * @param {number} x 今の足元のx（ドット）
 * @param {number} y 今の足元のy（ドット）
 * @param {number} dx x の動き（ドット）
 * @param {number} dy y の動き（ドット）
 * @returns {{ x: number, y: number, blockedX: boolean, blockedY: boolean }} 動いた後の位置と、各軸が止められたか
 */
export function moveWithCollision(map, x, y, dx, dy) {
  let nx = x;
  let ny = y;
  let blockedX = false;
  let blockedY = false;
  if (dx !== 0) {
    if (canStand(map, x + dx, y)) nx = x + dx;
    else blockedX = true;
  }
  if (dy !== 0) {
    if (canStand(map, nx, y + dy)) ny = y + dy;
    else blockedY = true;
  }
  return { x: nx, y: ny, blockedX, blockedY };
}

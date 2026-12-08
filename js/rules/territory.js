/**
 * 責務: 縄張り（点が縄張りの四角に入るかの判定・縄張りの中の立てる点・縄張り持ちが見せに行ってよい相手か・縄張りへ戻る行き先）を求める。
 * これらはここだけで求め、街の作成・予定・うろつき・見せに行く判断・テストで数え直さない。通れるかは見ず、乱数は引かない。
 */
import { TERRITORY } from '../tuning.js';

/**
 * 縄張り1か所。
 * @typedef {object} Territory
 * @property {{ colMin: number, colMax: number, rowMin: number, rowMax: number }} rect 縄張りの四角（TERRITORY.rects の要素。マスの列・行、両端を含む）
 * @property {{ x: number, y: number }[]} spots 縄張りの中の立てる点（town.candidates のうち四角に入るもの。candidates の並びのまま）
 */

/**
 * 足元の点が入るマスを求める。列 = floor(x / tileDots)、行 = ceil(y / tileDots) − 1（マスの足元の点（下辺の中央）はそのマスに入る）。
 * townPath.js の startTileOf と同じ式（どちらかを変えるときはもう片方も合わせる）。
 * @param {{ tileDots: number }} map 街の地図
 * @param {number} x 足元の点のx
 * @param {number} y 足元の点のy
 * @returns {{ col: number, row: number }} マス
 */
function tileOfPoint(map, x, y) {
  return { col: Math.floor(x / map.tileDots), row: Math.ceil(y / map.tileDots) - 1 };
}

/**
 * マスが四角に入るか（両端を含む）。
 * @param {{ colMin: number, colMax: number, rowMin: number, rowMax: number }} rect 四角
 * @param {{ col: number, row: number }} tile マス
 * @returns {boolean} 入れば真
 */
function rectHasTile(rect, tile) {
  return tile.col >= rect.colMin && tile.col <= rect.colMax && tile.row >= rect.rowMin && tile.row <= rect.rowMax;
}

/**
 * 縄張りの一覧を求める。街を作るときに1回だけ呼ぶ。立てる点が無い縄張りがあれば Error。
 * @param {{ tileDots: number }} map 街の地図
 * @param {{ x: number, y: number }[]} candidates 立てる点の一覧（standCandidates の結果）
 * @param {readonly { colMin: number, colMax: number, rowMin: number, rowMax: number }[]} [rects] 縄張りの四角（省略は TERRITORY.rects）
 * @returns {Territory[]} 縄張り（rects と同じ並び）
 */
export function createTerritories(map, candidates, rects = TERRITORY.rects) {
  return rects.map((rect, index) => {
    const spots = candidates.filter((p) => rectHasTile(rect, tileOfPoint(map, p.x, p.y)));
    if (spots.length === 0) throw new Error(`territory ${index} has no standable spot`);
    return { rect, spots };
  });
}

/**
 * 足元の点が縄張りの中か。点のマスが四角に入れば真。
 * @param {{ tileDots: number }} map 街の地図
 * @param {Territory} territory 縄張り
 * @param {{ x: number, y: number }} point 足元の点
 * @returns {boolean} 中なら真
 */
export function isInTerritory(map, territory, point) {
  return rectHasTile(territory.rect, tileOfPoint(map, point.x, point.y));
}

/**
 * 人の縄張りを返す（town.territories[person.territory.index]）。
 * @param {{ territories: Territory[] }} town 街の状態
 * @param {{ territory?: { index: number, keeper: boolean } }} person 人
 * @returns {Territory|null} 縄張り。person.territory が無い（プレイヤー・手で作った NPC）なら null
 */
export function territoryOf(town, person) {
  if (!person.territory) return null;
  return town.territories[person.territory.index] ?? null;
}

/**
 * 縄張り持ちで、自分の縄張りの外にいるか。縄張りが無い人・歩き回る NPC は偽。
 * @param {{ map: object, territories: Territory[] }} town 街の状態
 * @param {{ x: number, y: number, territory?: { index: number, keeper: boolean } }} person 人
 * @returns {boolean} 縄張りへ戻らなければならないなら真
 */
export function mustReturnToTerritory(town, person) {
  if (!person.territory || !person.territory.keeper) return false;
  const territory = territoryOf(town, person);
  if (!territory) return false;
  return !isInTerritory(town.map, territory, person);
}

/**
 * 縄張りへ戻る行き先。自分の縄張りの立てる点のうち、足元の点に一番近い点（距離の2乗が最小、同じなら spots の並びで先）のマス。
 * @param {{ map: object, territories: Territory[] }} town 街の状態
 * @param {{ x: number, y: number, territory?: { index: number, keeper: boolean } }} person 縄張りのある人
 * @returns {{ col: number, row: number }|null} 行き先のマス。縄張りが無ければ null
 */
export function homeTile(town, person) {
  const territory = territoryOf(town, person);
  if (!territory) return null;
  let best = null;
  let bestDist = Infinity;
  for (const spot of territory.spots) {
    const dx = spot.x - person.x;
    const dy = spot.y - person.y;
    const dist = dx * dx + dy * dy;
    if (dist < bestDist) {
      bestDist = dist;
      best = spot;
    }
  }
  return best ? tileOfPoint(town.map, best.x, best.y) : null;
}

/**
 * challenger が target に見せに行ってよいか。challenger が縄張り持ちで target が challenger の縄張りの外にいれば偽、それ以外は真。
 * @param {{ map: object, territories: Territory[] }} town 街の状態
 * @param {{ territory?: { index: number, keeper: boolean } }} challenger 見せに行く側
 * @param {{ x: number, y: number }} target 見せられる側
 * @returns {boolean} 見せに行ってよければ真
 */
export function mayApproach(town, challenger, target) {
  if (!challenger.territory || !challenger.territory.keeper) return true;
  const territory = territoryOf(town, challenger);
  if (!territory) return true;
  return isInTerritory(town.map, territory, target);
}

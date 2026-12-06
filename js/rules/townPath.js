/**
 * 責務: 入口まで歩く道のり：マスの上の道のり（4方向の幅優先）を求めることと、道のりに沿った1回分の歩き。
 * 通れるマスは js/rules/walkable.js の canStand だけで決め、歩きは js/rules/people.js の walkPerson に任せる（記号の表を見ない）。
 */
import { canStand } from './walkable.js';
import { walkPerson } from './people.js';

/**
 * 点に着いたと見なす差（ドット）。両軸の差がこれ以下なら着いたとする。
 * @type {number}
 */
const PATH_EPS = 1e-6;

/**
 * 道のりを探すときの4方向（右・左・下・上の順。同じ地図なら同じ道のりになる）。
 * @type {ReadonlyArray<{ dc: number, dr: number }>}
 */
const DIRS = Object.freeze([
  Object.freeze({ dc: 1, dr: 0 }),
  Object.freeze({ dc: -1, dr: 0 }),
  Object.freeze({ dc: 0, dr: 1 }),
  Object.freeze({ dc: 0, dr: -1 }),
]);

/**
 * マスの足元の点（マスの下辺の中央）を返す。
 * @param {{ tileDots: number }} map 街の地図
 * @param {number} col 列
 * @param {number} row 行
 * @returns {{ x: number, y: number }} 足元の点（ドット）
 */
function footPoint(map, col, row) {
  return { x: col * map.tileDots + map.tileDots / 2, y: (row + 1) * map.tileDots };
}

/**
 * マスの足元の点に立てるか（通れるマスか）を返す。街の外のマスは偽。通れるかは canStand だけで決める。
 * @param {{ tileDots: number, cols: number, rows: number }} map 街の地図
 * @param {number} col 列
 * @param {number} row 行
 * @returns {boolean} 通れるなら真
 */
function passable(map, col, row) {
  if (col < 0 || row < 0 || col >= map.cols || row >= map.rows) return false;
  const p = footPoint(map, col, row);
  return canStand(map, p.x, p.y);
}

/**
 * 足元の点から、始まりのマス（足元の点の真上のマス）を求める。
 * @param {{ tileDots: number }} map 街の地図
 * @param {number} x 足元のx（ドット）
 * @param {number} y 足元のy（ドット）
 * @returns {{ col: number, row: number }} マス
 */
function startTileOf(map, x, y) {
  return { col: Math.floor(x / map.tileDots), row: Math.ceil(y / map.tileDots) - 1 };
}

/**
 * 足元の点から入口のマスまでの道のり（マスの足元の点の列）を、4方向の幅優先で求める。
 * 始まりのマスの点から目的のマスの点まで、両端を含む。隣どうしの点は1つの軸で tileDots 離れる。
 * 始まりのマスが通れない・目的のマスが通れない・着けないときは null。
 * @param {{ tileDots: number, cols: number, rows: number, widthDots: number, heightDots: number, isSolidTile: function(number, number): boolean }} map 街の地図
 * @param {number} fromX 今の足元のx（ドット）
 * @param {number} fromY 今の足元のy（ドット）
 * @param {number} goalCol 目的のマスの列
 * @param {number} goalRow 目的のマスの行
 * @returns {Array<{ x: number, y: number }>|null} 足元の点の配列。着けなければ null
 */
export function findPath(map, fromX, fromY, goalCol, goalRow) {
  const start = startTileOf(map, fromX, fromY);
  if (!passable(map, start.col, start.row) || !passable(map, goalCol, goalRow)) return null;
  const key = (c, r) => r * map.cols + c;
  const prev = new Map();
  prev.set(key(start.col, start.row), -1);
  const queue = [start];
  let head = 0;
  let found = start.col === goalCol && start.row === goalRow;
  while (!found && head < queue.length) {
    const cur = queue[head];
    head += 1;
    for (const d of DIRS) {
      const c = cur.col + d.dc;
      const r = cur.row + d.dr;
      if (prev.has(key(c, r)) || !passable(map, c, r)) continue;
      prev.set(key(c, r), key(cur.col, cur.row));
      queue.push({ col: c, row: r });
      if (c === goalCol && r === goalRow) {
        found = true;
        break;
      }
    }
  }
  if (!found) return null;
  const path = [];
  for (let k = key(goalCol, goalRow); k !== -1; k = prev.get(k)) {
    path.push(footPoint(map, k % map.cols, Math.floor(k / map.cols)));
  }
  return path.reverse();
}

/**
 * 道のりに沿って、人を1回分歩かせる。path は書き換える（着いた点を先頭から取り除く）。
 * 歩き方: 先頭の点へ1つの軸ずつ歩く（x の差が PATH_EPS より大きければ x だけ、そうでなければ y だけ）。
 * 点を行き過ぎないよう、歩く時間を Math.min(残りの dt, 差 / speed × 1000) に切り詰めて walkPerson を呼ぶ。
 * 点に着いたら先頭を取り除き、残りの dt で次の点へ続ける（刻みが大きくても道のりから外れない）。
 * walkPerson が止められたら（blocked）そのティックはやめて偽。path が空になったら止まって真。
 * なぜ壁で詰まらないか: 始まりのマスへは x を先に、次に y を合わせる。人の足元の四角は始まりのマスに必ず重なっていて、
 * x を合わせる間の四角は今の四角の列の中、y を合わせる間はそのマスの列と今の四角の行の中に収まるので、どちらも立てる所だけを通る。
 * その後は隣り合う通れるマスの足元の点どうしを1つの軸で動くので、足元の四角（横 10・縦 4 ドット）は2つの通れるマスの中にだけ重なる。
 * @param {object} map 街の地図
 * @param {import('./people.js').Person} person 歩かせる人（書き換える）
 * @param {Array<{ x: number, y: number }>} path 道のり（書き換える）
 * @param {number} speed 速さ（ドット／秒）
 * @param {number} dt 経過時間（ミリ秒）
 * @returns {boolean} 道のりの終わりに着いたら真
 */
export function stepAlongPath(map, person, path, speed, dt) {
  let rest = dt;
  while (path.length > 0 && rest > 0) {
    const target = path[0];
    const dx = target.x - person.x;
    const dy = target.y - person.y;
    if (Math.abs(dx) <= PATH_EPS && Math.abs(dy) <= PATH_EPS) {
      path.shift();
      continue;
    }
    const alongX = Math.abs(dx) > PATH_EPS;
    const diff = alongX ? Math.abs(dx) : Math.abs(dy);
    const ms = Math.min(rest, (diff / speed) * 1000);
    const dirX = alongX ? Math.sign(dx) : 0;
    const dirY = alongX ? 0 : Math.sign(dy);
    const r = walkPerson(map, person, dirX, dirY, speed, ms);
    if (r.blocked) return false;
    rest -= ms;
  }
  if (path.length === 0) {
    walkPerson(map, person, 0, 0, speed, 0);
    return true;
  }
  return false;
}

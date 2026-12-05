/**
 * 責務: 街の地図のデータ（マスの並びの文字）と記号の表、地図の読み取りとマスの問い合わせ（マス1つが通れるかの判定を含む）。
 * 通れる所の受け持ち: マス1つが通れるか（記号の表の solid と建物の裏の帯）は isSolidTile だけが決める。人の足元の四角が立てるかは js/rules/walkable.js だけが決める。ほかのファイルは記号の表の solid を見て通れるかを判断しない。
 * 記号を足すときの書き足す所: 記号の表 TILE_LEGEND（ここ）、描画の js/view/townView.js の記号ごとの絵の対応、js/view/townArt.js の絵。
 */
import { TOWN } from '../tuning.js';

/**
 * 記号の表の1行（マス1種類の性質）を作って凍結する。
 * @param {string|null} ground 床の種類（'road'・'sidewalk'・'grass'・'roof'）。床を描かないなら null
 * @param {string|null} building 建物の種類（'shop'・'diner'・'motel'）。建物でなければ null
 * @param {string|null} part 建物の部品（'roof'・'wall'・'door'）。建物でなければ null
 * @param {string|null} prop 置き物の種類（'trash'・'tree'・'lamp'）。無ければ null
 * @param {boolean} solid 通れないなら真（建物の裏の帯の決まりは isSolidTile が足す）
 * @returns {Readonly<{ground: string|null, building: string|null, part: string|null, prop: string|null, solid: boolean}>} 記号の表の1行
 */
function legendEntry(ground, building, part, prop, solid) {
  return Object.freeze({ ground, building, part, prop, solid });
}

/**
 * 記号の表（文字 → マスの性質）。ground は床、building・part は建物、prop は置き物、solid は通れないか。
 * @type {Readonly<Record<string, Readonly<{ground: string|null, building: string|null, part: string|null, prop: string|null, solid: boolean}>>>}
 */
export const TILE_LEGEND = Object.freeze({
  '.': legendEntry('road', null, null, null, false),
  ',': legendEntry('sidewalk', null, null, null, false),
  ':': legendEntry('grass', null, null, null, false),
  '@': legendEntry('sidewalk', null, null, null, false),
  s: legendEntry('roof', 'shop', 'roof', null, true),
  S: legendEntry(null, 'shop', 'wall', null, true),
  d: legendEntry('roof', 'diner', 'roof', null, true),
  D: legendEntry(null, 'diner', 'wall', null, true),
  1: legendEntry(null, 'diner', 'door', null, true),
  m: legendEntry('roof', 'motel', 'roof', null, true),
  M: legendEntry(null, 'motel', 'wall', null, true),
  2: legendEntry(null, 'motel', 'door', null, true),
  u: legendEntry('sidewalk', null, null, 'trash', true),
  T: legendEntry('grass', null, null, 'tree', true),
  i: legendEntry('sidewalk', null, null, 'lamp', true),
});

/**
 * 街の地図の文字の並び（34行×60文字。1文字が1マス）。記号の意味は TILE_LEGEND。
 * 外周と十字の道路で4つの区画に分け、道路沿いに歩道、区画に建物・公園（芝生と木）を置く。
 * @type {string[]}
 */
export const TOWN_ROWS = [
  '............................................................',
  '............................................................',
  '............................................................',
  '...,i,,,,,,,,,,,,,,,,,,,,,,,...,,,,,,,,,,,,,,,,,,,,,,,,,,...',
  '...,:::::::::::::::::::::::,...,::::::::::::::::::::::::,...',
  '...,:T::T:::T:::T:::T:::T::,...,:::T::::T::::T::::T:::T:,...',
  '...,::T::::::::::::::::::T:i...,:T::T:::::::::::::::::::,...',
  '...,:::::::::::::::::::::::,...,::::::::::::::::::::::T:,...',
  '...,:sssssss::ddddddddd::::,...i::mmmmmmmmmmmmmmm::ssss:,...',
  '...,:sssssss::ddddddddd::::,...,::mmmmmmmmmmmmmmm::ssss:,...',
  '...u:SSSSSSS::DDDDDDDDD::::,...,::MMMMMMMMMMMMMMM::SSSS:u...',
  '...,:SSSSSSS::DDDD1DDDD::::,...,::MMMMMMM2MMMMMMM::SSSS:,...',
  '...,,,,,,,,,,,,,,,,,,,,,,,,,...u,,,,,,,,,,,,,,,,,,,,,,,,,...',
  '...,,,i,,u,,,i,,,,,,,,u,i,,,...,,,i,,,u,,,,,,,,,,,,,i,u,,...',
  '...,,,,,,,i,,,,,,,,,i,,,,,,,...,,,,,,,,,i,,,,,,,,,i,,,,,,...',
  '............................................................',
  '............................................................',
  '............................................................',
  '...,,,,,,,i,,,,,,,,,i,,,,,,@...,,,,,,,,,i,,,,,,,,,i,,,,,,...',
  '...,,,,,,,,,,,,,,,,,,,,,,,,,...,,,,,,,,,,,,,,,,,,,,,,,,,,...',
  '...,,,,,i,,u,,,,,,,,,,,,i,uu...,,,,i,,,,,,,,,,,,u,,,,i,,,...',
  '...,:ssssssss::sssssssssss:,...,:sssssssss::sssssss:::::,...',
  '...,:ssssssss::sssssssssss:,...,:sssssssss::sssssss:::::,...',
  '...,:SSSSSSSS::SSSSSSSSSSS:,...,:SSSSSSSSS::SSSSSSS:::::,...',
  '...,:SSSSSSSS::SSSSSSSSSSS:i...,:SSSSSSSSS::SSSSSSS:::::,...',
  '...,,,,,,,,,,,,,,,,,,,,,,,,,...,,,,,,,,,,,,,,,,,,,,,,,,,,...',
  '...,,,,,,i,,,,u,,,,,,,,,i,,,...i,,,,,,,,i,,,,u,,,,,,i,,,,...',
  '...,:T:::::::::::::::::::::,...,:T:::::::::::::::::::T::,...',
  '...,::T:::T::::T::::T:::T::,...,::T:::T:::::T:::T:::T:::i...',
  '...,:::::::::::::::::::::::,...,:::::::::::::T::::::::::,...',
  '...,,,,,,,,,,,,,,,,,i,,,,,,,...,,,,,,,,,,,,,i,,,,,,,,,,,,...',
  '............................................................',
  '............................................................',
  '............................................................',
];

/**
 * 建物1棟の形（長方形。上から屋根の行2行以上、正面の壁の行ちょうど2行、扉は壁のいちばん下の行）を検証し、扉のマスを返す。
 * @param {string} kind 建物の種類
 * @param {{col: number, row: number}[]} cells その建物のマス
 * @param {function(number, number): (object|null)} tileAt マスの問い合わせ
 * @returns {{col: number, row: number}[]} 扉のマスの一覧
 * @throws {Error} 形の決まりを破っているとき
 */
function checkBuilding(kind, cells, tileAt) {
  const cols = cells.map((c) => c.col);
  const rows = cells.map((c) => c.row);
  const c0 = Math.min(...cols);
  const c1 = Math.max(...cols);
  const r0 = Math.min(...rows);
  const r1 = Math.max(...rows);
  if (cells.length !== (c1 - c0 + 1) * (r1 - r0 + 1)) {
    throw new Error(`建物(${kind})が長方形でない: 列${c0}〜${c1} 行${r0}〜${r1}`);
  }
  let roofRows = 0;
  while (r0 + roofRows <= r1 && tileAt(c0, r0 + roofRows).part === 'roof') roofRows += 1;
  const wallRows = r1 - r0 + 1 - roofRows;
  if (roofRows < 2 || wallRows !== 2) {
    throw new Error(`建物(${kind})の屋根は2行以上・壁は2行: 屋根${roofRows}行 壁${wallRows}行 (列${c0} 行${r0})`);
  }
  const doors = [];
  for (let row = r0; row <= r1; row += 1) {
    for (let col = c0; col <= c1; col += 1) {
      const part = tileAt(col, row).part;
      const isRoofRow = row < r0 + roofRows;
      if (isRoofRow ? part !== 'roof' : part === 'roof') {
        throw new Error(`建物(${kind})の屋根と壁の行が揃わない: 列${col} 行${row}`);
      }
      if (part === 'door') {
        if (row !== r1) throw new Error(`建物(${kind})の扉が壁のいちばん下の行にない: 列${col} 行${row}`);
        doors.push({ col, row });
      }
    }
  }
  return doors;
}

/**
 * 文字の並びを読んで地図を作る。形の決まり（全行の文字数が同じ・知らない文字が無い・@ がちょうど1つ・建物の形・入口が通れる）を検証する。
 * ダイナー・モーテルはそれぞれ多くとも1棟で扉が1つ（無ければ entrances のその項目は null。本番の地図は両方ある）。
 * isSolidTile は、屋根のマスのうち上隣が屋根でないもの（建物の裏の帯）を通れるものとして扱う。
 * @param {string[]} rows 文字の並び（1文字が1マス）
 * @returns {Readonly<{cols: number, rows: number, tileDots: number, widthDots: number, heightDots: number,
 *   tileAt: function(number, number): (object|null), isSolidTile: function(number, number): boolean,
 *   entrances: {diner: ({col: number, row: number, x: number, y: number}|null), motel: ({col: number, row: number, x: number, y: number}|null)},
 *   playerStart: {x: number, y: number}}>} 地図。入口・始めの位置の x, y はマスの下辺の中央のドット（足元の点）
 * @throws {Error} 決まりを破っているとき
 */
export function parseTownMap(rows) {
  const rowCount = rows.length;
  const colCount = rowCount > 0 ? rows[0].length : 0;
  const tileDots = TOWN.tileDots;
  const grid = rows.map((line, row) => {
    if (line.length !== colCount) {
      throw new Error(`行${row}の文字数(${line.length})が1行目(${colCount})と違う`);
    }
    return Array.from(line, (ch, col) => {
      const entry = TILE_LEGEND[ch];
      if (!entry) throw new Error(`知らない文字 '${ch}' (列${col} 行${row})`);
      return entry;
    });
  });
  /**
   * マスの記号の表の行を返す。街の外は null。
   * @param {number} col 列
   * @param {number} row 行
   * @returns {object|null} 記号の表の行
   */
  function tileAt(col, row) {
    if (col < 0 || row < 0 || col >= colCount || row >= rowCount) return null;
    return grid[row][col];
  }
  /**
   * マス1つが通れないかを返す。街の外は真。建物の裏の帯（上隣が屋根でない屋根のマス）は偽。
   * @param {number} col 列
   * @param {number} row 行
   * @returns {boolean} 通れないなら真
   */
  function isSolidTile(col, row) {
    const tile = tileAt(col, row);
    if (!tile) return true;
    if (tile.part === 'roof') {
      const above = tileAt(col, row - 1);
      if (!above || above.part !== 'roof') return false;
    }
    return tile.solid;
  }
  /**
   * マスの下辺の中央のドット（足元の点）を返す。
   * @param {number} col 列
   * @param {number} row 行
   * @returns {{x: number, y: number}} 足元の点
   */
  function footPoint(col, row) {
    return { x: col * tileDots + tileDots / 2, y: (row + 1) * tileDots };
  }

  const starts = [];
  /** @type {Record<string, {col: number, row: number}[]>} */
  const cellsByBuilding = {};
  for (let row = 0; row < rowCount; row += 1) {
    for (let col = 0; col < colCount; col += 1) {
      if (rows[row][col] === '@') starts.push({ col, row });
      const building = grid[row][col].building;
      if (building) (cellsByBuilding[building] ??= []).push({ col, row });
    }
  }
  if (starts.length !== 1) throw new Error(`@ はちょうど1つ必要（${starts.length}個）`);

  // 建物ごとに、つながったマスの塊に分けて形を検証する
  /** @type {Record<string, {col: number, row: number}[]>} */
  const doorsByBuilding = { diner: [], motel: [] };
  const buildingCount = { diner: 0, motel: 0 };
  const seen = new Set();
  for (const [kind, cells] of Object.entries(cellsByBuilding)) {
    for (const start of cells) {
      if (seen.has(`${start.col},${start.row}`)) continue;
      const group = [];
      const stack = [start];
      seen.add(`${start.col},${start.row}`);
      while (stack.length > 0) {
        const cell = stack.pop();
        group.push(cell);
        for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const next = { col: cell.col + dc, row: cell.row + dr };
          const key = `${next.col},${next.row}`;
          const tile = tileAt(next.col, next.row);
          if (!seen.has(key) && tile && tile.building === kind) {
            seen.add(key);
            stack.push(next);
          }
        }
      }
      const doors = checkBuilding(kind, group, tileAt);
      if (kind === 'diner' || kind === 'motel') {
        buildingCount[kind] += 1;
        if (doors.length !== 1) throw new Error(`${kind}の扉はちょうど1つ必要（${doors.length}個）`);
        doorsByBuilding[kind].push(doors[0]);
      } else if (doors.length > 0) {
        throw new Error(`${kind}に扉はない`);
      }
    }
  }
  /**
   * 建物の入口（扉の1つ下のマス）を求める。建物が無ければ null。
   * @param {string} kind 'diner' か 'motel'
   * @returns {{col: number, row: number, x: number, y: number}|null} 入口
   */
  function entranceOf(kind) {
    if (buildingCount[kind] > 1) throw new Error(`${kind}は1棟まで（${buildingCount[kind]}棟）`);
    const door = doorsByBuilding[kind][0];
    if (!door) return null;
    const col = door.col;
    const row = door.row + 1;
    if (isSolidTile(col, row)) throw new Error(`${kind}の入口が通れない: 列${col} 行${row}`);
    return { col, row, ...footPoint(col, row) };
  }
  const entrances = Object.freeze({ diner: entranceOf('diner'), motel: entranceOf('motel') });
  const playerStart = footPoint(starts[0].col, starts[0].row);

  return Object.freeze({
    cols: colCount,
    rows: rowCount,
    tileDots,
    widthDots: colCount * tileDots,
    heightDots: rowCount * tileDots,
    tileAt,
    isSolidTile,
    entrances,
    playerStart,
  });
}

/**
 * 本番の街の地図（TOWN_ROWS を読んだもの）。
 * @type {ReturnType<typeof parseTownMap>}
 */
export const TOWN_MAP = parseTownMap(TOWN_ROWS);

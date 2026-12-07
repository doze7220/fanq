/**
 * 責務: 街の地図から戦闘の舞台（そろえる縦の位置・左右の端・映す範囲・始まりの立ち位置）を作ることと、舞台と街のドットの変換・向きの読み替え。
 * 立てるかは walkable.js の canStand だけに聞き、体と体の間・足元の範囲は battleStage.js の口を呼ぶ（ここで数え直さない）。oz・DOM・Canvas に依存しない。
 */
import { BATTLE } from '../tuning.js';
import { canStand } from './walkable.js';
import { STAGE_VIEW_DOTS, facingAt, footRange, edgesForFeet, standApart } from './battleStage.js';

/**
 * 街の地図（canStand に渡せる形。parseTownMap の戻り値）。
 * @typedef {Parameters<typeof canStand>[0]} TownMapLike
 */

/**
 * 二人をそろえる縦の位置（足元の y。整数）を求める。first はプレイヤー（NPC 同士ではコインを見せた側）、second は相手。
 * 候補を順に試す：二人の y の真ん中の丸め → first.y の丸め → second.y の丸め。候補 y で二人とも canStand なら、その y を返す。
 * Math.round(p.y) は、p.y で立てるなら立てる（マスの境目・PERSON.footHeight が整数なので、丸めでマスの境目をまたがない）。
 * どれでも立てないときは真ん中の丸めを返す（舞台は最小の幅で作れ、街の位置は書き戻しの決まりで立てる所に保たれる）。
 * @param {TownMapLike} map 街の地図
 * @param {{ x: number, y: number }} first 一人目（プレイヤー／見せた側）
 * @param {{ x: number, y: number }} second 二人目
 * @returns {number} そろえる縦の位置（整数）
 */
export function alignFootY(map, first, second) {
  const middle = Math.round((first.y + second.y) / 2);
  const candidates = [middle, Math.round(first.y), Math.round(second.y)];
  for (const y of candidates) {
    if (canStand(map, first.x, y) && canStand(map, second.x, y)) return y;
  }
  return middle;
}

/**
 * 映す範囲の左端（街のドット）を求める。二人の真ん中を中心に幅 STAGE_VIEW_DOTS を取り、地図の中に収める（地図が狭ければ 0）。
 * 街の画面のカメラ（js/view/camera.js の cameraOrigin）と同じ考えだが、js/rules/ は js/view/ を import できないのでここで求める。
 * @param {TownMapLike} map 街の地図
 * @param {number} xl 左の人の x
 * @param {number} xr 右の人の x
 * @returns {number} 映す範囲の左端（整数）
 */
function viewLeft(map, xl, xr) {
  const wanted = Math.round((xl + xr) / 2 - STAGE_VIEW_DOTS / 2);
  const maxLeft = Math.max(0, map.widthDots - STAGE_VIEW_DOTS);
  return Math.min(Math.max(wanted, 0), maxLeft);
}

/**
 * 左の人から左へ、canStand が続く限りの足元の x（限り）を探す。映す範囲で足元の x が取れる範囲（view）の中だけ。
 * 整数の足元の点で調べるのは、マスの境目・PERSON.footHalfWidth が整数なので、壁がちょうど建物・置き物のマスの境目になるため
 * （BATTLE.bodyHalfWidth === PERSON.footHalfWidth が前提。js/tuning.js の BATTLE.bodyHalfWidth のコメントを参照）。
 * @param {TownMapLike} map 街の地図
 * @param {number} xl 左の人の x
 * @param {number} y そろえた縦の位置
 * @param {{ min: number, max: number }} view 映す範囲で足元の x が取れる範囲
 * @returns {number} 左の足元の限り（その人の今の所が立てなければ xl）
 */
function leftLimit(map, xl, y, view) {
  let n = Math.floor(xl);
  if (!canStand(map, n, y)) return xl;
  while (n - 1 >= view.min && canStand(map, n - 1, y)) n -= 1;
  return n;
}

/**
 * 右の人から右へ、canStand が続く限りの足元の x（限り）を探す。整数の点で調べる理由は leftLimit と同じ。
 * @param {TownMapLike} map 街の地図
 * @param {number} xr 右の人の x
 * @param {number} y そろえた縦の位置
 * @param {{ min: number, max: number }} view 映す範囲で足元の x が取れる範囲
 * @returns {number} 右の足元の限り（その人の今の所が立てなければ xr）
 */
function rightLimit(map, xr, y, view) {
  let n = Math.ceil(xr);
  if (!canStand(map, n, y)) return xr;
  while (n + 1 <= view.max && canStand(map, n + 1, y)) n += 1;
  return n;
}

/**
 * 舞台の幅が最小の幅（BATTLE.minStageDots）に満たなければ、真ん中を中心に広げ、映す範囲からはみ出す分だけ内側へずらす。
 * 広げた分は地図の壁より優先する。広げた舞台は元の舞台を含む。
 * @param {number} left 舞台の左端（街のドット）
 * @param {number} right 舞台の右端（街のドット）
 * @param {number} viewX 映す範囲の左端
 * @returns {{ left: number, right: number }} 最小の幅を確保した舞台の左右の端
 */
function ensureMinWidth(left, right, viewX) {
  if (right - left >= BATTLE.minStageDots) return { left, right };
  const center = (left + right) / 2;
  let l = center - BATTLE.minStageDots / 2;
  let r = center + BATTLE.minStageDots / 2;
  if (l < viewX) {
    r += viewX - l;
    l = viewX;
  }
  if (r > viewX + STAGE_VIEW_DOTS) {
    l -= r - (viewX + STAGE_VIEW_DOTS);
    r = viewX + STAGE_VIEW_DOTS;
  }
  return { left: l, right: r };
}

/**
 * 街の地図から戦闘の舞台を作る。first はプレイヤー（NPC 同士ではコインを見せた側 offer.from）、second は相手。
 * first.x <= second.x なら first が左（同じ x なら first が左）。二人の縦の差は無視し、横の差をそのまま始まりの間合いにする。
 * 手順：1 そろえる縦の位置（alignFootY）。2 映す範囲（二人の真ん中を中心にした幅 STAGE_VIEW_DOTS。戦闘の間動かない）。
 * 3 左右の壁（そろえた縦の位置で、左の人から左へ・右の人から右へ canStand が続く限り。二人の間は調べないので、間の置き物は舞台の端にならない）。
 * 4 舞台の端（壁を映す範囲で切る）。5 最小の幅（BATTLE.minStageDots）。6 始まりの立ち位置（standApart。横の差がそのまま間合い、近ければ離し、端を越えるなら越えない側へ寄る）。
 * 立てるかは canStand だけに聞く。体と体の間・足元の範囲・壁から舞台の端への足し引きは battleStage.js の footRange・edgesForFeet・standApart（くっつくかの判定は standApart の中の bodyGap）を呼び、ここで数え直さない。
 * 戻り値の座標は戦闘の画面のドット（街のドットとの変換は stageToTown だけで行い、ほかで townOrigin を足し引きしない）。
 * @param {TownMapLike} map 街の地図
 * @param {{ x: number, y: number }} first 一人目（プレイヤー／見せた側）。startXs の添字 0
 * @param {{ x: number, y: number }} second 二人目。startXs の添字 1
 * @returns {import('./battleStage.js').BattleStage} 舞台（townOrigin は { x: 映す範囲の左端, y: そろえた縦の位置 }）
 * @throws {Error} 最小の幅が体のくっつく距離を確保できない数値になっているとき（standApart の Error）
 */
export function stageFromTown(map, first, second) {
  const y = alignFootY(map, first, second);
  const firstIsLeft = first.x <= second.x;
  const xl = firstIsLeft ? first.x : second.x;
  const xr = firstIsLeft ? second.x : first.x;
  const viewX = viewLeft(map, xl, xr);
  const view = footRange({ left: viewX, right: viewX + STAGE_VIEW_DOTS });

  const walls = edgesForFeet(leftLimit(map, xl, y, view), rightLimit(map, xr, y, view));
  const cut = {
    left: Math.max(walls.left, viewX),
    right: Math.min(walls.right, viewX + STAGE_VIEW_DOTS),
  };
  const edges = ensureMinWidth(cut.left, cut.right, viewX);

  const [sl, sr] = standApart(xl, xr, footRange(edges));
  const startTown = firstIsLeft ? [sl, sr] : [sr, sl];
  return {
    left: edges.left - viewX,
    right: edges.right - viewX,
    startXs: [startTown[0] - viewX, startTown[1] - viewX],
    townOrigin: { x: viewX, y },
  };
}

/**
 * 戦闘の画面の x を街のドットに変えて返す。舞台と街のドットの変換はここだけで行う。
 * @param {import('./battleStage.js').BattleStage} stage 街から作った舞台（townOrigin を持つ）
 * @param {number} x 戦闘の画面のドットの x
 * @returns {{ x: number, y: number }} 街のドットの位置（y はそろえた縦の位置）
 * @throws {Error} stage.townOrigin が null のとき（決まった舞台は街と対応しない）
 */
export function stageToTown(stage, x) {
  if (!stage.townOrigin) {
    throw new Error('townOrigin が無い舞台は街のドットに変えられません');
  }
  return { x: stage.townOrigin.x + x, y: stage.townOrigin.y };
}

/**
 * 舞台の向き（fighters[index] の向き）を街の人の向きの文字に読み替える。
 * @param {import('./battleStage.js').BattleStage} stage 舞台
 * @param {number} index 0 か 1
 * @returns {'right'|'left'} 右向きなら 'right'、左向きなら 'left'
 */
export function townFacingAt(stage, index) {
  return facingAt(stage, index) === 1 ? 'right' : 'left';
}

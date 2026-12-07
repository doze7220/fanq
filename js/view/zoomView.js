/**
 * 責務: ズームの1コマ（下地（地図の奥の端より上は渡された空、下は黒）→ 床 → 立て看板（足元の y の順。手前は薄く）→ 屋根（薄く））を描く。
 * 頭上の印・表示・時間帯の色合いは描かない。人の状態は読むだけ。
 */
import { SCREEN } from '../tuning.js';
import { sortByDepth } from './depthOrder.js';
import { billboardAlpha, farEdgeScreenY } from './zoomProjection.js';

/**
 * 地図の奥の端より下の下地の色（街の画面の下地と同じ。床・立て看板・屋根が描かない所に残る）。
 * @type {string}
 */
const GROUND_COLOR = '#000';

/**
 * ズームで並べて描くもの（壁・置き物・人の立て看板）。`footY`・`x` は街のドット。
 * 人の立て看板は `draw` を持たない。
 * `townPainter.billboards` の立て看板は `drawZoomed` を必ず持つ（townView.js の makeBillboard・makeSignBillboard が作る）。
 * @typedef {{
 *   footY: number,
 *   x: number,
 *   drawZoomed: (ctx: CanvasRenderingContext2D, frame: import('./zoomProjection.js').ZoomFrame, alpha: number) => void,
 * }} ZoomBillboard
 */

/**
 * ズームで描く二人の1人分。`person` は人の絵を選ぶのに要る状態（見た目の番号 `look`・向き・歩き）。
 * @typedef {{
 *   person: { x: number, y: number, facing: string, moving: boolean, walked: number, look: number },
 *   isPlayer: boolean,
 * }} ZoomPerson
 */

/**
 * ズームの1コマを描く。描く順は、下地（地図の奥の端 `farEdgeScreenY(frame)` より上は `drawSky` の空、
 * それより下は `GROUND_COLOR`。`drawSky` が null、または奥の端が画面の上端より上（0 以下。ズームの始まりの1コマ）
 * のときは画面全体を `GROUND_COLOR` で塗り、今の街の画面と同じ）→ 床 → 立て看板（壁・置き物・人を足元の y の順に。
 * 二人より手前のものは `billboardAlpha` で薄く、透明度 0 は描かない）→ 屋根（`frame.fadeAlpha`）。
 * 頭上の印・街の表示・時間帯の色合いは描かない（時間帯の色合いは呼ぶ側のシーンが上に重ねる）。
 * 足元の y の順は `sortByDepth` の並び（足元の y → x）に従うが、そのうえで足元の y（丸めた値。
 * `billboardAlpha`・`billboardPlacement` と同じ）で並べ直し、それが二人と同じ二人以外のものは
 * x に関わらず二人より先に描く（二人がいちばん上になる）。戦闘の画面は背景（`pair` が空）の上に二人を描くので
 * 二人がいつもいちばん上になる。ズームの終わりの1コマをそれと同じ見た目にするための決まり。
 * 二人より手前（足元の y（丸めた値）が大きい）のものは二人より後に描く（ズームの終わりでは透明になる）。
 * 二人を描かないとき（戦闘の背景）は `pair` を空にする。人の状態は読むだけで書き換えない。
 * @param {CanvasRenderingContext2D} ctx 描く先
 * @param {object} options 描くものの指定
 * @param {import('./zoomProjection.js').ZoomFrame} options.frame 1コマのズームの値
 * @param {import('./townView.js').TownPainter} options.townPainter 街の描き方（床・屋根・壁と置き物の立て看板）
 * @param {import('./personView.js').PersonPainter} options.personPainter 人の描き方
 * @param {{ x: number, y: number, facing: string, moving: boolean, walked: number, look: number }[]} options.people 二人以外の人の状態（いない人は含めない）
 * @param {ZoomPerson[]} options.pair 二人（プレイヤーと相手）。描かないときは空
 * @param {?function(CanvasRenderingContext2D, number): void} [options.drawSky] 空の描き方。第2引数 `untilY` は
 *   空を描く下端（地図の奥の端の画面の y。0 より大きく `SCREEN.height` 以下のときだけ呼ぶ）。`untilY` より上を必ず塗りつぶす。
 *   `untilY` より下にはみ出して描いてよい（すぐ後に `untilY` から下を `GROUND_COLOR` で塗る）。null なら空は描かない
 * @returns {void}
 */
export function drawZoomedTown(ctx, { frame, townPainter, personPainter, people, pair, drawSky = null }) {
  const skyBottom = Math.min(SCREEN.height, farEdgeScreenY(frame));
  if (drawSky !== null && skyBottom > 0) {
    drawSky(ctx, skyBottom);
    ctx.fillStyle = GROUND_COLOR;
    ctx.fillRect(0, skyBottom, SCREEN.width, SCREEN.height - skyBottom);
  } else {
    ctx.fillStyle = GROUND_COLOR;
    ctx.fillRect(0, 0, SCREEN.width, SCREEN.height);
  }

  townPainter.drawFloorZoomed(ctx, frame);

  /** @type {ZoomBillboard[]} */
  const items = [...townPainter.billboards];
  for (const person of people) {
    items.push(personBillboard(personPainter, person, false));
  }
  /** @type {Set<ZoomBillboard>} */
  const pairItems = new Set();
  for (const entry of pair) {
    const item = personBillboard(personPainter, entry.person, entry.isPlayer);
    pairItems.add(item);
    items.push(item);
  }
  const ordered = sortByDepth(items).sort(
    (a, b) =>
      Math.round(a.footY) - Math.round(b.footY) || Number(pairItems.has(a)) - Number(pairItems.has(b)),
  );
  for (const item of ordered) {
    const alpha = billboardAlpha(frame, item.footY);
    if (alpha <= 0) continue;
    item.drawZoomed(ctx, frame, alpha);
  }

  townPainter.drawRoofsZoomed(ctx, frame, frame.fadeAlpha);
}

/**
 * 人1人のズームの立て看板（足元の y は人の y、x は人の x）を作る。
 * @param {import('./personView.js').PersonPainter} personPainter 人の描き方
 * @param {{ x: number, y: number, facing: string, moving: boolean, walked: number, look: number }} person 人の状態
 * @param {boolean} isPlayer プレイヤーなら足元の目印も描く
 * @returns {ZoomBillboard} ズームの立て看板
 */
function personBillboard(personPainter, person, isPlayer) {
  return {
    footY: person.y,
    x: person.x,
    drawZoomed: (ctx, frame, alpha) => personPainter.drawPersonZoomed(ctx, person, frame, { isPlayer, alpha }),
  };
}

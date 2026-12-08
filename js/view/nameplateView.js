/**
 * 責務: 人の順位と名前の札（「3 COLT」の形）の文字の作り方と、街の画面の人の頭上への描き方。
 * 順位と名前は渡されたものを描くだけで、順位を求めない（rules を知らない）。人の状態は読むだけ。
 */
import { NAMEPLATE_VIEW, PIXEL } from '../tuning.js';

/**
 * 札1枚分。順位はシーンが ranking.js の rankOf で求めて渡す。
 * @typedef {{ rank: number, name: string, isPlayer: boolean }} Nameplate
 */

/**
 * 札の文字（「順位 名前」。例 `3 COLT`）を作る。形はここだけで決める（戦闘の表示 battleHud.js とランキングボード rankBoardView.js も使う）。
 * @param {number} rank 順位（1 から）
 * @param {string} name 名前
 * @returns {string} 札の文字
 */
export function nameplateText(rank, name) {
  return `${rank} ${name}`;
}

/**
 * 街の画面で、人の頭上に札を描く。人の状態は読むだけ。
 * 位置は drawBakedAt と同じ丸め方。焼き付けは使わず毎フレーム描く（最大でも人数分の短い文字で、
 * 順位が動くたびの焼き直しと文字の範囲の計測が要らないため。重ければ焼き付けに替える）。
 * @param {CanvasRenderingContext2D} ctx 描く先
 * @param {{ x: number, y: number }} person 人の状態（街のドット座標の足元。読むだけ）
 * @param {Nameplate} plate 描く札
 * @param {{ x: number, y: number }} cam カメラの位置（整数ドット）
 * @returns {void}
 */
export function drawNameplate(ctx, person, plate, cam) {
  const x = (Math.round(person.x) - cam.x) * PIXEL.scale;
  const y = (Math.round(person.y) - NAMEPLATE_VIEW.liftDots - cam.y) * PIXEL.scale;
  const text = nameplateText(plate.rank, plate.name);
  ctx.save();
  ctx.font = `bold ${NAMEPLATE_VIEW.textSize}px sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = NAMEPLATE_VIEW.outlineColor;
  ctx.lineWidth = NAMEPLATE_VIEW.outlineWidth;
  ctx.strokeText(text, x, y);
  ctx.fillStyle = plate.isPlayer ? NAMEPLATE_VIEW.playerTextColor : NAMEPLATE_VIEW.textColor;
  ctx.fillText(text, x, y);
  ctx.restore();
}

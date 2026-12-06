/**
 * 責務: 街の画面に、時間帯ごとの色（DAY_TINT）を半透明で重ねる。
 * 時間帯の値はシーンから受け取り、rules を import しない。
 */
import { DAY_TINT, SCREEN } from '../tuning.js';

/**
 * 画面全体に、時間帯の色を半透明で重ねる。DAY_TINT の鍵は js/rules/clock.js の PERIODS の値と同じ
 * （period にはシーンが periodOf で求めた値を渡す）。alpha が 0 の時間帯、または表に無い値のときは何も描かない。
 * @param {CanvasRenderingContext2D} ctx 描く先
 * @param {string} period 時間帯（PERIODS の値）
 * @returns {void}
 */
export function drawDayTint(ctx, period) {
  const tint = DAY_TINT[period];
  if (!tint || tint.alpha <= 0) return;
  ctx.save();
  ctx.globalAlpha = tint.alpha;
  ctx.fillStyle = tint.color;
  ctx.fillRect(0, 0, SCREEN.width, SCREEN.height);
  ctx.restore();
}

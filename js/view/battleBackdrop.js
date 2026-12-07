/**
 * 責務: 戦闘の背景（単色か渡された空の描き方の空と、床・床の線）を描く。戦闘の状態を読まない。
 * 戦闘のシーンに背景の描き方を渡さないときの既定の背景。街から入ったときの街並みの背景は js/scenes/zoomTransition.js が渡す。
 */
import { SCREEN, BATTLE_VIEW } from '../tuning.js';

/**
 * 空の色。
 * @type {string}
 */
const SKY_COLOR = '#8fc3e8';

/**
 * 床の色。
 * @type {string}
 */
const FLOOR_COLOR = '#6b6f78';

/**
 * 床の線の色。
 * @type {string}
 */
const FLOOR_LINE_COLOR = '#3d4048';

/**
 * 戦闘の背景を描く。空（`drawSky` があればそれ、なければ画面全体を空の色の単色）を描き、
 * 足元の線（BATTLE_VIEW.footY）より下を床の色で塗り、その境に床の線を引く。
 * @param {CanvasRenderingContext2D} ctx 描く先（論理座標）
 * @param {?function(CanvasRenderingContext2D, number): void} [drawSky] 空の描き方。第2引数は床の線の y で、
 *   その上を必ず塗る。下にはみ出して描いてよい（すぐ後に床で塗る）。null なら単色の空
 * @returns {void}
 */
export function drawBattleBackdrop(ctx, drawSky = null) {
  const floorY = BATTLE_VIEW.footY * BATTLE_VIEW.scale;
  ctx.save();
  if (drawSky !== null) {
    drawSky(ctx, floorY);
  } else {
    ctx.fillStyle = SKY_COLOR;
    ctx.fillRect(0, 0, SCREEN.width, SCREEN.height);
  }
  ctx.fillStyle = FLOOR_COLOR;
  ctx.fillRect(0, floorY, SCREEN.width, SCREEN.height - floorY);
  ctx.fillStyle = FLOOR_LINE_COLOR;
  ctx.fillRect(0, floorY - BATTLE_VIEW.floorLineWidth / 2, SCREEN.width, BATTLE_VIEW.floorLineWidth);
  ctx.restore();
}

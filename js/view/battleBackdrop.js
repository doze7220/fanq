/**
 * 責務: 戦闘の背景（単色の空と床、床の線）を描く。戦闘の状態を読まない。
 * 戦闘のシーンに背景の描き方を渡さないとき（開発用の起動方法）の既定の背景。街から入ったときの街並みの背景は js/scenes/zoomTransition.js が渡す。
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
 * 戦闘の背景を描く。画面全体を空の色で塗り、足元の線（BATTLE_VIEW.footY）より下を床の色で塗り、その境に床の線を引く。
 * @param {CanvasRenderingContext2D} ctx 描く先（論理座標）
 * @returns {void}
 */
export function drawBattleBackdrop(ctx) {
  const floorY = BATTLE_VIEW.footY * BATTLE_VIEW.scale;
  ctx.save();
  ctx.fillStyle = SKY_COLOR;
  ctx.fillRect(0, 0, SCREEN.width, SCREEN.height);
  ctx.fillStyle = FLOOR_COLOR;
  ctx.fillRect(0, floorY, SCREEN.width, SCREEN.height - floorY);
  ctx.fillStyle = FLOOR_LINE_COLOR;
  ctx.fillRect(0, floorY - BATTLE_VIEW.floorLineWidth / 2, SCREEN.width, BATTLE_VIEW.floorLineWidth);
  ctx.restore();
}

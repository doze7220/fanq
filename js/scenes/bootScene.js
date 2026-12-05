/**
 * 責務: 起動確認用の仮のシーン。画面を黒で塗り、題名を中央に描くだけ。
 * 状態・入力・update は持たない。
 */
import { Scene } from 'oz';
import { SCREEN, BOOT } from '../tuning.js';
import { LAYERS } from '../names.js';

/** 仮のシーンに表示する題名の文字。 */
const TITLE_TEXT = 'FANCクォーター';

/** 起動確認用の仮のシーン。 */
export class BootScene extends Scene {
  /**
   * 主レイヤーに黒背景と題名を描く。
   * @param {CanvasRenderingContext2D} ctx 論理座標で描ける描画コンテキスト。
   * @param {string} layer 描画対象のレイヤー名。
   * @returns {void}
   */
  draw(ctx, layer) {
    if (layer !== LAYERS.main) return;
    ctx.save();
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, SCREEN.width, SCREEN.height);
    ctx.fillStyle = '#fff';
    ctx.font = `${BOOT.titleFontPx}px sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(TITLE_TEXT, SCREEN.width / 2, SCREEN.height / 2);
    ctx.restore();
  }
}

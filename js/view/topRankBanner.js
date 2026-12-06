/**
 * 責務: プレイヤーが1位になったときの「1位になった！」の表示の、見せ方だけの状態（前の順位・残り時間）と描き方を持つ。
 * 順位はシーンから受け取るだけで、順位そのものは持たない（ranking.js が持つ）。oz を import しない。
 */
import { SCREEN, TOP_RANK_VIEW } from '../tuning.js';

/**
 * 表示の文字。
 * @type {string}
 */
const BANNER_TEXT = '1位になった！';

/**
 * 表示の色。
 * @type {{ text: string, outline: string }}
 */
const BANNER_COLORS = Object.freeze({ text: '#ffd84a', outline: '#000000' });

/**
 * 1位の順位。
 * @type {number}
 */
const TOP_RANK = 1;

/**
 * 1位になった瞬間から一定時間、「1位になった！」を出すための見せ方の状態。
 * 前の順位が1位でなく今が1位になったときだけ出し、1位のままでは出し直さない。
 */
export class TopRankBanner {
  /**
   * @param {number} rank 始めの順位（始めから1位でも出さない）
   */
  constructor(rank) {
    /** @type {number} 前の順位 */
    this.previousRank = rank;
    /** @type {number} 表示の残り時間（ミリ秒） */
    this.remainingMs = 0;
  }

  /**
   * 順位を受け取って残り時間を進める。前が1位でなく今が1位なら残り時間を `TOP_RANK_VIEW.showMs` にし、
   * その後 `dt` だけ減らす（0 で止める）。
   * @param {number} rank 今の順位
   * @param {number} dt 経過時間（ミリ秒）
   * @returns {void}
   */
  update(rank, dt) {
    if (this.previousRank !== TOP_RANK && rank === TOP_RANK) {
      this.remainingMs = TOP_RANK_VIEW.showMs;
    }
    this.remainingMs = Math.max(0, this.remainingMs - dt);
    this.previousRank = rank;
  }

  /**
   * 表示が出ている間は真（テストと描画の判断に使う）。
   * @returns {boolean} 残り時間が 0 より大きいか
   */
  get visible() {
    return this.remainingMs > 0;
  }

  /**
   * 出ている間、画面の上寄りの中央に「1位になった！」を描く。
   * @param {CanvasRenderingContext2D} ctx 描く先
   * @returns {void}
   */
  draw(ctx) {
    if (!this.visible) return;
    ctx.save();
    ctx.font = `${TOP_RANK_VIEW.textSize}px sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = TOP_RANK_VIEW.outlineWidth;
    ctx.strokeStyle = BANNER_COLORS.outline;
    ctx.strokeText(BANNER_TEXT, SCREEN.width / 2, TOP_RANK_VIEW.centerY);
    ctx.fillStyle = BANNER_COLORS.text;
    ctx.fillText(BANNER_TEXT, SCREEN.width / 2, TOP_RANK_VIEW.centerY);
    ctx.restore();
  }
}

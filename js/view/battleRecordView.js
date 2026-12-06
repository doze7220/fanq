/**
 * 責務: 開発用の起動方法の戦闘の戦績の表示を、画面の左下の隅に1行で描く。
 * 渡された要約を描くだけで、勝率を計算しない（rules を知らない）。
 */
import { BATTLE_VIEW, SCREEN } from '../tuning.js';

/**
 * 戦績の表示の言葉。
 * @type {{ label: string, win: string, lose: string, draw: string, rate: string, none: string, percent: string }}
 */
const RECORD_TEXTS = Object.freeze({
  label: '戦績',
  win: '勝',
  lose: '敗',
  draw: '分',
  rate: '勝率',
  none: '-',
  percent: '%',
});

/**
 * 戦績の表示の色。
 * @type {{ text: string }}
 */
const RECORD_COLORS = Object.freeze({ text: '#ffffff' });

/**
 * 戦績の要約（js/rules/battleRecord.js の battleRecordSummary の戻り値の形）。
 * @typedef {{ wins: number, losses: number, draws: number, total: number, winRate: number | null }} RecordSummary
 */

/**
 * 戦績を画面の左下の隅に1行で描く。「戦績 {wins}勝 {losses}敗 {draws}分　勝率 {rate}」。winRate が null のときの勝率は「-」。勝率は計算せず、渡された値を整数の % にして描くだけ。
 * @param {CanvasRenderingContext2D} ctx 描く先
 * @param {RecordSummary} summary 戦績の要約（読むだけ）
 * @returns {void}
 */
export function drawBattleRecord(ctx, summary) {
  const rate =
    summary.winRate === null ? RECORD_TEXTS.none : `${Math.round(summary.winRate * 100)}${RECORD_TEXTS.percent}`;
  const text =
    `${RECORD_TEXTS.label} ${summary.wins}${RECORD_TEXTS.win} ${summary.losses}${RECORD_TEXTS.lose} ` +
    `${summary.draws}${RECORD_TEXTS.draw}　${RECORD_TEXTS.rate} ${rate}`;
  ctx.save();
  ctx.fillStyle = RECORD_COLORS.text;
  ctx.font = `${BATTLE_VIEW.recordTextSize}px sans-serif`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'bottom';
  ctx.fillText(text, BATTLE_VIEW.recordMargin, SCREEN.height - BATTLE_VIEW.recordMargin);
  ctx.restore();
}

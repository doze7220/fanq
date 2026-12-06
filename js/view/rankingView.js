/**
 * 責務: ランキング画面の表（題・見出し・順位ごとの行・閉じる案内。プレイヤーの行を目立たせる）を描く。
 * 行は渡されたものを描くだけで、順位や勝ち数は計算しない（rules を知らない）。
 */
import { SCREEN, RANKING_VIEW } from '../tuning.js';

/**
 * 表の1行分。
 * @typedef {object} RankingRow
 * @property {number} rank 1 始まりの順位
 * @property {string|null} name 名前（プレイヤーは null で、「あなた」と描く）
 * @property {boolean} isPlayer プレイヤーの行か
 * @property {number} wins 勝ち数
 * @property {number} losses 負け数
 * @property {number} coins 所持コイン
 */

/**
 * 題の文字。
 * @type {string}
 */
const TITLE_TEXT = 'ランキング';

/**
 * プレイヤーの行の名前の文字。
 * @type {string}
 */
const PLAYER_NAME = 'あなた';

/**
 * 閉じる案内のキーの後ろに付ける文字。
 * @type {string}
 */
const CLOSE_SUFFIX = '：閉じる';

/**
 * 見出しの文字（列ごと）。
 * @type {{ rank: string, name: string, wins: string, losses: string, coins: string }}
 */
const HEADERS = Object.freeze({ rank: '順位', name: '名前', wins: '勝ち', losses: '負け', coins: 'コイン' });

/**
 * 表の色。
 * @type {{ dim: string, panel: string, title: string, header: string, text: string, playerBand: string, playerFrame: string, playerText: string, hint: string }}
 */
const TABLE_COLORS = Object.freeze({
  dim: 'rgba(0, 0, 0, 0.7)',
  panel: 'rgba(20, 24, 40, 0.92)',
  title: '#ffffff',
  header: '#9fb0d0',
  text: '#e6e6e6',
  playerBand: 'rgba(255, 216, 74, 0.28)',
  playerFrame: '#ffd84a',
  playerText: '#ffd84a',
  hint: '#9fb0d0',
});

/**
 * 画面全体を暗くし、その上にランキングの表を描く。状態は変えない。
 * @param {CanvasRenderingContext2D} ctx 論理座標で描ける描画コンテキスト
 * @param {RankingRow[]} rows 1位から順の行
 * @param {string} closeKeyLabel 閉じるキーの表示（例：'Enter'）
 * @returns {void}
 */
export function drawRankingTable(ctx, rows, closeKeyLabel) {
  const v = RANKING_VIEW;
  const left = (SCREEN.width - v.panelWidth) / 2;
  const top = v.margin;
  const panelHeight = SCREEN.height - v.margin * 2;
  ctx.save();
  ctx.fillStyle = TABLE_COLORS.dim;
  ctx.fillRect(0, 0, SCREEN.width, SCREEN.height);
  ctx.fillStyle = TABLE_COLORS.panel;
  ctx.fillRect(left, top, v.panelWidth, panelHeight);

  ctx.textBaseline = 'middle';
  ctx.textAlign = 'center';
  ctx.font = `${v.titleTextSize}px sans-serif`;
  ctx.fillStyle = TABLE_COLORS.title;
  ctx.fillText(TITLE_TEXT, SCREEN.width / 2, top + v.titleHeight / 2);

  ctx.font = `${v.textSize}px sans-serif`;
  ctx.textAlign = 'left';
  let y = top + v.titleHeight;
  ctx.fillStyle = TABLE_COLORS.header;
  drawColumns(ctx, left, y, [HEADERS.rank, HEADERS.name, HEADERS.wins, HEADERS.losses, HEADERS.coins]);
  y += v.rowHeight;

  for (const row of rows) {
    if (row.isPlayer) {
      ctx.fillStyle = TABLE_COLORS.playerBand;
      ctx.fillRect(left, y, v.panelWidth, v.rowHeight);
      ctx.strokeStyle = TABLE_COLORS.playerFrame;
      const frame = v.playerFrameWidth;
      ctx.lineWidth = frame;
      ctx.strokeRect(left + frame / 2, y + frame / 2, v.panelWidth - frame, v.rowHeight - frame);
    }
    ctx.fillStyle = row.isPlayer ? TABLE_COLORS.playerText : TABLE_COLORS.text;
    drawColumns(ctx, left, y, [
      String(row.rank),
      row.isPlayer ? PLAYER_NAME : (row.name ?? ''),
      String(row.wins),
      String(row.losses),
      String(row.coins),
    ]);
    y += v.rowHeight;
  }

  ctx.textAlign = 'center';
  ctx.fillStyle = TABLE_COLORS.hint;
  ctx.fillText(`${closeKeyLabel}${CLOSE_SUFFIX}`, SCREEN.width / 2, SCREEN.height - v.margin - v.rowHeight / 2);
  ctx.restore();
}

/**
 * 1行ぶんの文字を、列の位置に並べて描く（色・文字の向き・書体は呼ぶ側が決めておく）。
 * @param {CanvasRenderingContext2D} ctx 描く先
 * @param {number} left パネルの左端の x
 * @param {number} y 行の上端の y
 * @param {[string, string, string, string, string]} cells 順位・名前・勝ち・負け・コインの文字
 * @returns {void}
 */
function drawColumns(ctx, left, y, cells) {
  const c = RANKING_VIEW.columns;
  const mid = y + RANKING_VIEW.rowHeight / 2;
  ctx.fillText(cells[0], left + c.rank, mid);
  ctx.fillText(cells[1], left + c.name, mid);
  ctx.fillText(cells[2], left + c.wins, mid);
  ctx.fillText(cells[3], left + c.losses, mid);
  ctx.fillText(cells[4], left + c.coins, mid);
}

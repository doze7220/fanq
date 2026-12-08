/**
 * 責務: 街の画面のランキングボード（半透明の下地・順位ごとの「順位 名前」の行・プレイヤーの行の目立たせ・
 * ファイト中の組の印・順位の動きの矢印）を描く。行は渡されたものを描くだけで、順位・組・矢印を求めない（rules を知らない）。oz を import しない。
 */
import { SCREEN, RANK_BOARD, NAMEPLATE_VIEW } from '../tuning.js';
import { nameplateText } from './nameplateView.js';
import { ARROW_DIRECTIONS } from './rankArrows.js';

/**
 * ボードの1行分。行の材料はシーンが作る（順位は ranking.js、組は streetFight.js、矢印は rankArrows.js で求めたもの）。
 * @typedef {object} RankBoardRow
 * @property {number} rank 1 始まりの順位
 * @property {string} name 人の状態の名前（描くだけ）
 * @property {boolean} isPlayer プレイヤーの行か
 * @property {number|null} fightMark 進行中の NPC 同士のファイトの組の番号（0 始まり。同じ番号の2行が1組）。戦っていなければ null
 * @property {string|null} arrow `ARROW_DIRECTIONS` の値。付いていなければ null
 */

/**
 * 矢印の三角を塗る。頂点が上（up）か下（down）。
 * @param {CanvasRenderingContext2D} ctx 描く先
 * @param {number} cx 三角の中心の x
 * @param {number} cy 三角の中心の y
 * @param {string} direction `ARROW_DIRECTIONS` の値
 * @returns {void}
 */
function fillArrow(ctx, cx, cy, direction) {
  const half = RANK_BOARD.arrowSize / 2;
  const up = direction === ARROW_DIRECTIONS.up;
  ctx.fillStyle = up ? RANK_BOARD.arrowUpColor : RANK_BOARD.arrowDownColor;
  ctx.beginPath();
  if (up) {
    ctx.moveTo(cx, cy - half);
    ctx.lineTo(cx + half, cy + half);
    ctx.lineTo(cx - half, cy + half);
  } else {
    ctx.moveTo(cx - half, cy - half);
    ctx.lineTo(cx + half, cy - half);
    ctx.lineTo(cx, cy + half);
  }
  ctx.closePath();
  ctx.fill();
}

/**
 * ランキングボードを描く。渡された行（1位から順）を、右上の時刻の下に縦に並べる。状態は変えない。
 * 焼き付けは使わず毎フレーム描く（11行の短い文字と小さな図形だけで、順位・印・矢印が変わるたびの焼き直しが要らないため）。
 * @param {CanvasRenderingContext2D} ctx 描く先
 * @param {RankBoardRow[]} rows 描く行（上から順）
 * @returns {void}
 */
export function drawRankBoard(ctx, rows) {
  const b = RANK_BOARD;
  const left = SCREEN.width - b.marginRight - b.width;
  ctx.save();
  ctx.fillStyle = b.backColor;
  ctx.fillRect(left, b.top, b.width, 2 * b.padY + b.rowHeight * rows.length);
  ctx.font = `bold ${b.textSize}px sans-serif`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  rows.forEach((row, i) => {
    const rowTop = b.top + b.padY + i * b.rowHeight;
    const midY = rowTop + b.rowHeight / 2;
    if (row.isPlayer) {
      ctx.fillStyle = b.playerBandColor;
      ctx.fillRect(left, rowTop, b.width, b.rowHeight);
    }
    if (row.fightMark !== null) {
      ctx.fillStyle = b.markColors[row.fightMark % b.markColors.length];
      ctx.fillRect(left + b.markX, midY - b.markSize / 2, b.markSize, b.markSize);
    }
    ctx.fillStyle = row.isPlayer ? NAMEPLATE_VIEW.playerTextColor : NAMEPLATE_VIEW.textColor;
    ctx.fillText(nameplateText(row.rank, row.name), left + b.textX, midY);
    if (row.arrow !== null) {
      fillArrow(ctx, left + b.arrowX, midY, row.arrow);
    }
  });
  ctx.restore();
}

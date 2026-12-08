/**
 * 責務: 戦闘の表示（二人の HP のバーと数値・順位と名前、残り時間、勝敗の文字、開発用の案内）を描く。
 * 戦闘の状態は読むだけで書き換えない。順位と名前は渡された札を描くだけ。
 */
import { BATTLE_VIEW, SCREEN } from '../tuning.js';
import { nameplateText } from './nameplateView.js';

/**
 * 表示の色。
 * @type {{ barBack: string, barFrame: string, hp: string, text: string, result: string, hint: string }}
 */
const HUD_COLORS = Object.freeze({
  barBack: '#222222',
  barFrame: '#ffffff',
  hp: '#3ecf5a',
  text: '#ffffff',
  result: '#ffe14d',
  hint: '#ffffff',
});

/**
 * 勝敗の文字（プレイヤーから見た言葉）。
 * @type {{ win: string, lose: string, draw: string }}
 */
const RESULT_TEXTS = Object.freeze({ win: '勝ち', lose: '負け', draw: '引き分け' });

/**
 * 開発用の起動方法の、決着の後の案内の文字の、キーの表示名より後ろの部分。
 * @type {string}
 */
const RETRY_HINT_SUFFIX = ' キーで同じ相手ともう一度戦う';

/**
 * 文字を描くときのフォント指定（大きさだけ変える）。
 * @param {number} size 文字の大きさ（論理座標のピクセル）
 * @returns {string} ctx.font に入れる文字列
 */
function fontOf(size) {
  return `${size}px sans-serif`;
}

/**
 * 1本のバー（背景・中身・枠・数値）を描く。
 * @param {CanvasRenderingContext2D} ctx 描く先
 * @param {{ x: number, y: number, height: number, ratio: number, fromRight: boolean, color: string, label: string }} bar x・y は左上、ratio は 0〜1 の割合、fromRight が真なら右から減る
 * @returns {void}
 */
function drawBar(ctx, { x, y, height, ratio, fromRight, color, label }) {
  const width = BATTLE_VIEW.barWidth;
  const clamped = Math.max(0, Math.min(1, ratio));
  const fillWidth = width * clamped;
  ctx.fillStyle = HUD_COLORS.barBack;
  ctx.fillRect(x, y, width, height);
  ctx.fillStyle = color;
  ctx.fillRect(fromRight ? x + width - fillWidth : x, y, fillWidth, height);
  ctx.strokeStyle = HUD_COLORS.barFrame;
  ctx.lineWidth = BATTLE_VIEW.barFrameWidth;
  ctx.strokeRect(x, y, width, height);
  ctx.fillStyle = HUD_COLORS.text;
  ctx.font = fontOf(BATTLE_VIEW.textSize);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, x + width / 2, y + height / 2);
}

/**
 * 戦う人1人の HP バーと、その下の「順位 名前」を描く（左に立つ人は左上、右に立つ人は右上。どちらかは呼ぶ側が向きで決める）。
 * 札の文字の形は nameplateText が決める。左のバーの札はバーの左端、右のバーの札はバーの右端にそろえる。
 * @param {CanvasRenderingContext2D} ctx 描く先
 * @param {import('../rules/fighter.js').Fighter} fighter 戦う人の状態（読むだけ）
 * @param {boolean} onRight 画面の右側に描くか（右寄せで、右から減る）
 * @param {import('./nameplateView.js').Nameplate} plate この人の順位と名前（渡されたものを描くだけ）
 * @returns {void}
 */
function drawFighterBars(ctx, fighter, onRight, plate) {
  const x = onRight ? SCREEN.width - BATTLE_VIEW.hudMargin - BATTLE_VIEW.barWidth : BATTLE_VIEW.hudMargin;
  const hpY = BATTLE_VIEW.hudMargin;
  drawBar(ctx, {
    x,
    y: hpY,
    height: BATTLE_VIEW.hpBarHeight,
    ratio: fighter.hp / fighter.stats.maxHp,
    fromRight: onRight,
    color: HUD_COLORS.hp,
    label: `${fighter.hp}/${fighter.stats.maxHp}`,
  });
  ctx.fillStyle = HUD_COLORS.text;
  ctx.font = fontOf(BATTLE_VIEW.nameTextSize);
  ctx.textAlign = onRight ? 'right' : 'left';
  ctx.textBaseline = 'top';
  ctx.fillText(
    nameplateText(plate.rank, plate.name),
    onRight ? x + BATTLE_VIEW.barWidth : x,
    hpY + BATTLE_VIEW.hpBarHeight + BATTLE_VIEW.nameGap,
  );
}

/**
 * 戦闘の表示を描く。二人のバー（左に立つ人＝右向きが左上、右に立つ人＝左向きが右上。向きは戦闘の間変わらないのでバーの左右も変わらない）、各バーの下に順位と名前、上端の中央に残り時間、決着していれば画面の中央に勝敗の文字。状態は読むだけ。
 * @param {CanvasRenderingContext2D} ctx 描く先
 * @param {import('../rules/battle.js').Battle} battle 戦闘の状態（読むだけ）
 * @param {import('./nameplateView.js').Nameplate[]} nameplates 二人の順位と名前（battle.fighters と同じ順。各バーの下に描く）
 * @returns {void}
 */
export function drawBattleHud(ctx, battle, nameplates) {
  ctx.save();
  battle.fighters.forEach((fighter, i) => {
    drawFighterBars(ctx, fighter, fighter.facing === -1, nameplates[i]);
  });
  ctx.fillStyle = HUD_COLORS.text;
  ctx.font = fontOf(BATTLE_VIEW.timerTextSize);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  ctx.fillText(String(Math.ceil(battle.remainingMs / 1000)), SCREEN.width / 2, BATTLE_VIEW.hudMargin);
  if (battle.result !== null) {
    const winner = battle.result.winner;
    const text = winner === 0 ? RESULT_TEXTS.win : winner === 1 ? RESULT_TEXTS.lose : RESULT_TEXTS.draw;
    ctx.fillStyle = HUD_COLORS.result;
    ctx.font = fontOf(BATTLE_VIEW.resultTextSize);
    ctx.textBaseline = 'middle';
    ctx.fillText(text, SCREEN.width / 2, SCREEN.height / 2);
  }
  ctx.restore();
}

/**
 * 開発用の起動方法の、決着の後の案内を描く（勝敗の文字の下）。
 * @param {CanvasRenderingContext2D} ctx 描く先
 * @param {string} keyLabel 再戦のキーの表示名（キーを知っているシーンが渡す。案内は「<keyLabel> キーで同じ相手ともう一度戦う」になる）
 * @returns {void}
 */
export function drawRetryHint(ctx, keyLabel) {
  ctx.save();
  ctx.fillStyle = HUD_COLORS.hint;
  ctx.font = fontOf(BATTLE_VIEW.hintTextSize);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(`${keyLabel}${RETRY_HINT_SUFFIX}`, SCREEN.width / 2, SCREEN.height / 2 + BATTLE_VIEW.hintOffsetY);
  ctx.restore();
}

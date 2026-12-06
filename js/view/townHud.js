/**
 * 責務: 街の画面の表示（プレイヤーの HP とスタミナのバーと数値、所持コイン、コインを見せられているときの受ける／断るの案内）を描く。
 * 人の状態は読むだけで書き換えない。論理座標で描くので、カメラが動いても同じ位置に出る。
 */
import { SCREEN, TOWN_HUD } from '../tuning.js';

/**
 * 表示の色（hintBack 以外は戦闘の表示と同じ色。hintBack は案内の帯の色で、このファイルだけ）。
 * @type {{ barBack: string, barFrame: string, hp: string, stamina: string, text: string, hintBack: string }}
 */
const HUD_COLORS = Object.freeze({
  barBack: '#222222',
  barFrame: '#ffffff',
  hp: '#3ecf5a',
  stamina: '#f2c230',
  text: '#ffffff',
  hintBack: 'rgba(0, 0, 0, 0.5)',
});

/**
 * 所持コインの文字の前に付ける言葉。
 * @type {string}
 */
const COIN_LABEL = 'コイン ';

/**
 * コインを見せられているときの案内の文字（Z・X・C は受ける、V は断る）。
 * @type {string}
 */
const ANSWER_HINT = 'Z・X・C：受ける　V：断る';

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
 * @param {{ x: number, y: number, height: number, ratio: number, color: string, label: string }} bar x・y は左上、ratio は 0〜1 の割合
 * @returns {void}
 */
function drawBar(ctx, { x, y, height, ratio, color, label }) {
  const width = TOWN_HUD.barWidth;
  const clamped = Math.max(0, Math.min(1, ratio));
  ctx.fillStyle = HUD_COLORS.barBack;
  ctx.fillRect(x, y, width, height);
  ctx.fillStyle = color;
  ctx.fillRect(x, y, width * clamped, height);
  ctx.strokeStyle = HUD_COLORS.barFrame;
  ctx.lineWidth = TOWN_HUD.barFrameWidth;
  ctx.strokeRect(x, y, width, height);
  ctx.fillStyle = HUD_COLORS.text;
  ctx.font = fontOf(TOWN_HUD.textSize);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, x + width / 2, y + height / 2);
}

/**
 * プレイヤーの HP バー・スタミナバー・所持コインを画面の左上に描く。状態は読むだけ。
 * @param {CanvasRenderingContext2D} ctx 描く先
 * @param {{ hp: number, stamina: number, coins: number, stats: { maxHp: number, maxStamina: number } }} player プレイヤー（読むだけ）
 * @returns {void}
 */
export function drawTownHud(ctx, player) {
  ctx.save();
  const x = TOWN_HUD.margin;
  const hpY = TOWN_HUD.margin;
  const staminaY = hpY + TOWN_HUD.hpBarHeight + TOWN_HUD.barGap;
  drawBar(ctx, {
    x,
    y: hpY,
    height: TOWN_HUD.hpBarHeight,
    ratio: player.hp / player.stats.maxHp,
    color: HUD_COLORS.hp,
    label: `${player.hp}/${player.stats.maxHp}`,
  });
  drawBar(ctx, {
    x,
    y: staminaY,
    height: TOWN_HUD.staminaBarHeight,
    ratio: player.stamina / player.stats.maxStamina,
    color: HUD_COLORS.stamina,
    label: `${Math.floor(player.stamina)}/${player.stats.maxStamina}`,
  });
  ctx.fillStyle = HUD_COLORS.text;
  ctx.font = fontOf(TOWN_HUD.coinTextSize);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillText(`${COIN_LABEL}${player.coins}`, x, staminaY + TOWN_HUD.staminaBarHeight + TOWN_HUD.barGap);
  ctx.restore();
}

/**
 * コインを見せられているときの、受ける／断るの案内を画面の下端の中央に描く（半透明の帯の上）。
 * @param {CanvasRenderingContext2D} ctx 描く先
 * @returns {void}
 */
export function drawCoinAnswerHint(ctx) {
  ctx.save();
  const centerY = SCREEN.height - TOWN_HUD.hintBottom;
  ctx.font = fontOf(TOWN_HUD.hintTextSize);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const bandWidth = ctx.measureText(ANSWER_HINT).width + TOWN_HUD.hintPad * 2;
  const bandHeight = TOWN_HUD.hintTextSize + TOWN_HUD.hintPad * 2;
  ctx.fillStyle = HUD_COLORS.hintBack;
  ctx.fillRect(SCREEN.width / 2 - bandWidth / 2, centerY - bandHeight / 2, bandWidth, bandHeight);
  ctx.fillStyle = HUD_COLORS.text;
  ctx.fillText(ANSWER_HINT, SCREEN.width / 2, centerY);
  ctx.restore();
}

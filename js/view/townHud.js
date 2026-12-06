/**
 * 責務: 街の画面の表示（プレイヤーの HP とスタミナのバーと数値、所持コイン、プレイヤーの順位、時刻と時間帯の名前、コインを見せられているときの受ける／断るの案内、建物の入口の案内）を描く。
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
 * 時間帯の名前（時刻の表示に添える）。鍵は js/rules/clock.js の PERIODS の値と同じ。
 * @type {Readonly<Record<string, string>>}
 */
const PERIOD_LABELS = Object.freeze({ morning: '朝', noon: '昼', evening: '夕', night: '夜' });

/**
 * 建物の入口の案内の文字。鍵は js/rules/living.js の PLACES・PLACE_STATUS の値と同じ（表に無い組み合わせは描かない）。
 * @type {Readonly<Record<string, Readonly<Record<string, string>>>>}
 */
const PLACE_HINTS = Object.freeze({
  diner: Object.freeze({ open: 'Z：食べる', ate: 'この時間帯はもう食べた', closed: '準備中（昼から）' }),
  motel: Object.freeze({ open: 'Z：寝る', closed: '夜になったら泊まれる' }),
});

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
  const staminaY = staminaBarY();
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
  ctx.fillText(`${COIN_LABEL}${player.coins}`, x, coinTextY());
  ctx.restore();
}

/**
 * スタミナバーの上端の y（論理座標）。drawTownHud の描く位置と coinTextY の元になる、ここだけで求める値。
 * @returns {number} スタミナバーの上端の y
 */
function staminaBarY() {
  return TOWN_HUD.margin + TOWN_HUD.hpBarHeight + TOWN_HUD.barGap;
}

/**
 * 所持コインの文字の上端の y（論理座標）。drawTownHud の描く位置と、その下に置く順位の位置の元になる。
 * @returns {number} 所持コインの文字の上端の y
 */
function coinTextY() {
  return staminaBarY() + TOWN_HUD.staminaBarHeight + TOWN_HUD.barGap;
}

/**
 * プレイヤーの今の順位を「21位 / 21人」の形で、所持コインの下（左上の列）に描く。順位と人数は受け取るだけで数え直さない。
 * @param {CanvasRenderingContext2D} ctx 描く先
 * @param {number} rank 1 始まりの順位
 * @param {number} total 人数
 * @returns {void}
 */
export function drawRank(ctx, rank, total) {
  ctx.save();
  ctx.fillStyle = HUD_COLORS.text;
  ctx.font = fontOf(TOWN_HUD.rankTextSize);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillText(`${rank}位 / ${total}人`, TOWN_HUD.margin, coinTextY() + TOWN_HUD.coinTextSize + TOWN_HUD.barGap);
  ctx.restore();
}

/**
 * 案内の帯（半透明の帯と文字）を、画面の下端の中央に描く。受ける／断るの案内と入口の案内が共通で使う。
 * @param {CanvasRenderingContext2D} ctx 描く先
 * @param {string} text 帯の上に描く文字
 * @returns {void}
 */
function drawHintBand(ctx, text) {
  ctx.save();
  const centerY = SCREEN.height - TOWN_HUD.hintBottom;
  ctx.font = fontOf(TOWN_HUD.hintTextSize);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const bandWidth = ctx.measureText(text).width + TOWN_HUD.hintPad * 2;
  const bandHeight = TOWN_HUD.hintTextSize + TOWN_HUD.hintPad * 2;
  ctx.fillStyle = HUD_COLORS.hintBack;
  ctx.fillRect(SCREEN.width / 2 - bandWidth / 2, centerY - bandHeight / 2, bandWidth, bandHeight);
  ctx.fillStyle = HUD_COLORS.text;
  ctx.fillText(text, SCREEN.width / 2, centerY);
  ctx.restore();
}

/**
 * コインを見せられているときの、受ける／断るの案内を画面の下端の中央に描く（半透明の帯の上）。
 * @param {CanvasRenderingContext2D} ctx 描く先
 * @returns {void}
 */
export function drawCoinAnswerHint(ctx) {
  drawHintBand(ctx, ANSWER_HINT);
}

/**
 * 時刻と時間帯の名前を画面の右上に「7:30 朝」の形で描く。分は clockMinuteStep 刻みに切り下げる。状態は読むだけ。
 * @param {CanvasRenderingContext2D} ctx 描く先
 * @param {{ hour: number, minute: number }} reading 時刻の読み（clockReading の戻り値の形）
 * @param {string} period 時間帯（periodOf の戻り値。PERIOD_LABELS の鍵）
 * @returns {void}
 */
export function drawClock(ctx, reading, period) {
  ctx.save();
  const minute = Math.floor(reading.minute / TOWN_HUD.clockMinuteStep) * TOWN_HUD.clockMinuteStep;
  const text = `${reading.hour}:${String(minute).padStart(2, '0')} ${PERIOD_LABELS[period] ?? ''}`;
  ctx.fillStyle = HUD_COLORS.text;
  ctx.font = fontOf(TOWN_HUD.clockTextSize);
  ctx.textAlign = 'right';
  ctx.textBaseline = 'top';
  ctx.fillText(text, SCREEN.width - TOWN_HUD.margin, TOWN_HUD.margin);
  ctx.restore();
}

/**
 * 建物の入口にいるときの案内を、受ける／断るの案内と同じ帯（画面の下端の中央）に描く。
 * PLACE_HINTS に無い組み合わせのときは何も描かない。
 * @param {CanvasRenderingContext2D} ctx 描く先
 * @param {string} place 建物（living.js の PLACES の値）
 * @param {string} status 建物の状態（living.js の PLACE_STATUS の値）
 * @returns {void}
 */
export function drawPlaceHint(ctx, place, status) {
  const text = PLACE_HINTS[place]?.[status];
  if (!text) return;
  drawHintBand(ctx, text);
}

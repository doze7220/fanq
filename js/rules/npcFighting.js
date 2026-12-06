/**
 * 責務: NPC の戦い方（考える間・手の出しやすさ・ストレートの選びやすさ・下がりやすさ・下がる長さ）の乱数からの作成と、自分と相手の状態から「そのティックの入力」（前後の歩き・パンチ）を決める。
 * ダメージ・当たるか・位置の計算はここでしない。乱数は brain.rng（作るときは渡された rng）だけから引く。
 */
import { NPC_STYLE } from '../tuning.js';
import { PUNCH_KINDS } from './fighter.js';
import { inReach } from './battleHit.js';

/**
 * NPC の戦い方（人ごとに少し違う）。
 * @typedef {Object} NpcStyle
 * @property {number} thinkMs 考える間の基準（ミリ秒）
 * @property {number} punchChance 届く距離で、考えた1回にパンチを出す確率
 * @property {number} straightChance ジャブも届くときに、ストレートを選ぶ確率
 * @property {number} retreatChance 考えた1回に、後ろへ下がり始める確率
 * @property {number} retreatMs 下がり続ける長さ（ミリ秒）
 */

/**
 * 戦い方の状態（ルールの状態。シーンは参照を持つだけ）。
 * @typedef {Object} NpcBrain
 * @property {NpcStyle} style 戦い方
 * @property {{ next: function(): number, int: function(number): number, range: function(number, number): number }} rng この人の乱数（以後の乱数はここだけから引く）
 * @property {number} untilThinkMs 次に考えるまでの残り（ミリ秒）
 * @property {number} retreatLeftMs 下がり続ける残り（ミリ秒。0 なら下がっていない）
 */

/**
 * 幅 { min, max } から実数を引く。
 * @param {{ min: number, max: number }} span 幅
 * @param {{ range: function(number, number): number }} rng 乱数
 * @returns {number} min 以上 max 未満の実数
 */
function rollRange(span, rng) {
  return rng.range(span.min, span.max);
}

/**
 * NPC の戦い方を乱数から作る。引く順は thinkMs → punchChance → straightChance → retreatChance → retreatMs（すべて rng.range(min, max)）。
 * @param {{ range: function(number, number): number }} rng 乱数（js/rules/rng.js の createRng の戻り値）
 * @returns {NpcStyle} 戦い方
 */
export function rollNpcStyle(rng) {
  const thinkMs = rollRange(NPC_STYLE.thinkMs, rng);
  const punchChance = rollRange(NPC_STYLE.punchChance, rng);
  const straightChance = rollRange(NPC_STYLE.straightChance, rng);
  const retreatChance = rollRange(NPC_STYLE.retreatChance, rng);
  const retreatMs = rollRange(NPC_STYLE.retreatMs, rng);
  return { thinkMs, punchChance, straightChance, retreatChance, retreatMs };
}

/**
 * 次に考えるまでの間（ミリ秒）を引く。style.thinkMs × (1 + NPC_STYLE.thinkJitter × (2r − 1))（r ＝ brain.rng.next()。乱数を1回引く）。このファイルの中だけで使う。
 * @param {NpcBrain} brain 戦い方の状態（rng から1回引く）
 * @returns {number} 間（ミリ秒。正）
 */
function nextThinkMs(brain) {
  const r = brain.rng.next();
  return brain.style.thinkMs * (1 + NPC_STYLE.thinkJitter * (2 * r - 1));
}

/**
 * 戦い方の状態を作る。retreatLeftMs は 0、untilThinkMs は最初の考える間（nextThinkMs で乱数を1回引く）。
 * @param {NpcStyle} style 戦い方
 * @param {{ next: function(): number }} rng この人の乱数（以後の乱数はこれだけから引く）
 * @returns {NpcBrain} 戦い方の状態
 */
export function createNpcBrain(style, rng) {
  const brain = { style, rng, untilThinkMs: 0, retreatLeftMs: 0 };
  brain.untilThinkMs = nextThinkMs(brain);
  return brain;
}

/**
 * NPC が「そのティックの入力」（前後の歩きとパンチ）を決める。プレイヤーの操作と同じ BattleInput の形を返す。
 * 順番は次のとおり（入れ替えない）：
 *  1. untilThinkMs -= dt、retreatLeftMs = max(0, retreatLeftMs − dt)。straightReaches・jabReaches を inReach で求める。
 *  2. punch = null。untilThinkMs が 0 以下なら考える：untilThinkMs += nextThinkMs。rng.next() < retreatChance なら retreatLeftMs = style.retreatMs。
 *     そうでなく straightReaches かつ rng.next() < punchChance なら、jabReaches かつ rng.next() >= straightChance ならジャブ、それ以外はストレート（ジャブが届かない距離ではストレートだけ）。
 *  3. move：retreatLeftMs > 0 なら -1（下がる）、そうでなく jabReaches が偽なら 1（近づく）、それ以外は 0。
 *  4. { move, punch } を返す。
 * プレイヤーのキーは見ず、戦う人の状態（inReach を通した位置）だけを読む。届くかは battleHit.js の inReach で求め、
 * bodyGap と PUNCH の届く距離を自分で比べて数え直さない。パンチを出せないときに出した分はルールが捨てる（NPC は判断しない）。
 * ダメージ・ヒットかガードかは計算しない。乱数は brain.rng だけから引く。
 * @param {NpcBrain} brain 戦い方の状態（書き換える）
 * @param {import('./fighter.js').Fighter} self 自分
 * @param {import('./fighter.js').Fighter} opponent 相手
 * @param {number} dt 経過時間（ミリ秒）
 * @returns {import('./fighter.js').BattleInput} そのティックの入力（毎回新しい値）
 */
export function npcBattleInput(brain, self, opponent, dt) {
  const style = brain.style;
  brain.untilThinkMs -= dt;
  brain.retreatLeftMs = Math.max(0, brain.retreatLeftMs - dt);
  const straightReaches = inReach(self, opponent, PUNCH_KINDS.straight);
  const jabReaches = inReach(self, opponent, PUNCH_KINDS.jab);

  let punch = null;
  if (brain.untilThinkMs <= 0) {
    brain.untilThinkMs += nextThinkMs(brain);
    if (brain.rng.next() < style.retreatChance) {
      brain.retreatLeftMs = style.retreatMs;
    } else if (straightReaches && brain.rng.next() < style.punchChance) {
      punch = jabReaches && brain.rng.next() >= style.straightChance ? PUNCH_KINDS.jab : PUNCH_KINDS.straight;
    }
  }

  let move = 0;
  if (brain.retreatLeftMs > 0) move = -1;
  else if (!jabReaches) move = 1;
  return { move, punch };
}

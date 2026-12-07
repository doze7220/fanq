/**
 * 責務: NPC の戦い方（癖と頭のよさの乱数からの作成と働きの数値への換算、頭の状態の作成）と、自分と相手の状態から「そのティックの入力」（前後の歩き・パンチ）を決める。
 * ダメージ・当たるか・位置の計算はここでしない。乱数は brain.rng（作るときは渡された rng）だけから引く。
 */
import { NPC_STYLE, NPC_MIND } from '../tuning.js';
import { PUNCH_KINDS } from './fighter.js';
import { inReach } from './battleHit.js';
import { createNpcSight } from './npcSight.js';

/**
 * NPC の癖と頭のよさ（人ごとに少し違う。NPC を作るときに1回だけ決まり、以後変わらない）。
 * @typedef {Object} NpcStyle
 * @property {number} aggression 攻めっ気（0〜1。前へ出る・手を出す多さ）
 * @property {number} guarding ガードのしやすさ（0〜1。下がってガードする多さ）
 * @property {number} straightBias ジャブも届くときにストレートを選ぶ確率（0〜1）
 * @property {number} smarts 頭のよさ（0〜1。反応の速さ・見間違いとためらいの少なさ・読みの正確さをまとめて変える。npcMind で働きの数値になる）
 */

/**
 * 頭のよさから換算した、頭の働きの数値。
 * @typedef {Object} NpcMind
 * @property {number} reactionMs 反応の遅れ（ミリ秒。高いほど短い）
 * @property {number} thinkMs 考える間の基準（ミリ秒。高いほど短い）
 * @property {number} misreadChance 見間違える確率（高いほど低い）
 * @property {number} hesitateChance ためらう確率（高いほど低い）
 * @property {number} readChance 読んだやり方に返す確率の基準（高いほど高い）
 * @property {number} readSlipChance 読みが外れて隣の帯で読んでしまう確率（高いほど低い）
 */

/**
 * 頭の状態（ルールの状態。シーンは参照を持つだけ）。刻みごとにオブジェクトを作らず、項目を書き換える。
 * @typedef {Object} NpcBrain
 * @property {NpcStyle} style 癖と頭のよさ
 * @property {NpcMind} mind 頭の働きの数値（style.smarts から換算）
 * @property {{ next: function(): number, int: function(number): number, range: function(number, number): number }} rng この人の乱数（以後の乱数はここだけから引く）
 * @property {import('./npcSight.js').NpcSight} sight 相手の見え方と覚え
 * @property {number} clockMs 頭の時計（ミリ秒。渡された dt の足し算だけで進む。作ったとき 0）
 * @property {number} untilThinkMs 次に考えるまでの残り（ミリ秒）
 * @property {string|null} lastBand 前の刻みの届く帯（null で始まる）
 * @property {-1|0|1} planMove 歩きの企て
 * @property {number} planUntilMs 歩きの企てを続ける頭の時計の時刻（ミリ秒）
 * @property {boolean} planStepIn 踏み込んでジャブを出す企てか
 * @property {number|null} intentAtMs 後で実行する企てを実行する頭の時計の時刻（null なら企て無し）
 * @property {string|null} intentPunch 後で出すパンチの種類（null なら出さない）
 * @property {-1|0|1|null} intentMove 後で実行する歩き（null なら歩きは変えない）
 * @property {number} intentHoldMs 後で実行する歩きの長さ（ミリ秒）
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
 * NPC の癖を乱数から作る。引く順は aggression → guarding → straightBias（すべて rng.range(min, max)）。smarts は NPC_STYLE.smarts（乱数を引かない。本サブフェイズは全員同じ）。
 * @param {{ range: function(number, number): number }} rng 乱数（js/rules/rng.js の createRng の戻り値）
 * @returns {NpcStyle} 癖と頭のよさ
 */
export function rollNpcStyle(rng) {
  const aggression = rollRange(NPC_STYLE.aggression, rng);
  const guarding = rollRange(NPC_STYLE.guarding, rng);
  const straightBias = rollRange(NPC_STYLE.straightBias, rng);
  return { aggression, guarding, straightBias, smarts: NPC_STYLE.smarts };
}

/**
 * dull（頭のよさ 0）と sharp（頭のよさ 1）の間を直線に換算する。
 * @param {{ dull: number, sharp: number }} pair 頭のよさ 0 と 1 のときの値
 * @param {number} smarts 0〜1 に収めた頭のよさ
 * @returns {number} dull + (sharp − dull) × smarts
 */
function lerpMind(pair, smarts) {
  return pair.dull + (pair.sharp - pair.dull) * smarts;
}

/**
 * 頭のよさ（0〜1 に収める）から頭の働きの数値を作る。NPC_MIND の { dull, sharp } の項目を直線に換算する。
 * 高いほど反応・考える間が短く、見間違い・ためらい・読みの外れが少なく、読んで返す確率が高い。
 * @param {number} smarts 頭のよさ（範囲の外は 0〜1 に収める）
 * @returns {NpcMind} 頭の働きの数値
 */
export function npcMind(smarts) {
  const s = Math.min(1, Math.max(0, smarts));
  return {
    reactionMs: lerpMind(NPC_MIND.reactionMs, s),
    thinkMs: lerpMind(NPC_MIND.thinkMs, s),
    misreadChance: lerpMind(NPC_MIND.misreadChance, s),
    hesitateChance: lerpMind(NPC_MIND.hesitateChance, s),
    readChance: lerpMind(NPC_MIND.readChance, s),
    readSlipChance: lerpMind(NPC_MIND.readSlipChance, s),
  };
}

/**
 * 次に考えるまでの間（ミリ秒）を引く。mind.thinkMs × (1 + NPC_MIND.thinkJitter × (2r − 1))（r ＝ brain.rng.next()。乱数を1回引く）。このファイルの中だけで使う。
 * @param {NpcBrain} brain 頭の状態（rng から1回引く。mind が作ってあること）
 * @returns {number} 間（ミリ秒。正）
 */
function nextThinkMs(brain) {
  const r = brain.rng.next();
  return brain.mind.thinkMs * (1 + NPC_MIND.thinkJitter * (2 * r - 1));
}

/**
 * 頭の状態を作る。mind は npcMind(style.smarts)、sight は createNpcSight(mind.reactionMs)、企ては無し・planMove 0、
 * untilThinkMs は最初の考える間（nextThinkMs で乱数を1回だけ引く）。
 * @param {NpcStyle} style 癖と頭のよさ
 * @param {{ next: function(): number }} rng この人の乱数（以後の乱数はこれだけから引く）
 * @returns {NpcBrain} 頭の状態
 */
export function createNpcBrain(style, rng) {
  const mind = npcMind(style.smarts);
  const brain = {
    style,
    mind,
    rng,
    sight: createNpcSight(mind.reactionMs),
    clockMs: 0,
    untilThinkMs: 0,
    lastBand: null,
    planMove: 0,
    planUntilMs: 0,
    planStepIn: false,
    intentAtMs: null,
    intentPunch: null,
    intentMove: null,
    intentHoldMs: 0,
  };
  brain.untilThinkMs = nextThinkMs(brain);
  return brain;
}

/**
 * （タスク6で作り替える。今は旧い決め方のままで、新しい頭の状態では動かない。）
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

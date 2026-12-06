/**
 * 責務: NPC の戦い方（連打の波・ガードのしやすさ）の乱数からの作成と、自分と相手の状態から「そのティックに押した Z の回数とガードを押しているか」を決める。
 * ダメージ・当たるか・スタミナの増減はここで計算しない。乱数は brain.rng（作るときは渡された rng）だけから引く。
 */
import { NPC_STYLE } from '../tuning.js';
import { FIGHTER_ACTIONS } from './fighter.js';

/**
 * NPC の戦い方（人ごとの連打の波とガードのしやすさ）。
 * @typedef {Object} NpcStyle
 * @property {number} peakPerSec 波の高さ（一番速いときの秒間の回数）
 * @property {number} troughRatio 一番遅いときの速さの、一番速いときに対する割合（一番遅いとき ＝ peakPerSec × troughRatio）
 * @property {number} periodMs 波の周期（ミリ秒）
 * @property {number} jitter 乱れ（押す間隔に掛けるばらつきの幅。間隔 × (1 + jitter × (2r − 1))）
 * @property {number} guardCalm 落ち着いているときに、決め直し1回でガードを選ぶ確率
 * @property {number} guardTired スタミナが減ったときにガードを選ぶ確率
 * @property {number} guardVsMash 相手が速く連打しているときにガードを選ぶ確率
 * @property {number} tiredRatio スタミナが（最大スタミナ × この値）を下回ったら「減った」とみなす割合
 */

/**
 * 戦い方の状態（ルールの状態。シーンは参照を持つだけ）。
 * @typedef {Object} NpcBrain
 * @property {NpcStyle} style 戦い方
 * @property {{ next: function(): number, int: function(number): number, range: function(number, number): number }} rng この人の乱数（以後の乱数はここだけから引く）
 * @property {number} clockMs 戦い始めからの時間（波の位相に使う。ミリ秒）
 * @property {number} phase0 波の始まりの位相（0〜1）
 * @property {number} untilPressMs 次に押すまでの残り（ミリ秒）
 * @property {boolean} guarding いまガードを押しているか
 * @property {number} untilDecideMs ガードするかを決め直すまでの残り（ミリ秒）
 * @property {boolean} sawMash 前のティックに相手が速く連打していたか（始まった瞬間に決め直すため）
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
 * NPC の戦い方を乱数から作る。引く順は peakPerSec → troughRatio → periodMs → jitter → guardCalm → guardTired → guardVsMash → tiredRatio（すべて rng.range(min, max)）。
 * @param {{ range: function(number, number): number }} rng 乱数（js/rules/rng.js の createRng の戻り値）
 * @returns {NpcStyle} 戦い方
 */
export function rollNpcStyle(rng) {
  const peakPerSec = rollRange(NPC_STYLE.peakPerSec, rng);
  const troughRatio = rollRange(NPC_STYLE.troughRatio, rng);
  const periodMs = rollRange(NPC_STYLE.periodMs, rng);
  const jitter = rollRange(NPC_STYLE.jitter, rng);
  const guardCalm = rollRange(NPC_STYLE.guardCalm, rng);
  const guardTired = rollRange(NPC_STYLE.guardTired, rng);
  const guardVsMash = rollRange(NPC_STYLE.guardVsMash, rng);
  const tiredRatio = rollRange(NPC_STYLE.tiredRatio, rng);
  return { peakPerSec, troughRatio, periodMs, jitter, guardCalm, guardTired, guardVsMash, tiredRatio };
}

/**
 * いまの連打の速さ（秒間の回数）。brain を読むだけで書き換えない。
 * trough + (peak − trough) × (1 − cos(2π × (clockMs / periodMs + phase0))) / 2（trough ＝ peakPerSec × troughRatio）。
 * @param {NpcBrain} brain 戦い方の状態
 * @returns {number} 秒間の回数（trough 以上 peakPerSec 以下）
 */
export function npcMashPerSec(brain) {
  const { peakPerSec, troughRatio, periodMs } = brain.style;
  const trough = peakPerSec * troughRatio;
  const wave = (1 - Math.cos(2 * Math.PI * (brain.clockMs / periodMs + brain.phase0))) / 2;
  return trough + (peakPerSec - trough) * wave;
}

/**
 * 次に押すまでの間隔（ミリ秒）を引く。1000 / npcMashPerSec(brain) × (1 + jitter × (2r − 1))。乱数を1回引く。このファイルの中だけで使う。
 * @param {NpcBrain} brain 戦い方の状態（rng から1回引く）
 * @returns {number} 間隔（ミリ秒。正）
 */
function nextIntervalMs(brain) {
  const r = brain.rng.next();
  return (1000 / npcMashPerSec(brain)) * (1 + brain.style.jitter * (2 * r - 1));
}

/**
 * 戦い方の状態を作る。引く順は phase0（rng.next()）→ 最初の間隔（時刻 0 の速さで nextIntervalMs。乱数1回）。
 * guarding は false、untilDecideMs は 0（最初のティックでガードするかを決める）、sawMash は false、clockMs は 0。
 * @param {NpcStyle} style 戦い方
 * @param {{ next: function(): number }} rng この人の乱数（以後の乱数はこれだけから引く）
 * @returns {NpcBrain} 戦い方の状態
 */
export function createNpcBrain(style, rng) {
  const brain = {
    style,
    rng,
    clockMs: 0,
    phase0: rng.next(),
    untilPressMs: 0,
    guarding: false,
    untilDecideMs: 0,
    sawMash: false,
  };
  brain.untilPressMs = nextIntervalMs(brain);
  return brain;
}

/**
 * NPC が「そのティックに押した Z の回数とガードを押しているか」を決める。プレイヤーの操作と同じ BattleInput の形を返す。
 * 順番は次のとおり（入れ替えない）：
 *  1. clockMs += dt。
 *  2. ガードの決め直し：tired（自分のスタミナが最大 × tiredRatio を下回る）・alert（相手が振りかぶりで、
 *     このサイクルで押した回数 mashCount が NPC_STYLE.mashAlertPresses 以上）を求める。untilDecideMs -= dt。
 *     0 以下、または alert が始まった瞬間（alert かつ前のティックは sawMash でない）に決め直す：
 *     p = guardCalm、tired なら max(p, guardTired)、alert なら max(p, guardVsMash)、guarding = rng.next() < p、untilDecideMs = NPC_STYLE.decideMs。最後に sawMash = alert。
 *  3. 押した回数：untilPressMs -= dt。0 以下の間 presses += 1、untilPressMs += 次の間隔。
 *  4. guarding なら { presses: 0, guard: true }（押す時計は進めたまま、押した分は捨てる）。そうでなければ { presses, guard: false }。
 * 「相手が速く連打している」は相手の action（振りかぶり）と mashCount から読む。プレイヤーのキーは見ない（戦う人の状態だけを読む）。
 * スタミナ・ダメージ・当たるかはここで計算しない（自分のスタミナの割合を読むだけ）。息切れ・のけぞり中に押した分はルールが捨てる。
 * @param {NpcBrain} brain 戦い方の状態（書き換える）
 * @param {import('./fighter.js').Fighter} self 自分
 * @param {import('./fighter.js').Fighter} opponent 相手
 * @param {number} dt 経過時間（ミリ秒）
 * @returns {import('./fighter.js').BattleInput} そのティックの入力（毎回新しい値）
 */
export function npcBattleInput(brain, self, opponent, dt) {
  const style = brain.style;
  brain.clockMs += dt;

  const tired = self.stamina < self.stats.maxStamina * style.tiredRatio;
  const alert = opponent.action === FIGHTER_ACTIONS.windup && opponent.mashCount >= NPC_STYLE.mashAlertPresses;
  brain.untilDecideMs -= dt;
  if (brain.untilDecideMs <= 0 || (alert && !brain.sawMash)) {
    let p = style.guardCalm;
    if (tired) p = Math.max(p, style.guardTired);
    if (alert) p = Math.max(p, style.guardVsMash);
    brain.guarding = brain.rng.next() < p;
    brain.untilDecideMs = NPC_STYLE.decideMs;
  }
  brain.sawMash = alert;

  let presses = 0;
  brain.untilPressMs -= dt;
  while (brain.untilPressMs <= 0) {
    presses += 1;
    brain.untilPressMs += nextIntervalMs(brain);
  }

  if (brain.guarding) return { presses: 0, guard: true };
  return { presses, guard: false };
}

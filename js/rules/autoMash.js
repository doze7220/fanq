/**
 * 責務: オート連打（押しっぱなしを決まった速さの連打とみなす）の状態と、経過時間からそのティックに押した回数を求める。
 * 押した瞬間は押し始めから 1000 / perSec ミリ秒ごとにあり、押し始めのティックに1回目が入る。
 * 複数のキーの同時の押しっぱなしは、一番速いキー1つの速さで数える。
 */

/**
 * 小数の足し算（1000 / 60 の積み重ねなど）の誤差で、境目の押した回数が刻みの分け方によって1つずれるのを防ぐ幅。
 * 調整用の数値ではないので js/tuning.js には置かない。
 * @type {number}
 */
const EDGE_EPS = 1e-9;

/**
 * オート連打の状態。
 * @typedef {Object} AutoMash
 * @property {number|null} heldMs 押しっぱなしの経過時間（ミリ秒）。押していない間は null
 */

/**
 * 押していない状態のオート連打を作る。
 * @returns {AutoMash} 新しい状態
 */
export function createAutoMash() {
  return { heldMs: null };
}

/**
 * 押し始めから経過時間 t までに数えた押した瞬間の数（t を含まない）。
 * 押した瞬間は 0, P, 2P, ...（P = 1000 / perSec）にある。
 * @param {number} t 押し始めからの経過時間（ミリ秒）
 * @param {number} perSec 秒間の回数
 * @returns {number} t より前にある押した瞬間の数（0 以上の整数）
 */
function pulsesBefore(t, perSec) {
  return t > 0 ? Math.ceil((t * perSec) / 1000 - EDGE_EPS) : 0;
}

/**
 * 1ティック進め、そのティックに押した回数を返す。
 * 押しっぱなしの合計 H ミリ秒での回数は ceil(H × perSec / 1000) で、刻みの分け方によらない。
 * 離すと数え直す（次に押したティックが押し始めになり、そのティックに1回目が入る）。
 * @param {AutoMash} mash オート連打の状態（書き換える）
 * @param {boolean} held いま押しているか
 * @param {number} perSec 秒間の回数（0 より大きい）
 * @param {number} dt このティックの経過時間（ミリ秒）
 * @returns {number} このティックに押した回数（0 以上の整数）
 */
export function stepAutoMash(mash, held, perSec, dt) {
  if (!held) {
    mash.heldMs = null;
    return 0;
  }
  const before = mash.heldMs ?? 0;
  const after = before + dt;
  mash.heldMs = after;
  return pulsesBefore(after, perSec) - pulsesBefore(before, perSec);
}

/**
 * 複数のキーのオート連打を1ティック進め、そのティックに押した回数を返す。
 * `mashes` の鍵すべてを毎ティック stepAutoMash で進める（押していないキーは数え直し、押しているキーは経過を数え続ける）。
 * 戻り値は、押しているキーのうち perSec が一番大きいもの1つの回数で、ほかのキーの回数は捨てる
 * （同じ速さが並んだら `mashes` の鍵の順で先のもの）。押しているキーが無ければ 0。
 * 一番速いキーを離して遅いキーが残ったときは、その遅いキー自身の押し始めからの数え方に移る
 * （切り替わりの瞬間に1回ずれることはありうる）。
 * @param {Object<string, AutoMash>} mashes 鍵ごとのオート連打の状態（書き換える）
 * @param {Object<string, boolean>} held 鍵ごとにいま押しているか（`mashes` の鍵だけ見る。余分な鍵は無視）
 * @param {Object<string, number>} perSec 鍵ごとの秒間の回数（0 より大きい）
 * @param {number} dt このティックの経過時間（ミリ秒）
 * @returns {number} このティックに押した回数（0 以上の整数）
 */
export function stepAutoMashKeys(mashes, held, perSec, dt) {
  let best = 0;
  let bestRate = -Infinity;
  for (const key of Object.keys(mashes)) {
    const isHeld = Boolean(held[key]);
    const count = stepAutoMash(mashes[key], isHeld, perSec[key], dt);
    if (isHeld && perSec[key] > bestRate) {
      bestRate = perSec[key];
      best = count;
    }
  }
  return best;
}

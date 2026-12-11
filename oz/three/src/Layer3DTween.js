/**
 * @fileoverview 責務: 速さの変化の式（早く始まり、ゆっくり止まる easeOut）と、それで数値の組を今の値から目標へ、渡された経過時間だけ動かす仕組みだけを持つ。
 * 何も import しない（Node.js のテストで読み込めるように）。時間は自分で取得せず、advance(dt) で渡された分だけ進む。
 */

/**
 * 終わりの判定の許容（ミリ秒）。
 * 1ティックの長さ（1000/60 など）を足し重ねると、ちょうどの時間に 1e-13 ほど届かず、
 * 1ティック余計にかかることがあるため、経過が「かかる時間 − この値」以上なら終わりとみなす（Time.js と同じ考え方）。
 * @type {number}
 */
export const TWEEN_EPSILON = 1e-9;

/**
 * 速さの変化の式。easeOut(p) = 1 − (1 − p)³。
 * 始めの速さは平均の 3 倍で、終わりで 0 になる（行き過ぎない）。0 → 0、1 → 1、0.5 → 0.875。
 * @param {number} p 進み具合（経過 ÷ かかる時間）。0〜1 の外は 0〜1 に切り詰める
 * @returns {number} 動きの割合（0〜1）
 */
export function easeOut(p) {
  const q = p < 0 ? 0 : p > 1 ? 1 : p;
  const r = 1 - q;
  return 1 - r * r * r;
}

/**
 * 数値の組（複数の値）を、今の値から目標へ、同じ割合で動かす。
 * 動きの進みは advance(dt) で渡された時間だけ。時間を自分で取得しない。
 * 動いている途中で start し直したときは、その時点の値を新しい始まりにして、経過を 0 から数え直す（値は跳ばない）。
 * 値の組の長さの検証はしない（呼び出し側が同じ長さで使う）。
 */
export class Layer3DTween {
  /**
   * 数値の配列を写して、今の値・始まり・目標にする（止まっている）。
   * @param {number[]} values 初めの値の組
   */
  constructor(values) {
    /** @type {number[]} 今の値 */
    this._values = values.slice();
    /** @type {number[]} 動き始めの値 */
    this._from = values.slice();
    /** @type {number[]} 目標の値 */
    this._to = values.slice();
    /** @type {number} かかる時間（ミリ秒） */
    this._duration = 0;
    /** @type {number} 経過した時間（ミリ秒） */
    this._elapsed = 0;
    /** @type {boolean} 動いている途中か */
    this._moving = false;
  }

  /**
   * 動いている途中か。
   * @returns {boolean}
   */
  get moving() {
    return this._moving;
  }

  /**
   * 今の値を読む。
   * @param {number} index 値の番号
   * @returns {number} 今の値
   */
  valueAt(index) {
    return this._values[index];
  }

  /**
   * すぐその値にして、動きを止める。
   * @param {number[]} values 新しい値の組（写して持つ）
   * @returns {void}
   */
  set(values) {
    this._values = values.slice();
    this._from = values.slice();
    this._to = values.slice();
    this._duration = 0;
    this._elapsed = 0;
    this._moving = false;
  }

  /**
   * 今の値を始まりにして、目標へ動かし始める。経過は 0 に戻る。duration が 0 なら set(targets) と同じ。
   * @param {number[]} targets 目標の値の組（写して持つ）
   * @param {number} duration かかる時間（ミリ秒。0 以上）
   * @returns {void}
   */
  start(targets, duration) {
    if (duration <= 0) {
      this.set(targets);
      return;
    }
    this._from = this._values.slice();
    this._to = targets.slice();
    this._duration = duration;
    this._elapsed = 0;
    this._moving = true;
  }

  /**
   * 渡された時間だけ動きを進める。
   * 経過が「かかる時間 − TWEEN_EPSILON」以上になったら、目標ちょうどの値にして止める。
   * それ以外は各値を「始まり + (目標 − 始まり) × easeOut(経過 ÷ かかる時間)」にする。
   * @param {number} dt 進める時間（ミリ秒）
   * @returns {boolean} 動いていたなら true（値が変わり得た）。止まっていて何もしなかったなら false
   */
  advance(dt) {
    if (!this._moving) return false;
    this._elapsed += dt;
    if (this._elapsed >= this._duration - TWEEN_EPSILON) {
      this._values = this._to.slice();
      this._from = this._to.slice();
      this._moving = false;
      return true;
    }
    const e = easeOut(this._elapsed / this._duration);
    for (let i = 0; i < this._values.length; i++) {
      this._values[i] = this._from[i] + (this._to[i] - this._from[i]) * e;
    }
    return true;
  }
}
